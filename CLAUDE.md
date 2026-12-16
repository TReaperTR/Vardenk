# Vardenk (eski adıyla BütçePro) — Claude Uyumluluk Girişi

Bu dosya uyumluluk kapısıdır; evrensel kuralları ve uzun teknik listeleri
tekrar etmez. Her göreve başlamadan önce kök `AGENTS.md` dosyasını eksiksiz oku.

## Kısa başlangıç sırası

1. Vardenk proje kökünü, etkin dalı ve
   bekleyen dosya durumunu salt okunur denetle; başka oturumun işini ezme.
2. Proje belgelerine rollerine göre başvur (aktif sürüm: `v8.0.0`, Android
   `versionCode 27`, QA `56/56` + `qa:ui-audit` `32/32` `warningsCount=0` +
   geniş `qa:e2e` + `22/22` Android JUnit):
   - **Tarayıcı Destek Politikası (Browser Support Policy):** Hedef çalışma
     zamanları **Electron 45 (Chromium `>= 136`)**, **Android System WebView
     (`>= 120`)** ve güncel modern masaüstü/mobil tarayıcılardır. Özellik
     seçimi **Baseline Widely Available** standardını temel alır; **Baseline
     Newly Available** yetenekleri (`::details-content`, `field-sizing: content`,
     `corner-shape: squircle`, `command`/`commandfor`, `scheduler.yield()`,
     `ariaNotify`, `light-dark(...)`, `popover="auto"`, `@layer`) yalnızca
     **sıfır-CDN** yerel yedekleriyle progresif geliştirme olarak uygulanır.
     Renk karışımlarında Chromium bug `565837690` nedeniyle daima
     `color-mix(in oklab, ...)` kullanılır.
   - `AGENTS.md`: evrensel çalışma kuralları, Tarayıcı Destek Politikası,
     **`v8.0.0` "Herkes İçin 2026 — Evrensel Erişim & Modern Çekirdek"**
     (`src/core/vardenk-{intl,store,xlsx,personas,insights}.mjs`, `scripts/sync-core-modules.mjs`
     `npm run build:core`, gerçek ECMA-376 `.xlsx` dışa aktarımı, dinamik göreli
     tarihler, 6 Türkçe uyarlanabilir persona — Bireysel/Esnaf/Ev Ekonomisi/
     Emekli 65+/Üniversiteli/Genç, WCAG AAA `fontScale` `normal/large/xlarge`,
     `48px` dokunma hedefleri, CSS `@layer`, `VardenkStore` + `AbortController`,
     `VardenkIntl`, Popover API, `#v8SafeSpendHero`, `#v8ShopActionBar`,
     `#v8UpcomingBillsCard`, `#v8ActiveGoalDashCard`, `#txFastSplitStrip`,
     `Çeyrek Altın`, `#spendingAnomalyStrip` harcama anomalisi uyarısı
     (filtre sıfırlama + sabit gider birleştirme + Türkçe büyük İ + bozuk işlem
     dayanıklılığı), `#yearlyComparisonCard` geçen yılla aynı dönem yıllık
     karşılaştırması (`compareYearlyTotals`) ve `#v8SimpleInvestExtrasDisclosure`
     Sade Mod Birikim "Piyasa ayrıntıları" başlığı), **`v7.0.0` "Tek Bakışta
     Sade Finans"** (4+1 sakin gezinme
     `Özet`/`İşlemler`/`+`/`Kartlar`/`Birikim`, 3 öğeli üst bar + birleşik
     `#profileToolsDrawer`, 7. tema `indigo` "Gece İndigo", `#v7PendingNotifBar`,
     `#v7SpendPaceCard` + `#v7BudgetRingsRail` + `#v7MonthSummaryCard`, 2
     dokunuşta `#txFastSheet`, kaydırılabilir `#v7CardCarousel` +
     `#v7SelectedCardPanel`, birleşik `Birikim`/`Hedefler` + `state.savingsGoals`
     + `#v7GoalSheetModal`), **`v6.0.0` A-Z Modern Web Platformu & Sade
     Bankacılık** (`color-mix(in oklab, ...)`, `<meta name="color-scheme">`,
     `light-dark(...)`, `#cardsSubTabs`, `.bp-disclosure`, `VardenkA11yFormSync`,
     `yieldToMain`, `structuredClone`, `.toSorted()`/`.toReversed()`,
     `replaceChildren()`, `decodeBase64Utf8Strict`, `COOP`/`CORP`/
     `Permissions-Policy`/`HSTS`/`form-action 'self'`, `forced-colors`),
     **`v5.2.0` Garanti x Papara Sade Hesap Hareketleri**, **`v5.1.0` Sade Alım
     Kontrolü & Windows Güvenlik Paketi**, **`v5.0.0` Herkese Açık Yayın
     Altyapısı**, mat **"Zümrüt Banka 2026"** Studio UI, **`v4.5.0` Adım Adım
     Bankacılık Sihirbazları** (`.bp-wizard-*`), **Seçenek 2 sıfır veri kaybı
     sözleşmesi** (`kisisel_muhasebe.html` tek kaynak, `butcepro_state_v4`,
     `com.butcepro.app`, `butcepro-mobile`, `BP-SYNC`, sıfır emoji, sıfır
     `alert/confirm/prompt`) ve git kuralları.
   - `docs/WINDOWS_SECURITY_AND_SIGNING.md`: Windows 11 Akıllı Uygulama
     Denetimi (Smart App Control) teknik açıklaması ve 4 gerçek çözüm yolu
     (`$0` Microsoft Store `.appx`/MSIX `npm run pc:msix`, `$0` SignPath
     Foundation, ticari CA / Microsoft Azure Artifact Signing, anında engelsiz
     Edge/Chrome Masaüstü PWA + WDSI itirazı).
   - `docs/PUBLIC_LAUNCH_ARCHITECTURE.md`: genel yayın mimari & ölçek planı
     (Mermaid diyagramı, 4 eşitleme kanalı, `0`–`500.000` kullanıcı maliyet
     projeksiyonu, KVKK/GDPR/mağaza matrisi, etik sürdürülebilirlik ve kalan
     harici adımlar).
   - `docs/TECH_STACK_AND_ARCHITECTURE.md`: tek mimari hafıza — teknoloji
     envanteri, `v8.0.0` "Herkes İçin 2026 — Evrensel Erişim & Modern Çekirdek"
     (`src/core/` modüler çekirdek + `sync-core-modules.mjs`, ECMA-376 `.xlsx`,
     6 uyarlanabilir Türkçe persona, dinamik tarihler, WCAG AAA `fontScale`,
     `48px` dokunma, CSS `@layer`, `VardenkStore` + `AbortController`,
     `VardenkIntl`, Popover API), `v7.0.0` "Tek Bakışta Sade Finans" (4+1 kabuk,
     7 tema `indigo`, `#profileToolsDrawer`, `#v7SpendPaceCard`/`#v7BudgetRingsRail`/
     `#v7MonthSummaryCard`/`#v7PendingNotifBar`, `#txFastSheet`, `#v7CardCarousel`,
     `Birikim` + `Hedefler` + `#v7GoalSheetModal`), `v6.0.0` A-Z Modern Web
     Platformu (`oklab`, `#cardsSubTabs`, `.bp-disclosure`, `VardenkA11yFormSync`,
     `yieldToMain`, güvenlik başlıkları), `v5.2.0` Garanti x Papara Sade Hesap
     Hareketleri, `v5.1.0` Sade Alım Kontrolü & Microsoft Store `.appx`/MSIX +
     SAC tanılama, `v5.0.0` `cloud-relay/` + `site/` + `VardenkSyncAdapters` +
     `VardenkPortableBackup` + `VARDENK_I18N` + LAN Sync, `v4.5.0` ortak
     `.bp-wizard-*` sihirbazları, mat **Zümrüt Banka 2026** (OKLAB/Geist Material
     + ChromeDev 2026 CSS), `.woff2` + 5 3B `.webp`, derleme zamanı Tailwind CSS,
     `PBKDF2` PIN + OS `safeStorage`/KeyStore + DEK/`VDK-...` E2EE
     (`vardenk-e2ee-v1`), `10.000+` satır sayfalama & Masaüstü/Android artımlı
     `SQLite`, tam 11 görünüm profil izolasyonu, fail-closed çoklu checksum tam
     `.exe` güncelleyici + `mac`/`linux` hedefleri, izole `vardenk-ui-audit`
     (`warningsCount=0`), Electron 45 E2E, Android `standard`/`full` DEX ayrımı +
     Fastlane + `22/22` JUnit ve Seçenek 2 tablosu.
   - `CHANGELOG.md`: SemVer sürüm günlüğü (`v2.0.0` – `v8.0.0`).
   - `README.md`: kurulum, kullanım özeti, `Vardenk-Setup-8.0.0.exe` /
     `Vardenk-8.0.0-Portable.exe` / `Vardenk-Store-8.0.0-x64.appx`, Winget,
     Android APK/AAB, `build:core`, `pc:msix`, `pc:store-assets`, `build:site`,
     `relay:start`, `build:css`, `pc:cert:status`, `qa:verify` (`56/56`),
     `qa:ui-audit` (`32/32`, `warningsCount=0`) ve `qa:e2e` komutları.
   - `docs/PRIVACY_POLICY.md`: Türkçe + İngilizce gizlilik politikası
     (`web-mobile/privacy.html` ve `#privacyPolicyModal` ile uyumlu;
     `destek@vardenk.app`, `vardenk_ledger.db`, `vardenk_db_v1`,
     `receipt_blobs`, `safeStorage`/KeyStore, E2EE/Relay/LAN/`.vardenk` ve izin
     gerekçeleri).
   - `docs/PLAY_STORE_CHECKLIST.md`: Google Play Console yayın rehberi,
     Fastlane metadata (`fastlane/metadata/android/`, `changelogs/27.txt`), Veri
     Güvenliği ve 14 gün / 12 testçi kapalı test adımları.
   - `docs/ROADMAP.md`: 4 fazlı uzun vadeli ürün ve mimari yol haritası.
   - `SECURITY.md`, `CONTRIBUTING.md`, `SUPPORT.md` ve `packaging/winget/`:
     topluluk, güvenlik bildirimi, destek ve Windows Winget yayın belgeleri.
3. Yalnız görev dosyalarını değiştir. Üretilmiş çıktılara (`www/`, `dist/`,
   `vendor/app-tailwind.css`) elle müdahale etme; kaynakları (`src/core/` dahil)
   güncelleyip `npm run build:core` / `npm run sync:web` (web portalı için
   `npm run build:site`) ile üret.
4. `git add -A` kullanma; `*.jks`, `*.keystore`, `android/local.properties`,
   `.env*` ve GitHub tokenlarını asla sahneleme veya commit etme.
5. Her derleme veya `git push` öncesinde `npm run qa:verify` (`56/56`) çalıştır;
   arayüz veya kalıcılık değişikliklerinde `npm run qa:ui-audit` (`warningsCount=0`)
   ve `npm run qa:e2e` doğrula.

Güncel davranışın son kanıtı gerçek kaynak dosyaları (`kisisel_muhasebe.html`,
`desktop/`, `web-mobile/`, `android/`, `scripts/`) ve `tests/qa-verify.mjs` /
`scripts/run-e2e-audit.mjs` testleridir. Eski notları gerçek kodun üstünde tutma.
