# Vardenk (eski adıyla BütçePro) — Google Play Console Yayın Kontrol Listesi

Bu kılavuz `com.butcepro.app` (**Vardenk**, eski adıyla BütçePro, sürüm
`8.0.0`, `versionCode 27`) Android uygulamasını Google Play Console üzerinden
Kapalı Test ve Üretim aşamasına sorunsuz çıkarmak için hazırlanmış pratik
kontrol listesidir. Mevcut Play Store / cihaz kurulum sürekliliğini korumak için
`applicationId` değeri **Seçenek 2** kapsamında `com.butcepro.app` olarak sabit
kalır.

---

## 1. Yayın Öncesi Teknik ve İmzalama Hazırlığı

### 1.1 Kalite Kapısı ve AAB Paketi Üretimi (`fullRelease` vs `standard` APK)

Google Play Console yeni uygulamalarda `.apk` değil `src/full` kaynak seti
üzerinden üretilen imzalı **Android App Bundle (`.aab`)** ister:

- **Google Play Store (`fullRelease` AAB):** `android/app/src/full/AndroidManifest.xml`
  ve `android/app/src/full/java/com/butcepro/app/ButceProNotificationListener.kt`
  (+ `NotificationFeatureBridge.kt`) üzerinden dahili bildirim servisini
  (`TR_LOCALE` + `USD`/`EUR` tutar destekli) içerir ve mağaza incelemesiyle
  sunulur (`dist/apk/Vardenk-release.aab`). Mağaza metinleri
  `fastlane/metadata/android/` (`tr-TR` ve `en-US`) altında hazırdır.
- **Doğrudan Telefon Kurulumu (`standard` Release APK):** `android/app/src/standard/`
  kaynak setiyle derlenen `dist/apk/Vardenk-android.apk` çıktısında bildirim
  dinleyici servisi ve banka/OTP kodları hem manifestte hem de `classes*.dex`
  bayt kodunda yer almaz; Play Store dışı test/dağıtım içindir (`dist/apk/Vardenk-full.apk`
  ise bildirim dinleyicili doğrudan kurulum APK'sıdır).
- **"Herkes İçin 2026" 6 Uyarlanabilir Persona & Modern Çekirdek, 4+1 Arayüz, A-Z Modern Web Platformu, İzinsiz Kasa, Gerçek Artımlı `SQLiteOpenHelper` + KeyStore, Arka Plan `ACTION_SEND` ve Android 15 IME (`v8.0.0`):**
  - `ButceProNativePlugin.kt` içindeki yedek kasası (`filesDir/vardenk-vault` +
    Android 10+ `MediaStore.Downloads` -> `Downloads/Vardenk-Yedekler`, `vaultLock`
    okuma/yazma korumalı), kurtarmalı Android KeyStore (`AES/GCM/NoPadding`,
    `sync_github_token` öncelikli `VardenkSecureStore`) ve E2EE korumalı
    `BackgroundPushPolicy` (`relayKey`/`syncKey`/`relayToken` sır temizliği ve
    `vardenk-e2ee-v1` düz metin engeli dahil) **hiçbir yeni depolama izni
    (`WRITE_EXTERNAL_STORAGE`, `READ_EXTERNAL_STORAGE`, `MANAGE_EXTERNAL_STORAGE`)
    eklemez**.
  - `VardenkSqliteStore.kt` (`vardenk_ledger.db`, `SQLiteOpenHelper` WAL +
    güvenli `IN (SELECT ...)` `FTS4` + `PRAGMA synchronous = NORMAL` + `v1->v2`
    indeks öncesi `profile_id` geçişi + gerçek artımlı `dirtyTxIds`/`deletedTxIds`
    + `snapshots`) standart Android SDK (`minSdkVersion 23`) kullanır; **harici
    C++/NDK bağımlılığı gerektirmez**.
  - `MainActivity.kt` Android 15 edge-to-edge `WindowInsetsCompat.Type.ime()`
    (`--bp-ime-height`), `WindowInsetsControllerCompat` ve arka plan
    `ExifInterface`/geçici `cacheDir` dosyası + consume-once `ACTION_SEND`
    metin/görsel (`sharedImageDataUrl`) dekont paylaşım alıcısını destekler;
    Zümrüt Banka 2026 koyu obsidyen (`#090B10`->`#0F141E` + `#141A26`->`#101520`)
    sabit `dp` `autoSize` `2x1` kompakt widget (`ButceProCompactWidgetProvider`)
    ve `4x2` özet widget (`widget_butcepro.xml`, `NaN`/`Infinity` korumalı) ile
    `unlockAndRun` korumalı Hızlı Ayarlar Döşemesi (`VardenkQuickTileService`)
    `STD_MANIFEST_MATCHES=0` sınırını korur.
  - `web-mobile/mobile-safe-area.css` (`@layer overrides`) içinde `v8.0.0`
    "Herkes İçin 2026" (WCAG AAA 3 seviyeli `html[data-font-scale="normal|large|xlarge"]`
    `16px/18.5px/21.5px`, `@media (pointer: coarse)` `48px` dokunma hedefleri,
    `[popover]` + `#v8PersonaHeroStrip`/`#v8SafeSpendHero`/`#v8UpcomingBillsCard`/
    `#v8ShopActionBar`/`#v8ActiveGoalDashCard`/`#v8ProfileBadgeBtn`/
    `#txFastQuickChips`/`#txFastMethodStrip`/`#txFastSplitStrip`,
    `v8.0.0` sonrası Akıllı Uyarılar güncellemesi `#spendingAnomalyStrip` harcama
    anomalisi uyarısı (filtre sıfırlama + sabit gider birleştirme + Türkçe büyük İ +
    bozuk işlem dayanıklılığı), Yıllık Karşılaştırma güncellemesi
    `#yearlyComparisonCard` geçen yılla aynı dönem karşılaştırması
    (`compareYearlyTotals`) ve Sade Mod `#v8SimpleInvestExtrasDisclosure` "Piyasa
    ayrıntıları" başlığı), `v7.0.0`
    "Tek Bakışta Sade Finans" (4+1 `#mobileBottomNav`, `#v7CardCarousel`/
    `#v7CardCarouselDots`, `#v7BudgetRingsRail`, `#v7MiniMarketsRow`,
    `#v7SpendPaceCard`, `#v7MonthSummaryCard`, `#v7PendingNotifBar`,
    `#txFastCategoryList`, `#profileToolsDrawer`, `#v7GoalSheetModal`, 7. tema
    `indigo` durum çubuğu), `v6.0.0` A-Z Modern Web Platformu (`color-mix(in
    oklab, ...)`, `#cardsSubTabs`, yerel `.bp-disclosure`, `.bp-skip-link`,
    `.bp-h-scroll-fade`, `@media (hover: none)`, `@media (forced-colors: active)`,
    `scroll-padding`),
    `v5.2.0` Garanti x Papara sade Hesap Hareketleri (`#txTypeQuickTabs`,
    `#txQuickAddToggleBtn`, `#txBulkModeToggleBtn`, `#inlineQuickTxForm`,
    `#mobileTxFilterDrawer`, `.bp-stmt-list`, `.bp-tx-item`,
    `[data-tx-amt-trigger]`), `v5.1.0` sade Alım Kontrolü & katlanabilir tablo
    yüzeyleri (`#advisorSubTabs`, `#planMonthlyModeTabs`,
    `#purchaseSimForm .bp-wizard-*`, `#loanWizardShell`,
    `#addWishForm .bp-wizard-*`), `v5.0.0` genel yayın panelleri
    (`#syncProviderTabs`, `#vardenkFileModal`, `#termsModal`, `#publicSupportCard`,
    `#pwaInstallBanner`, `[data-ob-persona]`), `v4.5.0` adım adım bankacılık
    sihirbazları (`.bp-wizard-*`), yatay **Hesaplarım & Kartlarım** şeridi
    (`#dashAccountsRail`), `#dashEverydayActions` & `#dashUtilityDock`,
    `scroll-state` yapışkan başlıklar (`#mobileTopHeader`, `#desktopTopbar`),
    buzlu cam + OKLAB saç çizgili `#mobileBottomNav`, `#affordStickyVerdictBar`,
    Android 15 `--bp-ime-height` modal yüksekliği, `visualViewport`
    (`--bp-vv-height`) klavye uyumu ve `390px` sıfır taşma uygulanmıştır; yerel
    değişken `.woff2` fontlar ve 5 özgün 3B `.webp` görseli tamamen çevrimdışı
    gömülüdür.

Yayın paketini almadan önce sırasıyla çalıştırın:

1. Kalite, JUnit (`22/22`), izole UI (`32/32`, `warningsCount=0`), web portalı ve geniş Electron 45 E2E doğrulamalarını geçin (`56/56` + JUnit `22/22` + E2E):
   ```bash
   npm run qa:verify
   npm run qa:ui-audit
   npm run qa:e2e
   npm run build:site
   cd android && ./gradlew testStandardDebugUnitTest
   ```
2. Web arayüzünü derleme zamanı Tailwind CSS (`vendor/app-tailwind.css`, `/12`
   opaklık dahil), yerel `.woff2`/3B `.webp` bütçe doğrulaması ve 3'lü eşitlenmiş
   `privacy.html` ile paket içine aktarın:
   ```bash
   npm run cap:sync
   ```
3. İmzalı `fullRelease` `.aab` paketini oluşturun (CI tag akışlarında eksik
   keystore'a karşı `-PSTRICT_RELEASE_SIGNING=true` fail-closed kapısı ve
   `SHA256SUMS-android.txt` doğrulaması aktiftir):
   - Kök klasörden tek komutla (`dist/apk/Vardenk-release.aab` üretir ve `jarsigner` ile doğrular):
   ```bash
   npm run android:aab
   ```
   (Veya doğrudan `android/` içinde `./gradlew bundleFullRelease -PSTRICT_RELEASE_SIGNING=true --no-daemon` -> çıktı:
   `android/app/build/outputs/bundle/fullRelease/app-full-release.aab`)
4. Çıktı konumunu ve sürüm bilgilerini doğrulayın:
   - Paket: `dist/apk/Vardenk-release.aab` (ve ham Gradle çıktısı `android/app/build/outputs/bundle/fullRelease/app-full-release.aab`)
   - R8 eşleme dosyası: `android/app/build/outputs/mapping/fullRelease/mapping.txt` (CI iş akışında otomatik artefakt olarak yüklenir)
   - Yapı ayarları kontrolü (`android/app/build.gradle`):
     - `applicationId "com.butcepro.app"` (Seçenek 2 sürekliliği için sabit)
     - `versionCode 27` (her yeni Play Store yüklemesinde mutlaka artırılmalı)
     - `versionName "8.0.0"`
     - `minSdkVersion 23`, `targetSdkVersion 35`, `compileSdkVersion 35`
     - `flavorDimensions += "distribution"` (`standard` varsayılan + `full` Play Store/tam sürüm)
     - `minifyEnabled true`, `shrinkResources true`, `resourceConfigurations += ['tr', 'en']`
5. İmza doğrulaması:
   ```bash
   jarsigner -verify -verbose -certs dist/apk/Vardenk-release.aab
   ```

### 1.2 Play App Signing ve `android/butcepro-release.jks` Güvenliği

- Google Play Console yeni uygulamalarda **Play App Signing**'i zorunlu tutar.
  İlk `.aab` yüklendiğinde Google uygulama dağıtım anahtarını kendi kasasında
  yönetir; yerel `android/butcepro-release.jks` dosyanız ise **Upload Key (Yükleme
  Anahtarı)** olur.
- **Kritik güvenlik kuralları:**
  - `android/butcepro-release.jks` (`.gitignore` içinde `*.jks` ile korunur) **ASLA**
    GitHub'a veya başka bir depoya commit edilmemelidir.
  - `android/butcepro-release.jks` dosyasını, `BUTCEPRO_KEYSTORE_PASSWORD`,
    `BUTCEPRO_KEY_ALIAS` (`butcepro`) ve `BUTCEPRO_KEY_PASSWORD` bilgilerini
    şifreli bir parola yöneticisinde ve çevrimdışı yedekte saklayın.
  - Etiket (`v*`) yayınlarında `.github/workflows/android-apk.yml` içinde
    `ANDROID_KEYSTORE_BASE64` eksikse `-PSTRICT_RELEASE_SIGNING=true` derlemeyi
    durdurur (geçici anahtarla yayın çıkılmaz).
  - Yükleme anahtarı kaybolursa Play Console üzerinden Upload Key Reset süreci
    gerekir ve eski anahtar olmadan doğrudan güncelleme imzalanamaz.
  - Her yayınlanan `versionCode` için `android/app/build/outputs/mapping/fullRelease/mapping.txt`
    dosyasını sürüm etiketiyle arşivleyin (Play Console -> App Bundle Explorer
    bölümüne de yükleyerek olası ANR/çökme raporlarını okunabilir kılabilirsiniz).

---

## 2. Gizlilik Politikası ve Veri Güvenliği (Data Safety)

### 2.1 Gizlilik Politikası Bağlantısı

- `docs/PRIVACY_POLICY.md`, `web-mobile/privacy.html` ve `kisisel_muhasebe.html`
  `#privacyPolicyModal` (`v8.0.0` ile 3'lü eşitlendi) iletişim adresi olarak
  `destek@vardenk.app` kullanır.
- `.github/workflows/deploy-web.yml` (`npm run build:site`) ile yayınlanan
  `https://treapertr.github.io/Vardenk/privacy.html` (veya özel
  alan adınız) bağlantısını Play Console -> **App content -> Privacy policy**
  alanına girin.
- Uygulama içindeki **Ayarlar & Aktarım -> Gizlilik Politikası & Veri Güvenliği**
  penceresi (`#privacyPolicyModal`), `#termsModal`, `docs/PRIVACY_POLICY.md` ve
  yayınlanan web sayfasının (`v8.0.0`: Sıfır-Bilgi Cloud Relay, Aynı Wi-Fi LAN,
  parolalı `.vardenk`, anonim tanılama, kamera QR + fiş fotoğrafı,
  `safeStorage`/KeyStore, `ACTION_SEND`, yerel `.woff2`/3B `.webp` çevrimdışı
  varlıklar, `standard`/`full` farkı ve harici uç noktalar) birebir tutarlı
  olduğunu doğrulayın.

### 2.2 Play Console Data Safety Formu Yanıtları

Vardenk yerel öncelikli (local-first) çalıştığı için önerilen tutarlı yanıtlar:

- **Uygulama zorunlu kullanıcı verisi türlerinden herhangi birini topluyor veya
  paylaşıyor mu? (Collect / Share):** **Hayır (No)**
  - Gerekçe: Geliştirici sunucusu yoktur; reklam SDK'sı, analitik SDK'sı veya
    çökme telemetri servisi içermez. Tüm finansal veriler (`butcepro_state_v4`,
    `vardenk_db_v1` IndexedDB + yerel yetim-temizlikli fiş deposu `receipt_blobs`,
    yerel `SQLite` `vardenk_ledger.db`), tuzlu `PBKDF2` (`100000` iter) PIN özeti
    (`butcepro_pin_hash_v1`), Android KeyStore anahtar deposu, cihaz içi yedek
    kasası (`filesDir/vardenk-vault` + `token`/`pinCode`/`pinSalt`/`pinIter`/
    `passphrase`/`e2eePassphrase`/`recoveryKey`/`relayKey`/`syncKey`/`relayToken`
    derin temizlikli `Downloads/Vardenk-Yedekler`) ve bildirim kuyruğu
    (`butcepro_notif_queue.db`) yalnızca kullanıcının kendi cihazında kalır.
  - İsteğe bağlı bulut eşitleme, kullanıcının tercih ettiği kanal üzerinden
    (a) **Sıfır-Bilgi Cloud Relay** (`cloud-relay/`, yalnızca cihazda şifrelenmiş
    `vardenk-e2ee-v1` `AES-256-GCM` zarfı; düz metin sunucuda `HTTP 422` ile
    reddedilir), (b) **Aynı Wi-Fi Doğrudan LAN Eşitleme** (`/api/lan-sync/*`,
    internetsiz yerel ağ) veya (c) kullanıcının kendi GitHub hesabındaki özel
    Gist'e (`api.github.com`: `butcepro-data.json`, `inbox-*.txt`,
    `vardenk-backup-daily.json`) DEK + `VDK-...` kurtarma anahtarlı Sıfır-Bilgi
    E2EE (`vardenk-e2ee-v1`) ile çalışır; fiş fotoğrafları (`receipt_blobs`)
    asla buluta gönderilmez. Çevrimdışı `.vardenk` parolalı dosya aktarımı ve
    elle kopyalanan `buildAnonymousDiagnostics()` (`#copyDiagBundleBtn`) hiç
    veri göndermez.
  - Canlı döviz/altın/kripto kurları (`cdn.jsdelivr.net` dahil) anonim genel
    fiyat uç noktalarından çekilir; kullanıcı kimliği veya finansal kayıt iletilmez.
- **Uygulama içinde hesap oluşturma gerekiyor mu?** **Hayır** (giriş veya kayıt
  ekranı yoktur; 30 sn kurulum sihirbazı yalnızca yerel persona/profil adı/para
  birimi/ilk hesap ayarlar).
- **Kullanıcı veri silme kontrolü:** Uygulama içinde `Ayarlar & Aktarım -> Tüm
  Verileri Temizle (Sıfırdan Başla)` seçeneği mevcuttur; ayrıca eşitleme
  bağlantısı kesilip kullanıcının kendi Relay kasası (`DELETE /v1/vaults/:vaultId`)
  veya GitHub Gist'i silinebilir, cihazda `Downloads/Vardenk-Yedekler` klasörü
  ve tarayıcı `IndexedDB` (`vardenk_db_v1`) kaldırılabilir veya uygulama
  kaldırılabilir.
- **Android Yedekleme ve Ağ Güvenliği:** `AndroidManifest.xml` içinde
  `android:allowBackup="false"`, `android:usesCleartextTraffic="false"`,
  `backup_rules.xml` ve `data_extraction_rules.xml` ile sistem otomatik bulut
  yedeklemesi (`vardenk_ledger.db` dahil) kapalıdır; `network_security_config.xml`
  ile şifresiz HTTP trafiği engellenmiştir (`cleartextTrafficPermitted="false"`).

---

## 3. İzinler ve Politika Beyanları (App Content)

Yüklemeden önce `android/app/src/main/AndroidManifest.xml` içinde
`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` (v2.1.0'da kaldırıldı), kullanılmayan
`POST_NOTIFICATIONS` (v2.1.1'de kaldırıldı) ve herhangi bir harici depolama
izninin (`WRITE_EXTERNAL_STORAGE`, `READ_EXTERNAL_STORAGE`,
`MANAGE_EXTERNAL_STORAGE` — `.github/workflows/android-apk.yml` tarafından da
otomatik denetlenir) **bulunmadığını** ve servis tanımının yalnızca
`android/app/src/full/AndroidManifest.xml` içinde yer aldığını doğrulayın.
Ayrıca `standard` doğrudan kurulum APK'sının (`Vardenk-android.apk`) hem
manifestte (`aapt2 dump xmltree`) hem de `classes*.dex` bayt kodunda
(`verifyStandardDexSecurityGate`) bildirim dinleyici / banka paketi / pil
muafiyeti dizgesi içermediğini doğrulayın; Play Store AAB (`Vardenk-release.aab`)
ise `src/full` flavor'ı ile `NotificationListenerService` yeteneğini korur.

### 3.1 Depolama İzni Olmadan `SQLite` + `FTS4` ve Yedek Kasası

- Yerleşik `SQLiteOpenHelper` + `FTS4` motoru (`VardenkSqliteStore.kt` ->
  `vardenk_ledger.db`) yalnızca uygulamanın korumalı dahili veritabanı
  klasörünü kullanır; **harici C++/NDK paketi veya ekstra izin gerektirmez**.
- İndirilenler kasası (`Downloads/Vardenk-Yedekler`) yalnızca Android 10+
  (API 29+) üzerindeki kapsamlı depolama (`MediaStore.Downloads`) API'sini
  kullanır ve **manifestte hiçbir depolama izni istemez**.
- Veritabanı ve yedek dosyaları yazılmadan önce `token`, `githubToken`,
  `syncToken` ve `syncConfig` alanları temizlenir; uygulama diğer kullanıcı
  dosyalarını okumaz.

### 3.2 Kamera İzni (`android.permission.CAMERA`)

- Manifest tanımı isteğe bağlıdır (`android:required="false"`).
- **Play Console / İnceleme Notu Açıklaması:**
  - Kamera izni yalnızca kullanıcının "Ayarlar & Aktarım -> QR Göster / Okut"
    ekranında `BP-SYNC` cihaz eşleştirme QR kodunu okutması veya kendi
    isteğiyle bir işleme yerel fiş/fatura fotoğrafı eklemesi sırasında cihaz
    içinde kullanılır.
  - Fiş fotoğrafları yalnızca cihaz içindeki `receipt_blobs` deposunda saklanır;
    kamera kareleri veya fotoğraflar hiçbir geliştirici sunucusuna yüklenmez.

### 3.3 Bildirim Erişimi (`NotificationListenerService` / `ButceProNotificationListener`)

Play Store inceleme ekibi finans uygulamalarındaki bildirim erişimini dikkatle
denetler. **App content** ve inceleme notlarında şu noktaları net biçimde yazın:

- Özellik **tamamen isteğe bağlıdır** ve varsayılan olarak kapalıdır; yalnızca
  kullanıcı Ayarlar içinden Android Bildirim Erişimi ekranını kendisi açıp onay
  verirse etkinleşir.
- Yalnızca desteklenen Türk bankaları ve finans uygulamalarından gelen harcama/gelir
  bildirimlerini **cihaz içinde (on-device)** ayrıştırarak tutar, marka ve kategori
  eklemek için kullanılır.
- Tek kullanımlık şifre / doğrulama kodları (OTP), grup özet bildirimleri ve kalıcı
  sistem bildirimleri kesin olarak filtrelenir ve atlanır.
- Okunan bildirim içerikleri geliştirici sunucularına veya üçüncü taraf reklam/analitik
  servislerine **kesinlikle gönderilmez**.
- **İnceleme Videosu Önerisi:** Play Console inceleme ekibi talep ederse 20-40
  saniyelik kısa bir ekran kaydı hazırlayın: uygulamanın ana ekranını, Ayarlar
  ekranındaki isteğe bağlı bildirim erişimi toggle'ını, cihaz içi simülasyon veya
  örnek işlem eklemeyi ve harcama kaydının yerel olarak düşmesini gösterin.

### 3.4 Finansal Özellikler Beyanı (Financial Features)

- Play Console -> **App content -> Financial features** bölümünde uygulamanın
  yalnızca **kişisel bütçe ve harcama takip aracı** olduğunu belirtin.
- Vardenk kredi vermez, para transferi gerçekleştirmez, yatırım aracılığı
  yapmaz, ödeme almaz ve kripto borsası/cüzdan hizmeti sunmaz.

---

## 4. Türkçe Mağaza Sayfası Taslakları (Kopyala-Yapıştır Hazır)

### Uygulama Adı (En fazla 30 karakter)

```text
Vardenk - Kişisel Finans
```
(24 karakter)

### Kısa Açıklama (En fazla 80 karakter)

```text
Çevrimdışı bütçe, veresiye, gün sonu kasa, alım kararı ve E2EE finans takibi.
```
(77 karakter)

### Tam Açıklama (En fazla 4000 karakter)

```text
Vardenk; bireysel bütçenizi ve küçük işletme (esnaf) kasanızı tek dengede ve tek
ekranda yönetmenizi sağlayan reklamsız, çevrimdışı ve yüzde 100 yerel öncelikli
finans uygulamasıdır. Merkezi sunucu, zorunlu üyelik veya izleyici yoktur.

NEDEN VARDENK?
- Bunu Alabilir miyim? (Canlı Karar Kadranlı & Peşinatlı Karar Motoru):
  Peşin ve taksitli alımı gerçek nakdinize ve aylık kalanınıza göre yan yana
  kıyaslayın; canlı SVG yarım daire karar kadranı, hazır esnaf/kişisel şablonlar,
  %0-%50 peşinat seçimi ve canlı etki çubuklarıyla saniyeler içinde net karar görün.
- Veresiye & Alacak-Verecek Hızlı Defteri:
  Ana sayfadan ve Sade Mod'dan tek dokunuşla alacak veya borç kaydı açın, kısmi
  veya tam Tahsil Et / Ödedim yaparken ödeme tarihçesini ve cüzdan kasa bağını
  çift sayım olmadan ve Geri Al güvencesiyle yönetin.
- Kişisel / İşletme (Esnaf) Profili ve Gün Sonu Kasa (Z-Özet):
  Ev bütçeniz ile dükkan kasanızı ayrı profillerde tutun. Gün sonunda Nakit, POS,
  Havale ve veresiye tahsilatlarını fiili sayılan kasanızla karşılaştırıp tek
  tıkla yazdırılabilir Z-özet alın.
- Akıllı Banka Ekstresi İçe Aktarma (.csv / .xlsx) ve Dekont Paylaşımı:
  Banka ekstrelerinizi sürükle-bırakla mükerrer korumalı aktarın; Android'de başka
  uygulamalardan banka dekontu veya metin paylaşarak işlem formunu otomatik doldurun.
- Herkes İçin 2026 (6 Uyarlanabilir Türkçe Mod, Büyük Yazı & 4+1 Gezinme):
  Bireysel, Esnaf/Bakkal, Ev Ekonomisi, Emekli/65+, Üniversiteli ve Genç/Harçlık
  modlarına göre uyarlanan Özet (Cebinde Kalan & Günlük Pay, Yaklaşan Faturalar,
  Esnaf Tezgâh Çubuğu, Kumbara), 3 seviyeli WCAG AAA yazı boyutu, 48px dokunma
  hedefleri, 2 dokunuşta hızlı kayıt & Ortak Böl, kaydırılabilir kart karuseli,
  Birikim/Hedefler + Çeyrek Altın, gerçek ECMA-376 .xlsx Excel raporu ve 7 tema
  (Gece İndigo dahil) tek ekranda.
- Yüzde 100 Yerel Öncelikli, SQLite Destekli, Çok Kanallı & Kurtarma Anahtarlı E2EE:
  On binlerce işlemde yerleşik artımlı SQLite + Türkçe aksansız hızlı arama,
  tuzlu PBKDF2 PIN + parmak izi kilidi, Android KeyStore anahtar koruması, yerel
  fiş fotoğrafı, parolalı .vardenk dosya aktarımı, aynı Wi-Fi LAN eşitlemesi ve
  izinsiz Downloads/Vardenk-Yedekler kasası verilerinizi güvende tutar. İsteğe
  bağlı Sıfır-Bilgi Cloud Relay veya GitHub Gist eşitlemesinde AES-256-GCM +
  VDK kurtarma anahtarıyla buluta giden verileri cihazda kilitleyin.
- 15 Saniyelik Hızlı İşlem, 36 Türk Bankası ve 62+ Marka:
  "450 Migros" gibi tek satırla kayıt ekleyin; isteğe bağlı cihaz içi banka
  bildirimi ayrıştırma (OTP filtreli) ve marka gruplamasıyla zaman kazanın.
- Gerçek Kredi Kartı Ekstresi, Zarf Bütçe, Çoklu Döviz & Yatırım Reel Getirisi:
  Kart kesim gününe göre cari/gelecek ekstre takibi, ay sonu devreden zarf bütçe
  (rollover), TRY/USD/EUR/GBP/Altın cüzdanları, canlı kur motoru ve 8 sayfalı
  Excel/CSV dışa aktarma tek uygulamada.
- Zümrüt Banka 2026 2x1 & 4x2 Widget'lar, Hızlı Ayarlar Döşemesi ve 7 Tema:
  Kilit/bildirim panelinden tek dokunuşla hızlı işlem açın; Fildişi Açık,
  Obsidyen, Safir Gece, Zümrüt, Ametist, Kızıl ve Gece İndigo temalarından birini seçin.

İZİN ŞEFFAFLIĞI
- Kamera (İsteğe Bağlı): Yalnızca cihaz eşleştirme QR kodunu yerel okutmak veya
  kendi işlemlerinize cihaz içi fiş fotoğrafı eklemek için (sunucuya yüklenmez).
- Bildirim Erişimi (İsteğe Bağlı): Yalnızca cihaz içi banka bildirim ayrıştırma
  için; veriler geliştirici sunucularına yüklenmez.
- Biyometri (İsteğe Bağlı): Yalnızca cihaz içi kilit açma için.
- Depolama İzni Yok: SQLite ve Downloads/Vardenk-Yedekler izinsiz çalışır.
```

*(Not: Depodaki `fastlane/metadata/android/tr-TR/` ve `en-US/` klasörleri Play Console yüklemeleri için aynı kopyala-yapıştır/otomasyon metinlerini ve `changelogs/27.txt` sürüm notunu hazır tutar.)*

### Mağaza Kategorisi ve Etiketler

- **Kategori:** Finans (`Finance`)
- **Anahtar kelimeler / odak:** kişisel bütçe, gider takibi, veresiye defteri, esnaf kasa, taksit takip, çevrimdışı finans

---

## 5. Görseller ve Ekran Görüntüsü Boyutları

| Görsel Türü | Gereksinim / Önerilen Boyut | Depodaki Durum / Not |
| --- | --- | --- |
| Uygulama Simgesi | `512 x 512 px`, PNG (32-bit) | `web-mobile/icons/icon-512.png` (Taslak 1 "Zümrüt Denge") hazır |
| Özellik Grafiği (Feature Graphic) | `1024 x 500 px`, PNG veya 24-bit JPEG (şeffaflıksız) | Mağaza için hazırlanmalı (`#090B10` / `#0B0F17` + `#10B981` Vardenk kimliğiyle) |
| Telefon Ekran Görüntüleri | En az 2, önerilen 6-8 adet; 9:16 veya 9:20 (`1080 x 1920` / `1080 x 2400 px`) | Örnek verilerle alınmalı; gerçek bakiye veya token göstermeyin |
| 7" / 10" Tablet Görüntüleri | Opsiyonel ama önerilen (`resizeableActivity="true"` aktif); en az `1080 px` kenar | Büyük ekran yerleşimiyle alın |
| Kısa Ekran Görüntüsü Seti | 1. Zümrüt Banka 2026 Genel Bakış (`Net Varlık`/`Cebimdeki Nakit` + Yatay Hesaplarım & Kartlarım + 4'lü Aksiyon Şeridi), 2. Garanti x Papara Sade Hesap Hareketleri (`#txTypeQuickTabs` + birleşik `.bp-stmt-list` + tıkla-düzenle tutar & `#txModal`), 3. Sade Alım Kontrolü (`#advisorSubTabs` + 3 Adımlı Alım Kararı Sihirbazı `#purchaseSimForm` & `#affordModal`), 4. Kartlar & Taksitler (`#cardsSubTabs` + `.bp-disclosure`) ve 3 Adımlı Gün Sonu Kasa (Z-Özet) & Veresiye, 5. 3 Adımlı `.csv`/`.xlsx` Ekstre Aktarma & FTS Arama, 6. Çok Kanallı Eşitleme (Sıfır-Bilgi Relay, Aynı Wi-Fi LAN, `.vardenk`) & E2EE Yedek Kasası | Türkçe arayüz, yüksek kontrastlı mat tema (`Obsidyen` `#090B10` + `Fildişi Açık` `#F6F8FA` karışımı) |

---

## 6. Kişisel Play Hesapları İçin 14 Gün / 12 Testçi Kapalı Test Zorunluluğu

Kasım 2023 sonrası açılan kişisel Google Play Geliştirici hesaplarında **Üretim
(Production)** erişimi başvurusu yapabilmek için şu adım zorunludur:

1. Play Console'da **Testing -> Closed testing (Kapalı test)** kanalı oluşturun
   ve imzalı `fullRelease` `.aab` sürümünü (`Vardenk-release.aab`, `versionCode 27`) yükleyin.
2. En az **12 testçinin** Google Grubu veya e-posta listesi üzerinden katılım
   bağlantısına tıklayıp **opt-in (testçi ol)** işlemini tamamlamasını sağlayın.
3. Bu 12 testçi **kesintisiz en az 14 gün** boyunca test programında kayıtlı
   kalmalıdır (testçilerden biri erken çıkarsa sayı 12'nin altına düşmemesi için
   15-20 testçi davet etmek güvenli tampon sağlar).
4. Test süresince testçilerden uygulamayı açmaları, 3 persona'lı İlk Kurulum
   sihirbazını, mat Zümrüt Banka 2026 Genel Bakış ekranını, Garanti x Papara
   sade Hesap Hareketleri ekranını (`#txTypeQuickTabs`, açılır/kapanır
   `#inlineQuickTxForm` & `#mobileTxFilterDrawer`, `.bp-stmt-list`, tıkla-düzenle
   `[data-tx-amt-trigger]`), 3 adımlı `+` işlem sihirbazını (`#txModal`), sade
   Alım Kontrolü (`#advisorSubTabs` + 3 adımlı `#purchaseSimForm` karar
   sihirbazı), katlanabilir kredi/aylık/yıllık detay tablolarını, `Kişisel /
   İşletme` profil geçişini, Veresiye hızlı defterini, 3 adımlı Gün Sonu Kasa
   (`#dayEndFillExpectedBtn` + Z-Özet), 3 adımlı `.csv`/`.xlsx` ekstre
   aktarımını, 3 adımlı `#affordModal` karar sihirbazını, 2 adımlı kart/taksit/
   istek listesi sihirbazlarını, parolalı `.vardenk` yedek dışa/içe aktarımını,
   Aynı Wi-Fi LAN / Sıfır-Bilgi Relay eşitlemeyi, `#termsModal` +
   `#copyDiagBundleBtn` anonim tanılamayı ve 4 noktalı PIN ekranını
   kullanmaları istenmelidir.
5. Geri bildirimlere göre en az bir küçük iyileştirme yapıp artırılmış `versionCode`
   ile yeni `.aab` yüklemek, Üretim Erişimi incelemesinde olumlu sinyal verir.
6. 14 gün dolduğunda **Apply for production access** formunda:
   - Testçileri nasıl seçtiğinizi,
   - Hangi geri bildirimleri alıp nasıl çözdüğünüzü,
   - Bildirim erişimi ve kamera izinlerinin test sonuçlarını net ve dürüst biçimde
     açıklayın.

---

## 7. Fiziksel Cihazda Son Duman Testi (Yükleme Öncesi)

1. Temiz bir Android telefonda kurulum yapın; açılışta beyaz parlama olmadan
   Taslak 1 `#0B0F17` açılış ekranı, zümrüt V logosu ve yerel `.woff2` yazı
   tipleriyle (`Plus Jakarta Sans` / `Inter`) yüklendiğini doğrulayın.
2. `#sampleDataBanner` içinden **Hızlı Kurulum (30 sn)** sihirbazını (`#onboardingModal`
   — 3 persona seçici `[data-ob-persona]` dahil) tamamlayın; `Örnekleri Temizle`
   sonrası 3 adımlı `#dashFreshStartCard` rehberini, mat Zümrüt Banka 2026
   `#dashBalanceModeToggle`, yatay `#dashAccountsRail` (sıfır yatay taşma),
   `#dashEverydayActions`, `#q15LivePreview`, buzlu cam `#mobileBottomNav` alt
   çubuğunu ve Android 15 klavye (`--bp-ime-height` / `--bp-vv-height`) uyumunu
   doğrulayın.
3. Üst çubuktan `Kişisel / İşletme` profil geçişini (`#profileSwitcherBtn` —
   tüm 11 görünümde veri izolasyonu), `#dashVeresiyeCard` -> `+ Hızlı Ekle` +
   kısmi `Tahsil Et` (`payments[]` + cüzdan bakiyesi + `Geri Al`) ve 3 adımlı
   `#dayEndCashModal` Gün Sonu Kasa (`#dayEndFillExpectedBtn` `Bekleneni Doldur`
   + 3 adımı tek belgede basan Z-Özet) akışını test edin.
4. Sade **Alım Kontrolü & Öneriler** (`#advisorSubTabs`: `Alım Kararı` 3 adımlı
   `#purchaseSimForm` karar sihirbazı + `#simHistoryDrawer`, `Sağlık & Öneriler`,
   `Birikim & Enflasyon`), katlanabilir kredi/aylık/yıllık detay tabloları
   (`#loanWizardShell`/`#loanScheduleCollapse`, `#planMonthlyModeTabs`,
   `#yearlyTableCollapse`), 2 adımlı `#addWishForm` ve 3 adımlı `Bunu Alabilir
   miyim?` (`#affordModal` — `#affordStickyVerdictBar`, canlı `#affordGaugeSvg`,
   peşinat `%20`/`%30`/`%50`, `Tümünü Göster`) akışlarını `390px` sıfır taşmayla
   doğrulayın.
5. 3 adımlı `#stmtImportModal` ile örnek `.csv`/`.xlsx` aktarımı (dosya seçince
   otomatik 2. adıma geçiş), 3 adımlı `+` `#txModal` (1. adım -> 2. adım hızlı
   kayıt / 3. adım `#txReviewSummaryCard` + yerel fiş fotoğrafı `receipt_blobs`,
   ileri/geri veri koruma ve klavye açıkken `390px` sıfır taşma), 2 adımlı
   `#addCardForm`/`#addInstallmentForm` ve başka uygulamadan `ACTION_SEND` ile
   metin veya dikey görsel dekont paylaşarak arka plan `ExifInterface` yön
   düzeltmeli `#txModal` ön-dolumunu test edin.
6. Uçak modunda (çevrimdışı) tüm 12 sekmenin, yerel `.woff2` fontların, 5 3B
   `.webp` görselin, `100` satır sayfalamanın, `#investmentsSubTabs` /
   `#merchantsSubTabs` alt sekmelerinin ve SVG/grafiklerin eksiksiz açıldığını
   kontrol edin.
7. `PBKDF2` PIN kilidi belirleyin; `#pinLockScreen` üzerinde ışıklı 3B kasa +
   canlı 4 noktalı `#pinDotStrip` göstergesini, 5 hatalı deneme beklemesini,
   `BiometricPrompt` ile kilidi açmayı ve PIN kapatmadan önce mevcut PIN
   doğrulamasını test edin.
8. Ana ekrana Zümrüt Banka 2026 koyu obsidyen (`#090B10`->`#0F141E`) sabit `dp`
   `autoSize` `2x1` ve `4x2` (`widget_butcepro.xml`) **Vardenk** widget'larını,
   hızlı ayarlar paneline ise kilit ekranı `unlockAndRun` korumalı
   `VardenkQuickTileService` döşemesini ekleyip `+ 15 sn Hızlı İşlem` açılışını
   test edin.
9. Gelir & Giderler sekmesinde Garanti x Papara sade Hesap Hareketlerini
   (`#txTypeQuickTabs` `Tümü`/`Giderler`/`Gelirler`, başlangıçta kapalı
   `#inlineQuickTxForm` & `#mobileTxFilterDrawer`, birleşik `.bp-stmt-list`,
   tıkla-düzenle `[data-tx-amt-trigger]`, `#txBulkModeToggleBtn`) doğrulayın ve
   `#filterSearch` içine aksansız (`"alisveris"`, `"dogalgaz"`) yazarak
   `#txSqlStatusStrip` üzerinde `Android SQLite + FTS4` sorgu süresinin
   göründüğünü ve yazma odağının kesilmediğini test edin.
10. Ayarlar > Veri & Yedek içinde `#localDbVaultCard` üzerinden `#sqlEngineBadge`,
    `#sqlReindexBtn`, `#multiYearDrawer` ve `Downloads/Vardenk-Yedekler` izinsiz
    yedek/geri yükleme akışını doğrulayın (`pinCode`/`pinSalt`/`pinIter`/
    `passphrase`/`e2eePassphrase`/`recoveryKey`/`relayKey`/`syncKey`/
    `relayToken`/token sızmadığını teyit edin).
11. PC'de `Vardenk.exe` (`npm run pc`) açıp `#syncProviderTabs` üzerinden
    (a) **Sıfır-Bilgi Cloud Relay (`VDK-RELAY:`)**, (b) **Aynı Wi-Fi LAN
    Eşitleme** (6 haneli PIN + `/api/lan-sync/*`) ve (c) **GitHub Gist QR**
    (`BP-SYNC:`) eşleştirmelerini, Sıfır-Bilgi E2EE (`vardenk-e2ee-v1`) +
    `VDK-...` kurtarma anahtarıyla parola sıfırlamayı ve E2EE açıkken Android
    `BackgroundPushPolicy` düz metin korumasını doğrulayın.
12. Çevrimdışı parolalı `.vardenk` yedeğini dışa/içe aktarın (`#vardenkFileModal`
    `Birleştir` / `Üzerine Yaz` + `Geri Al`), `#termsModal` Kullanım Koşulları &
    KVKK 6698 özetini, `#publicSupportCard` + `#copyDiagBundleBtn` anonim
    tanılama çıktısını (0 finansal kayıt/token/PIN) ve `#langSelect` `TR`/`EN`
    dil geçişini test edin.
13. İsteğe bağlı Bildirim Erişimi'ni (`full` derleme) açıp test bildirimiyle
    ayrıştırmayı, ardından `JSON Yedek İndir` + `Tüm Verileri Temizle` sonrası
    `pre-reset` korumasını ve yedeğin geri yüklenmesini test edin.
