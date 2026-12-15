/**
 * Vardenk Zero-Knowledge Public Cloud Sync Relay — Cloudflare Workers + KV
 *
 * Zero external dependencies. Shares exact protocol validation and cryptographic
 * helpers with the Node.js 24 SQLite relay (`./protocol.mjs`).
 *
 * Required KV namespace binding: `VARDENK_VAULTS` (see `wrangler.toml`).
 */

import {
  EMPTY_ETAG,
  MAX_PAYLOAD_BYTES,
  PROTOCOL_VERSION,
  SlidingWindowRateLimiter,
  buildCorsHeaders,
  buildHealthPayload,
  buildSecurityHeaders,
  computeEtag,
  extractBearerToken,
  generateSalt,
  generateSyncKey,
  generateVaultId,
  hashSyncKey,
  isValidVaultId,
  matchesIfMatch,
  matchesIfNoneMatch,
  parseAllowedOrigins,
  validateEncryptedEnvelope,
  verifySyncKey
} from './protocol.mjs';

const isolateRateLimiters = new Map();

function getRateLimiter(env) {
  const maxRequests = Math.max(1, Number(env?.RATE_LIMIT_MAX ?? 120) || 120);
  const windowMs = Math.max(1000, Number(env?.RATE_LIMIT_WINDOW_MS ?? 60_000) || 60_000);
  const key = `${maxRequests}:${windowMs}`;
  let limiter = isolateRateLimiters.get(key);
  if (!limiter) {
    limiter = new SlidingWindowRateLimiter({ maxRequests, windowMs });
    isolateRateLimiters.set(key, limiter);
  }
  return limiter;
}

function jsonResponse(status, payload, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...headers
    }
  });
}

function emptyResponse(status, headers = {}) {
  return new Response(null, { status, headers });
}

async function readTextWithLimit(request, maxBytes = MAX_PAYLOAD_BYTES) {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    const err = new Error(`Payload exceeds maximum allowed size (${maxBytes} bytes).`);
    err.status = 413;
    err.code = 'PAYLOAD_TOO_LARGE';
    throw err;
  }

  if (!request.body) return '';

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      try {
        await reader.cancel();
      } catch {
        // Ignore cancel errors
      }
      const err = new Error(`Payload exceeds maximum allowed size (${maxBytes} bytes).`);
      err.status = 413;
      err.code = 'PAYLOAD_TOO_LARGE';
      throw err;
    }
    chunks.push(value);
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}

function kvKey(vaultId) {
  return `vault:${vaultId}`;
}

export async function handleWorkerRequest(request, env = {}) {
  const origin = request.headers.get('origin') || '';
  const allowedOrigins = parseAllowedOrigins(env?.ALLOWED_ORIGINS || '*');
  const baseHeaders = {
    ...buildCorsHeaders(origin, allowedOrigins),
    ...buildSecurityHeaders()
  };

  const method = (request.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    return emptyResponse(204, baseHeaders);
  }

  const clientIp =
    request.headers.get('cf-connecting-ip') ||
    (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown';
  const rl = getRateLimiter(env).check(clientIp);
  const rateHeaders = {
    ...baseHeaders,
    'X-RateLimit-Limit': String(rl.limit),
    'X-RateLimit-Remaining': String(rl.remaining),
    'X-RateLimit-Reset': String(rl.resetEpochSec)
  };

  if (!rl.allowed) {
    return jsonResponse(
      429,
      { ok: false, code: 'RATE_LIMITED', error: 'Too many requests. Please retry shortly.' },
      { ...rateHeaders, 'Retry-After': String(rl.retryAfterSec) }
    );
  }

  let pathname = '/';
  try {
    const url = new URL(request.url);
    pathname = url.pathname.replace(/\/+$/, '') || '/';
  } catch {
    return jsonResponse(400, { ok: false, code: 'BAD_URL', error: 'Malformed request URL.' }, rateHeaders);
  }

  if (pathname === '/health' || pathname === '/v1/health') {
    if (method !== 'GET' && method !== 'HEAD') {
      return jsonResponse(405, { ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Use GET /health.' }, rateHeaders);
    }
    if (method === 'HEAD') {
      return emptyResponse(200, rateHeaders);
    }
    return jsonResponse(200, buildHealthPayload(), rateHeaders);
  }

  const kv = env?.VARDENK_VAULTS;
  if (!kv || typeof kv.get !== 'function' || typeof kv.put !== 'function' || typeof kv.delete !== 'function') {
    return jsonResponse(
      503,
      { ok: false, code: 'STORAGE_UNCONFIGURED', error: 'KV namespace binding VARDENK_VAULTS is missing.' },
      rateHeaders
    );
  }

  // POST /v1/vaults
  if (pathname === '/v1/vaults') {
    if (method !== 'POST') {
      return jsonResponse(405, { ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Use POST /v1/vaults.' }, rateHeaders);
    }

    let rawBody = '';
    try {
      rawBody = await readTextWithLimit(request, MAX_PAYLOAD_BYTES);
    } catch (err) {
      return jsonResponse(
        err.status || 400,
        { ok: false, code: err.code || 'BODY_READ_ERROR', error: err.message },
        rateHeaders
      );
    }

    let ciphertext = '';
    let etag = EMPTY_ETAG;
    let sizeBytes = 0;

    const trimmed = rawBody.trim();
    if (trimmed && trimmed !== '{}') {
      const validation = validateEncryptedEnvelope(rawBody);
      if (!validation.ok) {
        return jsonResponse(
          validation.status,
          { ok: false, code: validation.code, error: validation.error },
          rateHeaders
        );
      }
      ciphertext = validation.serialized;
      etag = await computeEtag(ciphertext);
      sizeBytes = validation.sizeBytes;
    }

    const vaultId = generateVaultId();
    const syncKey = generateSyncKey();
    const authSalt = generateSalt();
    const authHash = await hashSyncKey(syncKey, authSalt);
    const updatedAt = Date.now();

    const record = {
      id: vaultId,
      authHash,
      authSalt,
      ciphertext,
      etag,
      sizeBytes,
      updatedAt
    };

    await kv.put(kvKey(vaultId), JSON.stringify(record));

    return jsonResponse(
      201,
      {
        ok: true,
        vaultId,
        syncKey,
        etag,
        updatedAt,
        protocol: PROTOCOL_VERSION
      },
      { ...rateHeaders, ETag: etag }
    );
  }

  // /v1/vaults/:vaultId
  const vaultMatch = pathname.match(/^\/v1\/vaults\/([^/]+)$/);
  if (vaultMatch) {
    let vaultId = '';
    try {
      vaultId = decodeURIComponent(vaultMatch[1]);
    } catch {
      return jsonResponse(400, { ok: false, code: 'INVALID_VAULT_ID', error: 'Invalid vault identifier.' }, rateHeaders);
    }

    if (!isValidVaultId(vaultId)) {
      return jsonResponse(400, { ok: false, code: 'INVALID_VAULT_ID', error: 'Vault ID format is invalid.' }, rateHeaders);
    }

    if (method !== 'GET' && method !== 'PUT' && method !== 'DELETE') {
      return jsonResponse(
        405,
        { ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Allowed methods: GET, PUT, DELETE.' },
        rateHeaders
      );
    }

    const bearerToken = extractBearerToken(request.headers.get('authorization'));
    if (!bearerToken) {
      return jsonResponse(
        401,
        { ok: false, code: 'UNAUTHORIZED', error: 'Missing Authorization Bearer sync key.' },
        { ...rateHeaders, 'WWW-Authenticate': 'Bearer realm="vardenk-vault"' }
      );
    }

    const storedRaw = await kv.get(kvKey(vaultId), 'text');
    if (!storedRaw) {
      return jsonResponse(404, { ok: false, code: 'VAULT_NOT_FOUND', error: 'Vault not found.' }, rateHeaders);
    }

    let record;
    try {
      record = JSON.parse(storedRaw);
    } catch {
      return jsonResponse(500, { ok: false, code: 'CORRUPT_VAULT', error: 'Stored vault metadata is invalid.' }, rateHeaders);
    }

    const authOk = await verifySyncKey(bearerToken, record.authSalt, record.authHash);
    if (!authOk) {
      return jsonResponse(
        401,
        { ok: false, code: 'UNAUTHORIZED', error: 'Invalid sync key.' },
        { ...rateHeaders, 'WWW-Authenticate': 'Bearer realm="vardenk-vault"' }
      );
    }

    if (method === 'GET') {
      const ifNoneMatch = request.headers.get('if-none-match') || '';
      if (!record.ciphertext || record.etag === EMPTY_ETAG) {
        if (ifNoneMatch && matchesIfNoneMatch(ifNoneMatch, EMPTY_ETAG)) {
          return emptyResponse(304, { ...rateHeaders, ETag: EMPTY_ETAG });
        }
        return jsonResponse(
          404,
          { ok: false, code: 'VAULT_EMPTY', vaultId, etag: EMPTY_ETAG, error: 'Vault has no encrypted snapshot yet.' },
          { ...rateHeaders, ETag: EMPTY_ETAG }
        );
      }

      if (ifNoneMatch && matchesIfNoneMatch(ifNoneMatch, record.etag)) {
        return emptyResponse(304, { ...rateHeaders, ETag: record.etag });
      }

      let envelope;
      try {
        envelope = JSON.parse(record.ciphertext);
      } catch {
        return jsonResponse(500, { ok: false, code: 'CORRUPT_VAULT', error: 'Stored envelope could not be parsed.' }, rateHeaders);
      }

      return jsonResponse(
        200,
        {
          ok: true,
          vaultId,
          etag: record.etag,
          updatedAt: record.updatedAt,
          sizeBytes: record.sizeBytes,
          envelope
        },
        { ...rateHeaders, ETag: record.etag }
      );
    }

    if (method === 'PUT') {
      const ifMatch = (request.headers.get('if-match') || '').trim();
      const hasNonEmptyEtag = Boolean(record.etag && record.etag !== EMPTY_ETAG);
      if (ifMatch && hasNonEmptyEtag && !matchesIfMatch(ifMatch, record.etag)) {
        return jsonResponse(
          409,
          {
            ok: false,
            code: 'ETAG_CONFLICT',
            error: 'Vault has been updated since your last pull.',
            currentEtag: record.etag
          },
          { ...rateHeaders, ETag: record.etag }
        );
      }

      let rawBody = '';
      try {
        rawBody = await readTextWithLimit(request, MAX_PAYLOAD_BYTES);
      } catch (err) {
        return jsonResponse(
          err.status || 400,
          { ok: false, code: err.code || 'BODY_READ_ERROR', error: err.message },
          rateHeaders
        );
      }

      const validation = validateEncryptedEnvelope(rawBody);
      if (!validation.ok) {
        return jsonResponse(
          validation.status,
          { ok: false, code: validation.code, error: validation.error },
          rateHeaders
        );
      }

      const newEtag = await computeEtag(validation.serialized);
      const updatedAt = Date.now();
      const updatedRecord = {
        ...record,
        ciphertext: validation.serialized,
        etag: newEtag,
        sizeBytes: validation.sizeBytes,
        updatedAt
      };

      await kv.put(kvKey(vaultId), JSON.stringify(updatedRecord));

      return jsonResponse(
        200,
        {
          ok: true,
          vaultId,
          etag: newEtag,
          updatedAt,
          sizeBytes: validation.sizeBytes
        },
        { ...rateHeaders, ETag: newEtag }
      );
    }

    if (method === 'DELETE') {
      await kv.delete(kvKey(vaultId));
      return emptyResponse(204, rateHeaders);
    }
  }

  return jsonResponse(404, { ok: false, code: 'NOT_FOUND', error: 'Endpoint not found.' }, rateHeaders);
}

export default {
  async fetch(request, env) {
    try {
      return await handleWorkerRequest(request, env);
    } catch {
      return jsonResponse(
        500,
        { ok: false, code: 'INTERNAL_ERROR', error: 'Unexpected relay error.' },
        buildSecurityHeaders()
      );
    }
  }
};
