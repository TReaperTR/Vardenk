// Vardenk Core Module: 6 Adaptive Turkish Personas & Dynamic Relative Dates (zero dependencies)

export const PERSONA_IDS = ['personal', 'business', 'family', 'retiree', 'student', 'teen'];

export const PERSONA_META = {
  personal: {
    id: 'personal',
    title: 'Bireysel',
    subtitle: 'Gelir, gider, kart ve birikim tek dengede',
    badge: 'Kişisel',
    defaultProfileId: 'personal',
    defaultFontScale: 'normal',
    defaultFocusMode: false,
    defaultMethod: 'Kredi Kartı',
    defaultFastCategoryId: 'exp-market',
    quickAmounts: [100, 250, 500, 1000],
    incomeLabel: 'Aylık net gelirin',
    incomePlaceholder: 'Örn: 45.000',
    walletPlaceholder: 'Örn: 15000',
    monthlyIncomeDefault: 45000,
    defaultMonthlyIncome: 45000,
    defaultBirikimTab: 'assets',
    showSplitHelper: true
  },
  business: {
    id: 'business',
    title: 'Esnaf / Bakkal',
    subtitle: 'Günlük kasa, POS satışı, stok ve veresiye takibi',
    badge: 'Dükkân',
    defaultProfileId: 'business',
    defaultFontScale: 'normal',
    defaultFocusMode: false,
    defaultMethod: 'Nakit',
    defaultFastCategoryId: 'biz-sale-cash',
    quickAmounts: [100, 250, 500, 1000],
    incomeLabel: 'Aylık ortalama ciro',
    incomePlaceholder: 'Örn: 60.000',
    walletPlaceholder: 'Örn: 5000',
    monthlyIncomeDefault: 60000,
    defaultMonthlyIncome: 60000,
    defaultBirikimTab: 'assets',
    showSplitHelper: false
  },
  family: {
    id: 'family',
    title: 'Ev Ekonomisi',
    subtitle: 'Mutfak, pazar, faturalar ve çeyrek altın birikimi',
    badge: 'Aile',
    defaultProfileId: 'personal',
    defaultFontScale: 'normal',
    defaultFocusMode: false,
    defaultMethod: 'Banka Kartı',
    defaultFastCategoryId: 'exp-market',
    quickAmounts: [50, 100, 250, 500],
    incomeLabel: 'Aylık ev bütçesi',
    incomePlaceholder: 'Örn: 50.000',
    walletPlaceholder: 'Örn: 10000',
    monthlyIncomeDefault: 50000,
    defaultMonthlyIncome: 50000,
    defaultBirikimTab: 'assets',
    showSplitHelper: true
  },
  retiree: {
    id: 'retiree',
    title: 'Emekli / 65+',
    subtitle: 'Büyük yazı, sade ekran, maaş günü ve eczane takibi',
    badge: 'Kolay',
    defaultProfileId: 'personal',
    defaultFontScale: 'large',
    defaultFocusMode: true,
    defaultMethod: 'Nakit',
    defaultFastCategoryId: 'exp-market',
    quickAmounts: [50, 100, 250, 500],
    incomeLabel: 'Net Emekli Maaşı (₺)',
    incomePlaceholder: 'Örn: 18.000',
    walletPlaceholder: 'Örn: 2500',
    monthlyIncomeDefault: 18000,
    defaultMonthlyIncome: 18000,
    defaultBirikimTab: 'goals',
    showSplitHelper: false
  },
  student: {
    id: 'student',
    title: 'Üniversiteli',
    subtitle: 'Burs/KYK günlük pay, ortak hesap bölme ve kumbara',
    badge: 'Öğrenci',
    defaultProfileId: 'personal',
    defaultFontScale: 'normal',
    defaultFocusMode: false,
    defaultMethod: 'Banka Kartı',
    defaultFastCategoryId: 'exp-market',
    quickAmounts: [20, 50, 100, 250],
    incomeLabel: 'Aylık burs / gelir',
    incomePlaceholder: 'Örn: 8.500',
    walletPlaceholder: 'Örn: 1500',
    monthlyIncomeDefault: 8500,
    defaultMonthlyIncome: 8500,
    defaultBirikimTab: 'goals',
    showSplitHelper: true
  },
  teen: {
    id: 'teen',
    title: 'Genç / Harçlık',
    subtitle: 'Haftalık harçlık, sade takip ve hedef kumbarası',
    badge: 'Harçlık',
    defaultProfileId: 'personal',
    defaultFontScale: 'normal',
    defaultFocusMode: true,
    defaultMethod: 'Nakit',
    defaultFastCategoryId: 'exp-yeme',
    quickAmounts: [20, 50, 100, 250],
    incomeLabel: 'Aylık toplam harçlığın',
    incomePlaceholder: 'Örn: 2.000',
    walletPlaceholder: 'Örn: 350',
    monthlyIncomeDefault: 2000,
    defaultMonthlyIncome: 2000,
    defaultBirikimTab: 'goals',
    showSplitHelper: false
  }
};

export function getPersonaMeta(personaId) {
  const key = typeof personaId === 'string' ? personaId.trim().toLowerCase() : '';
  return Object.prototype.hasOwnProperty.call(PERSONA_META, key)
    ? PERSONA_META[key]
    : PERSONA_META.personal;
}

function pad2(n) {
  return String(Math.trunc(Number(n) || 0)).padStart(2, '0');
}

function daysInMonth(year, month1) {
  return new Date(year, month1, 0).getDate();
}

function toLocalIso(dateObj) {
  return `${dateObj.getFullYear()}-${pad2(dateObj.getMonth() + 1)}-${pad2(dateObj.getDate())}`;
}

export function createRelativeDates(now = new Date()) {
  const ref = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const year = ref.getFullYear();
  const month0 = ref.getMonth();
  const month1 = month0 + 1;
  const day = ref.getDate();

  function addMonths(ymStr, delta) {
    const m = String(ymStr || '').trim().match(/^(\d{4})-(\d{1,2})/);
    const baseY = m ? Number(m[1]) : year;
    const baseM0 = m ? Number(m[2]) - 1 : month0;
    const shifted = new Date(baseY, baseM0 + Math.trunc(Number(delta) || 0), 1);
    return `${shifted.getFullYear()}-${pad2(shifted.getMonth() + 1)}`;
  }

  function dayInMonth(ymStr, targetDay) {
    const m = String(ymStr || '').trim().match(/^(\d{4})-(\d{1,2})/);
    const y = m ? Number(m[1]) : year;
    const m1 = m ? Math.max(1, Math.min(12, Number(m[2]))) : month1;
    const maxDay = daysInMonth(y, m1);
    const clampedDay = Math.max(1, Math.min(maxDay, Math.trunc(Number(targetDay) || 1)));
    return `${y}-${pad2(m1)}-${pad2(clampedDay)}`;
  }

  function futureIso(daysAhead) {
    const offset = Math.trunc(Number(daysAhead) || 0);
    const dt = new Date(year, month0, day + offset);
    return toLocalIso(dt);
  }

  const ym = `${year}-${pad2(month1)}`;
  const prevYm = addMonths(ym, -1);
  const prev2Ym = addMonths(ym, -2);
  const todayIso = toLocalIso(new Date(year, month0, day));
  const yesterdayIso = futureIso(-1);

  return {
    year,
    month: month0,
    month1,
    day,
    ym,
    prevYm,
    prev2Ym,
    todayIso,
    yesterdayIso,
    dayInMonth,
    addMonths,
    futureIso
  };
}

function roundBudgetStep(rawValue, totalIncome) {
  const v = Math.max(0, Number(rawValue) || 0);
  if (v <= 0) return 0;
  if (totalIncome <= 3000) {
    return Math.max(50, Math.round(v / 50) * 50);
  }
  if (totalIncome <= 15000) {
    return Math.max(100, Math.round(v / 100) * 100);
  }
  return Math.max(250, Math.round(v / 250) * 250);
}

function scaleWeightedCategories(specs, effectiveIncome) {
  const totalSpendPool = Math.round(effectiveIncome * 0.9);
  const weightSum = specs.reduce((acc, s) => acc + (s.weight || 0), 0) || 1;
  return specs.map((spec) => ({
    id: spec.id,
    name: spec.name,
    type: 'expense',
    icon: spec.icon,
    color: spec.color,
    budget: roundBudgetStep((totalSpendPool * (spec.weight || 0)) / weightSum, effectiveIncome)
  }));
}

function buildTargetYm(rel, monthsAhead) {
  const targetYm = rel.addMonths(rel.ym, monthsAhead);
  const [yStr, mStr] = targetYm.split('-');
  return { targetYear: Number(yStr), targetMonth: Number(mStr) };
}

export function buildPersonaStarterData(personaId, opts = {}) {
  const meta = getPersonaMeta(personaId);
  const options = opts && typeof opts === 'object' ? opts : {};
  const rel = createRelativeDates(options.now);
  const rawIncome = Number(options.monthlyIncome);
  const effectiveIncome = Number.isFinite(rawIncome) && rawIncome > 0
    ? Math.round(rawIncome)
    : (meta.monthlyIncomeDefault || meta.defaultMonthlyIncome);
  const rawCash = Number(options.cashStart);
  const cashStart = Number.isFinite(rawCash) && rawCash >= 0
    ? Math.round(rawCash)
    : Math.round(effectiveIncome * (meta.id === 'teen' ? 0.25 : 0.35));
  const hasExplicitSalaryDay = options.salaryDay !== undefined
    && options.salaryDay !== null
    && String(options.salaryDay).trim() !== ''
    && !Number.isNaN(Number(options.salaryDay));
  const parsedSalaryDay = hasExplicitSalaryDay ? Math.trunc(Number(options.salaryDay)) : NaN;
  const salaryDay = Number.isInteger(parsedSalaryDay) && parsedSalaryDay >= 1 && parsedSalaryDay <= 31
    ? parsedSalaryDay
    : (meta.id === 'retiree' ? 17 : (meta.id === 'student' ? 6 : 1));

  const profileId = meta.defaultProfileId;
  let incomeCategories;
  let expenseSpecs;
  let wallets;
  let recurringBills;
  let savingsGoals;
  let transactions = [];

  if (meta.id === 'business') {
    incomeCategories = [
      { id: 'biz-sale-cash', name: 'Nakit Satış', type: 'income', icon: 'cash', color: '#10b981', budget: 0 },
      { id: 'biz-sale-pos', name: 'POS / Kart Satışı', type: 'income', icon: 'credit-card', color: '#38bdf8', budget: 0 },
      { id: 'biz-collection', name: 'Veresiye Tahsilatı', type: 'income', icon: 'check', color: '#34d399', budget: 0 },
      { id: 'inc-diger', name: 'Diğer İşletme Geliri', type: 'income', icon: 'sparkles', color: '#a78bfa', budget: 0 }
    ];
    expenseSpecs = [
      { id: 'biz-stock', name: 'Toptancı / Mal Alımı', icon: 'cart', color: '#10b981', weight: 46 },
      { id: 'biz-rent', name: 'Dükkân Kirası & Fatura', icon: 'home', color: '#818cf8', weight: 18 },
      { id: 'biz-tax', name: 'Vergi / Bağ-Kur / Muhasebe', icon: 'briefcase', color: '#f59e0b', weight: 14 },
      { id: 'biz-staff', name: 'Personel & Yemek', icon: 'coffee', color: '#fb7185', weight: 12 },
      { id: 'exp-ulasim', name: 'Nakliye & Yakıt', icon: 'car', color: '#38bdf8', weight: 6 },
      { id: 'biz-other', name: 'Diğer İşletme Gideri', icon: 'bolt', color: '#94a3b8', weight: 4 }
    ];
    wallets = [
      { id: 'w-biz-cash', name: 'Dükkân Kasası (Nakit)', balance: cashStart, currency: 'TRY', icon: 'wallet', color: '#10b981', profileId: 'business' },
      { id: 'w-biz-bank', name: 'İşletme Banka / POS', balance: 0, currency: 'TRY', icon: 'bank', color: '#38bdf8', profileId: 'business' }
    ];
    recurringBills = [
      { id: 'bill-biz-rent', title: 'Dükkân Kirası', amount: roundBudgetStep(effectiveIncome * 0.12, effectiveIncome), dueDay: 1, categoryId: 'biz-rent', paidMonths: [], profileId: 'business' },
      { id: 'bill-biz-elec', title: 'Elektrik & Su (İşletme)', amount: roundBudgetStep(effectiveIncome * 0.03, effectiveIncome), dueDay: 18, categoryId: 'biz-rent', paidMonths: [], profileId: 'business' },
      { id: 'bill-biz-acc', title: 'Muhasebe & POS Bakım', amount: roundBudgetStep(effectiveIncome * 0.025, effectiveIncome), dueDay: 25, categoryId: 'biz-tax', paidMonths: [], profileId: 'business' }
    ];
    const g1 = buildTargetYm(rel, 6);
    const g2 = buildTargetYm(rel, 12);
    savingsGoals = [
      { id: 'sg-biz-1', name: 'İşletme Yedek Kasası', target: roundBudgetStep(effectiveIncome * 1.5, effectiveIncome), current: Math.round(cashStart * 0.4), ...g1, includeInNetWorth: true, icon: 'shield', color: '#10B981', profileId: 'business' },
      { id: 'sg-biz-2', name: 'Demirbaş & Ekipman Yenileme', target: roundBudgetStep(effectiveIncome * 0.8, effectiveIncome), current: 0, ...g2, includeInNetWorth: false, icon: 'briefcase', color: '#0EA5E9', profileId: 'business' }
    ];
    transactions = [
      {
        id: 'tx-start-biz-1',
        type: 'income',
        title: 'Açılış Kasa / İlk Gün Satışı',
        amount: Math.max(500, Math.round(effectiveIncome / 26)),
        categoryId: 'biz-sale-cash',
        date: rel.todayIso,
        method: 'Nakit',
        horizon: 'short',
        note: 'Başlangıç kaydı',
        profileId: 'business'
      }
    ];
  } else if (meta.id === 'retiree') {
    incomeCategories = [
      { id: 'inc-maas', name: 'Emekli Maaşı', type: 'income', icon: 'briefcase', color: '#10b981', budget: 0 },
      { id: 'inc-ek', name: 'Bayram İkramiyesi / Ek', type: 'income', icon: 'sparkles', color: '#38bdf8', budget: 0 },
      { id: 'inc-yatirim', name: 'Kira / Birikim Getirisi', type: 'income', icon: 'trending', color: '#e5b84b', budget: 0 },
      { id: 'inc-diger', name: 'Diğer Gelir', type: 'income', icon: 'cash', color: '#a78bfa', budget: 0 }
    ];
    expenseSpecs = [
      { id: 'exp-market', name: 'Market & Pazar', icon: 'cart', color: '#10b981', weight: 32 },
      { id: 'exp-fatura', name: 'Elektrik, Su & Doğalgaz', icon: 'bolt', color: '#f59e0b', weight: 18 },
      { id: 'exp-saglik', name: 'Sağlık & İlaç (Eczane)', icon: 'heart-pulse', color: '#f43f5e', weight: 16 },
      { id: 'exp-kira', name: 'Ev / Aidat', icon: 'home', color: '#818cf8', weight: 14 },
      { id: 'exp-ulasim', name: 'Ulaşım', icon: 'car', color: '#38bdf8', weight: 8 },
      { id: 'exp-yeme', name: 'Çay, Kahve & Misafir', icon: 'coffee', color: '#fb7185', weight: 7 },
      { id: 'exp-eglence', name: 'Hediye & Torunlar', icon: 'sparkles', color: '#eab308', weight: 5 }
    ];
    wallets = [
      { id: 'w-bank', name: 'Emekli Maaş Hesabı', balance: Math.round(cashStart * 0.7), currency: 'TRY', icon: 'bank', color: '#38bdf8', profileId: 'personal' },
      { id: 'w-cash', name: 'Nakit Cüzdan', balance: Math.round(cashStart * 0.3), currency: 'TRY', icon: 'cash', color: '#34d399', profileId: 'personal' }
    ];
    recurringBills = [
      { id: 'bill-ret-elec', title: 'Elektrik Faturası', amount: roundBudgetStep(effectiveIncome * 0.045, effectiveIncome), dueDay: 15, categoryId: 'exp-fatura', paidMonths: [], profileId: 'personal' },
      { id: 'bill-ret-gas', title: 'Doğalgaz / Isınma', amount: roundBudgetStep(effectiveIncome * 0.065, effectiveIncome), dueDay: 20, categoryId: 'exp-fatura', paidMonths: [], profileId: 'personal' },
      { id: 'bill-ret-water', title: 'Su Faturası', amount: roundBudgetStep(effectiveIncome * 0.025, effectiveIncome), dueDay: 22, categoryId: 'exp-fatura', paidMonths: [], profileId: 'personal' },
      { id: 'bill-ret-net', title: 'Telefon & İnternet', amount: roundBudgetStep(effectiveIncome * 0.03, effectiveIncome), dueDay: 25, categoryId: 'exp-fatura', paidMonths: [], profileId: 'personal' }
    ];
    const g1 = buildTargetYm(rel, 6);
    const g2 = buildTargetYm(rel, 10);
    savingsGoals = [
      { id: 'sg-ret-1', name: 'Sağlık & Acil Yedek', target: roundBudgetStep(effectiveIncome * 1.5, effectiveIncome), current: Math.round(cashStart * 0.3), ...g1, includeInNetWorth: true, icon: 'shield', color: '#10B981', profileId: 'personal' },
      { id: 'sg-ret-2', name: 'Aile & Torun Hediyesi', target: roundBudgetStep(effectiveIncome * 0.5, effectiveIncome), current: 0, ...g2, includeInNetWorth: false, icon: 'sun', color: '#F59E0B', profileId: 'personal' }
    ];
  } else if (meta.id === 'family') {
    incomeCategories = [
      { id: 'inc-maas', name: 'Aylık Maaş', type: 'income', icon: 'briefcase', color: '#10b981', budget: 0 },
      { id: 'inc-ek', name: 'Eş Geliri / Ek Gelir', type: 'income', icon: 'laptop', color: '#38bdf8', budget: 0 },
      { id: 'inc-yatirim', name: 'Altın / Birikim Getirisi', type: 'income', icon: 'trending', color: '#e5b84b', budget: 0 },
      { id: 'inc-diger', name: 'Diğer Gelir', type: 'income', icon: 'sparkles', color: '#a78bfa', budget: 0 }
    ];
    expenseSpecs = [
      { id: 'exp-kira', name: 'Konut, Kira & Aidat', icon: 'home', color: '#818cf8', weight: 28 },
      { id: 'exp-market', name: 'Mutfak & Pazar', icon: 'cart', color: '#10b981', weight: 26 },
      { id: 'exp-fatura', name: 'Ev Faturaları', icon: 'bolt', color: '#f59e0b', weight: 11 },
      { id: 'exp-egitim', name: 'Çocuk & Eğitim', icon: 'briefcase', color: '#6366f1', weight: 10 },
      { id: 'exp-ulasim', name: 'Ulaşım & Akaryakıt', icon: 'car', color: '#38bdf8', weight: 9 },
      { id: 'exp-saglik', name: 'Sağlık & İlaç (Eczane)', icon: 'heart-pulse', color: '#f43f5e', weight: 6 },
      { id: 'exp-giyim', name: 'Ev & Giyim', icon: 'shirt', color: '#c084fc', weight: 5 },
      { id: 'exp-yeme', name: 'Dışarıda Yeme & Kahve', icon: 'coffee', color: '#fb7185', weight: 5 }
    ];
    wallets = [
      { id: 'w-bank', name: 'Ortak Ev Hesabı', balance: Math.round(cashStart * 0.75), currency: 'TRY', icon: 'bank', color: '#38bdf8', profileId: 'personal' },
      { id: 'w-cash', name: 'Ev Nakit Cüzdanı', balance: Math.round(cashStart * 0.25), currency: 'TRY', icon: 'cash', color: '#34d399', profileId: 'personal' }
    ];
    recurringBills = [
      { id: 'bill-fam-rent', title: 'Ev Kirası / Aidat', amount: roundBudgetStep(effectiveIncome * 0.22, effectiveIncome), dueDay: 5, categoryId: 'exp-kira', paidMonths: [], profileId: 'personal' },
      { id: 'bill-fam-elec', title: 'Elektrik & Su', amount: roundBudgetStep(effectiveIncome * 0.035, effectiveIncome), dueDay: 15, categoryId: 'exp-fatura', paidMonths: [], profileId: 'personal' },
      { id: 'bill-fam-gas', title: 'Doğalgaz', amount: roundBudgetStep(effectiveIncome * 0.04, effectiveIncome), dueDay: 20, categoryId: 'exp-fatura', paidMonths: [], profileId: 'personal' },
      { id: 'bill-fam-net', title: 'Ev İnterneti & Telefon', amount: roundBudgetStep(effectiveIncome * 0.025, effectiveIncome), dueDay: 24, categoryId: 'exp-fatura', paidMonths: [], profileId: 'personal' }
    ];
    const g1 = buildTargetYm(rel, 6);
    const g2 = buildTargetYm(rel, 12);
    savingsGoals = [
      { id: 'sg-fam-1', name: 'Çeyrek Altın Kumbarası', target: roundBudgetStep(effectiveIncome * 0.8, effectiveIncome), current: Math.round(cashStart * 0.2), ...g1, includeInNetWorth: true, icon: 'shield', color: '#F59E0B', profileId: 'personal' },
      { id: 'sg-fam-2', name: 'Aile Tatil & Yedek Fonu', target: roundBudgetStep(effectiveIncome * 1.2, effectiveIncome), current: 0, ...g2, includeInNetWorth: false, icon: 'sun', color: '#10B981', profileId: 'personal' }
    ];
  } else if (meta.id === 'student') {
    incomeCategories = [
      { id: 'inc-maas', name: 'KYK / Burs', type: 'income', icon: 'briefcase', color: '#10b981', budget: 0 },
      { id: 'inc-ek', name: 'Aile Desteği / Part-Time', type: 'income', icon: 'laptop', color: '#38bdf8', budget: 0 },
      { id: 'inc-diger', name: 'Diğer Gelir', type: 'income', icon: 'sparkles', color: '#a78bfa', budget: 0 }
    ];
    expenseSpecs = [
      { id: 'exp-kira', name: 'Yurt / Ev Payı', icon: 'home', color: '#818cf8', weight: 28 },
      { id: 'exp-yeme', name: 'Yemekhane & Kafe', icon: 'coffee', color: '#fb7185', weight: 26 },
      { id: 'exp-market', name: 'Market & Atıştırmalık', icon: 'cart', color: '#10b981', weight: 18 },
      { id: 'exp-ulasim', name: 'Ulaşım / Öğrenci Kartı', icon: 'car', color: '#38bdf8', weight: 10 },
      { id: 'exp-egitim', name: 'Kitap, Fotokopi & Ders', icon: 'briefcase', color: '#f59e0b', weight: 8 },
      { id: 'exp-eglence', name: 'Sosyal & Etkinlik', icon: 'film', color: '#eab308', weight: 6 },
      { id: 'exp-saglik', name: 'Sağlık & İlaç (Eczane)', icon: 'heart-pulse', color: '#f43f5e', weight: 4 }
    ];
    wallets = [
      { id: 'w-bank', name: 'Öğrenci Banka Kartı', balance: Math.round(cashStart * 0.75), currency: 'TRY', icon: 'bank', color: '#38bdf8', profileId: 'personal' },
      { id: 'w-cash', name: 'Nakit Cüzdan', balance: Math.round(cashStart * 0.25), currency: 'TRY', icon: 'cash', color: '#34d399', profileId: 'personal' }
    ];
    recurringBills = [
      { id: 'bill-stu-rent', title: 'Yurt / Ev Kirası', amount: Math.max(2500, roundBudgetStep(effectiveIncome * 0.35, effectiveIncome)), dueDay: 10, categoryId: 'exp-kira', paidMonths: [], profileId: 'personal' },
      { id: 'bill-stu-net', title: 'Telefon & İnternet', amount: roundBudgetStep(effectiveIncome * 0.05, effectiveIncome), dueDay: 18, categoryId: 'exp-egitim', paidMonths: [], profileId: 'personal' }
    ];
    const g1 = buildTargetYm(rel, 4);
    const g2 = buildTargetYm(rel, 8);
    savingsGoals = [
      { id: 'sg-stu-1', name: 'Kulaklık / Ders Ekipmanı', target: roundBudgetStep(effectiveIncome * 0.65, effectiveIncome), current: Math.round(cashStart * 0.15), ...g1, includeInNetWorth: true, icon: 'laptop', color: '#7C83FF', profileId: 'personal' },
      { id: 'sg-stu-2', name: 'Yaz Tatili / Festival', target: roundBudgetStep(effectiveIncome * 1.1, effectiveIncome), current: 0, ...g2, includeInNetWorth: true, icon: 'sun', color: '#10B981', profileId: 'personal' }
    ];
  } else if (meta.id === 'teen') {
    incomeCategories = [
      { id: 'inc-maas', name: 'Harçlık', type: 'income', icon: 'cash', color: '#10b981', budget: 0 },
      { id: 'inc-ek', name: 'Bayram / Hediye', type: 'income', icon: 'sparkles', color: '#38bdf8', budget: 0 },
      { id: 'inc-diger', name: 'Ek Ödül / Diğer', type: 'income', icon: 'trending', color: '#a78bfa', budget: 0 }
    ];
    expenseSpecs = [
      { id: 'exp-yeme', name: 'Kahve, Kantin & Atıştırmalık', icon: 'coffee', color: '#fb7185', weight: 34 },
      { id: 'exp-market', name: 'Market & İhtiyaç', icon: 'cart', color: '#10b981', weight: 22 },
      { id: 'exp-eglence', name: 'Oyun, Dijital & Sinema', icon: 'film', color: '#eab308', weight: 20 },
      { id: 'exp-ulasim', name: 'Ulaşım / Akbil & Kart', icon: 'car', color: '#38bdf8', weight: 14 },
      { id: 'exp-giyim', name: 'Giyim & Kişisel', icon: 'shirt', color: '#c084fc', weight: 10 }
    ];
    wallets = [
      { id: 'w-cash', name: 'Harçlık Cüzdanı', balance: cashStart, currency: 'TRY', icon: 'piggy', color: '#34d399', profileId: 'personal' }
    ];
    recurringBills = [];
    const g1 = buildTargetYm(rel, 3);
    const g2 = buildTargetYm(rel, 6);
    savingsGoals = [
      { id: 'sg-teen-1', name: 'Kulaklık Kumbarası', target: roundBudgetStep(effectiveIncome * 1.25, effectiveIncome), current: 0, ...g1, includeInNetWorth: true, icon: 'laptop', color: '#7C83FF', profileId: 'personal' },
      { id: 'sg-teen-2', name: 'Oyun / Kitap Hedefi', target: roundBudgetStep(effectiveIncome * 0.75, effectiveIncome), current: 0, ...g2, includeInNetWorth: true, icon: 'sparkles', color: '#10B981', profileId: 'personal' }
    ];
  } else {
    incomeCategories = [
      { id: 'inc-maas', name: 'Maaş', type: 'income', icon: 'briefcase', color: '#2dd4bf', budget: 0 },
      { id: 'inc-ek', name: 'Ek Gelir / Freelance', type: 'income', icon: 'laptop', color: '#38bdf8', budget: 0 },
      { id: 'inc-yatirim', name: 'Yatırım / Temettü', type: 'income', icon: 'trending', color: '#e5b84b', budget: 0 },
      { id: 'inc-diger', name: 'Diğer Gelir', type: 'income', icon: 'sparkles', color: '#a78bfa', budget: 0 }
    ];
    expenseSpecs = [
      { id: 'exp-kira', name: 'Konut & Kira', icon: 'home', color: '#818cf8', weight: 28 },
      { id: 'exp-market', name: 'Market & Gıda', icon: 'cart', color: '#2dd4bf', weight: 18 },
      { id: 'exp-fatura', name: 'Faturalar & Abonelikler', icon: 'bolt', color: '#f59e0b', weight: 9 },
      { id: 'exp-ulasim', name: 'Ulaşım & Akaryakıt', icon: 'car', color: '#38bdf8', weight: 9 },
      { id: 'exp-yeme', name: 'Yeme & İçme', icon: 'coffee', color: '#fb7185', weight: 10 },
      { id: 'exp-giyim', name: 'Giyim & Kişisel Bakım', icon: 'shirt', color: '#c084fc', weight: 7 },
      { id: 'exp-saglik', name: 'Sağlık & İlaç (Eczane)', icon: 'heart-pulse', color: '#f43f5e', weight: 5 },
      { id: 'exp-teknoloji', name: 'Teknoloji & Alışveriş', icon: 'smartphone', color: '#14b8a6', weight: 8 },
      { id: 'exp-eglence', name: 'Eğlence & Hobi', icon: 'film', color: '#eab308', weight: 6 }
    ];
    wallets = [
      { id: 'w-bank', name: 'Vadesiz Banka', balance: Math.round(cashStart * 0.78), currency: 'TRY', icon: 'bank', color: '#38bdf8', profileId: 'personal' },
      { id: 'w-cash', name: 'Nakit Cüzdan', balance: Math.round(cashStart * 0.22), currency: 'TRY', icon: 'cash', color: '#34d399', profileId: 'personal' }
    ];
    recurringBills = [
      { id: 'bill-per-net', title: 'İnternet & Telefon', amount: roundBudgetStep(effectiveIncome * 0.025, effectiveIncome), dueDay: 18, categoryId: 'exp-fatura', paidMonths: [], profileId: 'personal' },
      { id: 'bill-per-elec', title: 'Elektrik & Doğalgaz', amount: roundBudgetStep(effectiveIncome * 0.04, effectiveIncome), dueDay: 22, categoryId: 'exp-fatura', paidMonths: [], profileId: 'personal' }
    ];
    const g1 = buildTargetYm(rel, 8);
    const g2 = buildTargetYm(rel, 12);
    savingsGoals = [
      { id: 'sg-per-1', name: 'Acil Durum Fonu', target: roundBudgetStep(effectiveIncome * 2, effectiveIncome), current: Math.round(cashStart * 0.3), ...g1, includeInNetWorth: true, icon: 'shield', color: '#10B981', profileId: 'personal' },
      { id: 'sg-per-2', name: 'Tatil / Yeni Hedef', target: roundBudgetStep(effectiveIncome * 0.8, effectiveIncome), current: 0, ...g2, includeInNetWorth: false, icon: 'sun', color: '#0EA5E9', profileId: 'personal' }
    ];
  }

  const expenseCategories = scaleWeightedCategories(expenseSpecs, effectiveIncome);
  const categories = [...incomeCategories, ...expenseCategories];
  const totalExpenseBudget = expenseCategories.reduce((acc, c) => acc + Number(c.budget || 0), 0);

  return {
    personaId: meta.id,
    profileId,
    settingsPatch: {
      persona: meta.id,
      monthlyIncomeTarget: effectiveIncome,
      salaryDay,
      fontScale: meta.defaultFontScale,
      focusMode: meta.defaultFocusMode,
      defaultMethod: meta.defaultMethod,
      defaultFastCategoryId: meta.defaultFastCategoryId,
      defaultBirikimTab: meta.defaultBirikimTab,
      ...(meta.id === 'retiree' || meta.id === 'teen' ? { savingsGoalPct: 0 } : {})
    },
    categories,
    wallets,
    recurringBills,
    savingsGoals,
    transactions,
    totalExpenseBudget
  };
}

export function getAffordPresetsForPersona(personaId, profileId) {
  const meta = getPersonaMeta(personaId);
  const isBiz = meta.id === 'business' || String(profileId || '').toLowerCase() === 'business';
  if (isBiz) {
    return [
      { id: 'stok', label: 'Mal / Stok', title: 'Toptan Mal / Stok Alımı', amount: 15000, installments: 1 },
      { id: 'makine', label: 'Makine / Demirbaş', title: 'İşletme Ekipman / Demirbaş', amount: 35000, installments: 6 },
      { id: 'cihaz', label: 'Telefon / POS', title: 'İş Telefonu / Yazarkasa', amount: 22000, installments: 3 },
      { id: 'ev', label: 'Dükkân Yenileme', title: 'Raf / Aydınlatma Yenileme', amount: 18000, installments: 4 }
    ];
  }

  if (meta.id === 'teen' || meta.id === 'student') {
    const scale = meta.id === 'teen' ? 0.45 : 1;
    return [
      { id: 'cihaz', label: 'Kulaklık / Cihaz', title: 'Kablosuz Kulaklık / Cihaz', amount: Math.round(3200 * scale), installments: 1 },
      { id: 'etkinlik', label: 'Etkinlik / Bilet', title: 'Konser / Etkinlik Bileti', amount: Math.round(1200 * scale), installments: 1 },
      { id: 'tatil', label: 'Tatil / Gezi', title: 'Hafta Sonu Gezisi', amount: Math.round(4500 * scale), installments: 2 },
      { id: 'telefon', label: 'Telefon', title: 'Yeni Telefon', amount: Math.round(18000 * scale), installments: 6 }
    ];
  }

  return [
    { id: 'cihaz', label: 'Kulaklık / Cihaz', title: 'Telefon / Kulaklık', amount: 14500, installments: 3 },
    { id: 'ev', label: 'Ev / Beyaz Eşya', title: 'Ev Eşyası / Küçük Ev Aleti', amount: 19500, installments: 6 },
    { id: 'tatil', label: 'Tatil', title: 'Tatil / Seyahat Planı', amount: 24000, installments: 3 },
    { id: 'etkinlik', label: 'Etkinlik / Bilet', title: 'Etkinlik / Hediye', amount: 3500, installments: 1 }
  ];
}

export function getFastIncomeChipsForPersona(personaId, profileId) {
  const meta = getPersonaMeta(personaId);
  const isBiz = meta.id === 'business' || String(profileId || '').toLowerCase() === 'business';
  if (isBiz) {
    return [
      { id: 'biz-cash', label: 'Nakit Satış', title: 'Günlük Nakit Satış', categoryId: 'biz-sale-cash', method: 'Nakit' },
      { id: 'biz-pos', label: 'POS Satış', title: 'Günlük POS Satışı', categoryId: 'biz-sale-pos', method: 'Banka Kartı' },
      { id: 'biz-col', label: 'Veresiye Tahsilatı', title: 'Veresiye Tahsilatı', categoryId: 'biz-collection', method: 'Nakit' },
      { id: 'biz-other', label: 'Diğer Gelir', title: 'Diğer İşletme Geliri', categoryId: 'inc-diger', method: 'Havale / EFT' }
    ];
  }

  if (meta.id === 'retiree') {
    return [
      { id: 'ret-salary', label: 'Emekli Maaşı', title: 'Aylık Emekli Maaşı', categoryId: 'inc-maas', method: 'Banka Kartı' },
      { id: 'ret-bonus', label: 'İkramiye', title: 'Bayram İkramiyesi', categoryId: 'inc-ek', method: 'Banka Kartı' },
      { id: 'ret-rent', label: 'Kira / Ek Gelir', title: 'Kira / Ek Gelir', categoryId: 'inc-yatirim', method: 'Havale / EFT' }
    ];
  }

  if (meta.id === 'student') {
    return [
      { id: 'stu-kyk', label: 'KYK / Burs', title: 'Aylık KYK / Burs', categoryId: 'inc-maas', method: 'Banka Kartı' },
      { id: 'stu-family', label: 'Harçlık', title: 'Aile Harçlığı', categoryId: 'inc-ek', method: 'Havale / EFT' },
      { id: 'stu-part', label: 'Part-Time / Freelance', title: 'Part-Time Gelir', categoryId: 'inc-ek', method: 'Banka Kartı' }
    ];
  }

  if (meta.id === 'teen') {
    return [
      { id: 'teen-allow', label: 'Harçlık', title: 'Haftalık Harçlık', categoryId: 'inc-maas', method: 'Nakit' },
      { id: 'teen-gift', label: 'Bayram / Hediye', title: 'Hediye / Harçlık', categoryId: 'inc-ek', method: 'Nakit' },
      { id: 'teen-reward', label: 'Ödül / Ek', title: 'Ek Gelir', categoryId: 'inc-diger', method: 'Nakit' }
    ];
  }

  if (meta.id === 'family') {
    return [
      { id: 'fam-salary', label: 'Maaş', title: 'Aylık Maaş', categoryId: 'inc-maas', method: 'Havale / EFT' },
      { id: 'fam-extra', label: 'Eş / Ek Gelir', title: 'Ev Ek Geliri', categoryId: 'inc-ek', method: 'Havale / EFT' },
      { id: 'fam-inv', label: 'Kira / Birikim', title: 'Kira / Birikim Geliri', categoryId: 'inc-yatirim', method: 'Havale / EFT' }
    ];
  }

  return [
    { id: 'per-salary', label: 'Maaş', title: 'Aylık Maaş', categoryId: 'inc-maas', method: 'Havale / EFT' },
    { id: 'per-extra', label: 'Ek Gelir', title: 'Ek Gelir / Freelance', categoryId: 'inc-ek', method: 'Havale / EFT' },
    { id: 'per-inv', label: 'Yatırım / Temettü', title: 'Yatırım Getirisi', categoryId: 'inc-yatirim', method: 'Havale / EFT' },
    { id: 'per-other', label: 'Diğer Gelir', title: 'Diğer Gelir', categoryId: 'inc-diger', method: 'Nakit' }
  ];
}
