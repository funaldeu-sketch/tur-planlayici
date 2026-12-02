# Tur Planlayıcı

Toptancılar için web tabanlı tur ve rota planlayıcı. Firma hesabı açılır, depolar ve araçlar girilir, günün siparişleri (Excel/CSV ya da ERP ekranından kopyala-yapıştır) yüklenir ve turlar araç kapasitesi, şoför, tur süresi ve teslim saatlerine göre oluşturulur.

## Durum: Aşama 3 (veri girişi)

- Giriş, kayıt, çıkış; her firmanın ayrı hesabı.
- Ayarlar (depolar, araçlar, şoförler, tur listesi, konum önbelleği) tarayıcıda değil sunucuda, firma başına saklanır.
- Firmaya özel kurallar (müşteri açılış saati, posta koduna göre depo, özel durak süresi vb.) koddan çıkarıldı; firma profilinde (`companies.profile`) tutulur.
- Planlama motoru (`public/app/core.js`) tarayıcıda çalışır.

- Yeni firma ilk girişte kurulum sihirbazıyla depo, araç/şoför ve çalışma kurallarını adım adım girer (sonra başlıktaki "Kurulum sihirbazı" bağlantısıyla tekrar açılır).

- Sipariş dosyasında zorunlu sütun (müşteri adı, posta kodu, şehir, kg) bulunamazsa "Sütun eşleştirme" ekranı açılır. Eşleştirme firma başına kaydedilir; sonraki dosyalarda sütun sırası değişse bile başlık adlarına göre bulunur.
- Adres kontrolü: tanınmayan ülke, ülke biçimine uymayan posta kodu ve posta kodu-şehir uyuşmazlığı listelenir. Düzeltme müşteri için hatırlanır ve sonraki günlerde kendiliğinden uygulanır.
- Posta kodu koordinat tablosu (GeoNames, CC BY 4.0) sunucuda `node scripts/build-plz.js` ile bir kez oluşturulur (`public/app/plz/*.json`, depoya eklenmez). Tablo yoksa kontrol yalnızca biçime bakar.

- Elle sipariş girişi (Excel'siz): "Elle giriş" sekmesinde müşteri adı, numarası ya da şehrinin ilk harfleri yazılır, listeden seçilir, kg girilir. Liste tarih başına kaydedilir; "Geçen seferkileri ekle" önceki günün siparişlerini getirir. Müşteri listesi okunan her sipariş dosyasından kendiliğinden öğrenilir, ayrıca elle ya da başlıklı bir müşteri dosyasıyla eklenir.

Henüz yok (sonraki aşamalar): kendi harita/rota sunucumuz, abonelik ödemesi, Hanware bağlantısı, Almanca arayüz.

**Aşama 4 (sürüyor):** Sunucuda rota (OSRM), adres (Photon) ve harita (Protomaps) kendi servislerimizden gelir; tarayıcı bunlara uygulama üzerinden, giriş yapmış olarak ulaşır (`server/services.js`, ortam değişkenleri `OSRM_URL`, `GEOCODER_URL`, `PMTILES_FILE`). Kütüphaneler ve yazı tipleri de kendi sunucumuzdan yüklenir (dış CDN ve Google Fonts yok). Bu değişkenler verilmezse (yerel geliştirme) tarayıcı herkese açık servisleri (Nominatim, Photon, OSRM demo, Esri) kullanır; bunlar ticari kullanıma uygun değildir. Kurulum: [deploy/README.md](deploy/README.md).

## Tanıtım sitesi

Giriş yapmamış ziyaretçi `/` adresinde Almanca tanıtım sayfasını görür (`public/site/`, `server/site.js`; hareketler `public/site/site.js`, hareket azaltma tercihine uyar). Ürün adı `MARKA_ADI` ortam değişkeninden gelir (varsayılan "Tourenplaner"); `YASAL_EMAIL` verilirse "Schreiben Sie uns" düğmesi çıkar. Firmaya özel ayarlar (ör. özel kg raporu) yalnız firma profilinde tutulur, kodda firma adı geçmez.

## Yerelde çalıştırma

Gerekenler: Node.js 20+, PostgreSQL 14+.

```bash
npm install
createdb tur_planlayici
export DATABASE_URL=postgres://KULLANICI:SIFRE@localhost/tur_planlayici
npm start            # veritabanını günceller ve http://localhost:3000 adresinde açar
npm test             # planlama motoru testleri
npm run e2e          # tarayıcı testleri (sunucu açıkken; Playwright gerekir)
```

Hazır profille firma oluşturmak (ör. mevcut bir müşterinin ayarlarını taşımak):

```bash
node scripts/seed-company.js --profile private/firma.json --name "Firma GmbH" --email kisi@firma.de
```

`private/` klasörü müşteri verisi içerir ve depoya eklenmez.

## Yapı

| Klasör | İçerik |
| --- | --- |
| `server/` | Express sunucusu: oturum, kayıt/giriş, ayar kaydı |
| `migrations/` | Veritabanı şeması (sırayla bir kez uygulanır) |
| `public/app/` | Planlayıcı ekranı: `core.js` planlama motoru, `app.js` arayüz |
| `public/` | Giriş ve kayıt sayfaları |
| `profiles/default.json` | Yeni firmanın boş profili |
| `scripts/` | Yönetim komutları |
| `test/` | Testler |

## Firma profili

`companies.profile` alanı: başlık, depolar, araçlar, tur listesi, haftalık tur günleri, sipariş hatırlatma listesi, kayıtlı müşteri konumları (`master`) ve kurallar (`rules`). Kuralların biçimi `public/app/core.js` içindeki `setRules` fonksiyonunda.
