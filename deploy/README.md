# Sunucu kurulumu (Aşama 4)

Hepsi tek sunucuda, Almanya'da çalışır (şu an netcup VPS 1000, Nürnberg). Müşteri adresleri ve rotalar dışarıdaki bir servise gönderilmez.
Üretimde (`NODE_ENV=production`) tarayıcı hiçbir durumda dış harita, adres ya da rota servisine gitmez: bir servis yoksa
ya da bulamazsa posta kodu tablosuna düşer (adres yaklaşık olur) veya açık bir hata verir.

| Servis | Ne yapar | Veri kaynağı |
| --- | --- | --- |
| `app` | Uygulama (Node.js) | — |
| `db` | PostgreSQL 16, firma ve kullanıcı verisi | — |
| `osrm` | Yol mesafesi, süre ve rota | OpenStreetMap (Geofabrik), ODbL |
| `photon` | Adres → koordinat (`PHOTON_ULKELER`, ör. "de nl be lu". Tek ülkede GraphHopper'ın hazır veritabanı açılır; birden çok ülkede her ülkenin JSON dökümü tek veritabanına aktarılır, Almanya ile 1-3 saat. Dökümü olmayan ülke, şu an Lüksemburg, posta kodu tablosuna düşer) | OpenStreetMap (GraphHopper Photon verisi), ODbL |
| `caddy` | HTTPS (Let's Encrypt), sıkıştırma | — |
| Harita dosyası | Harita görüntüsü (Protomaps, `app` üzerinden) | OpenStreetMap, ODbL |
| Posta kodu tablosu | Posta kodu → koordinat, şehir kontrolü | GeoNames, CC BY 4.0 |

## Önerilen sunucu

- **Pilot:** Almanya + Benelux (`BOLGELER` varsayılanı) için 8 GB bellekli, en az 80 GB diskli bir sunucu (ör. netcup VPS 1000: 4 çekirdek x86, 8 GB, 128 GB, Nürnberg; Arm işlemci denenmedi). Veri hazırlığında betik 16 GB geçici takas alanı açar (daha yavaş ama tek seferlik); ayrıca 4 GB kalıcı takas kurar. Rota servisi `--mmap` ile çalışır: veri belleğe kopyalanmaz, diskten eşlenir.
- **Avusturya ve diğer komşular da eklenirse:** 16 GB bellek, en az 160 GB disk.
- Sunucu sağlayıcının panelinden sonradan büyütülebilir. Sağlayıcıyla AVV (Art. 28 DSGVO) kapatılmalı; sağlayıcı değişirse `public/legal/datenschutz.html` ve `docs/AVV-Entwurf.md` güncellenmeli.

## Kurulum

1. Sunucuyu Ubuntu 24.04 ile açın, alan adının A kaydını (`@` ve `www`) sunucunun IP adresine yönlendirin; `www` adresi ana adrese yönlenir. Alan adı henüz yoksa `ALAN_ADI` olarak IP'nin tireli hâlini kullanın (ör. IP 203.0.113.10 ise `203-0-113-10.sslip.io`); alan adı gelince `.env`'de değiştirip `docker compose up -d` yeter.
2. Sunucuda:
   ```bash
   git clone https://github.com/funaldeu-sketch/tur-planlayici.git /opt/tur && cd /opt/tur
   sudo bash deploy/hazirla.sh            # .env'yi hazırlar: şifreleri üretir, alan adı yoksa geçici IP.sslip.io adresi
                                          # (alan adı varsa: sudo bash deploy/hazirla.sh tur.ornek.de)
   sudo bash deploy/kurulum.sh
   ```
   İlk kurulum, rota verisinin hazırlanması yüzünden 1-2 saat sürebilir.
3. `https://ALAN_ADI/` tanıtım sitesini (Almanca) açar; ilk firma hesabı `https://ALAN_ADI/kayit` adresinden açılır. Ürün adı `.env`'de `MARKA_ADI`.

Güncelleme: `git pull && cd deploy && docker compose up -d --build`.
Harita, rota, adres ve posta kodu verisi her ayın ilk pazarı 01:30'da kendiliğinden yenilenir (`/etc/cron.d/tur-guncelleme`, kayıt `/var/log/tur-guncelleme.log`). Kurulum bunu ayarlar; eski kurulumlarda bir kez `sudo bash deploy/kurulum.sh zamanla`. Elle yenileme: `sudo bash deploy/kurulum.sh veri`. Aynı anda iki kurulum çalışmaz (kilit).

## Firmaya özel profil

Firmaya özel ayarlar (ör. özel kg raporu `features.kgReport`) depoda değil, firma profilinde durur. Profil dosyası değişince (`private/…json`) aynı komutla yeniden yüklenir; e-posta varsa mevcut firmanın profili güncellenir:

```bash
docker compose exec app node scripts/seed-company.js --profile /yol/firma.json --name "Firma GmbH" --email kisi@firma.de
```

Özel kg raporu artık kural nesnesidir (`{total, rows, rules}`); eski metin değeri geçersiz sayılır ve uygulamada uyarı çıkar. Eski profili bu sürümle yayına almadan önce güncelleyin.

## Deneme süresi ve paketler

Siteden kaydolan firma 14 gün deneme alır (`DENEME_GUN`). Süre bitince rota, adres ve Hanware servisleri kapanır; veriler, dışa aktarma ve hesap silme açık kalır. Paket alınmazsa firma `DENEME_SILME_GUN` (30) gün sonra tüm verisiyle silinir (Datenschutz metninde yazılı). `seed-company.js` ile açılan firmalar `pilot` paketindedir. Paketi elle değiştirmek için:

```bash
docker compose exec app node scripts/paket.js kisi@firma.de pilot      # süresiz
docker compose exec app node scripts/paket.js kisi@firma.de deneme 14  # denemeyi 14 gün uzat
```

## Şifre

Kullanıcı şifresini unutursa, sunucudan geçici bir şifre üretilir (yalnız terminalde görünür, tüm oturumları kapatır):

```bash
docker compose exec app node scripts/sifre-sifirla.js kisi@firma.de
```

Giriş yaptıktan sonra Konto → "Passwort ändern". Girişteki "Passwort vergessen?" bağlantısı e-postayla tek kullanımlık, 60 dakika geçerli bir bağlantı gönderir; bunun için `.env`'de `BREVO_API_KEY`, `MAIL_FROM` ve `SITE_URL` gerekir. Bunlar boşsa sayfa, e-posta sıfırlamanın henüz kullanılamadığını Almanca olarak söyler.

**E-posta doğrulaması:** `BREVO_API_KEY`, `MAIL_FROM` ve `SITE_URL` doluysa yeni kayıtta 14 günlük deneme ancak e-postadaki bağlantıya (48 saat geçerli) tıklanınca başlar; o zamana kadar uygulama "E-Mail bestätigen" sayfasını gösterir. Doğrulanmayan hesaplar `DOGRULAMA_SILME_GUN` (varsayılan 7) gün sonra silinir. Bu üç değer boşsa doğrulama kapalıdır. Brevo'da gönderen alan adı (tourenfix.de) doğrulanmalı: Brevo'nun verdiği doğrulama kodu, DKIM ve DMARC kayıtları INWX DNS'e eklenir.

**Tek kullanımlık e-posta adresleri** kayıtta reddedilir. Liste `server/data/wegwerf-domains.txt` (github.com/disposable-email-domains, CC0); sunucu üretimde 30 günde bir kaynaktan yeniler (`WEGWERF_GUNCELLE=0` kapatır), indirme başarısızsa eldeki liste kalır. Kayıt sırasında dışarıya sorgu gitmez.

## Arayüz dili

Uygulama herkese Almanca açılır; dil seçici yoktur. Çerez, tarayıcı dili ya da adres çubuğu dili değiştiremez ve sayfa HTML'i sunucuda Almancaya çevrilerek gönderilir. Türkçe arayüz yalnız sunucudan, kullanıcı bazında açılır (varsayılan kapalı):

```bash
docker compose exec app node scripts/turkce-arayuz.js kisi@firma.de ac
docker compose exec app node scripts/turkce-arayuz.js kisi@firma.de kapat
```

## Yedek

`deploy/yedek.sh` her gece 03:15'te veritabanını `VERI/yedek` klasörüne alır, dökümün tam olduğunu doğrular ve 14 gün saklar. `.env`'de `YEDEK_HEDEF` verilirse (ör. bir SFTP depolama alanı) oraya da kopyalar; bu sağlayıcı da `public/legal/datenschutz.html` ve `docs/AVV-Entwurf.md` alt işleyici listesine eklenmelidir; uzaktaki dosyalar hiç silinmez ya da değiştirilmez. `YEDEK_AGE_ALICI` verilirse uzak kopya `age` ile şifrelenir (gizli anahtar sunucuda tutulmaz). Geri yükleme komutları betiğin başında yazılı.

## Kurulumda doğrulanacaklar

Bu dosyalar internet erişimi kısıtlı bir ortamda yazıldı; ilk kurulumda şunlar kontrol edilmeli:
- `go-pmtiles` sürüm ve dosya adı (`kurulum.sh` içinde `harita`).
- Photon sürümü ile GraphHopper veri dosyasının uyumu (`adres`). Photon tek ülke verisiyle çalışır; diğer ülkelerdeki
  adresler posta kodu merkezine yerleşir (Durak listesinde düzeltilebilir).
- Veri yenileme (`kurulum.sh veri`) yeni veriyi ayrı klasörde hazırlar; servisler yalnız sonda kısa bir an yeniden başlar.
