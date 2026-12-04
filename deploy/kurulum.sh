#!/usr/bin/env bash
# Tur Planlayıcı sunucu kurulumu (Ubuntu 24.04, x86). Root olarak, depo klasörünün içinden çalıştırın:
#   cp deploy/.env.example deploy/.env && nano deploy/.env
#   sudo bash deploy/kurulum.sh            # her şey
#   sudo bash deploy/kurulum.sh veri       # yalnız harita/rota/posta kodu verisini yeniler (ayda bir yeterli)
#   sudo bash deploy/kurulum.sh devam      # adres adımında yarıda kaldıysa: adres verisi + yedek + başlatma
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
  apt-get install -y ca-certificates curl rsync age osmium-tool pbzip2 unattended-upgrades ufw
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
  local u=${PHOTON_ULKE:-de} ad
  log "Adres sunucusu (Photon) verisi: $u"
  case "$u" in de) ad=germany;; nl) ad=netherlands;; be) ad=belgium;; lu) ad=luxembourg;; at) ad=austria;; *) ad="$u";; esac
  command -v pbzip2 >/dev/null || apt-get install -y pbzip2
  # GraphHopper ülke dökümleri: https://download1.graphhopper.com/public/europe/<ülke>/ (dosya adı sürüm etiketi taşır, ör. ...-1.0-latest.tar.bz2)
  local taban="https://download1.graphhopper.com/public/europe/$ad/" dosya etiket jar yeni="$VERI/photon-yeni"
  # Sürüm etiketli döküm (ör. -1.0-latest) varsa en yenisi seçilir; etiketsiz eski döküme yalnız o yoksa düşülür
  local liste; liste=$(curl -fsL "$taban" | grep -o "photon-db-[A-Za-z0-9_.-]*-latest\.tar\.bz2" | sort -u || true)
  dosya=$(grep -E -- "-[0-9]+\.[0-9]+-latest\.tar\.bz2$" <<<"$liste" | sort -V | tail -1 || true)
  [ -n "$dosya" ] || dosya=$(tail -1 <<<"$liste")
  [ -n "$dosya" ] || { echo "Photon verisi bulunamadı: $taban (PHOTON_ULKE=$u)"; exit 1; }
  etiket=$(sed -nE 's/.*-([0-9]+\.[0-9]+)-latest.*/\1/p' <<<"$dosya")
  # Döküm sürümüyle uyumlu en yeni Photon (ör. 1.0 dökümü → photon-1.0.x.jar); etiket yoksa en yeni sürüm
  local desen='[0-9]*\.[0-9]*'; [ -n "$etiket" ] && desen="${etiket//./\\.}"
  jar=$(curl -fsL "https://api.github.com/repos/komoot/photon/releases?per_page=30" | grep -o "https://[^\"]*/photon-$desen\.[0-9]*\.jar" | head -1 || true)
  [ -n "$jar" ] || { echo "Photon $etiket.x sürümü GitHub'da bulunamadı"; exit 1; }
  echo "Veri: $taban$dosya"; echo "Program: $jar"
  rm -rf "$yeni"; mkdir -p "$yeni"
  curl -fL -o "$yeni/photon.jar" "$jar"
  curl -fL "$taban$dosya" | pbzip2 -cd | tar -x -C "$yeni"
  [ -d "$yeni/photon_data" ] || { echo "Döküm beklenen photon_data klasörünü içermiyor"; exit 1; }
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
  devam) adres; yedek_zamanla; baslat ;;   # yarıda kalan kurulum: rota, harita ve posta kodu hazırsa yalnız adres verisi ve başlatma
  adres) adres; baslat ;;
  *) echo "Bilinmeyen adım: $ADIM"; exit 1 ;;
esac
