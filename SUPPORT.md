# Vardenk Yardım ve Destek Rehberi (Support)

Vardenk günlük kayıtları cihazda tutar. İsteğe bağlı eşitleme ve çevrimiçi fiyat sorguları ağ erişimi kullanabilir. Destek isterken hayali tutarlarla örnek verin. Gerçek ekstre, yedek ya da kişisel bilgi yüklemeyin.

---

## 1. Destek Kanalları

- **Kurulum ve kullanım** için [başlangıç rehberini](README.md) inceleyin.
- **Hata Bildirimi ve Özellik Önerisi:** [GitHub Issues](https://github.com/TReaperTR/Vardenk/issues)
- **Doğrudan E-posta (Destek ve Gizlilik):** `destek@vardenk.app`
- **Güvenlik Açığı Bildirimi:** Lütfen herkese açık Issue açmayın; [SECURITY.md](SECURITY.md) adımlarını izleyin.

---

## 2. Sık Sorulan Konular ve Hızlı Çözümler

### E2EE Parolamı Unuttum (`VDK-...` Kurtarma Anahtarı)

Sıfır-Bilgi E2EE (`vardenk-e2ee-v1`) açıkken verilerinizin şifresini geliştirici
dahi çözemez. Parolanızı unuttuysanız:

1. **Ayarlar & Aktarım -> Eşitleme** altındaki **Sıfır-Bilgi Bulut Şifreleme**
   kartını açın.
2. **Kurtarma Anahtarıyla Aç / Parola Sıfırla** bölümüne kurulum sırasında
   sakladığınız `VDK-...` kurtarma anahtarını girin.
3. Yeni bir parola belirleyip kaydedin; yerel ve şifreli uzak kasanız yeni
   parolayla yeniden sarılır.

> Hem parolanızı hem `VDK-...` kurtarma anahtarınızı birlikte kaybettiyseniz
> buluttaki şifreli kopya açılamaz; ancak cihazınızdaki yerel verilerle
> (`Belgelerim/Vardenk-Yedekler` veya `İndirilenler/Vardenk-Yedekler`) yeni bir
> şifreli kasa oluşturabilirsiniz.

### Verilerimi Başka Bir Cihaza Nasıl Taşırım? (`.vardenk` Şifreli Dosya)

İnternet veya bulut hesabı olmadan cihaz değiştirmek için:

1. Eski cihazda **Ayarlar & Aktarım -> Veri & Yedek** (veya **Eşitleme**)
   bölümünden **Şifreli Yedek İndir (`.vardenk`)** düğmesine tıklayın ve güçlü
   bir dosya parolası belirleyin.
2. Oluşan `.vardenk` dosyasını USB, AirDrop, e-posta veya kendi sürücünüzle yeni
   cihaza aktarın.
3. Yeni cihazda **Şifreli Dosya Yükle (`.vardenk`)** ile dosyayı seçin, parolayı
   girin ve **Birleştir** (mevcut kayıtları korur) veya **Üzerine Yaz**
   seçeneğini onaylayın.

### Aynı Wi-Fi Ağında PC ve Telefonu Doğrudan Eşitleme (LAN Sync)

1. Bilgisayarınızda Vardenk sunucusunu veya yerel ağ paylaşımını başlatın ve
   **Ayarlar -> Eşitleme -> Aynı Wi-Fi (LAN)** bölümünden **Oturum Başlat**
   düğmesine tıklayarak 6 haneli tek kullanımlık PIN alın (15 dakika geçerlidir).
2. Aynı Wi-Fi ağındaki telefonunuzda yerel ağ adresini ve 6 haneli PIN'i girip
   **Şimdi Eşitle** düğmesine dokunun.
3. Verileriniz internet dışına çıkmadan iki cihaz arasında birleştirilir.

### İşletim sistemi bir kurulum dosyası hakkında uyarı verirse

Uyarıyı atlamayın. Geliştirme sürümünü denemek için [yerel kurulum](README.md) adımlarını izleyin. Yalnız güvenilir kaynaktan edindiğiniz, doğrulanmış paketleri kullanın. Bu açık kaynak sürümü uygulama mağazasına gönderilmiş bir kurulum paketi içermez.

---

## 3. Anonim Tanılama Paketi Alma

Hata bildirirken kişisel finans verilerinizi paylaşmadan teknik bilgi vermek
için:

1. Uygulamada **Ayarlar & Aktarım -> Genel** sekmesindeki **Destek & Tanılama**
   kartını (`#publicSupportCard`) açın.
2. **Anonim Tanılama Kopyala** (`#copyDiagBundleBtn`) düğmesine tıklayın.
3. Kopyalanan JSON özeti yalnızca uygulama sürümü, platform, tema, işlem adedi,
   `SQLite`/IndexedDB durumu ve son hata kodunu içerir — **asla işlem başlığı,
   tutar, hesap adı, not, token veya PIN içermez**.
4. Bu özeti GitHub hata bildirimi şablonundaki **Anonim Tanılama Paketi**
   alanına yapıştırın.
