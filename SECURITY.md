# Güvenlik Politikası (Security Policy)

## Desteklenen Sürümler

| Sürüm | Güvenlik Desteği |
| --- | --- |
| `8.0.x` | Aktif olarak desteklenmektedir |
| `< 8.0.0` | Lütfen en güncel sürüme yükseltin |

---

## Güvenlik Açığı Bildirimi

Vardenk içinde bir güvenlik açığı, şifreleme hatası, gizli bilgi sızıntısı veya
izin ihlali keşfettiyseniz lütfen herkese açık bir GitHub Issue **açmayın**.

[GitHub üzerinden özel güvenlik bildirimi gönderin](https://github.com/TReaperTR/Vardenk/security/advisories/new). Sorunu hayali verilerle açıklayın. Gerçek hesap bilgileri, ekstreler ve yedekler paylaşmayın.

Please use [GitHub private reporting](https://github.com/TReaperTR/Vardenk/security/advisories/new) with fictional data. Never attach real statements, backups or credentials.

### Bildiriminize Neleri Eklemelisiniz?

- Etkilenen sürüm (ör. `v8.0.0`) ve platform (Windows `.exe`, Android APK/AAB,
  Web/PWA veya `cloud-relay/`).
- Yeniden üretim adımları veya kavram kanıtı (PoC) — **asla gerçek kişisel
  finans verisi, token veya parola eklemeyin**.
- Olası etki özeti ve varsa çözüm öneriniz.

### Yanıt Hedefi

- İlk alındı teyidi: En geç **72 saat** içinde.
- Değerlendirme ve onarım planı: Kritik açıklar için en geç **7 gün** içinde.
- Düzeltme yayınlandıktan sonra bildiren kişinin onayıyla sürüm notlarında
  teşekkür paylaşılır.

---

## Güvenlik Mimarisi ve Kapsam

Vardenk yüzde 100 yerel öncelikli (local-first) ve sıfır telemetrili tasarlanır:

1. **Sıfır-Bilgi Uçtan Uca Şifreleme (`vardenk-e2ee-v1`):**
   - İstemci tarafında Web Crypto API (`PBKDF2-SHA256` + `AES-256-GCM`) ile
     rastgele `256-bit` veri anahtarı (DEK) üretilir ve hem kullanıcı parolası
     hem de çalışan `VDK-...` kurtarma anahtarıyla sarılır.
   - `cloud-relay/` sunucusu düz metin JSON yüklerini `HTTP 422
     PLAIN_TEXT_FORBIDDEN` ile reddeder; yalnızca `vardenk-e2ee-v1` şifreli
     zarfını ve tuzlu `SHA-256` erişim özetini saklar.
2. **PIN Kilidi ve İşletim Sistemi Anahtar Kasası:**
   - Uygulama PIN'i `PBKDF2-SHA256` (`100000` iterasyon, rastgele tuz, `5`
     hatalı denemede artan bekleme, kapatma öncesi mevcut PIN doğrulaması) ile
     korunur (`butcepro_pin_hash_v1`).
   - Erişim belirteçleri ve E2EE parolaları Windows'ta Electron async
     `safeStorage`, Android'de kurtarmalı Android KeyStore (`AES/GCM/NoPadding`)
     üzerinde tutulur.
3. **Derin Sır İzolasyonu (`vardenk_ledger.db`, Yedek Kasası, `.vardenk`):**
   - Veritabanına, yerel yedek kasalarına (`Documents/Vardenk-Yedekler`,
     `Downloads/Vardenk-Yedekler`), `.vardenk` dosyasına ve bulut yedeklerine
     yazılmadan önce `token`, `githubToken`, `syncToken`, `syncConfig`,
     `pinCode`, `pinSalt`, `pinIter`, `passphrase`, `e2eePassphrase`,
     `recoveryKey`, `relayKey`, `syncKey` ve `relayToken` alanları derinlemesine
     temizlenir.
4. **Aynı Wi-Fi LAN Eşitleme Koruması (`scripts/pc-server.mjs`):**
   - Oturum başlatma yalnızca yerel loopback (`127.0.0.1` / `::1`) üzerinden
     yapılabilir; veri değişimi yalnız özel yerel ağ (LAN) adreslerinden, 6
     haneli tek kullanımlık PIN ile sabit zamanlı karşılaştırma ve `5` denemede
     `429` kilitlemesi altında gerçekleştirilir.
5. **Masaüstü ve Android Dağıtım Güvenliği:**
   - Electron `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`,
     sıkı CSP ve fail-closed `SHA-256` (`SHA256SUMS.txt`) + PE `'MZ'`
     doğrulamalı güncelleyici uygular.
   - Android `standard` APK her derlemede `aapt2` manifest ve `classes*.dex`
     güvenlik kapısından geçer (`allowBackup="false"`, `cleartextTrafficPermitted="false"`,
     sıfır harici depolama izni).
