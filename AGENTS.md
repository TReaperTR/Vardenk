# Vardenk (eski adıyla BütçePro) — Yapay Zekâ Çalışma Sözleşmesi

Her işte bu sözleşme geçerlidir. Bu dosya bütün ajanlar için tek evrensel çalışma
kurallarını belirler. Uyumluluk girişi `CLAUDE.md`; sürüm günlüğü `CHANGELOG.md`;
mimari ve teknoloji hafızası `docs/TECH_STACK_AND_ARCHITECTURE.md`; gizlilik
ilkeleri `docs/PRIVACY_POLICY.md`; Play Store yayını `docs/PLAY_STORE_CHECKLIST.md`;
uzun vadeli plan `docs/ROADMAP.md` içindedir.

## Öncelik ve yön

- **Kişisel kullanım önceliği ve mağaza hazırlığı**: Şimdilik birincil odak
  kullanıcının kendi kişisel gelir/gider takibi, günlük kullanım kolaylığı,
  10.000+ işlemde milisaniyelik arama/çok yıllık analiz (`vardenk_ledger.db`
  `SQLite`), sıfır veri kaybı (`VardenkLocalDB` + 3 katmanlı yedek kasası) ve
  zahmetsiz PC <-> Mobil canlı senkronizasyonudur. Google Play Store uyumu,
  DEX temizliği ve gizlilik kuralları arka planda bozulmadan hazır tutulur.
- **Marka Kimliği (Taslak 1 "Zümrüt Denge" Studio) ve Seçenek 2 Sıfır Veri Kaybı Sözleşmesi**:
  - Görünen ürün adı **Vardenk** ("Gelir, gider ve varlık: tek dengede") ve
    rozet logosu (`.bp-brand-badge`) Taslak 1 **"Zümrüt Denge"** görsel
    kimliğini izler: koyu temada `#0B0E14` / `#0B0F17` / `#111827` squircle
    zemin üzerinde `#10B981` -> `#34D399` 3 parçalı dilimli `V` SVG'si
    (`viewBox="0 0 192 192"`), açık temada (`ivory` / `html:not(.dark)`)
    `#10B981` zemin üzerinde `#FFFFFF` parçalı `V` rozeti kullanılır.
  - Eski adıyla **BütçePro** kullanıcılarının kurulu verisi, masaüstü profili,
    Gist eşitlemesi ve Play Store/APK yükseltme yolu **Seçenek 2** gereği sıfır
    veri kaybıyla korunur: görünen marka, paket adı ve kısayollar `Vardenk`
    olsa da depolama anahtarları, paket kimlikleri ve iç köprü adları sabit kalır.
- **2026 Modern UI/UX ("Zümrüt Denge" Studio) ve mobil görünüm kuralı**:
  2016–2018 tarzı eski ağır kutulu/gradyan tasarımlar, sabit mor `.btn-accent`
  gradyanları, zorlama koyu `bg-black/30 text-white` giriş kutuları, sıkışık
  araç çubuğu buton yığınları (masaüstü üst barda iki satıra kırma), 6–7 sütunlu
  sıkışık satır içi `<form>` şeritleri, yalnız masaüstünde formları açık
  zorlayan `sm:grid`/`sm:block` sınıfları, mobilde yatay taşan ham tablolar ve
  son kullanıcı ayarlarında geliştirici komutları yasaktır.
  - **Tarayıcı Destek Politikası (Browser Support Policy)**:
    Hedef çalışma zamanları **Electron 45 (Chromium `>= 136`)**, **Android
    System WebView (`>= 120`)** ve güncel modern masaüstü/mobil tarayıcılardır.
    Özellik seçimi **Baseline Widely Available** standardını temel alır;
    **Baseline Newly Available** yetenekleri (`::details-content`,
    `field-sizing: content`, `corner-shape: squircle`, `command`/`commandfor`,
    `scheduler.yield()`, `ariaNotify`, `light-dark(...)`, `popover="auto"`,
    `@layer`) yalnızca **sıfır-CDN** yerel yedekleriyle progresif geliştirme
    olarak uygulanır.
  - **CSS Token Sözleşmesi ve Zümrüt Banka 2026 Tipografi/OKLAB/3B Varlık Kuralı**:
    `:root` ve 7 temanın tamamında (`ivory`: Garanti BBVA ilhamlı `#F6F8FA`
    tuval + `#059669` aksan, `obsidian`: Papara ilhamlı sakin derin `#090B10`
    tuval + `#10B981` aksan, `indigo`: Gece İndigo `#0A0B10` tuval + `#7C83FF`/
    `#6366F1` aksan dahil) `<meta name="color-scheme" content="light dark" />`,
    `color-scheme: light dark`, `accent-color: var(--accent)`, `--bg-card:
    var(--bg-surface-solid)`, `--btn-accent-bg`, `--btn-accent-hover`, WCAG >=
    4.5:1 kontrastlı `--accent-text`, Zümrüt Denge 2.0 cam/derinlik/mesh
    tokenları (`--surface-glass`, `--card-specular`, `--shadow-card`,
    `--shadow-hero`, `--hero-mesh-1`, `--hero-mesh-2`) ve Vercel Geist Material
    yükselti katmanları (`--mat-base`, `--mat-raised`, `--mat-floating`,
    `--hairline`, Chromium bug `565837690` düzeltmesiyle `<style>` ve
    `mobile-safe-area.css` içinde daima **`color-mix(in oklab, ...)`** + uyumlu
    sabit yedek; `in oklch` yasaktır) tanımlı tutulur. Tipografi
    `vendor/fonts.css` üzerinden tamamen yerel değişken `.woff2` (`Plus Jakarta
    Sans` + `Inter`, `latin` ve Türkçe `ğüşöçıİĞÜŞÖÇ₺` `latin-ext`, `wOF2`
    doğrulamalı, sıfır uzak URL) ile yüklenir; 5 özgün 3B Studio görseli
    (`web-mobile/assets/*.webp`, toplam `< 240 KB`, `RIFF/WEBP` doğrulamalı)
    `resolveVisualAsset` ile `loading="lazy"` / `decoding="async"` /
    `aspect-square` olarak ve sıfır uzak URL ile çizilir.
  - **Progresif Görünüm / İstekle Açılan Formlar (Read First, Act On Demand)**:
    Masaüstü ve mobilde ikincil ekleme/transfer formları (15 ikincil form ile
    `#dashVeresiyeDrawer`, `#snapshotsDrawer`, `#multiYearDrawer`),
    `#onboardingModal`, `#affordOverridePanel`, `#affordDownPaymentRow`,
    `#simQuestionsPanel` ve `#txMerchantCatalogDrawer` / `#txAdvancedPanel`
    varsayılan olarak gizlidir (`.hidden`); kullanıcı aksiyon düğmesine
    tıkladığında en fazla 2–3 sütunlu, `.bp-field-label` etiketli ve
    `İptal`/`Kaydet` butonlu temiz `.bp-form-drawer` olarak açılır (kardeş
    çekmeceler karşılıklı kapanır). Tüm uygulama genelinde eski
    `hover:border-indigo-400` / `bg-indigo-600` / `hover:bg-indigo-500` ve
    `teal-400` / `amber-400` kalıntıları temizlenmiştir; tüm 9 modal
    `openAccessibleModal` (`role="dialog"`, `aria-modal="true"`, LIFO `Escape`
    yığını, odak tuzağı ve odak iadesi) kullanır; Google Chrome Developers 2026
    CSS (`color-mix(in oklab, ...)`, `interpolate-size: allow-keywords`,
    `@starting-style` + `transition-behavior: allow-discrete`, `text-wrap:
    balance/pretty`, `@container topchrome scroll-state(stuck: top)`,
    `animation-timeline: scroll()`, yerel `scroll-snap` + `::scroll-button()`,
    `:has()`, `@container`, `scrollbar-gutter: stable`, `content-visibility:
    auto`, `@media (forced-colors: active)`, `:focus-visible`, `scroll-padding`,
    `corner-shape: squircle`, `field-sizing: content`), View Transitions
    (`runSmoothTransition`), Zümrüt Banka 2026 `#dashBalanceModeToggle`,
    `#dashAccountsRail`, `#dashUtilityDock`, `#dashEverydayActions`,
    `#q15LivePreview`, mobilde katlama üstü `#affordStickyVerdictBar`,
    **`v4.5.0` Adım Adım Bankacılık Sihirbazları** (`.bp-wizard-*` +
    `novalidate`), `v5.0.0` Herkese Açık Yayın yüzeyleri (`#syncProviderTabs`,
    `#vardenkFileModal`, `#termsModal`, `#publicSupportCard`, `#pwaInstallBanner`,
    `[data-ob-persona]`, mat yüzeyler — parıltı ve imleç izli arka plan
    animasyonu olmadan), **`v5.1.0` Sade Alım Kontrolü** (`#advisorSubTabs`,
    `#purchaseSimForm`, `#simHistoryDrawer`, `#loanWizardShell`/
    `#loanScheduleCollapse`, `#planMonthlyModeTabs`, `#yearlyTableCollapse`,
    `#addWishForm`), **`v5.2.0` Garanti BBVA x Papara Sade Hesap Hareketleri**
    (`#txTypeQuickTabs`, `#inlineQuickTxForm`, `#mobileTxFilterDrawer`,
    `.bp-stmt-list`/`.bp-tx-item`, `#txBulkModeToggleBtn`, `[data-tx-amt-trigger]`)
    **`v6.0.0` A-Z Modern Web Platformu & Sade Bankacılık** (`#cardsSubTabs`
    `Kartlarım`/`Taksit Planları`, yerel `<details class="bp-disclosure">`
    akordeonları, `.bp-skip-link`, `<search>`, `wireAccessibleTablist`,
    `.bp-h-scroll-fade`, `:user-invalid` + `VardenkA11yFormSync` +
    `#vardenkLiveAnnouncer`, `yieldToMain`, `structuredClone`,
    `.toSorted()`/`.toReversed()`, `replaceChildren()`, `decodeBase64Utf8Strict`,
    IME güvenli Enter), **`v7.0.0` "Tek Bakışta Sade Finans"** (4+1 sakin
    gezinme `Özet`/`İşlemler`/`+`/`Kartlar`/`Birikim`, 3 öğeli üst bar +
    birleşik `#profileToolsDrawer`, ince `#sidebar` + `#sidebarToolsDisclosure`,
    `#v7PendingNotifBar`, `#v7SpendPaceCard` kümülatif harcama hızı,
    `#v7IncomeRemainStrip`, `#v7MonthlyBudgetCard`, `#v7BudgetRingsRail`,
    `#v7MonthSummaryCard`, `#dashMoreToolsDisclosure`, 2 dokunuşta `#txFastSheet`/
    `#txFastCategoryList`, kaydırılabilir `#v7CardCarousel` +
    `#v7SelectedCardPanel`, birleşik `Birikim`/`Hedefler` + `state.savingsGoals`
    + `#v7GoalSheetModal`, 7. tema `indigo`) ve **`v8.0.0` "Herkes İçin 2026 —
    Evrensel Erişim & Modern Çekirdek"** (`src/core/vardenk-{intl,store,xlsx,personas,insights}.mjs`
    + `scripts/sync-core-modules.mjs` `npm run build:core`, gerçek ECMA-376
    `.xlsx` dışa aktarımı, dinamik göreli tarihler, 6 uyarlanabilir Türkçe
    persona `personal|business|family|retiree|student|teen`, CSS `@layer`
    (`reset, tokens, base, components, tailwind, overrides`), WCAG AAA 3
    seviyeli `fontScale` `normal/large/xlarge`, `48px` dokunma hedefleri,
    `VardenkStore` + `AbortController`, `VardenkIntl`, Popover API
    (`#notifPopover`, `#v8QuickBudgetPopover`), `#v8ProfileBadgeBtn`,
    `#v8FontScaleBar`, `#v8PersonaHeroStrip`, `#v8SafeSpendHero`,
    `#v8ShopActionBar`, `#v8UpcomingBillsCard`, `#v8ActiveGoalDashCard`,
    `#txFastQuickChips`/`#txFastMethodStrip`/`#txFastSplitStrip`, `Çeyrek Altın`)
    üzerinde `web-mobile/mobile-safe-area.css` (`@layer overrides`)
    aracılığıyla buzlu cam `#mobileBottomNav` (`backdrop-filter: blur(20px)
    saturate(180%)` + `@supports`/`prefers-reduced-transparency` katı yedeği),
    bottom-sheet güvenli alan, `visualViewport` (`--bp-vv-height`) / Android 15
    `ime()` (`--bp-ime-height`) klavye koruması, `@media (pointer: coarse)`
    `48px` (`>= 44px`) dokunma hedefi, `@media (hover: none)` satır aksiyonu
    görünürlüğü, `#v8PersonaHeroStrip` / `#v8SafeSpendHero` /
    `#v8UpcomingBillsCard` / `#v8ShopActionBar` / `#v8ActiveGoalDashCard` /
    `#v8ProfileBadgeBtn` / `#txFastSplitStrip` / `#v7CardCarousel` /
    `#v7BudgetRingsRail` / `#v7MiniMarketsRow` / `#txFastCategoryList` /
    `#profileToolsDrawer` / `#v7GoalSheetModal` / `#dashAccountsRail` /
    `.bp-wizard-*` / `#advisorSubTabs` / `#cardsSubTabs` / `.bp-disclosure` /
    `#planMonthlyModeTabs` / `#txTypeQuickTabs` / `.bp-stmt-list` /
    `.bp-3d-stage` / `.bp-kpi-bento` dahil `390px` sıfır taşma ve `bpViewEnter`
    (`opacity: 0.96`) uygulanır.
  - **Ölçek, Erişilebilirlik, Güvenlik & Derleme Zamanı CSS**:
    Paketlenen `www/index.html` içinde çalışma zamanı Tailwind JIT betiği yerine
    derleme zamanı `vendor/app-tailwind.css` (`npm run build:css`, `/12` opaklık
    dahil) kullanılır. `renderTransactions` tek birleşik `.bp-stmt-list` çizip
    `100` satır sayfalama ve `content-visibility: auto` yapar; yoğun CSV/XLSX
    ayrıştırma, çift işlem tarama ve SQLite yeniden indeksleme `yieldToMain()`
    kullanır; `VardenkLocalDB`, masaüstü `sqlite-db.cjs` (`profile_id` destekli)
    ve Android `VardenkSqliteStore.kt` (`profile_id` destekli) artımlı yazar.
    PIN kilidi tuzlu `PBKDF2-SHA256` (`butcepro_pin_hash_v1`, `100000` iterasyon
    + kapatma doğrulaması) kullanır; `vardenk_ledger.db`, `.vardenk` dosyası,
    dış kasalar ve bulut yedeklerinden `token`, `pinCode`/`pinSalt`/`pinIter`,
    `passphrase`/`e2eePassphrase`/`recoveryKey` ile `relayKey`/`syncKey`/
    `relayToken` derinlemesine temizlenir; `cloud-relay/` düz metni `HTTP 422`
    ile reddeder; masaüstünde async `safeStorage` / CSP (`cdn.jsdelivr.net`
    dahil) + `COOP`/`CORP`/`Permissions-Policy` (web portalında ayrıca `HSTS` ve
    CSP `form-action 'self'`) / fail-closed çoklu checksum (`SHA256SUMS.txt`
    öncelikli) `SHA-256` doğrulamalı tam `.exe` güncelleyici (`.blockmap` ve
    `latest.yml` yalnızca release metadata olarak yayınlanır), Android'de
    KeyStore (`sync_github_token` + `BackgroundPushPolicy`) ve DEK + çalışan
    `VDK-...` kurtarma anahtarlı Sıfır-Bilgi E2EE (`vardenk-e2ee-v1`) korunur.
  - **Segmente Alt Sekmeler, Odak Koruma & Denetimler**: Yatırım
    (`#investmentsSubTabs`), Markalar (`#merchantsSubTabs`), Alım Kontrolü
    (`#advisorSubTabs`), Aylık Planlama (`#planMonthlyModeTabs`) ve Kartlar &
    Taksitler (`#cardsSubTabs`) panelleri DOM'da korunup pasifken `.hidden`
    olur (`wireAccessibleTablist` klavye gezintili); `#filterSearch` asenkron
    `SQLite` sonucuyla odağı kaybetmeden yalnız `#txSqlStatusStrip` günceller;
    Windows Electron penceresinde `autoHideMenuBar: true` kullanılır; her arayüz
    değişikliği izole `vardenk-ui-audit` oturumunda gerçek Chromium `390x844` +
    `1440x900` (`npm run qa:ui-audit`, `32/32`, `warningsCount=0`) ve kalıcılık/
    E2EE/profil/ekstre/10k/Electron 45 konsol+CSP değişiklikleri `npm run qa:e2e`
    denetiminden geçmelidir.
- **Doğal Türkçe, sürüm günlüğü ve belge hafızası**: Çeviri kokmayan, sade ve
  günlük Türkçe kullanılır. Her sürümde `CHANGELOG.md`, teknik veya mimari
  karar değiştiğinde `docs/TECH_STACK_AND_ARCHITECTURE.md` güncellenir.

## İlk kontrol

1. Çalışma klasörünün kimliğini, aktif dalı (`main`) ve bekleyen dosya durumunu
   salt okunur denetle; önceki oturumdan veya başka işten kalan değişiklikleri koru.
2. Büyük dosyaları (`kisisel_muhasebe.html`) baştan sona açma; önce arama ile
   ilgili bölümü bul ve yalnız gereken satır aralığını oku.
3. Yalnız görev dosyalarını değiştir. Üretilmiş çıktıları (`www/`, `dist/`) elle
   düzenleme; kaynak dosyaları güncelle ve eşitleme betiğiyle yeniden üret.
4. Gözlemlenmemiş veya son düzenlemeden sonra yeniden çalıştırılmamış hiçbir test,
   derleme veya dosya durumunu doğrulanmış gibi sunma.

## Kullanıcıyla iletişim

- Türkçe, günlük ve anlaşılır bir dille önce kullanıcıya etkisini ve sonucunu
  anlat. Teknik terimleri günlük dille açıkla.
- Dosya, işlev, değişken ve kod adlarını ana anlatıma doldurma; teknik ayrıntıları
  en alttaki `Teknik dipnot` bölümüne koy.
- Her görevin teslimini mutlaka şu iki başlıkla kapat:
  - `Ne yaptım`: tamamlanan iş, kullanıcıya etkisi, test/derleme durumu ve varsa
    engeller.
  - `Daha iyi ne yapılabilir`: görevi ileri taşıyan somut öneri, kullanıcı faydası,
    emek/süre bedelini ve riskini açıkça belirt. Buraya yayın takibi yazma, yeni iş uydurma,
    öneriyi yapılmış veya onaylanmış sayma.
- Önemli seçim ve risklerde seçenek sun; her seçeneğin sonucunu, emek/süre
  bedelini ve riskini açıkça belirt.
- Her iş için gereksiz `.md` raporu veya Ar-Ge dosyası üretme. Yalnız açık istek,
  belge teslimi veya kalıcı karar varsa ana kaynağı güncelle.

## Kalite mandalı ve koruma kuralları

- **Tek kaynak prensibi**: Uygulamanın tek ana kaynağı `kisisel_muhasebe.html`
  (ve `npm run build:core` ile içine gömülen `src/core/vardenk-*.mjs` modüler
  çekirdeği) dosyasıdır. PC uygulaması ve Android APK/AAB aynı kaynaktan
  `npm run sync:web` ve `npm run cap:sync` ile üretilir; bu iki yüzey asla
  birbirinden koparılmaz.
- **Korunan çekirdek özellikler (açık istek olmadan bozulmaz veya kaldırılmaz)**:
  - 12 ana sekme (`dashboard`, `transactions`, `calendar`, `installments`,
    `investments`, `sheets`, `merchants`, `planning`, `categories`, `wishlist`,
    `advisor`, `settings`) ve mobil 4+1 sakin alt çubuk (`#mobileBottomNav`:
    `Özet`, `İşlemler`, `+`, `Kartlar`, `Birikim`; 8 ikincil araç
    `#profileToolsDrawer` ve `#sidebarToolsDisclosure` içinde korunur)
  - 8 sayfalı `Excel Tabloları` dışa aktarımı (`Özet & 12 Ay`, `Gelir & Giderler`,
    `Kategoriler & Limit`, `Taksit & Borçlar`, `Varlık & Portföy`,
    `Fatura & Abonelik`, `Hedef & İstekler`, `Canlı Kurlar`)
  - 60 saniyelik canlı döviz, altın ve kripto kur motoru
  - 15 saniyelik Hızlı İşlem Kokpiti (`#q15Input`), 30 sn İlk Kurulum Sihirbazı
    (`#onboardingModal`, `#reopenOnboardingBtn`) ve Sade Mod (`focusMode`)
  - 36 Türk bankası (`TR_BANKS`) ve 62+ marka kataloğu (`MERCHANTS`)
  - `BP_SVG_ICONS` vektör ikon kütüphanesi ve `.bp-brand-badge` Taslak 1 rozeti
  - 1 açık + 6 koyu = 7 tema paleti (`ivory`, `obsidian`, `sapphire`, `emerald`,
    `amethyst`, `crimson`, `indigo` "Gece İndigo")
  - **Hibrit `SQLite` (`VardenkSqlEngine`), Kalıcı Veritabanı, 3 Katmanlı Kasa ve Canlı Eşitleme Sözleşmesi**:
    - `VardenkSqlEngine` 3 katmanlı adaptör (`desktop/sqlite-db.cjs` -> `node:sqlite`
      `WAL + FTS5`, Android `VardenkSqliteStore.kt` -> `SQLiteOpenHelper`
      `WAL + FTS4` + `sqlExecutor`, Web/VM -> `indexeddb-fts-index` `tr-folded-index`),
      ortak `vardenk_ledger.db` (`meta`, `transactions`, 5 B-tree indeks,
      `transactions_fts`), `foldTurkishSearch` Türkçe aksansız arama
      (`#filterSearch`, `Ctrl+K` `#cmdInput`), odak korumalı `#txSqlStatusStrip`,
      `#sqlEngineBadge`, `#sqlReindexBtn` ve `#multiYearDrawer`.
    - `VardenkLocalDB` (`vardenk_db_v1` IndexedDB: `meta`, `transactions`, `snapshots`
      max `20`, `navigator.storage.persist()`), `QuotaExceededError` koruyucu kayıt
      ve `hydrateFromDurableSources()` otomatik geri yükleme / `mergeStates`.
    - 3 katmanlı dış kasa: Windows `Belgelerim/Vardenk-Yedekler` (`desktop/vault.cjs`,
      `14` günlük + `5` `pre-reset`), Android `filesDir/vardenk-vault` + izinsiz
      `MediaStore.Downloads` `İndirilenler/Vardenk-Yedekler` (API 29+) ve Gist
      `vardenk-backup-daily.json`; `vardenk_ledger.db` ve dış kasalara asla
      `token`/`githubToken`/`syncToken`/`syncConfig` yazılmaz.
    - `#resetEmptyBtn` öncesi `saveEmergencyPreResetBackup(state)` (`pre-reset`),
      canlı eşitleme ritmi (`800ms` push / `15s` ETag `304` poll / `3s` focus-resume /
      `flushSyncBeforeBackground()` `keepalive: true`), Genel Bakış `#dashboardSyncVaultBar`,
      her zaman görünür `#cloudSyncBtn`/`#mobileCloudSyncBtn` ve Ayarlar `#localDbVaultCard`.
  - **Seçenek 2 — Yerel veri, paket kimliği ve eşitleme sürekliliği sözleşmesi (değiştirilmez)**:
    - Depolama & eşitleme anahtarları: `STORAGE_KEY = 'butcepro_state_v4'`,
      `SYNC_CONF_KEY = 'butcepro_cloud_sync_v1'`, `UPDATE_CONF_KEY = 'butcepro_update_conf_v1'`,
      `LAST_ERROR_KEY = 'butcepro_last_error_v1'`, `CORRUPT_BACKUP_KEY = 'butcepro_corrupt_backup_v1'`,
      `_updatedAt`, `inbox-*.txt`, `butcepro-data.json` ve `BP-SYNC:` eşleştirme biçimi.
    - Paket ve uygulama kimlikleri: `package.json` `name: "butcepro-mobile"`
      (`%APPDATA%\butcepro-mobile`), `electron-builder.yml` `appId: com.butcepro.desktop`,
      `capacitor.config.ts` / `android/app/build.gradle` `appId/applicationId: "com.butcepro.app"`,
      `web-mobile/icons/butcepro.ico` dosya yolu (içerik Taslak 1 Vardenk ikonu).
    - İç köprüler ve olaylar: `window.ButceProDesktop`, `window.ButceProNativeBridge`,
      `app://butcepro/index.html`, `butcepro:*` IPC kanalları ve DOM olayları.
- **Sıfır Unicode emoji**: Tüm HTML, JS, CSS, Kotlin, XML, toast bildirimleri ve
  proje belgelerinde ham Unicode emoji kullanılmaz. Arayüz simgeleri yalnız
  `.bp-brand-badge`, `BP_SVG_ICONS` veya satır içi tek renkli `<svg>` ile çizilir.
- **Sıfır tarayıcı diyalogu**: Kod içinde `alert()`, `confirm()` veya `prompt()`
  kullanılmaz; bildirimler `showToast(...)`, onaylar `askConfirm(...)` ile
  sunulur.
- **Çevrimdışı çalışma ve Play Store uyumu**: Paketlenen `www/index.html` içinde
  uzak `<script src="http...">` veya `<link href="http...">` bırakılmaz; tüm
  çekirdek kitaplıklar `./vendor/` üzerinden gelir. Play Store uyumu için
  `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`, `WRITE_EXTERNAL_STORAGE`,
  `READ_EXTERNAL_STORAGE` veya `MANAGE_EXTERNAL_STORAGE` izinleri ve harici
  C++/NDK SQLite bağımlılıkları eklenmez; `allowBackup="false"` ve
  `cleartextTrafficPermitted="false"` korunur.

## Git, gizlilik ve teslim

- Her `git push` ve her APK/AAB derlemesi öncesinde `npm run qa:verify`
  çalıştırılıp tüm testlerin geçmesi zorunludur.
- `kisisel_muhasebe.html`, `web-mobile/` veya `vendor/` değiştiğinde
  `npm run sync:web` (Android paketlenecekse `npm run cap:sync`) çalıştırılır.
- `git add -A` **yasaktır**. Yalnız görev kapsamındaki dosyalar tek tek
  sahnelenir; ilgisiz dosya düzeltilmez, silinmez veya geri alınmaz.
- **Gizli dosya kuralı**: İmzalama anahtarları ve sertifikaları (`*.jks`,
  `*.keystore`, özellikle `android/butcepro-release.jks`, `certs/`, `*.pfx`,
  `*.p12`, `*.cer`, `*.crt`, `*.key`), `android/local.properties`, `.env`,
  `.env.*`, kişisel GitHub belirteçleri (`ghp_...`) ve parolalar **asla**
  commit edilmez.
- Kullanıcı PR istemiyor. Doğrulanmış iş doğrudan `main` dalına gönderilir;
  göndermeden önce sahnelenecek dosya listesi, uzaktaki `main` farkı ve
  `npm run qa:verify` sonucu doğrulanır.

## Tekrarsız çalışma

- Kapsamı ve bitiş koşulunu baştan sabitle; kaynak veya ortam değişmedikçe
  geçen denetimi gereksiz yere tekrarlama.
- Aynı başarısız denemeyi iki kez gördükten sonra nedeni daralt; yeni kanıt
  olmadan tam derleme veya yayını tekrar başlatma.
- Yalnız belge/talimat dosyası değiştiyse içerik, bağlantı ve fark denetimi
  yap; uygulama koduna dokunulan işlerde `npm run qa:verify` atlanmaz.

## Bilgi katmanları

1. `AGENTS.md` — evrensel çalışma, ürün yönü ve kalite sözleşmesi.
2. `CLAUDE.md` — uyumluluk girişi ve belge haritası.
3. `docs/TECH_STACK_AND_ARCHITECTURE.md`, `docs/PUBLIC_LAUNCH_ARCHITECTURE.md`, `docs/WINDOWS_SECURITY_AND_SIGNING.md` ve `CHANGELOG.md` — kalıcı mimari hafıza, genel yayın/ölçek planı, Windows 11 Akıllı Uygulama Denetimi & Store `.appx`/imzalama kılavuzu, teknoloji envanteri ve sürüm günlüğü.
4. `docs/PRIVACY_POLICY.md`, `docs/PLAY_STORE_CHECKLIST.md`, `SECURITY.md`, `CONTRIBUTING.md` ve `SUPPORT.md` — gizlilik, mağaza yayın kapısı ve topluluk/destek belgeleri.
5. `docs/ROADMAP.md` ve `README.md` — sürüm yol haritası ve kullanıcı/geliştirici kılavuzu.
6. Gerçek kaynak ve testler (`kisisel_muhasebe.html`, `cloud-relay/`, `site/`, `desktop/`, `web-mobile/`, `android/`, `scripts/`, `tests/qa-verify.mjs`) — güncel davranışın son kanıtı.

## Temel komutlar

```bash
npm run build:core
npm run build:css
npm run sync:web
npm run build:site
npm run relay:start
npm run cap:sync
npm run qa:verify
npm run qa:ui-audit
npm run qa:e2e
npm run pc
npm run pc:exe
npm run pc:exe:signed
npm run pc:store-assets
npm run pc:msix
npm run pc:cert:status
npm run pc:verify-sign
npm run pc:shortcut
npm run android:apk:release
```

## Teknik dipnot (sözleşme özeti)

Tüm ayrıntılı bileşen ve dosya haritası `docs/TECH_STACK_AND_ARCHITECTURE.md`,
`docs/PUBLIC_LAUNCH_ARCHITECTURE.md` ve `docs/WINDOWS_SECURITY_AND_SIGNING.md`
içindedir. Aktif sürüm `v8.0.0` (`versionCode 27`, QA `56/56` + `qa:ui-audit`
`32/32` `warningsCount=0` + geniş Electron 45 `qa:e2e` + `22/22` Android JUnit;
Tarayıcı Destek Politikası: Electron 45 Chromium `>= 136`, Android WebView
`>= 120`, Baseline Widely Available + sıfır-CDN yedeğiyle Newly Available):
ana arayüz `kisisel_muhasebe.html` + `src/core/vardenk-{intl,store,xlsx,personas,insights}.mjs`
(**`v8.0.0` "Herkes İçin 2026 — Evrensel Erişim & Modern Çekirdek"** —
`scripts/sync-core-modules.mjs` `npm run build:core` IIFE enjeksiyonu,
`VardenkIntl` önbellekli `Intl.*`, `VardenkStore` `signal`/`computed`/`effect`
+ `AbortController` `createViewScope()`, saf ECMA-376 `.xlsx` `VardenkXlsx`,
`VardenkInsights` (16 Aralık 2026: tekrarlayan harcama grupları + abonelik zam uyarıları +
`detectSpendingAnomalies` harcama anomalisi uyarısı — `#spendingAnomalyStrip`, yalnız gerçek
sapmada, "İşlemleri Gör" filtre sıfırlama + sabit gider birleştirme + Türkçe büyük İ + bozuk
işlem dayanıklılığı; `compareYearlyTotals` geçen yılla aynı dönem yıllık karşılaştırması —
Planlama > Yıllık `#yearlyComparisonCard`, geçen yıl verisi yoksa çizilmez; Sade Mod'da
`#v8SimpleDetailsDisclosure` kapalı "Ayrıntılar" başlığı, Birikim >
Varlıklarım'da `#v8SimpleInvestExtrasDisclosure` kapalı "Piyasa ayrıntıları" başlığı ve
Markalar & Abonelikler ekranında `#subPriceAlertStrip`),
`VardenkPersonas` 6 uyarlanabilir Türkçe mod `personal|business|family|retiree|student|teen`
+ dinamik göreli tarihler `createRelativeDates()` + orantılı bütçe ölçekleme,
CSS `@layer` `reset..overrides`, WCAG AAA 3 seviyeli `fontScale`
`normal/large/xlarge`, `48px` dokunma hedefleri, Popover API `#notifPopover`/
`#v8QuickBudgetPopover`, `#v8ProfileBadgeBtn`, `#v8FontScaleBar`,
`#v8PersonaHeroStrip`, `#v8SafeSpendHero`, `#v8ShopActionBar`,
`#v8UpcomingBillsCard`, `#v8ActiveGoalDashCard`, `#txFastQuickChips`/
`#txFastMethodStrip`/`#txFastSplitStrip` Ortak Böl, `Çeyrek Altın` & sade
Türkçe temizliği; **`v7.0.0` "Tek Bakışta Sade Finans"** —
4+1 sakin gezinme `#mobileBottomNav` (`Özet`/`İşlemler`/`+`/`Kartlar`/`Birikim`),
3 öğeli üst bar + birleşik `#profileToolsDrawer`, ince `#sidebar` +
`#sidebarToolsDisclosure`, 7. tema `indigo` "Gece İndigo" `#0A0B10` (`color-mix(in
oklab, ...)`), `#v7PendingNotifBar` (`window.VardenkPendingNotif`),
`#v7SpendPaceCard` (`computeCumulativeSpendSeries` çift eğri SVG),
`#v7IncomeRemainStrip`, `#v7MonthlyBudgetCard`, `#v7BudgetRingsRail`,
`#v7MonthSummaryCard`, `#dashMoreToolsDisclosure`, 2 dokunuşta `#txFastSheet`/
`#txFastCategoryList`, yatay `#v7CardCarousel`/`#v7CardCarouselDots` +
`#v7SelectedCardPanel` 2x2 döküm, birleşik `Birikim`/`Hedefler`
(`state.savingsGoals` + `#v7MiniMarketsRow` + `#v7SavingsUnifiedCard` +
`#v7NetWorthCard` + `#v7InflationDisclosure` + `#v7GoalsSection` +
`#v7GoalSheetModal`); **`v6.0.0` A-Z Modern Web Platformu & Sade
Bankacılık** — `color-mix(in oklab, ...)` Chromium `565837690` düzeltmesi,
`<meta name="color-scheme">` & `accent-color`, `#cardsSubTabs` (`Kartlarım`/
`Taksit Planları`), yerel `<details class="bp-disclosure">` akordeonları,
`.bp-skip-link`, `<search>`, `wireAccessibleTablist`, `.bp-h-scroll-fade`,
`@media (forced-colors: active)`, `:user-invalid` + `VardenkA11yFormSync` +
`#vardenkLiveAnnouncer`, `ariaNotify` + duraklatılabilir/kapatılabilir
`showToast`, `yieldToMain`, `structuredClone`, `.toSorted()`/`.toReversed()`,
`replaceChildren()`, `decodeBase64Utf8Strict`, IME güvenli Enter, `legacy-scan`
0; **`v5.2.0` Garanti BBVA x Papara Sade Hesap Hareketleri** — 2 ferah mat
yüzey, `#txTypeQuickTabs` 3 segmente tür sekmesi, başlangıçta kapalı
`#inlineQuickTxForm` & `#mobileTxFilterDrawer` çekmeceleri, birleşik
`.bp-stmt-list`/`.bp-tx-item` banka ekstresi akışı, `#txBulkModeToggleBtn` ile
gürültüsüz seçim ve tıkla-düzenle `[data-tx-amt-trigger]` tutar; **`v5.1.0` Sade
Alım Kontrolü & Katlanabilir Tablolar** — `#advisorSubTabs` 3 segmente alt sekme
+ `#advisorOpenAffordModalBtn`, `#purchaseSimForm` 3 adımlı karar sihirbazı +
`#simHistoryDrawer`, `#loanWizardShell`/`#loanScheduleCollapse`,
`#planMonthlyModeTabs`, `#yearlyTableCollapse`, `#addWishForm` 2 adımlı
sihirbaz; **`v5.0.0` Herkese Açık Yayın Altyapısı** — `VardenkSyncAdapters`
`github-gist`/`vardenk-relay`/`lan-direct`, `#syncProviderTabs`, `VDK-RELAY:`
eşleştirme, `VardenkPortableBackup` `.vardenk` + `#vardenkFileModal`,
`#termsModal`, `buildAnonymousDiagnostics()` + `#publicSupportCard`,
`#pwaInstallBanner`, `VARDENK_I18N` `tr`/`en`, `#onboardingModal` 3 persona;
Taslak 1 mat **"Zümrüt Banka 2026"** + **`v4.5.0` Adım Adım Bankacılık
Sihirbazları** — ortak `.bp-wizard-*` sistemi, `novalidate` + adım-farkındalı
odaklama doğrulaması, `Tümünü Göster`/`Adım Adım` geçişi, `#txModal`/
`#affordModal`/`#stmtImportModal`/`#dayEndCashModal`/`#addCardForm`/
`#addInstallmentForm` + `v5.1.0` 3 yeni sihirbaz; OKLAB/Vercel Geist Material
`--mat-base` / `--mat-raised` / `--mat-floating` / `--hairline`, `#090B10` koyu
/ `#F6F8FA` açık tuval, Google Chrome Developers 2026 CSS `color-mix(in oklab,
...)` / `interpolate-size: allow-keywords` / `@starting-style` / `text-wrap:
balance/pretty` / `@container topchrome scroll-state(stuck: top)` /
`animation-timeline: scroll()` / yerel `scroll-snap` + `::scroll-button()`,
`:has()` / `@container` / `scrollbar-gutter: stable` / `content-visibility:
auto`, View Transitions `runSmoothTransition`,
mat kart yüzeyleri (parıltı ve imleç izli arka plan animasyonu olmadan),
`#dashBalanceModeToggle`, `#dashAccountsRail`, `#dashUtilityDock`,
`#dashEverydayActions`, ince çizgili ekstre ritmi, 3 gruplu sakin yan menü,
`#q15LivePreview`, mobilde katlama üstü `#affordStickyVerdictBar`, 9 hızlı
aksiyonlu klavye `Ctrl+K`, animasyonlu Geri Al geri sayımı, asimetrik 12 sütunlu
Bento + 4 KPI sparkline `.bp-kpi-bento`, `56px` skor halkası, gradyanlı Chart.js
& merkez toplamlı halka, EMV çipli `.bp-bank-card-pro`, `#affordGaugeSvg`,
`#pinDotStrip`, yerel değişken `.woff2` `Plus Jakarta Sans` + `Inter` ve
`resolveVisualAsset` ile 5 3B `.webp`, Binance `EURUSDT` canlı kur, LIFO
`Escape` yığını, `toLocalIsoDate`/`addMonthsLocal`, 11 görünüm tam `Kişisel /
İşletme` profil izolasyonu, Veresiye `payments[]`, temiz Z-Özet baskılı Gün
Sonu Kasa, EOCD `.xlsx`/`.csv` ekstre aktarma, peşinatlı `#affordModal`, zarf
`rollover`, `liveRates.rates` çoklu döviz, yetim temizlikli `receipt_blobs`,
`100` satır sayfalama, 9+ modal `openAccessibleModal`, `PBKDF2` (`100000` iter)
PIN + DEK/`VDK-...` kurtarma anahtarlı E2EE, `VardenkSqlEngine` +
`VardenkLocalDB` + canlı eşitleme), `cloud-relay/` (sıfır bağımlılıklı Node 24
`node:sqlite` + Cloudflare Workers/KV + Docker Sıfır-Bilgi Relay, `422
PLAIN_TEXT_FORBIDDEN`), `site/` (OS-duyarlı `light-dark(...)`, `command`/
`commandfor`, Windows 11 SAC engelsiz PWA rehberi & `#akilli-uygulama-denetimi`)
+ `scripts/build-public-site.mjs` + `.github/workflows/deploy-web.yml`
(`dist/public-site/` + `/app/` PWA, sıkı CSP + `form-action 'self'` + `COOP`/
`CORP`/`HSTS` `_headers`), `public-config.json`, `scripts/build-tailwind.mjs`
(`vendor/app-tailwind.css`, `/12` opaklık dahil, sıfır çalışma zamanı JIT),
`scripts/optimize-visual-assets.mjs` (`web-mobile/assets/*.webp`, `< 65 KB`/dosya,
toplam `~40 KB < 240 KB`, `--verify-only`), `vendor/fonts/*.woff2` (`wOF2`
doğrulamalı), `scripts/generate-icons.mjs` ve `web-mobile/` (`native-runtime.js`
7 tema `indigo: '#0A0B10'` durum çubuğu, 3 kısayollu `manifest.json`, `390px`
`v7.0.0` `#v7CardCarousel`/`#v7BudgetRingsRail`/`#v7MiniMarketsRow`/
`#txFastCategoryList`/`#profileToolsDrawer`/`#v7GoalSheetModal` + sihirbaz
`.bp-wizard-*` + `#cardsSubTabs`/`.bp-disclosure` + `#txTypeQuickTabs`/
`.bp-stmt-list` + `#advisorSubTabs`/`#planMonthlyModeTabs`/`#loanWizardShell` +
genel yayın panelleri + `color-mix(in oklab, ...)` + `scroll-padding` + `@media
(pointer: coarse)`/`(hover: none)`/`(forced-colors: active)` + klavye uyumu +
yatay `#dashAccountsRail` + `#dashEverydayActions` + `#dashUtilityDock` +
`scroll-state` üst bar + buzlu cam `#mobileBottomNav` + `@supports`/
`prefers-reduced-transparency` yedeği + Android 15 `--bp-ime-height` modal
yüksekliği + `.bp-3d-stage`/`.bp-kpi-bento` `390px` korumalı
`mobile-safe-area.css` (`@layer overrides`, `48px` dokunma, `fontScale`),
`v8.0.0` `destek@vardenk.app` `privacy.html`, `sw.js`
`butcepro-shell-v8.0.0` `/api/`/`/download/` pass-through) `scripts/sync-web.mjs`
(`syncCoreModules()` + `build-css.mjs` `@layer tailwind`)
ile `www/` altına aktarılır. Masaüstü `desktop/` + `electron-builder.yml` (`win`
`asInvoker` & `deleteAppDataOnUninstall: false` / `mac` / `linux`) + `$0`
Microsoft Store MSIX/APPX hattı (`electron-builder.store.yml`,
`scripts/generate-store-assets.mjs`, `build/appx/*.png`, `scripts/build-msix.mjs`,
`.github/workflows/windows-msix.yml`, `Vardenk-Store-8.0.0-x64.appx`) +
`scripts/sign-windows.mjs` (`resolveArtifactSigningConfig` `AZURE_SIGN_*` &
`diagnoseSmartAppControlReadiness` `--diagnose`) + `packaging/winget/` (Manifest
`1.6.0`, Electron 45 / Node 24, `autoHideMenuBar: true`, `#F6F8FA`/`#090B10`/
`#0A0B10` başlangıç rengi, `.webp`/`.woff2` MIME, async `safeStorage`,
`cdn.jsdelivr.net` dahil CSP + `COOP`/`CORP`/`Permissions-Policy`, fail-closed
çoklu checksum `SHA256SUMS.txt` öncelikli `SHA-256` tam `.exe` güncelleyici +
release metadata `.blockmap`/`latest.yml`, izole `vardenk-ui-audit`
`warningsCount=0`, atomik ayar/pencere kaydı, hızlı `vault.cjs`, `profile_id` +
artımlı `sqlite-db.cjs`, Aynı Wi-Fi LAN Sync `scripts/pc-server.mjs`,
`verifyCleanDesktopBundle` `< 5 MB` `app.asar`, `Vardenk-Setup-8.0.0.exe` /
`Vardenk-8.0.0-Portable.exe`, `Vardenk.lnk`) ve Android `android/app/` +
`fastlane/metadata/android/` (`tr-TR`/`en-US`, `changelogs/27.txt`, `src/main/` `v1->v2` + güvenli FTS4 gerçek
artımlı `VardenkSqliteStore.kt` `profile_id` + `snapshots`, KeyStore
`sync_github_token` + `BackgroundPushPolicy` + kurtarmalı `VardenkSecureStore`,
arka plan `ExifInterface`/cache-file consume-once `ACTION_SEND`, Zümrüt Banka
2026 koyu obsidyen sabit `dp` `autoSize` `2x1` + `4x2` widget, `unlockAndRun`
`VardenkQuickTileService`, Android 15 `ime()`, `MediaStore.Downloads`; DEX-temiz
`src/standard/` `Vardenk-android.apk` ve `src/full/` `TR_LOCALE` + `USD`/`EUR`
`Vardenk-release.aab`; `VardenkUnitTests.kt` `22/22`) aynı `www/` çıktısını
kullanır. Seçenek 2 sabitleri (`butcepro-mobile`, `com.butcepro.desktop`,
`com.butcepro.app`, `butcepro_state_v4`, `window.ButceProDesktop`,
`window.ButceProNativeBridge`) kesin olarak korunur.
