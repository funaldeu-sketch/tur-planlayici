#!/usr/bin/env bash
# deploy/.env dosyasını ilk kurulum için hazırlar: gizli anahtarları üretir, alan adı yoksa sunucu IP'sinden
# geçici bir sslip.io adresi koyar. Gizli değerler ekrana yazılmaz, yalnız .env'de (chmod 600) durur.
#   sudo bash deploy/hazirla.sh [alan.adi.de]      (EPOSTA=... ile soru sorulmaz)
set -euo pipefail
cd "$(dirname "$0")"
[ -f .env ] && { echo ".env zaten var; üzerine yazılmadı."; exit 1; }
ALAN=${1:-}
if [ -z "$ALAN" ]; then
  IP=$( (ip -4 route get 1.1.1.1 2>/dev/null || true) | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}')
  [ -n "$IP" ] || IP=$(hostname -I 2>/dev/null | awk '{print $1}')
  [[ "$IP" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Sunucu IP'si bulunamadı; alan adını argüman olarak verin."; exit 1; }
  ALAN="${IP//./-}.sslip.io"
fi
EPOSTA=${EPOSTA:-}
[ -n "$EPOSTA" ] || read -rp "Sertifika bildirimleri için e-posta adresiniz: " EPOSTA
[[ "$EPOSTA" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || { echo "Geçersiz e-posta."; exit 1; }
umask 077
cp .env.example .env
# değer sed'siz yazılır (| ve & gibi karakterler bozmasın)
set_kv(){ K="$1" V="$2" awk 'BEGIN{k=ENVIRON["K"]; v=ENVIRON["V"]} index($0,k"=")==1{print k"="v; d=1; next} {print} END{if(!d) print k"="v}' .env > .env.yeni && mv .env.yeni .env; }
set_kv ALAN_ADI "$ALAN"
set_kv EPOSTA "$EPOSTA"
set_kv DB_SIFRE "$(openssl rand -hex 24)"
set_kv VERI_ANAHTARI "$(openssl rand -hex 32)"
chmod 600 .env
echo "Hazır: deploy/.env (adres: https://$ALAN). Şimdi: sudo bash deploy/kurulum.sh"
