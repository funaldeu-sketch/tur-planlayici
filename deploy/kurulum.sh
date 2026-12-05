#!/usr/bin/env bash
# Tur Planlayıcı sunucu kurulumu (Ubuntu 24.04, x86). Root olarak, depo klasörünün içinden çalıştırın:
#   cp deploy/.env.example deploy/.env && nano deploy/.env
#   sudo bash deploy/kurulum.sh            # her şey
#   sudo bash deploy/kurulum.sh veri       # yalnız harita/rota/posta kodu verisini yeniler (ayda bir yeterli)
#   sudo bash deploy/kurulum.sh devam      # adres adımında yarıda kaldıysa: adres verisi + yedek + başlatma
#   sudo bash deploy/kurulum.sh veri-devam # 'veri' haritada yarıda kaldıysa: harita + posta kodu + adres + başlatma
#   sudo bash deploy/kurulum.sh zamanla    # günlük yedek + aylık otomatik veri güncellemesi (her ayın ilk pazarı 01:30)
# Gerekenler: alan adının A kaydı bu sunucuyu göstermeli; 80 ve 443 portları açık olmalı.
set -euo pipefail
# cron altında PATH kısa (/usr/bin:/bin); pmtiles /usr/local/bin'de
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$PATH
cd "$(dirname "$0")"
[ -f .env ] || { echo ".env yok: cp .env.example .env ve doldurun"; exit 1; }
set -a; . ./.env; set +a
: "${ALAN_ADI:?}" "${EPOSTA:?}" "${DB_SIFRE:?DB_SIFRE boş}"
[[ "${VERI_ANAHTARI:-}" =~ ^[0-9a-fA-F]{64}$ ]] || { echo "VERI_ANAHTARI 64 hex karakter olmalı: openssl rand -hex 32"; exit 1; }
VERI=${VERI:-/srv/tur}
ADIM=${1:-hepsi}
log(){ printf '\n== %s  [%s]\n' "$*" "$(date '+%F %T')"; }
# Aynı anda tek kurulum/güncelleme (ör. aylık otomatik güncelleme elle başlatılan bir kurulumla çakışmasın)
exec 9>/run/tur-kurulum.lock
flock -n 9 || { echo "Başka bir kurulum ya da veri güncellemesi sürüyor; bitince tekrar deneyin."; exit 1; }

paketler(){
  log "Sistem paketleri ve Docker"
  apt-get update -y
  apt-get install -y ca-certificates curl rsync age osmium-tool pbzip2 zstd unattended-upgrades ufw
  if ! command -v docker >/dev/null; then curl -fsSL https://get.docker.com | sh; fi
  ufw allow OpenSSH; ufw allow 80/tcp; ufw allow 443/tcp; ufw --force enable
  mkdir -p "$VERI"/{postgres,osrm,harita,plz,photon,caddy,yedek}
  chown 1000:1000 "$VERI/plz"   # uygulama imajındaki node kullanıcısı
  kalici_takas
}

# Kalıcı küçük takas alanı (4 GB): bellek anlık dolarsa servisler kapanmak yerine yavaşlar
kalici_takas(){
  swapon --show | grep -q '^/swapfile ' && return 0
  # fstab'a yalnız takas gerçekten açıldıysa yazılır (yarım kalan dosya açılışta sorun çıkarmasın)
  if fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile; then
    grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  else echo "UYARI: kalıcı takas açılamadı, devam ediliyor"; rm -f /swapfile; fi
}
# Veri hazırlığı sırasında geçici takas (20 GB'tan az bellekte); bitince kapatılır
TAKAS=0
takas_ac(){ if [ "$(awk '/MemTotal/{print int($2/1048576)}' /proc/meminfo)" -lt 20 ] && ! swapon --show | grep -q gecici-takas; then
  fallocate -l 16G /gecici-takas && chmod 600 /gecici-takas && mkswap /gecici-takas && swapon /gecici-takas && TAKAS=1; fi; }
takas_kapat(){ if [ "$TAKAS" = 1 ]; then swapoff /gecici-takas && rm -f /gecici-takas; TAKAS=0; fi; }
trap takas_kapat EXIT   # betik yarıda kalsa da geçici takas kapatılır

rota(){
  kalici_takas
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
  takas_ac
  docker run --rm -v "$yeni:/data" $img osrm-extract -p /opt/car.lua /data/bolge.osm.pbf
  docker run --rm -v "$yeni:/data" $img osrm-partition /data/bolge.osrm
  docker run --rm -v "$yeni:/data" $img osrm-customize /data/bolge.osrm
  rm -f "$yeni/bolge.osm.pbf"
  takas_kapat
  # Değiştir: servis yeniden başlatılınca yeni veriyi okur
  rm -rf "$VERI/osrm-eski"; [ -d "$VERI/osrm" ] && mv "$VERI/osrm" "$VERI/osrm-eski"
  mv "$yeni" "$VERI/osrm"
}

harita(){
  log "Harita dosyası (Protomaps, OpenStreetMap) bölge için kesiliyor"
  # go-pmtiles sürümü ve dosya adı: https://github.com/protomaps/go-pmtiles/releases
  # 1.22.3 ağ kesintisinde çöküyordu (nil pointer panic); 1.30.2 hatayı düzgün döndürür
  local v=1.30.2 arch; arch=$(uname -m | sed 's/aarch64/arm64/')
  if ! /usr/local/bin/pmtiles version 2>/dev/null | grep -q "$v"; then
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
  # ~10 GB indirme: kesinti olursa 3 kez denenir; yine olmazsa eski harita korunur, kurulum devam eder
  local deneme
  for deneme in 1 2 3; do
    rm -f "$VERI/harita/yeni.pmtiles"
    if pmtiles extract "https://build.protomaps.com/$gun.pmtiles" "$VERI/harita/yeni.pmtiles" --bbox="$HARITA_SINIR" --maxzoom=15; then
      mv "$VERI/harita/yeni.pmtiles" "$VERI/harita/harita.pmtiles"; return 0; fi
    echo "Harita indirme kesildi (deneme $deneme/3)"; sleep 30
  done
  rm -f "$VERI/harita/yeni.pmtiles"
  echo "UYARI: harita güncellenemedi, eski harita dosyası korunuyor. Sonra tekrar: bash kurulum.sh harita"
}

plz(){
  log "Posta kodu tablosu (GeoNames, CC BY 4.0)"
  docker compose run --rm --no-deps app node scripts/build-plz.js $PLZ_ULKELER
}

ulke_klasoru(){ case "$1" in de) echo germany;; nl) echo netherlands;; be) echo belgium;; lu) echo luxembourg;; at) echo austria;; *) echo "$1";; esac; }

# Döküm sürümüyle uyumlu en yeni Photon programı (ör. 1.0 → photon-1.0.x.jar); etiket yoksa en yeni sürüm
photon_jar(){
  local desen='[0-9]*\.[0-9]*'; [ -n "$1" ] && desen="${1//./\\.}"
  curl -fsL "https://api.github.com/repos/komoot/photon/releases?per_page=30" | grep -o "https://[^\"]*/photon-$desen\.[0-9]*\.jar" | head -1 || true
}

adres(){
  # PHOTON_ULKELER="de nl be lu" (eski ayar PHOTON_ULKE=de da geçerli)
  local ulkeler=${PHOTON_ULKELER:-${PHOTON_ULKE:-de}} yeni="$VERI/photon-yeni" jar
  kalici_takas
  log "Adres sunucusu (Photon) verisi: $ulkeler"
  # Yeni veritabanı eskisinin yanında hazırlanır; indirilen dökümler + yeni veritabanı + geçici takas için yer gerekir
  local bos; bos=$(df -BG --output=avail "$VERI" | tail -1 | tr -dc 0-9)
  [ "${bos:-0}" -ge 50 ] || { echo "Diskte $bos GB boş; adres verisi için en az 50 GB gerekir"; exit 1; }
  command -v pbzip2 >/dev/null || apt-get install -y pbzip2
  command -v zstd >/dev/null || apt-get install -y zstd
  rm -rf "$yeni"; mkdir -p "$yeni"
  set -- $ulkeler
  if [ $# = 1 ]; then
    # Tek ülke: GraphHopper'ın hazır veritabanı açılır (en hızlısı)
    local ad taban dosya etiket liste; ad=$(ulke_klasoru "$1"); taban="https://download1.graphhopper.com/public/europe/$ad/"
    # Sürüm etiketli döküm (ör. -1.0-latest) varsa en yenisi seçilir; etiketsiz eski döküme yalnız o yoksa düşülür
    liste=$(curl -fsL "$taban" | grep -o "photon-db-[A-Za-z0-9_.-]*-latest\.tar\.bz2" | sort -u || true)
    dosya=$(grep -E -- "-[0-9]+\.[0-9]+-latest\.tar\.bz2$" <<<"$liste" | sort -V | tail -1 || true)
    [ -n "$dosya" ] || dosya=$(tail -1 <<<"$liste")
    [ -n "$dosya" ] || { echo "Photon verisi bulunamadı: $taban"; exit 1; }
    etiket=$(sed -nE 's/.*-([0-9]+\.[0-9]+)-latest.*/\1/p' <<<"$dosya")
    jar=$(photon_jar "$etiket"); [ -n "$jar" ] || { echo "Photon $etiket.x sürümü GitHub'da bulunamadı"; exit 1; }
    echo "Veri: $taban$dosya"; echo "Program: $jar"
    curl -fL -o "$yeni/photon.jar" "$jar"
    curl -fL "$taban$dosya" | pbzip2 -cd | tar -x -C "$yeni"
  else
    # Birden çok ülke: her ülkenin JSON dökümü indirilir ve tek veritabanına aktarılır (tek Photon, tek bellek payı)
    local u ad taban liste dosya e etiket="" dokumler=() kaynak="$yeni/kaynak" atlanan=""
    mkdir -p "$kaynak"
    for u in "$@"; do
      ad=$(ulke_klasoru "$u"); taban="https://download1.graphhopper.com/public/europe/$ad/"
      liste=$(curl -fsL "$taban" | grep -o "photon-dump-[A-Za-z0-9_.-]*-[0-9]*\.[0-9]*-latest\.jsonl\.zst" | sort -uV || true)
      if [ -n "$etiket" ]; then dosya=$(grep -F -- "-$etiket-latest.jsonl.zst" <<<"$liste" | tail -1 || true); else dosya=$(tail -1 <<<"$liste"); fi
      if [ -z "$dosya" ]; then echo "UYARI: $u için adres dökümü yok ($taban); bu ülkenin adresleri posta kodu tablosuyla yaklaşık bulunur"; atlanan="$atlanan $u"; continue; fi
      e=$(sed -nE 's/.*-([0-9]+\.[0-9]+)-latest.*/\1/p' <<<"$dosya"); [ -n "$etiket" ] || etiket=$e
      echo "Veri: $taban$dosya"
      curl -fL --retry 3 -o "$kaynak/$u.jsonl.zst" "$taban$dosya"
      # Bozuk indirme sessizce eksik veri üretmesin: md5 karşılaştırılır
      if curl -fsL -o "$kaynak/$u.md5" "$taban$dosya.md5"; then
        [ "$(awk '{print $1}' "$kaynak/$u.md5")" = "$(md5sum "$kaynak/$u.jsonl.zst" | awk '{print $1}')" ] || { echo "$u dökümü bozuk indi (md5 tutmuyor); tekrar çalıştırın"; exit 1; }
      fi
      local bas; bas=$(zstd -dc "$kaynak/$u.jsonl.zst" 2>/dev/null | head -1 || true)
      grep -q '"NominatimDumpFile"' <<<"$bas" || { echo "$u dökümünün başlığı beklenen biçimde değil"; exit 1; }
      dokumler+=("$kaynak/$u.jsonl.zst")
    done
    [ ${#dokumler[@]} -gt 0 ] || { echo "Hiçbir ülke için adres dökümü bulunamadı"; exit 1; }
    jar=$(photon_jar "$etiket"); [ -n "$jar" ] || { echo "Photon $etiket.x sürümü GitHub'da bulunamadı"; exit 1; }
    echo "Program: $jar"; curl -fL -o "$yeni/photon.jar" "$jar"
    log "Adres verisi tek veritabanına aktarılıyor (Almanya ile birlikte 1-3 saat sürebilir; çalışan adres servisi bu sırada eski veriyle devam eder)"
    takas_ac
    # Dosyalar art arda verilir; ilk dosyanın dışındakilerin başlık satırı atlanır (bir akışta tek başlık olmalı)
    local ilk=1 f
    for f in "${dokumler[@]}"; do if [ $ilk = 1 ]; then zstd -dc "$f"; ilk=0; else zstd -dc "$f" | tail -n +2; fi; done \
      | docker run --rm -i -v "$yeni:/photon" -w /photon eclipse-temurin:21-jre \
          java -Xmx3g -jar /photon/photon.jar import -import-file - -data-dir /photon -languages de,en,fr,nl
    takas_kapat
    rm -rf "$kaynak"
    [ -z "$atlanan" ] || echo "Adres verisi olmayan ülkeler:$atlanan"
  fi
  [ -d "$yeni/photon_data" ] || { echo "Adres veritabanı (photon_data) oluşmadı"; exit 1; }
  rm -rf "$VERI/photon-eski"; [ -d "$VERI/photon" ] && mv "$VERI/photon" "$VERI/photon-eski"
  mv "$yeni" "$VERI/photon"
}

yedek_zamanla(){
  log "Günlük veritabanı yedeği (03:15)"
  local yol; yol="$(pwd)/yedek.sh"; chmod +x "$yol"
  echo "15 3 * * * root $yol >> /var/log/tur-yedek.log 2>&1" > /etc/cron.d/tur-yedek
}

# Aylık veri güncellemesi: yol, adres ve harita verisi OpenStreetMap'ten yenilenir.
# Yeni veri eskisinin yanında hazırlanır; servisler bu sırada eski veriyle çalışır, sonda birkaç dakikalık yeniden başlatma olur.
# Her ayın ilk pazarı 01:30 (cron'da gün ve hafta günü "ya da" sayıldığı için pazar kontrolü komutta).
guncelleme_zamanla(){
  log "Aylık otomatik veri güncellemesi (her ayın ilk pazarı 01:30)"
  local yol; yol="$(pwd)/kurulum.sh"
  echo "30 1 1-7 * * root [ \"\$(date +\%u)\" = 7 ] && bash $yol veri >> /var/log/tur-guncelleme.log 2>&1" > /etc/cron.d/tur-guncelleme
  printf '%s\n' '/var/log/tur-guncelleme.log /var/log/tur-yedek.log {' '  monthly' '  rotate 6' '  compress' '  missingok' '  notifempty' '}' > /etc/logrotate.d/tur
}

baslat(){
  log "Servisler başlatılıyor"
  docker compose up -d --build
  docker compose restart osrm photon app
  rm -rf "$VERI/osrm-eski" "$VERI/photon-eski"
  echo "Hazır: https://$ALAN_ADI"
}

case "$ADIM" in
  hepsi) paketler; docker compose build app; rota; harita; plz; adres; yedek_zamanla; guncelleme_zamanla; baslat ;;
  veri)  rota; harita; plz; adres; baslat ;;
  devam) adres; yedek_zamanla; baslat ;;   # yarıda kalan kurulum: rota, harita ve posta kodu hazırsa yalnız adres verisi ve başlatma
  adres) adres; baslat ;;
  harita) harita; baslat ;;
  veri-devam) harita; plz; adres; baslat ;;   # 'veri' rota adımından sonra (haritada) yarıda kaldıysa: rota yeniden hazırlanmaz
  zamanla) yedek_zamanla; guncelleme_zamanla ;;
  *) echo "Bilinmeyen adım: $ADIM"; exit 1 ;;
esac
