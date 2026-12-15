# Vardenk'e Katkıda Bulunma Rehberi (Contributing)

Vardenk'in geliştirilmesine zaman ayırdığınız için teşekkür ederiz. Bu rehber
yerel geliştirme ortamını, tek kaynak mimari kurallarını ve zorunlu doğrulama
kapılarını özetler.

English and Turkish bug reports are welcome. Reproduce bugs in a clean profile using made-up amounts. Never attach financial statements, receipts, personal directories, credentials or backup files. Use [private security reports](https://github.com/TReaperTR/Vardenk/security/advisories/new) for confidential issues.

---

## 1. Hızlı Geliştirici Kurulumu

### Gereksinimler

- **Node.js 24+** (`node:sqlite` yerleşik modülü dahildir) ve **npm**
- Windows `.exe` paketleme için Windows 10/11 (macOS/Linux hedefleri için
  ilgili işletim sistemi)
- Android APK/AAB ve JVM birim testleri için **JDK 21** + **Android SDK 35**

### Projeyi Yerelde Çalıştırma

```bash
git clone https://github.com/TReaperTR/Vardenk.git
cd Vardenk
npm ci

# Tek kaynaktan derleme zamanı CSS ve www/ paketini üret
npm run sync:web

# Masaüstü Electron penceresini aç
npm run pc

# Herkese açık web sitesi ve /app/ PWA portalını derle (dist/public-site/)
npm run build:site

# İsteğe bağlı: Sıfır-Bilgi Cloud Relay sunucusunu yerelde başlat (127.0.0.1:8787)
npm run relay:start
```

---

## 2. Mimari ve Değişmez Kurallar

1. **Tek Kaynak Disiplini:**
   - Uygulamanın tek ana arayüz kaynağı `kisisel_muhasebe.html` dosyasıdır.
   - Üretilmiş çıktıları (`www/`, `dist/`, `vendor/app-tailwind.css`) **asla
     elle düzenlemeyin**. Kaynakları güncelleyip `npm run sync:web` (web portalı
     için `npm run build:site`, Android için `npm run cap:sync`) çalıştırın.
   - Bu projede **React veya Java kullanılmaz**; ön yüz saf HTML5/CSS3/Vanilla
     JavaScript, Android yerel katmanı ise tamamen Kotlin'dir.
2. **Seçenek 2 — Sıfır Veri Kaybı Sözleşmesi:**
   - Görünen marka **Vardenk** olsa da mevcut kullanıcıların kurulu verisini,
     eşitlemesini ve yükseltme yolunu korumak için aşağıdaki kimlikler **sabit**
     tutulur: `butcepro_state_v4`, `butcepro_cloud_sync_v1`,
     `butcepro_update_conf_v1`, `butcepro_pin_hash_v1`, `BP-SYNC:`,
     `package.json` `"name": "butcepro-mobile"`, `appId: com.butcepro.desktop`,
     `applicationId: "com.butcepro.app"`, `window.ButceProDesktop`,
     `window.ButceProNativeBridge`, `app://butcepro/index.html` ve `butcepro:*`.
3. **Mat Zümrüt Banka 2026 ve Temizlik Standartları:**
   - **Sıfır Unicode emoji:** Kod, HTML, CSS, Kotlin, XML ve belgelerde ham
     Unicode emoji kullanılmaz; simgeler tek renkli satır içi `<svg>` veya
     `BP_SVG_ICONS` ile çizilir.
   - **Sıfır tarayıcı diyalogu:** `alert()`, `confirm()` veya `prompt()`
     yasaktır; bildirimler `showToast(...)`, onaylar `askConfirm(...)` kullanır.
   - **Mat yüzey kuralı:** Kart arkasında parıltı/imleç izli animasyon
     eklenmez; `--mat-base`, `--mat-raised`, `--hairline` tokenları kullanılır.
     Tailwind v3 CLI uyumu için `color-mix(in oklch, ...)` yalnız `<style>` veya
     CSS dosyalarına yazılır.
   - **Çevrimdışı garanti:** Paketlenen `www/index.html` ve
     `dist/public-site/app/index.html` içinde uzak `<script src="http...">` veya
     `<link href="http...">` bulunamaz.
4. **Gizli Dosya Yasağı:**
   - `*.jks`, `*.keystore`, `certs/`, `*.pfx`, `*.p12`, `*.key`,
     `android/local.properties`, `.env*` ve kişisel GitHub tokenları asla
     sahnelenmez veya commit edilmez.

---

## 3. Zorunlu Doğrulama Kapıları

Her değişiklik sonrası ilgili doğrulamaların tamamını yeşil görmeden gönderim
yapmayın:

```bash
# 1. Web paketini ve derleme zamanı Tailwind CSS'i güncelle
npm run sync:web

# 2. Tüm sözdizimi, güvenlik, 10k SQLite, sihirbaz ve uygulama testleri
npm run qa:verify

# 3. Gerçek Chromium 390x844 + 1440x900 görsel taşma ve uyarı denetimi (32/32, warningsCount=0)
npm run qa:ui-audit

# 4. Gerçek Electron 45 E2E: kalıcılık, profil izolasyonu, ekstre, E2EE, PIN, konsol/CSP
npm run qa:e2e

# 5. Herkese açık web + PWA portalı derleme doğrulaması
npm run build:site

# 6. Android JVM birim testleri (22/22)
cd android && ./gradlew testStandardDebugUnitTest --no-daemon
```

---

## 4. Katkı Gönderme Adımları

1. Küçük ve tek amaca odaklı değişiklikler yapın; ilgisiz dosyalara dokunmayın.
2. Kullanıcıyı etkileyen değişikliklerde `CHANGELOG.md` ve ilgili `docs/`
   belgesini doğal, sade Türkçe ile güncelleyin.
3. Yukarıdaki test komutlarının çıktılarını açtığınız Issue veya Pull Request
   açıklamasına özetleyin.
4. Güvenlik açığı bulduysanız PR/Issue açmak yerine [SECURITY.md](SECURITY.md)
   dosyasındaki süreci izleyin.
