# Vardenk (eski adıyla BütçePro) — Teknoloji Yığını ve Kalıcı Mimari Hafıza

## Herkese açık kaynak dağıtımı

Bu sürümün kaynak deposu [TReaperTR/Vardenk](https://github.com/TReaperTR/Vardenk). Ana dala gönderim yalnız doğrulama ve derleme kontrollerini başlatır. Web yayını elle başlatılır. Android ve Windows paketleri ayrı iş akışlarındadır. Aşağıdaki alan adları, mağaza adımları ve dosya adları hedef yapılandırmayı anlatır. Kaynağın yayımlanması barındırma veya kurulum dosyalarının hazır olduğu anlamına gelmez.


Bu belge **Vardenk** (eski adıyla BütçePro; `v8.0.0`, `versionCode 27`) projesinin
tek kalıcı mimari hafızasıdır: teknoloji envanterini, **Tarayıcı Destek
Politikasını** (Electron 45 Chromium `>= 136`, Android System WebView `>= 120`,
Baseline Widely Available + sıfır-CDN yedeğiyle Newly Available), **`v8.0.0`
"Herkes İçin 2026 — Evrensel Erişim & Modern Çekirdek"** mimarisini
(`src/core/vardenk-{intl,store,xlsx,personas,insights}.mjs`, `scripts/sync-core-modules.mjs`
`npm run build:core`, gerçek ECMA-376 `.xlsx` dışa aktarımı, dinamik göreli
tarihler, 6 Türkçe uyarlanabilir persona — Bireysel/Esnaf/Ev Ekonomisi/
Emekli 65+/Üniversiteli/Genç, WCAG AAA `fontScale` `normal/large/xlarge`,
`48px` dokunma hedefleri, CSS `@layer`, `VardenkStore` + `AbortController`,
`VardenkIntl`, Popover API), **`v7.0.0`
"Tek Bakışta Sade Finans"** mimarisini (4+1 sakin gezinme `Özet`/`İşlemler`/
`+`/`Kartlar`/`Birikim`, 3 öğeli üst bar + birleşik `#profileToolsDrawer`,
7. tema `indigo` "Gece İndigo", `#v7PendingNotifBar`, kümülatif harcama hızı
`#v7SpendPaceCard`, bütçe halkaları `#v7BudgetRingsRail`, ay özeti
`#v7MonthSummaryCard`, 2 dokunuşta `#txFastSheet`, kaydırılabilir
`#v7CardCarousel` + 2x2 döküm, birleşik `Birikim`/`Hedefler` +
`state.savingsGoals` + `#v7GoalSheetModal`), **`v6.0.0`
A-Z Modern Web Platformu & Sade Bankacılık** yükseltmesini (`color-mix(in
oklab, ...)` Chromium `565837690` düzeltmesi, `<meta name="color-scheme">` &
`light-dark(...)`, `#cardsSubTabs`, yerel `<details class="bp-disclosure">`,
`VardenkA11yFormSync`, `yieldToMain`, `forced-colors`, `structuredClone`/
`.toSorted()`/`replaceChildren()`/`decodeBase64Utf8Strict`, `COOP`/`CORP`/
`Permissions-Policy`/`HSTS`/`form-action 'self'`), **`v5.2.0` Garanti BBVA x
Papara Sade Hesap Hareketleri** (`#txTypeQuickTabs`, açılır/kapanır
`#inlineQuickTxForm` & `#mobileTxFilterDrawer`, birleşik `.bp-stmt-list`/
`.bp-tx-item`, `#txBulkModeToggleBtn`, `[data-tx-amt-trigger]`), **`v5.1.0` Sade
Alım Kontrolü & Windows Güvenlik Paketini** (`#advisorSubTabs`, `#purchaseSimForm`,
`#loanWizardShell`/`#loanScheduleCollapse`, `#planMonthlyModeTabs`,
`#yearlyTableCollapse`, `#addWishForm`, `$0` Microsoft Store `.appx`/MSIX hattı
ve `diagnoseSmartAppControlReadiness` + `docs/WINDOWS_SECURITY_AND_SIGNING.md`),
**`v5.0.0` Herkese Açık Yayın Altyapısını** (`cloud-relay/`, Same-Wi-Fi LAN
Sync, `.vardenk`, `site/` + `/app/` PWA, `VardenkSyncAdapters`, `VARDENK_I18N`,
`#termsModal`, `buildAnonymousDiagnostics()`, Fastlane, Winget, `mac`/`linux`),
`v4.5.0` ortak `.bp-wizard-*` **Adım Adım Bankacılık Sihirbazları** mimarisini,
mat Taslak 1 **"Zümrüt Banka 2026"** Studio tasarım sistemini, yerel değişken
`.woff2` tipografi ve 5 özgün 3B Studio `.webp` varlık hattını, **Seçenek 2
sıfır veri kaybı** süreklilik sözleşmesini, güvenlik/DEK+kurtarma E2EE katmanını,
derleme zamanı Tailwind CSS ve `10.000+` satır ölçek mimarisini, tam `11`
görünüm profilli esnaf/muhasebe modüllerini, Masaüstü/Android artımlı `SQLite` +
`VardenkLocalDB` + 3 katmanlı kasa, çoklu checksum güncelleyici ve izole
`vardenk-ui-audit` (`warningsCount=0`) yapısını belgeler. Genel yayın ölçekleme
planı için `docs/PUBLIC_LAUNCH_ARCHITECTURE.md`, Windows 11 Smart App Control &
Store `.appx` rehberi için `docs/WINDOWS_SECURITY_AND_SIGNING.md` dosyalarına
bakın.

---

## 1. Teknoloji Envanteri (Net ve Güncel)

| Katman | Kullanılan Teknolojiler | Amaç ve Konum |
| --- | --- | --- |
| Ön Yüz / Arayüz & Web PWA | **HTML5, CSS3 (`@layer`, Popover API), Vanilla JavaScript (ES2023 Modüler Çekirdek `src/core/`), Derleme Zamanı Tailwind CSS (`3.4.17` -> `@layer tailwind` `vendor/app-tailwind.css`, `/12` opaklık dahil), Yerel Değişken `.woff2` (`Plus Jakarta Sans` + `Inter`), 5 3B Studio `.webp`, Chart.js (`4.4.1`), jsQR (`1.4.0`), qrcode-generator (`2.0.4`), `site/` PWA Portalı** | `src/core/vardenk-{intl,store,xlsx,personas,insights}.mjs` -> `scripts/sync-core-modules.mjs` ile tek kaynak `kisisel_muhasebe.html` içinde 12 sekme, **`v8.0.0` "Herkes İçin 2026"** (gerçek ECMA-376 `.xlsx`, dinamik göreli tarihler, 6 uyarlanabilir Türkçe persona, WCAG AAA `fontScale` `normal/large/xlarge`, `48px` dokunma hedefleri, CSS `@layer`, `VardenkStore` + `AbortController`, `VardenkIntl`, Popover API, `#v8SafeSpendHero`, `#v8ShopActionBar`, `#v8UpcomingBillsCard`, `#v8ActiveGoalDashCard`, `#txFastSplitStrip` Ortak Böl, `Çeyrek Altın`), **`v7.0.0` "Tek Bakışta Sade Finans"** (4+1 sakin gezinme, 3 öğeli üst bar + `#profileToolsDrawer`, 7. tema `indigo`, `#v7PendingNotifBar`, `#v7SpendPaceCard`/`#v7BudgetRingsRail`/`#v7MonthSummaryCard`, 2 dokunuşta `#txFastSheet`, `#v7CardCarousel`, birleşik `Birikim`/`Hedefler` + `#v7GoalSheetModal`), **`v6.0.0` A-Z Modern Web Platformu** (`color-mix(in oklab, ...)`, `light-dark(...)`, `#cardsSubTabs`, `.bp-disclosure`, `VardenkA11yFormSync`, `yieldToMain`, `forced-colors`), mat **"Zümrüt Banka 2026"**, `site/` + `scripts/build-public-site.mjs` (`dist/public-site/` + `/app/` + `COOP`/`CORP`/`HSTS`/`form-action 'self'`), 11 görünüm `Kişisel / İşletme`, `100` satır sayfalama, `PBKDF2` PIN & DEK/kurtarma E2EE (`vardenk-e2ee-v1`), 8 sayfalı gerçek `.xlsx` Excel |
| Masaüstü (Windows `.exe` / Store `.appx` / macOS / Linux) | **Electron (`^45.4.1`, Chromium `>= 136`)**, **Node.js 24 (`node:sqlite` yerleşik WAL + FTS5)**, **electron-builder (`^26.18.0`, `win`/`appx`/`mac`/`linux`)**, **rcedit (`^5.0.2`)**, **Winget `1.6.0`** | `desktop/electron-main.cjs` (`autoHideMenuBar: true`, `#F6F8FA`/`#090B10`/`#0A0B10`, `.webp`/`.woff2` MIME, async `safeStorage`, CSP + `COOP`/`CORP`/`Permissions-Policy`, izole `vardenk-ui-audit` `warningsCount=0`, atomik kayıt), `desktop/preload.cjs` (`v8.0.0`), `desktop/updater.cjs` (fail-closed çoklu checksum `SHA256SUMS.txt` öncelikli tam `.exe`), `desktop/vault.cjs`, `desktop/sqlite-db.cjs` (`profile_id` + artımlı senkron), `scripts/pc-server.mjs` (Aynı Wi-Fi LAN `/api/lan-sync/*`), `$0` Microsoft Store `.appx` (`electron-builder.store.yml`, `scripts/generate-store-assets.mjs`, `scripts/build-msix.mjs`, `.github/workflows/windows-msix.yml`), `scripts/sign-windows.mjs` (`resolveArtifactSigningConfig` & `diagnoseSmartAppControlReadiness` `--diagnose`), `packaging/winget/`, `Vardenk-Setup-8.0.0.exe` / `Vardenk-8.0.0-Portable.exe` / `Vardenk-Store-8.0.0-x64.appx` (+ release metadata `.blockmap`/`latest.yml`) |
| Android Mobil | **Capacitor (`^7.6.0`)**, **Kotlin (`2.0.21`)**, **Android Gradle Plugin (`8.7.2`)**, **Android SDK 35 (`minSdk 23`, `targetSdk 35`, WebView `>= 120`)**, yerleşik **`SQLiteOpenHelper` (WAL + FTS4)**, **Fastlane Metadata** | `android/app/src/main/` (`v1->v2` geçişli & güvenli FTS4 artımlı `VardenkSqliteStore.kt` `profile_id` + `snapshots`, kurtarmalı KeyStore `AES/GCM` `sync_github_token` + `BackgroundPushPolicy`, arka plan `ExifInterface`/cache-file consume-once `ACTION_SEND`, Zümrüt Banka 2026 sabit `dp` `autoSize` `2x1` + `4x2` widget'lar, `unlockAndRun` `VardenkQuickTileService`, Android 15 `ime()`, izinsiz `MediaStore.Downloads`), `fastlane/metadata/android/` (`tr-TR`/`en-US`, `changelogs/27.txt`), `src/standard/` (`Vardenk-android.apk`), `src/full/` (`Vardenk-release.aab` + `Vardenk-full.apk`), `src/test/` (`VardenkUnitTests.kt` `22/22` test) |
| Sıfır-Bilgi Relay, Yerel DB & Eşitleme | **`cloud-relay/` (Saf Node.js 24 `node:sqlite` + Cloudflare Workers/KV + Docker) + `vardenk_ledger.db` (`SQLite` WAL + FTS5/FTS4) + `VardenkLocalDB` (`vardenk_db_v1` + `receipt_blobs`) + `.vardenk` + 3 Katmanlı Kasa + E2EE GitHub Gist** | Harici bağımlılıksız Sıfır-Bilgi Relay (`422 PLAIN_TEXT_FORBIDDEN`, `ETag` `304`/`409`, `5 MB` limit, hız sınırı), 10.000+ satır milisaniye tam metin arama, Masaüstü ve Android `profile_id` + kirli-ID artımlı yazım, yerel fiş fotoğrafları, 20 anlık görüntü, `Belgelerim`/`İndirilenler/Vardenk-Yedekler`, `800ms`/`15 sn` canlı eşitleme |
| Test ve Doğrulama | **Node.js `vm` testi (`56/56`)**, **Geniş Gerçek Electron 45 E2E (`scripts/run-e2e-audit.mjs`, `console-message` + `securitypolicyviolation`)**, **Android JUnit (`VardenkUnitTests.kt`, `22/22`)**, **İzole Chromium `--ui-audit` (`32/32`, `warningsCount=0`)**, **`build-public-site` & `cloud-relay` canlı testi**, **MSIX/SAC tanılama (`sign-windows.mjs --diagnose`)**, **10k `SQLite` benchmark**, **Temiz paket + sessiz NSIS + `aapt2` + DEX kapısı** | `tests/qa-verify.mjs`, `scripts/run-e2e-audit.mjs`, `scripts/run-ui-audit.mjs`, `scripts/build-public-site.mjs`, `scripts/build-desktop.mjs`, `scripts/build-msix.mjs`, `scripts/sign-windows.mjs`, `scripts/build-apk.mjs`, `.github/workflows/*.yml` |

**Açık Dil Notu:** Bu projede **React** (veya benzeri SPA çerçevesi) ve **Java**
**kullanılmamaktadır**. Arayüz saf Vanilla JS/HTML5/CSS3 ile yazılmıştır; Android
yerel eklenti, `VardenkSqliteStore`, KeyStore, bildirim dinleyici, biyometri,
izinsiz kasa, widget, `TileService` ve JUnit test katmanı tamamen **Kotlin** ile
yazılmıştır. Harici C++/NDK veya üçüncü taraf SQLite paketi kullanılmaz
(`node:sqlite` ve Android `SQLiteOpenHelper` yerleşiktir).

---

## 2. Tek Kaynak Akışı (`kisisel_muhasebe.html -> www/ -> dist/public-site/`)

GitHub Pages tanıtımı ayrı bir çıktıdır. `node scripts/build-public-site.mjs --tour-only`
komutu yalnızca `dist/tour/` içine tanıtım sayfasını, yerel yazı tiplerini,
örnek ekranları ve bunları çalıştıran dosyaları alır. İki örnek işlem sayfa
belleğinde tutulur. Tur, uygulamanın depolama alanlarını kullanmaz. GitHub Pages
iş akışında `include_app` varsayılan olarak kapalıdır. Tam portalı hazırlamak
için `npm run build:site` komutu korunur.

Vardenk'te hem Windows/macOS/Linux masaüstü uygulaması hem Android APK/AAB hem
herkese açık web/PWA portalı (`dist/public-site/app/`) hem de yerel PC sunucusu
(`scripts/pc-server.mjs`) **birebir aynı** `www/` çıktısını çalıştırır:

1. `scripts/sync-core-modules.mjs` (`npm run build:core`, `scripts/sync-web.mjs`
   başında otomatik çağrılır) `src/core/vardenk-{intl,store,xlsx,personas,insights}.mjs`
   dosyalarını `vm.Script` doğrulamalı sıfır-bağımlılıklı IIFE olarak
   `kisisel_muhasebe.html` içindeki `<!-- VARDENK_CORE_MODULES_START -->` ...
   `<!-- VARDENK_CORE_MODULES_END -->` arasına idempotent biçimde gömer.
   `scripts/build-css.mjs` / `scripts/build-tailwind.mjs` (`npm run build:css`)
   `theme.extend.opacity['12']` ve geniş `safelist` ile `kisisel_muhasebe.html`
   + `web-mobile/` sınıflarını tarayıp `@layer tailwind { ... }` içinde derleme
   zamanı `vendor/app-tailwind.css` dosyasını üretir (eski
   `vendor/tailwindcss-3.4.17.js` kaldırılmıştır; `color-mix(in oklab, ...)`
   ifadeleri Tailwind v3 CLI uyumu ve Chromium `565837690` düzeltmesi için
   yalnızca `<style>` ve `web-mobile/mobile-safe-area.css` içinde tutulur).
   `scripts/optimize-visual-assets.mjs` (`--verify-only` ve opsiyonel
   `VARDENK_ASSET_SRC_DIR` destekli) ise 5 özgün 3B Studio `.webp` varlığını
   `web-mobile/assets/` altında üretir (`RIFF/WEBP` doğrulamalı, dosya başı
   `< 65 KB`, toplam `~40 KB < 240 KB`).
2. `scripts/sync-web.mjs` `kisisel_muhasebe.html` içindeki Tailwind CDN
   satırını `<link rel="stylesheet" href="./vendor/app-tailwind.css">` ile,
   diğer CDN referanslarını `./vendor/` yerel kopyalarıyla değiştirir;
   `VENDOR_INTEGRITY` kapsamında `vendor/` çekirdek dosyalarının boyut/SHA-256
   bütünlüğünü, `vendor/fonts.css` sıfır uzak URL kuralını ve 4 değişken `.woff2`
   font dosyasının `wOF2` (`774F4632`) başlıklarını doğrular.
3. `web-mobile/` içindeki `mobile-safe-area.css`, `native-runtime.js`,
   3 kısayollu `manifest.json`, `privacy.html` (sürüm rozeti `package.json` ile
   eşitli, `destek@vardenk.app`), `sw.js` (önbellek adı `butcepro-shell-v8.0.0`;
   5 `.webp` + 4 `.woff2` dahil, `/api/`, `/download/` ve `/install-phone`
   doğrudan ağ geçişli), `assets/*.webp` (`REQUIRED_WEB_MOBILE_FILES`,
   `RIFF/WEBP` + `< 65 KB`/dosya ve `< 240 KB` toplam bütçe kapılı) ve `icons/*`
   dosyaları `www/` altına kopyalanır.
4. `scripts/build-public-site.mjs` (`npm run build:site` + `.github/workflows/deploy-web.yml`)
   `public-config.json` ile `site/*`, `web-mobile/privacy.html`, `icons/`,
   `assets/` ve `www/` -> `app/` çıktılarını `dist/public-site/` altında
   birleştirir; `.nojekyll`, sıkı CSP (`form-action 'self'` dahil) + `COOP`/
   `CORP`/`HSTS` `_headers` yazar ve sıfır uzak script/link ile sıfır emoji
   doğrulamasını otomatik çalıştırır.
5. `assertOfflineHtml()` üretilen `www/index.html` (ve `dist/public-site/app/index.html`)
   içinde sıfır uzak `<script src="http...">`, sıfır `<link href="http...">` ve
   sıfır çalışma zamanı Tailwind JIT betiği kaldığını doğrular.
6. Electron `app://butcepro/index.html` (ve `scripts/pc-server.mjs` HTML
   rotaları; `ensureWwwFresh` içine 4 `.woff2`, `vendor/fonts.css` ve 5 `.webp`
   dahil + tek `try/catch` `statSync`) sıkı CSP + `COOP`/`CORP`/`Permissions-Policy`
   ve `.webp`/`.woff2` MIME başlıklarıyla, Capacitor Android ise
   `assets/public/index.html` üzerinden aynı `www/` paketini açar; `www/`,
   `dist/` ve `vendor/app-tailwind.css` elle düzenlenmez.

---

## 3. Taslak 1 "Zümrüt Banka 2026" / SVG / İkon / 3B WebP / `.woff2` Mimarisi ve Seçenek 2 Teknik Süreklilik Tablosu

### Taslak 1 "Zümrüt Denge" Marka ve İkon Geometrisi (`v2.5.0+` / Studio `v3.0.0+` / Zümrüt Banka `v4.4.0+`)

- **Renk Sistemi:** Koyu Zümrüt Banka 2026 (`obsidian`) tuvali `#090B10`
  (kademeli yüzeyler `#11151E` / `#161C28` / `#1E2636`), açık (`ivory`) tuval
  `#F6F8FA` (`#FFFFFF` kart tabanı), rozet squircle yüzeyi `#111827`, zümrüt
  aksanı `ivory` `#059669`, `obsidian` `#10B981` -> `#34D399` (açık widget alt
  metni `#6EE7B7`).
- **3 Parçalı Dilimli V SVG (`viewBox="0 0 192 192"`):**
  - Parça 1 (Sol üst kol): `M 32,48 L 66,48 L 87.9,102.0 L 60.1,109.0 Z`
  - Parça 2 (Sağ üst yükselen kol): `M 126,48 L 160,38 L 138.4,89.4 L 105.9,97.5 Z`
  - Parça 3 (Alt V tabanı + iç çentik): `M 64.7,118.8 L 92.0,112.0 L 96,122 L 101.0,109.8 L 133.2,101.7 L 112,152 L 80,152 Z`
- **Tema Duyarlı Rozet (`.bp-brand-badge`) ve Data-URI Favicon:**
  `kisisel_muhasebe.html` içinde `.bp-brand-badge` koyu temada `#111827` zemin +
  `rgba(52,211,153,0.22)` kenarlık ve `.bp-brand-arm1`/`.bp-brand-base` `#10B981`,
  `.bp-brand-arm2` `#34D399` kullanır; açık temada (`html:not(.dark)` / `ivory`)
  `#10B981` squircle zemin üzerine `#FFFFFF` V parçaları çizer. `<head>` içindeki
  `data:image/svg+xml` favicon dış ağ isteği yapmaz.
- **Çok Platformlu Raster ve Android Vektör Üretimi:**
  - `web-mobile/icon.svg`, `scripts/generate-icons.mjs` (4x4 supersampled
    poligon rasterizer + `#10B981` -> `#34D399` gradyanı) ve
    `scripts/generate-store-assets.mjs` (saf Node `zlib` Microsoft Store
    `build/appx/*.png` üreticisi) `rounded`, `maskable` (`%72` safe-zone,
    `#0B0F17`), `circle` (`%82`), `foreground` (`%68`, saydam), 4 çerçeveli
    (`16, 32, 48, 256`) `web-mobile/icons/butcepro.ico`, 4 Store `.png` karesi
    ve 15 Android `mipmap-*/ic_launcher*.png` dosyasını üretir.
  - Android XML vektörleri: `108x108` adaptif safe-zone (`ic_launcher_foreground.xml`,
    `drawable-v24/ic_launcher_foreground.xml`, `ic_splash_logo.xml`), `192x192`
    widget logosu (`ic_widget_logo.xml`), Zümrüt Banka 2026 koyu obsidyen
    (`#090B10` -> `#0F141E` + `#3810B981` kenar + `#141A26` -> `#101520` /
    `#263044` iç kartlar) sabit `dp` `autoSize` (`18dp`/`20dp`) `4x2`/`2x1`
    widget düzenleri (`widget_bg.xml`, `widget_card_bg.xml`, `widget_pill_bg.xml`,
    `widget_cta_bg.xml`, `widget_divider_h.xml`, `widget_divider_v.xml`) ve
    `#0B0F17` zeminli `360x360` `splash.xml`.

### Zümrüt Banka 2026 — Yerel `.woff2`, 3B `.webp` & OKLAB / Geist Material Hattı (`v4.2.0`–`v8.0.0`)

- **Gerçek Yerel Değişken `.woff2` Yazı Tipleri (`vendor/fonts/` + `vendor/fonts.css`, toplam `~178 KB`):**
  Resmi SIL OFL `@fontsource-variable/plus-jakarta-sans` ve
  `@fontsource-variable/inter` paketlerinin `latin` + Türkçe `ğüşöçıİĞÜŞÖÇ₺`
  `latin-ext` alt kümeleri (`plus-jakarta-sans-latin.woff2`,
  `plus-jakarta-sans-latin-ext.woff2`, `inter-latin.woff2`, `inter-latin-ext.woff2`)
  doğrudan paket içine gömülür; `vendor/fonts.css` sıfır uzak URL ile
  `font-weight: 400 800`, `unicode-range` ve `font-display: swap` tanımlar,
  `scripts/sync-web.mjs` her eşitlemede `wOF2` başlıklarını doğrular.
- **5 Özgün 3B Studio `.webp` Varlığı (`web-mobile/assets/*.webp`, `< 65 KB`/dosya, toplam `~40 KB < 240 KB`):**
  `scripts/optimize-visual-assets.mjs` ile üretilip `RIFF/WEBP` imzasıyla
  doğrulanan 5 çevrimdışı varlık: `hero-vault-3d.webp` (`384x384`, `~10 KB`),
  `afford-compass-3d.webp` (`320x320`, `~8.3 KB`), `esnaf-kasa-3d.webp`
  (`320x320`, `~5.2 KB`), `portfolio-gems-3d.webp` (`320x320`, `~6.9 KB`) ve
  `sync-orbit-3d.webp` (`320x320`, `~9.8 KB`). Arayüzde tüm 3B görseller
  `resolveVisualAsset` yardımcısı (`loading="lazy"`, `decoding="async"`,
  `aspect-square`, sıfır uzak URL, kök dizin yedeği) üzerinden çizilir ve
  `web-mobile/sw.js` (`butcepro-shell-v8.0.0`) tarafından çevrimdışı önbelleğe
  alınır.
- **7 Tema OKLAB / Vercel Geist Material & Mat Yüzey Tokenları:** `:root` ve 7
  temada (`ivory`, `obsidian`, `sapphire`, `emerald`, `amethyst`, `crimson`,
  `indigo` "Gece İndigo" `#0A0B10` + `#7C83FF`/`#6366F1`) `color-scheme: light
  dark`, `accent-color: var(--accent)`, `--surface-glass`, `--card-specular`,
  `--shadow-card`, `--shadow-hero`, `--hero-mesh-1`, `--hero-mesh-2` tokenlarına
  ek olarak `--mat-base`, `--mat-raised`, `--mat-floating` ve `--hairline`
  (Chromium bug `565837690` düzeltmesiyle `color-mix(in oklab, ...)` + uyumlu
  sabit yedek) yükselti katmanları tanımlıdır; tüm kart yüzeyleri parıltı ve
  imleç izli arka plan animasyonu olmadan sakin mat görünümde tutulur.

### Teknik Süreklilik Tablosu (Seçenek 2 — Sıfır Veri Kaybı Sözleşmesi)

Kullanıcı görünürde **Vardenk** adını ve mat "Zümrüt Banka 2026" Studio
kimliğini alırken, aşağıdaki dahili tanımlayıcılar mevcut kullanıcı verilerini,
eşitlemeyi ve güncelleme zincirini kırmamak için **bilerek sabit** bırakılmıştır:

| Teknik Sabit / Tanımlayıcı | Sabit Değer | Neden Sabit Kaldı? (Sıfır Veri Kaybı Gerekçesi) |
| --- | --- | --- |
| `STORAGE_KEY` ve kurtarma/ayar anahtarları | `butcepro_state_v4`, `butcepro_cloud_sync_v1`, `butcepro_update_conf_v1`, `butcepro_last_error_v1`, `butcepro_corrupt_backup_v1`, `butcepro_pin_hash_v1` | Tarayıcı ve WebView içindeki mevcut kullanıcı işlem defteri, bütçeleri, PIN kilidi ve Gist yapılandırması güncelleme sonrası sıfırlanmadan doğrudan açılır. |
| Gist eşitleme dosya/kuyruk şeması | `butcepro-data.json`, `inbox-*.txt`, `BP-SYNC:` (ek günlük yedek: `vardenk-backup-daily.json`, isteğe bağlı E2EE zarfı: `vardenk-e2ee-v1`, Relay eşleştirme: `VDK-RELAY:`) | Eski BütçePro cihazları ile yeni Vardenk sürümleri aynı gizli GitHub Gist üzerinde çakışmasız (`mergeStates`) çalışmaya devam eder. |
| Android Uygulama Kimliği | `applicationId` / `namespace` = `com.butcepro.app` | Mevcut kurulu Android cihazlarda ve Google Play Console'da yeni uygulama yerine doğrudan sorunsuz sürüm yükseltmesi (`versionCode 27`) sağlar. |
| Masaüstü Paket Adı ve `appId` | `package.json` `"name": "butcepro-mobile"`, `appId: com.butcepro.desktop` | Electron kullanıcı veri dizininin (`%APPDATA%\butcepro-mobile`) değişmemesini sağlayarak PC'deki yerel verileri korur. |
| Masaüstü İkon Dosya Yolu | `web-mobile/icons/butcepro.ico` | Dosya içeriği yeni Taslak 1 Vardenk ikonuyla yenilenirken `electron-builder` ve köprü yapılandırma yolları geriye uyumlu kalır. |
| İç Köprüler, Protokol ve IPC | `window.ButceProDesktop`, `window.ButceProNativeBridge`, `app://butcepro/index.html`, `butcepro:*` | Ön yüz, Electron `preload.cjs`, Kotlin köprüsü ve QA testleri arasında kırılma riski sıfırlanır. |

---

## 4. Hibrit `SQLite` + `FTS5`/`FTS4`, `VardenkLocalDB`, 3 Katmanlı Kasa ve Canlı Senkron

### A. 3 Katmanlı `VardenkSqlEngine` Adaptörü ve `vardenk_ledger.db` Mimarisi

`v2.7.0` itibarıyla Vardenk, platforma özel harici C++/npm bağımlılığı olmadan
doğrudan çalışma zamanının yerleşik `SQLite` motorunu kullanır ve
`kisisel_muhasebe.html` içindeki `VardenkSqlEngine` adaptörü üzerinden otomatik
arka uç seçer:

1. **Windows Masaüstü (`desktop/sqlite-db.cjs` -> `'node:sqlite'`, `fts5`):**
   - Electron 45 (Node 24) yerleşik `require('node:sqlite').DatabaseSync` ile
     `%APPDATA%\butcepro-mobile\vardenk_ledger.db` dosyasını açar (`try/catch`
     ile eski Node sürümlerinde sessiz fallback).
   - `PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA temp_store = MEMORY;`.
   - `v4.3.0` ile `transactions` tablosu `profile_id TEXT NOT NULL DEFAULT 'personal'`
     (mevcut DB'lerde `idx_tx_profile_year` indeksinden önce `ALTER TABLE`
     geçişi), `searchTransactions`/`getMultiYearAnalytics` için `opts.profileId`
     filtresi (`supportsProfileFilter: true`) ve `butcepro:sql-sync` üzerinden
     gerçek artımlı `dirtyTxIds`/`deletedTxIds` upsert/delete desteği taşır.
2. **Android Mobil (`VardenkSqliteStore.kt` -> `'android-sqlite'`, `fts4`):**
   - Standart Android SDK `SQLiteOpenHelper(context, "vardenk_ledger.db", null, 2)`
     (`v1 -> v2` geçişinde `ensureProfileIdColumn` indeks öncesi çağrılır) ve
     `onConfigure { db.enableWriteAheadLogging() }` + tüketilen `PRAGMA
     synchronous = NORMAL` ile çalışır (`minSdk 23+` uyumlu, 0 dış Gradle
     paketi, 0 yeni izin).
   - `ButceProNativePlugin.kt` içindeki tek iş parçacıklı `sqlExecutor`
     (`Executors.newSingleThreadExecutor()`, `handleOnDestroy()` içinde kapanır
     ve `RejectedExecutionException` korumalıdır) sayesinde UI iş parçacığını
     asla bloke etmez.
3. **Web / PWA / Sanal Test (`kisisel_muhasebe.html` -> `'indexeddb-fts-index'`, `tr-folded-index`):**
   - `calcRevision` ile önbelleğe alınmış ters token indeksi (`_memFtsIndex`:
     katlanmış token -> `txId Set`) ve yıl/ay/kategori/marka özet haritaları
     üzerinden aynı arama/analiz sözleşmesini sunar.

#### Ortak `vardenk_ledger.db` Tablo ve İndeks Yapısı

- `meta (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)`:
  Tam JSON durum ağacını (`state_json`) taşır; yazmadan önce `token`,
  `githubToken`, `syncToken`, `syncConfig`, `pinCode`, `pinSalt`, `pinIter`,
  `passphrase`, `e2eePassphrase`, `recoveryKey`, `relayKey`, `syncKey` ve
  `relayToken` alanları derinlemesine temizlenir.
- `transactions (id TEXT PRIMARY KEY, profile_id, date, year, month_key, type, title, amount, category_id, merchant_id, method, horizon, note, items_text, reviewed, source, updated_at, raw_json)`:
  B-tree indekslerle hızlandırılır: `idx_tx_date (date DESC)`,
  `idx_tx_year_type (year, type)`, `idx_tx_month_type (month_key, type)`,
  `idx_tx_cat_year (category_id, year)`, `idx_tx_merchant (merchant_id)` ve
  `idx_tx_profile_year (profile_id, year)`.
- `transactions_fts`: Masaüstünde `USING fts5(id UNINDEXED, search_text, tokenize='unicode61')`,
  Android'de `USING fts4(tx_id, search_text)` (`WHERE t.id IN (SELECT tx_id FROM
  transactions_fts WHERE search_text MATCH ?)` alt sorgusuyla çift toplam
  korumalı). `search_text` sütunu Türkçe aksansız katlanmış `title + note +
  items_text + method + date` metnini içerir.
- `snapshots` (hem `desktop/sqlite-db.cjs` hem `VardenkSqliteStore.kt` içinde,
  en fazla `20` kayıt): `id`, `created_at`, `reason`, `label`, `tx_count`,
  `state_json`.

#### Türkçe Aksansız Tam Metin Arama ve Çok Yıllı Analiz (`foldTurkishForFts` / `foldTurkishSearch`)

- `İ`/`I`/`ı` -> `i`, `Ş`/`ş` -> `s`, `Ğ`/`ğ` -> `g`, `Ü`/`ü` -> `u`,
  `Ö`/`ö` -> `o`, `Ç`/`ç` -> `c` dönüşümü + NFD aksan temizliği + noktalama
  normalleştirmesi uygulanır. Çoklu kelime prefix sorgusu (`"tok1"* "tok2"*`
  FTS5 / `"tok1* tok2*"` FTS4) enjeksiyona karşı korumalıdır; `"alisveris"`
  yazımı `"Alışveriş"`, `"dogalgaz"` yazımı `"Doğalgaz"`, `"migros sut"` çoklu
  sorgusu ilgili fiş/kalemleri eşler.
- `getMultiYearAnalytics({ year, profileId })` SQL `GROUP BY year`, `GROUP BY month_key`,
  `GROUP BY category_id`, `GROUP BY merchant_id` ve tarih aralığı toplamlarını
  milisaniye cinsinden (`elapsedMs`) hesaplar.
- **Yaşam Döngüsü:** `saveState()` `500ms` debounce ile `VardenkSqlEngine.syncFromState(state)`
  çalıştırır (arka plana geçerken `flushSyncBeforeBackground()` anında gönderir);
  `hydrateFromDurableSources()` başlangıçta `VardenkLocalDB` ve Dış Kasayla
  birlikte `VardenkSqlEngine.loadState()` kontrolünü de yapar.

### B. Kalıcı Yerel Veritabanı (`VardenkLocalDB` — `vardenk_db_v1` IndexedDB)

- **4 ObjectStore:** `meta` (`keyPath: 'key'`), `transactions` (`keyPath: 'id'`,
  indeksler: `by_date`, `by_type`, `by_cat`, `by_updated`), `snapshots`
  (`keyPath: 'id'`, indeks: `by_ts`, max `20` anlık görüntü, `'daily'` gün
  başına tekilleştirilmiş) ve `receipt_blobs` (yetim temizlikli yerel WebP fiş
  fotoğrafları).
- `navigator.storage.persist()` + `estimate()`, `QuotaExceededError` koruyucu
  fallback, `400ms` debounced kayıt ve `#resetEmptyBtn` öncesi `saveEmergencyPreResetBackup(state)`
  (`'pre-reset'`).

### C. 3 Katmanlı Silinmeye Karşı Yedek Kasası

| Katman | Hedef ve Konum | Mekanizma ve Koruma Kuralları |
| --- | --- | --- |
| 1. Windows PC Kasası | `desktop/vault.cjs` -> `Belgelerim/Vardenk-Yedekler` (`resolveVaultDir`) | Atomik yazım (`<hedef>.tmp.<pid>.<rand>` -> `fs.renameSync`); `vardenk-latest.json` öncelikli hızlı okuma + hafif dosya sayımı (`backupCount`), en yeni `14` `vardenk-YYYY-MM-DD.json` ve max `5` `vardenk-pre-reset-YYYY-MM-DD-HHmmss.json`. Bozuk `latest` durumunda geçerli en yeni `vardenk-*.json` fallback'i ve sıkı path-traversal engeli. |
| 2. Android İzinsiz Kasa | `ButceProNativePlugin.kt` -> `filesDir/vardenk-vault` + Android 10+ `İndirilenler/Vardenk-Yedekler` (`MediaStore.Downloads`) | `Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q` (`@RequiresApi(Q)`) izolasyonu ve `vaultLock` okuma/yazma kilidi; **hiçbir yeni depolama izni eklenmez**. Uygulama kaldırılıp yeniden kurulduktan sonra UID sahipliği değiştiği için `vardenk-latest.json` üzerine yazamazsa `SecurityException` yakalayıp tarih damgalı yeni kayıt oluşturur; okuma aşamasında `_updatedAt` değerine göre en güncel geçerli adayı seçer. |
| 3. Bulut Günlük Yedeği | Gizli GitHub Gist -> `vardenk-backup-daily.json` | Yalnız gerçek veri varken ve eşitleme bağlıysa günde 1 kez aynı `PATCH` içinde güncellenir; `#restoreCloudDailyBackupBtn` (`restoreCloudDailyBackup()`) ile tek tıkla geri yüklenir. |

- **Token/Gizli Bilgi Temizliği:** `desktop/sqlite-db.cjs` (`sanitizeStateForStorage`),
  `desktop/vault.cjs` (`sanitizeStateJsonForVault`), `VardenkSqliteStore.kt`,
  `VardenkHelpers.kt` (`VardenkVaultSanitizer.SECRET_KEYS`) ve
  `ButceProNativePlugin.kt` veritabanı/kasa dosyalarına yazmadan önce `token`,
  `githubToken`, `syncToken`, `syncConfig`, `pinCode`, `pinSalt`, `pinIter`,
  `passphrase`, `e2eePassphrase`, `recoveryKey`, `relayKey`, `syncKey` ve
  `relayToken` alanlarını **derinlemesine ve kesinlikle temizler**.

### D. Doğrudan Canlı Eşitleme Ritimleri (`800ms` / `15s` / `3s`)

- `CLOUD_PUSH_DEBOUNCE_MS = 800`, `CLOUD_POLL_INTERVAL_MS = 15000` (ETag `304`
  koşullu sorgu), `AUTO_PULL_THROTTLE_MS = 3000`, çevrimiçi geçici push hatası
  yeniden denemesi (`10s -> 30s -> 60s`).
- `window.focus`, Electron `mainWindow.on('focus')` (`'window-focus-sync'`),
  Android `appStateChange`/`resume` (`web-mobile/native-runtime.js`) üzerinde
  anında çekme; `visibilitychange`/`pagehide`/`appStateChange(false)` anında
  `flushSyncBeforeBackground()` (`< 60000` byte yüklerde `fetch(..., { keepalive: true })`
  + anında `VardenkSqlEngine`, `VardenkLocalDB` ve Kasa yazımı).

### E. Çok Kanallı Eşitleme (`VardenkSyncAdapters`), Sıfır-Bilgi Relay (`cloud-relay/`), Aynı Wi-Fi LAN & `.vardenk` (`v5.0.0`)

`v5.0.0` ile eşitleme katmanı tek bir sağlayıcıya bağımlı olmaktan çıkarılıp
`window.VardenkSyncAdapters` (`#syncProviderTabs`) üzerinden 3 ağ adaptörü + 1
tamamen çevrimdışı taşınabilir dosya katmanı olarak birleştirilmiştir (ayrıntılı
ölçek ve maliyet projeksiyonu: `docs/PUBLIC_LAUNCH_ARCHITECTURE.md`):

1. **Sıfır-Bilgi Cloud Relay (`vardenk-relay` — `cloud-relay/`):**
   - Sıfır harici `npm` bağımlılığıyla Node 24 + yerleşik `node:sqlite` WAL
     (`cloud-relay/server.mjs`, `cloud-relay/protocol.mjs`, `Dockerfile`,
     `docker-compose.yml`) ve Cloudflare Workers + KV (`cloud-relay/worker.mjs`,
     `wrangler.toml`) olarak dağıtılabilir (`npm run relay:start`).
   - Uç noktalar: `GET /health`, `POST /v1/vaults`, `GET/PUT/DELETE /v1/vaults/:vaultId`.
   - **Sunucu Tarafı Düz Metin Reddi (`HTTP 422 PLAIN_TEXT_FORBIDDEN`):**
     Yalnız `format === 'vardenk-e2ee-v1'` şifreli zarfları kabul eder; düz metin
     JSON kesinlikle reddedilir. `syncKey` sunucuda yalnız tuzlu sabit-süreli
     (`timingSafeEqual`) özet olarak saklanır; `5 MB` yük sınırı (`HTTP 413`),
     `ETag` (`304`/`409`) ve `120 req/dk` hız limiti uygulanır. Cihaz eşleştirme
     biçimi `VDK-RELAY:` olarak üretilir.
2. **Aynı Wi-Fi Doğrudan LAN Eşitleme (`lan-direct` — `scripts/pc-server.mjs`):**
   - İnternetsiz yerel ağda `GET /api/lan-sync/status` (asla gizli anahtar
     dönmez), yalnız loopback üzerinden başlatılan `POST /api/lan-sync/start`
     (6 haneli rastgele PIN + 15 dk TTL + bellekte tuzlu SHA-256 özeti) ve özel
     LAN/loopback IPv4 + `crypto.timingSafeEqual` + 5 hatalı denemede `429`
     kilidi kullanan `POST /api/lan-sync/exchange` ile bellek içi aktarım yapar;
     sunucu kapandığında oturum belleği temizlenir.
3. **Kişisel GitHub Gist (`github-gist`, Seçenek 2 Uyumlu):**
   - Mevcut `#cloudSyncForm`, `BP-SYNC:`, `butcepro-data.json`, `inbox-*.txt`,
     `vardenk-backup-daily.json` ve `#syncE2eeCard` sıfır kırılmayla korunur.
4. **Taşınabilir Şifreli `.vardenk` Dosya Yedeği (`window.VardenkPortableBackup`):**
   - Sunucusuz ve çevrimdışı cihaz taşıması için kullanıcı parolasıyla
     `AES-256-GCM` şifrelenmiş `.vardenk` dosyası dışa/içe aktarır
     (`#vardenkFileModal`: `Birleştir` / `Üzerine Yaz` + `Geri Al`).

---

## 5. Android `standard` vs `full` DEX-Temiz Flavor Mimarisi

Doğrudan indirilen (sideload) APK'larda Google Play Protect'in Enhanced Fraud
Protection kuralları yalnız manifest izinlerini değil, APK içindeki `classes*.dex`
bayt kodunu da tarar. `v8.0.0` (`versionCode 27`) sürümünde `v1->v2` geçişli ve
güvenli `IN (SELECT ...)` FTS4 gerçek artımlı `SQLiteOpenHelper` (`profile_id` +
`snapshots` + tüketilen `PRAGMA synchronous = NORMAL`), kurtarmalı Android
KeyStore (`AES/GCM/NoPadding`, `sync_github_token` öncelikli `VardenkSecureStore`)
+ `BackgroundPushPolicy` + `VardenkVaultSanitizer.SECRET_KEYS` (`relayKey`,
`syncKey`, `relayToken` dahil), arka plan `ExifInterface`/cache-file consume-once
`ACTION_SEND` metin/görsel dekont alıcısı, Zümrüt Banka 2026 koyu obsidyen
(`#090B10`->`#0F141E` + `#3810B981`, iç kart `#141A26`->`#101520` + `#263044`)
sabit `dp` `autoSize` (`18dp`/`20dp`) `2x1` / `4x2` widget (`widget_bg.xml`,
`widget_card_bg.xml`, `widget_divider_h.xml`/`widget_divider_v.xml`),
`unlockAndRun` `TileService`, `vaultLock` korumalı izinsiz yedek kasası ve
`fastlane/metadata/android/` (`tr-TR`/`en-US`, `changelogs/27.txt`) mağaza
varlıkları standart Android SDK ile yazıldığından `AndroidManifest.xml`'e hiçbir
yasaklı/depolama izni ve `build.gradle`'a harici NDK bağımlılığı eklenmemiştir:

```text
android/app/src/
  main/
    AndroidManifest.xml                 (izin/servis temiz; ACTION_SEND + 2x1/4x2 widget + TileService; allowBackup="false", sifir depolama izni)
    java/com/butcepro/app/
      MainActivity.kt                   (WebView + Android 15 systemBars/displayCutout/ime --bp-ime-height + WindowInsetsControllerCompat + arka plan ExifInterface/cacheDir consume-once ACTION_SEND + guvenli JSON.parse + clipData/UTF-8 Reader/fileSize/onDestroy temizligi)
      VardenkSqliteStore.kt             (SQLiteOpenHelper v2 WAL + guvenli FTS4 IN(SELECT) + v1->v2 indeks oncesi profile_id + gercek artimli dirtyTxIds/deletedTxIds + snapshots + ortak getMultiYearAnalytics + derin gizli alan temizligi)
      ButceProNativePlugin.kt           (NotificationFeatureBridge + sync_github_token onceligi + RejectedExecutionException + BackgroundPushPolicy + getAppInfo (v8.0.0 / 27) + User-Agent Vardenk-Android/8.0.0 + vaultLock Vault + widget NaN/Infinity + sqlExecutor)
      VardenkSecureStore.kt             (Android KeyStore AES/GCM + KeyPermanentlyInvalidatedException anahtar kurtarma)
      VardenkHelpers.kt                 (TR_DATE_REGEX 2/4 haneli tarih maskesi + milyon tutar ayristirma + foldTurkish + VardenkVaultSanitizer.SECRET_KEYS relayKey/syncKey/relayToken dahil)
      ButceProWidgetProvider.kt         (Zumrut Banka 2026 koyu obsidyen 4x2 sabit 18dp autoSize ana ekran ozet widget'i — widget_butcepro.xml, NaN korumali)
      ButceProCompactWidgetProvider.kt  (Zumrut Banka 2026 koyu obsidyen 2x1 sabit 20dp autoSize kompakt ana ekran widget'i — widget_butcepro_compact.xml)
      VardenkQuickTileService.kt        (Android Hizli Ayarlar Dosemesi -> unlockAndRun + OPEN_QUICK15)
      NotificationQueueStore.kt         (Genel SQLite kuyruk yardimcisi)
  standard/                             (Varsayilan dogrudan telefon APK'si: Vardenk-android.apk — DEX-temiz)
    AndroidManifest.xml                 (Minimal manifest)
    java/com/butcepro/app/
      NotificationFeatureBridge.kt      (SUPPORTED = false; dinleyici/banka/pil/OTP kodu YOK)
  full/                                 (Play Store AAB: Vardenk-release.aab + tam APK: Vardenk-full.apk)
    AndroidManifest.xml                 (ButceProNotificationListener servis tanimi)
    java/com/butcepro/app/
      ButceProNotificationListener.kt   (TR_LOCALE banka tespiti + USD/EUR tutar regex destegi)
      NotificationFeatureBridge.kt      (SUPPORTED = true; tam bildirim dinleyici & pil ayar yonlendirmesi)
  test/
    java/com/butcepro/app/
      VardenkUnitTests.kt               (22/22 JUnit testi: pluginFallbackMetadata_matchesV800AndVersionCode27 / 27L / 8.0.0, publicLaunchZeroKnowledgeRelay_sanitizationAndPlaintextPushGate, 2/4 haneli TR_DATE_REGEX, milyon dekont, pinCode/pinSalt/pinIter/relayKey/syncKey/relayToken temizligi, BackgroundPushPolicy sync_github_token, widget NaN/Infinity & para bicimlendirme, SQLite gecis/FTS4 + sihirbaz profil/FTS tutarliligi, foldTurkish)
```

- **Çift Güvenlik Kapısı, Sıkı Tag İmzalama, Fastlane Metadata ve `22/22` JUnit (`scripts/build-apk.mjs` + `.github/workflows/android-apk.yml`):**
  1. `verifyStandardManifestSecurityGate` ve CI manifest kontrolü: `aapt2 dump xmltree`
     ile `standard` ve yayın APK'larında `BIND_NOTIFICATION_LISTENER_SERVICE`,
     `NotificationListenerService`, `POST_NOTIFICATIONS`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`,
     `WRITE_EXTERNAL_STORAGE`, `READ_EXTERNAL_STORAGE` ve `MANAGE_EXTERNAL_STORAGE`
     bulunmadığını doğrular.
  2. `verifyStandardDexSecurityGate`: `standard` APK içindeki tüm `classes*.dex`
     dosyalarını tarayıp yasaklı dinleyici/banka/pil/OTP/install dizgelerini engeller.
  3. **Sıkı Tag İmzalama, Fastlane & CI:** `android/app/build.gradle`
     `-PSTRICT_RELEASE_SIGNING=true` bayrağını destekler;
     `fastlane/metadata/android/{tr-TR,en-US}/` altında Play Console başlık,
     kısa/uzun açıklama ve `changelogs/27.txt` sürüm notları tutulur;
     `.github/workflows/android-apk.yml` `paths:` filtresi, dinamik SDK + Gradle
     önbelleği, `./gradlew testStandardDebugUnitTest` (`22/22` test), tag
     yayınlarında fail-closed signing kapısı, R8 `mapping.txt` ve
     `SHA256SUMS-android.txt` artefakt yüklemesi çalıştırır.
- **Uygulama İçi Android Güncelleyici Seçimi (`kisisel_muhasebe.html`):**
  GitHub Release varlıklarında önce `/(?:vardenk-android|vardenk-release|butcepro-release)\.apk$/i`
  ile `Vardenk-android.apk` seçilir; ardından `-full` içermeyen `.apk`, en son
  fallback uygulanır. Böylece Play Protect uyumlu standart paket daima öncelik alır.

---

## 6. Electron Masaüstü, Windows 11 Akıllı Uygulama Denetimi / Store MSIX, Paketleme ve E2E Sözleşmesi

- **Güvenlik, Yerel `.webp`/`.woff2` MIME, CSP, `COOP`/`CORP`/`Permissions-Policy`, Async OS `safeStorage`, İzole `--ui-audit` ve Atomik Kayıt (`desktop/electron-main.cjs`):**
  - `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`,
    `app://butcepro/` üzerinde `.webp` (`image/webp`), `.jpg`/`.jpeg`
    (`image/jpeg`), `.woff2` (`font/woff2`), `.woff` (`font/woff`) MIME eşlemesi,
    HTML yanıtlarında sıkı `Content-Security-Policy` (`https://cdn.jsdelivr.net`
    dahil `connect-src`, `object-src 'none'`, `frame-ancestors 'none'`),
    `Cross-Origin-Opener-Policy: same-origin-allow-popups`,
    `Cross-Origin-Resource-Policy: same-origin` ve `Permissions-Policy:
    camera=(), geolocation=(), microphone=(), payment=(), usb=()` yanıt
    başlıkları; `scripts/pc-server.mjs` HTML/varlık rotalarında aynı MIME +
    `Content-Security-Policy` + `X-Frame-Options: DENY` +
    `Referrer-Policy: no-referrer`.
  - Electron 45 `await safeStorage.isAsyncEncryptionAvailable()` kullanan async
    `butcepro:secure-store-get/set/delete` IPC kanalları (`0` deprecation
    uyarısı) GitHub belirteçlerini ve E2EE parolasını
    `userData/vardenk-secrets.enc.json` içinde işletim sistemi düzeyinde şifreler.
  - `createMainWindow()` içinde `autoHideMenuBar: true`, Zümrüt Banka 2026
    paletine hizalanmış başlangıç rengi (`ivory` açık `#F6F8FA` / `obsidian`
    koyu `#090B10`; `desktop/preload.cjs` `version: '8.0.0'`), `setTitleBarOverlay`
    güvenli çağrısı, atomik geçici dosya + `renameSync` ayar/pencere yazımı ve
    `Görünüm` menüsünde `Yakınlaştır`/`Uzaklaştır`/`Varsayılan Boyut` kısayolları
    bulunur.
  - `auditViewportUi`: kalıcı olmayan `partition: 'vardenk-ui-audit'` oturumu,
    `IS_NON_INTERACTIVE` kasa yazım koruması, dış HTTPS istekleri için
    `protocol.handle('https', ...)` temiz `200 OK` JSON + CORS mock yanıtı ve
    **`warningsCount === 0`** sert kapısıyla çalışır.
- **Yalın Çoklu Platform Paketleme, `$0` Microsoft Store `.appx`/MSIX, Winget, Web Portalı & Aynı Wi-Fi LAN Sunucusu (`electron-builder.yml`, `electron-builder.store.yml`, `packaging/winget/`, `site/`, `scripts/pc-server.mjs`):**
  - `electron-builder.yml`: `requestedExecutionLevel: asInvoker`,
    `deleteAppDataOnUninstall: false`, `npmRebuild: false`, `"!node_modules/**/*"`,
    `electronLanguages: ['tr', 'en-US']` ve `compression: maximum` ile gereksiz
    paket/dil artıkları elenir; `verifyCleanDesktopBundle(winUnpackedDir)` kapısı
    `resources/app.asar < 5 MB` ve `unpacked/node_modules = 0` doğrular.
  - Windows çıktıları: `Vardenk-Setup-${version}.exe`, `Vardenk-${version}-Portable.exe`,
    `win-unpacked/Vardenk.exe`, `Vardenk.lnk`; ek olarak release metadata için
    `.blockmap` ve `latest.yml` üretilip `SHA256SUMS.txt` içine eklenir.
    `electron-builder.yml` içinde `mac` (`dmg`, `x64`/`arm64`) ve `linux`
    (`AppImage`/`deb`, `category: Finance`) hedefleri; `packaging/winget/`
    altında ise Windows Paket Yöneticisi (Winget) Manifest `1.6.0` kiti
    (`Vardenk.Vardenk`, `8.0.0`) yer alır.
  - **`$0` Ücretsiz Microsoft Store `.appx`/MSIX Hattı (`v5.1.0+` — Windows 11 Smart App Control Kalıcı Çözümü, bkz. `docs/WINDOWS_SECURITY_AND_SIGNING.md`):**
    - `scripts/generate-store-assets.mjs` (`npm run pc:store-assets`): sıfır dış
      bağımlılıkla saf Node (`zlib`) PNG kodlayıcı kullanarak `build/appx/`
      altına 4 Taslak 1 Zümrüt Denge karesi (`StoreLogo.png` `50x50`,
      `Square44x44Logo.png` `44x44`, `Square150x150Logo.png` `150x150`,
      `Wide310x150Logo.png` `310x150`) üretir (`89 50 4E 47` doğrulamalı).
    - `electron-builder.store.yml` (`appId: com.butcepro.desktop`,
      `output: dist/store`, `!node_modules/**/*` + `!build/**/*`, `app.asar < 5 MB`)
      ve `scripts/build-msix.mjs` (`npm run pc:msix`, `MSIX_IDENTITY_NAME` /
      `MSIX_PUBLISHER` / `MSIX_PUBLISHER_DISPLAY_NAME`, `verifyCleanDesktopBundle`,
      `.appx` `PK` başlık kontrolü ve `dist/store/SHA256SUMS.txt`) ile
      `.github/workflows/windows-msix.yml` iş akışı `Vardenk-Store-8.0.0-x64.appx`
      üretir. Partner Center'a yüklendiğinde Microsoft paketi kendi kök
      sertifikasıyla imzaladığı için Windows 11 SAC engeli tamamen kalkar.
  - **Aynı Wi-Fi LAN Eşitleme Sunucusu (`scripts/pc-server.mjs`):** Mevcut
    `/api/health` (`lanSync: true`), `/`, `/install-phone`, `/download/*` ve
    sıkı güvenlik başlıklarına ek olarak `GET /api/lan-sync/status`, loopback
    kısıtlı `POST /api/lan-sync/start` (6 haneli PIN + 15 dk TTL) ve özel LAN
    `POST /api/lan-sync/exchange` (`timingSafeEqual` + 5 hatalı denemede `429`
    kilidi + kapanışta sıfırlanan bellek içi oturum) uç noktalarını sunar.
  - **Herkese Açık Web Portalı & Tüketici PWA (`public-config.json`, `site/`, `scripts/build-public-site.mjs`, `.github/workflows/deploy-web.yml`):**
    `npm run build:site` ile `dist/public-site/` altında tanıtım (`site/index.html`
    `width="104" height="104" fetchpriority="high"` kahraman görseli + `::details-content`
    SSS), indirme (`site/download.html` Windows 11 SAC `#win11-sac-box`, 10 sn engelsiz
    Edge/Chrome Masaüstü PWA kurulumu, bildirimsel `command="--copy" commandfor="..."` +
    `#copyStatusToast`), yardım merkezi (`#akilli-uygulama-denetimi` dahil), gizlilik,
    kullanım koşulları, `.nojekyll`, OS-duyarlı `<meta name="color-scheme" content="light dark">` +
    `light-dark(...)` (`0` `data-theme`), sıkı `_headers` (`CSP form-action 'self'`, `COOP`,
    `CORP`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`) ve
    `/app/` çevrimdışı PWA (`web-mobile/manifest.json` 3 kısayol +
    `butcepro-shell-v8.0.0`) üretilip GitHub Pages üzerinde yayınlanır.
  - `.github/workflows/windows-exe.yml` `paths:` filtresi, Electron önbelleği,
    paketli `--smoke-test`, `--ui-audit` (`warningsCount=0`), `npm run qa:e2e`,
    sessiz NSIS kurulumu sonrası `Start-Process -Wait -PassThru` `--smoke-test`,
    `.blockmap`/`latest.yml` release varlıkları, opsiyonel `AZURE_SIGN_*`
    geçişi, `node scripts/sign-windows.mjs --diagnose` çıktısı ve `WIN_CSC_LINK`
    varsa strict imzalama doğrulaması yapar.
- **IPC Köprüsü (`desktop/preload.cjs` -> `window.ButceProDesktop`):**
  - Görünüm & Çıktı: `syncWindowTheme`, `savePdfReport` (`Vardenk-Rapor.pdf`), `openExternal`
  - Ayarlar, İmza & Şifreli Depo: `getDesktopSettings`, `setDesktopSettings`, `getAppSigningInfo`, `secureStoreGet`, `secureStoreSet`, `secureStoreDelete`
  - Yedek Kasası (`desktop/vault.cjs`, derin `token`/`pinCode`/`pinSalt`/`pinIter`/`passphrase`/`e2eePassphrase`/`recoveryKey`/`relayKey`/`syncKey`/`relayToken` temizlikli, hızlı `vardenk-latest.json` & hafif sayımlı): `saveLocalVaultBackup`, `readLatestLocalVaultBackup`, `listLocalVaultBackups`, `readLocalVaultBackupFile`, `openLocalVaultFolder`
  - Yerleşik `SQLite` Motoru (`desktop/sqlite-db.cjs`, `profile_id` + artımlı upsert/delete + ortak profilli `getMultiYearAnalytics` şemalı): `sqlSyncState`, `sqlLoadState`, `sqlSearchTransactions`, `sqlGetAnalytics`, `sqlGetStats`
  - Güncelleme & Olaylar: `checkForUpdates`, `downloadUpdateAsset`, `openDownloadedUpdate`, `autoInstallUpdate`, `onDesktopAction`, `onDesktopSettingsChanged`, `onUpdateDownloadProgress`, `onUpdateStatus`
- **Fail-Closed Çoklu Checksum Tam `.exe` Güncelleme & Smart App Control Tanılama (`desktop/updater.cjs` & `scripts/sign-windows.mjs`):**
  - `desktop/updater.cjs` tüm `kind === 'checksums'` release varlıklarını
    (`SHA256SUMS.txt` öncelikli) tek haritada birleştirerek `SHA256SUMS-android.txt`
    gölgelemesini önler; en fazla 5 HTTPS yönlendirmesi, origin değişiminde
    `Authorization` düşürme, PE `'MZ'` kontrolü ve `dlRes.sha256Verified === true`
    şartıyla **tam `.exe` kurulum dosyası** indirir (`.blockmap` / `latest.yml`
    yalnızca release metadata olarak yayınlanır; istemci tarafı HTTP `Range`
    delta indirme henüz etkin değildir).
  - `scripts/sign-windows.mjs` HTTPS zaman damgası (`https://timestamp.digicert.com`),
    `--strict`, `resolveArtifactSigningConfig()` (`AZURE_SIGN_ENDPOINT`,
    `AZURE_SIGN_ACCOUNT`, `AZURE_SIGN_CERT_PROFILE`) ve
    `diagnoseSmartAppControlReadiness(filePath)` (`--diagnose` CLI bayrağı;
    imzasız veya öz-imzalı ikilide dürüstçe `passesSmartAppControl: false` +
    Microsoft Store `.appx`/Azure/CA/PWA önerisi) destekler.
- **Geniş Gerçek Electron 45 E2E & Tazelik Denetimi (`scripts/run-e2e-audit.mjs`, `scripts/run-ui-audit.mjs`):**
  - `npm run qa:e2e` Electron 45 tek-nesneli `console-message(details)` +
    renderer `securitypolicyviolation` dinleyicisi ve `waitFor()` kararlılığıyla
    izole `userData` üzerinde soğuk yeniden başlatma kalıcılığı, `Kişisel <-> İşletme`
    profil izolasyonu, gerçek `.csv`/`.xlsx` içe aktarma + `Geri Al`, Gün Sonu
    Kasa, Veresiye `payments[]` + cüzdan bakiyesi, `receipt_blobs` yetim
    temizliği, yanlış E2EE parola + gerçek `VDK-...` kurtarma anahtarı, `PBKDF2`
    PIN kilidi, `10.000` işlem Chromium hız ölçümü ve `0` konsol/deprecation/CSP
    hatasını doğrular.

---

## 7. 2026 "Herkes İçin 2026" (Modüler Çekirdek & Evrensel Erişim), "Tek Bakışta Sade Finans" (4+1 Kabuk), A-Z Modern Web Platformu, "Zümrüt Banka 2026" Studio UI/UX, Garanti x Papara Hesap Hareketleri, Sade Alım Kontrolü, Adım Adım Sihirbazlar, Herkese Açık Yayın, Güvenlik/E2EE, Ölçek ve Esnaf/Muhasebe Mimarisi (`v3.0.0`–`v8.0.0`)

### Kaçınılacak Eski Kalıplar

- `:root` veya temalarda eksik `--bg-card`, sabit mor `.btn-accent` veya
  uygulama genelindeki `hover:border-indigo-400`/`bg-indigo-600`/`hover:bg-indigo-500`
  ile `teal-400`/`amber-400` kalıntıları (küresel olarak `0`), açık temada
  zorlama `bg-black/30 text-white` giriş kutuları, çalışma zamanı Tailwind JIT
  (`vendor/tailwindcss-3.4.17.js` silindi), uzak font/görsel URL'leri, düz metin
  `pinCode` saklama, `10.000` satırda çift DOM çizimi, çok adımlı formlarda
  `novalidate` olmadan gizli `<input required>` kilidi, parıltılı/imleç-izli
  arka plan efektleri, Chromium `565837690` OKLCH renk karışımı hatası (tüm
  renk karışımlarında `color-mix(in oklab, ...)` zorunludur), `legacy-scan`
  bulgulu eski JS/tema kalıpları (`keyCode === 13`, ham `atob`, mutasyonlu
  `.sort()`/`.reverse()`, `site/` içinde `data-theme` çatalları), Gelir & Gider
  Defterinde varsayılan açık 7 sütunlu hızlı ekleme formu / ham 6 sütunlu
  masaüstü tablosu / çıplak satır içi `<input>` yığını ve geliştirici
  jargonlu/komutlu son kullanıcı arayüzü yasaktır.

### Zorunlu 2026 "Herkes İçin 2026", "Tek Bakışta Sade Finans", Modern Web Platformu, Zümrüt Banka, Hesap Hareketleri, Sade Alım Kontrolü, Sihirbaz, Herkese Açık Yayın, Ölçek, Güvenlik ve Esnaf Standartları

- **"Herkes İçin 2026" — Modüler ES2023 Çekirdek, Gerçek `.xlsx`, 6 Türkçe Persona, WCAG AAA Büyük Yazı, CSS `@layer` & Popover API (`v8.0.0`):**
  - **5 Sıfır Bağımlılıklı ES2023 Çekirdek Modülü (`src/core/vardenk-*.mjs` + `scripts/sync-core-modules.mjs`):**
    - `src/core/vardenk-intl.mjs` (`window.VardenkIntl`): önbellekli `Intl.NumberFormat('tr-TR')`, `Intl.DateTimeFormat('tr-TR')`, `Intl.RelativeTimeFormat('tr-TR', { numeric: 'auto' })` (`formatCurrency`, `formatNumber`, `formatMonthLabel`, `formatShortDate`, `formatFullDate`, `formatRelativeDays`, `clearCache`).
    - `src/core/vardenk-store.mjs` (`window.VardenkStore`): hafif reaktif `signal`/`computed`/`effect`/`batch` + `AbortController` tabanlı `createViewScope()` (`_activeViewScope` sızıntısız dinleyici temizliği, Node VM mock DOM yedekli + `window.VardenkAppSignals`).
    - `src/core/vardenk-xlsx.mjs` (`window.VardenkXlsx`): saf sıfır bağımlılıklı ECMA-376 OOXML `.xlsx` üreticisi (`crc32`, `buildWorkbookBytes`, `buildWorkbookBlob`, `verifyXlsxMagic`, `PK\x03\x04` STORE ZIP, `[Content_Types].xml`, `xl/styles.xml`, `xl/sharedStrings.xml`, 8 sayfalık `xl/worksheets/sheet1..8.xml`); `exportWorkbookAsXlsx()` gerçek `.xlsx` indirir (`exportWorkbookAsExcelXml` alias korunur).
    - `src/core/vardenk-personas.mjs` (`window.VardenkPersonas`): 6 Türkçe kullanım modu (`personal`, `business`, `family`, `retiree`, `student`, `teen`), `createRelativeDates(now)` (örnek veride 0 sabit `2026-11` tarihi), `buildPersonaStarterData(...)` (orantılı bütçe ölçekleme, `business` `profileId` düzeltmesi, genç/öğrenci hedef temizliği), `getAffordPresetsForPersona(...)` ve `getFastIncomeChipsForPersona(...)`.
    - `src/core/vardenk-insights.mjs` (`window.VardenkInsights`): 16 Aralık 2026 sade güncellemesiyle eklenen saf ve bağımsız hesaplama modülü; Markalar & Abonelikler ekranında birden fazla ayda tekrar eden harcamalarda ilk aya göre son ay ortalaması yüzde 3 ve en az 1 TL arttıysa "Zam" etiketi ve son ayı esas alan önerilen abonelik tutarı, kayıtlı aktif aboneliklerde son iki ayın karşılaştırmasında yüzde 3 ve en az 1 TL artışta önceki ve son tutar, yüzde ve yıllık ek maliyet uyarısı üretir. Aynı modüldeki saf `detectSpendingAnomalies` fonksiyonu 16 Aralık 2026 Akıllı Uyarılar güncellemesiyle eklendi: seçili ayın ilk günlerini (bu aysa bugüne kadar, geçmiş aysa tüm ay) önceki 3 ayın aynı gün aralığıyla kategori bazında karşılaştırır; kira, fatura, taksit gibi sabit giderler hariçtir, en az 2 dolu taban ayın medyanı 1,6 katından fazla ve en az 1.000 TL üzerindeyse en fazla 2 satırı Advisor > Sağlık & Öneriler ekranındaki `#spendingAnomalyStrip` içinde "İşlemleri Gör" bağlantısıyla gösterir, sapma yoksa hiçbir şey çizilmez. Anomali şeridindeki "İşlemleri Gör" eski kategori/marka/yöntem/arama/görünmemiş filtrelerini sıfırlayıp yalnız o ayın giderlerini listeler; sabit gider listesi çekirdek varsayılanlarıyla birleştirilir ve Türkçe büyük İ (ör. KİRA) doğru tanınır, tek bozuk işlem anomali hesabını bozmaz. Yeni saf `compareYearlyTotals` fonksiyonu 16 Aralık 2026 Yıllık Karşılaştırma güncellemesiyle eklendi: aynı dönem için (geçmiş yılda 12 ay, içinde bulunulan yılda seçili ayın sonuna kadar olan aylar, gelecekteki aylar hariç) iki yılın gelir/gider/net toplamlarını, farklarını (TL ve yüzde), tasarruf oranı farkını (puan) ve en çok artan/azalan gider kategorilerini hesaplar; Planlama > Yıllık ekranında yıllık KPI kartlarının altındaki `#yearlyComparisonCard` bu sonucu gösterir, geçen yıl verisi yoksa kart hiç çizilmez.
    - **Sade Mod Birikim Katlaması (`#v8SimpleInvestExtrasDisclosure`):** Sade Mod açıkken Birikim > Varlıklarım ekranındaki 4'lü canlı piyasa şeridi (`#v7MiniMarketsRow`) kapalı "Piyasa ayrıntıları" başlığı altına alınır; varlık listesi ve toplam birikim görünür kalır, Sade Mod kapalıyken görünüm aynen korunur.
  - **2026 CSS `@layer`, WCAG AAA 3 Seviyeli `fontScale`, `48px` Dokunma & Popover API:**
    `<style>` başında `@layer reset, tokens, base, components, tailwind, overrides;`, `scripts/build-css.mjs` (`@layer tailwind`), `web-mobile/mobile-safe-area.css` (`@layer overrides`, `@media (pointer: coarse)` `48px`, `html[data-font-scale="normal|large|xlarge"]` `16px`/`18.5px`/`21.5px`, `font-size: max(16px, 1rem)`, en az `12px` mikro etiketler), görünür `"Menü"` etiketli profil düğmesi ve aşamalı `popover="auto"` (`#notifPopover`, `#v8QuickBudgetPopover`, `.hidden` yedekli).
  - **Kişiye Uyarlanan `Özet`, 6-Kişilik Başlangıç & Akıllı Hızlı İşlem (`#txFastSheet`):**
    Üst barda `[Kişisel / Dükkân]` `#v8ProfileBadgeBtn`, `#profileToolsDrawer` içinde `#v8FontScaleBar` + `#v8DrawerPersonaGrid`, otomatik engelleyici modal açmadan `#sampleDataBanner` içinde `#v8PersonaHeroStrip` + 6 kartlı `#onboardingModal` (`#obSalaryDay` dahil); işletmede `#v8ShopActionBar` + `#v8ShopVeresiyeCard`, diğer modlarda `#v8SafeSpendHero` (`Gelir - Harcanan - Bekleyen Fatura = Cebinde Rahat Kalan` + günlük pay + `#v8DashAffordBtn`), doğrudan `Özet` üzerinde `#v8UpcomingBillsCard` (`Ödedim` + göreli gün) ve `#v8ActiveGoalDashCard`; `#txFastSheet` içinde akıllı varsayılan kategori (`Market & Gıda`), `#txFastQuickChips`, `#txFastMethodStrip` (`#txFastWalletSelect`), `#txFastIncomeChips`, satır içi `Ortak Böl` (`#txFastSplitStrip` + `#txFastSplitDebtCb`) ve `min-h-[48px]` `#txFastCategoryList`; `Birikim` tarafında **`Çeyrek Altın`**, isteğe bağlı `#invAvg`, `teen`/`student`/`0` yatırımda varsayılan `Hedefler` sekmesi ve sade günlük Türkçe temizliği.
- **"Tek Bakışta Sade Finans" — 4+1 Sakin Kabuk, Harcama Hızı, 2 Dokunuşta Kayıt, Kart Karuseli, Birikim/Hedefler & 7. Tema "Gece İndigo" (`v7.0.0`):**
  - **7. Tema (`indigo` — "Gece İndigo"):** `[data-palette="indigo"]` (`#0A0B10`
    tuval, `#12141E` kart, `#7C83FF`/`#6366F1` aksan, yalnız `color-mix(in oklab,
    ...)` yükselti katmanları), `PALETTE_STATUS_COLORS`, `getCurrentThemeInfo()`,
    `web-mobile/native-runtime.js` `PALETTE_STATUS_BAR_COLORS`, `#paletteSwitcher`,
    `#settingsPaletteGrid` ve `#onboardingModal` üzerinde 1 açık + 6 koyu = **7
    tema** sunulur.
  - **4+1 Sakin Gezinme, 3 Öğeli Üst Bar & Birleşik `#profileToolsDrawer`:**
    Mobil alt çubuk (`#mobileBottomNav`) 4+1 (`Özet`, `İşlemler`, `+`, `Kartlar`,
    `Birikim`; `primaryMobileViews`, `span:not(.mnav-ico)` i18n uyumlu) düzenine
    alınmıştır. Masaüstü (`#desktopTopbar`) ve mobil (`#mobileTopHeader` — ay
    seçici doğrudan üst bar ortasına taşınarak ~44px yer kazanılır) üst barlar
    yalnız 3 sakin öğe gösterir: başlık, `< Ay Yıl >` kapsülü ve bildirim +
    yuvarlak profil avatar butonu (`#desktopProfileMenuBtn`/`#mobileProfileMenuBtn`).
    Tüm yardımcı araçlar mevcut DOM ID'leriyle `#profileToolsDrawer` içinde, 8
    ikincil sekme ise ince `#sidebar` (`14.5rem`) altındaki varsayılan kapalı
    `<details id="sidebarToolsDisclosure" class="bp-disclosure">` içinde korunur
    (`#mainNav .nav-item[data-view] >= 12`).
  - **`Özet` (`renderDashboard`) & `#v7PendingNotifBar`:**
    `window.VardenkPendingNotif` (`enqueue`, `confirm`, `edit`, `dismiss`,
    `list`) destekli `#v7PendingNotifBar` üst onay çubuğu; 2 sütunlu sakin
    akışta `computeCumulativeSpendSeries()` çift eğri inline SVG kümülatif
    harcama hızı (`#v7SpendPaceCard`), `Gelir | Kalan` (`#v7IncomeRemainStrip`),
    `paceTodayMarker` zamanlama çizgili `#v7MonthlyBudgetCard`, yatay dairesel
    SVG kategori bütçe halkaları (`#v7BudgetRingsRail`), `Abonelikler` + `Toplam
    gider` + 4 sütunlu ince çizgili `Kategori | Bu Ay | Önc | Fark` karşılaştırma
    tablosu (`#v7MonthSummaryCard`) ve varsayılan kapalı
    `<details id="dashMoreToolsDisclosure" class="bp-disclosure">` altında tüm
    mevcut hızlı giriş/hesap/kur/veresiye araçları yer alır.
  - **2 Dokunuşta Hızlı `+` Modal (`#txFastSheet`), Kaydırılabilir `Kartlar` & Birleşik `Birikim`/`Hedefler`:**
    - Yeni işlemde varsayılan `#txFastSheet` (`Gider`/`Gelir`, büyük `#txAmount`
      + `+100/+250/+500/+1.000` çipleri, dairesel renkli ikonlu `>= 44px`
      `#txFastCategoryList`, boşsa kategori adıyla dolan opsiyonel `#txTitle`,
      anında `#txSubmitBtn`); `#txDetailedToggleBtn` veya düzenlemede mevcut 3
      adımlı `#txWizardStepper` açılır.
    - `Kartlar` tek temiz üst şeritle (`#cardsSubTabs` ve `#cardsStrategyDisclosure`
      korunur) yatay `scroll-snap` `#v7CardCarousel` + `#v7CardCarouselDots` +
      `#v7SelectedCardPanel` (çok renkli limit kullanım barı, 2x2 mat kutu,
      `[Ekstre yükle]`/`[Ödeme yap]`, `Bu dönem harcamaları` + taksit noktaları)
      sunar.
    - `Birikim` (`#investmentsSubTabs`: `Varlıklarım` + `Hedefler`, ayrıca
      `wallets`/`markets` DOM'da korunur) `state.savingsGoals` (`includeInNetWorth`),
      `#v7MiniMarketsRow`, `#v7SavingsUnifiedCard`, `[data-inv-panel="goals"]`
      (`#v7NetWorthCard`, `<details id="v7InflationDisclosure">`, `%25–%100`
      kilometre taşlı `#v7GoalsSection`) ve `openAccessibleModal` tabanlı
      `#v7GoalSheetModal` (`Ekle`/`Çek`, 8 SVG ikon, 6 renk) ile birleştirilmiştir.
- **A-Z Modern Web Platformu, Tarayıcı Destek Politikası & Sade Bankacılık (`v6.0.0`):**
  - **Tarayıcı Destek Politikası (Browser Support Policy):** Hedef çalışma
    ortamları **Electron 45 (Chromium `>= 136`)**, **Android System WebView
    (`>= 120`)** ve güncel Chromium/Firefox/Safari masaüstü/mobil tarayıcılarıdır.
    **Baseline Widely Available** özellikleri doğrudan kullanılır; **Baseline
    Newly Available** yetenekler (`::details-content`, `corner-shape: squircle`,
    `field-sizing: content`, `command`/`commandfor`, `light-dark(...)`,
    `scheduler.yield()`) yalnızca sıfır-CDN yerel yedek ve ilerlemeli geliştirme
    (`@supports` / özellik tespiti) ile uygulanır.
  - **`legacy-scan` Sıfırlama & Modern JS (`0` JS + `0` Dark-Mode Bulgusu):**
    IME-güvenli Enter denetimi (`e.isComposing || e.keyCode === 229`),
    mutasyonsuz `.toSorted()`/`.toReversed()` (`11x`), `replaceChildren()`
    (`8x`), `structuredClone()` (`13x`), `TextDecoder('utf-8', { fatal: true })`
    tabanlı `decodeBase64Utf8Strict` ve uzun döngülerde ana iş parçacığını
    serbest bırakan `yieldToMain()` (`scheduler.yield()` + `setTimeout(0)`
    yedeği) standarttır.
  - **Modern CSS, Renk & Dokunma Ergonomisi:** Chromium `565837690` hatası
    nedeniyle tüm `kisisel_muhasebe.html` ve `web-mobile/mobile-safe-area.css`
    (`6/6`) stil katmanlarında `color-mix(in oklab, ...)` kullanılır.
    `<meta name="color-scheme" content="light dark">` + `:root` `color-scheme` +
    `:has(...)`, `accent-color: var(--accent)`, erişilebilir `scrollbar-color`,
    `scroll-padding-top/bottom`, `overflow-wrap: break-word`/`anywhere`,
    `text-wrap: balance/pretty`, `corner-shape: squircle`, `field-sizing:
    content`, `@media (pointer: coarse)` (`>= 44px`), `@media (hover: none)`,
    `@media (forced-colors: active)`, `.bp-tx-item` için `content-visibility:
    auto; contain-intrinsic-block-size: auto 4.5rem` ve grafiklerde `contain:
    layout style paint` zorunludur.
  - **WCAG 2.2 Erişilebilirlik & Form/Sekme Standardı:** `.bp-skip-link` /
    `.visually-hidden`, `:focus-visible`, `:user-invalid` +
    `#vardenkLiveAnnouncer` + `VardenkA11yFormSync`, `inputmode="decimal"`,
    `enterkeyhint="search"`, `<search>` yer imi, dinamik `document.title`,
    `wireAccessibleTablist` (`ArrowLeft`/`ArrowRight`/`Home`/`End`), WCAG 1.4.1
    sekme şekil göstergesi + `.bp-h-scroll-fade`, klavyeyle kaydırılabilir
    `tabindex="0" role="region"` tablo kapsayıcıları (`#excelSheetTableWrap`,
    `#loanScheduleCollapse`, `#yearlyTableCollapse`) ve `ariaNotify` +
    duraklatılabilir/kapatılabilir `showToast` uygulanır.
  - **Sade Bankacılık Yüzeyleri (`#cardsSubTabs`, `.bp-disclosure` & Takvim):**
    Kartlar & Taksitler görünümü `#cardsSubTabs` (`Kartlarım` / `Taksit Planları`,
    `[data-cards-panel="cards|installments"]`) 2 segmente tek odaklı görünüme
    kavuşur; Kartlar, Ayarlar ve Kategoriler bölümlerinde yerel
    `<details class="bp-disclosure">` (`::details-content`,
    `interpolate-size: allow-keywords`, `transition-behavior: allow-discrete`)
    akordeonları kullanılır; Ödeme Takvimi birleşik `.bp-stmt-list` ekstre
    ritmine hizalanır (`390x844` sıfır taşma).

- **Garanti BBVA x Papara Sade Hesap Hareketleri (`renderTransactions`, `v5.2.0`):**
  - **2 Ferah Mat Yüzey:** Kalabalık 4 ayrı kutu yerine üstte **Tek Birleşik
    Bankacılık Kontrol Kartı** (`#txTypeQuickTabs` 3 segmente tür sekmesi
    `Tümü`/`Giderler`/`Gelirler` + `#txQuickAddToggleBtn` `+ Hızlı Satır` +
    `#openStmtImportBtn` `Ekstre Yükle`; 2. satırda `#filterSearch`,
    `#filterScope`, hem masaüstünde hem mobilde görünür `#txFilterToggleBtn`
    `Filtreler`, `#txModeListBtn`/`#txModeCalBtn`/`#txModeExcelBtn`, koşullu
    `#resetTxFiltersBtn`; alt ince çizgide satır içi Nakit Akışı özeti +
    `#txBulkModeToggleBtn`), altta **Birleşik Banka Ekstresi Akışı**
    (`.bp-stmt-list`).
  - **Başlangıçta Kapalı Çekmeceler:** `#inlineQuickTxForm` (`.bp-form-drawer
    hidden`, DOM'da korunur) ve `#mobileTxFilterDrawer` (`md:flex` kaldırıldı,
    hem masaüstünde hem mobilde başlangıçta `.hidden`) yalnızca kullanıcı
    açtığında veya ekstra filtre aktifken görünür.
  - **Birleşik `.bp-stmt-list` & Tıkla-Düzenle Tutar:** Masaüstü ham 6 sütunlu
    `<table>` kaldırılıp masaüstü ve mobil tek ferah **`.bp-stmt-list` /
    `.bp-tx-item`** listesinde birleştirilmiştir (`100` satır sayfalama,
    `Bugün`/`Dün` tarih başlıkları, `42px` `renderMerchantBadge`, normal
    kullanımda sıfır onay kutusu gürültüsü, masaüstünde hover/odak satır
    aksiyonları, daima DOM'da `#txSqlStatusStrip`). Tutarlar varsayılan olarak
    biçimlendirilmiş kalın düğme (`[data-tx-amt-trigger]`) olarak gösterilir;
    tıklanınca satır içi sayısal giriş (`[data-tx-inline-amt]`) açılıp
    odaklanır.
  - **Mobil `390x844` Mat CSS (`web-mobile/mobile-safe-area.css`):**
    `#txTypeQuickTabs`, `#txQuickAddToggleBtn`, `#txBulkModeToggleBtn`,
    `#inlineQuickTxForm`, `#mobileTxFilterDrawer`, `.bp-stmt-list`,
    `.bp-tx-item` ve `[data-tx-amt-trigger]` için `390px` sıfır taşma ve
    `>= 40px` dokunma alanı uygulanır.
- **Sade Alım Kontrolü (3 Segmente Alt Sekme + 3 Adımlı Karar Sihirbazı) & 4 Katlanabilir Tablo/Form Yüzeyi (`v5.1.0`):**
  - **`renderAdvisor` Sadelestirmesi:** Üstte tek satır segmente sekme çubuğu
    `#advisorSubTabs` (`.bp-seg-tabs bp-seg-tabs-3`, `Alım Kararı` varsayılan
    aktif, `Sağlık & Öneriler` `${health.score}/100` rozetli, `Birikim &
    Enflasyon`) ve sağda kompakt `#advisorOpenAffordModalBtn` (`5 Saniye Hızlı
    Test` -> `#affordModal`). Üç panel (`#advisorPanelDecision`,
    `#advisorPanelHealth`, `#advisorPanelCalculators`) DOM'da korunur ve pasif
    paneller `.hidden` olur.
  - **`#purchaseSimForm` 3 Adımlı Alım Kararı Sihirbazı:** Ortak `.bp-wizard-shell`
    + `novalidate` + `#simWizardStepper` (`data-sim-step-jump="1|2|3"`) +
    `#simWizardProgressFill` + `#simWizardModeBtn` + tıklanabilir
    `.bp-wizard-crumb` özetleri: `1. Ne Almak İstiyorsun?` -> `2. Ödeme Planı &
    Ek Gelir` -> `3. İhtiyaç Kontrolü & Karar` (`.bp-wizard-review-card`,
    `#simQuestionsToggleBtn`/`#simQuestionsPanel` QA Test #33 uyumlu, `Yeni
    Sorgu`); `#simLivePreview` her adımda canlı güncellenir ve karar geçmişi
    `#simHistoryToggleBtn`/`#simHistoryDrawer` (`.hidden`) arkasındadır.
  - **4 Yoğun Tablo & Form Yüzeyi:**
    - `renderLoanCalculator`: 2 adımlı `#loanWizardShell` (`data-loan-step="1|2"`)
      + `#toggleLoanTableBtn`/`#loanScheduleCollapse` (`.hidden` amortisman tablosu).
    - `renderPlanMonthly`: `#planMonthlyModeTabs` (`#planMonthlySummaryPanel`
      varsayılan açık vs `#planMonthlyDetailsPanel` `.hidden`).
    - `renderPlanYearly`: 5 yıllık projeksiyon ve 3 yıllık KPI açık kalırken 12
      aylık tablo `#toggleYearlyTableBtn`/`#yearlyTableCollapse` (`.hidden`)
      arkasına katlanır.
    - `renderPlanWishlist` (`#addWishForm`): mevcut `.hidden` çekmece korunarak
      `novalidate` 2 adımlı sihirbaza (`1. Ürün & Link` -> `2. Fiyat & Öncelik`)
      dönüştürülür.
  - **Mobil `390x844` Mat CSS (`web-mobile/mobile-safe-area.css`):**
    `#advisorSubTabs`, `#planMonthlyModeTabs`, `#purchaseSimForm .bp-wizard-*`,
    `#loanWizardShell`, `#addWishForm .bp-wizard-*` ve katlanabilir tablo
    kapsayıcıları (`#loanScheduleCollapse`, `#yearlyTableCollapse`,
    `#simHistoryDrawer`, `#planMonthlyDetailsPanel`) için `390px` sıfır taşma
    ve `>= 40px` dokunma alanı uygulanır.
- **Herkese Açık Yayın, Çok Kanallı Eşitleme, Taşınabilir `.vardenk`, KVKK & Topluluk Katmanı (`v5.0.0`):**
  - **Çok Kanallı Eşitleme & Çevrimdışı `.vardenk`:** `window.VardenkSyncAdapters`
    (`github-gist`, `vardenk-relay`, `lan-direct`) ve `#syncProviderTabs` ile
    kullanıcılar GitHub hesabı olmadan Sıfır-Bilgi Cloud Relay (`VDK-RELAY:`,
    sunucuda düz metin `HTTP 422` reddi), Aynı Wi-Fi Doğrudan LAN Eşitleme
    (6 haneli PIN) veya mevcut GitHub Gist (`BP-SYNC:`) arasında geçiş yapar;
    `window.VardenkPortableBackup` ve `#vardenkFileModal` ile parolalı
    `AES-256-GCM` `.vardenk` dosya aktarımı (`Birleştir`/`Üzerine Yaz` + `Geri Al`)
    sunulur.
  - **Tüketici Güven, Hukuk, Destek, Dil & Persona Katmanı:** `#termsModal`
    (KVKK 6698, yerel sahiplik ve yatırım tavsiyesi değildir bildirimi),
    `#publicSupportCard` + `window.buildAnonymousDiagnostics()` (`#copyDiagBundleBtn`,
    sıfır finansal kayıt/token/PIN), web-özel `#pwaInstallBanner`
    (`beforeinstallprompt`), `window.VARDENK_I18N` (`tr`/`en` `#langSelect`) ve
    `#onboardingModal` 3 persona kartı (`[data-ob-persona="personal|business|family"]`)
    tamamen mat kart yüzeyi ve `390x844` mobil safe-area kurallarıyla çalışır.
  - **Dağıtım & Topluluk Altyapısı:** `docs/PUBLIC_LAUNCH_ARCHITECTURE.md`,
    `docs/WINDOWS_SECURITY_AND_SIGNING.md`, `SECURITY.md`, `CONTRIBUTING.md`,
    `SUPPORT.md`, `.github/ISSUE_TEMPLATE/`, `packaging/winget/` (Manifest
    `1.6.0`), `fastlane/metadata/android/` ve `site/` +
    `.github/workflows/deploy-web.yml` (`https://treapertr.github.io/Vardenk/`,
    `destek@vardenk.app`) ile uçtan uca herkese açık yayın altyapısı hazırdır.
- **Ortak `.bp-wizard-*` Adım Adım Bankacılık Sihirbazları Mimarisi (`v4.5.0`–`v5.1.0`):**
  - **Ortak Tasarım & DOM Sözleşmesi:** Tüm mevcut `id` ve `data-*` seçicileri
    DOM'da daima korunur; adımlar `data-...-step="1|2|3"` kapsayıcılarıyla
    ayrılır ve yalnız pasif adımlar `.hidden` olur. `.bp-wizard-shell` /
    `.bp-wizard-stepper`, `.bp-wizard-progress-track` + `.bp-wizard-progress-fill`
    (`--bp-wiz-pct`), tıklanabilir `.bp-wizard-step-btn` (WCAG >= 4.5:1 kontrast),
    `.bp-wizard-step-panel` (`@keyframes bpWizStepIn`, azaltılmış hareket ve
    `bp-audit-static` korumalı), tıklanabilir önceki adım rozeti `.bp-wizard-crumb`,
    son adım banka onay kartı `.bp-wizard-review-card` ve uzmanlar için
    `Tümünü Göster`/`Adım Adım` geçişli `.bp-wizard-mode-toggle` standarttır.
  - **HTML5 Gizli Adım Kilidi Koruması (`novalidate`):** `#txForm`, `#addCardForm`,
    `#addInstallmentForm`, `#purchaseSimForm` ve `#addWishForm` üzerinde
    `novalidate` zorunludur; JS submit işleyicileri adım-farkındalı doğrulama
    yaparak eksik alanın bulunduğu adıma otomatik atlayıp odağı ilgili kutuya
    verir (`requestSubmit()` her adımdan geçerli verilerle çalışır).
  - **9 Dönüştürülen Akış (`v4.5.0` 6 + `v5.1.0` 3, + `#onboardingModal` Uyumu):**
    - `#txModal` (3 adım: `1. Ne Ödemesi?` -> `2. Tutar & Ödeme` + 2. adımda
      doğrudan hızlı kaydetme -> `3. Detay & Onay` `#txReviewSummaryCard` +
      `#txAdvancedPanel`; `#txWizardShowAllBtn`, `#txTitle` `Enter` -> 2. adım,
      `Ctrl+Enter` her adımdan kayıt).
    - `#affordModal` (3 adım: `1. Ürün & Fiyat` -> `2. Ödeme Planı` ->
      `3. Karar Pusulası`; `#affordStickyVerdictBar` tüm 3 adımda üstte sabit).
    - `#stmtImportModal` (3 adım: `1. Dosya Seç` -> `2. Sütun Eşleştir` ->
      `3. Önizle & Aktar`; dosya seçilip ayrıştırılınca otomatik 2. adıma geçiş).
    - `#dayEndCashModal` (3 adım: `1. Gün Özeti` -> `2. Kasa Sayımı` +
      `#dayEndFillExpectedBtn` `Bekleneni Doldur` -> `3. Z-Özet & Kapanış`;
      `@media print` `body.printing-day-end [data-dayend-step]` ile 3 adım tek
      Z-Özet belgesinde basılır).
    - `#addCardForm` (`1. Banka & Kart` <-> `2. Limit & Kesim`) ve
      `#addInstallmentForm` (`1. Ne Alındı?` <-> `2. Tutar & Plan`) 2 adımlı
      çekmece sihirbazları; `v5.1.0` `#purchaseSimForm` (3 adım), `#loanWizardShell`
      (2 adım) ve `#addWishForm` (2 adım); `#onboardingModal` adım rozeti
      `.bp-wizard-*` tokenlarıyla uyumludur.
  - **Mobil `390x844` Sihirbaz Ergonomisi (`web-mobile/mobile-safe-area.css`):**
    `@media (max-width: 640px)` altında `.bp-wizard-stepper`, `.bp-wizard-step-btn`,
    `.bp-wizard-crumb`, `.bp-wizard-review-card`, `#advisorSubTabs`,
    `#planMonthlyModeTabs`, `#loanWizardShell`, `#syncProviderTabs`,
    `#pwaInstallBanner`, `#vardenkFileModal`, `#termsModal`, `#publicSupportCard`,
    `[data-ob-persona]` ve 4 sihirbaz alt çubuğu için `390px` sıfır taşma,
    `40px`/`44px` dokunma hedefleri ve `html.bp-keyboard-open` sıkıştırılmış üst
    adım çubuğu uygulanır.
- **Birleşik Zümrüt Banka 2026 CSS Tokenları, OKLAB / Geist Material, Yerel `.woff2` & Derleme Zamanı Tailwind (`vendor/app-tailwind.css`):**
  `:root` ve 7 temada (`ivory`: `#F6F8FA` Garanti BBVA ilhamlı açık tuval +
  `#059669`, `obsidian`: `#090B10` Papara ilhamlı sakin derin tuval + `#10B981`,
  `sapphire`, `emerald`, `amethyst`, `crimson`, `indigo`: `#0A0B10` Gece İndigo
  + `#7C83FF`/`#6366F1`) `--bg-card`, WCAG >= 4.5:1
  `--btn-accent-bg`/`--accent-text`, cam/derinlik tokenları (`--surface-glass`,
  `--card-specular`, `--shadow-card`, `--shadow-hero`, `--hero-mesh-1`,
  `--hero-mesh-2`) ve Vercel Geist Material OKLAB yükselti katmanları
  (`--mat-base`, `--mat-raised`, `--mat-floating`, `--hairline`) tanımlıdır;
  `vendor/fonts.css` 4 yerel değişken `.woff2` dosyasını (`Plus Jakarta Sans` +
  `Inter`) yükler, `scripts/build-tailwind.mjs` `opacity: { '12': '0.12' }`
  üretir ve `<style>` `.hover\:text-accent`, `.group-hover\:text-accent`,
  `.text-subtle` ve `.border-subtle\/60` sınıflarını eksiksiz sağlar.
- **"Zümrüt Banka 2026" Bankacılık İçerik Toparlama, ChromeDev 2026 CSS, Bento Genel Bakış, Grafikler, Dokunsal Kartlar & İmza Modallar (`v4.2.0`–`v8.0.0`):**
  - **Papara & Garanti BBVA İlhamlı Bankacılık Toparlaması (`v4.4.0`):**
    - `#dashBalanceModeToggle` (`dashBalanceMode`: `'networth'` <-> `'cash'`):
      Hero içinde sayfa sıçraması olmadan `#dashHeroBalanceLabel`,
      `#dashHeroBalanceAmount` ve alt özet haplarını anlık günceller.
    - `#dashAccountsRailWrap` / `#dashAccountsRail` (**Hesaplarım & Kartlarım**):
      Aktif profilin cüzdanlarını (`getProfileWallets`) ve kredi kartlarını
      (`getProfileCards` + `getCardStatementSummary` + mini kullanım çubuğu)
      önceki/sonraki oklarla (`#dashRailPrevBtn`, `#dashRailNextBtn`) ve
      `+ Hesap / Kart` kartıyla yatay `scroll-snap` şeridinde sunar (`390px`
      sıfır taşma, `.bp-bank-rail-card` mobilde `232px` / masaüstünde `256px`).
    - `#dashUtilityDock`: `#dashboardSyncVaultBar` (Kasa/Eşitleme) ve Canlı
      Kurlar şeridini masaüstünde `xl:grid-cols-12` tek dengeli satırda birleştirir.
    - `#dashEverydayActions`: `#dashQuickExpBtn`, `#dashQuickIncBtn`,
      `#dashOpenAffordBtn`, `#dashDayEndBtn` için `.bp-action-ico` ikon
      kapsüllü 4'lü bankacılık hızlı aksiyon şeridi.
    - İnce saç çizgili (`divide-y divide-subtle`) hesap ekstresi listeleri ve
      12 sekmenin tamamını koruyan 3 gruplu sakin yan menü (**Ana Ekran & Günlük**,
      **Hesaplar, Kartlar & Varlık**, **Planlama, Tablolar & Ayarlar**).
  - **Google Chrome Developers 2026 CSS & Kullanım Refahlığı (`v4.3.0`–`v8.0.0`):**
    `color-mix(in oklab, ...)` (Chromium `565837690` uyumlu), `interpolate-size:
    allow-keywords`, `@starting-style` + `transition-behavior: allow-discrete`
    (`prefers-reduced-motion` / `bp-audit-static` korumalı), `text-wrap: balance`
    / `text-wrap: pretty`, `@container topchrome scroll-state(stuck: top)`
    (`#mobileTopHeader`, `#desktopTopbar`, `bp-sticky-chrome`),
    `animation-timeline: scroll()` (`.bp-scroll-progress` 2px okuma çizgisi),
    yerel CSS `scroll-snap` + `@supports selector(::scroll-button(left))`,
    `.nav-item.active:not(:has(.ml-auto:not(.hidden)))::after`, seçili satır
    `:has()` vurgusu, `.bp-bank-card-pro` ve `.bp-kpi-bento` için `@container`,
    `scrollbar-gutter: stable`, `content-visibility: auto;
    contain-intrinsic-block-size: auto 4.5rem`, View Transitions
    (`runSmoothTransition`),
    mat kart yüzeyleri (parıltı/imleç arka plan animasyonu olmadan),
    `#q15LivePreview`, `#affordStickyVerdictBar`, 9 hızlı
    aksiyonlu klavye `Ctrl+K` ve animasyonlu `.bp-toast-progress` Geri Al çizgisi.
  - **Asimetrik 12 Sütunlu Executive Bento Genel Bakış (`grid-cols-1 lg:grid-cols-12`):**
    Solda 7–8 sütun büyük Net Varlık / Cebimdeki Nakit + durum hapları + 4
    bankacılık aksiyonu; sağda 4–5 sütun `.bp-3d-stage` `hero-vault-3d.webp` +
    büyütülmüş `56px` gradyanlı SVG Finansal Skor halkası + 6 aylık SVG net
    akış çizgisi; altında bağımsız 4 kartlı `.bp-kpi-bento` şeridi (Gelir/Gider
    6 aylık mini SVG sparkline'ları, Bütçe/Günlük Güvenli ilerleme çubukları);
    Sade Mod kartında kompakt `hero-vault-3d.webp`.
  - **Yeni Nesil Chart.js & Dokunsal Banka Kartları (`.bp-bank-card-pro`):**
    `dashTrendChart` dikey `createLinearGradient` alan dolgusu + parlayan odak
    halkası + yuvarlatılmış ipucu; `dashCategoryChart` `cutout: '74%'` +
    yuvarlatılmış dilim uçları + merkezde aylık toplam ve işlem sayısı;
    `merchantChart`, `weekdayChart` ve açık temada yüksek kontrastlı `tlChart`
    `buildStudioTooltipOpts` ile hizalıdır. Banka kartlarında metalik SVG EMV
    çipi, hafif geometrik ışıltı, tek satır `@container` üst bilgi ve cam ekstre
    alt şeridi bulunur.
  - **İmza Modallar & Bağlamsal 3B Sahneler:** `#affordModal` içinde
    `afford-compass-3d.webp` + yapışkan `#affordStickyVerdictBar` + canlı **Yarım
    Daire SVG Karar Kadranı** (`#affordGaugeSvg`, `#affordGaugeArc`,
    `#affordGaugeNeedle`); `#pinLockScreen` içinde ışıklı `hero-vault-3d.webp`
    sahnesi + 4 noktalı `#pinDotStrip`; `#onboardingModal` (Adım 1/3 + 3 persona),
    `#dashFreshStartCard`, `#dayEndCashModal`, `#stmtImportModal`,
    `#syncE2eeCard`, `renderInvestments` ve `renderEmptyStateCard` içinde
    `resolveVisualAsset` ile bağlamsal 3B `.webp` sahneleri yer alır.
- **Erişilebilirlik, Klavye Koruması ve Mobil Cam Gezinme (`openAccessibleModal`):**
  Tüm modallar (`#vardenkFileModal` ve `#termsModal` dahil) `role="dialog"`,
  `aria-modal="true"`, `Tab`/`Shift+Tab` odak tuzağı (`_getModalFocusable`
  görünmez/gizli öğe eleme + dışa kaçan odağı geri çekme), LIFO `Escape` yığını
  (`topEntry.modal` + `topEntry.triggerEl` odak iadesi) ve arka plan
  `inert`/`aria-hidden` kullanır. Renk körlüğü rozetleri, OKLAB saç çizgili
  buzlu cam `#mobileBottomNav` (`backdrop-filter: blur(20px) saturate(180%)` +
  `@supports`/`prefers-reduced-transparency` katı yedeği + `#mobileBottomAddBtn > span`),
  `Sade Mod` mobil alt çubuk 4. slot `Bunu Alabilir miyim?` kısayolu,
  `visualViewport` (`--bp-vv-height`) ve Android 15 `ime()` (`--bp-ime-height`)
  birleşik modal `max-height`, `orientationchange` klavye sıfırlama,
  `@media (pointer: coarse)` `48px` (`>= 44px`) / `@media (hover: none)` / `@media (forced-colors: active)`,
  `#v8PersonaHeroStrip` / `#v8SafeSpendHero` / `#v8UpcomingBillsCard` /
  `#v8ShopActionBar` / `#v8ActiveGoalDashCard` / `#v8ProfileBadgeBtn` /
  `#txFastSplitStrip` / `#v7CardCarousel` / `#v7BudgetRingsRail` / `#v7MiniMarketsRow` /
  `#txFastCategoryList` / `#profileToolsDrawer` / `#v7GoalSheetModal` /
  `#dashAccountsRail` / `#cardsSubTabs` / `.bp-disclosure` / `.bp-skip-link` /
  `.bp-h-scroll-fade` / `.bp-wizard-*` / `.bp-3d-stage` / `.bp-kpi-bento`
  `390px` taşma koruyucuları, `#dayEndCashFooter` / `#stmtImportFooter` safe-area
  ve `bpViewEnter` (`opacity: 0.96`) uygulanır.
- **Güvenlik Sertleştirmesi, Tuzlu `PBKDF2` PIN ve DEK + Kurtarma Anahtarlı E2EE (`v4.0.0`–`v8.0.0`):**
  - PIN kilidi `butcepro_pin_hash_v1` (tuzlu `PBKDF2-SHA256`, `100000` iterasyon,
    eski `2500` iterasyondan otomatik yükseltme, `5` hatalı denemede bekleme,
    `#clearPinCodeBtn` öncesi mevcut PIN doğrulaması) kullanır; `pinCode`,
    `pinSalt`, `pinIter`, `passphrase`, `e2eePassphrase`, `recoveryKey`,
    `relayKey`, `syncKey`, `relayToken` ve tokenlar tüm DB/kasa/bulut
    çıktılarından temizlenir.
  - `escapeHtml` (`&#39;`), `sanitizeHttpUrl`, `sanitizeCssColor`, CSV formül
    kaçışı ve `sanitizeImportedState` zorunludur.
  - **Sıfır-Bilgi E2EE (`vardenk-e2ee-v1`):** Rastgele `256-bit` DEK'i hem
    parola (`wrappedKeyPass`) hem çalışan `VDK-...` kurtarma anahtarıyla
    (`wrappedKeyRecovery` + `recoverWithKey`) sarar; oturum `CryptoKey`
    önbelleği (`< 5 ms`), 2. cihaz kilit algılama (`encryptedLocked` /
    `wrongPassphrase`), boş parolada düz metin sızıntısını engelleyen gönderim
    kapısı, Relay sunucusunda zorunlu `HTTP 422` düz metin reddi ve Android
    `BackgroundPushPolicy` koruması içerir.
- **`10.000+` Satır Ölçekleme & Masaüstü/Android Artımlı DB Yazımı (`v4.0.0`–`v8.0.0`):**
  `renderTransactions` tek birleşik `.bp-stmt-list` görünümü çizip `100` satır
  sayfalama (`#txLoadMoreBtn`, `#txPageStatus`), `content-visibility: auto;
  contain-intrinsic-block-size: auto 4.5rem` ve `yieldToMain()` kullanır;
  `VardenkLocalDB`, masaüstü `sqlite-db.cjs` (`profile_id` + artımlı
  upsert/delete) ve Android `VardenkSqliteStore.kt` (`v1->v2` + `profile_id` +
  artımlı) kirli işlem ID'leriyle artımlı yazar.
- **Esnaf & Derin Muhasebe Süper Paketleri (`v3.1.0`–`v8.0.0`):**
  - **Tam 11 Görünüm `Kişisel / İşletme` İzolasyonu, Yerel Tarih, Temiz Z-Özet Baskı & Ekstre Aktarma:**
    `state.profiles` + `#profileSwitcherBtn` tüm `11` görünüm, `VardenkSqlEngine`
    (Masaüstü + Android `profile_id`), `#multiYearDrawer` ve `netWorthSnapshots`
    (`${profileId}:${month}`) üzerinde tam izoledir. `toLocalIsoDate`/`addMonthsLocal`
    ile TR gece yarısı ve kısa ay `dueDay: 30/31` kaymaları önlenir; Binance
    `EURUSDT * USDTTRY` canlı kuru `HTTP 200` döner; `#dayEndCashModal`
    (`dayEndModalDateSub`, `#dayEndCountedCash`, `#dayEndFillExpectedBtn`,
    `body.printing-day-end` temiz beyaz Z-Özet baskısı); `#stmtImportModal`
    (3 adımlı sihirbaz, tırnaklı `.csv` + `"1.250"` binlik / `"500,00-"` negatif
    + EOCD `.xlsx` ZIP+XML, `Tür` sütunu, `overflow-x-auto`, `Geri Al`);
    `#dashFreshStartCard`; `butcepro:shared-content` (PIN kilit erteleme + arka
    plan `ExifInterface`/cache-file `sharedImageDataUrl` yerel fiş önizleme);
    kelime sınırlı `detectMerchant`; günlük Türkçe esnaf metinleri ve 3'lü
    eşitli `v8.0.0` gizlilik belgeleri (`docs/PRIVACY_POLICY.md`,
    `web-mobile/privacy.html`, `#privacyPolicyModal`).
  - **Veresiye `payments[]`, Peşinatlı `#affordModal`, Gerçek Kart Ekstresi & Çoklu Döviz:**
    `#dashVeresiyeCard` (aktif nakit kasa seçimi) + `settlePersonalDebtRecord`
    (`d.payments[]` + `walletId` + `Geri Al`); 3 adımlı, yapışkan şeritli,
    peşinatlı ve canlı SVG kadranlı `#affordModal`; `getCardStatementSummary`
    (`cutoffDay 31` + tek çekim kapatma); `liveRates.rates` çoklu döviz
    (`TRY`/`USD`/`EUR`/`GBP`/`GAU`) + hızlı giriş döviz cüzdan çevrimi + çapraz
    kur virmanı; `realizedTrades[]` + sayısal reel getiri rozeti; `rolloverEnabled`
    zarf devri; yetim temizlikli ve "İptal" korumalı `VardenkLocalDB` `receipt_blobs`.
- **Progresif Görünüm / İstekle Açılan Formlar ve Otomatik Denetimler:**
  15 ikincil ekleme/transfer formu ile çekmeceler (`#inlineQuickTxForm` ve
  `#mobileTxFilterDrawer` dahil) varsayılan `.hidden` başlar (`.bp-form-drawer`,
  `.bp-field-label`); ikincil detay panelleri yerel `<details class="bp-disclosure">`
  akordeonlarıyla sadeleştirilmiştir. `#investmentsSubTabs`, `#merchantsSubTabs`,
  `#advisorSubTabs`, `#planMonthlyModeTabs`, `#txTypeQuickTabs` ve `#cardsSubTabs`
  panelleri/sekmeleri DOM'da tutulur; `npm run qa:verify` (`56/56`; `Test #53`
  `v8.0.0` "Herkes İçin 2026" + `Test #54` 16 Aralık 2026 Sadelik güncellemesi
  + `Test #55` 16 Aralık 2026 Akıllı Uyarılar güncellemesi (sıkılaştırıldı)
  + `Test #56` 16 Aralık 2026 Yıllık Karşılaştırma güncellemesi:
  `src/core/` modüler çekirdek, gerçek ECMA-376
  `.xlsx`, dinamik tarihler, 6 persona + orantılı bütçe, CSS `@layer`, WCAG AAA
  `fontScale`, `48px` dokunma, Popover API, `v8` Özet/Hızlı İşlem sözleşmesi,
  `detectSpendingAnomalies` harcama anomalisi uyarısı (filtre sıfırlama, sabit
  gider birleştirme, Türkçe büyük İ, bozuk işlem dayanıklılığı),
  `compareYearlyTotals` aynı dönem yıllık karşılaştırma + `#yearlyComparisonCard`
  ve Sade Mod `#v8SimpleInvestExtrasDisclosure` dahil), `npm run qa:ui-audit`
  (izole `vardenk-ui-audit`, `32/32` görünüm, `0px` taşma, `warningsCount=0`),
  `npm run qa:e2e` (Electron 45 `console-message` + `securitypolicyviolation`) ve
  Android `./gradlew testStandardDebugUnitTest` (`22/22` JUnit) sürekli kalite kapısıdır.
