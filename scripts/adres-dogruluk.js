/* Adres doğruluk ölçümü: konumu bilinen adresleri kendi adres sunucumuzla (Photon) arar,
   bulunan noktanın gerçek konuma uzaklığını ölçer. Uygulamanın arama sırasını (app.js geocodeStop) taklit eder;
   kayıtlı müşteri konumu kullanılmaz. Adresler hiçbir dış servise gitmez, çıktıda sokak/isim yazılmaz.

   Girdi: JSON dizisi [{s:"Sokak 1", pk:"50829", c:"Köln", cc:"de", lat:50.9, lng:6.8}, ...] (repoya konmaz)
   Sunucuda:
     cd /opt/tur/deploy && docker compose run --rm --no-deps -u root -v /root/adres-test.json:/veri.json:ro -v /opt/tur:/kod:ro \
       app node /kod/scripts/adres-dogruluk.js /veri.json
*/
const fs = require('fs');
const path = require('path');
const Core = require(path.join(__dirname, '..', 'public', 'app', 'core.js'));

const GEO = (process.env.GEOCODER_URL || 'http://photon:2322').replace(/\/$/, '');
const PLZ_DIR = process.env.PLZ_DIR || '/app/public/app/plz';
const N = Core.norm;

if (!process.argv[2] || !fs.existsSync(process.argv[2])) { console.error('Kullanım: node scripts/adres-dogruluk.js <adresler.json>  (dosya bulunamadı: ' + (process.argv[2] || '-') + ')'); process.exit(2); }
const rows = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).filter(r => r && r.lat != null && r.lng != null);
const PLZ = {};
function plz(cc) { if (!(cc in PLZ)) { try { PLZ[cc] = JSON.parse(fs.readFileSync(path.join(PLZ_DIR, cc + '.json'), 'utf8')); } catch (e) { PLZ[cc] = null; } } return PLZ[cc]; }

function streetVariants(st) { st = String(st || '').trim(); if (!st) return [];
  const a = st.replace(/(str|straße|strasse|weg|allee|platz)\.?(\d)/gi, (m, w, d) => w + (w.length === 3 ? '. ' : ' ') + d);
  const out = [a];
  const m = a.match(/^(.*?[A-Za-zÄÖÜäöüß]{3,})\s+(str|straße|strasse)\b\.?\s*(.*)$/i);
  if (m) out.push(`${m[1]}str. ${m[3]}`.trim(), `${m[1]} Str. ${m[3]}`.trim());
  const m2 = a.match(/^(.*?[a-zäöüß])str\.?\s*(\d.*)$/); if (m2) out.push(`${m2[1]}straße ${m2[2]}`);
  for (const v of [...out]) { const r = v.replace(/(\d+)\s*(?:[-–\/]\s*\d+[a-zA-Z]?|\s+[a-zA-Z]\b)\s*$/, '$1'); if (r !== v) out.push(r); }
  return [...new Set(out.filter(Boolean))]; }

const cache = new Map();
let down = 0;
async function photon(p) {
  const q = p.q || [p.street, [p.postalcode, p.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const key = q + '|' + (p.countrycodes || '');
  if (cache.has(key)) return cache.get(key);
  let res = null;
  try {
    const r = await fetch(`${GEO}/api?${new URLSearchParams({ q, limit: '1', lang: 'de' })}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); const f = j.features && j.features[0];
    if (f && !(p.countrycodes && f.properties && f.properties.countrycode && f.properties.countrycode.toLowerCase() !== String(p.countrycodes).toLowerCase()))
      { const pr = f.properties || {}; res = { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], house: pr.type ? (pr.type === 'house' || !!pr.housenumber) : undefined }; }
  } catch (e) { down++; }
  cache.set(key, res); return res;
}

async function geocode(s) {
  let pk = String(s.pk || '').trim(), city = String(s.c || '').trim(); const cc = s.cc || 'de';
  const nlm = city.match(/^([A-Z]{2})\s+(.+)$/); if (/^\d{4}$/.test(pk) && nlm) { pk = pk + ' ' + nlm[1]; city = nlm[2]; }
  if (cc === 'nl') { const m = pk.replace(/\s+/g, '').match(/^(\d{4})([A-Za-z]{2})?/); if (m) pk = m[1] + (m[2] ? ' ' + m[2].toUpperCase() : ''); }
  else pk = pk.replace(/[^0-9A-Za-z-]/g, ' ').trim().split(/\s+/)[0] || '';
  const pk4 = pk.split(' ')[0];
  const PT = plz(cc), pte = PT && PT[cc === 'nl' ? pk.replace(/\s+/g, '').slice(0, 4) : pk.replace(/\s+/g, '')];
  const ptHit = pte ? { lat: pte[0], lng: pte[1], level: 'PK' } : null;
  if (ptHit && !String(s.s || '').trim()) return ptHit;
  const city0 = city.split(/\s*[\/,]\s*/)[0].trim() || city;
  const tries = [];
  for (const st of streetVariants(s.s)) tries.push([{ street: st, postalcode: pk, city: city0, countrycodes: cc }, 'adres'], [{ street: st, city: city0, countrycodes: cc }, 'adres'], [{ q: `${st}, ${pk} ${city}` }, 'adres']);
  tries.push([{ postalcode: pk, city, countrycodes: cc }, 'PK'], [{ q: `${pk} ${city}`, countrycodes: cc }, 'PK'], [{ postalcode: pk, countrycodes: cc }, 'PK']);
  if (pk4 !== pk) tries.push([{ postalcode: pk4, countrycodes: cc }, 'PK']);
  tries.push([{ city, countrycodes: cc }, 'şehir'], [{ q: `${pk} ${city}` }, 'PK'], [{ q: city }, 'şehir']);
  const maxKm = cc === 'de' ? 12 : 20; let pc;
  const pcOf = async () => { if (ptHit) return ptHit; if (pc === undefined) pc = await photon({ postalcode: pk, countrycodes: cc }); return pc; };
  let streetHit = null;
  for (const [p, level] of tries) {
    if (level !== 'adres' && streetHit) return streetHit;
    if (ptHit && level !== 'adres') break;
    const r0 = await photon(p); const r = r0 && { ...r0 };
    if (r) { if (level === 'adres') { const c = await pcOf(); if (c && Core.hav(r, c) > maxKm) continue;
        if (r.house === false) { if (!streetHit) { r.level = 'sokak'; streetHit = r; } continue; } }
      r.level = level; return r; } }
  return streetHit || ptHit;
}

const BANDS = [[0.05, '≤50 m (doğru bina)'], [0.25, '50-250 m (doğru sokak)'], [1, '250 m-1 km'], [5, '1-5 km'], [Infinity, '5 km üstü']];
(async () => {
  try { const r = await fetch(`${GEO}/api?q=Berlin&limit=1`, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('HTTP ' + r.status); }
  catch (e) { console.error(`Adres sunucusuna ulaşılamadı (${GEO}): ${e.message}. Kurulum bitti mi? Ölçüm yapılmadı.`); process.exit(1); }
  const t0 = Date.now(); const out = [];
  for (const [i, r] of rows.entries()) {
    const g = await geocode(r);
    out.push({ cc: r.cc || 'de', pk: r.pk, c: r.c, level: g ? g.level : 'yok', km: g ? Core.hav(g, { lat: +r.lat, lng: +r.lng }) : null });
    if ((i + 1) % 50 === 0) process.stderr.write(`${i + 1}/${rows.length}\n`);
  }
  if (down) console.log(`UYARI: adres sunucusuna ${down} istek başarısız oldu (${GEO}). Aşağıdaki oranlar olduğundan düşük görünebilir; ölçümü tekrarlayın.`);
  const pct = (a, b) => b ? (100 * a / b).toFixed(1).padStart(5) + ' %' : '   - ';
  for (const cc of ['tümü', ...new Set(out.map(o => o.cc))]) {
    const g = out.filter(o => cc === 'tümü' || o.cc === cc); if (!g.length) continue;
    console.log(`\n== ${cc.toUpperCase()} (${g.length} adres)`);
    let lo = -1;
    for (const [max, label] of BANDS) { const n = g.filter(o => o.km != null && o.km > lo && o.km <= max).length; lo = max;
      console.log(`  ${label.padEnd(24)} ${String(n).padStart(4)}  ${pct(n, g.length)}`); }
    const yok = g.filter(o => o.km == null).length; console.log(`  ${'bulunamadı'.padEnd(24)} ${String(yok).padStart(4)}  ${pct(yok, g.length)}`);
    const lv = {}; g.forEach(o => { lv[o.level] = (lv[o.level] || 0) + 1; });
    console.log('  bulunma şekli: ' + Object.entries(lv).map(([k, v]) => `${k} ${v}`).join(', '));
    const d = g.filter(o => o.km != null).map(o => o.km * 1000).sort((a, b) => a - b);
    if (d.length) console.log(`  sapma: ortanca ${Math.round(d[d.length >> 1])} m, %90'ı ${Math.round(d[Math.floor(d.length * 0.9)])} m altında`);
  }
  // Uygulamada "kontrol et" işareti alanlar: sokak (ev no yok), PK, şehir. Asıl risk: işaretsiz ve uzak sonuç
  const FLAG = ['sokak', 'PK', 'şehir', 'yok'];
  for (const cc of ['de', ...new Set(out.map(o => o.cc).filter(c => c !== 'de'))]) {
    const g = out.filter(o => o.cc === cc); if (!g.length) continue;
    const fl = g.filter(o => FLAG.includes(o.level)), far = g.filter(o => o.km != null && o.km > 1), farOk = far.filter(o => !FLAG.includes(o.level));
    const near = g.filter(o => o.km != null && o.km <= 0.25).length;
    console.log(`\n${cc.toUpperCase()}: 250 m içinde ${pct(near, g.length).trim()} · "kontrol et" işaretli ${fl.length} (${pct(fl.length, g.length).trim()}) · 1 km+ sapan ${far.length}, bunlardan işaretsiz ${farOk.length} (${pct(farOk.length, g.length).trim()})`);
  }
  const worst = out.filter(o => o.km != null && o.km > 1).sort((a, b) => b.km - a.km).slice(0, 15);
  if (worst.length) { console.log('\nEn uzak 15 (yalnız posta kodu ve şehir):'); worst.forEach(o => console.log(`  ${o.cc} ${o.pk} ${o.c}: ${o.km.toFixed(1)} km (${o.level})`)); }
  console.log(`\nSüre: ${Math.round((Date.now() - t0) / 1000)} sn`);
  if (down) process.exitCode = 1;
})();
