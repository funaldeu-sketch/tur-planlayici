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
[[ "${VERI_ANAHTARI:-}" =~ ^[0-9a-fA-F]{64}$ ]] || { echo "VERI_ANAHTARI 64 hex karakter olmalı: openssl rand -hex 32"; exit 1; }
VERI=${VERI:-/srv/tur}
ADIM=${1:-hepsi}
log(){ printf '\n== %s\n' "$*"; }

paketler(){
  log "Sistem paketleri ve Docker"
  apt-get update -y
  apt-get install -y ca-certificates curl rsync age osmium-tool unattended-upgrades ufw
  if ! command -v docker >/dev/null; then curl -fsSL https://get.docker.com | sh; fi
  ufw allow OpenSSH; ufw allow 80/tcp; ufw allow 443/tcp; ufw --force enable
  mkdir -p "$VERI"/{postgres,osrm,harita,plz,photon,caddy,yedek}
  chown 1000:1000 "$VERI/plz"   # uygulama imajındaki node kullanıcısı
}

rota(){
  log "Rota verisi (OpenStreetMap, Geofabrik) indiriliyor ve OSRM için hazırlanıyor"
  # Yeni veri ayrı klasörde hazırlanır; çalışan rota servisi bu sırada eski veriyle çalışmaya devam eder
  local yeni="$VERI/osrm-yeni" tmp="$VERI/osrm-yeni/kaynak"; rm -rf "$yeni"; mkdir -p "$tmp"; local dosyalar=()
  for b in $BOLGELER; do
    local f; f="$tmp/$(basename "$b").osm.pbf"
    curl -fL --retry 3 -o "$f" "https://download.geofabrik.de/$b-latest.osm.pbf"; dosyalar+=("$f")
  done
  osmium merge --overwrite -o "$yeni/bolge.osm.pbf" "${dosyalar[@]}"
  rm -rf "$tmp"
  local img=ghcr.io/project-osrm/osrm-backend:v5.27.1
  # Almanya + komşular için hazırlık ~12-16 GB bellek ister; 20 GB'tan az bellekte geçici takas (swap) açılır
  local takas=0
  if [ "$(awk '/MemTotal/{print int($2/1048576)}' /proc/meminfo)" -lt 20 ] && ! swapon --show | grep -q osrm-swap; then
    fallocate -l 16G /osrm-swap && chmod 600 /osrm-swap && mkswap /osrm-swap && swapon /osrm-swap && takas=1; fi
  docker run --rm -v "$yeni:/data" $img osrm-extract -p /opt/car.lua /data/bolge.osm.pbf
  docker run --rm -v "$yeni:/data" $img osrm-partition /data/bolge.osrm
  docker run --rm -v "$yeni:/data" $img osrm-customize /data/bolge.osrm
  rm -f "$yeni/bolge.osm.pbf"
  if [ "$takas" = 1 ]; then swapoff /osrm-swap && rm -f /osrm-swap; fi
  # Değiştir: servis yeniden başlatılınca yeni veriyi okur
  rm -rf "$VERI/osrm-eski"; [ -d "$VERI/osrm" ] && mv "$VERI/osrm" "$VERI/osrm-eski"
  mv "$yeni" "$VERI/osrm"
}

harita(){
  log "Harita dosyası (Protomaps, OpenStreetMap) bölge için kesiliyor"
  # go-pmtiles sürümü ve dosya adı: https://github.com/protomaps/go-pmtiles/releases
  local v=1.22.3 arch; arch=$(uname -m | sed 's/aarch64/arm64/')
  if ! [ -x /usr/local/bin/pmtiles ]; then
    curl -fL -o /tmp/pmtiles.tgz "https://github.com/protomaps/go-pmtiles/releases/download/v$v/go-pmtiles_${v}_Linux_${arch}.tar.gz"
    tar -xzf /tmp/pmtiles.tgz -C /usr/local/bin pmtiles; rm /tmp/pmtiles.tgz
  fi
  # Günlük dünya haritası yayınlarından en yenisi (son 7 gün içinde bulunan)
  local gun i
  for i in 1 2 3 4 5 6 7; do
    gun=$(date -u -d "$i days ago" +%Y%m%d)
    if curl -fsI "https://build.protomaps.com/$gun.pmtiles" >/dev/null; then break; fi; gun=""
  done
  [ -n "$gun" ] || { echo "Son 7 günde harita yayını bulunamadı; eski harita dosyası korunuyor"; return 0; }
  pmtiles extract "https://build.protomaps.com/$gun.pmtiles" "$VERI/harita/yeni.pmtiles" --bbox="$HARITA_SINIR" --maxzoom=15
  mv "$VERI/harita/yeni.pmtiles" "$VERI/harita/harita.pmtiles"
}

plz(){
  log "Posta kodu tablosu (GeoNames, CC BY 4.0)"
  docker compose run --rm --no-deps app node scripts/build-plz.js $PLZ_ULKELER
}

adres(){
  log "Adres sunucusu (Photon) verisi: ${PHOTON_ULKE:-de}"
  # Photon sürümü ile veri dosyasının uyumu kurulumda doğrulanmalı: https://github.com/komoot/photon/releases
  local v=0.6.2 yeni="$VERI/photon-yeni"
  rm -rf "$yeni"; mkdir -p "$yeni"
  curl -fL -o "$yeni/photon.jar" "https://github.com/komoot/photon/releases/download/$v/photon-$v.jar"
  curl -fL "https://download1.graphhopper.com/public/extracts/by-country-code/${PHOTON_ULKE:-de}/photon-db-${PHOTON_ULKE:-de}-latest.tar.bz2" | tar -xj -C "$yeni"
  rm -rf "$VERI/photon-eski"; [ -d "$VERI/photon" ] && mv "$VERI/photon" "$VERI/photon-eski"
  mv "$yeni" "$VERI/photon"
}

yedek_zamanla(){
  log "Günlük veritabanı yedeği (03:15)"
  local yol; yol="$(pwd)/yedek.sh"; chmod +x "$yol"
  echo "15 3 * * * root $yol >> /var/log/tur-yedek.log 2>&1" > /etc/cron.d/tur-yedek
}

baslat(){
  log "Servisler başlatılıyor"
  docker compose up -d --build
  docker compose restart osrm photon app
  rm -rf "$VERI/osrm-eski" "$VERI/photon-eski"
  echo "Hazır: https://$ALAN_ADI"
}

case "$ADIM" in
  hepsi) paketler; docker compose build app; rota; harita; plz; adres; yedek_zamanla; baslat ;;
  veri)  rota; harita; plz; adres; baslat ;;
  *) echo "Bilinmeyen adım: $ADIM"; exit 1 ;;
esac
