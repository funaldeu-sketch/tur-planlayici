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
  const m3 = a.match(/^(.*?[a-zäöüß]er)str(?:\.|aße|asse)?\s*(\d.*)$/i); if (m3) out.push(`${m3[1]} Straße ${m3[2]}`);
  for (const v of [...out]) { const r = v.replace(/(\d+)\s*(?:[-–\/]\s*\d+[a-zA-Z]?|\s+[a-zA-Z]\b)\s*$/, '$1'); if (r !== v) out.push(r); }
  return [...new Set(out.filter(Boolean))]; }

const cache = new Map();
let down = 0; const downWhy = {}, rejected = {};
async function photon(p) {
  const q = p.q || [p.street, [p.postalcode, p.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const key = q + '|' + (p.countrycodes || '');
  if (cache.has(key)) return cache.get(key);
  let res = null;
  try {
    const u = `${GEO}/api?${new URLSearchParams({ q, limit: p.countrycodes ? '5' : '1', lang: 'de' })}`;
    let r; try { r = await fetch(u, { signal: AbortSignal.timeout(15000) }); if (r.status >= 500 || r.status === 429) throw new Error(); }
    catch (e) { await new Promise(ok => setTimeout(ok, 1500)); r = await fetch(u, { signal: AbortSignal.timeout(15000) }); }   // bir kez yeniden dene
    if (r.status >= 400 && r.status < 500 && r.status !== 429) { rejected[r.status] = (rejected[r.status] || 0) + 1; cache.set(key, null); return null; }   // sorgu reddedildi, servis çalışıyor (uygulama da böyle davranır)
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); const cc = String(p.countrycodes || '').toLowerCase();
    const f = (j.features || []).find(x => !cc || !(x.properties && x.properties.countrycode) || x.properties.countrycode.toLowerCase() === cc);   // uygulamayla aynı: istenen ülkedeki ilk sonuç
    if (f)
      { const pr = f.properties || {}; res = { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], house: pr.type ? (pr.type === 'house' || !!pr.housenumber) : undefined, props: pr }; }
  } catch (e) { down++; downWhy[e.message || e.name] = (downWhy[e.message || e.name] || 0) + 1; }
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
  for (const st of streetVariants(s.s)) tries.push([{ street: st, postalcode: pk, city: city0, countrycodes: cc }, 'adres'], [{ street: st, city: city0, countrycodes: cc }, 'adres'], [{ q: `${st}, ${pk} ${city}`, countrycodes: cc }, 'adres']);
  tries.push([{ postalcode: pk, city, countrycodes: cc }, 'PK'], [{ q: `${pk} ${city}`, countrycodes: cc }, 'PK'], [{ postalcode: pk, countrycodes: cc }, 'PK']);
  if (pk4 !== pk) tries.push([{ postalcode: pk4, countrycodes: cc }, 'PK']);
  tries.push([{ city, countrycodes: cc }, 'şehir'], [{ q: `${pk} ${city}` }, 'PK'], [{ q: city }, 'şehir']);
  const maxKm = cc === 'de' ? 12 : 20; let pc;
  const pcOf = async () => { if (ptHit) return ptHit; if (pc === undefined) pc = await photon({ postalcode: pk, countrycodes: cc }); return pc; };
  let streetHit = null, weakHit = null;
  for (const [p, level] of tries) {
    if (level !== 'adres' && (streetHit || weakHit)) return streetHit || weakHit;
    if (ptHit && level !== 'adres') break;
    const r0 = await photon(p); const r = r0 && { ...r0 };
    if (r) { if (level === 'adres') { const c = await pcOf(); if (c && Core.hav(r, c) > maxKm) continue;
        if (r.props) { const mt = Core.addrMatch({ street: p.street || s.s, pk, city }, r.props, cc); r.mt = mt;
          if (mt.street && mt.place && !mt.pkExact && PT && cc === 'de') { const po = Core.pkOutside(r, pk, PT); if (po && po.out) { mt.place = false; mt.pkOut = po; } }
          if (!(mt.street && mt.place)) { if (!weakHit) weakHit = (ptHit && !(mt.place && !mt.pkOut)) ? { lat: ptHit.lat, lng: ptHit.lng, level: 'şüpheli', mt, props: r.props, viaPk: true, svc: { lat: r.lat, lng: r.lng } } : Object.assign(r, { level: 'şüpheli' }); continue; } }
        if (r.house === false) { if (!streetHit) { r.level = 'sokak'; streetHit = r; } continue; } }
      r.level = level; return r; } }
  return streetHit || weakHit || ptHit;
}

const BANDS = [[0.05, '≤50 m (doğru bina)'], [0.25, '50-250 m (doğru sokak)'], [1, '250 m-1 km'], [5, '1-5 km'], [Infinity, '5 km üstü']];
(async () => {
  try { const r = await fetch(`${GEO}/api?q=Berlin&limit=1`, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('HTTP ' + r.status); }
  catch (e) { console.error(`Adres sunucusuna ulaşılamadı (${GEO}): ${e.message}. Kurulum bitti mi? Ölçüm yapılmadı.`); process.exit(1); }
  const t0 = Date.now(); const out = [];
  for (const [i, r] of rows.entries()) {
    const g = await geocode(r);
    const ref = { lat: +r.lat, lng: +r.lng }, PT = plz(r.cc || 'de'), pc = PT && PT[String(r.pk || '').replace(/\s+/g, '').slice(0, (r.cc || 'de') === 'nl' ? 4 : 5)];
    out.push({ cc: r.cc || 'de', pk: r.pk, c: r.c, level: g ? g.level : 'yok', km: g ? Core.hav(g, ref) : null,
      house: g && g.house, mt: g && g.mt, viaPk: g && g.viaPk, svcKm: g && g.svc ? Core.hav(g.svc, ref) : null,
      kind: g && g.props ? `${g.props.osm_key || '?'}/${g.props.type || '?'}, sokak alanı ${g.props.street ? 'var' : 'yok'}` : '', gotPk: g && g.props && g.props.postcode, gotCity: g && g.props && (g.props.city || g.props.locality),
      refPkKm: pc ? Core.hav(ref, { lat: pc[0], lng: pc[1] }) : null, gotPkKm: pc && g ? Core.hav(g, { lat: pc[0], lng: pc[1] }) : null });
    if ((i + 1) % 50 === 0) process.stderr.write(`${i + 1}/${rows.length}\n`);
  }
  if (Object.keys(rejected).length) console.log(`Bilgi: adres sunucusu ${Object.values(rejected).reduce((x, y) => x + y, 0)} sorguyu reddetti (${JSON.stringify(rejected)}); bunlar sonuç yok sayıldı, diğer yazımlar denendi.`);
  if (down) console.log(`UYARI: adres sunucusuna ${down} istek başarısız oldu (${GEO}; ${JSON.stringify(downWhy)}). Aşağıdaki oranlar olduğundan düşük görünebilir; ölçümü tekrarlayın.`);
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
  const FLAG = ['sokak', 'şüpheli', 'PK', 'şehir', 'yok'];
  for (const cc of ['de', ...new Set(out.map(o => o.cc).filter(c => c !== 'de'))]) {
    const g = out.filter(o => o.cc === cc); if (!g.length) continue;
    const fl = g.filter(o => FLAG.includes(o.level)), far = g.filter(o => o.km != null && o.km > 1), farOk = far.filter(o => !FLAG.includes(o.level));
    const near = g.filter(o => o.km != null && o.km <= 0.25).length;
    const falseAlarm = g.filter(o => FLAG.includes(o.level) && o.km != null && o.km <= 0.25).length;
    console.log(`\n${cc.toUpperCase()}: gereksiz işaret (işaretli ama 250 m içinde) ${falseAlarm}`);
    console.log(`${cc.toUpperCase()}: 250 m içinde ${pct(near, g.length).trim()} · "kontrol et" işaretli ${fl.length} (${pct(fl.length, g.length).trim()}) · 1 km+ sapan ${far.length}, bunlardan işaretsiz ${farOk.length} (${pct(farOk.length, g.length).trim()})`);
  }
  // 1 km'den fazla sapanlar: tek tek neden (sokak adı yazılmaz)
  const neden = o => {
    if (o.level === 'PK' || o.level === 'şehir') return 'adres bulunamadı, posta kodu/şehir merkezi kullanıldı';
    if (o.cc !== 'de' && !['PK', 'şehir'].includes(o.level)) return 'bu ülkenin adres verisi sunucuda yok, Almanya\'da benzer adres bulundu';
    if (o.level === 'şüpheli' && o.viaPk) return `${o.mt && o.mt.pkOut ? 'nokta posta kodu bölgesi dışında' : !o.mt.place ? 'yer uyuşmadı' : 'sokak adı uyuşmadı'} (${o.gotPk || '?'} ${o.gotCity || '?'}; ${o.kind}); servisin noktası ${o.svcKm != null ? o.svcKm.toFixed(1) + ' km' : '?'}, posta kodu merkezi kullanıldı`;
    if (o.level === 'şüpheli') return `${o.mt && !o.mt.street ? 'sokak adı uyuşmadı' : 'yer uyuşmadı'} (${o.kind}), servisin noktası kullanıldı`;
    if (o.mt && o.mt.pkOut) return `bulunan nokta posta kodu bölgesinin dışında (merkezine ${o.mt.pkOut.km.toFixed(1)} km, ${o.mt.pkOut.near} merkezine ${o.mt.pkOut.nearKm.toFixed(1)} km)`;
    if (o.mt && !o.mt.place) return `servis aynı adlı sokağı başka yerde buldu (${o.gotPk || '?'} ${o.gotCity || '?'})`;
    if (o.mt && !o.mt.street) return 'servis farklı bir sokak seçti';
    if (o.house === false) return 'ev numarası haritada yok, sokak ortası kullanıldı';
    if (o.refPkKm != null && o.refPkKm > 3) return `kayıtlı konum bu posta kodu bölgesinin ${o.refPkKm.toFixed(1)} km dışında: kayıtlı konum ya da müşteri adresi hatalı/eski`;
    if (o.gotPkKm != null && o.gotPkKm > 3) return `bulunan nokta posta kodu bölgesinden ${o.gotPkKm.toFixed(1)} km uzak: haritada ev numarası yanlış yerde olabilir`;
    return 'servis doğru sokak ve posta kodunu buldu, kayıtlı konum aynı sokakta başka yerde (uzun sokak, numara haritada yanlış ya da teslimat başka girişten)';
  };
  const worst = out.filter(o => o.km != null && o.km > 1).sort((a, b) => b.km - a.km);
  if (worst.length) { console.log(`\n1 km'den fazla sapan ${worst.length} adres (yalnız posta kodu ve şehir):`);
    worst.forEach(o => console.log(`  ${o.cc} ${o.pk} ${o.c}: ${o.km.toFixed(1)} km · ${FLAG.includes(o.level) ? 'işaretli' : 'İŞARETSİZ'} · ${neden(o)}`)); }
  console.log(`\nSüre: ${Math.round((Date.now() - t0) / 1000)} sn`);
  if (down) process.exitCode = 1;
})();
