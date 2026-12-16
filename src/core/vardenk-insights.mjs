// Vardenk Core Module: Recurring expense grouping and subscription price-rise insights.
// Vardenk çekirdek modülü: Tekrarlayan gider gruplama ve abonelik zam uyarıları (sıfır bağımlılık).

const DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_AMOUNT = 1e12;
const DEFAULT_EXPENSE_TITLE = 'Düzenli Ödeme';
const DEFAULT_SUBSCRIPTION_TITLE = 'Abonelik';
const DEFAULT_MAX_ITEMS = 4;
const DEFAULT_MIN_CHANGE_PCT = 3;
const DEFAULT_MIN_CHANGE_AMOUNT = 1;

function isRecord(value) {
  return value !== null && typeof value === 'object';
}

function toArray(value) {
  return Array.isArray(value) ? value : [];
}

function cleanText(value) {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function normalizeText(value) {
  // tr-TR küçültmede ASCII I -> ı olur; eşleştirmede I/İ/ı ayrımını kaldır.
  return cleanText(value)
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/\s+/g, ' ')
    .trim();
}

function foldTitle(value) {
  return normalizeText(value)
    .replace(/[0-9]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasId(value) {
  return value !== undefined && value !== null && String(value).trim() !== '';
}

function parsePositiveAmount(value) {
  let amount = NaN;
  if (typeof value === 'number') amount = value;
  else if (typeof value === 'string' && value.trim() !== '') amount = Number(value);
  return Number.isFinite(amount) && amount > 0 && amount <= MAX_AMOUNT ? amount : 0;
}

function isValidDate(value) {
  if (typeof value !== 'string') return false;
  const m = value.match(DATE_PREFIX_RE);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysByMonth = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= daysByMonth[month - 1];
}

function round2(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function parseThreshold(value, fallback) {
  let amount = NaN;
  if (typeof value === 'number') amount = value;
  else if (typeof value === 'string' && value.trim() !== '') amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return fallback;
  return amount;
}

function compareTr(a, b) {
  return String(a).localeCompare(String(b), 'tr-TR');
}

function resolveMaxItems(value) {
  if (value === undefined || value === null) return DEFAULT_MAX_ITEMS;
  let amount = NaN;
  if (typeof value === 'number') amount = value;
  else if (typeof value === 'string' && value.trim() !== '') amount = Number(value);
  if (Number.isNaN(amount)) return DEFAULT_MAX_ITEMS;
  if (amount <= 0) return 0;
  if (!Number.isFinite(amount)) return DEFAULT_MAX_ITEMS;
  return Math.floor(amount);
}

function collectKnownKeys(subscriptions, bills) {
  const known = new Set();
  for (const list of [subscriptions, bills]) {
    for (const item of list) {
      if (!isRecord(item)) continue;
      const merchantId = normalizeText(item.merchantId);
      if (merchantId) known.add(merchantId);
      const title = normalizeText(item.title);
      if (title) known.add(title);
      const foldedTitle = foldTitle(item.title);
      if (foldedTitle) known.add(foldedTitle);
    }
  }
  return known;
}

function collectDismissedKeys(dismissed) {
  const keys = new Set();
  for (const item of dismissed) {
    const raw = typeof item === 'string' ? item : (isRecord(item) && typeof item.key === 'string' ? item.key : '');
    if (!raw) continue;
    keys.add(raw);
    // Eski sürümde kaydedilmiş başlık anahtarları tr-TR I/ı farkı taşıyabilir.
    if (raw.startsWith('t:')) keys.add(`t:${normalizeText(raw.slice(2))}`);
  }
  return keys;
}

function describeRecurringTransaction(tx, resolveMerchant) {
  let merchantId = '';
  let title = '';

  if (resolveMerchant) {
    let resolved = null;
    try {
      resolved = resolveMerchant(tx);
    } catch (_) {
      resolved = null;
    }
    if (resolved && typeof resolved === 'object' && hasId(resolved.id)) {
      merchantId = cleanText(String(resolved.id));
      title = cleanText(resolved.name) || cleanText(tx.title);
    }
  }

  if (merchantId) {
    if (!title) title = DEFAULT_EXPENSE_TITLE;
    return { key: `m:${merchantId}`, merchantId, title };
  }

  title = cleanText(tx.title) || cleanText(tx.merchant);
  if (!title) return null;
  const folded = foldTitle(title);
  if (!folded) return null;
  return { key: `t:${folded}`, merchantId: '', title };
}

function collectRecurringRecords(transactions, resolveMerchant) {
  const records = [];
  for (let index = 0; index < transactions.length; index += 1) {
    const tx = transactions[index];
    if (!isRecord(tx) || tx.type !== 'expense') continue;
    if (!isValidDate(tx.date)) continue;
    const amount = parsePositiveAmount(tx.amount);
    if (!(amount > 0)) continue;

    let info = null;
    try {
      info = describeRecurringTransaction(tx, resolveMerchant);
    } catch (_) {
      info = null;
    }
    if (!info) continue;

    const day = Number(tx.date.slice(8, 10));
    records.push({
      key: info.key,
      merchantId: info.merchantId,
      title: info.title,
      amount,
      date: tx.date,
      month: tx.date.slice(0, 7),
      day: Number.isFinite(day) ? day : NaN,
      index
    });
  }

  records.sort((a, b) => {
    if (a.date < b.date) return -1;
    if (a.date > b.date) return 1;
    return a.index - b.index;
  });
  return records;
}

function groupRecords(records) {
  const groups = new Map();
  for (const rec of records) {
    let group = groups.get(rec.key);
    if (!group) {
      group = {
        key: rec.key,
        merchantId: rec.merchantId,
        title: rec.title,
        count: 0,
        total: 0,
        dayTotal: 0,
        dayCount: 0,
        months: new Map()
      };
      groups.set(rec.key, group);
    }
    if (group.title === DEFAULT_EXPENSE_TITLE && rec.title !== DEFAULT_EXPENSE_TITLE) {
      group.title = rec.title;
    }
    group.count += 1;
    group.total += rec.amount;
    const bucket = group.months.get(rec.month);
    if (bucket) {
      bucket.sum += rec.amount;
      bucket.count += 1;
    } else {
      group.months.set(rec.month, { sum: rec.amount, count: 1 });
    }
    if (Number.isFinite(rec.day)) {
      group.dayTotal += rec.day;
      group.dayCount += 1;
    }
  }
  return groups;
}

function summarizeRecurringGroup(group) {
  const monthKeys = Array.from(group.months.keys()).sort();
  if (monthKeys.length < 2) return null;

  const firstBucket = group.months.get(monthKeys[0]);
  const latestBucket = group.months.get(monthKeys[monthKeys.length - 1]);
  const firstAvg = firstBucket.sum / firstBucket.count;
  const latestAvg = latestBucket.sum / latestBucket.count;
  const avgAmount = round2(group.total / group.count);
  const firstAmount = round2(firstAvg);
  const latestAmount = round2(latestAvg);
  const rawDiff = latestAvg - firstAvg;
  const rawPct = (rawDiff / firstAvg) * 100;
  const priceRose = rawPct >= 3 - 1e-9 && rawDiff >= 1 - 1e-9;
  const changePct = priceRose ? Math.round(rawPct) : 0;
  const recommendedAmount = priceRose ? latestAmount : avgAmount;
  const yearly = round2(recommendedAmount * 12);

  let dueDay = 1;
  if (group.dayCount > 0) {
    dueDay = Math.min(28, Math.max(1, Math.round(group.dayTotal / group.dayCount)));
  }

  return {
    key: group.key,
    merchantId: group.merchantId,
    title: group.title,
    monthCount: monthKeys.length,
    avgAmount,
    firstAmount,
    latestAmount,
    recommendedAmount,
    changePct,
    priceRose,
    yearly,
    dueDay
  };
}

export function groupRecurringExpenses(options = {}) {
  try {
    const opts = isRecord(options) ? options : {};
    const limit = resolveMaxItems(opts.maxItems);
    if (limit <= 0) return [];

    const resolveMerchant = typeof opts.resolveMerchant === 'function' ? opts.resolveMerchant : null;
    const records = collectRecurringRecords(toArray(opts.transactions), resolveMerchant);
    if (records.length === 0) return [];

    const knownKeys = collectKnownKeys(toArray(opts.subscriptions), toArray(opts.bills));
    const dismissedKeys = collectDismissedKeys(toArray(opts.dismissed));
    const groups = groupRecords(records);
    const results = [];

    for (const group of groups.values()) {
      const normalizedMerchantId = normalizeText(group.merchantId);
      const normalizedTitle = normalizeText(group.title);
      const foldedTitle = foldTitle(group.title);
      const isKnown = (normalizedMerchantId && knownKeys.has(normalizedMerchantId)) ||
        (normalizedTitle && knownKeys.has(normalizedTitle)) ||
        (foldedTitle && knownKeys.has(foldedTitle));
      if (isKnown || dismissedKeys.has(group.key)) continue;

      const summary = summarizeRecurringGroup(group);
      if (summary) results.push(summary);
    }

    results.sort((a, b) => {
      if (a.priceRose !== b.priceRose) return a.priceRose ? -1 : 1;
      if (b.monthCount !== a.monthCount) return b.monthCount - a.monthCount;
      if (b.avgAmount !== a.avgAmount) return b.avgAmount - a.avgAmount;
      return compareTr(a.key, b.key);
    });

    return results.slice(0, limit);
  } catch (_) {
    return [];
  }
}

function collectValidExpenses(transactions) {
  const expenses = [];
  for (const tx of transactions) {
    if (!isRecord(tx) || tx.type !== 'expense') continue;
    if (!isValidDate(tx.date)) continue;
    const amount = parsePositiveAmount(tx.amount);
    if (!(amount > 0)) continue;
    expenses.push({
      tx,
      date: tx.date,
      month: tx.date.slice(0, 7),
      amount,
      title: normalizeText(tx.title) || normalizeText(tx.merchant)
    });
  }
  return expenses;
}

function buildSubscriptionExpenseMatches(subscriptions, expenses) {
  const activeSubs = [];
  const seenIds = new Set();
  for (const sub of subscriptions) {
    if (!isRecord(sub) || sub.active !== true || !hasId(sub.id)) continue;
    const idKey = String(sub.id);
    if (seenIds.has(idKey)) continue;
    seenIds.add(idKey);
    activeSubs.push(sub);
  }
  const matchesBySub = new Map();
  const claimed = new Set();
  for (const sub of activeSubs) matchesBySub.set(String(sub.id), []);

  // 1) Açık subId bağı en güçlü sinyaldir (sayısal/metin kimlik aynı kabul edilir).
  for (let i = 0; i < expenses.length; i += 1) {
    const sid = expenses[i].tx.subId;
    const sidKey = (sid === undefined || sid === null) ? '' : String(sid);
    if (sidKey && matchesBySub.has(sidKey)) {
      matchesBySub.get(sidKey).push(expenses[i]);
      claimed.add(i);
    }
  }

  // 2) Kalan işlemlerde tekil başlık eşleşmesi (ör. elle girilen ödeme).
  const byTitle = new Map();
  const byMerchant = new Map();
  for (const sub of activeSubs) {
    const title = normalizeText(sub.title);
    if (title) {
      const list = byTitle.get(title);
      if (list) list.push(sub); else byTitle.set(title, [sub]);
    }
    const mid = normalizeText(sub.merchantId);
    if (mid) {
      const list = byMerchant.get(mid);
      if (list) list.push(sub); else byMerchant.set(mid, [sub]);
    }
  }
  for (let i = 0; i < expenses.length; i += 1) {
    if (claimed.has(i)) continue;
    // subId taşıyan her işlem yalnız kendi aktif aboneliğine aittir; başka/pasif/silinmiş
    // bir aboneliğe bağlı işlem başlık veya merchantId ile başka aboneliğe kaçırılmaz.
    const sid = expenses[i].tx.subId;
    const sidKey = (sid === undefined || sid === null) ? '' : String(sid);
    if (sidKey) continue;
    const titleMatches = expenses[i].title ? (byTitle.get(expenses[i].title) || []) : [];
    if (titleMatches.length === 1) {
      matchesBySub.get(String(titleMatches[0].id)).push(expenses[i]);
      claimed.add(i);
    }
  }

  // 3) Hâlâ eşleşmeyen işlemlerde merchantId; aynı markada birden çok abonelik varsa belirsiz say.
  for (let i = 0; i < expenses.length; i += 1) {
    if (claimed.has(i)) continue;
    const sid = expenses[i].tx.subId;
    const sidKey = (sid === undefined || sid === null) ? '' : String(sid);
    if (sidKey) continue;
    const mid = normalizeText(expenses[i].tx.merchantId);
    if (!mid) continue;
    const merchantMatches = byMerchant.get(mid) || [];
    if (merchantMatches.length === 1) {
      matchesBySub.get(String(merchantMatches[0].id)).push(expenses[i]);
      claimed.add(i);
    }
  }

  return { activeSubs, matchesBySub };
}

function pickLatestMonthlyExpenses(items) {
  const byMonth = new Map();
  for (const item of items) {
    const current = byMonth.get(item.month);
    if (!current || item.date >= current.date) {
      byMonth.set(item.month, { date: item.date, amount: item.amount });
    }
  }
  return byMonth;
}

export function analyzeSubscriptionChanges(options = {}) {
  try {
    const opts = isRecord(options) ? options : {};
    const subscriptions = toArray(opts.subscriptions);
    const expenses = collectValidExpenses(toArray(opts.transactions));
    if (subscriptions.length === 0 || expenses.length === 0) return [];

    const minChangePct = parseThreshold(opts.minChangePct, DEFAULT_MIN_CHANGE_PCT);
    const minChangeAmount = parseThreshold(opts.minChangeAmount, DEFAULT_MIN_CHANGE_AMOUNT);
    const warnings = [];
    const { activeSubs, matchesBySub } = buildSubscriptionExpenseMatches(subscriptions, expenses);

    for (const sub of activeSubs) {
      const matched = matchesBySub.get(String(sub.id)) || [];
      if (matched.length < 2) continue;

      const byMonth = pickLatestMonthlyExpenses(matched);
      if (byMonth.size < 2) continue;

      const months = Array.from(byMonth.keys()).sort();
      const previousMonth = months[months.length - 2];
      const latestMonth = months[months.length - 1];
      const previousEntry = byMonth.get(previousMonth);
      const latestEntry = byMonth.get(latestMonth);
      const previousAmount = previousEntry.amount;
      const latestAmount = latestEntry.amount;
      const diff = latestAmount - previousAmount;

      if (!(latestAmount > previousAmount) || !(previousAmount > 0)) continue;
      const rawPct = (diff / previousAmount) * 100;
      if (rawPct + 1e-9 < minChangePct) continue;
      if (diff + 1e-9 < minChangeAmount) continue;
      // Kullanıcı "Yeni tutarı işle" ile tutarı son ödemeye çektiyse uyarıyı tekrar gösterme.
      const recordedAmount = parsePositiveAmount(sub.amount);
      if (recordedAmount > 0 && latestAmount <= recordedAmount + 0.005) continue;

      warnings.push({
        subscriptionId: String(sub.id),
        merchantId: cleanText(sub.merchantId),
        title: cleanText(sub.title) || DEFAULT_SUBSCRIPTION_TITLE,
        previousAmount: round2(previousAmount),
        latestAmount: round2(latestAmount),
        changePct: Math.round(rawPct),
        monthlyDiff: round2(diff),
        yearlyDiff: round2(diff * 12),
        previousMonth,
        latestMonth,
        monthCount: months.length,
        lastDate: latestEntry.date
      });
    }

    warnings.sort((a, b) => {
      if (b.changePct !== a.changePct) return b.changePct - a.changePct;
      if (b.yearlyDiff !== a.yearlyDiff) return b.yearlyDiff - a.yearlyDiff;
      return compareTr(a.subscriptionId, b.subscriptionId);
    });

    return warnings;
  } catch (_) {
    return [];
  }
}
