#!/usr/bin/env bash
# Tur Planlayıcı sunucu kurulumu (Ubuntu 24.04, Hetzner). Root olarak, depo klasörünün içinden çalıştırın:
#   cp deploy/.env.example deploy/.env && nano deploy/.env
#   sudo bash deploy/kurulum.sh            # her şey
#   sudo bash deploy/kurulum.sh veri       # yalnız harita/rota/posta kodu verisini yeniler (ayda bir yeterli)
# Gerekenler: alan adının A kaydı bu sunucuyu göstermeli; 80 ve 443 portları açık olmalı.
set -euo pipefail
cd "$(dirname "$0")"
[ -f .env ] || { echo ".env yok: cp .env.example .env ve doldurun"; exit 1; }
set -a; . ./.env; set +a
: "${ALAN_ADI:?}" "${EPOSTA:?}" "${DB_SIFRE:?DB_SIFRE boş}"
VERI=${VERI:-/srv/tur}
ADIM=${1:-hepsi}
log(){ printf '\n== %s\n' "$*"; }

paketler(){
  log "Sistem paketleri ve Docker"
  apt-get update -y
  apt-get install -y ca-certificates curl rsync osmium-tool unattended-upgrades ufw
  if ! command -v docker >/dev/null; then curl -fsSL https://get.docker.com | sh; fi
  ufw allow OpenSSH; ufw allow 80/tcp; ufw allow 443/tcp; ufw --force enable
  mkdir -p "$VERI"/{postgres,osrm,harita,plz,photon,caddy,yedek}
  chown 1000:1000 "$VERI/plz"   # uygulama imajındaki node kullanıcısı
}

rota(){
  log "Rota verisi (OpenStreetMap, Geofabrik) indiriliyor ve OSRM için hazırlanıyor"
  local tmp="$VERI/osrm/kaynak"; mkdir -p "$tmp"; local dosyalar=()
  for b in $BOLGELER; do
    local f="$tmp/$(basename "$b").osm.pbf"
    curl -fL --retry 3 -o "$f" "https://download.geofabrik.de/$b-latest.osm.pbf"; dosyalar+=("$f")
  done
  osmium merge --overwrite -o "$VERI/osrm/bolge.osm.pbf" "${dosyalar[@]}"
  rm -rf "$tmp"
  local img=ghcr.io/project-osrm/osrm-backend:v5.27.1
  # Not: Almanya + komşular için hazırlık ~12-16 GB bellek ister; az bellekli sunucuda geçici takas (swap) açılır
  if [ "$(awk '/MemTotal/{print int($2/1048576)}' /proc/meminfo)" -lt 15 ] && ! swapon --show | grep -q osrm-swap; then
    fallocate -l 16G /osrm-swap && chmod 600 /osrm-swap && mkswap /osrm-swap && swapon /osrm-swap; fi
  docker run --rm -v "$VERI/osrm:/data" $img osrm-extract -p /opt/car.lua /data/bolge.osm.pbf
  docker run --rm -v "$VERI/osrm:/data" $img osrm-partition /data/bolge.osrm
  docker run --rm -v "$VERI/osrm:/data" $img osrm-customize /data/bolge.osrm
  rm -f "$VERI/osrm/bolge.osm.pbf"
  if swapon --show | grep -q osrm-swap; then swapoff /osrm-swap && rm -f /osrm-swap; fi
}

harita(){
  log "Harita dosyası (Protomaps, OpenStreetMap) bölge için kesiliyor"
  local v=1.22.3 arch; arch=$(uname -m | sed 's/aarch64/arm64/')
  if ! [ -x /usr/local/bin/pmtiles ]; then
    curl -fL -o /tmp/pmtiles.tgz "https://github.com/protomaps/go-pmtiles/releases/download/v$v/go-pmtiles_${v}_Linux_${arch}.tar.gz"
    tar -xzf /tmp/pmtiles.tgz -C /usr/local/bin pmtiles; rm /tmp/pmtiles.tgz
  fi
  local gun; gun=$(date -u -d 'yesterday' +%Y%m%d)
  pmtiles extract "https://build.protomaps.com/$gun.pmtiles" "$VERI/harita/yeni.pmtiles" --bbox="$HARITA_SINIR" --maxzoom=15
  mv "$VERI/harita/yeni.pmtiles" "$VERI/harita/harita.pmtiles"
}

plz(){
  log "Posta kodu tablosu (GeoNames, CC BY 4.0)"
  docker compose run --rm --no-deps app node scripts/build-plz.js $PLZ_ULKELER
}

adres(){
  [ -n "${GEOCODER_URL:-}" ] || return 0
  log "Adres sunucusu (Photon) verisi"
  # Photon sürümü ve veri adresi kurulumda doğrulanmalı: https://github.com/komoot/photon/releases
  local v=0.6.2
  curl -fL -o "$VERI/photon/photon.jar" "https://github.com/komoot/photon/releases/download/$v/photon-$v.jar"
  curl -fL "https://download1.graphhopper.com/public/extracts/by-country-code/de/photon-db-de-latest.tar.bz2" | tar -xj -C "$VERI/photon"
}

yedek_zamanla(){
  log "Günlük veritabanı yedeği (03:15)"
  local yol; yol="$(pwd)/yedek.sh"; chmod +x "$yol"
  echo "15 3 * * * root $yol >> /var/log/tur-yedek.log 2>&1" > /etc/cron.d/tur-yedek
}

baslat(){
  log "Servisler başlatılıyor"
  local prof=(); [ -n "${GEOCODER_URL:-}" ] && prof=(--profile adres)
  docker compose "${prof[@]}" up -d --build
  docker compose "${prof[@]}" restart osrm app
  echo "Hazır: https://$ALAN_ADI"
}

case "$ADIM" in
  hepsi) paketler; docker compose build app; rota; harita; plz; adres; yedek_zamanla; baslat ;;
  veri)  rota; harita; plz; adres; baslat ;;
  *) echo "Bilinmeyen adım: $ADIM"; exit 1 ;;
esac
