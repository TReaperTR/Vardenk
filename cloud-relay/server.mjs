/**
 * Vardenk Zero-Knowledge Public Cloud Sync Relay Server (Node.js 24 stdlib + node:sqlite)
 *
 * Zero external dependencies. Stores ONLY client-side encrypted `vardenk-e2ee-v1`
 * envelopes and salted SHA-256 auth hashes in SQLite (WAL mode).
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function initDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS vaults (
      id TEXT PRIMARY KEY,
      auth_hash TEXT NOT NULL,
      auth_salt TEXT NOT NULL,
      ciphertext TEXT NOT NULL,
      etag TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
  return db;
}

function getClientIp(req, trustProxy) {
  if (trustProxy) {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      return xff.split(',')[0].trim();
    }
    const realIp = req.headers['x-real-ip'];
    if (typeof realIp === 'string' && realIp.trim()) {
      return realIp.trim();
    }
  }
  return req.socket?.remoteAddress || '127.0.0.1';
}

function readRequestBody(req, maxBytes = MAX_PAYLOAD_BYTES) {
  return new Promise((resolve, reject) => {
    const contentLengthHeader = req.headers['content-length'];
    if (contentLengthHeader !== undefined) {
      const declared = Number(contentLengthHeader);
      if (Number.isFinite(declared) && declared > maxBytes) {
        const err = new Error(`Payload exceeds maximum allowed size (${maxBytes} bytes).`);
        err.status = 413;
        err.code = 'PAYLOAD_TOO_LARGE';
        req.resume();
        reject(err);
        return;
      }
    }

    const chunks = [];
    let total = 0;
    let finished = false;

    req.on('data', (chunk) => {
      if (finished) return;
      total += chunk.length;
      if (total > maxBytes) {
        finished = true;
        const err = new Error(`Payload exceeds maximum allowed size (${maxBytes} bytes).`);
        err.status = 413;
        err.code = 'PAYLOAD_TOO_LARGE';
        req.pause();
        reject(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (finished) return;
      finished = true;
      resolve(Buffer.concat(chunks, total).toString('utf8'));
    });

    req.on('error', (err) => {
      if (finished) return;
      finished = true;
      reject(err);
    });
  });
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function sendEmpty(res, status, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Length': 0,
    ...extraHeaders
  });
  res.end();
}

export async function startRelayServer({
  port = Number(process.env.PORT ?? 8787),
  host = process.env.HOST || '127.0.0.1',
  dbPath = process.env.DB_PATH || (Number(port) === 0 ? ':memory:' : path.join(__dirname, 'data', 'vardenk-relay.db')),
  allowedOrigins = process.env.ALLOWED_ORIGINS || '*',
  rateLimitMax = Number(process.env.RATE_LIMIT_MAX ?? 120),
  rateLimitWindowMs = Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000),
  trustProxy = process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true'
} = {}) {
  const db = initDatabase(dbPath);
  const origins = parseAllowedOrigins(allowedOrigins);
  const rateLimiter = new SlidingWindowRateLimiter({
    maxRequests: rateLimitMax,
    windowMs: rateLimitWindowMs
  });

  const pruneTimer = setInterval(() => {
    rateLimiter.prune();
  }, Math.min(rateLimitWindowMs, 60_000));
  pruneTimer.unref();

  const stmtSelectVault = db.prepare(
    'SELECT id, auth_hash, auth_salt, ciphertext, etag, size_bytes, updated_at FROM vaults WHERE id = ?'
  );
  const stmtInsertVault = db.prepare(
    'INSERT INTO vaults (id, auth_hash, auth_salt, ciphertext, etag, size_bytes, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const stmtUpdateVault = db.prepare(
    'UPDATE vaults SET ciphertext = ?, etag = ?, size_bytes = ?, updated_at = ? WHERE id = ?'
  );
  const stmtUpdateVaultIfMatch = db.prepare(
    'UPDATE vaults SET ciphertext = ?, etag = ?, size_bytes = ?, updated_at = ? WHERE id = ? AND etag = ?'
  );
  const stmtDeleteVault = db.prepare('DELETE FROM vaults WHERE id = ?');

  async function handleRequest(req, res) {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const baseHeaders = {
      ...buildCorsHeaders(origin, origins),
      ...buildSecurityHeaders()
    };

    const method = (req.method || 'GET').toUpperCase();
    let pathname = '/';
    try {
      const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';
    } catch {
      sendJson(res, 400, { ok: false, code: 'BAD_URL', error: 'Malformed request URL.' }, baseHeaders);
      return;
    }

    if (method === 'OPTIONS') {
      sendEmpty(res, 204, baseHeaders);
      return;
    }

    // Per-IP sliding-window rate limiting
    const clientIp = getClientIp(req, trustProxy);
    const rl = rateLimiter.check(clientIp);
    const rateHeaders = {
      ...baseHeaders,
      'X-RateLimit-Limit': String(rl.limit),
      'X-RateLimit-Remaining': String(rl.remaining),
      'X-RateLimit-Reset': String(rl.resetEpochSec)
    };

    if (!rl.allowed) {
      sendJson(
        res,
        429,
        { ok: false, code: 'RATE_LIMITED', error: 'Too many requests. Please retry shortly.' },
        { ...rateHeaders, 'Retry-After': String(rl.retryAfterSec) }
      );
      return;
    }

    // Health check
    if (pathname === '/health' || pathname === '/v1/health') {
      if (method !== 'GET' && method !== 'HEAD') {
        sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Use GET /health.' }, rateHeaders);
        return;
      }
      if (method === 'HEAD') {
        sendEmpty(res, 200, rateHeaders);
        return;
      }
      sendJson(res, 200, buildHealthPayload(), rateHeaders);
      return;
    }

    // Create anonymous vault: POST /v1/vaults
    if (pathname === '/v1/vaults') {
      if (method !== 'POST') {
        sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Use POST /v1/vaults.' }, rateHeaders);
        return;
      }

      let rawBody = '';
      try {
        rawBody = await readRequestBody(req, MAX_PAYLOAD_BYTES);
      } catch (err) {
        sendJson(
          res,
          err.status || 400,
          { ok: false, code: err.code || 'BODY_READ_ERROR', error: err.message },
          rateHeaders
        );
        return;
      }

      let ciphertext = '';
      let etag = EMPTY_ETAG;
      let sizeBytes = 0;

      const trimmed = rawBody.trim();
      if (trimmed && trimmed !== '{}') {
        const validation = validateEncryptedEnvelope(rawBody);
        if (!validation.ok) {
          sendJson(
            res,
            validation.status,
            { ok: false, code: validation.code, error: validation.error },
            rateHeaders
          );
          return;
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

      stmtInsertVault.run(vaultId, authHash, authSalt, ciphertext, etag, sizeBytes, updatedAt);

      sendJson(
        res,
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
      return;
    }

    // Vault resource: /v1/vaults/:vaultId
    const vaultMatch = pathname.match(/^\/v1\/vaults\/([^/]+)$/);
    if (vaultMatch) {
      let vaultId = '';
      try {
        vaultId = decodeURIComponent(vaultMatch[1]);
      } catch {
        sendJson(res, 400, { ok: false, code: 'INVALID_VAULT_ID', error: 'Invalid vault identifier.' }, rateHeaders);
        return;
      }

      if (!isValidVaultId(vaultId)) {
        sendJson(res, 400, { ok: false, code: 'INVALID_VAULT_ID', error: 'Vault ID format is invalid.' }, rateHeaders);
        return;
      }

      if (method !== 'GET' && method !== 'PUT' && method !== 'DELETE') {
        sendJson(
          res,
          405,
          { ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Allowed methods: GET, PUT, DELETE.' },
          rateHeaders
        );
        return;
      }

      const bearerToken = extractBearerToken(req.headers.authorization);
      if (!bearerToken) {
        sendJson(
          res,
          401,
          { ok: false, code: 'UNAUTHORIZED', error: 'Missing Authorization Bearer sync key.' },
          { ...rateHeaders, 'WWW-Authenticate': 'Bearer realm="vardenk-vault"' }
        );
        return;
      }

      const row = stmtSelectVault.get(vaultId);
      if (!row) {
        sendJson(res, 404, { ok: false, code: 'VAULT_NOT_FOUND', error: 'Vault not found.' }, rateHeaders);
        return;
      }

      const authOk = await verifySyncKey(bearerToken, row.auth_salt, row.auth_hash);
      if (!authOk) {
        sendJson(
          res,
          401,
          { ok: false, code: 'UNAUTHORIZED', error: 'Invalid sync key.' },
          { ...rateHeaders, 'WWW-Authenticate': 'Bearer realm="vardenk-vault"' }
        );
        return;
      }

      if (method === 'GET') {
        const ifNoneMatch = typeof req.headers['if-none-match'] === 'string' ? req.headers['if-none-match'] : '';
        if (!row.ciphertext || row.etag === EMPTY_ETAG) {
          if (ifNoneMatch && matchesIfNoneMatch(ifNoneMatch, EMPTY_ETAG)) {
            sendEmpty(res, 304, { ...rateHeaders, ETag: EMPTY_ETAG });
            return;
          }
          sendJson(
            res,
            404,
            { ok: false, code: 'VAULT_EMPTY', vaultId, etag: EMPTY_ETAG, error: 'Vault has no encrypted snapshot yet.' },
            { ...rateHeaders, ETag: EMPTY_ETAG }
          );
          return;
        }

        if (ifNoneMatch && matchesIfNoneMatch(ifNoneMatch, row.etag)) {
          sendEmpty(res, 304, { ...rateHeaders, ETag: row.etag });
          return;
        }

        let envelope;
        try {
          envelope = JSON.parse(row.ciphertext);
        } catch {
          sendJson(res, 500, { ok: false, code: 'CORRUPT_VAULT', error: 'Stored vault payload could not be parsed.' }, rateHeaders);
          return;
        }

        sendJson(
          res,
          200,
          {
            ok: true,
            vaultId,
            etag: row.etag,
            updatedAt: row.updated_at,
            sizeBytes: row.size_bytes,
            envelope
          },
          { ...rateHeaders, ETag: row.etag }
        );
        return;
      }

      if (method === 'PUT') {
        const ifMatch = typeof req.headers['if-match'] === 'string' ? req.headers['if-match'].trim() : '';
        const hasNonEmptyEtag = Boolean(row.etag && row.etag !== EMPTY_ETAG);
        if (ifMatch && hasNonEmptyEtag && !matchesIfMatch(ifMatch, row.etag)) {
          sendJson(
            res,
            409,
            {
              ok: false,
              code: 'ETAG_CONFLICT',
              error: 'Vault has been updated since your last pull.',
              currentEtag: row.etag
            },
            { ...rateHeaders, ETag: row.etag }
          );
          return;
        }

        let rawBody = '';
        try {
          rawBody = await readRequestBody(req, MAX_PAYLOAD_BYTES);
        } catch (err) {
          sendJson(
            res,
            err.status || 400,
            { ok: false, code: err.code || 'BODY_READ_ERROR', error: err.message },
            rateHeaders
          );
          return;
        }

        const validation = validateEncryptedEnvelope(rawBody);
        if (!validation.ok) {
          sendJson(
            res,
            validation.status,
            { ok: false, code: validation.code, error: validation.error },
            rateHeaders
          );
          return;
        }

        const newEtag = await computeEtag(validation.serialized);
        const updatedAt = Date.now();

        if (ifMatch && hasNonEmptyEtag) {
          const info = stmtUpdateVaultIfMatch.run(
            validation.serialized,
            newEtag,
            validation.sizeBytes,
            updatedAt,
            vaultId,
            row.etag
          );
          if (!info || info.changes === 0) {
            const latest = stmtSelectVault.get(vaultId);
            const currentEtag = latest ? latest.etag : EMPTY_ETAG;
            sendJson(
              res,
              409,
              {
                ok: false,
                code: 'ETAG_CONFLICT',
                error: 'Concurrent vault update detected.',
                currentEtag
              },
              { ...rateHeaders, ETag: currentEtag }
            );
            return;
          }
        } else {
          stmtUpdateVault.run(validation.serialized, newEtag, validation.sizeBytes, updatedAt, vaultId);
        }

        sendJson(
          res,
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
        return;
      }

      if (method === 'DELETE') {
        stmtDeleteVault.run(vaultId);
        sendEmpty(res, 204, rateHeaders);
        return;
      }
    }

    sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: 'Endpoint not found.' }, rateHeaders);
  }

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      if (!res.headersSent) {
        sendJson(
          res,
          500,
          { ok: false, code: 'INTERNAL_ERROR', error: 'Unexpected relay error.' },
          buildSecurityHeaders()
        );
      } else {
        res.end();
      }
      if (process.env.DEBUG_RELAY === '1') {
        console.error('[vardenk-relay] request error:', err);
      }
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  const displayHost = host === '0.0.0.0' ? '127.0.0.1' : host;
  const url = `http://${displayHost}:${actualPort}`;

  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    clearInterval(pruneTimer);
    await new Promise((resolve) => server.close(() => resolve()));
    try {
      db.close();
    } catch {
      // Ignore already-closed db errors
    }
  }

  return { server, port: actualPort, host, url, close };
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === __filename;

if (isDirectExecution) {
  startRelayServer()
    .then(({ url, port, host, close }) => {
      console.log(`[vardenk-cloud-relay] Listening on ${url} (bind ${host}:${port}, zero-knowledge vardenk-e2ee-v1)`);
      const shutdown = () => {
        close()
          .then(() => process.exit(0))
          .catch(() => process.exit(1));
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error('[vardenk-cloud-relay] Startup failed:', err);
      process.exit(1);
    });
}
