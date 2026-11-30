#!/usr/bin/env bash
# Günlük veritabanı yedeği: 14 gün sunucuda tutulur; YEDEK_HEDEF verilmişse (ör. Hetzner Storage Box) oraya da kopyalanır.
# Geri yükleme: gunzip -c YEDEK.sql.gz | docker compose exec -T db psql -U tur -d tur_planlayici
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a
VERI=${VERI:-/srv/tur}
dosya="$VERI/yedek/tur-$(date +%Y%m%d-%H%M).sql.gz"
docker compose exec -T db pg_dump -U tur -d tur_planlayici --clean --if-exists | gzip -9 > "$dosya.tmp"
[ -s "$dosya.tmp" ] || { echo "Yedek boş, hata"; rm -f "$dosya.tmp"; exit 1; }
mv "$dosya.tmp" "$dosya"
find "$VERI/yedek" -name 'tur-*.sql.gz' -mtime +14 -delete
if [ -n "${YEDEK_HEDEF:-}" ]; then
  rsync -a --delete -e "ssh -p 23 -o BatchMode=yes" "$VERI/yedek/" "$YEDEK_HEDEF"
fi
echo "$(date -Is) yedek tamam: $dosya"
