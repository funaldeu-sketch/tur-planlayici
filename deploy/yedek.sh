#!/usr/bin/env bash
# Günlük veritabanı yedeği.
# - Sunucuda 14 gün saklanır.
# - YEDEK_HEDEF verilmişse (ör. SFTP depolama; sağlayıcı Datenschutz/AVV'ye eklenmeli) oraya da kopyalanır. Uzakta hiçbir dosya silinmez: sunucu ele
#   geçirilse ya da veritabanı bozulsa da eski yedekler kalır. Uzaktaki saklama süresi uzak depolamada ayarlanır.
# - YEDEK_AGE_ALICI verilmişse uzak kopya age ile şifrelenir (gizli anahtar sunucuda tutulmaz).
# Geri yükleme:  gunzip -c YEDEK.sql.gz | docker compose exec -T db psql -U tur -d tur_planlayici
#   şifreli:     age -d -i GIZLI.key YEDEK.sql.gz.age | gunzip -c | docker compose exec -T db psql -U tur -d tur_planlayici
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a
VERI=${VERI:-/srv/tur}
ad="tur-$(date +%Y%m%d-%H%M).sql.gz"
dosya="$VERI/yedek/$ad"
trap 'rm -f "$dosya.tmp"' EXIT
hata(){ echo "$(date -Is) YEDEK HATASI: $*" | tee "$VERI/yedek/SON_HATA" >&2; exit 1; }

docker compose exec -T db pg_dump -U tur -d tur_planlayici --clean --if-exists | gzip -9 > "$dosya.tmp" || hata "pg_dump başarısız"
# Doğrulama: arşiv sağlam, döküm tamamlanmış ve tablolar içinde
# (grep -q erken çıkınca gunzip SIGPIPE alır ve pipefail bunu hata sayar; bu yüzden süreç ikamesi / tail kullanılır)
gzip -t "$dosya.tmp" || hata "arşiv bozuk"
son=$(gunzip -c "$dosya.tmp" | tail -n 5)
grep -q 'PostgreSQL database dump complete' <<<"$son" || hata "döküm tamamlanmamış"
grep -q 'CREATE TABLE public.companies' < <(gunzip -c "$dosya.tmp") || hata "tablolar yok"
rm -f "$VERI/yedek/SON_HATA"
mv "$dosya.tmp" "$dosya"
find "$VERI/yedek" -name 'tur-*.sql.gz' -mtime +14 -delete

if [ -n "${YEDEK_HEDEF:-}" ]; then
  gonder="$dosya"
  if [ -n "${YEDEK_AGE_ALICI:-}" ]; then
    age -r "$YEDEK_AGE_ALICI" -o "$dosya.age" "$dosya"; gonder="$dosya.age"
  fi
  # --ignore-existing: uzaktaki dosyalar asla değiştirilmez ya da silinmez
  rsync -a --ignore-existing -e "ssh -p 23 -o BatchMode=yes" "$gonder" "$YEDEK_HEDEF"
  [ "$gonder" = "$dosya" ] || rm -f "$gonder"
fi
echo "$(date -Is) yedek tamam: $dosya ($(du -h "$dosya" | cut -f1))"
