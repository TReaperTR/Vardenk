// Vardenk Core Module: Recurring expense grouping, subscription price-rise and spending anomaly insights.
// Vardenk çekirdek modülü: Tekrarlayan gider gruplama, abonelik zam uyarıları ve harcama anomalisi (sıfır bağımlılık).

const DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_KEY_RE = /^(\d{4})-(\d{2})$/;
const MAX_AMOUNT = 1e12;
const DEFAULT_EXPENSE_TITLE = 'Düzenli Ödeme';
const DEFAULT_SUBSCRIPTION_TITLE = 'Abonelik';
const DEFAULT_MAX_ITEMS = 4;
const DEFAULT_MIN_CHANGE_PCT = 3;
const DEFAULT_MIN_CHANGE_AMOUNT = 1;
const DEFAULT_ANOMALY_MAX_ITEMS = 2;
const DEFAULT_ANOMALY_MIN_RATIO = 1.6;
const MIN_ANOMALY_RATIO = 1.01;
const DEFAULT_ANOMALY_MIN_AMOUNT = 1000;
const DEFAULT_ANOMALY_LOOKBACK_MONTHS = 3;
const MAX_ANOMALY_LOOKBACK_MONTHS = 12;
const DEFAULT_ANOMALY_EXCLUDED = ['exp-kira', 'exp-fatura', 'exp-taksit'];
const ANOMALY_EPSILON = 1e-9;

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

function resolveMaxItems(value, fallback = DEFAULT_MAX_ITEMS) {
  if (value === undefined || value === null) return fallback;
  let amount = NaN;
  if (typeof value === 'number') amount = value;
  else if (typeof value === 'string' && value.trim() !== '') amount = Number(value);
  if (Number.isNaN(amount)) return fallback;
  if (amount <= 0) return 0;
  if (!Number.isFinite(amount)) return fallback;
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

function daysInMonth(year, month) {
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysByMonth = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return daysByMonth[month - 1];
}

function parseFiniteOption(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}

function resolveAnomalyMinRatio(value) {
  const parsed = parseFiniteOption(value);
  if (!Number.isFinite(parsed) || parsed < MIN_ANOMALY_RATIO) return DEFAULT_ANOMALY_MIN_RATIO;
  return parsed;
}

function resolveAnomalyMinAmount(value) {
  const parsed = parseFiniteOption(value);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_ANOMALY_MIN_AMOUNT;
  return parsed;
}

function resolveLookbackMonths(value) {
  const parsed = parseFiniteOption(value);
  if (!Number.isFinite(parsed)) return DEFAULT_ANOMALY_LOOKBACK_MONTHS;
  const floored = Math.floor(parsed);
  if (floored < 1) return 1;
  if (floored > MAX_ANOMALY_LOOKBACK_MONTHS) return MAX_ANOMALY_LOOKBACK_MONTHS;
  return floored;
}

function resolveExcludedCategories(value) {
  const source = Array.isArray(value) && value.length > 0 ? value : DEFAULT_ANOMALY_EXCLUDED;
  const excluded = new Set();
  for (const item of source) {
    excluded.add(String(item));
  }
  return excluded;
}

export function detectSpendingAnomalies(options = {}) {
  try {
    const opts = isRecord(options) ? options : {};
    const limit = resolveMaxItems(opts.maxItems, DEFAULT_ANOMALY_MAX_ITEMS);
    if (limit <= 0) return [];

    if (typeof opts.monthKey !== 'string') return [];
    const monthMatch = opts.monthKey.match(MONTH_KEY_RE);
    if (!monthMatch) return [];
    const targetYear = Number(monthMatch[1]);
    const targetMonth = Number(monthMatch[2]);
    if (targetMonth < 1 || targetMonth > 12) return [];

    const now = new Date();
    const todayKey = `${String(now.getFullYear()).padStart(4, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    if (opts.monthKey > todayKey) return [];

    const targetDays = daysInMonth(targetYear, targetMonth);
    let referenceDay = targetDays;
    if (opts.monthKey === todayKey) {
      const asOf = opts.asOfDay;
      if (typeof asOf === 'number' && Number.isInteger(asOf) && asOf >= 1) {
        referenceDay = Math.min(targetDays, Math.floor(asOf));
      } else {
        referenceDay = Math.min(targetDays, Math.max(1, now.getDate()));
      }
    }

    const lookbackMonths = resolveLookbackMonths(opts.lookbackMonths);
    const baselineCutoffs = new Map();
    const targetAbsIndex = targetYear * 12 + (targetMonth - 1);
    for (let offset = 1; offset <= lookbackMonths; offset += 1) {
      const absIndex = targetAbsIndex - offset;
      const year = Math.floor(absIndex / 12);
      const month = absIndex - year * 12 + 1;
      if (year < 0) continue;
      const monthKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
      baselineCutoffs.set(monthKey, Math.min(referenceDay, daysInMonth(year, month)));
    }

    const minRatio = resolveAnomalyMinRatio(opts.minRatio);
    const minAmount = resolveAnomalyMinAmount(opts.minAmount);
    const excluded = resolveExcludedCategories(opts.excludeCategoryIds);

    const currentTotals = new Map();
    const baselineTotals = new Map();
    const transactions = toArray(opts.transactions);

    for (let index = 0; index < transactions.length; index += 1) {
      // Tek bir bozuk işlem (fırlatan getter, eksik alan) diğer geçerli anomalileri düşürmez.
      try {
        const tx = transactions[index];
        if (!isRecord(tx) || tx.type !== 'expense') continue;
        const date = tx.date;
        if (!isValidDate(date)) continue;
        const amount = parsePositiveAmount(tx.amount);
        if (!(amount > 0)) continue;

        const txMonth = date.slice(0, 7);
        const isTargetMonth = txMonth === opts.monthKey;
        const isBaselineMonth = !isTargetMonth && baselineCutoffs.has(txMonth);
        if (!isTargetMonth && !isBaselineMonth) continue;

        const day = Number(date.slice(8, 10));
        if (!Number.isFinite(day)) continue;

        const categoryId = String(tx.categoryId ?? '').trim() || 'other';
        if (excluded.has(categoryId)) continue;

        if (isTargetMonth) {
          if (day > referenceDay) continue;
          currentTotals.set(categoryId, (currentTotals.get(categoryId) || 0) + amount);
        } else {
          if (day > baselineCutoffs.get(txMonth)) continue;
          let byMonth = baselineTotals.get(categoryId);
          if (!byMonth) {
            byMonth = new Map();
            baselineTotals.set(categoryId, byMonth);
          }
          byMonth.set(txMonth, (byMonth.get(txMonth) || 0) + amount);
        }
      } catch (_) {
        continue;
      }
    }

    const anomalies = [];
    for (const [categoryId, curRaw] of currentTotals) {
      const byMonth = baselineTotals.get(categoryId);
      if (!byMonth) continue;
      const monthTotals = [];
      for (const sum of byMonth.values()) {
        if (sum > 0) monthTotals.push(sum);
      }
      if (monthTotals.length < 2) continue;

      monthTotals.sort((a, b) => a - b);
      const mid = Math.floor(monthTotals.length / 2);
      const base = monthTotals.length % 2 === 1
        ? monthTotals[mid]
        : (monthTotals[mid - 1] + monthTotals[mid]) / 2;
      if (!(base > 0)) continue;

      const rawDiff = curRaw - base;
      if (!(curRaw - base * minRatio > ANOMALY_EPSILON)) continue;
      if (!(rawDiff >= minAmount - ANOMALY_EPSILON)) continue;

      anomalies.push({
        categoryId,
        currentAmount: round2(curRaw),
        baselineAmount: round2(base),
        diff: round2(rawDiff),
        ratioPct: Math.round((rawDiff / base) * 100),
        baselineMonths: monthTotals.length,
        referenceDay
      });
    }

    anomalies.sort((a, b) => {
      if (b.diff !== a.diff) return b.diff - a.diff;
      if (b.ratioPct !== a.ratioPct) return b.ratioPct - a.ratioPct;
      return compareTr(a.categoryId, b.categoryId);
    });

    return anomalies.slice(0, limit);
  } catch (_) {
    return [];
  }
}

function buildYearlyBucket(income, expense, txCount) {
  const safeIncome = round2(income);
  const safeExpense = round2(expense);
  const net = round2(safeIncome - safeExpense);
  return {
    income: safeIncome,
    expense: safeExpense,
    net,
    savingsRate: safeIncome > 0 ? Math.round((net / safeIncome) * 100) : 0,
    txCount
  };
}

function buildEmptyYearlyResult(year, throughMonth) {
  const current = buildYearlyBucket(0, 0, 0);
  const previous = buildYearlyBucket(0, 0, 0);
  return {
    year,
    previousYear: year - 1,
    throughMonth,
    hasCurrentData: false,
    hasPreviousData: false,
    current,
    previous,
    delta: {
      income: 0,
      expense: 0,
      net: 0,
      savingsRate: 0,
      incomePct: null,
      expensePct: null
    },
    categories: []
  };
}

export function compareYearlyTotals(options = {}) {
  try {
    const opts = isRecord(options) ? options : {};

    let rawThroughMonth;
    try {
      rawThroughMonth = opts.throughMonth;
    } catch (_) {
      rawThroughMonth = undefined;
    }
    let throughMonth = 12;
    try {
      const parsedThrough = Number(rawThroughMonth);
      if (Number.isInteger(parsedThrough) && parsedThrough >= 1 && parsedThrough <= 12) {
        throughMonth = parsedThrough;
      }
    } catch (_) {
      throughMonth = 12;
    }

    let requestedYear;
    try {
      requestedYear = opts.year;
    } catch (_) {
      requestedYear = undefined;
    }
    const explicitYear = Number.isInteger(requestedYear) && requestedYear >= 0 && requestedYear <= 9999
      ? requestedYear + 0
      : null;

    let rawTransactions;
    try {
      rawTransactions = opts.transactions;
    } catch (_) {
      rawTransactions = undefined;
    }
    const transactions = toArray(rawTransactions);

    const records = [];
    let maxValidYear = -1;
    for (let index = 0; index < transactions.length; index += 1) {
      try {
        const tx = transactions[index];
        if (!isRecord(tx)) continue;
        const type = tx.type;
        if (type !== 'income' && type !== 'expense') continue;
        const date = tx.date;
        if (!isValidDate(date)) continue;
        const amount = parsePositiveAmount(tx.amount);
        if (!(amount > 0)) continue;

        let categoryId = '';
        if (type === 'expense') {
          const rawCategory = tx.categoryId;
          categoryId = String(rawCategory ?? '').trim() || 'other';
        }

        const txYear = Number(date.slice(0, 4));
        const txMonth = Number(date.slice(5, 7));
        records.push({ type, year: txYear, month: txMonth, amount, categoryId });
        if (txYear > maxValidYear) maxValidYear = txYear;
      } catch (_) {
        continue;
      }
    }

    const fallbackYear = new Date().getFullYear();
    const year = explicitYear !== null ? explicitYear : (maxValidYear >= 0 ? maxValidYear : fallbackYear);
    const previousYear = year - 1;

    let curIncome = 0;
    let curExpense = 0;
    let curTxCount = 0;
    let prevIncome = 0;
    let prevExpense = 0;
    let prevTxCount = 0;
    const currentCategoryTotals = new Map();
    const previousCategoryTotals = new Map();

    for (const rec of records) {
      if (rec.month > throughMonth) continue;
      const isCurrent = rec.year === year;
      const isPrevious = !isCurrent && rec.year === previousYear;
      if (!isCurrent && !isPrevious) continue;

      if (isCurrent) {
        curTxCount += 1;
        if (rec.type === 'income') {
          curIncome += rec.amount;
        } else {
          curExpense += rec.amount;
          currentCategoryTotals.set(rec.categoryId, (currentCategoryTotals.get(rec.categoryId) || 0) + rec.amount);
        }
      } else {
        prevTxCount += 1;
        if (rec.type === 'income') {
          prevIncome += rec.amount;
        } else {
          prevExpense += rec.amount;
          previousCategoryTotals.set(rec.categoryId, (previousCategoryTotals.get(rec.categoryId) || 0) + rec.amount);
        }
      }
    }

    const current = buildYearlyBucket(curIncome, curExpense, curTxCount);
    const previous = buildYearlyBucket(prevIncome, prevExpense, prevTxCount);

    const categoryIds = new Set();
    for (const categoryId of currentCategoryTotals.keys()) categoryIds.add(categoryId);
    for (const categoryId of previousCategoryTotals.keys()) categoryIds.add(categoryId);

    const categories = [];
    for (const categoryId of categoryIds) {
      const currentAmount = round2(currentCategoryTotals.get(categoryId) || 0);
      const previousAmount = round2(previousCategoryTotals.get(categoryId) || 0);
      if (currentAmount === 0 && previousAmount === 0) continue;
      const diff = round2(currentAmount - previousAmount);
      categories.push({
        categoryId,
        currentAmount,
        previousAmount,
        diff,
        changePct: previousAmount > 0 ? Math.round((diff / previousAmount) * 100) : null
      });
    }

    categories.sort((a, b) => {
      const aAbsDiff = Math.abs(a.diff);
      const bAbsDiff = Math.abs(b.diff);
      if (bAbsDiff !== aAbsDiff) return bAbsDiff - aAbsDiff;
      if (b.currentAmount !== a.currentAmount) return b.currentAmount - a.currentAmount;
      return compareTr(a.categoryId, b.categoryId);
    });

    return {
      year,
      previousYear,
      throughMonth,
      hasCurrentData: current.txCount > 0,
      hasPreviousData: previous.txCount > 0,
      current,
      previous,
      delta: {
        income: round2(current.income - previous.income),
        expense: round2(current.expense - previous.expense),
        net: round2(current.net - previous.net),
        savingsRate: current.savingsRate - previous.savingsRate,
        incomePct: previous.income > 0
          ? Math.round(((current.income - previous.income) / previous.income) * 100)
          : null,
        expensePct: previous.expense > 0
          ? Math.round(((current.expense - previous.expense) / previous.expense) * 100)
          : null
      },
      categories
    };
  } catch (_) {
    try {
      return buildEmptyYearlyResult(new Date().getFullYear(), 12);
    } catch (_) {
      return {
        year: 0,
        previousYear: -1,
        throughMonth: 12,
        hasCurrentData: false,
        hasPreviousData: false,
        current: { income: 0, expense: 0, net: 0, savingsRate: 0, txCount: 0 },
        previous: { income: 0, expense: 0, net: 0, savingsRate: 0, txCount: 0 },
        delta: { income: 0, expense: 0, net: 0, savingsRate: 0, incomePct: null, expensePct: null },
        categories: []
      };
    }
  }
}
