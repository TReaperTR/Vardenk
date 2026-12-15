# Vardenk (eski adıyla BütçePro) — Gizlilik Politikası / Privacy Policy

**Son Güncelleme / Last Updated:** 6 Aralık 2026 / December 6, 2026 (`2026-12-06`)
**Uygulama / Application:** Vardenk (eski adıyla BütçePro, `com.butcepro.app`) — Sürüm / Version `8.0.0` (`versionCode 27`; `web-mobile/privacy.html` ve `#privacyPolicyModal` ile 3'lü eşitlidir; tüm `.woff2` yazı tipleri ve 3B `.webp` görselleri yerel pakette gömülüdür, dış sunucudan çağrılmaz)
**İletişim / Contact:** `destek@vardenk.app` (Gizlilik, destek ve KVKK 6698 başvuruları için)

---

## Bölüm 1 — Türkçe Gizlilik Politikası

### 1. Temel İlke: Yüzde 100 Yerel Öncelikli (Local-First) Mimari

Vardenk, tüm gelir, gider, bütçe, kredi kartı, taksit, fatura, veresiye, yatırım, hedef ve istek listesi kayıtlarınızı varsayılan olarak yalnızca kendi cihazınızda saklayan yerel öncelikli bir kişisel ve küçük işletme (esnaf) finans uygulamasıdır.

- Geliştirici tarafından işletilen hiçbir merkezi sunucu, veritabanı veya kullanıcı hesabı sistemi yoktur.
- Uygulama içinde hiçbir reklam ağı, analitik SDK'sı, davranışsal izleyici, profilleme aracı veya üçüncü taraf telemetri servisi bulunmaz.
- Uygulama tamamen çevrimdışı (internetsiz) çalışabilir; ilk kurulum sihirbazı (`#onboardingModal`), çekirdek muhasebe, `.csv`/`.xlsx` ekstre aktarma, tam metin arama, çok yıllık analiz ve raporlama özellikleri internet bağlantısı gerektirmez.

### 2. Cihazda Saklanan Veriler, Yerel SQLite ve Yedek Kasası

Vardenk aşağıdaki verileri yalnızca cihazınızın kendi depolama alanında tutar (eski BütçePro kurulumlarından sıfır veri kaybıyla yükseltme sağlamak için dahili depolama anahtarları `butcepro_*` önekiyle korunur):

- **Finansal durum önbelleği (`butcepro_state_v4`):** İlk kurulum sihirbazında isteğe bağlı belirlenen profil adı/para birimi/ilk hesap bilgisi, Kişisel ve İşletme (Esnaf) profilleri, işlemler, kategoriler, bütçe limitleri, kartlar, taksitler, veresiye/alacak kayıtları, yatırımlar, hedefler, abonelikler, özel marka kuralları ve tema/görünüm ayarları yalnızca cihazda tutulur.
- **Tuzlu `PBKDF2-SHA256` PIN Özeti (`butcepro_pin_hash_v1`):** PIN kilidi etkinleştirildiğinde PIN kodu düz metin olarak saklanmaz; cihaz içinde rastgele tuzla `PBKDF2-SHA256` (`100000` iterasyon) özetine dönüştürülerek saklanır (`5` hatalı denemede artan bekleme koruması uygulanır ve PIN kapatma öncesi mevcut PIN doğrulanır).
- **Yerleşik Yerel `SQLite` Veritabanı (`vardenk_ledger.db`):** Windows masaüstünde uygulama veri klasörünüzde (`%APPDATA%\butcepro-mobile\vardenk_ledger.db`, `node:sqlite` FTS5, `profile_id` destekli artımlı senkron), Android cihazlarda ise yalnızca uygulamaya özel korumalı veritabanı alanında (`SQLiteOpenHelper` FTS4, `profile_id` destekli artımlı senkron) saklanır. İşlemler (`transactions`), meta durum (`meta`), anlık görüntüler (`snapshots`) ve Türkçe aksansız tam metin arama indeksleri (`transactions_fts`) **tamamen cihaz içinde kalır** ve harici sunuculara gönderilmez.
- **Kalıcı Yerel Web Veritabanı (`VardenkLocalDB` — `vardenk_db_v1` IndexedDB):** Tarayıcı/WebView depolama kotasını aşmadan işlem defterini (`transactions`), geçerli durumu (`meta`), en fazla `20` geri yüklenebilir anlık görüntüyü (`snapshots`) ve işlemlere eklenen sıkıştırılmış yerel fiş fotoğraflarını (`receipt_blobs`) cihazda kalıcı olarak (`navigator.storage.persist()`) saklar. Fiş görselleri yalnızca cihazda tutulur, işlem silindiğinde yetim kopyaları temizlenir ve GitHub Gist JSON yedeğine asla yüklenmez.
- **3 Katmanlı Yerel Yedek Kasası (`Documents/Vardenk-Yedekler` & `Downloads/Vardenk-Yedekler`):**
  - **Windows Masaüstü:** Kullanıcının kendi `Belgelerim\Vardenk-Yedekler` (`Documents/Vardenk-Yedekler`) klasörüne en güncel durum (`vardenk-latest.json`), son `14` günlük yedek (`vardenk-YYYY-MM-DD.json`) ve sıfırlama öncesi acil koruma (`vardenk-pre-reset-*.json`) dosyaları yazılır.
  - **Android Cihaz:** Uygulama içi özel `filesDir/vardenk-vault` kasasına ek olarak, Android 10+ (API 29+) cihazlarda **hiçbir ekstra depolama izni istemeden** `MediaStore.Downloads` üzerinden `İndirilenler/Vardenk-Yedekler` (`Downloads/Vardenk-Yedekler`) klasörüne yerel JSON yedeği kaydedilir. Böylece uygulama yanlışlıkla silinse veya yeniden kurulsa bile verileriniz cihazınızdaki kendi İndirilenler klasörünüzden kurtarılabilir.
  - **Kimlik Bilgisi, Token ve PIN İzolasyonu:** Hem `vardenk_ledger.db` (`SQLite`) hem `Belgelerim/Vardenk-Yedekler` hem `İndirilenler/Vardenk-Yedekler` hem `.vardenk` şifreli dosya çıktısı (ayrıca `vardenk-vault` ve bulut yedekleri) yazılmadan önce `token`, `githubToken`, `syncToken`, `syncConfig`, `pinCode`, `pinSalt`, `pinIter`, `passphrase`, `e2eePassphrase`, `recoveryKey`, `relayKey`, `syncKey` ve `relayToken` alanları **derinlemesine ve kesin biçimde temizlenir**. Bu veritabanında ve dış yedek kasalarında erişim belirteci, parola, kurtarma anahtarı veya PIN bilgisi **asla saklanmaz**.
- **Parolalı Taşınabilir `.vardenk` Dosyası (`VardenkPortableBackup`):** Kullanıcı dilerse finansal verilerini cihaz içinde `AES-256-GCM` parolayla şifrelenmiş `.vardenk` dosyası olarak dışa aktarabilir ve başka bir cihaza internetsiz taşıyabilir; gizli anahtar ve PIN alanları dışa aktarmadan önce temizlenir.
- **Anonim Tanılama Paketi (`buildAnonymousDiagnostics`):** Kullanıcı destek almak için kendi isteğiyle kopyalarsa yalnızca sürüm, platform, tema, profil/işlem sayısı, `SQLite`/IndexedDB durumu ve son hata kodunu üretir; asla işlem başlığı, tutar, hesap adı, not, token veya PIN içermez.
- **İşletim Sistemi Şifreli Anahtar Deposu & İsteğe Bağlı Eşitleme Ayarları (`safeStorage` / Android KeyStore / `butcepro_cloud_sync_v1`):** Kullanıcı bulut eşitlemeyi kendisi açarsa kişisel GitHub erişim belirteci (`sync_github_token`) ve E2EE parolası Windows'ta Electron `safeStorage` (`vardenk-secrets.enc.json`), Android'de ise donanım destekli Android KeyStore (`AES/GCM/NoPadding`) üzerinden şifreli saklanır (tarayıcı modunda yerel `butcepro_cloud_sync_v1` kullanılır).
- **Android yerel yardımcı verileri (yalnızca Android sürümünde):**
  - `butcepro_notif_queue.db`: Bildirim Erişimi açıksa cihaz içinde yakalanan banka bildirimlerinin uygulamaya aktarılmadan önceki geçici yerel kuyruğu (aktarıldıktan sonra otomatik temizlenir).
  - `butcepro_widget_prefs`: `4x2` ve `2x1` ana ekran widget'larının gösterdiği son özet rakamlar (net varlık, kalan bütçe, günlük güvenli limit).
- **Yerel hata kurtarma kaydı (`butcepro_last_error_v1`, `butcepro_corrupt_backup_v1`):** Uygulama içinde beklenmeyen bir hata veya bozuk JSON oluşursa veri kaybını önlemek için yalnızca cihazda saklanan özet kurtarma kaydı. Bu kayıtlar kişisel erişim belirteci veya harici rapor içermez ve hiçbir sunucuya gönderilmez.

Android sistem yedekleme güvenliği için `android:allowBackup="false"` uygulanır; `sharedpref`, `database` (dahili `vardenk_ledger.db` ve `butcepro_notif_queue.db` dahil), yerel dosyalar ve WebView verileri otomatik Android bulut yedeklemesi ile cihaz aktarımından hariç tutulmuştur.

### 3. İzinler ve Kullanım Amaçları

Vardenk hiçbir izni arka planda izinsiz veri toplamak için kullanmaz:

- **Depolama İzni Gerektirmez (`vardenk_ledger.db` + `vardenk_db_v1` + `Downloads/Vardenk-Yedekler`):** Android `SQLiteOpenHelper` (`vardenk_ledger.db`) yalnızca uygulamanın korumalı özel alanını kullanır; Android 10+ (API 29+) cihazlarda İndirilenler içindeki yedek kasası ise standart `MediaStore.Downloads` kapsamlı depolama API'si ile çalıştığından uygulama **hiçbir `WRITE_EXTERNAL_STORAGE`, `READ_EXTERNAL_STORAGE` veya `MANAGE_EXTERNAL_STORAGE` izni talep etmez** ve cihazdaki diğer klasörlerinize erişemez.
- **Paylaşım Alıcısı (`ACTION_SEND`, kullanıcı tetiklemeli):** Başka bir uygulamadan (ör. banka dekontu metni, görseli veya dosya adı) kullanıcı bilinçli olarak Vardenk'e paylaşım yaptığında içerik yalnızca cihaz içinde ayrıştırılarak işlem formunu (ve görselse yerel fiş ekini) doldurur; hiçbir harici sunucuya iletilmez.
- **Kamera İzni (`CAMERA`, isteğe bağlı):** Yalnızca kullanıcının başlattığı cihaz eşleştirme akışında (`BP-SYNC` QR kodu okutma) veya kullanıcının kendi isteğiyle bir işleme cihaz içi fiş/fatura fotoğrafı eklerken kullanılır. Fiş fotoğrafları yalnızca cihaz içindeki `receipt_blobs` deposunda saklanır; kamera kareleri veya fotoğraflar hiçbir geliştirici sunucusuna yüklenmez.
- **Bildirim Erişimi (`BIND_NOTIFICATION_LISTENER_SERVICE`, isteğe bağlı):** Yalnızca Google Play Store (`full`) sürümünde yer alır; varsayılan olarak kapalıdır ve yalnızca kullanıcının Android Sistem Ayarları üzerinden açıkça izin vermesiyle çalışır. Desteklenen Türk bankaları ve finans uygulamalarından gelen işlem bildirimlerini **yalnızca cihaz içinde** ayrıştırarak tutar, marka ve kategori önerisi üretir (doğrudan kurulum `standard` APK'sında bulunmaz).
  - Tek kullanımlık doğrulama kodları (`doğrulama kodu`, `tek kullanımlık`, `onay kodu`, `şifre`, `otp`), grup özet bildirimleri (`FLAG_GROUP_SUMMARY`) ve kalıcı sistem bildirimleri (`FLAG_ONGOING_EVENT`) kesin olarak yok sayılır.
  - Ham bildirim içerikleri geliştirici sunucularına veya üçüncü taraflara asla gönderilmez.
- **Biyometrik Doğrulama (`USE_BIOMETRIC`, isteğe bağlı):** Kullanıcı PIN kilidi tanımladıysa uygulama kilidini parmak izi veya cihaz biyometrisi ile açmak için standart Android `BiometricPrompt` arayüzünü kullanır. Biyometrik veriler Android donanım/sistem kasasından dışarı çıkmaz ve Vardenk tarafından okunmaz.
- **Ağ Erişimi (`INTERNET`, `ACCESS_NETWORK_STATE`):** Çekirdek işlevler çevrimdışı çalışır; ağ erişimi yalnızca aşağıdaki isteğe bağlı durumlarda HTTPS üzerinden kullanılır (`cleartextTrafficPermitted="false"`).

### 4. İsteğe Bağlı Dış Bağlantılar

Kullanıcı çevrimiçi olduğunda ve ilgili özelliği kullandığında yalnızca şu bağlantılar kurulabilir:

1. **Kullanıcının Kendi Özel GitHub Gist Eşitlemesi (`api.github.com`), Sıfır-Bilgi Vardenk Cloud Relay (`cloud-relay/`) ve İsteğe Bağlı Sıfır-Bilgi E2EE (`vardenk-e2ee-v1`):** PC ve mobil cihazlar arasında bulut eşitleme seçilirse uygulama kullanıcının seçimine göre ya kendi GitHub Gizli Gist alanıyla (`butcepro-data.json`, `inbox-*.txt`, `vardenk-backup-daily.json`) ya da Sıfır-Bilgi Vardenk Cloud Relay sunucusuyla (`/v1/vaults/:vaultId`) HTTPS üzerinden haberleşir. Sıfır-Bilgi E2EE açıldığında veriler cihazdan çıkmadan önce rastgele `256-bit` anahtar (DEK) + kullanıcı parolası ve çalışan `VDK-...` kurtarma anahtarıyla (`PBKDF2-SHA256` + `AES-256-GCM`) şifrelenir; Cloud Relay sunucusu düz metin yükleri `HTTP 422` ile reddeder ve `syncKey` erişim anahtarının yalnızca tuzlu özetini saklar. E2EE aktifken Android arka plan servisi düz metin gönderimi yapmaz.
2. **Aynı Wi-Fi Doğrudan LAN Eşitleme (`scripts/pc-server.mjs`, internetsiz yerel ağ):** Kullanıcı iki cihazı yalnızca kendi ev/ofis Wi-Fi ağında eşitlemeyi seçerse veriler yalnızca yerel ağda 6 haneli tek kullanımlık PIN ve 15 dakikalık oturumla (`5` hatalı denemede `429` kilit) aktarılır; internete çıkmaz ve diske PIN/sır yazılmaz.
3. **Anonim Canlı Piyasa Kurları:** Yatırım portföyü ve kur takibi açıkken halka açık kur sağlayıcılarından (`data-api.binance.vision`, `api.frankfurter.dev`, `api.coingecko.com`, `api.gold-api.com`, `open.er-api.com`, `cdn.jsdelivr.net`) yalnızca anonim döviz, altın ve kripto fiyatları alınır. Kişisel işlem veya bakiye bilgisi gönderilmez.
4. **Çevrimdışı Simge ve İstek Listesi Görseli (isteğe bağlı):** Çevrimiçi durumda marka/banka logoları (`www.google.com/s2/favicons`) gösterilebilir (çevrimdışıyken yerleşik yerel vektör simgeler kullanılır). Kullanıcı İstek Listesine bir ürün adı veya bağlantısı girdiğinde ürün bilgisi/görseli için `wikipedia.org`, `wikimedia.org`, `openfoodfacts.org` veya `api.microlink.io` uç noktalarına yalnızca aranan ürün metni/URL'si iletilir; finansal veri paylaşılmaz.

### 5. Veri Dışa Aktarma, Saklama ve Silme Haklarınız

Verilerinizin tamamı sizin kontrolünüzdedir:

- **Dışa Aktarma:** `Ayarlar & Aktarım` sekmesinden istediğiniz anda `JSON Yedek İndir`, `CSV Dışa Aktar` (formül enjeksiyonuna karşı korumalı), `JSON Panoya Kopyala` veya `Excel Tabloları` sekmesinden 8 sayfalı Excel çıktısı alabilirsiniz.
- **Cihazdaki Verileri Silme:** `Ayarlar & Aktarım` içindeki `Tüm Verileri Temizle (Sıfırdan Başla)` düğmesi aktif uygulama verilerini (`localStorage`, `vardenk_db_v1` ve `receipt_blobs`, `vardenk_ledger.db`) sıfırlar (yanlışlıkla basmaya karşı silme öncesi otomatik bir `pre-reset` kopyası yerel kasada tutulur). Tüm verileri kalıcı olarak yok etmek için Android'de `Uygulama Bilgileri -> Depolama -> Verileri Temizle` / uygulamayı kaldırma işleminin ardından isterseniz dosya yöneticinizden `Downloads/Vardenk-Yedekler` (Windows'ta `Documents/Vardenk-Yedekler` ve `%APPDATA%\butcepro-mobile\vardenk_ledger.db`) klasörünü ve tarayıcı `IndexedDB` (`vardenk_db_v1`) deposunu da silebilirsiniz.
- **Bulut Eşitleme Verilerini Silme:** `Ayarlar & Aktarım` içinden `Bağlantıyı Kes` düğmesine basarak cihazdaki GitHub belirtecini OS anahtar kasasından/yerel depolamadan kaldırabilir; GitHub hesabınızda `https://gist.github.com/` üzerinden ilgili Gizli Gist'i (`butcepro-data.json` / `vardenk-backup-daily.json`) silebilir ve GitHub ayarlarından kişisel erişim belirtecini iptal edebilirsiniz.

### 6. Çocukların Gizliliği ve Politika Değişiklikleri

Vardenk 13 yaş altındaki çocuklara yönelik değildir ve bilerek çocuklardan kişisel veri toplamaz. Uygulama sürümleriyle birlikte gizlilik politikası güncellendiğinde güncel metin uygulama içindeki Gizlilik Politikası penceresinde (`#privacyPolicyModal`) ve eşitlenmiş web sayfasında (`web-mobile/privacy.html`) tarih bilgisiyle paylaşılır.

---

## Part 2 — English Privacy Policy (Google Play Store)

### 1. Overview: 100% Local-First Architecture

Vardenk (formerly BütçePro) is a local-first personal and small-business finance application designed to keep all financial records exclusively on your own device.

- Vardenk operates **no central backend servers**, **no user account system**, **no advertisements**, and **no analytics or tracking SDKs**.
- All core budgeting, first-time setup (`#onboardingModal`), transaction ledger, `.csv`/`.xlsx` statement import, full-text search, multi-year analytics, installment, investment, and reporting tools function 100% offline.

### 2. Data Stored Locally on Your Device, Local SQLite & Anti-Deletion Vault

Vardenk stores data locally in your device storage only (internal storage keys retain the `butcepro_*` prefix so upgrades from earlier BütçePro versions preserve all records with zero data loss):

- **Financial Ledger Cache (`butcepro_state_v4`):** Optional display name/currency/starter account set in the setup wizard, Personal and Business profiles, along with all transactions, categories, budgets, cards, installments, credit/receivable ledger (`personalDebts`), recurring bills, investments, goals, wishlist items, custom merchant rules, and appearance settings stored in on-device `localStorage`.
- **Salted `PBKDF2-SHA256` PIN Hash (`butcepro_pin_hash_v1`):** When PIN lock is enabled, PINs are never persisted in plaintext; they are hashed locally with a random salt (`PBKDF2-SHA256`, `100000` iterations) with progressive lockout after `5` failed attempts and current-PIN verification before disabling.
- **On-Device Native `SQLite` Database (`vardenk_ledger.db`):** Stored locally under `%APPDATA%\butcepro-mobile\vardenk_ledger.db` on Windows (`node:sqlite` WAL + FTS5, profile-scoped incremental sync) and in Android's app-private database directory (`SQLiteOpenHelper` WAL + FTS4, profile-scoped incremental sync). Transactions, `meta` state, `snapshots`, and Turkish-folded full-text search indexes (`transactions_fts`) remain **strictly on-device** and are never sent to external servers.
- **Durable Local Web Database (`VardenkLocalDB` — `vardenk_db_v1` IndexedDB):** Stores full state (`meta`), indexed transactions (`transactions`), up to `20` local snapshots (`snapshots`), and compressed local receipt photos (`receipt_blobs`) with `navigator.storage.persist()` durability completely on-device. Receipt blobs are pruned when transactions are deleted and are never uploaded to GitHub Gist JSON backups.
- **Three-Layer Local Backup Vault (`Documents/Vardenk-Yedekler` & `Downloads/Vardenk-Yedekler`):**
  - **Windows Desktop:** Atomically writes `vardenk-latest.json`, up to `14` daily backups, and up to `5` pre-reset safety backups to your own `Documents/Vardenk-Yedekler` folder.
  - **Android Device:** Stores internal backups under app-private `filesDir/vardenk-vault` and, on Android 10+ (API 29+), writes permission-free JSON backups via `MediaStore.Downloads` into `Downloads/Vardenk-Yedekler` so your financial records survive accidental app uninstallation without requesting storage permissions.
  - **Zero Tokens, PINs, or Credentials in `vardenk_ledger.db` or Vault Files:** Before writing state into `vardenk_ledger.db` (`SQLite`), cloud sync payloads, or any vault folder (`Documents/Vardenk-Yedekler`, `Downloads/Vardenk-Yedekler`, `vardenk-vault`), fields such as `token`, `githubToken`, `syncToken`, `syncConfig`, `pinCode`, `pinSalt`, `pinIter`, `passphrase`, `e2eePassphrase`, `recoveryKey`, `relayKey`, `syncKey`, and `relayToken` are **deeply and strictly stripped**. No GitHub tokens, Relay keys, passwords, recovery keys, or PIN credentials are ever saved in `vardenk_ledger.db` or vault folders.
- **Portable Password-Protected `.vardenk` File Backup (`VardenkPortableBackup`):** You can export and transfer your ledger between devices completely offline as an `AES-256-GCM` encrypted `.vardenk` file protected by a password you choose (`#vardenkFileModal`: Merge / Overwrite with Undo). The file stays under your direct control.
- **OS-Encrypted Secret Storage & Optional Sync Configuration (`safeStorage` / Android KeyStore / `butcepro_cloud_sync_v1`):** If you choose to link your own GitHub Gist or a Zero-Knowledge Cloud Relay (`vardenk-relay`) for multi-device sync, your personal access token (`sync_github_token`), Relay key, and E2EE passphrase are stored using Electron `safeStorage` (`vardenk-secrets.enc.json`) on Windows or Android KeyStore (`AES/GCM/NoPadding`) on Android (with local fallback in web mode).
- **Android On-Device Helpers (Android app only):**
  - `butcepro_notif_queue.db`: Temporary local SQLite queue holding parsed bank alerts until imported into the app UI, then pruned automatically.
  - `butcepro_widget_prefs`: SharedPreferences storing summary numbers shown on the `4x2` and `2x1` home screen widgets.
- **On-Device Diagnostics & Optional Anonymous Diagnostics Bundle (`butcepro_last_error_v1`, `butcepro_corrupt_backup_v1`, `buildAnonymousDiagnostics`):** Compact local-only recovery records prevent data loss on unexpected parse or runtime errors. If you manually click `Anonim Tanılama Kopyala` (`#copyDiagBundleBtn`) for troubleshooting, Vardenk generates a clipboard-only technical summary (app version, platform, counts, storage engine) containing **zero** transaction descriptions, amounts, notes, tokens, or PINs; nothing is ever sent automatically.

To protect financial privacy on Android, `android:allowBackup="false"` is enforced together with explicit `backup_rules.xml` and `data_extraction_rules.xml` exclusions for shared preferences, databases (including `vardenk_ledger.db` and `butcepro_notif_queue.db`), local files, and WebView storage.

### 3. App Permissions and How They Are Used

- **No External Storage Permissions Required (`vardenk_ledger.db` + `vardenk_db_v1` + `Downloads/Vardenk-Yedekler`):** Android's `vardenk_ledger.db` (`SQLiteOpenHelper` + `FTS4`) uses only app-private database storage, and on Android 10+ (API 29+) writing and reading Vardenk's own recovery backups under `Downloads/Vardenk-Yedekler` uses Android's scoped `MediaStore.Downloads` API. Vardenk does **not** request `WRITE_EXTERNAL_STORAGE`, `READ_EXTERNAL_STORAGE`, or `MANAGE_EXTERNAL_STORAGE`, and cannot read unrelated user files.
- **Share-Sheet Receiver (`ACTION_SEND`, user-initiated):** When you explicitly share a banking receipt text, image, or file metadata to Vardenk from another app, the shared content is parsed strictly on-device to prefill the transaction form (and local receipt preview for images) and is never sent to external servers.
- **Camera (`android.permission.CAMERA`, optional):** Used exclusively on-device when you scan a local `BP-SYNC` / `VDK-RELAY` device-pairing QR code or attach a receipt photo to your own transaction. Receipt photos stay strictly in on-device `receipt_blobs` storage; no camera frames or photos are uploaded to external servers.
- **Notification Access (`BIND_NOTIFICATION_LISTENER_SERVICE`, optional, `full` Play Store build only):** Disabled by default and activated only if you explicitly grant access in Android System Settings. Used strictly on-device to parse transaction amounts, merchants, and bank names from supported banking/fintech notifications (omitted from the direct-install `standard` APK).
  - One-time passcodes/OTPs (`doğrulama kodu`, `tek kullanımlık`, `onay kodu`, `şifre`, `otp`), grouped notification summaries (`FLAG_GROUP_SUMMARY`), and ongoing persistent notifications (`FLAG_ONGOING_EVENT`) are strictly ignored.
  - Raw notification contents are never transmitted to developer servers or third parties.
- **Biometric Authentication (`USE_BIOMETRIC`, optional):** Invokes Android's standard `BiometricPrompt` when you enable a PIN lock. Biometric credentials stay inside Android OS hardware security and are never accessible to Vardenk.
- **Network (`INTERNET`, `ACCESS_NETWORK_STATE`):** Cleartext HTTP traffic is disabled (`cleartextTrafficPermitted="false"`). Network access is used strictly over HTTPS (or your own private Wi-Fi LAN during user-initiated LAN Sync) only for the optional features below.

### 4. Optional Network Connections

When online, Vardenk may make network requests only for:

1. **Optional Zero-Knowledge Cloud Relay (`vardenk-relay` / `cloud-relay/`):** If you explicitly pair a self-hosted or optional Relay vault (`VDK-RELAY:`), your device encrypts the entire ledger locally (`vardenk-e2ee-v1`, `AES-256-GCM`) before upload. The Relay server **strictly rejects any unencrypted plaintext payload with `HTTP 422 PLAIN_TEXT_FORBIDDEN`**, stores only opaque ciphertext alongside a salted hash of your `syncKey`, requires zero email/account signup, and cannot read your financial records.
2. **Optional Same-Wi-Fi Direct LAN Sync (`lan-direct` / `scripts/pc-server.mjs`):** When you manually start a desktop LAN pairing session (`POST /api/lan-sync/start`, loopback-only), a temporary 6-digit PIN (15-minute TTL, locked after 5 failed attempts with `HTTP 429`) allows direct device-to-device transfer over your private local Wi-Fi (`/api/lan-sync/exchange`) in volatile memory only, with **zero internet traffic**.
3. **User-Owned GitHub Gist Sync (`api.github.com`) & Optional Zero-Knowledge E2EE (`vardenk-e2ee-v1`):** Optional multi-device synchronization connects directly from your device to your own Secret GitHub Gist (`butcepro-data.json`, `inbox-*.txt`, and daily snapshot `vardenk-backup-daily.json`) using your own `gist`-scoped Personal Access Token stored locally on your devices. When optional Zero-Knowledge E2EE is enabled, payloads are encrypted on-device with a random `256-bit` DEK wrapped by both your passphrase and your `VDK-...` recovery key (`PBKDF2-SHA256` + `AES-256-GCM`); Android background sync strictly blocks plaintext uploads whenever E2EE is active.
4. **Anonymous Public Market Feeds:** Read-only public price requests for currencies, gold, and crypto (`data-api.binance.vision`, `api.frankfurter.dev`, `api.coingecko.com`, `api.gold-api.com`, `open.er-api.com`, `cdn.jsdelivr.net`). Zero user identifiers or personal financial data are included.
5. **Optional Icons & Wishlist Product Lookup:** When online, brand favicons may load from `www.google.com/s2/favicons` (skipped offline in favor of built-in inline SVGs). Only when you explicitly search or paste a product link in Wishlist, the query/URL is sent to `wikipedia.org`, `wikimedia.org`, `openfoodfacts.org`, or `api.microlink.io` to fetch public product metadata/thumbnails.

### 5. Data Export, Retention, and Deletion

- **Export Anytime:** Use `Ayarlar & Aktarım` to download JSON backups (`JSON Yedek İndir`), export password-protected `.vardenk` files, export formula-safe CSV, copy raw JSON, or export the 8-sheet workbook from `Excel Tabloları`.
- **Delete On-Device Data:** Tap `Tüm Verileri Temizle (Sıfırdan Başla)` in `Ayarlar & Aktarım` to clear active ledger records and local `receipt_blobs` (a local `pre-reset` safety copy is captured first to prevent accidental loss). To remove every local trace permanently, clear app storage / uninstall Vardenk, clear browser `IndexedDB` (`vardenk_db_v1`), and optionally delete the `Downloads/Vardenk-Yedekler` (Android) or `Documents/Vardenk-Yedekler` and `%APPDATA%\butcepro-mobile\vardenk_ledger.db` (Windows) files via your file manager.
- **Delete Optional Cloud Sync Data:** Tap `Bağlantıyı Kes` in `Ayarlar & Aktarım` to remove local sync tokens/keys from OS secure storage/localStorage. For Relay vaults, delete the vault via `DELETE /v1/vaults/:vaultId`; for GitHub Gist, delete the Secret Gist (`butcepro-data.json` / `vardenk-backup-daily.json`) from `https://gist.github.com/` and revoke your Personal Access Token in your GitHub account settings.

### 6. Contact

For privacy questions, KVKK/GDPR data inquiries, or security disclosures, contact: `destek@vardenk.app` (see also `SECURITY.md`, `SUPPORT.md`, and the in-app Terms & Responsibility modal `#termsModal`).
