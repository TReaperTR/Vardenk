# Vardenk — Windows Winget Yayın Kiti (`Vardenk.Vardenk`)

Bu klasör, Vardenk Windows kurulum paketinin (`Vardenk-Setup-8.0.0.exe`)
Microsoft Windows Package Manager (`winget`) topluluk deposuna
(`microsoft/winget-pkgs`) gönderilmesi için hazırlanmış Manifest `1.6.0`
şablonlarını içerir.

## Dosyalar

- `Vardenk.Vardenk.yaml` — Paket sürüm bildirimi (`8.0.0`, `DefaultLocale: tr-TR`)
- `Vardenk.Vardenk.installer.yaml` — NSIS kullanıcı kapsamlı (`Scope: user`, `/S`) `x64` kurulum tanımı
- `Vardenk.Vardenk.locale.tr-TR.yaml` — Türkçe paket açıklaması, sürüm notu, gizlilik/destek bağlantıları (`destek@vardenk.app`) ve etiketler

> Windows 11 Akıllı Uygulama Denetimi (Smart App Control) ve `$0` ücretsiz
> Microsoft Store `.appx`/MSIX veya ticari imzalama yolları için bkz.
> [docs/WINDOWS_SECURITY_AND_SIGNING.md](../../docs/WINDOWS_SECURITY_AND_SIGNING.md).

## Yayın Adımları (`SHA-256` Doldurma ve `winget-pkgs` PR)

1. `v8.0.0` GitHub Release yayınlandığında `dist/SHA256SUMS.txt` (veya
   `dist/desktop/SHA256SUMS.txt`) içindeki `Vardenk-Setup-8.0.0.exe` satırından
   64 karakterlik `SHA-256` özetini alın:
   ```powershell
   (Get-FileHash .\dist\desktop\Vardenk-Setup-8.0.0.exe -Algorithm SHA256).Hash
   ```
2. `packaging/winget/Vardenk.Vardenk.installer.yaml` içindeki `InstallerSha256`
   değerini (yer tutucuyu veya önceki sürüm özetini) bu büyük harfli 64
   karakterlik hex değerle güncelleyin.
3. Manifesti yerel `winget` aracıyla doğrulayın ve test kurulumu yapın:
   ```powershell
   winget validate --manifest .\packaging\winget
   winget settings --enable LocalManifestFiles
   winget install --manifest .\packaging\winget
   ```
4. `microsoft/winget-pkgs` deposunu çatallayıp (fork) bu üç `.yaml` dosyasını
   şu yola kopyalayın ve Pull Request açın:
   ```text
   manifests/v/Vardenk/Vardenk/8.0.0/
     Vardenk.Vardenk.yaml
     Vardenk.Vardenk.installer.yaml
     Vardenk.Vardenk.locale.tr-TR.yaml
   ```
5. PR birleştirildikten sonra tüm Windows 10/11 kullanıcıları tek komutla kurulum
   yapabilir:
   ```powershell
   winget install Vardenk.Vardenk
   ```
