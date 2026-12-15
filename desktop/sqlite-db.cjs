'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

let sqliteMod = null;
try {
  sqliteMod = require('node:sqlite');
} catch (_) {
  sqliteMod = null;
}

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
const MAX_SNAPSHOTS = 20;

const TR_FOLD_MAP = {
  '\u0130': 'i', // İ
  I: 'i',
  '\u0131': 'i', // ı
  '\u015e': 's', // Ş
  '\u015f': 's', // ş
  '\u011e': 'g', // Ğ
  '\u011f': 'g', // ğ
  '\u00dc': 'u', // Ü
  '\u00fc': 'u', // ü
  '\u00d6': 'o', // Ö
  '\u00f6': 'o', // ö
  '\u00c7': 'c', // Ç
  '\u00e7': 'c'  // ç
};

function foldTurkishForFts(str) {
  const raw = String(str || '');
  if (!raw) return '';
  let mapped = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    mapped += Object.prototype.hasOwnProperty.call(TR_FOLD_MAP, ch) ? TR_FOLD_MAP[ch] : ch;
  }
  return mapped
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function buildFtsMatchQuery(rawQuery) {
  const folded = foldTurkishForFts(rawQuery);
  if (!folded) return '';
  const tokens = folded
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9]/g, ''))
    .filter(Boolean);
  if (tokens.length === 0) return '';
  return tokens.map((tok) => `"${tok}"*`).join(' ');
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

function sanitizeStateForStorage(stateOrJson) {
  let parsed;
  try {
    if (typeof stateOrJson === 'string') {
      parsed = JSON.parse(stateOrJson);
    } else if (stateOrJson && typeof stateOrJson === 'object') {
      parsed = stateOrJson;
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
  const updatedAt = Number(cleaned._updatedAt) || Number(cleaned.updatedAt) || Date.now();
  return {
    state: cleaned,
    json: JSON.stringify(cleaned),
    updatedAt,
    txCount: cleaned.transactions.length
  };
}

function elapsedSinceMs(startNs) {
  const diffNs = process.hrtime.bigint() - startNs;
  return Number((Number(diffNs) / 1e6).toFixed(2));
}

function getDbFileBytes(dbPath) {
  if (!dbPath || dbPath === ':memory:') return 0;
  try {
    let total = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0;
    const walPath = `${dbPath}-wal`;
    if (fs.existsSync(walPath)) {
      total += fs.statSync(walPath).size;
    }
    return total;
  } catch (_) {
    return 0;
  }
}

function extractItemsText(tx) {
  if (Array.isArray(tx.items) && tx.items.length > 0) {
    return tx.items
      .map((it) => {
        if (!it || typeof it !== 'object') return '';
        return [it.name, it.title, it.brand, it.merchant].filter(Boolean).join(' ');
      })
      .filter(Boolean)
      .join(' ');
  }
  return String(tx.itemsText || '');
}

function createUnavailableEngine(reason = 'sqlite_unavailable') {
  const fail = async () => ({ ok: false, available: false, reason });
  return {
    available: false,
    syncFromState: fail,
    loadState: fail,
    searchTransactions: fail,
    getMultiYearAnalytics: fail,
    getStats: () => ({ ok: false, available: false, reason }),
    saveSnapshot: fail,
    listSnapshots: () => ({ ok: false, available: false, reason, snapshots: [] }),
    getSnapshot: () => ({ ok: false, available: false, reason }),
    close: () => {}
  };
}

function openSqliteEngine(dbPath) {
  if (!sqliteMod || typeof sqliteMod.DatabaseSync !== 'function') {
    return createUnavailableEngine('node_sqlite_unavailable');
  }

  const targetPath = String(dbPath || '').trim() || ':memory:';
  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new sqliteMod.DatabaseSync(targetPath);
  let closed = false;

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA temp_store = MEMORY;

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      year INTEGER NOT NULL,
      month_key TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      category_id TEXT NOT NULL,
      merchant_id TEXT NOT NULL,
      method TEXT NOT NULL,
      horizon TEXT NOT NULL,
      note TEXT NOT NULL,
      items_text TEXT NOT NULL,
      reviewed INTEGER NOT NULL,
      source TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      raw_json TEXT NOT NULL,
      profile_id TEXT NOT NULL DEFAULT 'personal'
    );

    CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date DESC);
    CREATE INDEX IF NOT EXISTS idx_tx_year_type ON transactions(year, type);
    CREATE INDEX IF NOT EXISTS idx_tx_month_type ON transactions(month_key, type);
    CREATE INDEX IF NOT EXISTS idx_tx_cat_year ON transactions(category_id, year);
    CREATE INDEX IF NOT EXISTS idx_tx_merchant ON transactions(merchant_id);

    CREATE VIRTUAL TABLE IF NOT EXISTS transactions_fts USING fts5(
      id UNINDEXED,
      search_text,
      tokenize='unicode61'
    );

    CREATE TABLE IF NOT EXISTS snapshots (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      reason TEXT NOT NULL,
      label TEXT NOT NULL,
      tx_count INTEGER NOT NULL,
      state_json TEXT NOT NULL
    );
  `);

  // Safe schema migration for existing pre-v4.3.0 databases BEFORE creating idx_tx_profile_year
  const txCols = db.prepare('PRAGMA table_info(transactions)').all();
  const hasProfileIdCol = Array.isArray(txCols) && txCols.some((c) => c && c.name === 'profile_id');
  if (!hasProfileIdCol) {
    db.exec("ALTER TABLE transactions ADD COLUMN profile_id TEXT NOT NULL DEFAULT 'personal'");
    const existingRows = db.prepare('SELECT id, raw_json FROM transactions').all();
    if (existingRows.length > 0) {
      const stmtBackfillProfile = db.prepare('UPDATE transactions SET profile_id = ? WHERE id = ?');
      db.exec('BEGIN IMMEDIATE');
      try {
        for (let i = 0; i < existingRows.length; i += 1) {
          const row = existingRows[i];
          let pid = 'personal';
          try {
            const parsed = JSON.parse(String(row.raw_json || '{}'));
            if (parsed && typeof parsed.profileId === 'string' && parsed.profileId.trim()) {
              pid = parsed.profileId.trim();
            }
          } catch (_) {}
          if (pid !== 'personal') {
            stmtBackfillProfile.run(pid, row.id);
          }
        }
        db.exec('COMMIT');
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch (_) {}
        throw err;
      }
    }
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_tx_profile_year ON transactions(profile_id, year)');

  let journalMode = 'unknown';
  try {
    const jmRow = db.prepare('PRAGMA journal_mode').get();
    journalMode = jmRow && jmRow.journal_mode ? String(jmRow.journal_mode).toLowerCase() : 'unknown';
  } catch (_) {}

  const stmtUpsertMeta = db.prepare(`
    INSERT INTO meta(key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  const stmtGetMeta = db.prepare('SELECT value, updated_at FROM meta WHERE key = ?');
  const stmtClearTx = db.prepare('DELETE FROM transactions');
  const stmtClearFts = db.prepare('DELETE FROM transactions_fts');
  const stmtDeleteTxById = db.prepare('DELETE FROM transactions WHERE id = ?');
  const stmtDeleteFtsById = db.prepare('DELETE FROM transactions_fts WHERE id = ?');
  const stmtInsertTx = db.prepare(`
    INSERT OR REPLACE INTO transactions(
      id, date, year, month_key, type, title, amount, category_id,
      merchant_id, method, horizon, note, items_text, reviewed, source, updated_at, raw_json, profile_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const stmtInsertFts = db.prepare('INSERT INTO transactions_fts(id, search_text) VALUES (?, ?)');
  const stmtCountYears = db.prepare('SELECT COUNT(DISTINCT year) AS cnt FROM transactions WHERE year > 0');
  const stmtCountTx = db.prepare('SELECT COUNT(*) AS cnt FROM transactions');
  const stmtCountSnaps = db.prepare('SELECT COUNT(*) AS cnt FROM snapshots');

  function ensureOpen() {
    if (closed) {
      throw new Error('SQLite motoru kapatılmış.');
    }
  }

  function insertSingleTx(tx, fallbackIndex, updatedAt) {
    if (!tx || typeof tx !== 'object') return;
    const id = String(tx.id || `tx-${fallbackIndex + 1}`);
    const date = String(tx.date || '');
    const parsedYear = Number.parseInt(date.slice(0, 4), 10);
    const year = Number.isInteger(parsedYear) && parsedYear > 0 ? parsedYear : 0;
    const monthKey = date.length >= 7 ? date.slice(0, 7) : '';
    const type = String(tx.type || 'expense');
    const title = String(tx.title || '');
    const amount = Number(tx.amount) || 0;
    const categoryId = String(tx.categoryId || tx.category || '');
    const merchantId = String(tx.merchantId || tx.merchant || '');
    const method = String(tx.method || '');
    const horizon = String(tx.horizon || '');
    const note = String(tx.note || '');
    const itemsText = extractItemsText(tx);
    const reviewed = tx.reviewed ? 1 : 0;
    const source = String(tx.source || '');
    const txUpdatedAt = Number(tx.updatedAt || tx._updatedAt || updatedAt) || updatedAt;
    const profileId = (typeof tx.profileId === 'string' && tx.profileId.trim()) ? tx.profileId.trim() : 'personal';

    stmtInsertTx.run(
      id,
      date,
      year,
      monthKey,
      type,
      title,
      amount,
      categoryId,
      merchantId,
      method,
      horizon,
      note,
      itemsText,
      reviewed,
      source,
      txUpdatedAt,
      JSON.stringify(tx),
      profileId
    );

    const foldedSearch = foldTurkishForFts([title, note, itemsText, method, date].filter(Boolean).join(' '));
    stmtInsertFts.run(id, foldedSearch);
  }

  function rebuildAllTransactions(txs, updatedAt) {
    stmtClearTx.run();
    stmtClearFts.run();
    for (let i = 0; i < txs.length; i += 1) {
      insertSingleTx(txs[i], i, updatedAt);
    }
  }

  function syncFromState(stateOrJson, options = {}) {
    ensureOpen();
    const startNs = process.hrtime.bigint();
    const sanitized = sanitizeStateForStorage(stateOrJson);
    if (!sanitized) {
      return { ok: false, reason: 'invalid_state' };
    }

    const opts = options && typeof options === 'object' ? options : {};
    const { state, json, updatedAt } = sanitized;
    const txs = state.transactions;
    const dirtySet = new Set(
      (Array.isArray(opts.dirtyTxIds) ? opts.dirtyTxIds : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    );
    const deletedSet = new Set(
      (Array.isArray(opts.deletedTxIds) ? opts.deletedTxIds : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    );
    const wantIncremental = Boolean(opts.incremental);
    let usedIncremental = false;

    db.exec('BEGIN IMMEDIATE');
    try {
      const existingCount = Number((stmtCountTx.get() || {}).cnt || 0);
      const hasChanges = dirtySet.size > 0 || deletedSet.size > 0;

      if (wantIncremental && existingCount > 0 && txs.length > 0 && hasChanges) {
        for (const delId of deletedSet) {
          stmtDeleteTxById.run(delId);
          stmtDeleteFtsById.run(delId);
        }

        const matchedDirty = new Set();
        if (dirtySet.size > 0) {
          for (let i = 0; i < txs.length; i += 1) {
            const tx = txs[i];
            if (!tx || typeof tx !== 'object') continue;
            const id = String(tx.id || `tx-${i + 1}`);
            if (!dirtySet.has(id)) continue;
            matchedDirty.add(id);
            stmtDeleteFtsById.run(id);
            insertSingleTx(tx, i, updatedAt);
          }
          for (const id of dirtySet) {
            if (!matchedDirty.has(id)) {
              stmtDeleteTxById.run(id);
              stmtDeleteFtsById.run(id);
            }
          }
        }

        const afterCount = Number((stmtCountTx.get() || {}).cnt || 0);
        if (afterCount !== txs.length) {
          rebuildAllTransactions(txs, updatedAt);
          usedIncremental = false;
        } else {
          usedIncremental = true;
        }
      } else if (wantIncremental && !hasChanges && existingCount === txs.length && existingCount > 0) {
        usedIncremental = true;
      } else {
        rebuildAllTransactions(txs, updatedAt);
        usedIncremental = false;
      }

      stmtUpsertMeta.run('state_json', json, updatedAt);
      stmtUpsertMeta.run('updated_at', String(updatedAt), updatedAt);
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch (_) {}
      throw err;
    }

    const yearRow = stmtCountYears.get();
    const txRow = stmtCountTx.get();
    return {
      ok: true,
      incremental: usedIncremental,
      txCount: Number((txRow && txRow.cnt) || 0),
      yearCount: Number((yearRow && yearRow.cnt) || 0),
      elapsedMs: elapsedSinceMs(startNs),
      engine: 'node:sqlite',
      ftsMode: 'fts5',
      dbBytes: getDbFileBytes(targetPath)
    };
  }

  function loadState() {
    ensureOpen();
    const row = stmtGetMeta.get('state_json');
    if (!row || !row.value) {
      return { ok: false, reason: 'not_found' };
    }
    const sanitized = sanitizeStateForStorage(String(row.value));
    if (!sanitized) {
      return { ok: false, reason: 'invalid_state' };
    }
    return {
      ok: true,
      stateJson: sanitized.json,
      updatedAt: Number(row.updated_at) || sanitized.updatedAt,
      txCount: sanitized.txCount
    };
  }

  function searchTransactions(filters = {}) {
    ensureOpen();
    const startNs = process.hrtime.bigint();
    const f = filters && typeof filters === 'object' ? filters : {};

    const whereClauses = [];
    const params = [];

    const matchQuery = buildFtsMatchQuery(f.query);
    if (matchQuery) {
      whereClauses.push('t.id IN (SELECT id FROM transactions_fts WHERE transactions_fts MATCH ?)');
      params.push(matchQuery);
    }

    const rawProfileId = typeof f.profileId === 'string' ? f.profileId.trim() : '';
    if (rawProfileId && rawProfileId !== 'all') {
      whereClauses.push('t.profile_id = ?');
      params.push(rawProfileId);
    }

    const yearNum = Number(f.year);
    if (Number.isInteger(yearNum) && yearNum > 0) {
      whereClauses.push('t.year = ?');
      params.push(yearNum);
    }

    if (f.monthKey && f.monthKey !== 'all') {
      whereClauses.push('t.month_key = ?');
      params.push(String(f.monthKey));
    }

    if (f.type && f.type !== 'all') {
      whereClauses.push('t.type = ?');
      params.push(String(f.type));
    }

    if (f.categoryId && f.categoryId !== 'all') {
      whereClauses.push('t.category_id = ?');
      params.push(String(f.categoryId));
    }

    if (f.merchantId && f.merchantId !== 'all') {
      whereClauses.push('t.merchant_id = ?');
      params.push(String(f.merchantId));
    }

    if (f.method && f.method !== 'all') {
      whereClauses.push('t.method = ?');
      params.push(String(f.method));
    }

    if (f.onlyUnreviewed) {
      whereClauses.push('t.reviewed = 0');
    }

    if (f.onlyWithItems) {
      whereClauses.push("t.items_text != ''");
    }

    const fromSql = 'FROM transactions t';
    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const sortMap = {
      'date-desc': 't.date DESC, t.rowid DESC',
      'date-asc': 't.date ASC, t.rowid ASC',
      'amount-desc': 't.amount DESC, t.date DESC',
      'amount-asc': 't.amount ASC, t.date DESC'
    };
    const orderBy = sortMap[String(f.sort || 'date-desc')] || sortMap['date-desc'];
    const limit = Math.min(5000, Math.max(1, Number.parseInt(f.limit, 10) || 200));
    const offset = Math.max(0, Number.parseInt(f.offset, 10) || 0);

    const aggRow = db.prepare(`
      SELECT
        COUNT(*) AS totalCount,
        COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS totalIncome,
        COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS totalExpense
      ${fromSql}
      ${whereSql}
    `).get(...params);

    const idRows = db.prepare(`
      SELECT t.id
      ${fromSql}
      ${whereSql}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);

    return {
      ok: true,
      ids: idRows.map((r) => String(r.id)),
      totalCount: Number((aggRow && aggRow.totalCount) || 0),
      totalIncome: Number((aggRow && aggRow.totalIncome) || 0),
      totalExpense: Number((aggRow && aggRow.totalExpense) || 0),
      elapsedMs: elapsedSinceMs(startNs),
      engine: 'node:sqlite',
      ftsMode: 'fts5'
    };
  }

  function getMultiYearAnalytics(options = {}) {
    ensureOpen();
    const startNs = process.hrtime.bigint();
    const opts = options && typeof options === 'object' ? options : {};
    const requestedYear = Number(opts.year);
    const hasRequestedYear = Number.isInteger(requestedYear) && requestedYear > 0;
    const rawProfileId = typeof opts.profileId === 'string' ? opts.profileId.trim() : '';
    const hasProfileFilter = Boolean(rawProfileId && rawProfileId !== 'all');
    const profileWhere = hasProfileFilter ? 'WHERE profile_id = ?' : '';
    const profileAnd = hasProfileFilter ? 'AND profile_id = ?' : '';
    const profileParams = hasProfileFilter ? [rawProfileId] : [];

    const totals = db.prepare(`
      SELECT
        COUNT(*) AS txCount,
        COUNT(DISTINCT CASE WHEN year > 0 THEN year END) AS yearCount,
        COALESCE(MIN(NULLIF(date, '')), '') AS firstDate,
        COALESCE(MAX(NULLIF(date, '')), '') AS lastDate,
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS totalIncome,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS totalExpense
      FROM transactions
      ${profileWhere}
    `).get(...profileParams) || {};

    const yearlyRows = db.prepare(`
      SELECT
        year,
        COUNT(*) AS txCount,
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
      FROM transactions
      WHERE year > 0 ${profileAnd}
      GROUP BY year
      ORDER BY year DESC
    `).all(...profileParams);

    const yearly = yearlyRows.map((r) => {
      const income = Number(r.income || 0);
      const expense = Number(r.expense || 0);
      return {
        year: Number(r.year),
        txCount: Number(r.txCount || 0),
        income,
        expense,
        net: income - expense
      };
    });

    const targetYear = hasRequestedYear
      ? requestedYear
      : (yearly.length > 0 ? yearly[0].year : new Date().getFullYear());

    const monthlyRows = db.prepare(`
      SELECT
        month_key AS monthKey,
        COUNT(*) AS txCount,
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
      FROM transactions
      WHERE year = ? AND month_key != '' ${profileAnd}
      GROUP BY month_key
      ORDER BY month_key ASC
    `).all(targetYear, ...profileParams);

    const monthly = monthlyRows.map((r) => {
      const income = Number(r.income || 0);
      const expense = Number(r.expense || 0);
      return {
        monthKey: String(r.monthKey),
        txCount: Number(r.txCount || 0),
        income,
        expense,
        net: income - expense
      };
    });

    const catParams = [];
    let catWhere = '';
    if (hasRequestedYear) {
      catWhere += ' AND year = ?';
      catParams.push(requestedYear);
    }
    if (hasProfileFilter) {
      catWhere += ' AND profile_id = ?';
      catParams.push(rawProfileId);
    }
    const topCategories = db.prepare(`
      SELECT
        category_id AS categoryId,
        COUNT(*) AS txCount,
        COALESCE(SUM(amount), 0) AS totalAmount
      FROM transactions
      WHERE type = 'expense' AND category_id != '' ${catWhere}
      GROUP BY category_id
      ORDER BY totalAmount DESC
      LIMIT 12
    `).all(...catParams).map((r) => ({
      categoryId: String(r.categoryId),
      txCount: Number(r.txCount || 0),
      totalAmount: Number(r.totalAmount || 0)
    }));

    const topMerchants = db.prepare(`
      SELECT
        merchant_id AS merchantId,
        COUNT(*) AS txCount,
        COALESCE(SUM(amount), 0) AS totalAmount
      FROM transactions
      WHERE type = 'expense' AND merchant_id != '' ${catWhere}
      GROUP BY merchant_id
      ORDER BY totalAmount DESC
      LIMIT 12
    `).all(...catParams).map((r) => ({
      merchantId: String(r.merchantId),
      txCount: Number(r.txCount || 0),
      totalAmount: Number(r.totalAmount || 0)
    }));

    return {
      ok: true,
      profileId: hasProfileFilter ? rawProfileId : 'all',
      targetYear,
      yearly,
      monthly,
      topCategories,
      topMerchants,
      txCount: Number(totals.txCount || 0),
      yearCount: Number(totals.yearCount || 0),
      firstDate: String(totals.firstDate || ''),
      lastDate: String(totals.lastDate || ''),
      totalIncome: Number(totals.totalIncome || 0),
      totalExpense: Number(totals.totalExpense || 0),
      elapsedMs: elapsedSinceMs(startNs),
      engine: 'node:sqlite',
      ftsMode: 'fts5'
    };
  }

  function getStats() {
    ensureOpen();
    const txRow = stmtCountTx.get();
    const yearRow = stmtCountYears.get();
    const snapRow = stmtCountSnaps.get();
    return {
      ok: true,
      available: true,
      supportsProfileFilter: true,
      engine: 'node:sqlite',
      ftsMode: 'fts5',
      journalMode,
      dbPath: targetPath,
      dbBytes: getDbFileBytes(targetPath),
      txCount: Number((txRow && txRow.cnt) || 0),
      yearCount: Number((yearRow && yearRow.cnt) || 0),
      snapshotCount: Number((snapRow && snapRow.cnt) || 0)
    };
  }

  function saveSnapshot(stateOrJson, reason = 'manual', label = '') {
    ensureOpen();
    const sanitized = sanitizeStateForStorage(stateOrJson);
    if (!sanitized) {
      return { ok: false, reason: 'invalid_state' };
    }
    const now = Date.now();
    const id = `snap-${now}-${crypto.randomBytes(3).toString('hex')}`;
    const safeReason = String(reason || 'manual');
    const safeLabel = String(label || safeReason);

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`
        INSERT INTO snapshots(id, created_at, reason, label, tx_count, state_json)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, now, safeReason, safeLabel, sanitized.txCount, sanitized.json);

      db.prepare(`
        DELETE FROM snapshots
        WHERE id NOT IN (
          SELECT id FROM snapshots ORDER BY created_at DESC, rowid DESC LIMIT ?
        )
      `).run(MAX_SNAPSHOTS);
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch (_) {}
      throw err;
    }

    return {
      ok: true,
      id,
      createdAt: now,
      reason: safeReason,
      label: safeLabel,
      txCount: sanitized.txCount
    };
  }

  function listSnapshots() {
    ensureOpen();
    const rows = db.prepare(`
      SELECT id, created_at AS createdAt, reason, label, tx_count AS txCount
      FROM snapshots
      ORDER BY created_at DESC, rowid DESC
      LIMIT ?
    `).all(MAX_SNAPSHOTS);
    return {
      ok: true,
      snapshots: rows.map((r) => ({
        id: String(r.id),
        createdAt: Number(r.createdAt || 0),
        reason: String(r.reason || ''),
        label: String(r.label || ''),
        txCount: Number(r.txCount || 0)
      }))
    };
  }

  function getSnapshot(id) {
    ensureOpen();
    const row = db.prepare(`
      SELECT id, created_at AS createdAt, reason, label, tx_count AS txCount, state_json AS stateJson
      FROM snapshots
      WHERE id = ?
    `).get(String(id || ''));
    if (!row) {
      return { ok: false, reason: 'not_found' };
    }
    return {
      ok: true,
      id: String(row.id),
      createdAt: Number(row.createdAt || 0),
      reason: String(row.reason || ''),
      label: String(row.label || ''),
      txCount: Number(row.txCount || 0),
      stateJson: String(row.stateJson || '')
    };
  }

  function close() {
    if (closed) return;
    closed = true;
    try {
      db.close();
    } catch (_) {}
  }

  return {
    available: true,
    syncFromState,
    loadState,
    searchTransactions,
    getMultiYearAnalytics,
    getStats,
    saveSnapshot,
    listSnapshots,
    getSnapshot,
    close
  };
}

module.exports = {
  foldTurkishForFts,
  buildFtsMatchQuery,
  sanitizeStateForStorage,
  openSqliteEngine
};
