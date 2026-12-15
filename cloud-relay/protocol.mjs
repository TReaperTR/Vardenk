/**
 * Vardenk Zero-Knowledge Cloud Sync Relay — Shared Protocol Helpers
 *
 * Portable across Node.js 24+ and Cloudflare Workers (pure WebCrypto + standard JS,
 * zero external dependencies).
 *
 * Security model:
 * - Server NEVER sees plaintext financial data; every payload MUST be a valid
 *   client-side encrypted `vardenk-e2ee-v1` envelope (AES-256-GCM + PBKDF2-SHA256).
 * - Server NEVER stores plaintext sync keys; only a salted SHA-256 digest is stored
 *   and verified with constant-time comparison.
 */

export const SERVICE_NAME = 'vardenk-cloud-relay';
export const PROTOCOL_VERSION = 'vardenk-e2ee-v1';
export const MAX_PAYLOAD_BYTES = 5 * 1024 * 1024; // 5 MiB
export const VAULT_ID_RX = /^[a-zA-Z0-9_-]{16,64}$/;
export const EMPTY_ETAG = '"empty"';

const AUTH_DOMAIN_PREFIX = 'vardenk-relay-auth-v1:';
const TEXT_ENCODER = new TextEncoder();

const FORBIDDEN_PLAINTEXT_KEYS = new Set([
  'transactions',
  'accounts',
  'cards',
  'installments',
  'investments',
  'debts',
  'veresiye',
  'budgets',
  'goals',
  'categories',
  'recurring',
  'profiles',
  'state',
  'wishlist',
  'bills',
  'subscriptions',
  'receipts',
  'pinCode',
  'pinHash',
  'pinSalt',
  'pinIter',
  'passphrase',
  'e2eePassphrase',
  'recoveryKey',
  'githubToken',
  'syncToken',
  'token'
]);

const ALLOWED_WRAPPER_KEYS = new Set(['envelope', 'updatedAt', 'clientVersion', 'deviceLabel']);

export function utf8Encode(str) {
  return TEXT_ENCODER.encode(String(str ?? ''));
}

export function utf8ByteLength(str) {
  return utf8Encode(str).byteLength;
}

export function bytesToHex(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = '';
  for (let i = 0; i < arr.length; i++) {
    out += arr[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function bytesToBase64Url(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i++) {
    bin += String.fromCharCode(arr[i]);
  }
  const b64 = typeof btoa === 'function'
    ? btoa(bin)
    : Buffer.from(arr).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function randomBytes(length) {
  const out = new Uint8Array(length);
  globalThis.crypto.getRandomValues(out);
  return out;
}

export function generateVaultId() {
  // 'vdk_' (4 chars) + 24 base64url chars = 28 chars, strictly matching VAULT_ID_RX
  return `vdk_${bytesToBase64Url(randomBytes(18))}`;
}

export function generateSyncKey() {
  // 32 random bytes (256-bit entropy) encoded as URL-safe base64url (43 chars)
  return bytesToBase64Url(randomBytes(32));
}

export function generateSalt() {
  return bytesToHex(randomBytes(16));
}

export function isValidVaultId(vaultId) {
  return typeof vaultId === 'string' && VAULT_ID_RX.test(vaultId);
}

export async function sha256Hex(input) {
  const bytes = input instanceof Uint8Array ? input : utf8Encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Computes a domain-separated salted SHA-256 digest of the sync key.
 */
export async function hashSyncKey(syncKey, salt) {
  const keyStr = String(syncKey ?? '').trim();
  const saltStr = String(salt ?? '').trim();
  if (!keyStr || !saltStr) {
    throw new Error('syncKey and salt are required');
  }
  return sha256Hex(`${AUTH_DOMAIN_PREFIX}${saltStr}:${keyStr}`);
}

/**
 * Constant-time comparison portable across Node 24 and Cloudflare Workers.
 */
export function constantTimeEqual(a, b) {
  const bytesA = a instanceof Uint8Array ? a : utf8Encode(String(a ?? ''));
  const bytesB = b instanceof Uint8Array ? b : utf8Encode(String(b ?? ''));
  const maxLen = Math.max(bytesA.length, bytesB.length);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < maxLen; i++) {
    const va = i < bytesA.length ? bytesA[i] : 0;
    const vb = i < bytesB.length ? bytesB[i] : 0;
    diff |= va ^ vb;
  }
  return diff === 0;
}

export async function verifySyncKey(syncKey, salt, expectedHash) {
  if (typeof syncKey !== 'string' || !syncKey.trim()) return false;
  if (typeof salt !== 'string' || !salt.trim()) return false;
  if (typeof expectedHash !== 'string' || !expectedHash.trim()) return false;
  const computed = await hashSyncKey(syncKey, salt);
  return constantTimeEqual(computed, expectedHash);
}

export function extractBearerToken(authHeader) {
  if (typeof authHeader !== 'string') return '';
  const match = authHeader.trim().match(/^Bearer\s+([^\s]+)$/i);
  return match ? match[1].trim() : '';
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isNonEmptyString(val, minLen = 1) {
  return typeof val === 'string' && val.trim().length >= minLen;
}

function hasForbiddenPlaintextKeys(obj) {
  if (!isPlainObject(obj)) return false;
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_PLAINTEXT_KEYS.has(key)) return true;
  }
  return false;
}

function isValidWrappedKeyObj(wrapObj) {
  if (!isPlainObject(wrapObj)) return false;
  if (hasForbiddenPlaintextKeys(wrapObj)) return false;
  return (
    isNonEmptyString(wrapObj.wrapped, 8) &&
    isNonEmptyString(wrapObj.salt, 8) &&
    isNonEmptyString(wrapObj.iv, 8)
  );
}

/**
 * Strictly validates that incoming payload is a client-side encrypted
 * `vardenk-e2ee-v1` envelope matching `VardenkE2EE.encryptPayload` / `isEnvelope`.
 *
 * Accepts either:
 * - Direct envelope JSON: `{ "format": "vardenk-e2ee-v1", "ciphertext": "...", "iv": "...", ... }`
 * - Wrapped JSON: `{ "envelope": { "format": "vardenk-e2ee-v1", ... } }`
 *
 * Rejects any plaintext state or non-conforming JSON with HTTP 422 `PLAIN_TEXT_FORBIDDEN`.
 */
export function validateEncryptedEnvelope(rawInput) {
  let rawText = '';
  let parsed = null;

  if (typeof rawInput === 'string') {
    rawText = rawInput;
    const rawBytes = utf8ByteLength(rawText);
    if (rawBytes > MAX_PAYLOAD_BYTES) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        error: `Payload exceeds maximum allowed size (${MAX_PAYLOAD_BYTES} bytes).`
      };
    }
    if (!rawText.trim()) {
      return {
        ok: false,
        status: 400,
        code: 'EMPTY_BODY',
        error: 'Request body must not be empty.'
      };
    }
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_JSON',
        error: 'Request body must be valid JSON.'
      };
    }
  } else if (isPlainObject(rawInput)) {
    parsed = rawInput;
    rawText = JSON.stringify(parsed);
    if (utf8ByteLength(rawText) > MAX_PAYLOAD_BYTES) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        error: `Payload exceeds maximum allowed size (${MAX_PAYLOAD_BYTES} bytes).`
      };
    }
  } else {
    return {
      ok: false,
      status: 422,
      code: 'PLAIN_TEXT_FORBIDDEN',
      error: 'Relay only accepts encrypted vardenk-e2ee-v1 JSON envelopes.'
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      status: 422,
      code: 'PLAIN_TEXT_FORBIDDEN',
      error: 'Relay only accepts encrypted vardenk-e2ee-v1 JSON object envelopes.'
    };
  }

  let candidate = parsed;

  // Support optional { envelope: { ... } } wrapper without allowing leaked plaintext sibling fields
  if (parsed.format !== PROTOCOL_VERSION && 'envelope' in parsed) {
    if (hasForbiddenPlaintextKeys(parsed)) {
      return {
        ok: false,
        status: 422,
        code: 'PLAIN_TEXT_FORBIDDEN',
        error: 'Plaintext financial or secret fields are strictly forbidden.'
      };
    }
    for (const key of Object.keys(parsed)) {
      if (!ALLOWED_WRAPPER_KEYS.has(key)) {
        return {
          ok: false,
          status: 422,
          code: 'PLAIN_TEXT_FORBIDDEN',
          error: 'Unexpected wrapper fields rejected; send a pure vardenk-e2ee-v1 envelope.'
        };
      }
    }
    if (!isPlainObject(parsed.envelope)) {
      return {
        ok: false,
        status: 422,
        code: 'PLAIN_TEXT_FORBIDDEN',
        error: 'Envelope field must be a vardenk-e2ee-v1 object.'
      };
    }
    candidate = parsed.envelope;
  }

  if (!isPlainObject(candidate) || candidate.format !== PROTOCOL_VERSION) {
    return {
      ok: false,
      status: 422,
      code: 'PLAIN_TEXT_FORBIDDEN',
      error: 'Plaintext state is forbidden; format must be "vardenk-e2ee-v1".'
    };
  }

  if (hasForbiddenPlaintextKeys(candidate)) {
    return {
      ok: false,
      status: 422,
      code: 'PLAIN_TEXT_FORBIDDEN',
      error: 'Plaintext financial or credential fields are forbidden inside encrypted envelopes.'
    };
  }

  const hasCiphertext = isNonEmptyString(candidate.ciphertext, 8);
  const hasIv = isNonEmptyString(candidate.iv, 8);
  const hasSalt = isNonEmptyString(candidate.salt, 8);
  const hasWrappedPass = candidate.wrappedKeyPass !== undefined && candidate.wrappedKeyPass !== null;
  const validWrappedPass = hasWrappedPass ? isValidWrappedKeyObj(candidate.wrappedKeyPass) : false;

  if (!hasCiphertext || !hasIv) {
    return {
      ok: false,
      status: 422,
      code: 'PLAIN_TEXT_FORBIDDEN',
      error: 'Encrypted envelope must include non-empty ciphertext and iv.'
    };
  }

  // Must match VardenkE2EE.isEnvelope: either direct salt (v1) or valid wrappedKeyPass (v2 DEK)
  if (!hasSalt && !validWrappedPass) {
    return {
      ok: false,
      status: 422,
      code: 'PLAIN_TEXT_FORBIDDEN',
      error: 'Encrypted envelope must include salt or a valid wrappedKeyPass key wrap.'
    };
  }

  if (hasWrappedPass && !validWrappedPass) {
    return {
      ok: false,
      status: 422,
      code: 'PLAIN_TEXT_FORBIDDEN',
      error: 'wrappedKeyPass object is malformed.'
    };
  }

  if (candidate.wrappedKeyRecovery !== undefined && candidate.wrappedKeyRecovery !== null) {
    if (!isValidWrappedKeyObj(candidate.wrappedKeyRecovery)) {
      return {
        ok: false,
        status: 422,
        code: 'PLAIN_TEXT_FORBIDDEN',
        error: 'wrappedKeyRecovery object is malformed.'
      };
    }
  }

  const serialized = JSON.stringify(candidate);
  const sizeBytes = utf8ByteLength(serialized);
  if (sizeBytes > MAX_PAYLOAD_BYTES) {
    return {
      ok: false,
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      error: `Encrypted envelope exceeds maximum size (${MAX_PAYLOAD_BYTES} bytes).`
    };
  }

  return {
    ok: true,
    envelope: candidate,
    serialized,
    sizeBytes
  };
}

export async function computeEtag(serializedEnvelope) {
  const hash = await sha256Hex(serializedEnvelope);
  return `"vdk-${hash.slice(0, 24)}"`;
}

export function normalizeEtag(etag) {
  return String(etag ?? '').trim().replace(/^W\//i, '').trim();
}

export function parseEtagList(headerValue) {
  if (typeof headerValue !== 'string' || !headerValue.trim()) return [];
  return headerValue
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function matchesIfNoneMatch(headerValue, currentEtag) {
  if (!headerValue || !currentEtag) return false;
  const list = parseEtagList(headerValue);
  if (list.includes('*')) return true;
  const target = normalizeEtag(currentEtag);
  return list.some((item) => normalizeEtag(item) === target);
}

export function matchesIfMatch(headerValue, currentEtag) {
  if (!headerValue || !currentEtag) return false;
  const list = parseEtagList(headerValue);
  if (list.includes('*')) return true;
  const target = String(currentEtag).trim();
  return list.some((item) => item === target || normalizeEtag(item) === normalizeEtag(target));
}

export function parseAllowedOrigins(allowedOrigins) {
  if (!allowedOrigins) return ['*'];
  if (Array.isArray(allowedOrigins)) {
    const list = allowedOrigins.map((s) => String(s || '').trim()).filter(Boolean);
    return list.length > 0 ? list : ['*'];
  }
  const list = String(allowedOrigins)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length > 0 ? list : ['*'];
}

export function buildCorsHeaders(requestOrigin, allowedOrigins = ['*']) {
  const origins = parseAllowedOrigins(allowedOrigins);
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-None-Match, If-Match',
    'Access-Control-Expose-Headers': 'ETag, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset',
    'Access-Control-Max-Age': '86400'
  };

  if (origins.includes('*')) {
    headers['Access-Control-Allow-Origin'] = '*';
  } else if (requestOrigin && origins.includes(requestOrigin)) {
    headers['Access-Control-Allow-Origin'] = requestOrigin;
    headers['Vary'] = 'Origin';
  } else {
    headers['Vary'] = 'Origin';
  }

  return headers;
}

export function buildSecurityHeaders(extra = {}) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    ...extra
  };
}

export function buildHealthPayload() {
  return {
    ok: true,
    service: SERVICE_NAME,
    protocol: PROTOCOL_VERSION,
    zeroKnowledge: true
  };
}

/**
 * In-memory sliding-window per-IP rate limiter (portable across Node and Workers).
 */
export class SlidingWindowRateLimiter {
  constructor({ maxRequests = 120, windowMs = 60_000, maxTrackedIps = 10_000 } = {}) {
    this.maxRequests = Math.max(1, Number(maxRequests) || 120);
    this.windowMs = Math.max(1000, Number(windowMs) || 60_000);
    this.maxTrackedIps = maxTrackedIps;
    this.buckets = new Map();
  }

  check(ipKey, now = Date.now()) {
    const key = String(ipKey || 'unknown');
    const cutoff = now - this.windowMs;
    let timestamps = this.buckets.get(key);
    if (!timestamps) {
      if (this.buckets.size >= this.maxTrackedIps) {
        this.prune(now);
      }
      timestamps = [];
      this.buckets.set(key, timestamps);
    }

    // Slide window
    let firstValid = 0;
    while (firstValid < timestamps.length && timestamps[firstValid] <= cutoff) {
      firstValid++;
    }
    if (firstValid > 0) {
      timestamps.splice(0, firstValid);
    }

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0] || now;
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - now);
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        resetEpochSec: Math.ceil((oldest + this.windowMs) / 1000),
        retryAfterSec: Math.ceil(retryAfterMs / 1000)
      };
    }

    timestamps.push(now);
    const oldest = timestamps[0] || now;
    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
      resetEpochSec: Math.ceil((oldest + this.windowMs) / 1000),
      retryAfterSec: 0
    };
  }

  prune(now = Date.now()) {
    const cutoff = now - this.windowMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      let firstValid = 0;
      while (firstValid < timestamps.length && timestamps[firstValid] <= cutoff) {
        firstValid++;
      }
      if (firstValid >= timestamps.length) {
        this.buckets.delete(key);
      } else if (firstValid > 0) {
        timestamps.splice(0, firstValid);
      }
    }
  }
}
