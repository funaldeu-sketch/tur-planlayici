# Sunucu kurulumu (Aşama 4)

Hepsi tek sunucuda, Almanya'da (Hetzner) çalışır. Müşteri adresleri ve rotalar dışarıdaki bir servise gönderilmez.

| Servis | Ne yapar | Veri kaynağı |
| --- | --- | --- |
| `app` | Uygulama (Node.js) | — |
| `db` | PostgreSQL 16, firma ve kullanıcı verisi | — |
| `osrm` | Yol mesafesi, süre ve rota | OpenStreetMap (Geofabrik), ODbL |
| `photon` (isteğe bağlı) | Adres → koordinat | OpenStreetMap (GraphHopper Photon verisi), ODbL |
| `caddy` | HTTPS (Let's Encrypt), sıkıştırma | — |
| Harita dosyası | Harita görüntüsü (Protomaps, `app` üzerinden) | OpenStreetMap, ODbL |
| Posta kodu tablosu | Posta kodu → koordinat, şehir kontrolü | GeoNames, CC BY 4.0 |

## Önerilen sunucu

Almanya + komşu ülkeler için 16 GB bellekli, en az 160 GB diskli bir sunucu (ör. Hetzner Cloud, Nürnberg/Falkenstein). Rota verisinin ilk hazırlığı 12-16 GB bellek ister; daha küçük sunucuda betik geçici takas alanı açar (daha yavaş). Hetzner yedekleme seçeneği (sunucu fiyatının +%20'si) ayrıca açılabilir.

## Kurulum

1. Sunucuyu Ubuntu 24.04 ile açın, alan adının A kaydını sunucunun IP adresine yönlendirin.
2. Sunucuda:
   ```bash
   git clone https://github.com/funaldeu-sketch/tur-planlayici.git /opt/tur && cd /opt/tur
   cp deploy/.env.example deploy/.env && nano deploy/.env     # alan adı, e-posta, DB_SIFRE
   sudo bash deploy/kurulum.sh
   ```
   İlk kurulum, rota verisinin hazırlanması yüzünden 1-2 saat sürebilir.
3. `https://ALAN_ADI/kayit` adresinden ilk firma hesabını açın.

Güncelleme: `git pull && cd deploy && docker compose up -d --build`.
Harita, rota ve posta kodu verisini yenileme (ayda bir yeterli): `sudo bash deploy/kurulum.sh veri`.

## Yedek

`deploy/yedek.sh` her gece 03:15'te veritabanını `VERI/yedek` klasörüne alır ve 14 gün saklar. `.env`'de `YEDEK_HEDEF` verilirse (ör. Hetzner Storage Box) oraya da kopyalar. Geri yükleme komutu betiğin başında yazılı.

## Kurulumda doğrulanacaklar

Bu dosyalar internet erişimi kısıtlı bir ortamda yazıldı; ilk kurulumda şunlar kontrol edilmeli:
- `go-pmtiles` sürüm ve dosya adı (`kurulum.sh` içinde `harita`).
- Photon sürümü ile GraphHopper veri dosyasının uyumu (`adres`). Photon kullanılmazsa adres arama posta kodu tablosuna ve
  kayıtlı konumlara dayanır; sokak düzeyinde konum için Photon önerilir.
