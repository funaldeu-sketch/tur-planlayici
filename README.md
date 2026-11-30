# Tur Planlayıcı

Toptancılar için web tabanlı tur ve rota planlayıcı. Firma hesabı açılır, depolar ve araçlar girilir, günün siparişleri (Excel/CSV ya da ERP ekranından kopyala-yapıştır) yüklenir ve turlar araç kapasitesi, şoför, tur süresi ve teslim saatlerine göre oluşturulur.

## Durum: Aşama 2 (kurulum sihirbazı)

- Giriş, kayıt, çıkış; her firmanın ayrı hesabı.
- Ayarlar (depolar, araçlar, şoförler, tur listesi, konum önbelleği) tarayıcıda değil sunucuda, firma başına saklanır.
- Firmaya özel kurallar (müşteri açılış saati, posta koduna göre depo, özel durak süresi vb.) koddan çıkarıldı; firma profilinde (`companies.profile`) tutulur.
- Planlama motoru (`public/app/core.js`) tarayıcıda çalışır.

- Yeni firma ilk girişte kurulum sihirbazıyla depo, araç/şoför ve çalışma kurallarını adım adım girer (sonra başlıktaki "Kurulum sihirbazı" bağlantısıyla tekrar açılır).

Henüz yok (sonraki aşamalar): sütun eşleştirme ve adres kontrol ekranı, kendi harita/rota sunucumuz, abonelik ödemesi, Hanware bağlantısı, Almanca arayüz.

**Dikkat:** Adres ve rota için hâlâ ücretsiz herkese açık servisler (Nominatim, Photon, OSRM demo, Esri harita) kullanılıyor. Bunlar ticari kullanıma uygun değil; Aşama 4'te kendi sunucumuza taşınacak.

## Yerelde çalıştırma

Gerekenler: Node.js 20+, PostgreSQL 14+.

```bash
npm install
createdb tur_planlayici
export DATABASE_URL=postgres://KULLANICI:SIFRE@localhost/tur_planlayici
npm start            # veritabanını günceller ve http://localhost:3000 adresinde açar
npm test             # planlama motoru testleri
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
