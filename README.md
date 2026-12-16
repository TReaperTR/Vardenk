[![Vardenk · Ev bütçen ayrı, dükkân kasan ayrı. Tanıtım sayfasına git.](site/media/vardenk.png)](https://treapertr.github.io/Vardenk/)

[**Örnekle dene**](https://treapertr.github.io/Vardenk/) · [Uygulama turu](https://treapertr.github.io/Vardenk/#tur) · [English guide](README.en.md) · [Test sonuçları](https://github.com/TReaperTR/Vardenk/actions/workflows/verify.yml) · [Katkı rehberi](CONTRIBUTING.md) · [MIT lisansı](LICENSE)

# Vardenk

Sabah ev için markete uğradın. Öğleden sonra dükkânda bir satış yaptın. Vardenk iki kaydı aynı cihazda ayrı tutar. Kişisel hesabında yaklaşan faturaları, işletme hesabında kasayı ve müşterilerinden alacaklarını görebilirsin.

**[450 ₺ market harcaması ve 850 ₺ nakit satışla dene.](https://treapertr.github.io/Vardenk/)** Tanıtımda yalnızca örnek tutarlar kullanılır. Kendi bilgilerini girmeden iki işlemi de geri alabilirsin.

## Telefonda üç farklı kullanım

| [Ev ekonomisi](site/media/ev.png) | [Dükkân kasası](site/media/kasa.png) | [Üniversiteli](site/media/burs.png) |
| :--- | :--- | :--- |
| [![Evde kalan 29.400 ₺ ve bekleyen faturalar](site/media/ev.png)](site/media/ev.png) | [![Nakit satış, kartlı satış, veresiye ve gün sonu](site/media/kasa.png)](site/media/kasa.png) | [![Burs gelirinden ders ekipmanına ayrılan tutar](site/media/burs.png)](site/media/burs.png) |
| Kira ve faturaları ayırınca ne kaldığını gör. | Satışı kaydet, veresiye ödemelerini izle. | Birikim hedefine küçük tutarlar ekle. |

[Altı telefon modunu karşılaştır](https://treapertr.github.io/Vardenk/#modlar) · [Kart ve taksitleri incele](site/media/masaKart.png) · [Birikimlerini takip et](site/media/masaHedef.png)

## Bilgisayarda ayın özeti

[![Vardenk aylık özetinde gelir, gider, bir önceki ayla karşılaştırma ve yaklaşan ödemeler](site/media/masa.png)](https://treapertr.github.io/Vardenk/#tur)

Uygulama ekranları Vardenk 8.0.0’ın kendi örnek kayıtlarıyla alındı. Gelir ve giderleri çevrimdışı ekleyebilir, Türkçe aramayla eski hareketleri bulabilir ve raporlarını Excel’e aktarabilirsin.

**Kayıtların cihazında tutulur.** Başlamak için banka bağlantısı veya üyelik gerekmez. Çevrimiçi fiyat sorguları, güncellemeler ve isteğe bağlı eşitleme ağ erişimi kullanabilir. Cihaz değiştirmeden veya tarayıcı verilerini temizlemeden önce bir `.vardenk` yedeği al.

## Son güncelleme: Yıllık Karşılaştırma (16 Aralık 2026)

Vardenk 8.0.0 hattına eklenen geçen yılla aynı dönem karşılaştırması ve anomali iyileştirmeleri:

- **Geçen yılla aynı dönem karşılaştırması:** Planlama > Yıllık ekranında seçili yılın geçen yıla ait verisi varsa yıllık KPI kartlarının altında kompakt bir karşılaştırma kartı (`#yearlyComparisonCard`) görünür. Geçmiş yıllarda 12 ayın tamamı, içinde bulunulan yılda seçili ayın sonuna kadar olan aylar (gelecek aylar hariç) aynı dönem olarak kıyaslanır. Gelir, Gider ve Net kartlarında bu yıl / geçen yıl / fark (TL ve %) ile tasarruf oranı farkı (puan), ayrıca en çok artan ve en çok azalan gider kategorisi tek satırda gösterilir; geçen yıl verisi yoksa kart çizilmez.
- **Anomali uyarısı iyileştirmeleri:** Sağlık anomali şeridindeki "İşlemleri Gör" eski kategori, marka, yöntem, arama ve görünmemiş filtrelerini sıfırlayıp yalnızca o ayın giderlerini gösterir. Sabit gider listesi çekirdek varsayılanlarıyla birleştirilir ve Türkçe büyük İ (ör. KİRA) doğru tanınır; anomali motoru tek bozuk işlemde tüm uyarıyı kaybetmez.
- **Yeni test:** Yıllık karşılaştırma ve anomali iyileştirmeleri otomatik testlerle doğrulanır (Test #55 sıkılaştırıldı, Test #56 eklendi); toplam kontrol sayısı 56/56'ya çıkar. Sürüm 8.0.0 olarak kalır.

## Önceki güncelleme: Akıllı Uyarılar (16 Aralık 2026)

Vardenk 8.0.0 hattına eklenen akıllı uyarılar ve sadeleştirmeler:

- **Normalin üzerinde harcama uyarısı:** Alım Kontrolü > Sağlık & Öneriler ekranında yalnızca gerçek bir sapma varsa kompakt bir uyarı şeridi görünür. Seçili ayın ilk günleri (bu aysa bugüne kadar, geçmiş aysa tüm ay) önceki 3 ayın aynı gün aralığıyla kategori bazında karşılaştırılır; kira, fatura, taksit gibi sabit giderler hariç tutulur. Bir kategoride en az 2 dolu taban ayın ortalaması (medyan) 1,6 kat aşılmış ve aradaki fark en az 1.000 TL ise en fazla 2 kategori; adı, bu ay tutarı, son aylar ortalaması ve +% oranıyla gösterilir. "İşlemleri Gör" bağlantısı ilgili işlemlere götürür; sapma yoksa hiçbir şey görünmez.
- **Sade Mod'da daha sade Birikim:** Sade Mod açıkken Birikim > Varlıklarım ekranındaki 4'lü canlı piyasa şeridi kapalı "Piyasa ayrıntıları" başlığı altında durur; varlık listesi ve toplam birikim görünür kalır. Sade Mod kapalıyken ekran eskisi gibi görünür.
- **Yeni test:** Harcama anomalisi uyarısı ve Sade Mod Birikim katlaması otomatik testlerle doğrulanır (Test #55); toplam kontrol sayısı 55/55'e çıkar. Sürüm 8.0.0 olarak kalır.

## Önceki güncelleme: Sadelik (16 Aralık 2026)

Vardenk 8.0.0 hattına eklenen sadeleştirmeler:

- **Sade Mod artık gerçekten sade:** Sade Mod açıkken Genel Bakış ekranındaki "Bütçeler" halkaları ve "Ay özeti" karşılaştırma tablosu tek bir kapalı "Ayrıntılar" başlığı altında durur; istersen dokunup açarsın. Üstte günlük harcama payı, yaklaşan ödemeler ve varsa hedef kumbarası görünür kalır.
- **Tekrarlayan harcamalarda zam etiketi:** Markalar & Abonelikler ekranında birden fazla ayda tekrar eden bir harcama ilk aya göre yüzde 3 ve en az 1 TL artmışsa kartta "Zam: %X" etiketiyle ilk ve son tutar gösterilir; "Aboneliğe Ekle" önerisi son ay tutarını kullanır.
- **Kayıtlı aboneliklerde zam uyarısı:** Son ay önceki aya göre yüzde 3 ve en az 1 TL yüksekse "Zam" uyarısı önceki ve son tutarı, yüzdeyi ve yıllık ek maliyeti gösterir. "Yeni tutarı işle" düğmesiyle tutarı güncelleyebilir, istersen geri alabilirsin.

## Bilgisayarında dene

Yukarıdaki tanıtım, yalnızca örneklerle çalışır. Tam uygulamanın **kaynak kodu** bu depoda. Hazır bir kurulum dosyası veya uygulama mağazası yayını bulunmuyor.

Node.js 24 ve npm ile aşağıdaki komutları çalıştır. İlk denemede ayrı bir tarayıcı profili ve örnek kayıtlar kullan.

```sh
git clone https://github.com/TReaperTR/Vardenk.git
cd Vardenk
npm ci
npm run sync:web
npm run pc:serve
```

Terminalde gösterilen yerel adresi aç. Bireysel profilde örnek bir harcama ekle. İşletme profiline geçtiğinde aynı kaydın dükkânın kasasını etkilemediğini kontrol edebilirsin.

| Ne yapmak istiyorsun? | Nereden başlamalısın? |
| --- | --- |
| Ortak uygulama kodunu incelemek | [Ana ekran ve işlevler](kisisel_muhasebe.html) · [Ortak modüller](src/core/) |
| Android veya masaüstü sürümünü geliştirmek | [Android](android/) · [Masaüstü](desktop/) · [Derleme rehberi](CONTRIBUTING.md) |
| Güvenlik ve gizlilik hakkında bilgi almak | [Gizlilik](docs/PRIVACY_POLICY.md) · [Özel güvenlik bildirimi](https://github.com/TReaperTR/Vardenk/security/advisories/new) |
| Hata bildirmek | [Sorun bildir](https://github.com/TReaperTR/Vardenk/issues/new/choose) · Gerçek ekstre, yedek, anahtar veya kişisel bilgi ekleme. |

Projenin geliştirme ve testlerinde ChatGPT ve Codex'ten yararlandım. [Sürüm günlüğü](CHANGELOG.md) önceki geliştirme çalışmalarını da içeriyor. [Üçüncü taraf lisansları](THIRD_PARTY_NOTICES.md) kendi koşullarını koruyor.

<details>
<summary>Türkçe kullanım kılavuzu, kurulum seçenekleri ve teknik ayrıntılar</summary>

## Vardenk — Kişisel Finans (Windows Masaüstü + Android + Çevrimdışı PWA)

Bu bölümdeki dağıtım seçenekleri kendi paketini hazırlamak isteyenler içindir. Kaynak paylaşımı uygulama mağazası yayını veya imzalı kurulum dosyası içermez. Mevcut bir kurulumun varsa farklı sürümü denemeden önce yedek al.

Android ve masaüstü sürümleri aynı uygulama kaynağını kullanır. Önceki BütçePro kurulumlarıyla uyum için uygulama kimlikleri ve yerel kayıt anahtarları korunur.

## 30 Saniyede Hızlı Kurulum ve Çok Kanallı Eşitleme

1. **İlk Kurulum (30 Saniye & 6 Uyarlanabilir Türkçe Mod):** Uygulamayı ilk
   açtığınızda dinamik güncel tarihli örnek verilerle hemen deneyebilir veya
   satır içi şerit / **Hızlı Kurulum (30 sn)** sihirbazında kullanım modunuzu
   (**Bireysel**, **Esnaf / Bakkal**, **Ev Ekonomisi**, **Emekli / 65+**,
   **Üniversiteli**, **Genç / Harçlık**), para biriminizi, yazı boyutunuzu,
   temanızı ve ilk hesabınızı seçip orantılı bütçe limitleriyle tertemiz
   başlayabilirsiniz.
2. **Dört Farklı Gizlilik Odaklı Eşitleme & Taşıma Kanalı:**
   - **Vardenk Sıfır-Bilgi Cloud Relay (`vardenk-relay`):** Hesap açmadan anonim
     kasa ve `VDK-RELAY:` QR koduyla eşitleyin; sunucu yalnızca `vardenk-e2ee-v1`
     şifreli yükü kabul eder (düz metin `HTTP 422` ile reddedilir).
   - **Aynı Wi-Fi LAN Eşitleme (`lan-direct`):** İnternetsiz olarak aynı Wi-Fi
     ağındaki PC ve telefon arasında 6 haneli tek kullanımlık PIN ile doğrudan
     senkron yapın.
   - **Parolalı Taşınabilir `.vardenk` Dosyası (`VardenkPortableBackup`):**
     Tek tıkla `AES-256-GCM` parolalı yedek indirip istediğiniz cihaza taşıyın.
   - **Gelişmiş GitHub Secret Gist (`github-gist`):** Mevcut `BP-SYNC:` ve
     `VDK-...` kurtarma anahtarlı E2EE kullanıcıları için `800ms` / `15 sn`
     canlı eşitleme kesintisiz sürer.

---

## Kullandığımız Teknolojiler

| Katman | Kullanılan Teknolojiler | Açıklama |
| --- | --- | --- |
| Ön Yüz / Arayüz & Web PWA | **HTML5, CSS3 (`@layer`, Popover API), Vanilla JavaScript (ES2023 Modüler Çekirdek `src/core/`), Derleme Zamanı Tailwind CSS (`vendor/app-tailwind.css`), Chart.js, Yerel Değişken `.woff2` (`Plus Jakarta Sans` + `Inter`), 5 3B Studio `.webp` & `site/` PWA Portalı** | 12 modüllü mat **"Zümrüt Banka 2026"** + **`v8.0.0` "Herkes İçin 2026 — Evrensel Erişim & Modern Çekirdek"** (`src/core/vardenk-{intl,store,xlsx,personas,insights}.mjs`, `npm run build:core`, gerçek ECMA-376 `.xlsx`, dinamik göreli tarihler, 6 uyarlanabilir Türkçe persona, WCAG AAA `fontScale` `normal/large/xlarge`, `48px` dokunma hedefleri, CSS `@layer`, `VardenkStore` + `AbortController`, `VardenkIntl`, Popover API, `#v8SafeSpendHero`, `#v8ShopActionBar`, `#v8UpcomingBillsCard`, `#v8ActiveGoalDashCard`, Ortak Böl, Çeyrek Altın) + **`v7.0.0` "Tek Bakışta Sade Finans"** (4+1 sakin gezinme, 3 öğeli üst bar + `#profileToolsDrawer`, `#v7PendingNotifBar`, `#v7SpendPaceCard`, `#v7BudgetRingsRail`, `#v7MonthSummaryCard`, 2 dokunuşta `#txFastSheet`, kaydırılabilir `#v7CardCarousel`, birleşik `Birikim`/`Hedefler` + `#v7GoalSheetModal`, 7. tema `indigo`) + **`v6.0.0` A-Z Modern Web Platformu** (`color-mix(in oklab, ...)`, `light-dark(...)`, `#cardsSubTabs`, `.bp-disclosure`, `VardenkA11yFormSync`, `yieldToMain`, `forced-colors`, `COOP`/`CORP`/`HSTS`/`form-action 'self'`), `100` satır sayfalama, `VardenkSqlEngine`, `PBKDF2` PIN + DEK/kurtarma E2EE, 8 sayfalı gerçek `.xlsx` Excel |
| Masaüstü (Windows `.exe` / Store `.appx` / macOS / Linux) | **Electron 45 + Node.js 24 (`node:sqlite` WAL + FTS5) + electron-builder (`win`/`appx`/`mac`/`linux`) + Winget** | `Vardenk-Setup-8.0.0.exe` / `Vardenk-8.0.0-Portable.exe` / `$0` Microsoft Store `Vardenk-Store-8.0.0-x64.appx` (`electron-builder.store.yml`, `npm run pc:msix`, `windows-msix.yml`), `scripts/sign-windows.mjs --diagnose` + `AZURE_SIGN_*`, `packaging/winget/` Manifest `1.6.0`, `mac` (`dmg`) & `linux` (`AppImage`/`deb`), `autoHideMenuBar: true`, `#F6F8FA`/`#090B10`/`#0A0B10`, async OS `safeStorage`, CSP + `COOP`/`CORP`/`Permissions-Policy`, fail-closed çoklu checksum (`SHA256SUMS.txt` öncelikli) tam `.exe` güncelleyici (+ release metadata `.blockmap`/`latest.yml`), `profile_id` + artımlı `desktop/sqlite-db.cjs`, izole `vardenk-ui-audit` (`warningsCount=0`), Aynı Wi-Fi LAN Sync (`scripts/pc-server.mjs`), `Belgelerim/Vardenk-Yedekler` |
| Android Mobil Uygulama | **Capacitor 7 + Kotlin 2.0 (Android SDK 35, `SQLiteOpenHelper` WAL + FTS4)** | Yerleşik artımlı `VardenkSqliteStore.kt` (`v1->v2` + `profile_id` + `snapshots` + güvenli FTS4), KeyStore `AES/GCM` + `BackgroundPushPolicy`, arka plan `ExifInterface`/cache-file `ACTION_SEND`, Zümrüt Banka 2026 sabit `dp` `autoSize` `2x1` + `4x2` widget'lar, `unlockAndRun` `TileService`, Android 15 IME, izinsiz `MediaStore.Downloads`, Fastlane `tr-TR`/`en-US` metadata (`changelogs/27.txt`), `22/22` JUnit testi, Play Protect uyumlu `standard` / tam `full` |
| Sıfır-Bilgi Relay, Yerel DB & Kasa | **`cloud-relay/` (Saf Node.js 24 `node:sqlite` & Cloudflare Workers/KV) + `vardenk_ledger.db` (`SQLite` FTS5/FTS4) + `VardenkLocalDB` (`vardenk_db_v1`, `receipt_blobs`) + `.vardenk` + 3 Katmanlı Kasa** | Harici bağımlılıksız Sıfır-Bilgi Relay (`422` düz metin engeli, `ETag` `304`/`409`, Docker + Cloudflare Workers), 10.000+ satır milisaniye tam metin arama, Masaüstü/Android artımlı kayıt, yerel fiş fotoğrafları, 20 anlık görüntü, `Belgelerim`/`İndirilenler/Vardenk-Yedekler` |

**Önemli Not:** Bu projede **React veya Java kullanılmamaktadır**. Arayüz saf
HTML/CSS/Vanilla JavaScript ile, Android yerel eklenti ve `SQLite` katmanı ise
tamamen **Kotlin** ile yazılmıştır. **Tarayıcı Destek Politikası:** Electron 45
(Chromium `>= 136`), Android System WebView (`>= 120`) ve Baseline Widely
Available (Newly Available yetenekleri sıfır-CDN yerel yedeklerle progresif
olarak sunulur). Ayrıntılı mimari notları için
[docs/TECH_STACK_AND_ARCHITECTURE.md](docs/TECH_STACK_AND_ARCHITECTURE.md),
genel yayın/ölçekleme planı için [docs/PUBLIC_LAUNCH_ARCHITECTURE.md](docs/PUBLIC_LAUNCH_ARCHITECTURE.md)
ve Windows 11 Akıllı Uygulama Denetimi / `$0` Microsoft Store `.appx` rehberi
için [docs/WINDOWS_SECURITY_AND_SIGNING.md](docs/WINDOWS_SECURITY_AND_SIGNING.md)
dosyalarına bakabilirsiniz.

---

## Öne Çıkan Özellikler

- **"Herkes İçin 2026" — 6 Uyarlanabilir Türkçe Mod, Evrensel Erişim, Gerçek `.xlsx` & Modern ES2023 Çekirdek (`v8.0.0`):**
  5 bağımsız, sıfır bağımlılıklı ES2023 çekirdek modülü (`src/core/vardenk-{intl,store,xlsx,personas,insights}.mjs`
  -> `scripts/sync-core-modules.mjs` ile tek kaynak `kisisel_muhasebe.html` içine
  gömülü), **gerçek ECMA-376 OOXML `.xlsx` Excel dışa aktarımı**
  (`Vardenk-Finans-Raporu-<YYYY-MM>.xlsx`), dinamik göreli örnek tarihler (sıfır
  sabit tarih), CSS `@layer` katmanları, `VardenkStore` (`AbortController`
  `createViewScope()`), `VardenkIntl` (`Intl.RelativeTimeFormat` dahil) ve
  Popover API (`#notifPopover`, `#v8QuickBudgetPopover`) eklendi. **6 Türkçe
  kullanım modu** (**Bireysel**, **Esnaf / Bakkal**, **Ev Ekonomisi**,
  **Emekli / 65+**, **Üniversiteli**, **Genç / Harçlık**) gelir/harçlığa göre
  orantılı bütçe limitleri, WCAG AAA 3 seviyeli yazı boyutu (`normal`/`large`/
  `xlarge`), `48px` dokunma hedefleri, kişiye uyarlanan Özet (`#v8SafeSpendHero`,
  `#v8ShopActionBar`, `#v8UpcomingBillsCard`, `#v8ActiveGoalDashCard`), satır
  içi **Ortak Böl** (`Tek | /2 | /3 | /4` + otomatik alacak), **Çeyrek Altın**
  ve sade günlük Türkçe temizliği sunar (`versionCode 27`, `56/56` QA, `22/22`
  Android JUnit).
- **"Tek Bakışta Sade Finans" — 4+1 Sakin Gezinme, Harcama Hızı, 2 Dokunuşta Kayıt, Kart Karuseli, Birikim/Hedefler & 7. Tema "Gece İndigo" (`v7.0.0`):**
  Mobil alt çubuk (`#mobileBottomNav`) ve ince yan menü **4+1** sakin yapıya
  kavuştu (`Özet`, `İşlemler`, `+`, `Kartlar`, `Birikim`; diğer 8 sekme
  `#sidebarToolsDisclosure` ve 3 öğeli üst bardaki yuvarlak profil avatarıyla
  açılan `#profileToolsDrawer` içinde düzenli sunulur). **Özet** ekranı gelen
  harcama onay çubuğu (`#v7PendingNotifBar`), bu ay vs geçen ay kümülatif
  harcama hızı SVG grafiği (`#v7SpendPaceCard`), `Gelir | Kalan` şeridi,
  zamanlama çizgili aylık bütçe teşhisi (`#v7MonthlyBudgetCard`), dairesel SVG
  kategori bütçe halkaları (`#v7BudgetRingsRail`) ve 4 sütunlu ay özeti
  karşılaştırma tablosuyla (`#v7MonthSummaryCard`) yenilendi. `+` düğmesi
  varsayılan olarak **2 dokunuşta hızlı kayıt (`#txFastSheet`)** açar (Tutar +
  Kategori -> Kaydet; detay/taksit/fiş için 3 adımlı sihirbaza geçiş korunur);
  **Kartlar** yatay kaydırılabilir `#v7CardCarousel` + 2x2 ekstre dökümü +
  taksit noktaları, **Birikim** ise `Varlıklarım` + `Hedefler` (`state.savingsGoals`,
  `%25–%100` kilometre taşları ve `#v7GoalSheetModal`) ile birleşti; 7. tema
  **"Gece İndigo" (`indigo`)** eklendi.
- **A-Z Modern Web Platformu, WCAG Erişilebilirlik & Sade Bankacılık (`v6.0.0`):**
  Uygulama ve web portalındaki tüm eski JS/CSS kalıpları sıfırlandı:
  `color-mix(in oklab, ...)` ile Chromium `565837690` renk tonlama düzeltmesi,
  `<meta name="color-scheme">` & `site/` tarafında 2 durumlu OS-duyarlı
  `light-dark(...)`, skip link (`.bp-skip-link`), `@media (forced-colors: active)`,
  klavye `wireAccessibleTablist`, `:user-invalid` + `VardenkA11yFormSync` +
  `#vardenkLiveAnnouncer`, `ariaNotify` + duraklatılabilir/kapatılabilir
  bildirimler, `yieldToMain()` INP optimizasyonu, `structuredClone`/`.toSorted()`/
  `replaceChildren()`/`decodeBase64Utf8Strict`, `COOP`/`CORP`/`Permissions-Policy`/
  `HSTS` + `form-action 'self'` güvenlik başlıkları eklendi. **Kartlar &
  Taksitler** ekranı `#cardsSubTabs` (`Kartlarım` / `Taksit Planları`) ile,
  **Ayarlar**, **Takvim** ve **Kategoriler** ise yerel `<details
  class="bp-disclosure">` akordeonları ve `.bp-stmt-list` ritmiyle sadeleştirildi.
- **Garanti BBVA x Papara Sade Hesap Hareketleri (`v5.2.0`):**
  **Gelir & Gider Defteri** ekranı 4 kalabalık kutu ve ham masaüstü tablosu
  yerine 2 ferah mat bankacılık yüzeyine indirildi: üstte 3 segmente tür sekmesi
  (`#txTypeQuickTabs`: `Tümü` / `Giderler` / `Gelirler`), `+ Hızlı Satır`
  (`#txQuickAddToggleBtn` -> başlangıçta kapalı `#inlineQuickTxForm`), `Ekstre
  Yükle`, hem masaüstünde hem mobilde çalışan `Filtreler` (`#txFilterToggleBtn`
  -> başlangıçta kapalı `#mobileTxFilterDrawer`) ve satır içi sakin Nakit Akışı
  özeti; altta masaüstü ve mobili tek bir **`.bp-stmt-list`** banka ekstresi
  akışında birleştiren, `Bugün`/`Dün` tarih başlıklarına, normal kullanımda sıfır
  onay kutusu gürültüsüne (`#txBulkModeToggleBtn` ile isteğe bağlı toplu seçim)
  ve çıplak sayısal giriş kutusu olmadan **tıkla-düzenle tutar**
  (`[data-tx-amt-trigger]`) deneyimine sahip ferah liste sunulur.
- **Sade Alım Kontrolü, 3 Adımlı Karar Sihirbazı & Windows 11 Güvenlik Paketi (`v5.1.0`):**
  Kalabalık **Alım Kontrolü & Öneriler** ekranı ferah 3 segmente alt sekmeye
  (`#advisorSubTabs`: `Alım Kararı`, `Sağlık & Öneriler` canlı skor rozetiyle,
  `Birikim & Enflasyon`) ayrıldı ve `#purchaseSimForm` gerçek **3 adımlı karar
  sihirbazına** (`1. Ne Almak İstiyorsun?` -> `2. Ödeme Planı & Ek Gelir` ->
  `3. İhtiyaç Kontrolü & Karar` + `#simHistoryDrawer`) dönüştürüldü. Ayrıca
  **Kredi Hesaplayıcı** (`#loanWizardShell` 2 adım + `#loanScheduleCollapse`
  katlanabilir amortisman tablosu), **Aylık Planlama** (`#planMonthlyModeTabs`),
  **Yıllık Planlama** (`#yearlyTableCollapse` katlanabilir 12 aylık tablo) ve
  **İstek Listesi (`#addWishForm` 2 adım)** sadeleştirildi. Windows 11 Akıllı
  Uygulama Denetimi (Smart App Control) engeline karşı `$0` ücretsiz Microsoft
  Store `.appx`/MSIX derleme hattı (`npm run pc:msix`, `electron-builder.store.yml`,
  `.github/workflows/windows-msix.yml`), `scripts/sign-windows.mjs --diagnose` +
  Azure Artifact Signing desteği, `docs/WINDOWS_SECURITY_AND_SIGNING.md` kılavuzu
  ve web portalında 10 saniyede engelsiz Edge/Chrome Masaüstü PWA (`./app/`)
  kurulum rehberi eklendi.
- **Herkese Açık Yayın Altyapısı — Sıfır-Bilgi Cloud Relay, Aynı Wi-Fi LAN, Parolalı `.vardenk` & Web PWA Portalı (`v5.0.0`):**
  Artık GitHub hesabı olmadan herkes saniyeler içinde cihazlarını eşitleyebilir:
  sıfır bağımlılıklı **Sıfır-Bilgi Cloud Relay (`cloud-relay/`)** yalnızca
  `vardenk-e2ee-v1` şifreli zarfları kabul eder (Node 24 + Docker veya
  Cloudflare Workers/KV); **Aynı Wi-Fi LAN Sync (`scripts/pc-server.mjs`)** 6
  haneli PIN ile yerel ağda doğrudan senkron yapar; **Parolalı `.vardenk`
  Dosyası (`VardenkPortableBackup`)** verilerinizi `AES-256-GCM` ile tek
  dosyada taşımanızı sağlar. Yeni `site/` ürün portalı ve `/app/` çevrimdışı
  PWA (`npm run build:site`, `#pwaInstallBanner`, 3 uygulama kısayolu),
  Kullanım Koşulları (`#termsModal`), sıfır veri sızdıran **Anonim Tanılama**
  (`window.buildAnonymousDiagnostics()`), `tr`/`en` çoklu dil temeli
  (`VARDENK_I18N`), İlk Kurulum 3 Persona seçicisi, Fastlane Play Store
  metadata, Windows Winget Manifest `1.6.0` kiti (`packaging/winget/`),
  `SECURITY.md`/`CONTRIBUTING.md`/`SUPPORT.md` ve `macOS`/`Linux` Electron
  hedefleri eklendi.
- **Adım Adım Bankacılık Sihirbazları — Ferah ve Hatasız İşlem Akışları (`v4.5.0`):**
  Modern banka uygulamalarındaki gibi uzun formlar artık tek ekrana yığılmıyor:
  **Yeni Gelir / Gider Ekle (`#txModal`)** `1. Ne Ödemesi?` -> `2. Tutar & Ödeme`
  (dilerseniz burada tek tıkla hızlı kaydet) -> `3. Detay & Onay` (banka onay
  kartı & fiş fotoğrafı) adımlarıyla sadeleştirildi. Aynı ortak adım sistemi
  **Bunu Alabilir miyim? (`#affordModal`)**, **Banka Ekstresi İçe Aktar
  (`#stmtImportModal`, dosya seçilince 2. adıma otomatik geçiş)**, **Gün Sonu
  Kasa & Z-Özet (`#dayEndCashModal`, `Bekleneni Doldur` kısayolu ve 3 adımı tek
  Z-Özet fişinde yazdırma)**, **Kart Ekle (`#addCardForm`)** ve **Taksit Ekle
  (`#addInstallmentForm`)** akışlarına da uygulandı. Tıklanabilir adım çubuğu
  ve özet rozetleriyle hiçbir bilginizi kaybetmeden ileri/geri geçebilir,
  isterseniz üstteki `Tümünü Göster` düğmesiyle tüm alanları tek ekranda
  açabilirsiniz (`390x844` mobil klavye uyumlu).
- **"Zümrüt Banka 2026" — Papara & Garanti BBVA İlhamlı Modern Bankacılık Arayüzü (`v4.4.0`):**
  Papara Mobil'in sakin derin obsidyen (`#090B10`) nakit odaklı sadeliği ile
  Garanti BBVA Mobil'in ferah açık zümrüt (`#F6F8FA` + `#059669`) modüler
  akışını Google Chrome Developers 2026 CSS (`color-mix(in oklab, ...)`,
  `interpolate-size: allow-keywords`, `@starting-style`, `text-wrap: balance/pretty`,
  `@container scroll-state(stuck: top)`, `animation-timeline: scroll()`, yerel
  `scroll-snap` + `::scroll-button()`) ve Vercel Geist Material yükselti
  katmanlarıyla (`--mat-base`, `--mat-raised`, `--mat-floating`, `--hairline`)
  birleştirir. Genel Bakış'ta tek dokunuşla `Net Varlık` <-> `Cebimdeki Nakit`
  geçişi (`#dashBalanceModeToggle`), yatay kaydırılabilir **Hesaplarım & Kartlarım**
  şeridi (`#dashAccountsRail`), tek satırda toplanmış Kasa/Eşitleme + Canlı Kurlar
  çubuğu (`#dashUtilityDock`), 4'lü bankacılık aksiyon fayansları
  (`#dashEverydayActions`), ince saç çizgili hesap ekstresi ritmi, 3 gruplu sakin
  yan menü ve Zümrüt Banka 2026 tonlarına kalibre edilmiş Android widget'ları
  (`versionCode 20`, `20` JUnit testi) sunar.
- **2026 Modern CSS/UI Yetenekleri & 4 Katmanlı Kapsamlı Hata Temizliği (`v4.3.0`):**
  Modern CSS `:has()`, `@container`, `scrollbar-gutter: stable`, `content-visibility: auto`,
  akıcı sekme/tema geçişleri için View Transitions API (`runSmoothTransition`),
  masaüstü işaretçi parıltısı, `#q15Input` altında yazarken anlık ayrıştırılan
  çipleri gösteren `#q15LivePreview`, mobilde katlama üstünde canlı karar sunan
  yapışkan `#affordStickyVerdictBar`, 9 hızlı aksiyonlu tam klavye `Ctrl+K` komut
  paleti ve animasyonlu Geri Al geri sayım çizgisi eklendi. Aynı sürümde Binance
  `EURUSDT` canlı kur onarımı, LIFO `Escape` modal yığını, yerel tarih/kısa ay
  fatura koruması, masaüstü `sqlite-db.cjs` `profile_id` + artımlı senkron,
  `updater.cjs` çoklu checksum birleştirme, izole `vardenk-ui-audit` (`warningsCount=0`),
  Android `VardenkSqliteStore` `v1->v2`/FTS4 + arka plan `ExifInterface`/cache-file
  `ACTION_SEND` paylaşımı, `17+` JUnit ve Electron 45 E2E konsol/CSP denetimi
  tamamlandı.
- **"Zümrüt Denge 2.0" Studio Tasarım Sistemi, Yerel Değişken Tipografi & 3B Görsel Sahneler (`v4.2.0`):**
  Tamamen çevrimdışı çalışan gerçek değişken `.woff2` yazı tipleri (`Plus Jakarta
  Sans` + `Inter`, Türkçe `ğüşöçıİĞÜŞÖÇ₺` `latin-ext` dahil, sıfır uzak ağ isteği)
  ve `5` özgün 3B Studio `.webp` görseli (`hero-vault-3d.webp`,
  `afford-compass-3d.webp`, `esnaf-kasa-3d.webp`, `portfolio-gems-3d.webp`,
  `sync-orbit-3d.webp`, toplam `~40 KB`) ile modern, cam-derinlikli tasarım
  deneyimi sunar. Genel Bakış ekranı 12 sütunlu asimetrik **Executive Bento**
  düzeni, `56px` gradyanlı Finansal Skor halkası, 6 aylık net akış çizgisi ve
  bağımsız 4'lü sparkline KPI şeridi (`.bp-kpi-bento`) ile yenilendi; grafiklerde
  gradyan alan dolgusu ve merkez toplamlı halka, banka kartlarında metalik EMV
  çip & cam ekstre şeridi (`.bp-bank-card-pro`), `#affordModal` içinde canlı
  **Yarım Daire Karar Kadranı (`#affordGaugeSvg`)**, `#pinLockScreen` içinde
  ışıklı 3B kasa + 4 noktalı `#pinDotStrip`, mobilde buzlu cam alt çubuk
  (`#mobileBottomNav`) ve Android `2x1`/`4x2` Zümrüt Denge 2.0 derin obsidyen
  widget'ları hazır gelir.
- **Çalışan Kurtarma Anahtarlı E2EE, Tam Profil İzolasyonu & Rapor #2 Sertleştirmesi (`v4.1.0`):**
  E2EE bulut şifrelemesi artık rastgele `256-bit` anahtar (DEK) ile hem
  parolanızı hem gerçekten çalışan `VDK-...` kurtarma anahtarınızı destekler
  (parola unutulursa kurtarma anahtarıyla açıp sıfırlayabilirsiniz); ikinci
  cihazda şifreli yedeği otomatik algılar ve Android arka planında düz metin
  sızdırmaz (`BackgroundPushPolicy`). Tüm `11` görünüm ve `SQLite` sorguları
  `Kişisel / İşletme` profillerine tam ayrılır; canlı kurlar (`liveRates.rates`)
  çoklu döviz cüzdanlarda tutarlı çalışır; Gün Sonu Kasa Z-Özet belgesi temiz
  beyaz fiş olarak yazdırılır; Android `VardenkSqliteStore` gerçek artımlı
  senkron yapar, `ACTION_SEND` milyon tutar/görsel paylaşımını çözer ve
  uygulama içi esnaf metinleriyle 3'lü gizlilik politikaları tam eşitlidir.
- **Güvenlik Sertleştirmesi, OS Anahtar Kasası & Sıfır-Bilgi E2EE (`v4.0.0`):**
  PIN kodları rastgele tuzlu `PBKDF2-SHA256` (`butcepro_pin_hash_v1`, `100000`
  iterasyon) ile saklanır (`5` hatalı denemede artan bekleme, kapatmadan önce
  PIN doğrulaması; veritabanı ve yedeklerden `pinCode`/`pinSalt`/`pinIter` ve
  tokenlar derinlemesine temizlenir). GitHub belirteçleri Windows'ta async
  Electron `safeStorage`, Android'de KeyStore (`AES/GCM`) ile korunur. Masaüstü
  güncelleyicisi fail-closed `SHA-256` doğrulamalı **tam `.exe` kurulum
  dosyası** indirir ve `app://` ile yerel `pc-server.mjs` üzerinde sıkı
  `Content-Security-Policy` uygulanır.
- **Kişisel / İşletme Profili, Gün Sonu Kasa, Banka Ekstresi Aktarma & Derin Muhasebe (`v4.0.0`):**
  `#profileSwitcherBtn` ile `Kişisel` ve `İşletme / Dükkân` defterlerini ayrı
  tutun; **Gün Sonu Kasa Mutabakatı (`#dayEndCashModal`)** ile fiili kasa sayımı
  ve yazdırılabilir Z-özet alın; **Akıllı Banka Ekstresi İçe Aktarıcı
  (`#stmtImportModal`)** ile `.csv` (`UTF-8`/`Windows-1254`) ve yerel `.xlsx`
  dosyalarını sürükle-bırakla mükerrer korumalı aktarın. Gerçek kredi kartı
  `cutoffDay` ekstre hesabı, çoklu döviz cüzdan (`TRY`/`USD`/`EUR`/`GBP`/`GAU`),
  zarf bütçe devri (`rolloverEnabled`), yatırım `realizedTrades[]` reel getiri
  ve yerel WebP fiş fotoğrafları (`receipt_blobs`) dahildir.
- **Derleme Zamanı Tailwind CSS, 10.000+ Satır Ölçeği & Android Üretkenlik (`v4.0.0`):**
  Paketli arayüz çalışma zamanı JIT yerine derleme zamanı `vendor/app-tailwind.css`
  kullanır; `renderTransactions` `100` satır sayfalama ve artımlı DB yazımıyla
  `10.000+` işlemde akıcı kalır. 9 modalda odak tuzaklı `role="dialog"`
  erişilebilirliği, Android'de `ACTION_SEND` banka dekontu paylaşımı, `2x1` +
  `4x2` Zümrüt Denge widget'lar ve Hızlı Ayarlar Döşemesi (`TileService`) sunulur.
- **Veresiye / Alacak-Verecek Hızlı Defteri ve Peşinatlı "Bunu Alabilir miyim?" (`v3.3.0`):**
  Ana sayfa ve **Sade Mod** içindeki `#dashVeresiyeCard` kartından alacak ve
  borçlarınızı canlı özet haplarıyla izleyin, `+ Hızlı Ekle` çekmecesiyle
  (`#dashVeresiyeDrawer`) saniyeler içinde kayıt açın ve tek dokunuşla `Tahsil Et`
  / `Ödedim` (`settlePersonalDebtRecord`, çift sayım olmadan tek bağlı işlem +
  `Geri Al`) yapın; tam defterde `#debtFilterTabs` (`Tümü`, `Alacaklarım`,
  `Borçlarım`, `Kapananlar`) ile filtreleyin. `#affordModal` artık hazır esnaf ve
  kişisel şablonları (`#affordPresetStrip`), taksitte açılan peşinat alanı
  (`#affordDownPaymentRow`, `%0`/`%20`/`%30`/`%50`) ve canlı `Nakit` / `Aylık
  Kalan` etki çubuklarını (`#affordBudgetMeter`) sunar; ayrıca tüm uygulama
  genelindeki son eski mor/indigo kalıntıları Zümrüt Denge temasına taşınmıştır.
- **Anında "Bunu Alabilir miyim?" Karar Penceresi ve Güçlendirilmiş Sade Mod (`v3.2.0`):**
  Genel Bakış, **Alım Kontrolü & Öneriler** ve İstek Listesinden tek tıkla
  açılan `#affordModal` (`evaluateSimpleAffordability`) ile herhangi bir alım
  için günlük ev ekonomisi/esnaf dilinde trafik ışığı kararı (`Rahat Alabilirsin`,
  `Dikkatli Ol / Taksitle Olabilir`, `Şu An Bütçeni Zorlar`), yan yana **Peşin
  vs. Taksit** kıyası ve tahmini hazır olma tarihi görün; henüz kaydı olmayanlar
  bile `"Kendi rakamlarımla dene"` çekmecesiyle anında hesaplayabilir. Genel
  Bakışta 1–2 cümlelik günlük özet (`#dashPlainSummary`) ile `- Gider Yaz` /
  `+ Gelir Yaz` / `Bunu Alabilir miyim?` eylemleri bulunur; **Sade Mod**
  açıldığında `#dashSimpleSummaryCard` ve 6 temel sekmeli sade menü (`Tüm
  Menüler (12)` aç/kapa düğmesiyle) devreye girer.
- **2026 Studio İşlem Ekleme / Düzenleme Bestecisi (`#txModal`, `v3.1.0`):**
  Üstte tutar odaklı kahraman kartı (`#txAmountHero` + canlı bölüşüm özeti),
  dev kaydırmalı marka duvarı yerine tek satırlı yatay hızlı marka şeridi
  (`#txQuickBrandStrip`) + isteğe bağlı açılan `62+` marka kataloğu
  (`#txMerchantCatalogDrawer`), başlıktan canlı otomatik marka algılama,
  tekleşmiş 5'li dokunmatik ödeme yöntemi çubuğu (`#txQuickMethodChips`),
  akordeon içine toplanmış not/vade ve 2 satırlı fiş ürün ekleme formu
  (`#txAdvancedPanel`) ile kaydırmadan her zaman görünür sabit alt kaydet
  çubuğu (`#txModalFooter`) sunar.
- **2026 "Zümrüt Denge" Birleşik Studio Tasarımı (`v3.0.0`):**
  1 açık (`Fildişi`) + 5 koyu tema (`#0B0E14` Obsidyen dahil) içinde tutarlı
  `--bg-card` yüzeyleri, WCAG >= 4.5:1 kontrastlı zümrüt/palet düğmeleri,
  tekrarsız Yönetici Genel Bakış, tek satır masaüstü üst barı, `900px` ekrana
  kesilmeden sığan 12 sekmeli yan menü ve `autoHideMenuBar: true` ile çerçeve
  kalabalığı olmayan Windows masaüstü penceresi sunar.
- **30 sn Kurulum Sihirbazı, Alt Sekmeli Portföy/Markalar ve Tarih Gruplu Akış:**
  `#onboardingModal` ile saniyeler içinde kişisel başlangıç; Gelir & Giderler
  ekranında mobilde çakışmayan filtre başlığı ve `Bugün` / `Dün` tarih gruplu
  bankacılık akışı; Yatırım (`#investmentsSubTabs`) ve Markalar (`#merchantsSubTabs`)
  ekranlarında 3'lü temiz alt sekme yapısı; 2 kartlı Eşitleme Merkezi; mobilde
  başparmak dostu alt çubuk (`Özet`, `İşlemler`, `+`, `Varlıklar`, `Menü`).
- **Yerleşik `SQLite` Motorları (`vardenk_ledger.db`) ve Türkçe Aksansız Hızlı Arama:**
  Windows masaüstünde harici paket gerektirmeyen `node:sqlite` (`WAL + FTS5`,
  `desktop/sqlite-db.cjs`), Android'de sıfır ekstra izin ve NDK gerektirmeyen
  `SQLiteOpenHelper` (`WAL + FTS4`, `VardenkSqliteStore.kt`), tarayıcıda ise
  ters indeksli Web katmanı (`indexeddb-fts-index`) tek `VardenkSqlEngine`
  adaptöründe birleşir. `5` B-tree indeks ve Türkçe aksan katlayıcı
  (`foldTurkishSearch`: `"alisveris"` -> `"Alışveriş"`, `"dogalgaz"` ->
  `"Doğalgaz"`, `"migros sut"`) sayesinde `10.000+` işlemde `#filterSearch` ve
  `Ctrl+K` anında yanıt verir; Ayarlar > Veri & Yedek içindeki
  `#multiYearDrawer` ile çok yıllık gelir/gider/kategori analizi sunar.
- **Kalıcı Yerel Veritabanı (`vardenk_db_v1`) ve 3 Katmanlı Silinmeye Karşı Yedek Kasası:**
  `VardenkLocalDB` (`IndexedDB`) ile kalıcı depolama (`navigator.storage.persist()`)
  ve `20` anlık görüntü tutar; Windows'ta `Belgelerim/Vardenk-Yedekler`
  (`14` günlük + `5` sıfırlama öncesi `pre-reset`), Android 10+ cihazlarda ekstra
  depolama izni istemeden `İndirilenler/Vardenk-Yedekler` (`MediaStore.Downloads`)
  ve bağlı Gist üzerinde `vardenk-backup-daily.json` oluşturur (`token` ve
  gizli anahtarlar asla veritabanı veya dış kasalara yazılmaz).
- **Doğrudan, Zahmetsiz Canlı Eşitleme (`800ms` / `15 sn` / Pencere Odağı):**
  Üst çubuktaki her zaman görünür eşitleme düğmeleri ve Genel Bakış
  `#dashboardSyncVaultBar` şeridiyle durumu tek bakışta izleyin. Değişiklikten
  `800ms` sonra hızlı gönderim, arka planda `15 sn` ETag `304` denetimi, pencere
  odağında / Android açılışında anında çekme ve arka plana geçerken `keepalive`
  ile kesintisiz tamamlama yapar.
- **Önce Verini Gör, İhtiyaç Olunca Form Aç (`.bp-form-drawer`):** Masaüstünde ve
  mobilde 15 ikincil ekleme/transfer formu ile anlık görüntü ve çok yıllık
  analiz çekmeceleri varsayılan olarak gizlidir; `+ Ekle`, `Virman Yap` veya
  çekmece düğmesine bastığınızda açık etiketli ve 2–3 sütunlu temiz bir
  çekmece olarak açılır.
- **15 Saniyelik Hızlı İşlem (`Gider` / `Gelir`), 36 Banka, 62+ Marka ve 8 Sayfalı Excel:**
  Tek dokunuşla `Gider`/`Gelir` seçin, `1.250,50` Türkçe ondalık desteğiyle
  saniyeler içinde kayıt ekleyin; yoğun günlerde `Sade` mod ile ekranda yalnız
  özet ve hızlı girişi bırakın; 60 sn canlı kur motorunu izleyin ve tek tıkla 8
  sekmeli Excel çıktısı alın.
- **Tek Tıkla Uygulama İçi Güncelleme (`#appUpdateBanner`):** Açılışta ve 6
  saatte bir yeni sürümü denetler; masaüstünde doğrudan indirip `SHA256SUMS.txt`
  ile doğrulayarak kurar, Android'de Play Protect uyumlu standart
  `Vardenk-android.apk` paketini `Vardenk-full.apk` önünde önceliklendirir.

---

## Gereksinimler

- **Hazır Windows `.exe` veya Android `.apk` kullanmak için:** Ek kurulum gerekmez.
- **Kaynaktan çalıştırmak veya paket üretmek için:**
  - Node.js 24+ (yerleşik `node:sqlite` için; CI iş akışları `node-version: '24'` kullanır) ve `npm install` (veya `npm ci`)
  - Android derlemeleri için ek olarak JDK 21 ve Android SDK (`platforms;android-35`,
    `build-tools;35.0.0`, `platform-tools`)

---

## 1. Windows Masaüstü Uygulaması (`.exe`, `$0` Store `.appx`, Winget + macOS/Linux)

Hazır çıktı klasörü (`dist/desktop/`) üç yerel çalıştırma biçimi üretir (ayrıca
`$0` ücretsiz Microsoft Store yayını için `electron-builder.store.yml` ->
`dist/store/Vardenk-Store-8.0.0-x64.appx`, topluluk/CI için `mac` `dmg` ve
`linux` `AppImage`/`deb` hedefleri, `packaging/winget/` altında ise Windows
`winget` Manifest `1.6.0` kiti bulunur):

- `dist/desktop/Vardenk-Setup-8.0.0.exe` — Windows NSIS kurulum paketi (`requestedExecutionLevel: asInvoker`, `deleteAppDataOnUninstall: false`, `compression: maximum`, `electronLanguages`, `< 5 MB` `app.asar`, sıfır `node_modules`; release metadata olarak `.blockmap` ve `latest.yml` de üretilir ve `SHA256SUMS.txt` içine eklenir)
- `dist/desktop/Vardenk-8.0.0-Portable.exe` — Kurulumsuz tek dosya taşınır `.exe`
- `dist/desktop/win-unpacked/Vardenk.exe` — Açılmış yerel uygulama dosyası
- `dist/store/Vardenk-Store-8.0.0-x64.appx` — Microsoft Partner Center'a yüklendiğinde Microsoft kök sertifikasıyla otomatik imzalanan `$0` Windows Store paketi (`npm run pc:msix`, Windows 11 Akıllı Uygulama Denetimi'nde sıfır engel)

### Masaüstü, Store `.appx`, Web Portalı ve Sıfır-Bilgi Relay Komutları

```bash
# Modüler ES2023 çekirdek modüllerini tek kaynak HTML'ye göm (src/core/ -> kisisel_muhasebe.html)
npm run build:core

# Derleme zamanı Tailwind CSS üret (@layer tailwind -> vendor/app-tailwind.css)
npm run build:css

# Kaynaktan doğrudan Electron penceresinde çalıştır
npm run pc

# Herkese açık web sitesi + /app/ çevrimdışı PWA portalını derle (dist/public-site/)
npm run build:site

# İsteğe bağlı: Kendi Sıfır-Bilgi Cloud Relay sunucunu başlat (127.0.0.1:8787)
npm run relay:start

# Windows Setup + Portable + SHA256SUMS.txt üret (verifyCleanDesktopBundle kapısı dahil)
npm run pc:exe

# Microsoft Store (.appx / MSIX) ikonlarını ve $0 Store paketini üret (dist/store/)
npm run pc:store-assets
npm run pc:msix

# Windows 11 Akıllı Uygulama Denetimi (Smart App Control) hazırlığını dürüstçe denetle
node scripts/sign-windows.mjs --diagnose dist/desktop/Vardenk-Setup-8.0.0.exe

# Masaüstüne Vardenk logolu kısayol (Vardenk.lnk) kur ve varsa eski BütçePro.lnk kısayolunu temizle
npm run pc:shortcut

# Yerel tarayıcı sunucusu + Aynı Wi-Fi LAN Eşitleme (127.0.0.1:4173, CSP + /api/lan-sync/*)
npm run pc:web
npm run pc:serve

# Aynı Wi-Fi ağı üzerinden QR ile telefona Vardenk-android.apk indir
npm run pc:install-phone
```

### Masaüstü Yerel Özellikler, Windows 11 Akıllı Uygulama Denetimi ve Kod İmzalama

- **Temiz Pencere (`autoHideMenuBar: true`), Yerel `.webp`/`.woff2` MIME, Async `safeStorage`, CSP + `COOP`/`CORP`/`Permissions-Policy` & Fail-Closed Çoklu Checksum Tam `.exe` Güncelleyici:**
  `electron-builder.yml` (`requestedExecutionLevel: asInvoker`,
  `deleteAppDataOnUninstall: false`, `npmRebuild: false`, `!node_modules/**/*`,
  `electronLanguages: ['tr', 'en-US']`, `compression: maximum`) ve
  `verifyCleanDesktopBundle` sayesinde Windows paketine gereksiz `node_modules`
  girmez. `desktop/electron-main.cjs` `app://` üzerinde (`.webp`/`image/webp`,
  `.woff2`/`font/woff2` MIME ve `cdn.jsdelivr.net` dahil) `Content-Security-Policy`,
  `Cross-Origin-Opener-Policy: same-origin-allow-popups`,
  `Cross-Origin-Resource-Policy: same-origin` ve `Permissions-Policy` uygular
  (tarayıcı modundaki `scripts/pc-server.mjs` de aynı MIME + CSP,
  `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` ve Aynı Wi-Fi LAN
  eşitleme `/api/lan-sync/*` uçlarını sunar), ayar ve pencere durumunu atomik
  yazar, Zümrüt Banka 2026 başlangıç arka plan rengiyle (`#F6F8FA` açık /
  `#090B10` koyu) açılış parlamasını engeller, GitHub belirteçlerini ve E2EE
  parolasını Electron 45 async `safeStorage` (`vardenk-secrets.enc.json`)
  kasasında şifreler ve `Görünüm` menüsünde yakınlaştırma kısayolları sunar.
  Uygulama içi güncelleyici tüm `checksums` yayın dosyalarını (`SHA256SUMS.txt`
  öncelikli) birleştirip fail-closed `SHA-256` ve PE `'MZ'` doğrulamasıyla
  **tam `.exe` kurulum dosyası** indirir; `.blockmap` ve `latest.yml` dosyaları
  şimdilik release metadata olarak yayınlanır (henüz istemci tarafı HTTP `Range`
  delta yaması kullanılmaz). `desktop/sqlite-db.cjs` (`node:sqlite` WAL + FTS5,
  `profile_id` + gerçek artımlı senkron) yerel `vardenk_ledger.db` dosyasını
  `%APPDATA%\butcepro-mobile` altında, `desktop/vault.cjs` ise yedekleri atomik
  ve hızlı sayımla `Belgelerim\Vardenk-Yedekler` klasöründe yönetir.
- **Windows 11 Akıllı Uygulama Denetimi (Smart App Control) & Kod İmzalama:**
  Windows 11'de Akıllı Uygulama Denetimi açıksa öz-imzalı `.pfx` sertifikaları
  kabul edilmez ve "Yine de çalıştır" düğmesi çıkmaz. Bunun için 4 gerçek çözüm
  yolu [docs/WINDOWS_SECURITY_AND_SIGNING.md](docs/WINDOWS_SECURITY_AND_SIGNING.md)
  belgesinde toplanmıştır: (1) `$0` ücretsiz Microsoft Store `.appx`/MSIX
  (`npm run pc:msix`, `.github/workflows/windows-msix.yml`), (2) `$0` SignPath
  Foundation, (3) bağımsız `.exe` için `AZURE_SIGN_*` (Azure Artifact Signing)
  veya ticari CA `WIN_CSC_LINK` (`scripts/sign-windows.mjs --strict` /
  `--diagnose`), (4) anında engelsiz Edge/Chrome Masaüstü PWA (`./app/`). Yerel
  test/denetim komutları (`CN=Vardenk Local Publisher`):
  ```bash
  npm run pc:cert:status
  node scripts/sign-windows.mjs --diagnose dist/desktop/Vardenk-Setup-8.0.0.exe
  npm run pc:cert:create
  npm run pc:cert:trust
  npm run pc:exe:signed
  npm run pc:verify-sign
  ```

---

## 2. Android Mobil Uygulama (`standard` vs `full` DEX-Temiz Yapı)

`v8.0.0` (`versionCode 27`) sürümünde Android kaynakları `distribution` flavor
düzeyinde **`src/standard`** ve **`src/full`** olarak ayrılmış halde Taslak 1
ikon sistemi, `v1->v2` geçişli ve güvenli FTS4 gerçek artımlı
`VardenkSqliteStore.kt` (`WAL + FTS4` + `profile_id` + `snapshots`), donanım
destekli kurtarmalı Android KeyStore (`AES/GCM`, `sync_github_token`) ve E2EE
korumalı `BackgroundPushPolicy` (`relayKey`/`syncKey`/`relayToken` sır temizliği
dahil), arka plan `ExifInterface`/cache-file consume-once `ACTION_SEND`
metin/görsel (`sharedImageDataUrl`) dekont paylaşım alıcısı, Zümrüt Banka 2026
koyu obsidyen (`#090B10`->`#0F141E` + `#141A26`->`#101520`) sabit `dp` `autoSize`
`4x2` + `2x1` kompakt widget (`ButceProCompactWidgetProvider`), `unlockAndRun`
korumalı Hızlı Ayarlar Döşemesi (`VardenkQuickTileService`), Android 15 `ime()`
desteği, Fastlane `tr-TR`/`en-US` mağaza metinleri (`changelogs/27.txt`) ve
izinsiz `MediaStore.Downloads` yedek kasasıyla paketlenir (`applicationId`:
`com.butcepro.app` sabit kalır):

- **`dist/apk/Vardenk-android.apk` (`android/app/src/standard/`, varsayılan doğrudan telefon APK'sı — DEX-Temiz):**
  Play Protect engeline takılmamak için bildirim dinleyici servisi, banka paket
  adları, pil muafiyeti ve OTP dizgeleri **hem manifestten hem de `classes*.dex`
  bayt kodundan** tamamen çıkarılmıştır; depolama izni (`WRITE_EXTERNAL_STORAGE` /
  `READ_EXTERNAL_STORAGE` / `MANAGE_EXTERNAL_STORAGE`) ve harici NDK paketi de
  istemez. Canlı kur, 15 sn Kokpit, yerel artımlı `SQLite` (`FTS4`), KeyStore,
  biyometrik kilit, `2x1`/`4x2` Zümrüt Banka 2026 widget, `TileService`,
  `ACTION_SEND` dekont paylaşımı, QR eşleme (`BP-SYNC:` & `VDK-RELAY:`), Aynı
  Wi-Fi LAN Sync, `.vardenk` şifreli dosya, `İndirilenler/Vardenk-Yedekler`
  kasası ve MacroDroid + Gist kuyruğu sorunsuz çalışır (`/download/Vardenk-android.apk`).
- **`dist/apk/Vardenk-full.apk` (`android/app/src/full/`) ve `dist/apk/Vardenk-release.aab` (Play Store):**
  Dahili `ButceProNotificationListener` servisini (`TR_LOCALE` + `USD`/`EUR`
  tutar destekli) yalnız `src/full` içinde taşır; Google Play Store dağıtımı
  (`bundleFullRelease`, `-PSTRICT_RELEASE_SIGNING=true` tag kapısı) veya USB
  `adb install` kurulumu içindir.

```bash
# Doğrudan kurulum release APK — standard flavor (dist/apk/Vardenk-android.apk)
npm run android:apk:release

# Test / debug APK — standard flavor (dist/apk/Vardenk-debug.apk)
npm run android:apk:debug

# Dahili bildirim dinleyicili tam release APK — full flavor (dist/apk/Vardenk-full.apk)
npm run android:apk:full

# Play Store imzalı fullRelease AAB (dist/apk/Vardenk-release.aab)
npm run android:aab

# Tüm Android çıktılarını (debug + standard + full + AAB) derle
npm run android:release-all

# Android JVM birim testlerini çalıştır (VardenkUnitTests.kt — 22/22 test)
cd android && ./gradlew testStandardDebugUnitTest
```

`standard` APK her derlemede hem `verifyStandardManifestSecurityGate` (`aapt2 dump xmltree`)
hem de `verifyStandardDexSecurityGate` (`classes*.dex` bayt-kodu taraması)
kapılarından geçmeden yayınlanmaz.

---

## 3. Doğrulama, Arayüz & E2E Denetimi ve Güvenlik Kuralları

```bash
# Web çıktısını (www/) + derleme zamanı Tailwind CSS + yerel .woff2/.webp bütçe bütünlüğünü güncelle
npm run sync:web

# Herkese açık web sitesi + /app/ PWA çıktısını derle ve çevrimdışı bütünlüğünü doğrula
npm run build:site

# Tüm sözdizimi, güvenlik, DEX, "Herkes İçin 2026" (v8.0.0 — src/core, .xlsx, 6 persona, @layer, WCAG AAA fontScale), "Tek Bakışta Sade Finans" (v7.0.0), A-Z Modern Web Platformu (v6.0.0), Cloud Relay, LAN Sync, .vardenk, 3B WebP/.woff2, Garanti x Papara Hesap Hareketleri, Sade Alım Kontrolü, Store MSIX/SAC, SQLite 10k benchmark, harcama anomalisi uyarısı ve yıllık karşılaştırma (Test #55–#56) ve sanal tarayıcı testlerini çalıştır (56/56)
npm run qa:verify

# İzole vardenk-ui-audit oturumunda gerçek Chromium (390x844 mobil + 1440x900 masaüstü) 32/32 görünüm, 0px taşma ve warningsCount=0 denetimi
npm run qa:ui-audit

# Geniş gerçek Electron 45 E2E: console-message + securitypolicyviolation, restart kalıcılığı, profil izolasyonu, .csv/.xlsx import, Gün Sonu Kasa, Veresiye + cüzdan, receipt_blobs, E2EE kurtarma, PIN, 10k hız
npm run qa:e2e
```

- **Gizli Dosya Uyarısı:** `android/butcepro-release.jks`, `*.jks`, `*.keystore`,
  `certs/`, `*.pfx`, `*.p12`, `*.cer`, `*.crt`, `*.key`, `android/local.properties`,
  `.env*` ve kişisel GitHub tokenları **ASLA** depoya commit edilmez.
- **CI İş Akışları:** `.github/workflows/android-apk.yml` (`paths:` filtresi,
  dinamik SDK + Gradle önbelleği, `testStandardDebugUnitTest` `22/22`, tag
  yayınlarında `-PSTRICT_RELEASE_SIGNING=true`, R8 `mapping.txt`,
  `SHA256SUMS-android.txt`, manifest/DEX kapıları),
  `.github/workflows/windows-exe.yml` (`paths:` filtresi, Electron önbelleği,
  paketli `--smoke-test` + `--ui-audit` `warningsCount=0` + `qa:e2e`,
  `Start-Process` post-install `--smoke-test`, `blockmap`/`latest.yml` metadata
  + `SHA256SUMS.txt` + opsiyonel `AZURE_SIGN_*` + `sign-windows.mjs --diagnose`
  + strict imzalama), `.github/workflows/windows-msix.yml` (`$0` Microsoft
  Store `.appx` üretimi) ve `.github/workflows/deploy-web.yml` (Node 24 +
  `build-public-site.mjs` + GitHub Pages yayını).

---

## Proje Yapısı

- `src/core/` — Sıfır bağımlılıklı ES2023 modern çekirdek modülleri (`vardenk-intl.mjs`, `vardenk-store.mjs`, `vardenk-xlsx.mjs` saf ECMA-376 OOXML `.xlsx`, `vardenk-personas.mjs` 6 Türkçe persona & dinamik tarihler); `scripts/sync-core-modules.mjs` (`npm run build:core`) ile tek kaynak HTML'ye gömülür
- `kisisel_muhasebe.html` — Tek ana uygulama kaynağı (`v8.0.0` "Herkes İçin 2026" `@layer`, WCAG AAA `fontScale`, Popover API, 6 persona, `#v8SafeSpendHero`, `#v8ShopActionBar`, `#v8UpcomingBillsCard`, `#v8ActiveGoalDashCard`, `#txFastSplitStrip` Ortak Böl, `Çeyrek Altın`, gerçek `.xlsx`; `v7.0.0` "Tek Bakışta Sade Finans" 4+1 sakin gezinme, 3 öğeli üst bar + `#profileToolsDrawer`, `#v7PendingNotifBar`, `#v7SpendPaceCard`/`#v7BudgetRingsRail`/`#v7MonthSummaryCard`, 2 dokunuşta `#txFastSheet`, kaydırılabilir `#v7CardCarousel`, birleşik `Birikim`/`Hedefler` + `#v7GoalSheetModal`, 7. tema `indigo`; `v6.0.0` A-Z Modern Web Platformu `color-mix(in oklab, ...)`, `#cardsSubTabs`, `.bp-disclosure`, `VardenkA11yFormSync`, `yieldToMain`, `forced-colors`, `legacy-scan` 0; mat "Zümrüt Banka 2026", 11 görünüm tam `Kişisel / İşletme` izolasyonu, Gün Sonu Kasa, `.xlsx`/`.csv` ekstre aktarma, Veresiye `payments[]`, `100` satır sayfalama, `PBKDF2` PIN + DEK/kurtarma anahtarlı E2EE, `VardenkSqlEngine`, `VardenkLocalDB`)
- `cloud-relay/` — Sıfır bağımlılıklı Sıfır-Bilgi Cloud Sync Relay (`protocol.mjs`, Node 24 `node:sqlite` `server.mjs`, Cloudflare Workers/KV `worker.mjs` + `wrangler.toml`, `Dockerfile`, `docker-compose.yml`)
- `site/` — Herkese açık mat ürün web sitesi ve indirme/yardım portalı (OS-duyarlı `light-dark(...)`, `command`/`commandfor`, `index.html`, `download.html` + Windows 11 SAC engelsiz PWA kutusu, `terms.html`, `support.html` + `#akilli-uygulama-denetimi`, `robots.txt`, `sitemap.xml`)
- `desktop/`, `electron-builder.yml` & `electron-builder.store.yml` — Windows/macOS/Linux + `$0` Microsoft Store `.appx` Electron masaüstü uygulaması (`electron-main.cjs` `COOP`/`CORP`/`Permissions-Policy` + izole `vardenk-ui-audit`, `preload.cjs`, çoklu checksum `updater.cjs`, hızlı `vault.cjs`, `profile_id` + artımlı `sqlite-db.cjs`, `build/appx/*.png`)
- `packaging/winget/` & `fastlane/metadata/android/` — Windows Winget Manifest `1.6.0` yayın kiti ve Google Play Console Fastlane (`tr-TR`/`en-US`, `changelogs/27.txt`) mağaza metinleri
- `web-mobile/` — Mobil güvenli alan CSS (`mobile-safe-area.css` `@layer overrides`, `48px` dokunma, `fontScale`, `v8.0.0` & `v7.0.0` bileşenleri, `color-mix(in oklab, ...)`, `pointer: coarse`/`hover: none`/`forced-colors`), 5 3B `.webp` görseli (`assets/*.webp`), 3 kısayollu PWA `manifest.json`, Taslak 1 ikonlar, `privacy.html`, Service Worker (`sw.js`, `butcepro-shell-v8.0.0`) ve köprü (`native-runtime.js`, 7 tema `indigo: '#0A0B10'` durum çubuğu)
- `vendor/` — Tamamen çevrimdışı yerel kütüphaneler, derleme zamanı `@layer tailwind` `app-tailwind.css` ve gerçek yerel değişken `.woff2` yazı tipleri (`fonts/*.woff2`, `fonts.css`; Chart.js, QRCode, jsQR)
- `scripts/` — `sync-core-modules.mjs`, `build-css.mjs`, `build-tailwind.mjs`, `build-public-site.mjs`, `optimize-visual-assets.mjs`, `sync-web.mjs`, `run-ui-audit.mjs`, `run-e2e-audit.mjs`, `build-desktop.mjs`, `build-msix.mjs`, `generate-store-assets.mjs`, `desktop-after-pack.cjs`, `sign-windows.mjs`, `setup-local-signing-cert.mjs`, `pc-server.mjs`, `install-pc-shortcut.mjs`, `build-apk.mjs`, `generate-icons.mjs`
- `android/` — Capacitor 7 Android projesi (`src/main` `VardenkSqliteStore.kt` + KeyStore/`BackgroundPushPolicy` + arka plan `ExifInterface`/cache-file `ACTION_SEND` + Zümrüt Banka 2026 widget + `TileService`, DEX-temiz `src/standard`, `src/full`, `src/test/VardenkUnitTests.kt` `22/22` test)
- `tests/qa-verify.mjs` — Uçtan uca statik, güvenlik, DEX, "Herkes İçin 2026" (`v8.0.0`), "Tek Bakışta Sade Finans" (`v7.0.0`), A-Z Modern Web Platformu (`v6.0.0`), Cloud Relay, LAN Sync, `.vardenk`, Garanti x Papara Hesap Hareketleri, Sade Alım Kontrolü, Windows Store MSIX/SAC, Adım Adım Sihirbazlar, Zümrüt Banka 2026, SQLite 10.000 satır benchmark, harcama anomalisi uyarısı (`Test #55`) + geçen yılla aynı dönem yıllık karşılaştırma (`Test #56`) ve sanal tarayıcı doğrulama paketi (`56/56`)

---

## Belgeler

- [CHANGELOG.md](CHANGELOG.md) — Sürüm günlüğü (`v2.0.0` – `v8.0.0`)
- [docs/WINDOWS_SECURITY_AND_SIGNING.md](docs/WINDOWS_SECURITY_AND_SIGNING.md) — Windows 11 Akıllı Uygulama Denetimi (Smart App Control) teknik açıklaması, `$0` Microsoft Store `.appx`/MSIX hattı, Azure Artifact Signing / SignPath ve engelsiz PWA rehberi
- [docs/PUBLIC_LAUNCH_ARCHITECTURE.md](docs/PUBLIC_LAUNCH_ARCHITECTURE.md) — Herkese açık yayın mimari ve ölçekleme planı (Mermaid diyagramı, 4 kanal kıyaslaması, `0`–`500k` maliyet projeksiyonu, KVKK/GDPR/mağaza matrisi, sürdürülebilirlik)
- [docs/TECH_STACK_AND_ARCHITECTURE.md](docs/TECH_STACK_AND_ARCHITECTURE.md) — Kalıcı mimari hafıza: teknoloji envanteri, Tarayıcı Destek Politikası, `v8.0.0` "Herkes İçin 2026" modüler çekirdek/ECMA-376 `.xlsx`/6 persona/WCAG AAA `@layer`, `v7.0.0` "Tek Bakışta Sade Finans" 4+1 arayüz & 7 tema, `v6.0.0` A-Z Modern Web Platformu & Sade Bankacılık, `v5.2.0` Garanti x Papara Hesap Hareketleri, `v5.1.0` Sade Alım Kontrolü & Store MSIX/SAC, `v5.0.0` Relay/LAN/`.vardenk`/Web Portalı, `v4.5.0` `.bp-wizard-*`, mat Zümrüt Banka 2026, Seçenek 2, E2EE, 10k `SQLite` ve CI kapıları
- [docs/ROADMAP.md](docs/ROADMAP.md) — Uzun vadeli geliştirme yol haritası
- [docs/PLAY_STORE_CHECKLIST.md](docs/PLAY_STORE_CHECKLIST.md) — Google Play Console yayın kontrol listesi
- [docs/PRIVACY_POLICY.md](docs/PRIVACY_POLICY.md) — Türkçe ve İngilizce Gizlilik Politikası (`destek@vardenk.app`)
- [SECURITY.md](SECURITY.md) — Güvenlik açığı bildirim ve koruma politikası
- [CONTRIBUTING.md](CONTRIBUTING.md) — Geliştirici katkı ve doğrulama rehberi
- [SUPPORT.md](SUPPORT.md) — Kullanıcı destek, kurtarma ve anonim tanılama rehberi
- [packaging/winget/README.md](packaging/winget/README.md) — Windows Winget yayın kiti kılavuzu
- [AGENTS.md](AGENTS.md) — Yapay zekâ ve geliştirici çalışma sözleşmesi
- [CLAUDE.md](CLAUDE.md) — Uyumluluk giriş kapısı

</details>
