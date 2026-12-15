# Vardenk (`v8.0.0`) — Herkese Açık Yayın Mimari ve Ölçek Planı

Bu belge **Vardenk (`v8.0.0`, Android `versionCode 27`)** ürününün kişisel
kullanım aracından herkesin güvenle indirebileceği, sıfır sunucu bağımlılığıyla
başlayıp isteğe bağlı sıfır-bilgi (Zero-Knowledge) bulut eşitlemesiyle yüz
binlerce kullanıcıya ölçeklenebilen genel dağıtım mimarisini, maliyet
projeksiyonunu, hukuki/mağaza uyum matrisini (Windows 11 Akıllı Uygulama
Denetimi & `$0` Microsoft Store `.appx`/MSIX çözümü dahil — bkz.
[WINDOWS_SECURITY_AND_SIGNING.md](WINDOWS_SECURITY_AND_SIGNING.md)) ve etik
sürdürülebilirlik seçeneklerini tanımlar.

---

## 1. Uçtan Uca Sistem Mimarisi

Vardenk tüm platformlarda (**Web / PWA `/app/`**, **Windows `.exe`**, **macOS
`.dmg` / Linux `AppImage`/`deb`** ve **Android APK / AAB**) tek bir kaynak
koddan (`kisisel_muhasebe.html -> www/`) çalışır. Veriler birincil olarak her
zaman kullanıcının kendi cihazındaki yerel katmanda (`SQLite`, `IndexedDB`,
3 katmanlı Yedek Kasası) yaşar; eşitleme kanalları tamamen isteğe bağlıdır ve
aynı `mergeStates` çakışma çözme motoruyla çalışır.

```mermaid
flowchart LR
    subgraph Clients["İstemci Yüzeyleri (Tek Kaynak: www/)"]
        WEB["Web & PWA Portalı (site/ + /app/)"]
        WIN["Windows / macOS / Linux (Electron 45)"]
        AND["Android Standard APK & Play Store AAB (Capacitor 7 + Kotlin)"]
    end

    subgraph Local["Cihaz İçi Kalıcı Katman (%100 Çevrimdışı)"]
        SQL["vardenk_ledger.db (SQLite WAL + FTS5/FTS4)"]
        IDB["VardenkLocalDB (IndexedDB + receipt_blobs)"]
        VAULT["Yerel Yedek Kasası (Documents / Downloads / filesDir)"]
        SEC["OS Anahtar Kasası (Electron safeStorage / Android KeyStore)"]
    end

    subgraph Sync["İsteğe Bağlı Eşitleme & Taşıma Kanalları (VardenkSyncAdapters)"]
        FILE["Parolalı .vardenk Dosyası (AES-256-GCM)"]
        LAN["Aynı Wi-Fi LAN Sync (pc-server.mjs 6 Haneli PIN)"]
        RELAY["Sıfır-Bilgi Cloud Relay (cloud-relay/ vardenk-e2ee-v1)"]
        GIST["Gelişmiş GitHub Secret Gist (BP-SYNC / E2EE)"]
    end

    WEB --> IDB
    WIN --> SQL
    WIN --> IDB
    WIN --> VAULT
    WIN --> SEC
    AND --> SQL
    AND --> IDB
    AND --> VAULT
    AND --> SEC

    Clients --> FILE
    Clients --> LAN
    Clients --> RELAY
    Clients --> GIST
```

### Temel Güvenlik Sınırları

1. **Düz Metin Yasağı (`cloud-relay/protocol.mjs`):** Herkese açık Vardenk
   Cloud Relay sunucusu yalnızca `format === "vardenk-e2ee-v1"` şifreli zarfını
   kabul eder; düz metin JSON gönderimi sunucu tarafında `HTTP 422
   PLAIN_TEXT_FORBIDDEN` ile kesin olarak reddedilir. Sunucu `syncKey` değerini
   hiçbir zaman düz metin tutmaz; yalnızca tuzlu `SHA-256` özetini sabit zamanlı
   karşılaştırmayla (`timingSafeEqual`) doğrular.
2. **Ağ İzolasyonlu LAN Eşitleme (`scripts/pc-server.mjs`):** `/api/lan-sync/start`
   yalnızca yerel loopback (`127.0.0.1` / `::1`) isteklerine izin verir;
   `/api/lan-sync/exchange` yalnız özel yerel ağ (RFC 1918 LAN IPv4 / loopback)
   üzerinden 6 haneli tek kullanımlık PIN ile çalışır (`5` hatalı denemede
   `HTTP 429` kilit) ve hiçbir sırrı diske yazmaz.
3. **Derin Sır Temizliği:** `vardenk_ledger.db`, `.vardenk` taşınabilir yedek
   dosyası, yerel kasa ve bulut yükleri yazılmadan önce `token`, `githubToken`,
   `syncToken`, `syncConfig`, `pinCode`, `pinSalt`, `pinIter`, `passphrase`,
   `e2eePassphrase`, `recoveryKey`, `relayKey`, `syncKey` ve `relayToken`
   alanları derinlemesine temizlenir.

---

## 2. Eşitleme ve Taşıma Kanalları Karşılaştırması

| Kanal | Kullanım Kolaylığı | İnternet Gereksinimi | Altyapı Maliyeti | Gizlilik ve Kontrol |
| --- | --- | --- | --- | --- |
| **Vardenk Sıfır-Bilgi Cloud Relay (`vardenk-relay`)** | Çok Kolay (`VDK-RELAY:` QR veya tek tık anonim kasa) | Çevrimiçi olduğunda (çevrimdışı kuyruklama destekli) | Çok düşük (Cloudflare Workers/KV veya küçük VPS) | Yüksek — sunucu yalnızca `vardenk-e2ee-v1` şifreli ikili yükü görür; düz metin `422` ile reddedilir |
| **Aynı Wi-Fi LAN Sync (`lan-direct`)** | Kolay (6 haneli PIN + 15 dk oturum, hesap gerekmez) | Yok (yalnızca aynı yerel Wi-Fi ağı) | Sıfır (kullanıcının kendi PC'si üzerinden) | En Yüksek — veri ev/ofis ağı dışına asla çıkmaz |
| **Parolalı `.vardenk` Dosya (`VardenkPortableBackup`)** | Çok Kolay (USB, AirDrop, e-posta veya bulut sürücüyle dosya taşıma) | Yok (tamamen çevrimdışı) | Sıfır | En Yüksek — `AES-256-GCM` parolalı dosya, sıfır üçüncü taraf sunucu |
| **GitHub Secret Gist (`github-gist`, Gelişmiş)** | Orta (kişisel GitHub PAT gerekir, mevcut `BP-SYNC:` kullanıcılarıyla tam uyumlu) | Çevrimiçi olduğunda (`800ms` / `15 sn` ETag `304`) | Sıfır (kullanıcının kendi GitHub hesabı) | Çok Yüksek — isteğe bağlı DEK + `VDK-...` kurtarma anahtarlı E2EE ile kullanıcı hesabında |

---

## 3. Ölçekleme ve Maliyet Projeksiyonu (`0` -> `500.000` Aktif Kullanıcı)

Vardenk'in statik web portalı (`site/` + `/app/`) ve istemci içi `SQLite`
mimarisi nedeniyle kullanıcıların büyük kısmı sıfır sunucu maliyetiyle çalışır.
Maliyet yalnızca isteğe bağlı **Sıfır-Bilgi Cloud Relay** kanalını kullanan
(varsayım: aktif kullanıcıların ~%25–%35'i, ortalama ~120 KB şifreli zarf,
`ETag` `304` koşullu yoklama) kitleye bağlıdır.

| Aktif Kullanıcı | Tahmini Relay Kasası | Cloudflare Pages + Workers + KV (Yaklaşık Aylık) | Kendi Node 24 + Docker VPS (Yaklaşık Aylık) | Beklenen Darboğaz ve Mimari Çözüm |
| --- | --- | --- | --- | --- |
| **0 – 1.000** | ~300 kasa (~35 MB) | **$0** (Ücretsiz katman: Pages sınırsız bant, Workers 100k istek/gün) | **$0 – $5** (Tek 1 vCPU / 1 GB RAM VPS + `node:sqlite` WAL) | Darboğaz yok; GitHub Pages + tek küçük Relay yeterlidir |
| **10.000** | ~3.000 kasa (~360 MB) | **$5 – $15** (Workers Paid $5 + düşük KV yazma/okuma) | **$6 – $12** (2 vCPU / 2 GB RAM VPS + günlük şifreli SQLite yedek) | ETag `304` yoklama aralığının `30–60 sn` tutulması KV okuma maliyetini düşük tutar |
| **100.000** | ~30.000 kasa (~3.6 GB) | **$35 – $90** (Workers + KV/R2 hibrit: büyük zarflar R2, metadata KV) | **$25 – $60** (2x uygulama düğümü + managed PostgreSQL/S3 veya NVMe VPS) | KV yazma birim maliyeti belirginleşir; >250 KB zarfları Cloudflare R2 veya S3 uyumlu nesne deposuna almak maliyeti %60+ düşürür |
| **500.000** | ~150.000 kasa (~18 GB) | **$180 – $420** (Workers + Durable Objects / R2 + CDN önbellek) | **$120 – $280** (Yük dengeleyici + bölgesel stateless Relay + PostgreSQL/S3) | Tek dosya `SQLite` yazma kilidi 50k+ eşzamanlı kasada doyuma ulaşır; `cloud-relay/` deposunun S3/R2 + PostgreSQL adaptörüne geçmesi ve IP başına kademeli hız sınırı gerekir |

> Not: Statik web sitesi (`dist/public-site/`), GitHub Releases ikili dağıtımı
> ve `.vardenk` / LAN eşitleme kullanıcı sayısından bağımsız olarak **$0**
> sunucu maliyetiyle ölçeklenir.

---

## 4. Hukuki ve Mağaza Uyum Matrisi

| Alan / Platform | Yükümlülük ve Gereksinim | Vardenk (`v8.0.0`) Durumu | Kalan Dış Adım |
| --- | --- | --- | --- |
| **KVKK (6698 Sayılı Kanun)** | Aydınlatma metni, veri sorumlusu iletişim kanalı, açık rıza ve silme hakkı | Yüzde 100 yerel öncelikli tasarım nedeniyle merkezi kişisel veri işleme yoktur; `docs/PRIVACY_POLICY.md`, `web-mobile/privacy.html`, `#privacyPolicyModal` ve `#termsModal` / `site/terms.html` uyumlu ve `destek@vardenk.app` adreslidir | Gerçek e-posta kutusu (`destek@vardenk.app`) ve alan adı yönlendirmesi |
| **GDPR (AB)** | Veri minimizasyonu, taşınabilirlik, unutulma hakkı, sıfır izleyici | Reklam/analitik/telemetri sıfırdır; JSON/CSV/ECMA-376 `.xlsx`/`.vardenk` dışa aktarma, tek tık temizleme ve `DELETE /v1/vaults/:id` hazırdır | Yalnızca isteğe bağlı yönetilen Relay açılırsa AB/TR veri barındırma bölgesi seçimi |
| **Google Play Store** | `fullRelease` imzalı `.aab`, Data Safety formu, HTTPS gizlilik URL'si, 14 gün / 12 testçi kapalı test | `versionCode 27`, `STD_MANIFEST_MATCHES=0` (`standard`), `22/22` JUnit, `fastlane/metadata/android/` (`tr-TR` + `en-US`, `changelogs/27.txt`) ve `docs/PLAY_STORE_CHECKLIST.md` hazır | Google Play Console geliştirici hesabı, yükleme anahtarı yedekleme ve 14 gün / 12 testçi kapalı test |
| **Windows Dağıtım, SmartScreen & Akıllı Uygulama Denetimi (SAC)** | Microsoft Store `.appx`/MSIX (`$0`), Authenticode / Azure Artifact Signing veya SignPath Foundation, SHA-256 doğrulama, Winget manifest | `Vardenk-Setup-8.0.0.exe`, `$0` Store `.appx` hattı (`electron-builder.store.yml`, `npm run pc:msix`, `.github/workflows/windows-msix.yml`), `scripts/sign-windows.mjs --diagnose` + `AZURE_SIGN_*`, Edge/Chrome Masaüstü PWA (`./app/`, `COOP`/`CORP`/`Strict-Transport-Security`/`form-action 'self'` & OS-duyarlı `light-dark(...)`), `packaging/winget/` (`1.6.0`) ve [WINDOWS_SECURITY_AND_SIGNING.md](WINDOWS_SECURITY_AND_SIGNING.md) hazır | Ücretsiz (`$0`) Microsoft Store Bireysel Geliştirici kaydı (`storedeveloper.microsoft.com`) -> Partner Center `.appx` yüklemesi (veya bağımsız `.exe` için SignPath / Azure Artifact Signing / ticari CA + `winget-pkgs` PR) |
| **iOS / iPadOS / macOS / Linux** | Safari PWA kurulumu, macOS `.dmg` & Linux `AppImage`/`deb` | `site/download.html` Safari "Ana Ekrana Ekle" rehberi, `web-mobile/manifest.json` 3 kısayol + `#pwaInstallBanner`, `electron-builder.yml` `mac` + `linux` hedefleri hazır | macOS notarization için ileride Apple Developer hesabı (gerekirse) |

---

## 5. Etik Sürdürülebilirlik Modeli

Vardenk reklam ağı, kullanıcı verisi satışı veya karanlık abonelik tuzakları
kullanmaz. Uzun vadeli bakım ve sunucu maliyetlerini karşılamak için üç şeffaf
seçenek değerlendirilebilir:

| Seçenek | Gelir / Kaynak Modeli | Kullanıcı Faydası | Emek / Süre ve Risk |
| --- | --- | --- | --- |
| **Seçenek A — Tamamen Ücretsiz Açık Çekirdek + Gönüllü Destek** | GitHub Sponsors / bağış; kullanıcılar kendi LAN, `.vardenk`, Gist veya kendi Docker Relay'ini kullanır | Sıfır ücret, sıfır faturalandırma yükü, maksimum topluluk güveni | Emek: Düşük (1 gün); Risk: Yüksek kullanıcı hacminde barındırılan ücretsiz Relay maliyeti artabilir |
| **Seçenek B — Açık Çekirdek + İsteğe Bağlı Yönetilen Sıfır-Bilgi Relay & Aile Paketi (Önerilen Denge)** | Çekirdek uygulama, `.vardenk`, LAN Sync ve kendi barındırılan Relay sonsuza dek ücretsiz; barındırılan yüksek kotalı yönetilen Sıfır-Bilgi Relay ve gelecekteki çok kullanıcılı Aile/Ortak Kasa senkronu düşük yıllık ücretli | Gizlilik bozulmadan sürdürülebilir bulut bütçesi ve 7/24 yedekli Relay altyapısı | Emek: Orta-Büyük (1–2 hafta ödeme/kota katmanı); Risk: Orta (fatura/vergi ve ödeme sağlayıcı uyumu gerektirir) |
| **Seçenek C — Kurumsal Esnaf Destek & Özel Şablon Paketi** | Küçük işletmeler için isteğe bağlı öncelikli destek, özel Z-Özet/muhasebe şablonları veya kendi şirket sunucusuna kurulum desteği | Bireysel kullanıcı tamamen ücretsiz kalır; esnaf ihtiyacı finansman sağlar | Emek: Orta (satış/destek operasyonu); Risk: Orta (bireysel geliştiricide destek zamanı yükü) |

> Karar ilkesi: Hangi model seçilirse seçilsin temel yerel uygulama, çevrimdışı
> `SQLite`, `.vardenk` şifreli dosya aktarımı ve kendi sunucusunda barındırılabilen
> `cloud-relay/` daima ücretsiz ve reklamsız kalır.

---

## 6. Yayına Çıkış İçin Kullanıcıya Kalan Harici Adımlar

Kod ve belge katmanı hazırdır; gerçek dünyaya açılış için yalnızca aşağıdaki
harici hesap/platform adımları kullanıcının kendisi tarafından tamamlanmalıdır:

1. **GitHub Pages Yayını:** Depo ayarlarında **Settings -> Pages -> Source:
   GitHub Actions** açıldığında `.github/workflows/deploy-web.yml` otomatik
   olarak `https://treapertr.github.io/Vardenk/` (ve `/app/`
   — Windows 11 Akıllı Uygulama Denetimi engeline takılmadan Edge/Chrome
   üzerinden anında kurulabilen masaüstü PWA) adresini yayınlar.
2. **Özel Alan Adı & Destek E-Postası (İsteğe Bağlı ama Önerilen):**
   `vardenk.app` alan adı ve `destek@vardenk.app` yönlendirmesi tanımlanıp
   `public-config.json` güncellenir.
3. **Sıfır-Bilgi Cloud Relay Yayını (İsteğe Bağlı):** Cloudflare hesabı açılıp
   `cloud-relay/wrangler.toml` içine KV `id` yazılarak `wrangler deploy`
   çalıştırılır (veya herhangi bir VPS'te `docker compose up -d` ile
   `cloud-relay/` ayağa kaldırılır); elde edilen HTTPS adresi `public-config.json`
   `cloudRelayDefaultUrl` alanına girilir.
4. **Windows 11 Akıllı Uygulama Denetimi (SAC) & SmartScreen Kaldırma (ayrıntılar: [WINDOWS_SECURITY_AND_SIGNING.md](WINDOWS_SECURITY_AND_SIGNING.md)):**
   - **Ücretsiz (`$0`) Önerilen Yol:** `storedeveloper.microsoft.com` üzerinden
     bireysel hesap açılıp `"Vardenk"` adı ayırtılır, `MSIX_IDENTITY_NAME` /
     `MSIX_PUBLISHER` / `MSIX_PUBLISHER_DISPLAY_NAME` değerleriyle `npm run pc:msix`
     veya `.github/workflows/windows-msix.yml` çalıştırılıp `.appx` Partner
     Center'a yüklenir (Microsoft paketi kendi kök sertifikasıyla imzalar -> SAC
     sıfır engel).
   - **Bağımsız `.exe` İçin Alternatif:** SignPath Foundation (`$0` açık kaynak),
     Microsoft Azure Artifact Signing (`AZURE_SIGN_*`) veya ticari CA OV/EV
     sertifikası (`WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`) tanımlanır; ardından
     `packaging/winget/` içine `v8.0.0` `SHA-256` değeri yazılıp
     `microsoft/winget-pkgs` PR'ı açılır.
5. **Google Play Console Yayın Süreci:** Geliştirici hesabı açılır,
   `dist/apk/Vardenk-release.aab` (`versionCode 27`) ile `fastlane/metadata/android/`
   metinleri (`changelogs/27.txt`) yüklenir, HTTPS gizlilik politikası adresi
   girilir ve kişisel hesap için 12 testçi / 14 gün kapalı test süreci
   tamamlanır.
