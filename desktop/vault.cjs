'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const SECRET_KEYS = new Set([
  'token',
  'githubToken',
  'syncToken',
  'syncConfig',
  'pinCode',
  'pinSalt',
  'pinIter',
  'passphrase',
  'e2eePassphrase',
  'recoveryKey'
]);
const DAILY_BACKUP_RE = /^vardenk-(\d{4}-\d{2}-\d{2})\.json$/;
const PRE_RESET_BACKUP_RE = /^vardenk-pre-reset-\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?\.json$/;
const MAX_DAILY_BACKUPS = 14;
const MAX_PRE_RESET_BACKUPS = 5;

function resolveVaultDir(documentsDir) {
  const base = String(documentsDir || '').trim();
  if (!base) {
    throw new Error('Belgelerim klasörü yolu belirtilmedi.');
  }
  return path.join(base, 'Vardenk-Yedekler');
}

function stripSecretsDeep(value) {
  if (Array.isArray(value)) {
    return value.map((item) => stripSecretsDeep(item));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (SECRET_KEYS.has(k)) continue;
    out[k] = stripSecretsDeep(v);
  }
  return out;
}

function sanitizeStateJsonForVault(rawJson) {
  let parsed;
  try {
    if (typeof rawJson === 'string') {
      parsed = JSON.parse(rawJson);
    } else if (rawJson && typeof rawJson === 'object') {
      parsed = rawJson;
    } else {
      return null;
    }
  } catch (_) {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }
  if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.transactions)) {
    return null;
  }

  const cleaned = stripSecretsDeep(parsed);
  const updatedAt = Number(cleaned._updatedAt) || Number(cleaned.updatedAt) || 0;
  const txCount = cleaned.transactions.length;
  const isSampleData = Boolean(cleaned.isSampleData);

  return {
    json: JSON.stringify(cleaned),
    updatedAt,
    txCount,
    isSampleData
  };
}

function atomicWriteFileSync(targetPath, content) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const rand = crypto.randomBytes(4).toString('hex');
  const tmpPath = `${targetPath}.tmp.${process.pid}.${rand}`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch (_) {}
    throw err;
  }
}

function formatDateParts(ts) {
  const d = new Date(Number(ts) > 0 ? Number(ts) : Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const timeStr = `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return { dateStr, timeStr };
}

function pruneBackups(vaultDir, matcher, maxKeep) {
  let entries;
  try {
    entries = fs.readdirSync(vaultDir, { withFileTypes: true });
  } catch (_) {
    return;
  }
  const matched = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!matcher.test(entry.name)) continue;
    const fullPath = path.join(vaultDir, entry.name);
    let mtimeMs = 0;
    try {
      mtimeMs = fs.statSync(fullPath).mtimeMs;
    } catch (_) {}
    matched.push({ name: entry.name, fullPath, mtimeMs });
  }
  if (matched.length <= maxKeep) return;
  matched.sort((a, b) => {
    const aKey = a.name.replace(/\.json$/i, '');
    const bKey = b.name.replace(/\.json$/i, '');
    if (bKey !== aKey) return bKey < aKey ? -1 : 1;
    return b.mtimeMs - a.mtimeMs;
  });
  for (let i = maxKeep; i < matched.length; i += 1) {
    try {
      fs.unlinkSync(matched[i].fullPath);
    } catch (_) {}
  }
}

function classifyBackupKind(fileName) {
  if (fileName === 'vardenk-latest.json') return 'latest';
  if (DAILY_BACKUP_RE.test(fileName)) return 'daily';
  if (PRE_RESET_BACKUP_RE.test(fileName)) return 'pre-reset';
  return 'other';
}

function countVaultBackupFiles(vaultDir) {
  const dir = String(vaultDir || '');
  if (!dir || !fs.existsSync(dir)) return 0;
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    let count = 0;
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const name = entry.name;
      if (!name.toLowerCase().endsWith('.json') || name.includes('.tmp.')) continue;
      count += 1;
    }
    return count;
  } catch (_) {
    return 0;
  }
}

function listVaultBackups(vaultDir) {
  const dir = String(vaultDir || '');
  if (!dir || !fs.existsSync(dir)) {
    return { ok: true, vaultDir: dir, backups: [] };
  }
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    return { ok: false, vaultDir: dir, reason: err && err.message ? err.message : 'read_failed', backups: [] };
  }

  const backups = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const fileName = entry.name;
    if (!fileName.toLowerCase().endsWith('.json') || fileName.includes('.tmp.')) continue;
    const filePath = path.join(dir, fileName);
    let raw;
    let stat;
    try {
      stat = fs.statSync(filePath);
      raw = fs.readFileSync(filePath, 'utf8');
    } catch (_) {
      continue;
    }
    const sanitized = sanitizeStateJsonForVault(raw);
    if (!sanitized) continue;
    const updatedAt = sanitized.updatedAt || Math.round(stat.mtimeMs);
    backups.push({
      fileName,
      filePath,
      sizeBytes: stat.size,
      updatedAt,
      txCount: sanitized.txCount,
      kind: classifyBackupKind(fileName),
      _mtimeMs: stat.mtimeMs
    });
  }

  backups.sort((a, b) => {
    if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt;
    if (b._mtimeMs !== a._mtimeMs) return b._mtimeMs - a._mtimeMs;
    if (a.kind === 'latest' && b.kind !== 'latest') return -1;
    if (b.kind === 'latest' && a.kind !== 'latest') return 1;
    return b.fileName < a.fileName ? -1 : (b.fileName > a.fileName ? 1 : 0);
  });

  return {
    ok: true,
    vaultDir: dir,
    backups: backups.map(({ _mtimeMs, ...rest }) => rest)
  };
}

function writeVaultBackup(vaultDir, options = {}) {
  const dir = String(vaultDir || '').trim();
  if (!dir) {
    return { ok: false, reason: 'invalid_vault_dir' };
  }
  const sanitized = sanitizeStateJsonForVault(options.stateJson);
  if (!sanitized) {
    return { ok: false, reason: 'invalid_state' };
  }

  const reason = String(options.reason || 'auto');
  const explicitUpdatedAt = Number(options.updatedAt) || 0;
  const effectiveUpdatedAt = sanitized.updatedAt || explicitUpdatedAt || Date.now();
  const { dateStr, timeStr } = formatDateParts(Date.now());

  try {
    fs.mkdirSync(dir, { recursive: true });
    const latestPath = path.join(dir, 'vardenk-latest.json');
    const dailyPath = path.join(dir, `vardenk-${dateStr}.json`);

    atomicWriteFileSync(latestPath, sanitized.json);
    atomicWriteFileSync(dailyPath, sanitized.json);
    pruneBackups(dir, DAILY_BACKUP_RE, MAX_DAILY_BACKUPS);

    let preResetPath = '';
    if (reason === 'pre-reset') {
      let preResetName = `vardenk-pre-reset-${dateStr}-${timeStr}.json`;
      preResetPath = path.join(dir, preResetName);
      let seq = 0;
      while (fs.existsSync(preResetPath)) {
        seq += 1;
        preResetName = `vardenk-pre-reset-${dateStr}-${timeStr}-${String(seq).padStart(2, '0')}.json`;
        preResetPath = path.join(dir, preResetName);
      }
      atomicWriteFileSync(preResetPath, sanitized.json);
      pruneBackups(dir, PRE_RESET_BACKUP_RE, MAX_PRE_RESET_BACKUPS);
    }

    return {
      ok: true,
      vaultDir: dir,
      filePath: latestPath,
      dailyPath,
      preResetPath: preResetPath || undefined,
      updatedAt: effectiveUpdatedAt,
      txCount: sanitized.txCount,
      backupCount: countVaultBackupFiles(dir)
    };
  } catch (err) {
    return {
      ok: false,
      vaultDir: dir,
      reason: err && err.message ? err.message : 'write_failed'
    };
  }
}

function readLatestVaultBackup(vaultDir) {
  const dir = String(vaultDir || '');
  if (!dir || !fs.existsSync(dir)) {
    return { ok: false, vaultDir: dir, backupCount: 0 };
  }

  const latestPath = path.join(dir, 'vardenk-latest.json');
  if (fs.existsSync(latestPath)) {
    try {
      const stat = fs.statSync(latestPath);
      const raw = fs.readFileSync(latestPath, 'utf8');
      const sanitized = sanitizeStateJsonForVault(raw);
      if (sanitized) {
        return {
          ok: true,
          stateJson: sanitized.json,
          updatedAt: sanitized.updatedAt || Math.round(stat.mtimeMs),
          txCount: sanitized.txCount,
          filePath: latestPath,
          fileName: 'vardenk-latest.json',
          backupCount: countVaultBackupFiles(dir),
          vaultDir: dir
        };
      }
    } catch (_) {}
  }

  const listed = listVaultBackups(dir);
  const validBackups = Array.isArray(listed.backups) ? listed.backups : [];
  const backupCount = validBackups.length;

  const fallbackCandidates = validBackups.filter((b) => b.fileName.startsWith('vardenk-'));
  const candidates = fallbackCandidates.length > 0 ? fallbackCandidates : validBackups;
  for (const cand of candidates) {
    try {
      const raw = fs.readFileSync(cand.filePath, 'utf8');
      const sanitized = sanitizeStateJsonForVault(raw);
      if (sanitized) {
        return {
          ok: true,
          stateJson: sanitized.json,
          updatedAt: cand.updatedAt,
          txCount: sanitized.txCount,
          filePath: cand.filePath,
          fileName: cand.fileName,
          backupCount,
          vaultDir: dir
        };
      }
    } catch (_) {}
  }

  return { ok: false, vaultDir: dir, backupCount };
}

function readVaultBackupByName(vaultDir, fileName) {
  const dir = String(vaultDir || '').trim();
  const cleanName = String(fileName || '').trim();
  if (!dir) {
    return { ok: false, reason: 'invalid_vault_dir' };
  }
  if (
    !cleanName ||
    cleanName !== path.basename(cleanName) ||
    cleanName.includes('..') ||
    cleanName.includes('/') ||
    cleanName.includes('\\') ||
    !cleanName.toLowerCase().endsWith('.json') ||
    cleanName.includes('.tmp.')
  ) {
    return { ok: false, reason: 'invalid_filename' };
  }

  const resolvedVault = path.resolve(dir);
  const targetPath = path.resolve(resolvedVault, cleanName);
  const rel = path.relative(resolvedVault, targetPath);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || path.dirname(targetPath) !== resolvedVault) {
    return { ok: false, reason: 'path_traversal' };
  }

  if (!fs.existsSync(targetPath)) {
    return { ok: false, reason: 'not_found' };
  }

  try {
    const stat = fs.statSync(targetPath);
    if (!stat.isFile()) {
      return { ok: false, reason: 'not_a_file' };
    }
    const raw = fs.readFileSync(targetPath, 'utf8');
    const sanitized = sanitizeStateJsonForVault(raw);
    if (!sanitized) {
      return { ok: false, reason: 'invalid_state' };
    }
    return {
      ok: true,
      stateJson: sanitized.json,
      updatedAt: sanitized.updatedAt || Math.round(stat.mtimeMs),
      txCount: sanitized.txCount,
      fileName: cleanName,
      filePath: targetPath
    };
  } catch (err) {
    return { ok: false, reason: err && err.message ? err.message : 'read_failed' };
  }
}

module.exports = {
  resolveVaultDir,
  sanitizeStateJsonForVault,
  writeVaultBackup,
  readLatestVaultBackup,
  listVaultBackups,
  readVaultBackupByName
};
