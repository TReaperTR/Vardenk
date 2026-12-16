# Sürüm Günlüğü (CHANGELOG)

**Vardenk** (eski adıyla BütçePro) için tüm önemli değişiklikler bu dosyada SemVer
(Anlamsal Sürümleme) düzeninde ve Keep a Changelog yapısında kayıt altına alınır.

---

## Yıllık Karşılaştırma güncellemesi — 16 Aralık 2026

- **Geçen yılla aynı dönem karşılaştırması:** Planlama > Yıllık ekranında, seçili yılın geçen yıla ait verisi varsa yıllık KPI kartlarının altında kompakt `#yearlyComparisonCard` görünür. Seçili yıl geçmiş bir yılsa 12 ayın tamamı, içinde bulunulan yılsa seçili ayın sonuna kadar olan aylar (gelecekteki aylar hariç) iki yılda aynı dönem için karşılaştırılır. Gelir, Gider ve Net kartlarında bu yıl / geçen yıl / fark (TL ve %) ile tasarruf oranı farkı (puan) gösterilir; ayrıca en çok artan ve en çok azalan gider kategorisi tek satırda yazar. Geçen yıl verisi yoksa kart hiç çizilmez.
- **Saf hesaplama fonksiyonu:** Yıllık aynı dönem karşılaştırması, bağımsız yardımcı modüldeki (`src/core/vardenk-insights.mjs` içindeki `VardenkInsights`) yeni saf `compareYearlyTotals` fonksiyonuyla hesaplanır.
- **Anomali şeridi iyileştirmeleri:** Sağlık anomali şeridindeki "İşlemleri Gör" bağlantısı eski kategori, marka, yöntem, arama ve görünmemiş filtrelerini sıfırlayıp yalnızca o ayın giderlerini gösterir. Sabit gider listesi çekirdek varsayılanlarıyla birleştirilir ve Türkçe büyük İ (ör. KİRA) doğru tanınır; anomali motoru tek bozuk işlemde tüm uyarıyı kaybetmez.
- **Yeni test ve sürüm:** Test #55 sıkılaştırıldı ve yıllık karşılaştırma için Test #56 eklendi; mevcut 55 kontrol korunup toplam 56/56 kontrole çıkılıyor (Test #56). Sürüm numarası 8.0.0 olarak aynı kalıyor.

---

## Akıllı Uyarılar güncellemesi — 16 Aralık 2026

- **Normalin üzerinde harcama uyarısı:** Alım Kontrolü > Sağlık & Öneriler ekranında yalnızca gerçek bir sapma varsa kompakt bir uyarı şeridi görünüyor. Seçili ayın ilk günleri (bu aysa bugüne kadar, geçmiş aysa tüm ay) önceki 3 ayın aynı gün aralığıyla kategori bazında karşılaştırılıyor; kira, fatura, taksit gibi sabit giderler hesaba katılmıyor. Kategoride en az 2 dolu taban ay varsa bu ayların ortalaması (medyan) alınıyor; bu ayın tutarı ortalamanın 1,6 katından fazla ve en az 1.000 TL üstündeyse en fazla 2 satır halinde kategori adı, bu ay tutarı, son aylar ortalaması ve +% oranı gösteriliyor. "İşlemleri Gör" bağlantısı ilgili işlemlere götürüyor; sapma yoksa hiçbir şey çizilmiyor.
- **Sade Mod'da daha sade Birikim ekranı:** Sade Mod açıkken Birikim > Varlıklarım ekranındaki 4'lü canlı piyasa şeridi kapalı bir "Piyasa ayrıntıları" başlığı altına alınıyor; varlık listesi ve toplam birikim görünür kalıyor. Sade Mod kapalıyken eski görünüm aynen korunuyor.
- **Saf hesaplama fonksiyonu:** Harcama anomalisi hesabı yeni bir modül açılmadan mevcut bağımsız yardımcı modüle (`src/core/vardenk-insights.mjs` içindeki `VardenkInsights`) saf bir fonksiyon (`detectSpendingAnomalies`) olarak eklendi.
- **Yeni test ve sürüm:** İki yeni davranış otomatik testlerle doğrulanıyor; mevcut 54 kontrol korunup yeni testle toplam 55/55 kontrole çıkılıyor (Test #55). Sürüm numarası 8.0.0 olarak aynı kalıyor.

---

## Sadelik güncellemesi — 16 Aralık 2026

- **Sade Mod artık gerçekten sade:** Sade Mod açıkken Genel Bakış ekranındaki "Bütçeler" halkaları ve "Ay özeti" karşılaştırma tablosu artık tek bir kapalı "Ayrıntılar" başlığı (Bütçeler ve ay karşılaştırması) altında geliyor; istersen dokunup açabilirsin. Üstteki günlük harcama payı, yaklaşan ödemeler ve varsa hedef kumbarası görünür kalıyor. Böylece emekli veya genç gibi sade kullanımı seçen kişilerin ekranı kısalıyor.
- **Tekrarlayan harcamalarda zam etiketi:** Markalar & Abonelikler ekranında birden fazla ayda tekrar eden bir harcamanın son ay ortalaması ilk aya göre yüzde 3 ve en az 1 TL artmışsa kartta "Zam: %X" etiketi ile ilk ve son tutar gösteriliyor. "Aboneliğe Ekle" önerisi de artık son ay tutarını kullanıyor.
- **Kayıtlı aboneliklerde zam uyarısı:** Aktif aboneliklerde son iki ayın ödemesi karşılaştırılıyor; son ay önceki aya göre yüzde 3 ve en az 1 TL yüksekse "Zam" uyarısı önceki ve son tutarı, yüzdeyi ve yıllık ek maliyeti gösteriyor. "Yeni tutarı işle" düğmesiyle abonelik tutarı güncellenebiliyor ve bu işlem geri alınabiliyor.
- **Bağımsız hesaplama ve yeni testler:** Bu hesaplamalar uygulamanın içindeki yeni ve bağımsız bir yardımcı modülde (kendi başına çalışabilen küçük bir parça) toplandı; yeni davranışlar otomatik testlerle doğrulanıyor; mevcut 53 kontrol korunup yeni testle birlikte toplam 54/54 kontrole çıkılıyor. Sürüm numarası 8.0.0 olarak aynı kalıyor.

---

## Açık kaynak dağıtımı · 15 Aralık 2026

- [Tanıtım sayfası](https://treapertr.github.io/Vardenk/) ev bütçesiyle dükkân kasasını iki geri alınabilir örnekle anlatıyor. Beş bilgisayar görünümü ve altı telefon modu, uygulamanın örnek kayıtlarıyla gösteriliyor.

- Vardenk 8.0.0 kaynakları ilk kez ayrı bir herkese açık depoda sunuldu. Aşağıdaki eski sürüm notları uygulamanın gelişimini anlatır. Bu depodaki herkese açık yayın geçmişi bugün başlar.
- Paket kimlikleri ve depolama anahtarları korundu. Destek ve güncelleme bağlantıları Vardenk deposuna yönlendirildi. Kişisel bilgisayara bağlı görsel dosya yolları kaldırıldı.
- Kaynak denetimi ile dağıtım işlemleri ayrıldı. Varsayılan dala gönderim site, mağaza veya imzalı paket yayımlamaz.
- MIT lisansı ve üçüncü taraf bildirimleri eklendi.

---

## [8.0.0] — 2026-12-06

### Eklendi
- **2026 Modüler Çekirdek (`src/core/vardenk-{intl,store,xlsx,personas}.mjs` & `scripts/sync-core-modules.mjs`):**
  - **Sıfır Bağımlılıklı ES2023 Çekirdek Modülleri (`npm run build:core`):** 4 bağımsız modül (`vardenk-intl.mjs`, `vardenk-store.mjs`, `vardenk-xlsx.mjs`, `vardenk-personas.mjs`) idempotent `scripts/sync-core-modules.mjs` (ve `scripts/sync-web.mjs`) ile `vm.Script` doğrulamalı IIFE olarak `kisisel_muhasebe.html` içine (`<!-- VARDENK_CORE_MODULES_START -->` ... `<!-- VARDENK_CORE_MODULES_END -->`) gömülerek %100 çevrimdışı tek kaynak ilkesi korundu.
  - **`VardenkIntl` (`src/core/vardenk-intl.mjs`):** Önbellekli `Intl.NumberFormat('tr-TR')`, `Intl.DateTimeFormat('tr-TR')` ve `Intl.RelativeTimeFormat('tr-TR', { numeric: 'auto' })` (`formatCurrency`, `formatNumber`, `formatMonthLabel`, `formatShortDate`, `formatFullDate`, `formatRelativeDays` -> `'bugün'`, `'yarın'`, `'3 gün sonra'`).
  - **`VardenkStore` (`src/core/vardenk-store.mjs`):** Hafif reaktif `signal`/`computed`/`effect`/`batch` + `AbortController` tabanlı `createViewScope()` (`_activeViewScope` ile her görünüm geçişinde sızıntısız dinleyici temizliği ve `window.VardenkAppSignals`).
  - **Gerçek ECMA-376 OOXML `.xlsx` Dışa Aktarımı (`src/core/vardenk-xlsx.mjs`):** Eski SpreadsheetML XML yerine saf sıfır-bağımlılıklı PKZIP (`PK\x03\x04`, CRC-32, `[Content_Types].xml`, `xl/styles.xml`, `xl/sharedStrings.xml`, 8 sayfalık `xl/worksheets/sheet1..8.xml`) üreten `VardenkXlsx` (`buildWorkbookBytes`, `buildWorkbookBlob`, `verifyXlsxMagic`) ve `exportWorkbookAsXlsx()` (`Vardenk-Finans-Raporu-<YYYY-MM>.xlsx`; `exportWorkbookAsExcelXml` geriye dönük uyumlu alias olarak korundu).
  - **6 Türkçe Uyarlanabilir Persona & Dinamik Göreli Tarihler (`src/core/vardenk-personas.mjs`):** `personal` (Bireysel), `business` (Esnaf / Bakkal), `family` (Ev Ekonomisi), `retiree` (Emekli / 65+), `student` (Üniversiteli) ve `teen` (Genç / Harçlık) profilleri; `createRelativeDates(now)` ile örnek verideki tüm sabit tarihler kaldırılıp her açılışta içinde bulunulan ay + önceki 2 ay otomatik üretilir; `buildPersonaStarterData(...)` kategori bütçe limitlerini gerçek gelir/harçlığa göre orantılı ölçekler, `business` kurulumunda cüzdan/geliri `profileId: 'business'` ile etiketler ve genç/öğrencide sahte yetişkin hedeflerini temizler.
- **Herkes İçin 2026 — Evrensel Erişim, WCAG AAA `fontScale`, CSS `@layer` & Popover API (`kisisel_muhasebe.html`, `scripts/build-css.mjs`, `web-mobile/mobile-safe-area.css`):**
  - **2026 CSS `@layer` & WCAG AAA Erişim:** `<style>` başında `@layer reset, tokens, base, components, tailwind, overrides;`, `vendor/app-tailwind.css` `@layer tailwind` ve `web-mobile/mobile-safe-area.css` `@layer overrides` katmanına alındı. 3 seviyeli `state.settings.fontScale` (`normal` `16px` / `large` `18.5px` / `xlarge` `21.5px`, `#v8FontScaleBar`, `font-size: max(16px, 1rem)`, en az `12px` alt yazılar), `@media (pointer: coarse)` `48px` dokunma hedefleri, görünür `"Menü"` etiketli profil düğmesi ve aşamalı HTML Popover API (`popover="auto"` `#notifPopover` & `#v8QuickBudgetPopover`, `.hidden` yedeğiyle) eklendi.
  - **Kişiye Uyarlanan `Özet` & Üst Bar:** Üst barda `[Kişisel / Dükkân]` geçiş rozeti (`#v8ProfileBadgeBtn`), `#profileToolsDrawer` içinde `#v8FontScaleBar` + 6'lı `#v8DrawerPersonaGrid`, otomatik engelleyici modal açmadan `#sampleDataBanner` içinde 6 butonlu `#v8PersonaHeroStrip` ve 6 kartlı `#onboardingModal` (`#obSalaryDay` dahil). İşletme modunda en üstte `#v8ShopActionBar` (`+ Nakit Satış`, `+ POS Satış`, `+ Veresiye Yaz`, `Gün Sonu Kasa`) + `#v8ShopVeresiyeCard`; bireysel/aile/emekli/öğrenci/genç modlarında `#v8SafeSpendHero` (`Gelir - Harcanan - Bekleyen Fatura = Cebinde Rahat Kalan` + günlük harcama payı + `#v8DashAffordBtn` + emekli maaş günü sayacı), doğrudan `Özet` üzerinde `#v8UpcomingBillsCard` (tek dokunuşta `Ödedim` + göreli gün) ve `#v8ActiveGoalDashCard` (`+50/+100/+200 TL` kumbara çipleri) eklendi.
  - **Akıllı Hızlı İşlem (`#txFastSheet`), `Birikim` & Sade Türkçe:** Akıllı varsayılan kategori (`Market & Gıda` / son kullanılan), mobil `#txAmount` odağı, persona uyumlu `#txFastQuickChips`, `#txFastMethodStrip` (`Nakit`/`Banka Kartı`/`Kredi Kartı` + `Bugün`/`Dün` + `#txFastWalletSelect`), `#txFastIncomeChips`, satır içi `Ortak Böl` (`#txFastSplitStrip` `Tek | /2 | /3 | /4` + `#txFastSplitDebtCb` otomatik alacak kaydı) ve `min-h-[48px]` `#txFastCategoryList` (`Sağlık & İlaç (Eczane)` üst sıralarda). `#v7MiniMarketsRow` içine **`Çeyrek Altın`** eklendi, `#invAvg` isteğe bağlı oldu (boşsa bugünkü kurdan doldurulur), `teen`/`student` veya `0` yatırımda `Hedefler` varsayılan açılır, `#affordPresetStrip` persona'ya göre filtrelenir ve `#v7BudgetRingsRail` net `"kaldı"`/`"aşıldı"` etiketi + `#v8QuickBudgetPopover` satır içi limit düzenleme sunar.

### Değiştirildi
- **Sade Türkçe Temizliği & Sade Mod Düzeltmesi:** `Kümülatif harcama hızı` -> `Aylık Harcama Seyri`, `Q15` -> `Hızlı Giriş`, `Z-Özet` -> `Gün Sonu Kasa Özeti`, `Sıfır Tabanlı Bütçe / Atanmamış Bakiye` -> `Aylık Bütçe Dağılımı / Dağıtılmamış Tutar`, `Amortisman` -> `Yıpranma / Geri Ödeme`, kişisel modda `Veresiye` -> `Ortak Hesap & Borç/Alacak` olarak sadeleştirildi; Sade Mod 4. alt sekmesinin (`Kartlar`) sürpriz şekilde `#affordModal` açması kaldırıldı.
- **Sürüm, Mağaza, Web Portalı & Doğrulama Senkronizasyonu (`v8.0.0` / `versionCode 27` / `53/53` QA / `22/22` JUnit):**
  - Tüm sürüm kaynakları `8.0.0` / Android `versionCode 27` (`27L`, `Vardenk-Android/8.0.0`, `pluginFallbackMetadata_matchesV800AndVersionCode27`, `fastlane/metadata/android/{tr-TR,en-US}/changelogs/27.txt`), Service Worker `butcepro-shell-v8.0.0`, Windows çıktıları `Vardenk-Setup-8.0.0.exe` / `Vardenk-8.0.0-Portable.exe` / `Vardenk-Store-8.0.0-x64.appx`, Winget Manifest `1.6.0` (`packaging/winget/`), `public-config.json`, `site/{index,download,support,terms}.html` ve `web-mobile/privacy.html` ile eşitlendi.
  - QA paketi `53/53` (`Test #53`: v8.0.0 `src/core/` modülleri, gerçek `.xlsx` PKZIP/ECMA-376 doğrulaması, dinamik tarihler, 6 persona + orantılı bütçe + işletme `profileId`, CSS `@layer`, WCAG AAA `fontScale`, `48px` dokunma, Popover API ve `v8` Özet/Hızlı İşlem akışları), `qa:ui-audit` `32/32` (`warningsCount=0`), geniş Electron 45 `qa:e2e` ve Android `22/22` JUnit kapısıyla doğrulandı.

---

## [7.0.0] — 2026-12-06

### Eklendi
- **"Tek Bakışta Sade Finans" — 4+1 Sakin Gezinme, 3 Öğeli Üst Bar & Birleşik `#profileToolsDrawer` (`kisisel_muhasebe.html` & `web-mobile/mobile-safe-area.css`):**
  - **4+1 Sakin Gezinme Kabuğu:** Mobil alt çubuk (`#mobileBottomNav`) `Özet` (`dashboard`), `İşlemler` (`transactions`), merkezi `+` (`#mobileBottomAddBtn`), `Kartlar` (`installments`) ve `Birikim` (`investments`) olarak yenilendi (`primaryMobileViews`, `span:not(.mnav-ico)` i18n uyumlu). İnce sol yan menü (`#sidebar`, `14.5rem`) `#sidebarAddTxBtn`, 4 ana hedef ve varsayılan kapalı `<details id="sidebarToolsDisclosure" class="bp-disclosure">` ("Diğer Araçlar & Ayarlar") içinde kalan 8 ikincil sekmeyi barındırır (`#mainNav .nav-item[data-view] >= 12` korunur).
  - **3 Öğeli Sakin Üst Bar & `#profileToolsDrawer`:** Masaüstü (`#desktopTopbar`) ve mobil (`#mobileTopHeader` — ay seçici doğrudan üst bar ortasına alınarak ~44px alan kazanıldı) üst çubuklar 3 sakin öğeye indirildi: başlık, `< Ay Yıl >` kapsülü, bildirim çanı + yuvarlak profil avatar butonu (`#desktopProfileMenuBtn` / `#mobileProfileMenuBtn`). Tüm yardımcı araçlar (profil, Sade Mod, gizlilik, bulut eşitleme, yazdır, kilit, 7 tema `#paletteSwitcher`, yoğunluk, kompakt Finansal Skor ve 8 ikincil araca `[data-profile-tool-view]` erişimi) mevcut DOM ID'leriyle tek birleşik `#profileToolsDrawer` çekmecesinde toplandı; `#sampleDataBanner` tek satıra indirilip `#dismissSampleBannerBtn` eklendi.
  - **7. Tema — "Gece İndigo" (`indigo`):** `#0A0B10` koyu tuval ve `#7C83FF`/`#6366F1` aksanlı, yalnız `color-mix(in oklab, ...)` yükselti katmanlı 7. tema (`[data-palette="indigo"]`, `PALETTE_STATUS_COLORS`, `getCurrentThemeInfo()`, `web-mobile/native-runtime.js` durum çubuğu, `#paletteSwitcher`, `#settingsPaletteGrid`, `#onboardingModal`) eklendi (1 açık + 6 koyu = 7 tema).
- **Kümülatif Harcama Hızı, Bütçe Halkaları, Ay Özeti & Bekleyen Bildirim Onay Çubuğu (`renderDashboard`):**
  - **`#v7PendingNotifBar` & `window.VardenkPendingNotif`:** Gelen/bekleyen banka harcama bildirimlerini üstte sakin onay çubuğunda (`[Ekle]` / `[Düzenle]` / `[×]`) gösterir (`enqueue`, `confirm`, `edit`, `dismiss`, `list`).
  - **2 Sütun Sakin `Özet` Akışı:** `computeCumulativeSpendSeries()` ile bu ay katı vs geçen ay kesik çift eğri inline SVG kümülatif harcama hızı grafiği (`#v7SpendPaceCard`), 2 eşit `Gelir | Kalan` mat kartı (`#v7IncomeRemainStrip`), zamanlama çizgili (`paceTodayMarker`) aylık bütçe teşhisi (`#v7MonthlyBudgetCard`), yatay kaydırılabilir dairesel SVG kategori bütçe halkaları (`#v7BudgetRingsRail`), `Abonelikler` + `Toplam gider` + 4 sütunlu ince çizgili `Kategori | Bu Ay | Önc | Fark` karşılaştırma tablosu (`#v7MonthSummaryCard`) ve varsayılan kapalı `<details id="dashMoreToolsDisclosure" class="bp-disclosure">` altında tüm mevcut hızlı giriş (`#q15Form`), hesaplar, kurlar ve veresiye araçları eklendi.
- **2 Dokunuşta Hızlı `+` Kayıt (`#txFastSheet`), Kaydırılabilir `Kartlar` Karuseli & Birleşik `Birikim` / `Hedefler`:**
  - **2 Dokunuşta Hızlı `+` Modal (`#txModal` / `#txFastSheet`):** Yeni işlemde varsayılan `#txFastSheet` açılır (`Gider`/`Gelir`, büyük `#txAmount` + `+100/+250/+500/+1.000` çipleri, dairesel renkli ikonlu `#txFastCategoryList` `>= 44px`, boş bırakılırsa kategori adıyla tamamlanan opsiyonel `#txTitle`, anında görünür `#txSubmitBtn`); `#txDetailedToggleBtn` veya düzenleme modunda mevcut 3 adımlı `#txWizardStepper` açılır.
  - **Kaydırılabilir `Kartlar` (`#v7CardCarousel` & `#v7SelectedCardPanel`):** Çift üst sekme yığını tek temiz satıra indi (`#cardsSubTabs` korunur); yatay `scroll-snap` `#v7CardCarousel` + `#v7CardCarouselDots` ile seçilen kart için çok renkli limit kullanım barı (`Ekstre` + `Bu dönem` + `Gelecek taksit`), 2x2 mat döküm kutusu, `[Ekstre yükle]` / `[Ödeme yap]` ve `Bu dönem harcamaları` + taksit ilerleme noktaları (`• • • ○ ○ ○`) eklendi.
  - **Birleşik `Birikim` (`Varlıklarım` + `Hedefler` + `#v7GoalSheetModal`):** `state.savingsGoals` (`includeInNetWorth` net varlık entegrasyonu) eklendi; `#investmentsSubTabs` altında `#v7MiniMarketsRow` (`Dolar`/`Euro`/`Altın` sparkline), `#v7SavingsUnifiedCard`, `[data-inv-panel="goals"]` içinde `#v7NetWorthCard`, katlanabilir `<details id="v7InflationDisclosure" class="bp-disclosure">` (`Enflasyon verisi`), dairesel SVG `%` halkalı ve `%25 %50 %75 %100` kilometre taşlı `#v7GoalsSection` ile `openAccessibleModal` tabanlı `#v7GoalSheetModal` (`Ekle`/`Çek`, 8 tek renkli SVG ikon, 6 renk seçici) eklendi.

### Değiştirildi
- **Sürüm, Mağaza, Web Portalı & Doğrulama Senkronizasyonu (`v7.0.0` / `versionCode 26` / `52/52` QA / `22/22` JUnit):**
  - Tüm sürüm kaynakları `7.0.0` / Android `versionCode 26` (`26L`, `Vardenk-Android/7.0.0`, `pluginFallbackMetadata_matchesV700AndVersionCode26`, `fastlane/metadata/android/{tr-TR,en-US}/changelogs/26.txt`), Service Worker `butcepro-shell-v7.0.0`, Windows çıktıları `Vardenk-Setup-7.0.0.exe` / `Vardenk-7.0.0-Portable.exe` / `Vardenk-Store-7.0.0-x64.appx`, Winget Manifest `1.6.0` (`packaging/winget/`), `public-config.json`, `site/{index,download,support,terms}.html` ve `web-mobile/privacy.html` ile eşitlendi.
  - `web-mobile/mobile-safe-area.css` yalnız `color-mix(in oklab, ...)` kurallarıyla `#v7CardCarousel`, `#v7BudgetRingsRail`, `#v7MiniMarketsRow`, `#v7SpendPaceCard`, `#v7MonthSummaryCard`, `#v7PendingNotifBar`, `#txFastCategoryList`, `#profileToolsDrawer` ve `#v7GoalSheetModal` için `390x844` sıfır yatay taşma ve Android 15 IME / `visualViewport` klavye korumasıyla güncellendi.
  - QA paketi `52/52` (`Test #52`: v7.0.0 "Tek Bakışta Sade Finans" 4+1 kabuk, `indigo` 7. tema, `#v7SpendPaceCard`/`#v7BudgetRingsRail`/`#v7MonthSummaryCard`/`#v7PendingNotifBar`, `#txFastSheet`, `#v7CardCarousel`, `state.savingsGoals` & `#v7GoalSheetModal`), `qa:ui-audit` `32/32` (`warningsCount=0`), geniş Electron 45 `qa:e2e` ve Android `22/22` JUnit kapısıyla doğrulandı.

---

## [6.0.0] — 2026-12-03

### Eklendi
- **A-Z Modern Web Platformu, Erişilebilirlik (`VardenkA11yFormSync`) & INP Performansı (`kisisel_muhasebe.html`, `web-mobile/mobile-safe-area.css`, `site/`):**
  - **Tarayıcı Destek Politikası (Browser Support Policy):** `AGENTS.md` ve `CLAUDE.md` içine resmi destek kapsamı (Electron 45 Chromium `>= 136`, Android System WebView `>= 120`, Baseline Widely Available + sıfır-CDN yedeğiyle Newly Available) eklendi.
  - **Renk Şeması & OS-Duyarlı Tema:** Uygulama ve `site/{index,download,support,terms}.html` sayfalarına `<meta name="color-scheme" content="light dark" />`, `:root` `color-scheme` + `:has(> head > meta[name="color-scheme"]...)` ve `site/` tarafında 2 durumlu OS-duyarlı `light-dark(...)` (`vardenk_site_theme` + `storage` olayı senkronu) eklendi (`legacy-scan` 8 `dark-mode-toggle` bulgusu sıfırlandı).
  - **WCAG Erişilebilirlik, Semantik & Klavye:** Skip link (`.bp-skip-link` / `.visually-hidden`), `@media (forced-colors: active)`, `:focus-visible`, `accent-color: var(--accent)`, erişilebilir `scrollbar-color`, `:user-invalid` + `#vardenkLiveAnnouncer` + `VardenkA11yFormSync` (`aria-invalid` senkronu), `inputmode="decimal"`, `enterkeyhint="search"`, `<search>` landmark, dinamik `document.title`, `wireAccessibleTablist` (`ArrowLeft`/`ArrowRight`/`Home`/`End`), WCAG 1.4.1 şekil göstergeli sekmeler + `.bp-h-scroll-fade`, odaklanabilir `tabindex="0" role="region"` tablo kapsayıcıları (`#excelSheetTableWrap`, `#loanScheduleCollapse`, `#yearlyTableCollapse`), `ariaNotify` + hover/odakta duraklayan kapatılabilir `showToast` ve `site/download.html` üzerinde declarative `command="--copy" commandfor="..."` (eski tarayıcı click yedeğiyle) eklendi.
  - **Tipografi, Düzen & INP (`yieldToMain`):** `scroll-padding-top/bottom`, `overflow-wrap: break-word`/`anywhere`, `text-wrap: balance/pretty`, progresif `corner-shape: squircle`, not `<textarea>` `field-sizing: content`, `@media (pointer: coarse)` `>= 44px` dokunma hedefleri, `@media (hover: none)` satır aksiyon görünürlüğü, `yieldToMain()` (`scheduler.yield()` + `setTimeout(0)` yedeği; 10k CSV/XLSX, çift işlem tarama ve SQLite yeniden indeksleme), `.bp-tx-item` `content-visibility: auto; contain-intrinsic-block-size: auto 4.5rem` ve grafik kutularında `contain: layout style paint` eklendi.
  - **Güvenlik Başlıkları (`desktop/electron-main.cjs` & `scripts/build-public-site.mjs`):** `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Cross-Origin-Resource-Policy: same-origin`, masaüstünde `Permissions-Policy: camera=(), geolocation=(), microphone=(), payment=(), usb=()`, web portalı `_headers` dosyasında `Strict-Transport-Security: max-age=31536000; includeSubDomains` ve CSP `form-action 'self'` eklendi.
- **Sade Bankacılık Turu & Yerel `.bp-disclosure` Akordeon Sistemi (`kisisel_muhasebe.html` & `web-mobile/mobile-safe-area.css`):**
  - Yerel `<details class="bp-disclosure">` (`::details-content`, `interpolate-size: allow-keywords`, `transition-behavior: allow-discrete`, dönen `::before` şevronu) sistemi eklendi.
  - **Kartlar & Taksitler (`#cardsSubTabs`):** `Kartlarım` / `Taksit Planları` segmente alt sekmeleri (`[data-cards-panel="cards|installments"]`, her iki panel DOM'da korunur) ve `.bp-disclosure` içinde "Gelecek 6 Ay Taksit Düşüşü" eklendi.
  - **Ayarlar, Takvim & Kategoriler:** 4 `#settingsSubTabs` altındaki ikincil bloklar `.bp-disclosure` akordeonlarına toplandı (tüm mevcut DOM ID'leri korundu); Takvim üst KPI'ları tek sakin mat şeritte + `.bp-stmt-list` listesinde birleştirildi; Kategoriler üst bütçe kartı sadeleştirilip Gelir Başlıkları `.bp-disclosure` listesine taşındı.

### Değiştirildi
- **`legacy-scan` Sıfırlama (32 JS + 8 Dark Mode) & Chromium 565837690 `oklab` Düzeltmesi:**
  - `kisisel_muhasebe.html` içindeki 32 modern JS bulgusunun tamamı temizlendi: IME güvenli Enter (`e.isComposing || e.keyCode === 229`), kopyasız `.toSorted()`/`.toReversed()` (11 nokta), DOM temizleme `replaceChildren()` (8 nokta), `structuredClone()` (13 nokta) ve sıkı UTF-8 Base64 `decodeBase64Utf8Strict` (`TextDecoder('utf-8', { fatal: true })`, `VDK-RELAY:` & `BP-SYNC:`).
  - Chromium bug 565837690 (nötr/düşük kroma pembe tonlama) düzeltmesi olarak `kisisel_muhasebe.html` ve `web-mobile/mobile-safe-area.css` içindeki tüm `color-mix(in oklch, ...)` ifadeleri **`color-mix(in oklab, ...)`** ile değiştirildi.
- **Sürüm, Mağaza & Doğrulama Senkronizasyonu (`v6.0.0` / `versionCode 25` / `51/51` QA / `22/22` JUnit):**
  - Tüm sürüm kaynakları `6.0.0` / Android `versionCode 25` (`25L`, `Vardenk-Android/6.0.0`, `fastlane/metadata/android/{tr-TR,en-US}/changelogs/25.txt`), Service Worker `butcepro-shell-v6.0.0`, Windows çıktıları `Vardenk-Setup-6.0.0.exe` / `Vardenk-6.0.0-Portable.exe` / `Vardenk-Store-6.0.0-x64.appx`, Winget Manifest `1.6.0` (`packaging/winget/`), `public-config.json`, `site/` ve `web-mobile/privacy.html` ile eşitlendi.
  - QA paketi `51/51` (`Test #51`: A-Z Modern Web Platformu, `legacy-scan` sıfırlama, `color-mix(in oklab, ...)`, `#cardsSubTabs`, `.bp-disclosure`, `VardenkA11yFormSync` & `yieldToMain`), `qa:ui-audit` `32/32` (`warningsCount=0`), geniş Electron 45 `qa:e2e` ve Android `22/22` JUnit kapısıyla doğrulandı.

---

## [5.2.0] — 2026-12-03

### Eklendi
- **Garanti BBVA x Papara Sade Hesap Hareketleri (`kisisel_muhasebe.html` & `web-mobile/mobile-safe-area.css`):**
  - Kalabalık **Gelir & Gider Defteri** ekranı 4 ayrı kutudan 2 ferah mat bankacılık yüzeyine indirildi:
    1. **Tek Birleşik Bankacılık Kontrol Kartı:** Üst satırda 3 segmente tür sekmesi **`#txTypeQuickTabs`** (`Tümü` / `Giderler` / `Gelirler`, `#filterType` ile tam senkron) ve sağda yalnız 2 temiz düğme (`#txQuickAddToggleBtn` `+ Hızlı Satır` ve `#openStmtImportBtn` `Ekstre Yükle`); 2. satırda `#filterSearch`, `#filterScope`, hem masaüstü hem mobilde görünür **`#txFilterToggleBtn`** (`Filtreler`), kompakt görünüm çubuğu (`Liste`/`Takvim`/`Excel ->`) ve koşullu `#resetTxFiltersBtn`; alt ince çizgide satır içi sakin Nakit Akışı özeti (`Gelir` · `Gider` · `Net` + `3px` oran çubuğu + **`#txBulkModeToggleBtn`** `Seç`/`Seçimi Bitir`).
    2. **İstekle Açılan Çekmeceler:** `#inlineQuickTxForm` (`.bp-form-drawer hidden`, DOM'da korunur) ve `#mobileTxFilterDrawer` (hem masaüstünde hem mobilde başlangıçta `.hidden`, `md:flex` kaldırıldı) yalnızca kullanıcı istediğinde açılır.
    3. **Birleşik Banka Ekstresi Akışı (`.bp-stmt-list`):** Ham 6 sütunlu masaüstü tablosu yerine masaüstü ve mobil tek ferah **`.bp-stmt-list` / `.bp-tx-item`** ekstre listesinde birleşti (`100` satır sayfalama, `Bugün`/`Dün` tarih başlıkları, `42px` marka rozetleri, normal kullanımda sıfır onay kutusu gürültüsü, masaüstünde sakin hover/odak satır aksiyonları ve daima görünür `#txSqlStatusStrip`).
    4. **Tıkla-Düzenle Tutar (`[data-tx-amt-trigger]` -> `[data-tx-inline-amt]`):** Varsayılan görünümde çıplak sayısal `<input>` yerine biçimlendirilmiş kalın tutar gösterilir; tıklandığında satır içi düzenleme kutusu açılıp odaklanır.
  - `web-mobile/mobile-safe-area.css` içine `#txTypeQuickTabs`, `#txQuickAddToggleBtn`, `#txBulkModeToggleBtn`, `#inlineQuickTxForm`, `#mobileTxFilterDrawer`, `.bp-stmt-list`, `.bp-tx-item` ve `[data-tx-amt-trigger]` için `390x844` sıfır taşma ve `>= 40px` dokunma alanı kuralları eklendi.

### Değiştirildi
- **Sürüm, Mağaza & Doğrulama Senkronizasyonu (`v5.2.0` / `versionCode 24` / `50/50` QA / `22/22` JUnit):**
  - Tüm sürüm kaynakları `5.2.0` / Android `versionCode 24` (`24L`, `Vardenk-Android/5.2.0`, `fastlane/metadata/android/{tr-TR,en-US}/changelogs/24.txt`), Service Worker `butcepro-shell-v5.2.0`, Windows çıktıları `Vardenk-Setup-5.2.0.exe` / `Vardenk-5.2.0-Portable.exe` / `Vardenk-Store-5.2.0-x64.appx`, Winget Manifest `1.6.0` (`packaging/winget/`), `site/` web portalı ve 3'lü gizlilik politikası (`Sürüm 5.2.0`, `3 Aralık 2026`) ile eşitlendi.
  - QA paketi `50/50` (`Test #50`: Garanti x Papara Sade Hesap Hareketleri sözleşmesi), `qa:ui-audit` `32/32` (`warningsCount=0`), geniş Electron 45 `qa:e2e` ve Android `22/22` JUnit kapısıyla doğrulandı.

---

## [5.1.0] — 2026-12-03

### Eklendi
- **Sade Alım Kontrolü & 3 Adımlı Alım Kararı Sihirbazı (`kisisel_muhasebe.html`):**
  - Kalabalık **Alım Kontrolü & Öneriler** ekranı ferah 3 segmente alt sekmeye (`#advisorSubTabs`: `Alım Kararı`, `Sağlık & Öneriler` canlı `${score}/100` rozetiyle, `Birikim & Enflasyon`) ve sağ üstte kompakt `#advisorOpenAffordModalBtn` (`5 Saniye Hızlı Test`) yapısına ayrıldı; tüm 3 panel (`#advisorPanelDecision`, `#advisorPanelHealth`, `#advisorPanelCalculators`) DOM'da korunup pasifken `.hidden` olur.
  - `#purchaseSimForm` gerçek **3 adımlı bankacılık sihirbazına** (`#simWizardStepper`, `#simWizardProgressFill`, `#simWizardModeBtn`, tıklanabilir `.bp-wizard-crumb` özetleri, `novalidate` + adım-farkındalı odaklama doğrulaması, canlı `#simLivePreview`) dönüştürüldü: `1. Ne Almak İstiyorsun?` -> `2. Ödeme Planı & Ek Gelir` -> `3. İhtiyaç Kontrolü & Karar` (`.bp-wizard-review-card` + `#simQuestionsToggleBtn`/`#simQuestionsPanel` + `Yeni Sorgu`); karar geçmişi `#simHistoryToggleBtn` / `#simHistoryDrawer` arkasına toplandı.
- **4 Yoğun Tablo & Form Yüzeyinin Sadeleştirilmesi (`kisisel_muhasebe.html` & `web-mobile/mobile-safe-area.css`):**
  - **Kredi Hesaplayıcı:** 5 girdili form 2 adımlı `#loanWizardShell` sihirbazına, 12–120 satırlık amortisman tablosu ise `#toggleLoanTableBtn` / `#loanScheduleCollapse` katlanabilir alanına taşındı.
  - **Aylık Planlama:** `#planMonthlyModeTabs` ile `Özet & 50/30/20` (`#planMonthlySummaryPanel`) ve `Tablo & Kırılımlar` (`#planMonthlyDetailsPanel`) olarak sadeleştirildi.
  - **Yıllık Planlama:** 12 aylık nakit akışı tablosu `#toggleYearlyTableBtn` / `#yearlyTableCollapse` arkasına katlandı (5 yıllık projeksiyon ve 3 yıllık KPI açık kalır).
  - **İstek Listesi (`#addWishForm`):** Mevcut `.hidden` çekmece sözleşmesi korunarak `novalidate` 2 adımlı sihirbaza (`1. Ürün & Link` -> `2. Fiyat & Öncelik`) dönüştürüldü.
  - `web-mobile/mobile-safe-area.css` içine tüm yeni sihirbaz, segmente sekme ve katlanabilir tablolar için `390x844` sıfır taşma ve `>= 40px` dokunma hedefi kuralları eklendi.
- **Windows 11 Akıllı Uygulama Denetimi (Smart App Control) Çözüm Paketi & `$0` Microsoft Store `.appx`/MSIX Hattı:**
  - `docs/WINDOWS_SECURITY_AND_SIGNING.md` (SmartScreen vs Windows 11 SAC farkı, öz-imzalı PFX sınırlaması ve 4 gerçek çözüm yolu: `$0` Microsoft Store `.appx`, `$0` SignPath Foundation, ticari CA / Azure Artifact Signing, anında engelsiz Edge/Chrome Masaüstü PWA + WDSI itirazı) eklendi.
  - Sıfır dış paketli Store görsel üreticisi (`scripts/generate-store-assets.mjs` -> `build/appx/*.png`, `npm run pc:store-assets`), temiz `< 5 MB` `app.asar` Store yapılandırması (`electron-builder.store.yml`), `.appx`/MSIX paketleyici (`scripts/build-msix.mjs`, `npm run pc:msix` -> `dist/store/Vardenk-Store-5.1.0-x64.appx` + `dist/store/SHA256SUMS.txt`) ve `.github/workflows/windows-msix.yml` iş akışı eklendi.
  - `scripts/sign-windows.mjs` içine `resolveArtifactSigningConfig()` (`AZURE_SIGN_*`), `diagnoseSmartAppControlReadiness(filePath)` ve `--diagnose` CLI bayrağı; `electron-builder.yml` içine `requestedExecutionLevel: asInvoker` & `deleteAppDataOnUninstall: false`; `.github/workflows/windows-exe.yml` içine Azure Artifact Signing + `--diagnose` adımı eklendi.
  - Web portalı (`site/download.html`, `site/support.html` `#akilli-uygulama-denetimi`, `site/index.html`) Windows 11 Akıllı Uygulama Denetimi için 10 saniyede engelsiz Edge/Chrome Masaüstü PWA (`./app/`) kurulum rehberi ve yeni 3 adımlı Alım Kararı vurgusuyla güncellendi.

### Değiştirildi
- **Sürüm, Mağaza & Doğrulama Senkronizasyonu (`v5.1.0` / `versionCode 23` / `49/49` QA / `22/22` JUnit):**
  - Tüm sürüm kaynakları `5.1.0` / Android `versionCode 23` (`23L`, `Vardenk-Android/5.1.0`, `fastlane/metadata/android/{tr-TR,en-US}/changelogs/23.txt`), Service Worker `butcepro-shell-v5.1.0`, Windows çıktıları `Vardenk-Setup-5.1.0.exe` / `Vardenk-5.1.0-Portable.exe` / `Vardenk-Store-5.1.0-x64.appx`, Winget Manifest `1.6.0` (`packaging/winget/`) ve 3'lü gizlilik politikası (`Sürüm 5.1.0`, `3 Aralık 2026`) ile eşitlendi.
  - QA paketi `49/49` (`Test #49`: Sade Alım Kontrolü 3 adımlı karar sihirbazı, 4 sadeleştirilmiş tablo/form ve Windows Store MSIX / SAC tanılama sözleşmesi), `qa:ui-audit` `32/32` (`warningsCount=0`), geniş Electron 45 `qa:e2e` ve Android `22/22` JUnit kapısıyla doğrulandı.

---

## [5.0.0] — 2026-12-02

### Eklendi
- **Sıfır-Bilgi Herkese Açık Bulut Eşitleme Sunucusu (`cloud-relay/`) & Çoklu Eşitleme Merkezi (`VardenkSyncAdapters`):**
  - Sıfır harici bağımlılıklı (saf Node.js 24 + yerleşik `node:sqlite` WAL) `cloud-relay/` sunucusu (`protocol.mjs`, `server.mjs`), Cloudflare Workers + KV dağıtım katmanı (`worker.mjs`, `wrangler.toml`) ve konteyner paketi (`Dockerfile`, `docker-compose.yml`, `.env.example`, `README.md`) eklendi. Sunucu düz metin yükleri `HTTP 422 PLAIN_TEXT_FORBIDDEN` ile reddeder; yalnızca `vardenk-e2ee-v1` şifreli zarfını, tuzlu sabit-zamanlı `syncKey` özetini, `ETag` (`304` / `409`), `5 MB` (`413`) sınırını ve IP başına hız sınırını uygular.
  - `kisisel_muhasebe.html` içine tek sözleşmeli `window.VardenkSyncAdapters` (`github-gist`, `vardenk-relay`, `lan-direct`) ve Ayarlar > Eşitleme üstüne tüketici dostu `#syncProviderTabs` eklendi (`VDK-RELAY:` QR/kod eşleştirme + mevcut `#cloudSyncForm` / `BP-SYNC:` / `#syncE2eeCard` akışları sıfır kırılmayla korundu).
- **Aynı Wi-Fi Doğrudan LAN Eşitleme (`scripts/pc-server.mjs`) & Parolalı Taşınabilir `.vardenk` Yedek (`VardenkPortableBackup`):**
  - `scripts/pc-server.mjs` içine `/api/lan-sync/status`, loopback korumalı `/api/lan-sync/start` (6 haneli tek kullanımlık PIN + 15 dk oturum) ve özel LAN IPv4 + sabit-zamanlı doğrulama + `5` hatalı denemede `429` kilitli `/api/lan-sync/exchange` eklendi.
  - `window.VardenkPortableBackup` (`exportEncryptedBlob` / `importEncryptedBlob`) ile hesap gerektirmeyen, derin sır temizlikli ve `AES-256-GCM` parolalı `.vardenk` dosya yedekleme/taşıma akışı (`#exportEncryptedFileBtn`, `#importEncryptedFileInput`, erişilebilir `#vardenkFileModal` `Birleştir`/`Üzerine Yaz` + `Geri Al`) eklendi.
- **Herkese Açık Ürün Web Sitesi & Tarayıcı PWA Portalı (`site/`, `scripts/build-public-site.mjs`, `.github/workflows/deploy-web.yml`):**
  - Mat Zümrüt Banka 2026 dilinde tamamen çevrimdışı varlıklı `site/` ürün portalı (`index.html`, `download.html`, `terms.html`, `support.html`, `robots.txt`, `sitemap.xml`) ve tek komutla `dist/public-site/` + `/app/` PWA paketini üreten `scripts/build-public-site.mjs` (`npm run build:site`, sıkı CSP `_headers` + `.nojekyll`) eklendi.
  - Web tarayıcıları için mat `#pwaInstallBanner` kurulum şeridi ve `web-mobile/manifest.json` içine 3 uygulama kısayolu (`Yeni Gider`, `Alabilir miyim?`, `Gün Sonu Kasa`) eklendi.
- **Kullanım Koşulları, Anonim Tanılama, Çoklu Dil Temeli & İlk Kurulum 3 Persona:**
  - Erişilebilir `#termsModal` (KVKK 6698 özeti, yerel sahiplik ve yatırım tavsiyesi değildir beyanı), `#publicSupportCard` ve hiçbir finansal kayıt/token/PIN sızdırmayan `window.buildAnonymousDiagnostics()` (`#copyDiagBundleBtn`) eklendi.
  - `window.VARDENK_I18N` (`tr` varsayılan + `en`) çoklu dil temeli (`#langSelect`) ve `#onboardingModal` Adım 1'e 3 mat persona seçicisi (`[data-ob-persona="personal|business|family"]`) eklendi.
- **Genel Dağıtım, Topluluk & Mağaza Hazırlığı:**
  - `docs/PUBLIC_LAUNCH_ARCHITECTURE.md` (Mermaid sistem diyagramı, 4 kanal karşılaştırması, `0` -> `500.000` kullanıcı maliyet projeksiyonu, KVKK/GDPR/mağaza matrisi, etik sürdürülebilirlik ve harici çıkış adımları), `SECURITY.md`, `CONTRIBUTING.md`, `SUPPORT.md`, `.github/ISSUE_TEMPLATE/*.yml`, Windows Winget Manifest `1.6.0` kiti (`packaging/winget/`), Google Play Fastlane metadata (`fastlane/metadata/android/tr-TR` & `en-US`), `public-config.json` ve `electron-builder.yml` `mac` (`dmg`) + `linux` (`AppImage`, `deb`) hedefleri eklendi.

### Değiştirildi
- **Mat Yüzey Kuralı, Gizlilik Eşitlemesi, Sürüm & Doğrulama (`v5.0.0` / `versionCode 22` / `48/48` QA / `32/32` UI Audit `warningsCount=0` / `22/22` JUnit):**
  - Kart arkalarındaki parıltı ve imleç izli animasyonlar kaldırılarak tüm yüzeylerde sakin mat Zümrüt Banka 2026 görünümü standartlaştırıldı.
  - `docs/PRIVACY_POLICY.md`, `web-mobile/privacy.html` ve `#privacyPolicyModal` 3'lü eşitliği `v5.0.0` (`versionCode 22`, `2 Aralık 2026`, `destek@vardenk.app`, Sıfır-Bilgi Relay, Aynı Wi-Fi LAN, `.vardenk` ve `relayKey`/`syncKey`/`relayToken` sır izolasyonu) ile güncellendi.
  - Tüm sürüm dosyaları `5.0.0` / `versionCode 22` (`22L`), Service Worker `butcepro-shell-v5.0.0`, masaüstü çıktıları `Vardenk-Setup-5.0.0.exe` / `Vardenk-5.0.0-Portable.exe`, QA doğrulaması `48/48` (`Test #48`), izole `qa:ui-audit` `32/32` (`warningsCount=0`) ve Android `VardenkUnitTests.kt` `22/22` birim testine çıkarıldı.

---

## [4.5.0] — 2026-11-30

### Eklendi
- **Adım Adım Bankacılık Sihirbazları — Ortak `.bp-wizard-*` Tasarım Sistemi (`kisisel_muhasebe.html` & `web-mobile/mobile-safe-area.css`):**
  - Çok girdili ve yorucu formlar yerine modern banka uygulamalarındaki gibi ferah, veri kaybetmeden serbest ileri/geri gezilebilen ortak `.bp-wizard-*` adım sistemi (`.bp-wizard-shell`, `.bp-wizard-stepper`, `.bp-wizard-progress-track`/`.bp-wizard-progress-fill`, `.bp-wizard-step-btn`, `.bp-wizard-step-panel`, tıklanabilir özet rozeti `.bp-wizard-crumb`, son adımda `Düzenle` bağlantılı banka onay kartı `.bp-wizard-review-card` ve uzmanlar için `Tümünü Göster`/`Adım Adım` geçişli `.bp-wizard-mode-toggle`) eklendi.
  - Gizli adımlardaki HTML5 `required` kilidini (`An invalid form control is not focusable`) önlemek için `#txForm`, `#addCardForm` ve `#addInstallmentForm` formlarına `novalidate` ve adım-farkındalı JS odaklama/doğrulama eklendi; eksik alan varsa kullanıcı doğrudan ilgili adıma ve kutuya yönlendirilir.
  - **6 Karmaşık Akışın Adım Adım Dönüşümü (+ `#onboardingModal` Görsel Uyumu):**
    - **Yeni Gelir / Gider Ekle (`#txModal` — 3 Adım):** `1. Ne Ödemesi?` -> `2. Tutar & Ödeme` (`#txStep1SummaryChip` + 2. adımda hemen hızlı kaydetme) -> `3. Detay & Onay` (`#txReviewSummaryCard` banka onay kartı + fiş fotoğrafı & ek alanlar); `#txWizardShowAllBtn`, `#txTitle` üzerinde `Enter` ile 2. adıma geçiş ve her adımdan `Ctrl+Enter` ile kayıt desteklenir.
    - **Bunu Alabilir miyim? (`#affordModal` — 3 Adım):** `1. Ürün & Fiyat` -> `2. Ödeme Planı` -> `3. Karar Pusulası`; yapışkan `#affordStickyVerdictBar` tüm 3 adımda üstte sabit kalır (`#affordWizardShowAllBtn` ile tek ekran geçişi korunur).
    - **Banka Ekstresi İçe Aktar (`#stmtImportModal` — 3 Adım):** `1. Dosya Seç` -> `2. Sütun Eşleştir` -> `3. Önizle & Aktar`; dosya seçilip ayrıştırıldığında otomatik olarak 2. adıma geçer.
    - **Gün Sonu Kasa Sayımı & Z-Özet (`#dayEndCashModal` — 3 Adım):** `1. Gün Özeti` -> `2. Kasa Sayımı` (tek dokunuşla `#dayEndFillExpectedBtn` `Bekleneni Doldur`) -> `3. Z-Özet & Kapanış` (`#dayEndReviewStrip`); yazdırırken (`body.printing-day-end`) 3 adım tek temiz Z-Özet belgesinde birleşir.
    - **Kart Ekle (`#addCardForm` — 2 Adım):** `1. Banka & Kart` <-> `2. Limit & Kesim` (`#cardWizardStepper`, `#cardStep1SummaryChip`).
    - **Taksit Ekle (`#addInstallmentForm` — 2 Adım):** `1. Ne Alındı?` <-> `2. Tutar & Plan` (`#instWizardStepper`, `#instStep1SummaryChip`, `#instLiveMonthlyBadge`).
    - `#onboardingModal` adım rozeti yeni `.bp-wizard-*` görsel tokenlarıyla hizalandı.

### Değiştirildi
- **Mobil `390x844` Sihirbaz Ergonomisi, Paket/Sürüm Eşitlemesi & Doğrulama (`v4.5.0` / `versionCode 21` / `47/47` QA / `32/32` UI Audit `warningsCount=0` / `21/21` JUnit):**
  - `web-mobile/mobile-safe-area.css` içinde tüm sihirbaz üst adım çubukları ve alt çubukları (`#txModalFooter`, `#affordModalFooter`, `#dayEndCashFooter`, `#stmtImportFooter`) için `390px` sıfır taşma, `40px`/`44px` dokunma hedefleri ve klavye açıkken (`html.bp-keyboard-open`) sıkıştırılmış adım başlığı desteği eklendi.
  - Tüm sürüm dosyaları `4.5.0` / `versionCode 21` (`21L`), Service Worker önbelleği `butcepro-shell-v4.5.0`, masaüstü çıktıları `Vardenk-Setup-4.5.0.exe` / `Vardenk-4.5.0-Portable.exe`, QA doğrulaması `47/47` (`Test #47`), izole `qa:ui-audit` `32/32` (`warningsCount=0`) ve Android `VardenkUnitTests.kt` `21/21` birim testine çıkarıldı.

---

## [4.4.0] — 2026-11-28

### Eklendi
- **"Zümrüt Banka 2026" — Papara & Garanti BBVA İlhamlı Modern Bankacılık Arayüzü ve Google Chrome Developers 2026 CSS (`kisisel_muhasebe.html` & `web-mobile/mobile-safe-area.css`):**
  - **Yetkin Tasarım Sentezi & OKLCH + Vercel Geist Material Yükselti Katmanları:** Koyu `obsidian` teması Papara Mobil ilhamlı sakin derin `#090B10` zemin + kademeli `#11151E`/`#161C28`/`#1E2636` yüzeylerle, açık `ivory` teması ise Garanti BBVA Mobil ilhamlı ferah `#F6F8FA` tuval + `#FFFFFF` kart tabanı + `#059669` zümrüt aksanla kalibre edildi. 6 temanın tamamında Vercel Geist Material yükselti katmanları (`--mat-base`, `--mat-raised`, `--mat-floating`, `--hairline`) `color-mix(in oklch, ...)` (uyumlu sabit yedekli) ile tanımlandı.
  - **Google Chrome Developers 2026 CSS Primitifleri (`GoogleChrome/modern-web-guidance-src`, `GoogleChromeLabs/css-web-ui-demos`, `argyleink/gui-challenges`, CSS Wrapped 2025/2026):** Çekmecelerde pürüzsüz yükseklik geçişi için `interpolate-size: allow-keywords`, tipografik denge için `text-wrap: balance` / `text-wrap: pretty`, popover ve açık modallarda `@starting-style` + `transition-behavior: allow-discrete` (hareket azaltma ve denetim modu korumalı), kaydırıldığında cam derinlik kazanan yapışkan üst çubuklar için `@container topchrome scroll-state(stuck: top)` (`#mobileTopHeader`, `#desktopTopbar`, `bp-sticky-chrome`), ince `2px` üst okuma ilerleme çizgisi için `animation-timeline: scroll()` (`.bp-scroll-progress`) ve yerel CSS `scroll-snap` + `::scroll-button()` eklendi.
  - **Anlık Bakiye Modu Seçicisi (`#dashBalanceModeToggle`) & 4'lü Bankacılık Aksiyon Şeridi (`#dashEverydayActions`):** Genel Bakış Hero kartına sayfa sıçraması olmadan `Net Varlık` <-> `Cebimdeki Nakit` arasında canlı geçiş yapan `#dashBalanceModeToggle` eklendi (`#dashHeroBalanceLabel`, `#dashHeroBalanceAmount` ve alt özet hapları anlık güncellenir). Günlük işlemler (`#dashQuickExpBtn`, `#dashQuickIncBtn`, `#dashOpenAffordBtn`, `#dashDayEndBtn`) yumuşak renkli ikon kapsüllü (`.bp-action-ico`) 4'lü başparmak dostu bankacılık şeridine taşındı.
  - **Yatay "Hesaplarım & Kartlarım" Şeridi (`#dashAccountsRailWrap` / `#dashAccountsRail`):** Garanti BBVA ve Papara akışından esinlenen yatay kaydırılabilir bankacılık şeridi aktif profilin tüm cüzdanlarını, kredi kartlarını (`Kesim X • Son Y`, kullanım çubuğu, cari ekstre borcu) ve `+ Hesap / Kart` aksiyonunu tek akışta toplar (`#dashRailPrevBtn`/`#dashRailNextBtn`, `.bp-bank-rail-card`, `390px` sıfır taşma).
  - **Birleştirilmiş Yardımcı Şerit (`#dashUtilityDock`), İnce Çizgili Ekstre Akışı & 3 Gruplu Sakin Yan Menü:** Kasa/Eşitleme (`#dashboardSyncVaultBar`) ve Canlı Kurlar şeridi masaüstünde `xl:grid-cols-12` tek dengeli `#dashUtilityDock` kapsayıcısında birleştirildi; "Son İşlemler", "Yaklaşan Ödemeler" ve `Gelir & Giderler` listeleri ince saç çizgili (`divide-y divide-subtle`) hesap ekstresi ritmine kavuştu; sol yan menü 12 sekmenin tamamını koruyarak 3 sakin gruba (**Ana Ekran & Günlük**, **Hesaplar, Kartlar & Varlık**, **Planlama, Tablolar & Ayarlar**) düzenlendi.

### Değiştirildi
- **Masaüstü & Android Zümrüt Banka 2026 Renk Uyumu, Widget Kalibrasyonu & Doğrulama (`v4.4.0` / `versionCode 20` / `46/46` QA / `32/32` UI Audit `warningsCount=0` / `20` JUnit):**
  - `desktop/electron-main.cjs` başlangıç pencere arka planı yeni Zümrüt Banka paletine (`#F6F8FA` açık / `#090B10` koyu) hizalandı; `web-mobile/mobile-safe-area.css` içine `#dashAccountsRail`, `#dashEverydayActions`, `#dashUtilityDock`, `scroll-state` üst barlar ve `#mobileBottomNav` OKLCH üst saç çizgisi koruyucuları eklendi; `web-mobile/sw.js` önbelleği `butcepro-shell-v4.4.0` oldu.
  - Android `widget_bg.xml` (`#090B10` -> `#0F141E` + `#3810B981`), `widget_card_bg.xml` (`#141A26` -> `#101520` + `#263044`), `widget_butcepro.xml` ve `widget_butcepro_compact.xml` Zümrüt Banka 2026 koyu derinliğine kalibre edildi (sabit `18dp`/`20dp` `autoSizeTextType="uniform"` korundu).
  - Tüm sürüm dosyaları `4.4.0` / `versionCode 20` (`20L`), masaüstü paket adları `Vardenk-Setup-4.4.0.exe` / `Vardenk-4.4.0-Portable.exe`, QA doğrulaması `46/46` (`Test #46`), izole `qa:ui-audit` `32/32` (`warningsCount=0`) ve Android `VardenkUnitTests.kt` `20` birim testine çıkarıldı.

---

## [4.3.0] — 2026-11-28

### Eklendi
- **2026 Modern UI/UX & Kullanım Refahlığı (`kisisel_muhasebe.html` & `web-mobile/mobile-safe-area.css`):**
  - **Modern CSS Platform Yetenekleri:** Aktif yan menü noktasının sağ rozetlerle (`Canlı`, `10`) çakışmasını kökten kaldıran `:has()` seçicisi (`.nav-item.active:not(:has(.ml-auto:not(.hidden)))::after` ve seçili işlem satırı vurgusu), banka kartları (`.bp-bank-card-pro`) ve 4'lü KPI şeridi (`.bp-kpi-bento`) için `container-type: inline-size` + `@container` duyarlı yerleşimi, zıplamasız kaydırma için `scrollbar-gutter: stable` ve 10.000+ işlem listesinde hızlı çizim için `content-visibility: auto; contain-intrinsic-size: auto 64px` eklendi.
  - **Akıcı Geçişler & İşaretçi Işıltısı:** Sekme ve tema geçişleri için `prefers-reduced-motion` ve denetim modu (`bp-audit-static`) güvenli View Transitions API sarmalayıcısı (`runSmoothTransition`) ile masaüstü (`pointer: fine`) kartlarında `requestAnimationFrame` kısıtlı `--mx`/`--my` işaretçi parıltısı eklendi.
  - **Canlı Hızlı İşlem Önizlemesi (`#q15LivePreview`) & Katlama Üstü Karar Şeridi (`#affordStickyVerdictBar`):** 15 saniyelik Hızlı İşlem kutusunun altında yazarken anlık ayrıştırılan Tür, Kategori, Marka, Tutar ve Ödeme Yöntemi çipleri görünür; `#affordModal` üstüne eklenen yapışkan `#affordStickyVerdictBar` sayesinde `390x844` mobil ekranda kaydırma yapmadan anlık karar (`Alabilirsin` / `Bekle` / `Zorlar`) ve kalan nakit izlenebilir.
  - **Genişletilmiş `Ctrl+K` Komut Paleti & Geri Al Geri Sayımı:** `#cmdModal` içine 9 hızlı aksiyon (`Bunu Alabilir miyim?`, `Gün Sonu Kasa`, `Banka Ekstresi Yükle`, `Profil Değiştir`, `Sade Mod`, `Tema Değiştir`, `Gizlilik Modu`, `Bulut Eşitle`, `JSON Yedek İndir`), tam `ArrowUp`/`ArrowDown`/`Enter` klavye gezintisi ve `aria-activedescendant` eklendi; Geri Al bildirimlerine animasyonlu `.bp-toast-progress` geri sayım çizgisi ve kapatınca zamanlayıcı temizliği (`clearTimeout`) getirildi.
  - **Zümrüt Denge 2.0 Renk & Grafik Hizalaması:** Kalan 82 eski `teal-400`/`amber-400` sınıfı Zümrüt Denge 2.0 paletine taşındı; `Installments` ve `Planning` alt sekmeleri `.bp-seg-tabs` ile, `merchantChart`, `weekdayChart` ve `tlChart` grafikleri ise `buildStudioTooltipOpts` ile hizalandı.

### Düzeltildi
- **Web Çekirdeği & Canlı Kur Onarımları (`kisisel_muhasebe.html`):**
  - **Binance Canlı Kur (`EURTRY` -> `EURUSDT`):** Geçersiz `'EURTRY'` sembolü `'EURUSDT'` ile değiştirilip `EUR/TRY` kuru `EURUSDT * USDTTRY` üzerinden hesaplanarak Binance Spot API'nin masaüstü, Android ve webde `HTTP 200` dönmesi ve `warningsCount=0` sağlanması sağlandı.
  - **Modal `Escape` LIFO Yığını, Odak Tuzağı & Açık Tema Grafik Kontrastı:** Global `Escape` dinleyicisinde `topEntry.modal` ve `topEntry.triggerEl` odak iadesi onarıldı; `_getModalFocusable` gizli öğeleri ayıklayıp kaçan odağı geri çeker; `renderPlanYearly` `tlChart` sabit beyaz metinleri açık (`ivory`) temada yüksek kontrastlı koyu renklere çevrildi.
  - **İşlem Düzenleme, Fiş İptali, `768px` Geçiş & Arama Yarışı:** `txForm` düzenlemede `debtRefId`, `cardStmtSettled`, `paidInstallmentIds` ve `profileId` alanları korunur, `<= 0` veya `NaN` tutar engellenir ve `#txReceiptPhotoClearBtn` IndexedDB fiş fotoğrafını yalnızca "Kaydet" anında siler ("İptal"de fotoğraf korunur). `768px` mobil/masaüstü geçişi eşitlenip yalnız eşik geçildiğinde taslak ve `#filterSearch` odağını koruyarak yeniden çizim yapılır; `searchTimer` sekme değişiminde iptal edilir.
  - **Yerel Tarih, Fatura Sıkıştırma & Hızlı Giriş Doğruluğu:** `renderPlanDailyWeekly` ve `analyzeSpendingHabits` içine geçersiz tarih `NaN` koruması eklendi; `toLocalIsoDate` ve `addMonthsLocal` ile Türkiye gece yarısı UTC kayması ile kısa aylardaki `dueDay: 30/31` taşmaları giderildi. `#q15Form`, `inlineQuickTxForm` ve `#cmdInput` hızlı kayıtları `inferQuickCategory()` ve yabancı döviz cüzdan kur çevrimi uygular; `#q15Input` `+100`/`+500` çipleri `parseTrAmount` ile Türkçe tutarları bozmadan toplar.
- **Masaüstü, Yerleşik SQLite, Güncelleyici & Web-Mobile (`desktop/`, `web-mobile/`, `scripts/`):**
  - **`desktop/updater.cjs` Çoklu Checksum Önceliği:** Tüm `checksums` yayın dosyaları (`SHA256SUMS.txt` öncelikli) tek haritada birleştirilerek `SHA256SUMS-android.txt` dosyasının masaüstü `.exe` SHA-256 doğrulamasını gölgelemesi giderildi; eski `'BütçePro güncel'` metinleri `'Vardenk güncel'` olarak güncellendi.
  - **`desktop/sqlite-db.cjs` `profile_id` & Gerçek Artımlı Senkron:** Masaüstü `SQLite` (`node:sqlite` FTS5) tablosuna indeks öncesi `ALTER TABLE` geçişiyle `profile_id`, `searchTransactions`/`getMultiYearAnalytics` profil filtresi, `butcepro:sql-sync` üzerinden gerçek artımlı upsert/delete ve `VardenkSqlEngine` entegrasyonu eklendi; `sqlite-db.cjs` ve `vault.cjs` `SECRET_KEYS` listesine `passphrase`, `e2eePassphrase`, `recoveryKey` eklendi.
  - **İzole `--ui-audit` (`warningsCount=0`), Atomik Kayıt & Hızlı Kasa:** `desktop/electron-main.cjs` içinde `vardenk-ui-audit` izole oturumu, temiz HTTPS mock, `warningsCount === 0` sert kapısı, `IS_NON_INTERACTIVE` kasa koruma, atomik ayar/pencere yazımı ve açık tema başlangıç rengi (`#F8FAFC`) uygulandı; `desktop/vault.cjs` önce `vardenk-latest.json` okuyup dosya sayısını hızlı hesaplar.
  - **Mobil Güvenli Alan, Runtime, Service Worker & Betikler:** `mobile-safe-area.css` içine Android 15 `--bp-ime-height` modal yükseklik formülü, `#affordStickyVerdictBar` klavye kompakt modu ve `backdrop-filter` / `prefers-reduced-transparency` katı alt bar yedeği; `native-runtime.js` içine yön/genişlik değişiminde klavye sıfırlama, `SELECT` filtresi, `checkPendingLaunchAction` re-entrancy kilidi, `fileSize` ve tema uyumlu `role="status"` toast; `sw.js` (`butcepro-shell-v4.3.0`) içine `/api/`, `/download/`, `/install-phone` doğrudan ağ geçişi; `sync-web.mjs` içine 5 `.webp` boyut bütçesi (`< 65 KB`/dosya, `< 240 KB` toplam); `optimize-visual-assets.mjs` içine `--verify-only` ve `pc-server.mjs` içine tek `try/catch` `statSync` eklendi.
- **Android Yerel Onarımları (`android/app/`, `versionCode 19`, `17+` JUnit):**
  - **`VardenkSqliteStore.kt`:** `onUpgrade` (`v1 -> v2`) sırasında `ensureProfileIdColumn` indeks öncesi çağrılır; `PRAGMA synchronous = NORMAL` sonucu tüketilir; artımlı senkron uyuşmazlığında güvenli tam eşitlemeye düşülür; FTS4 aramasında `IN (SELECT tx_id FROM transactions_fts ...)` ile çift toplam riski giderildi.
  - **`MainActivity.kt` & `ButceProNativePlugin.kt`:** `ACTION_SEND` görsel sıkıştırma arka plan iş parçacığına taşınıp `ExifInterface` ile dikey fiş yönü düzeltildi ve büyük görseller `SharedPreferences` yerine geçici `cacheDir` dosyasıyla (`QueuedWork` ANR sıfırlanarak) consume-once tekil teslim ve güvenli `JSON.parse` üzerinden aktarılır (`clipData` yedeği, UTF-8 `Reader`, `fileSize` ve `onDestroy` temizliği dahil). `pushGistBackground` `sync_github_token` önceliği, `RejectedExecutionException` koruması, günlük yedek/ETag tutarlılığı, `vaultLock` okuma kilidi ve widget `NaN`/`Infinity` koruması eklendi.
  - **Widget, Döşeme, Bildirim Dinleyici & KeyStore:** `widget_butcepro.xml` ve `widget_butcepro_compact.xml` `autoSize` alanları sabit `dp` yükseklikle güvenilir hale getirildi; `VardenkQuickTileService` kilit ekranında `unlockAndRun` kullanır; `src/full` `ButceProNotificationListener` Türkçe `TR_LOCALE` + `USD`/`EUR` tutar desteği kazandı; `VardenkSecureStore` anahtar bozulmasında temiz kurtarma yapar; `VardenkHelpers` `TR_DATE_REGEX` 2 haneli tarihleri de maskeler.

### Değiştirildi
- **Doğrulama & Sürüm (`v4.3.0` / `versionCode 19` / `45/45` QA / `32/32` UI Audit `warningsCount=0` / `17+` JUnit):**
  - `scripts/run-e2e-audit.mjs` Electron 45 `console-message(details)` imzası ve `securitypolicyviolation` DOM dinleyicisiyle onarılıp `waitFor()` kararlılığı eklendi; `tests/qa-verify.mjs` `45/45` (`Test #45`) ve `VardenkUnitTests.kt` `17+` JUnit testine çıkarıldı; tüm sürüm dosyaları ve masaüstü paket adları (`Vardenk-Setup-4.3.0.exe` / `Vardenk-4.3.0-Portable.exe`) `4.3.0` / `versionCode 19` olarak güncellendi.

---

## [4.2.0] — 2026-11-27

### Eklendi
- **Gerçek Yerel Değişken `.woff2` Tipografi Paketi (`vendor/fonts/` + `vendor/fonts.css`):**
  - Resmi SIL OFL değişken yazı tipleri (`Plus Jakarta Sans` ve `Inter`, hem `latin` hem Türkçe `ğüşöçıİĞÜŞÖÇ₺` tam destekli `latin-ext` alt kümeleri) `vendor/fonts/*.woff2` olarak pakete gömüldü; `vendor/fonts.css` gerçek `@font-face` (`font-weight: 400 800`, `font-display: swap`) tanımlarıyla sıfır uzak URL kuralını koruyarak güncellendi (`scripts/sync-web.mjs` `wOF2` sihirli bayt doğrulaması dahil).
- **5 Özgün 3B Stüdyo WebP Varlığı (`web-mobile/assets/*.webp`, toplam `< 240 KB`):**
  - `scripts/optimize-visual-assets.mjs` ile 5 özgün 3B görsel (`hero-vault-3d.webp` `384x384`, `afford-compass-3d.webp`, `esnaf-kasa-3d.webp`, `portfolio-gems-3d.webp`, `sync-orbit-3d.webp` `320x320`, `RIFF....WEBP` doğrulamalı) üretildi; `resolveVisualAsset` yardımcısıyla (`loading="lazy"`, `decoding="async"`, `aspect-square`, sıfır uzak URL) Dashboard, Yatırım vitrini, `#affordModal`, `#pinLockScreen`, `#onboardingModal`, `#dashFreshStartCard`, `#dayEndCashModal`, `#stmtImportModal`, `#syncE2eeCard` ve boş durum kartlarına yerleştirildi.
- **Zümrüt Denge 2.0 Asimetrik Bento Dashboard, Yeni Nesil Grafikler, Fiziksel Kartlar & İmza Modallar:**
  - **Asimetrik 12-Sütunlu Yönetici Bento Dashboard (`renderDashboard`):** Sol `7–8` sütunda dev `Plus Jakarta Sans` Net Varlık, kapsam hapları ve 4 günlük eylem; sağ `4–5` sütunda `.bp-3d-stage` içinde `hero-vault-3d.webp`, büyütülmüş `56px` gradyan SVG Finansal Skor halkası ve 6 aylık SVG net nakit akışı kıvılcım eğrisi yer alır. `Bu Ay Gelir`, `Bu Ay Gider`, `Kalan Bütçe` ve `Günlük Harcama Payın` kartları Hero dışına çıkarılıp 6 aylık mini SVG sparkline ve doluluk çubuklu bağımsız 4'lü `.bp-kpi-bento` satırına taşındı; Sade Mod kartına kompakt `hero-vault-3d.webp` rozeti eklendi.
  - **Yeni Nesil Chart.js Grafikleri:** `dashTrendChart` dikey `createLinearGradient` solan dolgu, parıltılı hover halkası ve yuvarlatılmış özel tooltip ile; `dashCategoryChart` ise `cutout: '74%'`, yuvarlak dilim uçları ve halka ortasında toplam aylık harcama + işlem adedi katmanıyla yenilendi.
  - **Taktil Fiziksel Banka Kartları (`.bp-bank-card-pro`):** Düz sarı kare yerine gerçek kontakt yollu metalik SVG EMV çipi, hafif geometrik ağ parıltısı ve alt cam ekstre şeridi eklendi.
  - **Canlı Karar Kadranı (`#affordGaugeSvg`) & 4 Noktalı PIN Sahnesi (`#pinDotStrip`):** `#affordModal` içine `afford-compass-3d.webp` amblemi ve yeşil/sarı/kırmızı dinamik açıya dönen SVG yarım daire karar kadranı (`#affordGaugeSvg`, `#affordGaugeArc`, `#affordGaugeNeedle`); `#pinLockScreen` içine parlayan `hero-vault-3d.webp` sahnesi ve canlı 4 noktalı `#pinDotStrip` göstergesi eklendi.

### Değiştirildi
- **6 Tema Derinlik/Cam Tokenları, Mobil Buzlu Cam Alt Bar & Android Widget Zümrüt Denge 2.0 Cilası:**
  - 6 temanın tamamında (`ivory`, `obsidian`, `sapphire`, `emerald`, `amethyst`, `crimson`) `--surface-glass`, `--card-specular`, `--shadow-card`, `--shadow-hero`, `--hero-mesh-1`, `--hero-mesh-2` tokenları ile zarif köşe hiyerarşisi (`22px`/`18px`/`14px`/`11-12px`) ve frosted glass masaüstü üst bar uygulandı.
  - `web-mobile/mobile-safe-area.css` içinde `#mobileBottomNav` buzlu cam (`backdrop-filter: blur(20px) saturate(180%)`) ve orta `+` parıltı halesiyle yenilendi; `.bp-3d-stage` ve `.bp-kpi-bento` için `390px` sıfır taşma koruması eklendi.
  - Android `2x1` (`widget_butcepro_compact.xml`) ve `4x2` (`widget_butcepro.xml`) ana ekran widget'ları derin obsidyen (`#0B0E14` -> `#131A27`), ince zümrüt ışık çerçevesi (`#3D10B981`), `#182235` iç kart yüzeyi (`widget_card_bg.xml`) ve yumuşak ayırıcılarla (`widget_divider_h.xml` / `widget_divider_v.xml`) Zümrüt Denge 2.0 diline taşındı (`STD_MANIFEST_MATCHES=0` ve `autoSizeTextType="uniform"` korundu).
- **MIME Türleri, Service Worker Önbelleği, `Test #44` & Sürüm (`v4.2.0` / `versionCode 18` / `44/44` QA / `13+` JUnit):**
  - `desktop/electron-main.cjs` ve `scripts/pc-server.mjs` `MIME_TYPES` haritalarına `.webp`, `.jpg`/`.jpeg`, `.woff2`, `.woff` eklendi; `web-mobile/sw.js` (`butcepro-shell-v4.2.0`) 3B `.webp` ve `.woff2` font dosyalarını çevrimdışı önbelleğe alır.
  - Masaüstü güncelleyicisi fail-closed `SHA-256` doğrulamalı tam `.exe` kurulum dosyası indirmeye devam eder (`.blockmap` ve `latest.yml` release metadata olarak yayınlanır).
  - Tüm sürüm dosyaları `4.2.0` / `versionCode 18` (`18L`), masaüstü çıktıları `Vardenk-Setup-4.2.0.exe` / `Vardenk-4.2.0-Portable.exe`, QA doğrulama paketi `44/44` (`Test #44`: `.woff2`, 5 3B `.webp`, MIME, `#affordGaugeSvg`, `#pinDotStrip`, EMV çip, Bento KPI) ve Android JUnit `13+` olarak güncellendi.

---

## [4.1.0] — 2026-11-26

### Eklendi
- **Gerçek DEK + Çalışan `VDK-...` Kurtarma Anahtarlı E2EE (`VardenkE2EE`) ve PIN Sertleştirme:**
  - `VardenkE2EE` rastgele `256-bit` veri anahtarı (DEK) üretip hem kullanıcı parolası (`wrappedKeyPass`) hem `VDK-...` kurtarma anahtarı (`wrappedKeyRecovery`) ile saran gerçek zarf yapısına (`vardenk-e2ee-v1`, `v4.0.0` zarflarıyla geriye uyumlu) geçirildi; oturum içi `CryptoKey` önbelleklemesiyle arka plan şifrelemesi `< 5 ms` düzeyine indirildi.
  - İkinci cihazda şifreli uzak Gist algılandığında otomatik `locked` işaretleme, `encryptedLocked` / `wrongPassphrase` ayrımı, `#syncE2eeCard` içinde çalışan **"Kurtarma Anahtarıyla Aç / Parola Sıfırla"** (`recoverWithKey`) akışı ve `serializeCloudStateForGist` üzerinde parolasız düz metin sızıntısını engelleyen kesin kilit kapısı eklendi.
  - `VardenkPinSecurity` ilk başarılı girişte eski `2500` iterasyonlu PIN karma değerini `100000` iterasyona otomatik yükseltir; `#clearPinCodeBtn` PIN'i kapatmadan önce mevcut PIN doğrulaması ister.
- **Android Gerçek Artımlı `SQLite`, Arka Plan E2EE Koruması & `12+` JUnit Testi (`versionCode 17`):**
  - `ButceProNativePlugin.kt` (`handleOnPause` / `BackgroundPushPolicy`): `vardenk_e2ee_conf_v1` açık veya kilitliyken düz metin Gist `PATCH` işlemini kesin olarak durdurur ve Android KeyStore'da `"sync_github_token"` anahtarını ilk sırada okuyarak ağ hatasında kuyruğu korur.
  - `VardenkSqliteStore.kt`: `transactions` tablosuna `profile_id` kolonu (eski veritabanlarında güvenli `ALTER TABLE`), gerçek artımlı `dirtyTxIds`/`deletedTxIds` senkronu (artık tam `DELETE+INSERT` yapmaz), `snapshots` tablosu ve `getMultiYearAnalytics` profil filtresi eklendi.
  - `ACTION_SEND` (`VardenkHelpers.kt`, `MainActivity.kt`, `web-mobile/native-runtime.js`): tarih/saat maskelemesiyle sahte tarih tutarları önlendi, çift noktalı milyon tutarları (`"1.250.000 TL"`) ve jenerik konu başlıkları düzeltildi, paylaşılan `image/*` içeriği küçültülmüş `sharedImageDataUrl` olarak `#txModal` fiş fotoğrafına bağlandı, soğuk başlangıçta ön-ayrıştırılmış alanlar korundu ve PIN kilitliyken paylaşım unlock sonrasına ertelendi.
  - `2x1` kompakt widget (`widget_butcepro_compact.xml`) için `autoSizeTextType="uniform"` (`10sp`–`14sp`) ve `VardenkUnitTests.kt` içinde `12+` gerçek JUnit testi (milyon tutar, tarih maskesi, `pinSalt`/`pinIter` temizliği, `BackgroundPushPolicy`) eklendi.
- **Genişletilmiş Canlı Electron E2E (`scripts/run-e2e-audit.mjs`) ve CI İyileştirmeleri:**
  - `npm run qa:e2e` artık canlı Chromium'da `Kişisel <-> İşletme` profil izolasyonu, gerçek `.csv` (`1.250`, `500,00-`, `;`) ve sentetik `.xlsx` (EOCD + deflated XML) içe aktarma + `Geri Al`, Gün Sonu Kasa mutabakatı, Veresiye `payments[]` + cüzdan bakiye güncellemesi, `receipt_blobs` yetim temizliği, yanlış E2EE parola koruması + `VDK-...` kurtarma anahtarıyla parola sıfırlama, `PBKDF2` PIN kilidi ve `0` deprecation/CSP uyarısını doğrular.
  - `.github/workflows/windows-exe.yml` (`Start-Process -Wait -PassThru` smoke-test düzeltmesi, `npm run qa:e2e` adımı, tek kaynak release notları) ve `.github/workflows/android-apk.yml` (dinamik SDK cache + `SHA256SUMS-android.txt`) güncellendi.

### Değiştirildi
- **Çoklu Döviz Canlı Kur (`liveRates.rates`) & Tam `11` Görünüm Profil İzolasyonu:**
  - `getCurrencyUnitRateToTry` canlı kurları `liveRates.rates.USD/EUR/GBP/GRAM` üzerinden okuyacak biçimde düzeltildi; Dashboard, İşlemler, Alım Kontrolü ve 8 sayfalı Excel'de `convertWalletAmountToBase` ve `formatWalletNativeBalance` birleştirildi.
  - Excel tabloları, `VardenkSqlEngine` / `#multiYearDrawer`, harcama alışkanlıkları, Dashboard `#q15WalletSel`, İşlemler, Alım Kontrolü, Takvim, Fatura önerileri, Markalar, Planlama/Hedefler/Etiketler, `Ctrl+K` ve bildirim açılır penceresi dahil tüm `11` görünüm aktif profile (`Kişisel / İşletme`) tam izole edildi; `netWorthSnapshots` anahtarı `${profileId}:${month}` oldu.
- **Akıllı Marka Algılama, Kart Kesim Günü, Ekstre Ayrıştırıcı & Yetim Fiş Temizliği:**
  - `detectMerchant` Türkçe kelime sınırı ve en uzun anahtar önceliğiyle yenilendi; veresiye/borç tahsilatlarında yanlış marka ataması (`THY` vb.) ve gölgeleyen genel kelimeler giderildi.
  - `getCardStatementSummary` `cutoffDay` üst sınırı `31`'e çıkarıldı ve `data-pay-card-stmt` tek çekim dönem harcamalarını da kapatacak biçimde düzeltildi; `.csv` tırnaklı alan + `"1.250"` binlik / `"500,00-"` negatif tutar ve `.xlsx` EOCD (`0x06054b50`) + tam XML entity çözücüsü eklendi; işlem/toplu silme ve temiz başlangıçta yetim `receipt_blobs` temizlenir; `#dashVeresiyeCard` tek tık tahsilatına aktif nakit kasa seçimi bağlandı.
- **Derleme Zamanı Tailwind `/12`, Temiz Z-Özet Baskı, Masaüstü CSP & Esnaf Metin Cilası:**
  - `scripts/build-tailwind.mjs` içine `opacity: { '12': '0.12' }` eklendi ve artık kullanılmayan `vendor/tailwindcss-3.4.17.js` silindi; `<style>` içine `.hover\:text-accent`, `.border-subtle\/60`, `.text-subtle` ve `py-[1px]` düzeltmeleri yapıldı.
  - `#dayEndCashModal` `dayEndModalDateSub` ID uyuşmazlığı giderildi, `#dayEndCashFooter` / `#stmtImportFooter` güvenli alt alan eklendi ve `#dayEndPrintBtn` (`body.printing-day-end`) ile `@media print` yalnız temiz beyaz Z-Özet belgesi basar.
  - `#stmtImportModal` önizlemesine `Tür` sütunu + `overflow-x-auto` eklendi; `_getModalFocusable` gizli üst elemanları (`!el.closest('.hidden')`) filtreler, `Escape` yalnız en üst modali kapatır.
  - `desktop/electron-main.cjs` `APP_CSP` `connect-src` listesine `https://cdn.jsdelivr.net` eklendi ve `safeStorage` `await safeStorage.isAsyncEncryptionAvailable()` ile Electron 45 uyarısız hale getirildi; `scripts/pc-server.mjs` HTML rotalarına `Content-Security-Policy`, `X-Frame-Options: DENY` ve `Referrer-Policy: no-referrer` eklendi.
  - Masaüstü güncelleyicisinin fail-closed `SHA-256` doğrulamalı **tam `.exe` kurulum dosyası** indirdiği, `.blockmap` ve `latest.yml` dosyalarının ise ilerideki artımlı indirme hazırlığı olarak release metadata (ve `SHA256SUMS.txt` kaydı) biçiminde yayınlandığı tüm belgelerde netleştirildi.
  - Yeni `v4.x` arayüz metinleri teknik jargondan arındırılıp günlük esnaf Türkçesine cilalandı; `docs/PRIVACY_POLICY.md`, `web-mobile/privacy.html` ve `#privacyPolicyModal` `v4.1.0` üzerinde tam 3'lü gizlilik denkliğine getirildi.
- **Sürüm, Paketler ve QA Hedefi (`v4.1.0` / `versionCode 17` / `43/43` QA / `12+` JUnit):** Tüm sürüm dosyaları `4.1.0` / `versionCode 17` (`17L`), Service Worker `butcepro-shell-v4.1.0`, masaüstü çıktıları `Vardenk-Setup-4.1.0.exe` / `Vardenk-4.1.0-Portable.exe` ve QA doğrulama paketi `43/43` + geniş `qa:e2e` + `12+` Android JUnit olarak güncellendi.

---

## [4.0.0] — 2026-11-26

### Eklendi
- **Güvenlik Sertleştirmesi, Tuzlu `PBKDF2` PIN, OS Anahtar Kasası ve Sıfır-Bilgi E2EE:**
  - **Tuzlu `PBKDF2-SHA256` PIN Kilidi (`butcepro_pin_hash_v1`):** Eski düz metin `state.settings.pinCode` alanından otomatik tek seferlik göç, `5` hatalı denemede artan bekleme (`30s`/`60s`/`300s`), kilitliyken ana içerik render ertelemesi, gerçek yerli biyometri onay doğrulaması ve `VardenkLocalDB`, `vardenk_ledger.db`, dış kasa ile Gist yedeklerinden derin `pinCode` temizliği eklendi.
  - **OS Şifreli Anahtar Saklama (`safeStorage` & Android KeyStore):** Masaüstünde Electron `safeStorage` (`vardenk-secrets.enc.json`, `butcepro:secure-store-get/set/delete`), Android'de `AES/GCM/NoPadding` KeyStore tabanlı `secureStoreGet/Set/Delete` köprüleri eklendi (`localStorage` geriye dönük uyumu korundu).
  - **İsteğe Bağlı Sıfır-Bilgi E2EE (`vardenk-e2ee-v1`):** Ayarlar > Eşitleme altında parola (`#syncE2eePassphrase`, `#syncE2eeEnableBtn`) ve tek seferlik kurtarma anahtarı (`#syncE2eeRecoveryKey`) ile `butcepro-data.json` ve `vardenk-backup-daily.json` dosyalarını `PBKDF2-SHA256` + `AES-256-GCM` rastgele IV zarfıyla cihazda şifreleme/çözme eklendi (eski düz JSON Gist'lerle geriye uyumlu).
  - **XSS, Enjeksiyon, CSP ve Fail-Closed Güncelleme & İmzalama:** `escapeHtml` (`'` -> `&#39;`), `sanitizeHttpUrl` (`http:`/`https:` kısıtı), `sanitizeCssColor`, CSV formül enjeksiyonu koruması (`=,+,-,@,\t,\r`), JSON içe aktarmada `sanitizeImportedState`, Electron `app://` `Content-Security-Policy` başlığı, `dlRes.sha256Verified === true` olmadan kurulum çalıştırmayan fail-closed güncelleyici, `scripts/sign-windows.mjs` HTTPS zaman damgası (`https://timestamp.digicert.com`) + `--strict` modu ve Android tag yayınları için `-PSTRICT_RELEASE_SIGNING=true` kapısı eklendi.
- **Esnaf & Derin Muhasebe Süper Paketleri:**
  - **Kişisel / İşletme (Esnaf) Profil Ayrımı (`state.profiles`, `#profileSwitcherBtn`):** Varsayılan `Kişisel` (`personal`) ve `İşletme / Dükkân` (`business`) profilleri arasında tek tıkla geçiş, tüm ekranlarda ve `mergeStates` eşitlemesinde profil izolasyonu (eski kayıtlar `profileId || 'personal'` ile sıfır kayıpla taşınır).
  - **Gün Sonu Kasa Mutabakatı & Z-Özet (`#dashDayEndBtn`, `#dayEndCashModal`):** Günlük Nakit/POS/Havale akışı ile gün içi Veresiye tahsilatını toplar, fiili sayılan kasa girişiyle (`#dayEndCountedCash`) anlık `Kasa Denk` / `+Fazla` / `-Açık` farkını gösterir ve tek tıkla yazdırılabilir Z-özet (`#dayEndPrintBtn`) üretir.
  - **Akıllı Banka Ekstresi İçe Aktarıcı (`#stmtImportModal`, `#openStmtImportBtn`):** Sürükle-bırak alanı, `UTF-8` / `Windows-1254` `.csv` (`,`, `;`, `\t`) ve sıfır dış bağımlılıklı yerel `.xlsx` (ZIP+XML `DecompressionStream` + `DOMParser`) ayrıştırıcısı, etkileşimli sütun eşleme, mükerrer satır önizlemesi ve geri alınabilir toplu kayıt eklendi.
  - **Veresiye `payments[]` Tarihçesi & Cüzdan Kasa Bağı:** `settlePersonalDebtRecord` kısmi/tam tahsilat ve ödemeleri `d.payments[]` geçmişinde saklar, isteğe bağlı hedef cüzdan (`walletId`) bakiyesini otomatik günceller ve tek tık `Geri Al` ile her ikisini birlikte geri çevirir.
  - **Temiz Başlangıç Rehberi (`#dashFreshStartCard`):** Örnek veriler temizlendikten sonra boş grafiklerin yanında `1. Başlangıç Kasası`, `2. Aylık Gelir`, `3. İlk İşlem veya Ekstre Yükle` 3 adımlı yönlendirme kartı eklendi.
  - **Derin Muhasebe Yetenekleri:** İşlemlerde `cardId` bağı + `cutoffDay` tabanlı gerçek `Cari Ekstre`/`Gelecek Ekstre` ve tek çekim harcama düşen `Kullanılabilir Limit`; çoklu döviz cüzdan (`TRY`/`USD`/`EUR`/`GBP`/`GAU`) + canlı kur net varlık ve çapraz kur virmanı; yatırımda `realizedTrades[]` + kur/enflasyon reel getiri sütunu; kategorilerde `rolloverEnabled` zarf devir modu; sıkıştırılmış yerel WebP/JPEG fiş fotoğrafları (`VardenkLocalDB` `receipt_blobs`, Gist JSON'una şişirilmeden).
- **Android Yerel Özellikler (`versionCode 16`), JUnit ve Gerçek Electron E2E (`qa:e2e`):**
  - `ACTION_SEND` (`text/plain`, `application/pdf`, `image/*`) banka dekontu paylaşım alıcısı (`butcepro:shared-content` -> doldurulmuş `#txModal`), Zümrüt Denge `4x2` + yeni `2x1` kompakt ana ekran widget'ı (`ButceProCompactWidgetProvider`), Android Hızlı Ayarlar Döşemesi (`VardenkQuickTileService`), Android 15 `ime()` (`--bp-ime-height`) + `WindowInsetsControllerCompat` ve `handleOnPause()` `> 60 KB` yerel arka plan Gist yükleme eklendi.
  - Gerçek Android JUnit testleri (`android/app/src/test/java/com/butcepro/app/VardenkUnitTests.kt`) ve izole `userData` ile yeniden başlatma kalıcılığı, mock Gist + E2EE turu, `10.000` satır Chromium hız ölçümü ve modal/tema kontrolü yapan gerçek Electron E2E betiği (`scripts/run-e2e-audit.mjs`, `npm run qa:e2e`) eklendi.

### Değiştirildi
- **Performans, Ölçek (`10.000+` Satır), Derleme Zamanı Tailwind CSS ve Erişilebilirlik:**
  - `scripts/build-tailwind.mjs` (`npm run build:css`) ile derleme zamanı `vendor/app-tailwind.css` üretilerek paketlenen `www/index.html` içinden `407 KB` çalışma zamanı Tailwind JIT betiği kaldırıldı; `scripts/sync-web.mjs` içinde `web-mobile/privacy.html` (`v4.0.0`), `web-mobile/sw.js` (`butcepro-shell-v4.0.0`) ve `vendor/` SHA-256 doğrulaması otomatikleştirildi.
  - `renderTransactions` çift DOM yerine yalnız aktif görünümü çizerek `100` satırlık sayfalama (`#txLoadMoreBtn`, `#txPageStatus`) kullanır; `VardenkLocalDB` ve `VardenkSqlEngine` kirli işlem ID'si ile artımlı güncelleme yapar; Masaüstü `sqlite-db.cjs` ve Android `VardenkSqliteStore.kt` ortak `getMultiYearAnalytics` şemasına (`txCount`, `totalAmount`, `type='expense'`, `LIMIT 12`) ve `PRAGMA synchronous = NORMAL` ayarına hizalandı; Android `MediaStore` açılış çift JSON taraması kaldırılıp `vardenk-auto-*` budaması düzeltildi.
  - Tüm 9 modalda ortak `openAccessibleModal`/`closeAccessibleModal` (`role="dialog"`, `aria-modal="true"`, odak tuzağı, kapanışta odak iadesi), renk körlüğü metin/ikon rozetleri (`aria-pressed`), `Sade Mod` mobil alt çubuk 4. slot `Bunu Alabilir miyim?` kısayolu, `window.visualViewport` (`--bp-vv-height`) klavye koruması ve Electron `Görünüm` yakınlaştırma kısayolları uygulandı.
- **Paketleme, CI/CD, Gizlilik Eşitlemesi ve Sürüm (`v4.0.0` / `versionCode 16` / `42/42`):**
  - `electron-builder.yml` üzerine `electronLanguages: ['tr', 'en-US']` ve `compression: maximum` eklendi; CI iş akışlarına `paths:` filtresi, Gradle/Electron önbellekleri, `./gradlew testStandardDebugUnitTest`, R8 `mapping.txt` artefaktı ve `blockmap`/`latest.yml` yayın varlıkları eklendi; `scripts/run-ui-audit.mjs` tazelik kontrolüne `sqlite-db.cjs`, `vault.cjs` ve `vendor/app-tailwind.css` eklendi.
  - `web-mobile/privacy.html` `v4.0.0` ile `docs/PRIVACY_POLICY.md` ve `#privacyPolicyModal` metinlerine tam eşitlendi; tüm sürüm dosyaları `4.0.0` / `versionCode 16` (`16L`), masaüstü çıktıları `Vardenk-Setup-4.0.0.exe` / `Vardenk-4.0.0-Portable.exe` ve QA doğrulama paketi `42/42` + `qa:e2e` olarak güncellendi.

---

## [3.3.0] — 2026-11-26

### Eklendi
- **Veresiye / Alacak-Verecek Hızlı Defteri (`#dashVeresiyeCard`, `#dashVeresiyeDrawer`, `settlePersonalDebtRecord`, `#debtFilterTabs`):**
  - Ana sayfa ve **Sade Mod** içine `"Veresiye & Alacak-Verecek"` özet kartı (`#dashVeresiyeCard`) eklendi: canlı yeşil `Alacağım` / kırmızı `Borcum` özet hapları, vadesi geçmişler en üstte olacak biçimde öncelikli 4 açık kayıt (`Vadesi geçti` rozetiyle), tek dokunuşla `Tahsil Et` / `Ödedim` ve `Tüm Defter ->` (`#dashVeresiyeAllBtn`) kısayolu sunar.
  - Kart içindeki `+ Hızlı Ekle` (`#dashVeresiyeToggleBtn`) ile açılan progresif `.bp-form-drawer` çekmecesi (`#dashVeresiyeDrawer.hidden`) eklendi: `Alacağım Var (+)` / `Borcum Var (-)` yön seçimi, kişi, hızlı tutar çipleri (`+250`..`+5.000`), not, vade kısayolları (`+7G`, `+15G`, `+1A`) ve `Geri Al` destekli kayıt sağlar.
  - Ortak `settlePersonalDebtRecord(debtId, partialAmount)` yardımcısı ile hem ana sayfadan hem defterden tam veya kısmi ödeme işlendiğinde `debtRefId` bağlantısıyla **yalnız 1 bağlı işlem** oluşturulur (çift sayım yapmaz) ve tek tıkla hem borç durumunu hem üretilen işlemi geri alan `Geri Al` bildirimi gösterilir.
  - `Veresiye, Borç & Alacak Defteri` (`renderPersonalDebts`) içine sakin filtre şeridi (`#debtFilterTabs`: `Tümü`, `Alacaklarım`, `Borçlarım`, `Kapananlar`) eklendi.
- **Peşinatlı & Hazır Senaryolu "Bunu Alabilir miyim?" (`#affordPresetStrip`, `#affordDownPaymentRow`, `#affordBudgetMeter`):**
  - `#affordModal` üstüne tek tıkla dolduran 4 hazır esnaf ve kişisel senaryo şablonu (`#affordPresetStrip`: `Mal / Stok`, `Telefon / Cihaz`, `Makine / Demirbaş`, `Ev / Beyaz Eşya`) eklendi.
  - Taksitli alım seçildiğinde açılan peşinat satırı (`#affordDownPaymentRow`: `#affordDownPayment` + `%0`/`%20`/`%30`/`%50` çipleri + canlı `#affordDownSummary`) eklendi; `evaluateSimpleAffordability` peşinatı mevcut nakitten düşüp (`cashAfterDownPayment`) kalan tutarı (`financedAmount`) taksitlendirerek hem peşinat nakit yeterliliğini hem kalan aylık bütçe yükünü değerlendirir (`openAffordModal` `downPayment` ön-dolumunu destekler).
  - Karar kartı içine canlı `Nakit Etkisi` (`cashUsagePct`) ve `Aylık Kalan Etkisi` (`monthlyLoadPct`) ilerleme çubukları (`#affordBudgetMeter`) eklendi.

### Değiştirildi
- **Tam "Zümrüt Denge" Küresel UI Cilası ve Mobil Responsive Uyumu:**
  - Tüm `kisisel_muhasebe.html` genelinde kalan son `56` eski mor/indigo vurgu sınıfı (`hover:border-indigo-400`, `border-indigo-400/*`, `bg-indigo-600`, `hover:bg-indigo-500`, `hover:bg-indigo-500/12`) Zümrüt Denge tema değişkenlerine taşındı (sıfır eski indigo kalıntısı).
  - `web-mobile/mobile-safe-area.css` üzerinde `390px` mobil ekranlarda `#affordPresetStrip`, `#affordBudgetMeter`, `#dashVeresiyeCard` ve `#debtFilterTabs` bileşenlerinin sıfır yatay taşmayla (`0px`) yerleşmesi sağlandı; `#affordModal` / `#affordModalFooter` güvenli alan ve `bpViewEnter` (`opacity: 0.96`) kuralları korundu.
- **Sürüm, Paketler ve QA Hedefi (`v3.3.0` / `versionCode 15` / `39/39`):** `kisisel_muhasebe.html` (`APP_VERSION = '3.3.0'` + `#privacyPolicyModal`), `package.json`, `desktop/preload.cjs`, `scripts/pc-server.mjs`, `android/app/build.gradle` (`versionCode 15`, `versionName "3.3.0"`) ve `ButceProNativePlugin.kt` (`"3.3.0"` / `15L`) güncellendi; masaüstü çıktıları `Vardenk-Setup-3.3.0.exe` ve `Vardenk-3.3.0-Portable.exe`, QA doğrulama hedefi `39/39` oldu.

---

## [3.2.0] — 2026-11-26

### Eklendi
- **Anında "Bunu Alabilir miyim?" Karar Motoru ve Penceresi (`#affordModal`, `evaluateSimpleAffordability`):**
  - Finansal jargon yerine günlük ev ekonomisi ve esnaf diliyle (`Cebinde kalacak para`, `Aylık eline kalan`, `Taksit yükü`, `Güvenli pay`) çalışan saf `evaluateSimpleAffordability(opts)` motoru ve her yerden açılabilen `window.openAffordModal(prefill)` eklendi.
  - Canlı trafik ışığı karar kartı (`#affordVerdictBox`, `#affordVerdictBadge`: yeşil `Rahat Alabilirsin`, sarı `Dikkatli Ol / Taksitle Olabilir`, kırmızı `Şu An Bütçeni Zorlar`), yan yana **Peşin Alırsan** (`#affordCashCompare`) ve **Taksitle Alırsan** (`#affordInstallmentCompare`) kıyası ile tahmini hazır olma tarihi (`#affordReadyDate`) eklendi.
  - Henüz işlem kaydı olmayan kullanıcıların da anında hesaplayabilmesi için açılır-kapanır `"Kendi rakamlarımla dene"` çekmecesi (`#affordOverrideToggleBtn`, `#affordOverridePanel.hidden`, `#affordCashInput`, `#affordIncomeInput`, `#affordExpenseInput`, `#affordResetOverridesBtn`) ile sabit alt çubuk (`#affordModalFooter`: `İstek Listesine Ekle` `#affordSaveWishBtn`, `Aldım (Gider Olarak İşle)` `#affordRecordPurchaseBtn` -> `#txModal`'ı doldurulmuş açar, `Kapat`) eklendi.
- **Esnaf & Günlük Kullanım Odaklı Genel Bakış ve Güçlendirilmiş Sade Mod:**
  - Genel Bakış ekranına 1–2 cümlelik günlük Türkçe para özeti (`#dashPlainSummary`) ve tek tıkla `- Gider Yaz` (`#dashQuickExpBtn`), `+ Gelir Yaz` (`#dashQuickIncBtn`) ve `Bunu Alabilir miyim?` (`#dashOpenAffordBtn`) eylem çubuğu (`#dashEverydayActions`) eklendi; etiketler günlük dile (`Cebinde Rahat Kalan`, `Günlük Harcama Payın`, `Bu Ayki Harcama Hızın`) sadeleştirildi.
  - **Sade Mod (`isFocusMode`):** Özet kartını kaldırmak yerine cebindeki para, bu ay giren/çıkan/kalan, 3 büyük işlem düğmesi, sonraki 3 yaklaşan ödeme ve son 5 işlemi tek bakışta sunan `#dashSimpleSummaryCard` eklendi. Sade Mod açıkken yan menüde 6 temel sekme (`dashboard`, `transactions`, `calendar`, `wishlist`, `advisor`, `settings`) görünür kalır, diğer 6 sekme DOM'dan silinmeden `.hidden` ile gizlenir ve tek tıkla 12 sekmeyi açıp kapatan `#focusShowAllNavBtn` (`Tüm Menüler (12)` / `Sade Menü`) sunulur.

### Değiştirildi
- **"Alım Kontrolü & Öneriler" (`renderAdvisor`) ve Zümrüt Denge İstek Listesi (`renderPlanWishlist`):**
  - Yan menüde `advisor` sekmesi `Alım Kontrolü & Öneriler` olarak yenilendi; ekranın üstüne `#advisorOpenAffordModalBtn` (`Hızlı 'Bunu Alabilir miyim?' Hesaplayıcıyı Aç`) ve `#simLivePreview` içine canlı trafik ışığı önizlemesi eklendi.
  - 3 puanlama alanı (`#simNeedLevel`, `#simUrgency`, `#simValueGen`) isteğe bağlı açılan `#simQuestionsPanel.hidden` (`#simQuestionsToggleBtn`) içine alındı; bileşik getiri ve enflasyon kutuları günlük Türkçe açıklamalarla güncellendi.
  - İstek Listesi kartlarındaki eski `hover:border-indigo-400` / `bg-indigo-500` sınıfları Zümrüt Denge `--accent` ile temizlendi; istek kartlarındaki `Alabilir miyim?` (`data-afford-wish`) düğmesi doğrudan o isteğin adı ve kalan tutarıyla `#affordModal` penceresini açar.
- **Mobil Alt Güvenli Alan, Klavye Ergonomisi ve Ekran Geçişi (`web-mobile/mobile-safe-area.css`):**
  - `#affordModal` mobil bottom-sheet kurallarına eklenip güvenli alan dolgusu `#affordModalFooter` üzerine taşındı (`#affordModal > div` üzerinde `padding-bottom: 0 !important;`).
  - `@keyframes bpViewEnter` başlangıcı `opacity: 0.96; transform: translateY(4px)` yapılarak ekran geçişlerindeki karanlık/beyaz parlama giderildi; `#affordPrice` ve `#txAmount` otomatik odaklanması yalnız masaüstünde (`innerWidth >= 1024`) çalışacak biçimde düzenlendi.
- **Sürüm, Paketler ve QA Hedefi (`v3.2.0` / `versionCode 14` / `38/38`):** `kisisel_muhasebe.html` (`APP_VERSION` + `#privacyPolicyModal`), `package.json`, `desktop/preload.cjs`, `scripts/pc-server.mjs`, `android/app/build.gradle` (`versionCode 14`, `versionName "3.2.0"`) ve `ButceProNativePlugin.kt` (`"3.2.0"` / `14L`) güncellendi; masaüstü çıktıları `Vardenk-Setup-3.2.0.exe` ve `Vardenk-3.2.0-Portable.exe`, QA doğrulama hedefi `38/38` oldu.

---

## [3.1.0] — 2026-11-26

### Eklendi
- **2026 Studio İşlem Ekleme / Düzenleme Bestecisi (`#txModal`):**
  - **Tutar Odaklı Kahraman Kartı (`#txAmountHero`):** Tip seçicinin hemen altında gidere göre gül, gelire göre zümrüt kenarlı büyük tutar girişi (`#txAmount`), canlı kişi başı bölüşüm özeti (`#txSplitPreview`) ve tek dokunuşlu `#txQuickAmtChips` çipleri yer alır.
  - **Tek Satırlı Hızlı Marka Şeridi ve İsteğe Açılan 62+ Marka Kataloğu:** Dev kaydırmalı marka duvarı kaldırılarak yerine yatay `#txQuickBrandStrip` (`Genel`, sık kullanılan 6 marka, aktif seçili marka ve `#txExpandAllMerchantsBtn` -> `Tümü (62+)`) eklendi; `#txMerchantCatalogDrawer` yalnızca ihtiyaç olduğunda açılır.
  - **Canlı Başlıktan Marka Algılama:** Kullanıcı `#txTitle` alanına yazarken (`expense` modunda ve elle marka kilitlemediyse) `detectMerchant` eşleşen markayı bularak `#txMerchant` ve `#txSelectedMerchantBadge` görünümünü başlığı ezmeden otomatik günceller.
  - **Akıllı İleri Düzey & Fiş Akordeonu (`#txToggleAdvancedBtn` + `#txAdvancedPanel`):** Yeni kayıtlarda varsayılan `.hidden` başlar (düzenlemede not, ortak bölüşüm, kısa vade dışı veya kalem varsa otomatik açılır); sağında canlı `#txAdvancedSummaryBadge` özeti ve içinde kesilmeyen 2 satırlı ürün/fiş ekleme formu (`#itemNameInp` + `#searchRealProdBtn`; altında `#itemBrandInp` + `#itemPriceInp` + `#addItemRowBtn`) bulunur.
  - **Sabit Üst Başlık ve Sabit Alt Kaydetme Çubuğu (`#txModalFooter`):** Modal kaydırılsa bile `#cancelTxModalBtn`, `#txSaveAndNewBtn` ve moda göre rengi/etiketi değişen `#txSubmitBtn` (`Gideri Kaydet`, `Geliri Kaydet`, `Güncelle`) her zaman görünür kalır.

### Değiştirildi
- **Tekleşmiş Ödeme Yöntemi Çubuğu (`#txQuickMethodChips`) ve Tema Aksanı:** Yinelenen `<select id="txMethod">` erişilebilir/test uyumlu biçimde `sr-only` tutulurken üstünde tek 5'li dokunmatik çubuk (`Kredi Kartı`, `Banka Kartı`, `Nakit`, `Havale`, `Otomatik`) sunuldu; `#txModal` içindeki eski `hover:border-indigo-400` sınıfları tamamen kaldırılıp tema uyumlu `var(--accent)` kullanıldı.
- **Mobil Alt Çekmece Güvenli Alanı (`web-mobile/mobile-safe-area.css`):** `<640px` ekranlarda `#txModal > div` alt çift boşluğu (`padding-bottom: 0`) kaldırılarak güvenli alan dolgusu doğrudan `#txModalFooter` üzerine taşındı.
- **Sürüm ve Paket Hizalaması (`v3.1.0` / `versionCode 13`):** `kisisel_muhasebe.html` (`APP_VERSION` + `#privacyPolicyModal`), `package.json`, `desktop/preload.cjs`, `scripts/pc-server.mjs`, `android/app/build.gradle` (`versionCode 13`, `versionName "3.1.0"`) ve `ButceProNativePlugin.kt` (`"3.1.0"` / `13L`) güncellendi; masaüstü çıktıları `Vardenk-Setup-3.1.0.exe` ve `Vardenk-3.1.0-Portable.exe` olarak hizalandı.

---

## [3.0.1] — 2026-11-26

### Eklendi
- **Yalın Masaüstü Paketi Kalite Kapısı (`verifyCleanDesktopBundle`):** `scripts/build-desktop.mjs` içinde `electron-builder` sonrası paket doğrulaması eklendi; `resources/app.asar` dosyasının `5 MB` altında olduğu ve `resources/app.asar.unpacked` içinde `node_modules` veya `@capacitor` dizini bulunmadığı otomatik doğrulanır.
- **Salt Okunur Kod İmzalama Durumu (`npm run pc:cert:status`):** `scripts/setup-local-signing-cert.mjs` içine etkileşimsiz `--status` modu eklendi; `WIN_CSC_LINK`/`CSC_LINK` ortam değişkeni, yerel `.pfx`/`.cer` varlığı ve Windows güvenilir sertifika depoları (`Cert:\CurrentUser\Root`, `Cert:\CurrentUser\TrustedPublisher`) GUI penceresi açmadan kontrol edilir.
- **Genişletilmiş CI/CD Kalite Kapıları:** `.github/workflows/windows-exe.yml` içine `pull_request` (`main`, `master`) tetikleyicisi, paketli `Vardenk.exe --ui-audit` ve sessiz NSIS kurulumu (`/S -Wait`, `unpacked/node_modules` yokluğu + kurulu `Vardenk.exe --smoke-test`) adımları eklendi; `.github/workflows/android-apk.yml` içindeki yasaklı manifest izin listesine `WRITE_EXTERNAL_STORAGE`, `READ_EXTERNAL_STORAGE` ve `MANAGE_EXTERNAL_STORAGE` dahil edildi.

### Değiştirildi
- **Gereksiz `node_modules` / `@capacitor/android` Artıklarının Masaüstü Paketinden Çıkarılması (`electron-builder.yml`):** `desktop/*.cjs` yalnızca yerleşik `electron` ve `node:*` modüllerini kullandığından `npmRebuild: false` ile `!node_modules/**/*` ve `!**/node_modules/**/*` kuralları eklendi; 40+ MB / 6.535 dosyalık gereksiz `@capacitor/android` derleme artıkları ve `node_modules` Windows paketinden çıkarılarak kurulum boyutu küçültüldü ve NSIS yerinde yükseltmeleri hızlandırıldı.
- **Yerel İmza Sertifikası Adlandırması:** `scripts/setup-local-signing-cert.mjs` sertifika kimliği `CN=Vardenk Local Publisher` ve `FriendlyName = "Vardenk Local Code Signing"` olarak güncellendi (Seçenek 2 gereği `certs/butcepro-local-codesign.*` dosya yolları sabit tutuldu).
- **Sürüm Artışı (`v3.0.1` / `versionCode 12`):** `kisisel_muhasebe.html`, `package.json`, `desktop/preload.cjs`, `scripts/pc-server.mjs`, `android/app/build.gradle` (`versionCode 12`, `versionName "3.0.1"`) ve `ButceProNativePlugin.kt` (`"3.0.1"` / `12L`) güncellendi; masaüstü çıktıları `Vardenk-Setup-3.0.1.exe` ve `Vardenk-3.0.1-Portable.exe` olarak hizalandı.

---

## [3.0.0] — 2026-11-26

### Eklendi
- **30 Saniyede İlk Kurulum Sihirbazı (`#onboardingModal`) ve Ferah Karşılama Şeridi (`#sampleDataBanner`):** 3 adımlı etkileşimli sihirbaz (`Ad` `#obUserName`, `Para Birimi` `#obCurrency`, canlı önizlemeli 6 tema kartı -> opsiyonel ilk hesap `#obWalletName`, `#obWalletBalance`, `#obMonthlyIncome` -> `#obFinishCleanBtn` ile temiz başlangıç veya `#obOpenQrBtn` ile QR cihaz eşleştirme) eklendi. `#sampleDataBanner` üzerine `Hızlı Kurulum (30 sn)` (`#openOnboardingWizardBtn`), `Cihaz Bağla (QR)` (`#samplePairQrBtn`) ve `Örnekleri Temizle` (`#clearSampleBtn`) yerleştirildi; Ayarlar > Genel içine `#reopenOnboardingBtn` eklendi. Modal varsayılan `.hidden` başlar ve boş sekmelerde anlaşılır boş durum kartları gösterilir.
- **Yatırım ve Markalar İçin 3'lü Segmente Alt Sekme Sadeleştirmesi:** `renderInvestments` içine `#investmentsSubTabs` (`Portföyüm` | `Hesaplar & Virman` | `Canlı Piyasalar`, `data-inv-panel`), `renderMerchants` içine `#merchantsSubTabs` (`Abonelikler & Analiz` | `Marka Kataloğu` | `Şablonlar & Özel`, `data-merch-panel`) eklendi. Tüm paneller DOM'da korunup pasif paneller `.hidden` ile gizlenerek ekran yoğunluğu düşürülürken mevcut `.bp-form-drawer` çekmeceleri ve karşılıklı kapanma tam korundu.
- **Evrensel `Escape` Kapatma (`initEvents`) ve Mobil Sihirbaz Uyum Kuralları:** Açık tüm modallar ve `#notifPopover` penceresi `Esc` tuşuyla kapanır; `web-mobile/mobile-safe-area.css` içine `#onboardingModal` için `<640px` bottom-sheet ve güvenli alan kuralları eklendi.

### Değiştirildi
- **2026 "Zümrüt Denge" Birleşik Studio Tasarım Sistemi (`--bg-card` Düzeltmesi ve Tek Zümrüt Aksan):** `:root` ve 6 temanın tamamında eksik `--bg-card: var(--bg-surface-solid)` tanımlanarak `.bp-seg-tab.active`, `.bp-card-soft`, `.xl-sheet-tab.active` ve sabit başlıkların saydam kalma hatası giderildi. Sabit mor `.btn-accent` gradyanı kaldırılıp temalara özgü WCAG >= 4.5:1 kontrastlı `--btn-accent-bg` / `--btn-accent-hover` / `--accent-text` değişkenleri (`ivory` / `obsidian` `#059669`/`#10B981`, koyu zemin `#0B0E14`, grafik renkleri Gelir `#10B981`, Gider `#F43F5E`, Net `#0EA5E9`) uygulandı; `.hero-cockpit` ve zorlama `bg-black/30 text-white` alanları tema uyumlu `.field-input` ve `.surface-elevated` bileşenlerine dönüştürüldü.
- **Masaüstü Üst Bar, Yan Menü ve Çerçevesiz Windows Penceresi (`autoHideMenuBar: true`):** Masaüstü üst bar düğmeleri `whitespace-nowrap shrink-0` ile tek satıra sığdırıldı; `15.75rem` yan menüdeki 12 sekmenin tamamı `900px` masaüstü yüksekliğinde kesilmeden sığacak biçimde kompaktlaştırıldı (2 satırlı alt durum alanı). `desktop/electron-main.cjs` içinde `autoHideMenuBar: true` ve `backgroundColor: '#0B0E14'` ayarlanarak kalıcı gri menü çubuğu kaldırıldı (`Alt` ve `Ctrl+N`/`Ctrl+K`/`Ctrl+R` kısayolları korundu).
- **Yönetici Genel Bakış (`renderDashboard`) ve Mobil Gezinme (`#mobileBottomNav`):** Tekrar eden Net Varlık / işlem düğmeleri ve 2x2 pastel kutular kaldırıldı; tek Yönetici Özet Kartı, `#q15Form`, `#dashboardSyncVaultBar`, yatay taşmayan `overflow-x-auto` canlı kur şeridi ve 2 dengeli Bento satırı (`Yaklaşan Ödemeler` | `Cüzdanlar & Markalar` sekmeli kart dahil) kuruldu. Mobil üst bar kısa tek kelimelik başlıklarla (`390px` sıfır kesme) ve `#mobileBottomNav` 5 slotlu (`Özet`, `İşlemler`, ortada `+`, `Varlıklar`, `Menü`) düzene güncellendi.
- **Gelir & Giderler Mobil Çakışma Düzeltmesi, Tarih Gruplu Akış ve 2 Kartlı Eşitleme Merkezi:** Mobilde `#filterSearch` ile `Liste | Takvim | Excel ->` seçicisinin çakışma hatası 2 satırlı başlıkla giderildi; işlemler `Bugün`, `Dün` ve tarih başlıklarıyla gruplanıp masaüstü satır aksiyonları hover/focus üzerinde sakinleştirildi. Ayarlar > Eşitleme sekmesi 2 sakin studio kartına (`Hızlı Cihaz Eşleştirme` + `Kişisel Bulut Kurulumu - GitHub Gist`) bölündü.
- **Sürüm ve Yayın Paketleri (`v3.0.0` / `versionCode 11`):** `kisisel_muhasebe.html`, `package.json`, `desktop/preload.cjs`, `scripts/pc-server.mjs`, `android/app/build.gradle` (`versionCode 11`, `versionName "3.0.0"`) ve `ButceProNativePlugin.kt` güncellendi; masaüstü çıktıları `Vardenk-Setup-3.0.0.exe` ve `Vardenk-3.0.0-Portable.exe` oldu.

---

## [2.7.0] — 2026-11-23

### Eklendi
- **Yerleşik Yerel `SQLite` Motorları (`vardenk_ledger.db`) ve 10.000+ Satır Ölçeği:**
  - **Windows Masaüstü (`desktop/sqlite-db.cjs`):** Sıfır harici npm paketiyle yerleşik Node 24 / Electron 45 `node:sqlite` (`DatabaseSync`, `WAL` + `synchronous = NORMAL` + `FTS5` `unicode61`) motoru eklendi; eski Node sürümleri için sessiz graceful fallback içerir. `desktop/electron-main.cjs` ve `desktop/preload.cjs` üzerinden 5 IPC kanalı (`butcepro:sql-sync`, `butcepro:sql-load-state`, `butcepro:sql-search`, `butcepro:sql-analytics`, `butcepro:sql-stats`), `ButceProDesktop.sql*` köprü metotları ve `--smoke-test` `hasSqlApi` kontrolü bağlandı.
  - **Android Yerel Motor (`VardenkSqliteStore.kt`):** Hiçbir yeni izin veya harici C++/NDK Gradle bağımlılığı eklemeden standart Android SDK `SQLiteOpenHelper` (`enableWriteAheadLogging()` `WAL` + `FTS4`) katmanı (`minSdkVersion 23` uyumlu) eklendi; `ButceProNativePlugin.kt` içinde arka plan `sqlExecutor` (`Executors.newSingleThreadExecutor()`) üzerinde 5 `@PluginMethod` (`sqlSyncState`, `sqlLoadState`, `sqlSearchTransactions`, `sqlGetAnalytics`, `sqlGetStats`) sunuldu.
  - **Ortak Şema ve 5 B-tree İndeks:** `meta`, `transactions`, `idx_tx_date`, `idx_tx_year_type`, `idx_tx_month_type`, `idx_tx_cat_year`, `idx_tx_merchant` ve `transactions_fts` (+ masaüstü `snapshots` max 20) tablolarıyla 10.000+ işlemde milisaniye sorgu performansı sağlandı.
- **3 Katmanlı `VardenkSqlEngine` Adaptörü ve Türkçe Aksansız Tam Metin Arama (`foldTurkishSearch`):**
  - PC (`node:sqlite` `fts5`) -> Android (`android-sqlite` `fts4`) -> Web/VM (`indexeddb-fts-index` `tr-folded-index` ters indeks) katmanları tek arayüzde birleştirildi; `saveState()` (`500ms` debounce + `flushSyncBeforeBackground()`) ve `hydrateFromDurableSources()` akışına entegre edildi.
  - `#filterSearch` (Gelir & Giderler) ve `Ctrl+K` Komut Paleti (`#cmdInput`) çoklu kelimeli Türkçe aksansız aramaya (`"alisveris"` -> `"Alışveriş"`, `"dogalgaz"` -> `"Doğalgaz"`, `"migros sut"`) yükseltildi; yazma odağını bozmadan güncellenen `#txSqlStatusStrip` eklendi.
- **Çok Yıllı Analiz Çekmecesi (`#multiYearDrawer`) ve Motor Denetimi:** Ayarlar > Veri & Yedek (`#localDbVaultCard`) içine aktif motor rozeti (`#sqlEngineBadge`), `#sqlReindexBtn` (`SQLite İndeksini Yenile`) ve `#toggleMultiYearDrawerBtn` ile açılan varsayılan gizli `.bp-form-drawer.hidden` `#multiYearDrawer` (`#multiYearYearFilter`, `#multiYearAnalyticsContainer`, `#cancelMultiYearDrawerBtn`) eklendi.

### Değiştirildi
- Uygulama, paket ve CI sürüm hedefleri `v2.7.0` (`versionCode 10`) ve `node-version: '24'` (`.github/workflows/windows-exe.yml`, `.github/workflows/android-apk.yml`) ile güncellendi; masaüstü çıktıları `Vardenk-Setup-2.7.0.exe` ve `Vardenk-2.7.0-Portable.exe` oldu.

### Güvenlik
- `desktop/sqlite-db.cjs` (`sanitizeStateForStorage`) ve `VardenkSqliteStore.kt` motorları `vardenk_ledger.db` içine durum verisi yazmadan önce `token`, `githubToken`, `syncToken` ve `syncConfig` alanlarını kesinlikle temizler; Android `AndroidManifest.xml` ve `build.gradle` dosyalarına hiçbir yeni izin veya dış bağımlılık eklenmedi.

---

## [2.6.0] — 2026-11-23

### Eklendi
- **Kalıcı Yerel Veritabanı (`VardenkLocalDB` — `vardenk_db_v1` IndexedDB):** `meta`, `transactions` (`by_date`, `by_type`, `by_cat`, `by_updated` indeksleri) ve `snapshots` (`by_ts` indeksi, en fazla `20` yuvarlanan anlık görüntü, `'daily'` gün başına tekilleştirme) ObjectStore yapısı ile `navigator.storage.persist()` kalıcı depolama isteği eklendi. `QuotaExceededError` durumunda veri düşürmeyen koruyucu kayıt ve `hydrateFromDurableSources()` ile boş/örnek başlangıçta veya daha yeni `_updatedAt` algılandığında otomatik kurtarma / `mergeStates` birleştirme sağlandı.
- **3 Katmanlı Silinmeye Karşı Yedek Kasası:**
  - **Windows Masaüstü (`desktop/vault.cjs`):** `Belgelerim/Vardenk-Yedekler` klasörüne atomik yazımla `vardenk-latest.json`, en yeni `14` günlük `vardenk-YYYY-MM-DD.json` ve en fazla `5` koruyucu `vardenk-pre-reset-YYYY-MM-DD-HHmmss.json` kaydeder; yol geçişi korumalı 5 IPC kanalı (`butcepro:vault-save`, `butcepro:vault-read-latest`, `butcepro:vault-list`, `butcepro:vault-read-file`, `butcepro:vault-open-folder`) ve `window.ButceProDesktop` yedek metotları eklendi.
  - **Android İzinsiz Kasa (`ButceProNativePlugin.kt`):** Android 10+ (API 29+) cihazlarda yeni depolama izni eklemeden `MediaStore.Downloads` üzerinden `İndirilenler/Vardenk-Yedekler` klasörüne (uygulama kaldırılsa bile kalır) ve uygulama içi `filesDir/vardenk-vault` kasasına yedek yazıp `_updatedAt` karşılaştırmasıyla geri okuyan `saveLocalVaultBackup`, `readLatestLocalVaultBackup` ve `getVaultBackupInfo` eklentileri eklendi (`AndroidManifest.xml` değişmedi).
  - **Bulut Günlük Yedeği (`vardenk-backup-daily.json`):** Bağlı gizli GitHub Gist içinde günde 1 kez tam durum yedeği güncellenir ve `#restoreCloudDailyBackupBtn` (`restoreCloudDailyBackup()`) ile geri yüklenebilir.
- **Sıfırlama Öncesi Acil Emniyet (`pre-reset`) ve 2026 Sade Arayüz Göstergeleri:** `#resetEmptyBtn` temizliğinden hemen önce `saveEmergencyPreResetBackup(state)` hem `VardenkLocalDB`'ye hem Dış Yedek Kasasına `pre-reset` kopyası yazar. Genel Bakışa kompakt `#dashboardSyncVaultBar` (`#dashQuickSyncBtn`, `#dashQuickVaultBtn`), her zaman görünür eşitleme düğmeleri (`#cloudSyncBtn`, `#mobileCloudSyncBtn`), Ayarlar > Eşitleme içine canlı ritim rozeti + `#syncAutoToggle` + `#restoreCloudDailyBackupBtn` ve Ayarlar > Veri & Yedek içine `#localDbVaultCard` (`#vaultBackupNowBtn`, `#vaultRestoreLatestBtn`, `#vaultOpenFolderBtn`, `#toggleSnapshotsDrawerBtn`) + varsayılan gizli `.bp-form-drawer.hidden` `#snapshotsDrawer` eklendi.

### Değiştirildi
- **Doğrudan Canlı Eşitleme Ritimleri ve Yaşam Döngüsü:** `CLOUD_PUSH_DEBOUNCE_MS = 800` (`800ms` hızlı gönderim), `CLOUD_POLL_INTERVAL_MS = 15000` (`15s` ETag `304` koşullu canlı denetim), `AUTO_PULL_THROTTLE_MS = 3000` (`3s` odağa/uygulamaya dönüş çekmesi) ve çevrimiçi geçici hata yeniden deneme (`10s -> 30s -> 60s`) devreye alındı. `window` `focus`, Electron `mainWindow.on('focus')` (`'window-focus-sync'`), Android `appStateChange`/`resume` (`web-mobile/native-runtime.js`) ve `visibilitychange`/`pagehide` çıkışlarında `flushSyncBeforeBackground()` (`keepalive: true` `< 60000` B + anında DB/Kasa kaydı) çalışır.
- Uygulama ve paket sürümü `v2.6.0` (`versionCode 9`) olarak güncellendi (`kisisel_muhasebe.html`, `package.json`, `desktop/preload.cjs`, `android/app/build.gradle`); masaüstü kurulum çıktıları `Vardenk-Setup-2.6.0.exe` ve `Vardenk-2.6.0-Portable.exe` ile hizalandı.

### Güvenlik
- Masaüstü (`sanitizeStateJsonForVault`) ve Android (`ButceProNativePlugin.kt`) dış yedek kasalarına yazılmadan önce `token`, `githubToken`, `syncToken` ve `syncConfig` alanları kesinlikle temizlenir; gizli belirteçler `Belgelerim/Vardenk-Yedekler` veya `İndirilenler/Vardenk-Yedekler` klasörlerine yazılmaz.

---

## [2.5.0] — 2026-11-23

### Eklendi
- **Vardenk Marka Kimliği ve Taslak 1 "Zümrüt Denge" Görsel Sistemi**: Uygulama adı `Vardenk` ("Gelir, gider ve varlık: tek dengede") olarak yenilendi; koyu temada `#0B0F17` / `#111827` squircle zemin üzerinde `#10B981` -> `#34D399` 3 parçalı dilimli `V` SVG rozeti (`.bp-brand-badge`, `viewBox="0 0 192 192"`), açık temada (`ivory` / `html:not(.dark)`) `#10B981` zemin üzerinde `#FFFFFF` parçalı `V` rozeti ve satır içi data-URI favicon eklendi.
- `scripts/generate-icons.mjs` içinde 3 parçalı dilimli `V` poligonları için 4x4 supersampled rasterizer uygulanarak tüm web/PWA ikonları, 4 çerçeveli (`16, 32, 48, 256`) `web-mobile/icons/butcepro.ico` ve 15 Android `mipmap-*/ic_launcher*.png` dosyası (`rounded`, `maskable`, `circle`, `foreground`) yeniden üretildi; Android adaptif ön plan, splash (`#0B0F17`) ve widget SVG/XML kaynakları Taslak 1 geometrisiyle güncellendi.

### Değiştirildi
- Uygulama ve paket sürümü `v2.5.0` (`versionCode 8`) olarak güncellendi (`kisisel_muhasebe.html`, `package.json`, `desktop/preload.cjs`, `android/app/build.gradle`, `capacitor.config.ts`, `electron-builder.yml`, `web-mobile/manifest.json`, `web-mobile/privacy.html`).
- Yayın dosya adları sadeleştirildi: Windows masaüstü çıktıları `Vardenk-Setup-2.5.0.exe`, `Vardenk-2.5.0-Portable.exe`, `win-unpacked/Vardenk.exe` ve Masaüstü kısayolu `Vardenk.lnk` oldu (`scripts/install-pc-shortcut.mjs` eski `BütçePro.lnk` kısayolunu temizler); Android çıktıları `Vardenk-android.apk` (`standard` DEX-temiz), `Vardenk-full.apk` (`full`), `Vardenk-debug.apk` ve `Vardenk-release.aab` olarak güncellendi (`scripts/pc-server.mjs` geriye dönük uyumluluk için `/download/ButcePro-release.apk` takma adını korur).
- Android uygulama içi güncelleme APK seçicisi önce Play Protect uyumlu standart `Vardenk-android.apk` varlığını seçecek biçimde güncellendi (`Vardenk-full.apk` önünde öncelik).
- **Seçenek 2 — Sıfır Veri Kaybı ve Süreklilik Sözleşmesi**: Mevcut kullanıcıların veri, profil, eşitleme ve mağaza güncelleme sürekliliğini korumak için `package.json` `name: "butcepro-mobile"` (`%APPDATA%\butcepro-mobile`), `electron-builder.yml` `appId: com.butcepro.desktop`, `applicationId "com.butcepro.app"`, `butcepro_state_v4`, `butcepro_cloud_sync_v1`, `butcepro-data.json`, `window.ButceProDesktop`, `window.ButceProNativeBridge`, `app://butcepro/index.html` ve `butcepro:*` IPC/olay adları sabit tutuldu.
- Kalıcı proje belgeleri (`AGENTS.md`, `CLAUDE.md`, `CHANGELOG.md`, `README.md`, `docs/TECH_STACK_AND_ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/PLAY_STORE_CHECKLIST.md`, `docs/PRIVACY_POLICY.md`) `Vardenk v2.5.0` (`versionCode 8`) ile hizalandı.

---

## [2.4.0] — 2026-11-22

### Eklendi
- **Progresif Görünüm / İstekle Açılan Formlar (Read First, Act On Demand)** mimarisi (`.bp-form-drawer` ve `.bp-field-label` bileşenleri): Masaüstü ve mobilde 15 ikincil ekleme/transfer formu varsayılan `.hidden` durumuna alındı; `+ Ekle` / `Virman Yap` düğmeleriyle en fazla 2–3 sütunlu, açık etiketli ve `İptal`/`Kaydet` butonlu çekmece olarak açılıyor (`aria-expanded` + otomatik odaklanma + kardeş çekmecelerde karşılıklı kapanma).
- Yatırım & Portföy (`#toggleAddWalletBtn`, `#toggleWalletTransferBtn`, `#toggleAddInvDrawerBtn`), Kartlar & Taksitler (`#toggleAddCardBtn`, `#toggleAddInstDrawerBtn`), Bireysel Borç/Alacak (`#toggleAddDebtDrawerBtn`), Markalar & Abonelikler (`#toggleAddSubBtn`, `#toggleAddPresetDrawerBtn`, `#toggleAddCustomMerchantBtn`), Takvim & Faturalar (`#addBillForm`), Planlama (`#addWishForm`, `#addSfForm`, `#addGoalForm`), Kategoriler (`#addCatForm`) ve Excel Tabloları (`#xlToggleQuickAddBtn` -> `#xlQuickAddTxForm`) akışları temiz çekmecelere taşındı.

### Değiştirildi
- Uygulama ve paket sürümü `v2.4.0` (`versionCode 7`) olarak güncellendi (`kisisel_muhasebe.html`, `package.json`, `desktop/preload.cjs`, `android/app/build.gradle`).
- Sıkışık 5–7 sütunlu satır içi `<form>` şeritleri (`lg:grid-cols-5`/`6`/`7`) ve masaüstünde formları zorla açık tutan `sm:grid`/`sm:block` sınıfları kaldırıldı (`#q15Form`, `#inlineQuickTxForm`, `#txForm`, `#pinUnlockForm`, `#purchaseSimForm`, `#settingsForm` ve `#cloudSyncForm` erişilebilir hızlı giriş/ayar akışları olarak korundu).
- Kalıcı proje belgeleri (`AGENTS.md`, `CHANGELOG.md`, `docs/TECH_STACK_AND_ARCHITECTURE.md`, `README.md`, `docs/ROADMAP.md`, `docs/PLAY_STORE_CHECKLIST.md`) `v2.4.0` ve progresif çekmece ilkesiyle güncellendi.

---

## [2.3.0] — 2026-11-22

### Eklendi
- 2026 Bento görsel diliyle yenilenen, 1 açık + 5 koyu temanın tamamıyla uyumlu özet ve işlem kartları (`kisisel_muhasebe.html`).
- Mobilde yatay taşmayı önleyen Excel Tabloları kart görünümü (`#xlMobileCardList`, `#xlMobileViewToggle`) ve katlanabilir araç çekmecesi (`#xlToolsToggleBtn`, `#xlToolsDrawer`).
- Gelir & Giderler sekmesinde mobilde katlanabilir filtre çekmecesi (`#txFilterToggleBtn`) ve aktif filtre sayacı.
- Gerçek Chromium penceresi üzerinden `390x844` mobil ve `1440x900` masaüstü görünümlerini otomatik denetleyen `--ui-audit` modu (`desktop/electron-main.cjs`, `scripts/run-ui-audit.mjs`, `npm run qa:ui-audit`).
- Geliştirici ve ajan hafızası için `CHANGELOG.md` ile `docs/TECH_STACK_AND_ARCHITECTURE.md` kalıcı mimari belgesi.

### Değiştirildi
- Eski ağır gradyanlı `.hero-cockpit` stili açık ve koyu temalarda yüksek okunaklı 2026 Bento yüzeyine dönüştürüldü.
- `README.md`, `AGENTS.md`, `docs/ROADMAP.md` ve `docs/PLAY_STORE_CHECKLIST.md` belgeleri `v2.3.0` (`versionCode 6`) ve kişisel kullanım önceliğine göre güncellendi.

### Düzeltildi
- Türkçe ondalık tutar ayrıştırıcısı (`parseTrAmount`) eklenerek `1.250,50`, `250,75` ve `1250.50` biçimlerindeki giriş hataları giderildi; `#q15Form` ve `#inlineQuickTxForm` üzerine hızlı çift tıklamaya karşı 300ms koruma eklendi.
- `390px` mobil ekranlarda üst çubuk sıkışması, takvim 7 sütun taşması, Gider Dağılımı donut yerleşimi ve alt çekmece modal buton kesilmesi (`max-height: 90dvh`) düzeltildi.

---

## [2.2.0] — 2026-11-22

### Eklendi
- Uygulama içi tek tıkla otomatik güncelleme çubuğu (`#appUpdateBanner`), açılış ve 6 saatlik arka plan sürüm kontrolü, özel `https://` JSON `feedUrl` desteği (`checkCustomFeed`) ve masaüstü otomatik kurulum akışı (`butcepro:auto-install-update`).
- 15 sn Hızlı İşlem girişinin yanına `+` yazmadan tek dokunuşla tür seçen `Gider` / `Gelir` hap düğmeleri (`#q15ModeExpense`, `#q15ModeIncome`).
- Ayarlar ekranında 4 sekmeli düzenli yapı (`Genel`, `Eşitleme`, `Güncelleme`, `Veri & Yedek`) ve ferah Genel Bakış özet kartı.
- Android yerel eklentisinde `openExternalUrl` ve `getAppInfo` köprü metotları (`ButceProNativePlugin.kt`); PWA modunda Service Worker güncelleme olayı (`butcepro:sw-update-ready`).

### Değiştirildi
- Son kullanıcının kafasını karıştıran geliştirici teknik kutuları Ayarlar ekranından kaldırıldı.
- Android bildirim dinleyici kodları (`ButceProNotificationListener.kt` ve `NotificationFeatureBridge.kt`) tamamen `android/app/src/full/` kaynak setine taşındı; `src/standard/` yalnız güvenli köprüyle ayrıştırıldı.

### Güvenlik
- `scripts/build-apk.mjs` ve `.github/workflows/android-apk.yml` içine `verifyStandardDexSecurityGate` eklenerek doğrudan kurulum (`standard`) APK'sının `classes*.dex` bayt kodunda bildirim dinleyici, banka paketi, pil muafiyeti ve OTP dizgelerinin 0 olması zorunlu kılındı.

---

## [2.1.1] — 2026-11-22

### Eklendi
- Android Gradle `distribution` flavor ayrımı (`standard` varsayılan doğrudan kurulum APK'sı ve `full` Play Store / tam APK varyantı; `npm run android:apk:full`).
- 5 Android ekran yoğunluğu için 15 gerçek BütçePro başlatıcı PNG ikonu (`scripts/generate-icons.mjs`) ve Android 13+ monochrome temalı ikon uyumu.

### Düzeltildi
- Doğrudan kurulum (`standard`) APK modunda Ayarlar bildirim rozeti ve düğmesi için anlaşılır Türkçe bilgilendirme mesajı eklendi.

### Güvenlik
- Kullanılmayan `POST_NOTIFICATIONS` izni manifestten çıkarıldı, `android:usesCleartextTraffic="false"` eklendi ve `aapt2 dump xmltree` tabanlı manifest güvenlik kapısı (`verifyStandardManifestSecurityGate`) devreye alındı.

---

## [2.1.0] — 2026-11-22

### Eklendi
- Electron tabanlı gerçek Windows `.exe` masaüstü uygulaması (`desktop/electron-main.cjs`, `desktop/preload.cjs`, `electron-builder.yml`, NSIS Kurulum + Portable `.exe`, sistem tepsisi menüsü, `--hidden` açılışta tepsiye başlatma, pencere kalıcılığı, yerel PDF rapor kaydetme).
- Uygulama içi GitHub Release güncelleme denetleyici (`desktop/updater.cjs`) ve Windows Authenticode kod imzalama hattı (`scripts/sign-windows.mjs`, `scripts/setup-local-signing-cert.mjs`, `dist/desktop/SHA256SUMS.txt`).
- Google Play Store `.aab` derleme desteği (`--aab`, `--all`, `npm run android:aab`) ve GitHub Actions iş akışları (`.github/workflows/android-apk.yml`, `.github/workflows/windows-exe.yml`).
- Uygulama içi ve web Gizlilik Politikası (`#privacyPolicyModal`, `web-mobile/privacy.html`), bozuk depolama kurtarma yedeği (`butcepro_corrupt_backup_v1`), aynı Wi-Fi üzerinden QR ile APK indirme (`npm run pc:install-phone`) ve proje belgeleri (`AGENTS.md`, `CLAUDE.md`, `README.md`, `docs/`).

### Düzeltildi
- Türk bankalarına ait `FAST` / `EFT` / `havale` gelen transfer bildirimlerinin gelir olarak doğru sınıflandırılması ve taksitli harcamaların gelirle karışmaması (`parseBankNotification`).

### Güvenlik
- Google Play Store uyumu için `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` izni kaldırıldı; `android:allowBackup="false"`, `backup_rules.xml`, `data_extraction_rules.xml` ve `network_security_config.xml` eklendi.

---

## [2.0.0] — 2026-11-22

### Eklendi
- Capacitor 7 hibrit Android altyapısı (`com.butcepro.app`), `ButceProNativeBridge` (`v2.0`), yerel SQLite bildirim kuyruğu (`butcepro_notif_queue.db`), biyometrik kilit (`BiometricPrompt`) ve `+ 15 sn Hızlı İşlem` ana ekran widget'ı.
- Tamamen çevrimdışı `./vendor/*` paketleme (`scripts/sync-web.mjs`), yerel SVG QR eşleştirme (`BP-SYNC`) ve `_deletedIds` tombstone destekli `mergeStates` Gist çoklu cihaz eşitlemesi.
- Zero-FOUC tema ön-yükleme betiği, R8 kod küçültme (`minifyEnabled true`) ve otomatik QA doğrulama paketi (`tests/qa-verify.mjs`).
