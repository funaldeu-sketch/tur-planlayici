/*
  Posta kodu koordinat tablosunu GeoNames'ten oluşturur (lisans: CC BY 4.0, kaynak gösterilmeli).
  Sunucuda kurulum sırasında bir kez çalıştırılır; sonuç public/app/plz/<ülke>.json dosyalarıdır.
  Kullanım: node scripts/build-plz.js [DE AT NL BE LU CH DK FR]
  Gerekenler: internet erişimi ve `unzip` komutu.
  Dosya biçimi: { "50667": [enlem, boylam, "Köln|Köln Altstadt-Nord"], ... }
*/
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const OUT = path.join(__dirname, '..', 'public', 'app', 'plz');
const list = process.argv.slice(2).length ? process.argv.slice(2) : ['DE', 'AT', 'NL', 'BE', 'LU', 'CH', 'DK', 'FR'];

function build(cc, text) {
  const acc = {};
  for (const line of text.split('\n')) {
    const c = line.split('\t');
    if (c.length < 11) continue;
    let pk = c[1].trim().replace(/\s+/g, '');
    if (cc === 'NL') pk = pk.slice(0, 4);
    const lat = +c[9], lng = +c[10];
    if (!pk || !isFinite(lat) || !isFinite(lng)) continue;
    const a = acc[pk] || (acc[pk] = { lat: 0, lng: 0, n: 0, places: [] });
    a.lat += lat; a.lng += lng; a.n++;
    const place = c[2].trim();
    if (place && !a.places.includes(place)) a.places.push(place);
  }
  const out = {};
  for (const pk of Object.keys(acc).sort()) {
    const a = acc[pk];
    out[pk] = [+(a.lat / a.n).toFixed(5), +(a.lng / a.n).toFixed(5), a.places.slice(0, 8).join('|')];
  }
  return out;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'plz-'));
  for (const raw of list) {
    const cc = raw.toUpperCase();
    const url = `https://download.geonames.org/export/zip/${cc}.zip`;
    const res = await fetch(url);
    if (!res.ok) { console.error(`${cc}: indirilemedi (${res.status})`); continue; }
    const zip = path.join(tmp, cc + '.zip');
    fs.writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
    const text = execFileSync('unzip', ['-p', zip, cc + '.txt'], { maxBuffer: 256 * 1024 * 1024 }).toString('utf8');
    const data = build(cc, text);
    fs.writeFileSync(path.join(OUT, cc.toLowerCase() + '.json'), JSON.stringify(data));
    console.log(`${cc}: ${Object.keys(data).length} posta kodu`);
  }
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { build };
