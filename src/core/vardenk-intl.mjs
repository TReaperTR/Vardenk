// Vardenk Core Module: Cached Intl Formatting (Turkish-first, zero dependencies)

export const MONTHS_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
];

export const MONTHS_TR_SHORT = [
  'Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz',
  'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'
];

const CURRENCY_SYMBOL_MAP = {
  TRY: '₺',
  TL: '₺',
  USD: '$',
  EUR: '€',
  GBP: '£',
  CHF: 'CHF'
};

const numberFmtCache = new Map();
const dateFmtCache = new Map();
const relFmtCache = new Map();

function getNumberFormatter(locale, minFrac, maxFrac, compact) {
  const key = `${locale}|${minFrac}|${maxFrac}|${compact ? 'c' : 's'}`;
  let fmt = numberFmtCache.get(key);
  if (!fmt && typeof Intl !== 'undefined' && typeof Intl.NumberFormat === 'function') {
    try {
      const opts = {
        minimumFractionDigits: minFrac,
        maximumFractionDigits: maxFrac
      };
      if (compact) {
        opts.notation = 'compact';
        opts.compactDisplay = 'short';
      }
      fmt = new Intl.NumberFormat(locale, opts);
      numberFmtCache.set(key, fmt);
    } catch (_) {
      fmt = null;
    }
  }
  return fmt;
}

function getDateFormatter(locale, keyTag, options) {
  const key = `${locale}|${keyTag}`;
  let fmt = dateFmtCache.get(key);
  if (!fmt && typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function') {
    try {
      fmt = new Intl.DateTimeFormat(locale, options);
      dateFmtCache.set(key, fmt);
    } catch (_) {
      fmt = null;
    }
  }
  return fmt;
}

function getRelativeFormatter(locale, numeric) {
  const key = `${locale}|${numeric}`;
  let fmt = relFmtCache.get(key);
  if (!fmt && typeof Intl !== 'undefined' && typeof Intl.RelativeTimeFormat === 'function') {
    try {
      fmt = new Intl.RelativeTimeFormat(locale, { numeric });
      relFmtCache.set(key, fmt);
    } catch (_) {
      fmt = null;
    }
  }
  return fmt;
}

function parseLocalIsoDate(iso) {
  if (iso instanceof Date && !Number.isNaN(iso.getTime())) {
    return new Date(iso.getFullYear(), iso.getMonth(), iso.getDate());
  }
  const m = String(iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  if (!Number.isInteger(y) || mo < 0 || mo > 11 || d < 1 || d > 31) return null;
  const dt = new Date(y, mo, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function capitalizeTr(str) {
  const s = String(str || '').trim();
  if (!s) return '';
  return s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);
}

export function formatNumber(val, decimals = 0) {
  const num = Number(val);
  const safeNum = Number.isFinite(num) ? num : 0;
  const dec = Number.isInteger(decimals) && decimals >= 0 && decimals <= 8 ? decimals : 0;
  const fmt = getNumberFormatter('tr-TR', dec, dec, false);
  if (fmt) {
    return fmt.format(safeNum);
  }
  return safeNum.toFixed(dec);
}

export function formatCurrency(val, opts = {}) {
  const num = Number(val);
  const safeNum = Number.isFinite(num) ? num : 0;
  const options = typeof opts === 'string'
    ? { currency: opts }
    : (opts && typeof opts === 'object' ? opts : {});
  const locale = typeof options.locale === 'string' && options.locale.trim() ? options.locale.trim() : 'tr-TR';
  const rawCur = typeof options.currency === 'string' && options.currency.trim() ? options.currency.trim() : '₺';
  const symbol = CURRENCY_SYMBOL_MAP[rawCur.toUpperCase()] || rawCur;

  const hasExplicitDecimals = Number.isInteger(options.decimals);
  const maxFrac = Number.isInteger(options.maximumFractionDigits)
    ? Math.max(0, Math.min(8, options.maximumFractionDigits))
    : (hasExplicitDecimals ? Math.max(0, Math.min(8, options.decimals)) : 0);
  const minFrac = Number.isInteger(options.minimumFractionDigits)
    ? Math.max(0, Math.min(maxFrac, options.minimumFractionDigits))
    : (hasExplicitDecimals ? maxFrac : 0);

  const absVal = Math.abs(safeNum);
  const fmt = getNumberFormatter(locale, minFrac, maxFrac, Boolean(options.compact));
  const formattedMag = fmt ? fmt.format(absVal) : absVal.toFixed(maxFrac);

  let sign = '';
  if (safeNum < 0) {
    sign = '-';
  } else if (options.signed && safeNum > 0) {
    sign = '+';
  }

  if (options.position === 'prefix') {
    return `${sign}${symbol}${formattedMag}`;
  }
  return `${sign}${formattedMag} ${symbol}`;
}

export function formatMonthLabel(ym, opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};
  const shortMode = Boolean(options.short);
  let y = 0;
  let m0 = -1;

  if (ym instanceof Date && !Number.isNaN(ym.getTime())) {
    y = ym.getFullYear();
    m0 = ym.getMonth();
  } else if (ym && typeof ym === 'object' && Number.isInteger(Number(ym.year))) {
    y = Number(ym.year);
    const rawM = Number(ym.month);
    m0 = rawM >= 1 && rawM <= 12 && options.oneIndexed !== false ? rawM - 1 : rawM;
  } else {
    const match = String(ym || '').trim().match(/^(\d{4})-(\d{1,2})/);
    if (match) {
      y = Number(match[1]);
      m0 = Number(match[2]) - 1;
    }
  }

  if (!Number.isInteger(y) || y < 1900 || m0 < 0 || m0 > 11) {
    return String(ym || '');
  }

  const dt = new Date(y, m0, 1);
  const fmt = getDateFormatter('tr-TR', shortMode ? 'month-short' : 'month-long', {
    month: shortMode ? 'short' : 'long',
    year: 'numeric'
  });
  if (fmt) {
    return capitalizeTr(fmt.format(dt));
  }
  const names = shortMode ? MONTHS_TR_SHORT : MONTHS_TR;
  return `${names[m0]} ${y}`;
}

export function formatShortDate(iso) {
  const dt = parseLocalIsoDate(iso);
  if (!dt) return String(iso || '');
  const fmt = getDateFormatter('tr-TR', 'short-date', {
    day: 'numeric',
    month: 'short'
  });
  if (fmt) {
    return fmt.format(dt);
  }
  return `${dt.getDate()} ${MONTHS_TR_SHORT[dt.getMonth()]}`;
}

export function formatFullDate(iso) {
  const dt = parseLocalIsoDate(iso);
  if (!dt) return String(iso || '');
  const fmt = getDateFormatter('tr-TR', 'full-date', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  if (fmt) {
    return fmt.format(dt);
  }
  return `${dt.getDate()} ${MONTHS_TR[dt.getMonth()]} ${dt.getFullYear()}`;
}

export function formatRelativeDays(diffDays) {
  const num = Number(diffDays);
  const n = Number.isFinite(num) ? Math.trunc(num) : 0;

  if (Math.abs(n) <= 1) {
    const autoFmt = getRelativeFormatter('tr-TR', 'auto');
    if (autoFmt) {
      return autoFmt.format(n, 'day').toLocaleLowerCase('tr-TR');
    }
    if (n === 0) return 'bugün';
    return n > 0 ? 'yarın' : 'dün';
  }

  const alwaysFmt = getRelativeFormatter('tr-TR', 'always');
  if (alwaysFmt) {
    return alwaysFmt.format(n, 'day').toLocaleLowerCase('tr-TR');
  }
  return n > 0 ? `${n} gün sonra` : `${Math.abs(n)} gün önce`;
}

export function clearCache() {
  numberFmtCache.clear();
  dateFmtCache.clear();
  relFmtCache.clear();
}
