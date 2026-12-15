# Vardenk — Windows 11 Akıllı Uygulama Denetimi (Smart App Control) & Kod İmzalama Kılavuzu

**Aktif Sürüm:** `v8.0.0` (`2026-12-06`)
**Kapsam:** Windows 10/11 (`x64`) bağımsız `.exe` kurulumu, Microsoft Store `.appx`/MSIX paketi, Edge/Chrome Masaüstü PWA kurulumu ve kod imzalama tanılama hattı.

---

## 1. Windows 11'de Neden "Akıllı Uygulama Denetimi Engelledi" Hatası Çıkar?

Windows 11'in temiz kurulumlarında açık gelen **Akıllı Uygulama Denetimi (Smart App Control — SAC)**, klasik Windows Defender SmartScreen'den farklı çalışan katı bir yürütme politikasıdır:

| Özellik | Klasik SmartScreen (Mavi Ekran) | Windows 11 Akıllı Uygulama Denetimi (SAC — Koyu Engel Ekranı) |
| --- | --- | --- |
| **Görünen Uyarı** | *"Windows kişisel bilgisayarınızı korudu (Bilinmeyen yayımcı)"* | *"Akıllı Uygulama Denetimi, güvenli olmayabilecek bir uygulamayı engelledi (Yayımcısı doğrulanamadığı için ...)"* |
| **"Yine de çalıştır" Düğmesi** | **Var** (`Ek bilgi -> Yine de çalıştır`) | **YOK** (Kullanıcı tek tek dosyaya istisna veremez) |
| **Geçiş Koşulu** | Dosya itibarı biriktikçe veya kullanıcı onayıyla açılır | Yalnızca **Microsoft Güvenlik Grafı (ISG)** tarafından güvenilir bulunan veya **genel olarak güvenilen bir Sertifika Yetkilisi (CA) / Microsoft Store kök sertifikasıyla** imzalanmış ikililer geçer |
| **Öz-İmzalı Yerel Sertifika (`.pfx`)** | Tek başına itibar kazandırmaz | **ASLA GEÇEMEZ** — kendi ürettiğiniz öz-imzalı PFX sertifikaları genel CA köküne zincirlenmediği için SAC tarafından doğrudan engellenir |

> [!IMPORTANT]
> **Dürüst Teknik Not:** Vardenk açık kaynaklı ve sıfır izleyici içeren yerel
> bir finans uygulamasıdır; SAC engelinin nedeni zararlı yazılım değil, bağımsız
> `.exe` ikilisinin henüz Microsoft veya ticari CA kök sertifikasıyla
> imzalanmamış olmasıdır. Kullanıcılara asla Akıllı Uygulama Denetimi'ni
> kalıcı olarak kapatmaları veya güvenilmeyen kök sertifika yüklemeleri
> önerilmez.

---

## 2. Dört Gerçek ve Dürüst Çözüm Yolu

| Yol | Maliyet | SAC Geçişi | Kim İçin Uygun? | Gereken Adım / Süre |
| --- | --- | --- | --- | --- |
| **Yol 1 — Microsoft Store Bireysel Hesap (`.appx` / MSIX)** *(Önerilen Kalıcı Çözüm)* | **$0 (Ücretsiz)** | **Tam Geçiş (Sıfır Engel)** | Tüm Windows 10/11 son kullanıcıları | Tek seferlik Partner Center kaydı + `npm run pc:msix` yüklemesi (~1–3 gün mağaza onayı) |
| **Yol 2 — SignPath Foundation (Açık Kaynak)** | **$0 (Ücretsiz)** | **Tam Geçiş (Genel CA)** | OSI lisanslı (`MIT`) halka açık depolar | Başvuru + CI derleme kanıtı entegrasyonu (~1–2 hafta onay) |
| **Yol 3 — Bağımsız `.exe` İçin Ticari CA OV/EV veya Microsoft Azure Artifact Signing** | **Ücretli** (aylık / yıllık) | **Tam Geçiş** | Doğrudan GitHub Releases / Winget `.exe` dağıtımı | Sertifika veya Azure hesabı + CI gizli değişkenleri |
| **Yol 4 — Edge / Chrome Masaüstü Uygulaması (`./app/` PWA) + WDSI İtirazı** | **$0 (Ücretsiz)** | **Anında Sıfır Engel (10 sn)** | Bugün hiç beklemeden kurmak isteyen kullanıcılar | Tarayıcıdan `./app/` -> **Uygulamayı Yükle** (tam çevrimdışı) |

---

### Yol 1 (ÜCRETSİZ $0 — Önerilen Kalıcı Çözüm): Microsoft Store `.appx` / MSIX

Microsoft Store, bireysel geliştiriciler için ücretsiz kayıt (`$0`) açtıktan
sonra mağazaya yüklenen `.appx`/MSIX paketlerini **Microsoft'un kendi güvenilen
kök sertifikasıyla otomatik olarak imzalar**. Bu sayede hem Windows 11 Akıllı
Uygulama Denetimi (SAC) hem de SmartScreen sıfır uyarı ile geçilir.

#### Adım Adım Yayın Süreci

1. **Ücretsiz Bireysel Geliştirici Hesabı Açın:**
   [https://storedeveloper.microsoft.com](https://storedeveloper.microsoft.com)
   üzerinden bireysel geliştirici kaydınızı `$0` ücretle tamamlayın.
2. **Uygulama Adını Ayırtın:**
   Microsoft Partner Center -> **Apps and games -> New product** bölümünden
   `Vardenk` adını ayırtın ve **Product Identity** ekranındaki üç değeri alın:
   - `Package/Identity/Name` -> `MSIX_IDENTITY_NAME`
   - `Package/Identity/Publisher` (`CN=...`) -> `MSIX_PUBLISHER`
   - `Package/Properties/PublisherDisplayName` -> `MSIX_PUBLISHER_DISPLAY_NAME`
3. **Mağaza Görsellerini ve `.appx` Paketini Üretin:**
   Depoda tam otomatik, sıfır dış paketli Store derleme hattı hazırdır:
   - `scripts/generate-store-assets.mjs` (`npm run pc:store-assets`): Taslak 1
     Zümrüt Denge ikonlarını `build/appx/` (`StoreLogo.png` `50x50`,
     `Square44x44Logo.png` `44x44`, `Square150x150Logo.png` `150x150`,
     `Wide310x150Logo.png` `310x150`) altına üretir.
   - `electron-builder.store.yml`: Seçenek 2 `appId: com.butcepro.desktop` ve
     `app.asar < 5 MB` temizliğini koruyarak `dist/store/Vardenk-Store-8.0.0-x64.appx`
     paketini tanımlar (`build/appx/` dosyaları `app.asar` içine şişirme
     yapmaz).
   - `scripts/build-msix.mjs` (`npm run pc:msix`): `MSIX_IDENTITY_NAME`,
     `MSIX_PUBLISHER`, `MSIX_PUBLISHER_DISPLAY_NAME` değişkenlerini okur
     (tanımlı değilse yerel önizleme için `Vardenk.Vardenk` / `CN=Vardenk` /
     `Vardenk` kullanır), `.appx` üretir, `verifyCleanDesktopBundle` ile
     `app.asar < 5 MB` denetler ve `dist/store/SHA256SUMS.txt` dosyasını yazar.
   ```powershell
   npm run pc:store-assets
   npm run pc:msix
   ```
4. **GitHub Actions Otomasyonu (`.github/workflows/windows-msix.yml`):**
   GitHub deposunda `MSIX_IDENTITY_NAME`, `MSIX_PUBLISHER` ve
   `MSIX_PUBLISHER_DISPLAY_NAME` gizli değişkenlerini tanımlayıp
   **Windows Store MSIX** iş akışını (`workflow_dispatch` veya sürüm etiketi)
   tetiklediğinizde `vardenk-windows-store-appx` artefaktı otomatik üretilir.
5. **Partner Center'a Yükleyin:**
   Üretilen `Vardenk-Store-8.0.0-x64.appx` dosyasını Partner Center'a yükleyin.
   Sertifikasyon onaylandığında Microsoft paketi kendi kök sertifikasıyla
   imzalayıp Microsoft Store'da yayınlar; Windows 11 SAC engeli kalıcı olarak
   ortadan kalkar.

---

### Yol 2 (Açık Kaynak $0): SignPath Foundation

Açık kaynaklı (`MIT` veya başka OSI onaylı lisans) projeler, bağımsız `.exe`
kurulum dosyalarını ücretsiz olarak genel güvenilen bir CA sertifikasıyla
imzalamak için **SignPath Foundation** programına başvurabilir:

- **Gereksinimler:** Halka açık depo, onaylı OSI açık kaynak lisansı,
  tekrarlanabilir CI derleme hattı (`.github/workflows/windows-exe.yml`) ve
  açık güvenlik/gizlilik politikası (`SECURITY.md`, `docs/PRIVACY_POLICY.md`).
- **Sonuç:** Onay sonrası GitHub Actions üzerinden üretilen `Vardenk-Setup-*.exe`
  ikilileri genel CA zinciriyle imzalanır ve hem SmartScreen hem Windows 11 SAC
  denetiminden geçer.

---

### Yol 3 (Bağımsız `.exe` İçin): Ticari CA OV/EV Sertifikası veya Microsoft Azure Artifact Signing

Doğrudan GitHub Releases ve `winget` üzerinden dağıtılan bağımsız `.exe`
dosyalarının (`Vardenk-Setup-8.0.0.exe`, `Vardenk-8.0.0-Portable.exe`) SAC ve
SmartScreen uyarısız açılması için iki kurumsal/ücretli imzalama yolu
desteklenir:

1. **Microsoft Azure Artifact Signing (eski adıyla Trusted Signing):**
   - `scripts/sign-windows.mjs` içindeki `resolveArtifactSigningConfig()` ve
     `.github/workflows/windows-exe.yml` aşağıdaki gizli değişkenleri destekler:
     - `AZURE_SIGN_ENDPOINT`
     - `AZURE_SIGN_ACCOUNT`
     - `AZURE_SIGN_CERT_PROFILE`
   - Kısa ömürlü Microsoft köklü sertifikalarla bulut tabanlı kimlik doğrulamalı
     imzalama sağlar; donanım USB token gerekmez ve Windows 11 SAC ile
     doğrudan uyumludur.
2. **Ticari CA OV / EV Code Signing Sertifikası (`.pfx`):**
   - DigiCert, Sectigo, GlobalSign veya SSL.com gibi genel güvenilen CA'dan
     alınan sertifika GitHub Secrets (`WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`)
     olarak tanımlanır.
   - `scripts/sign-windows.mjs` HTTPS zaman damgası
     (`https://timestamp.digicert.com`) ve `--strict` fail-closed denetimiyle
     ikiliyi imzalar; `electron-builder.yml` üzerinde `requestedExecutionLevel:
     asInvoker` ve `deleteAppDataOnUninstall: false` korunur.

---

### Yol 4 (Hemen Bugün / Beklemeden): Edge / Chrome Masaüstü Uygulaması (PWA) & WDSI İtirazı

1. **10 Saniyede Sıfır Engelli Masaüstü Kurulumu (Son Kullanıcılar İçin):**
   - Windows 11'de Microsoft Edge veya Google Chrome ile
     [https://treapertr.github.io/Vardenk/app/](https://treapertr.github.io/Vardenk/app/)
     adresini açın.
   - Adres çubuğunun sağındaki **Uygulamayı Yükle** simgesine (veya uygulama
     içindeki **Masaüstüne Kur** şeridine) tıklayın.
   - Vardenk Başlat Menüsü ve masaüstüne bağımsız pencere olarak kurulur,
     Service Worker (`butcepro-shell-v8.0.0`) ve `VardenkLocalDB` (`IndexedDB`)
     ile **yüzde 100 çevrimdışı** çalışır ve hiçbir Windows 11 SAC engeline
     takılmaz.
2. **Bağımsız `.exe` İçin Microsoft Security Intelligence Dosya İtirazı (WDSI):**
   - Ticari sertifika yoksa veya yeni sürüm ilk kez indirilirken yanlış pozitif
     uyarı alınıyorsa sürüm ikilisi geliştirici tarafından
     [https://www.microsoft.com/en-us/wdsi/filesubmission](https://www.microsoft.com/en-us/wdsi/filesubmission)
     üzerinden ("Software developer" seçeneğiyle) incelemeye gönderilebilir.
   - Kullanıcılar indirdikleri her kurulum dosyasının bütünlüğünü GitHub
     Releases sayfasındaki `SHA256SUMS.txt` ile PowerShell'de doğrulayabilir:
     ```powershell
     Get-FileHash .\Vardenk-Setup-8.0.0.exe -Algorithm SHA256
     ```

---

## 3. Geliştirici Tanılama Komutları

İkilinin Windows 11 Akıllı Uygulama Denetimi'nden geçmeye hazır olup olmadığını
yerel olarak dürüstçe denetlemek için:

```powershell
# Sertifika yapılandırma durumunu salt okunur denetle (kök sertifika yüklemez)
npm run pc:cert:status

# Paketlenen .exe dosyasının Smart App Control hazırlığını denetle
node scripts/sign-windows.mjs --diagnose dist/desktop/Vardenk-Setup-8.0.0.exe
```

`diagnoseSmartAppControlReadiness(filePath)` işlevi imzasız veya öz-imzalı bir
ikilide dürüstçe `passesSmartAppControl: false` döndürerek Microsoft Store
`.appx` (`npm run pc:msix`), Azure Artifact Signing (`AZURE_SIGN_*`) veya
ticari CA EV/OV sertifikası gereksinimini açıkça raporlar.

---

## İlgili Belgeler

- [Herkese Açık Yayın & Ölçek Mimarisi](PUBLIC_LAUNCH_ARCHITECTURE.md)
- [Windows Winget Yayın Kiti](../packaging/winget/README.md)
- [Güvenlik Politikası](../SECURITY.md)
- [Yardım ve Destek Rehberi](../SUPPORT.md)
