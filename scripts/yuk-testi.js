/*
  Sunucu yük testi: rota (OSRM) ve adres (Photon) servisleri büyük ve eşzamanlı planlarda ne kadar bellek ve süre istiyor?
  Müşteri verisi kullanmaz: noktalar posta kodu tablosundaki (GeoNames) posta kodu merkezleridir.
  Sunucuda (deploy klasöründe):
    docker compose run --rm --no-deps app node scripts/yuk-testi.js
  Senaryolar:
    1) Tek firma, 1000 duraklı gün: 1000x1000 mesafe tablosu + 10 tur rotası (her biri 100 durak)
    2) Aynı anda 10 firma, normal gün: her biri 150 adres araması, 150x150 tablo, 8 tur rotası
  Çıktı: her senaryonun süresi, hata sayısı, en düşük boş bellek (MemAvailable) ve en yüksek takas kullanımı.
  Ortam: OSRM_URL (varsayılan http://osrm:5000), GEOCODER_URL (varsayılan http://photon:2322), PLZ_DOSYA.
*/
const fs = require('fs');
const path = require('path');

const OSRM = (process.env.OSRM_URL || 'http://osrm:5000').replace(/\/+$/, '');
const GEO = (process.env.GEOCODER_URL || 'http://photon:2322').replace(/\/+$/, '');
const PLZ_DOSYA = process.env.PLZ_DOSYA || path.join(__dirname, '..', 'public', 'app', 'plz', 'de.json');
const BUYUK = +process.env.BUYUK_DURAK || 1000, FIRMA = +process.env.FIRMA || 10, NORMAL = +process.env.NORMAL_DURAK || 150;

// Bölgeler: her firma kendi bölgesinde dağıtım yapar (merkez çevresi ~80 km)
const MERKEZ = [[50.94, 6.96], [53.55, 10.0], [48.14, 11.58], [52.52, 13.40], [50.11, 8.68], [48.78, 9.18], [51.23, 6.78], [51.34, 12.37], [52.37, 9.73], [49.45, 11.08]];

function meminfo() {
  try {
    const t = fs.readFileSync('/proc/meminfo', 'utf8'), v = k => +((t.match(new RegExp('^' + k + ':\\s+(\\d+)', 'm')) || [])[1] || 0) / 1048576;
    return { avail: v('MemAvailable'), swapUsed: v('SwapTotal') - v('SwapFree'), total: v('MemTotal') };
  } catch { return null; }
}
function izle() {
  const s = { minAvail: Infinity, maxSwap: 0 };
  const al = () => { const m = meminfo(); if (m) { s.minAvail = Math.min(s.minAvail, m.avail); s.maxSwap = Math.max(s.maxSwap, m.swapUsed); } };
  al(); const t = setInterval(al, 250);
  return { bitir() { clearInterval(t); al(); return s; } };
}
const gb = x => (x === Infinity ? '?' : x.toFixed(2) + ' GB');

function rastgele(seed) { let x = seed >>> 0 || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }
function noktalar(plz, merkez, n, seed) {
  const r = rastgele(seed), d = (a, b) => Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 70);
  const yakin = plz.filter(p => d(p, merkez) < 80); const out = [];
  for (let i = 0; i < n; i++) out.push(yakin[Math.floor(r() * yakin.length)]);
  return out;
}
const coords = pts => pts.map(p => `${p[1].toFixed(5)},${p[0].toFixed(5)}`).join(';');

async function istek(url, sayac, sure = 300000) {
  const t = Date.now();
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(sure) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || (j.code && j.code !== 'Ok')) { sayac.hata++; sayac.neden[r.status + ' ' + (j.code || j.message || '')] = (sayac.neden[r.status + ' ' + (j.code || j.message || '')] || 0) + 1; }
    return j;
  } catch (e) { sayac.hata++; const k = e.name === 'TimeoutError' ? 'zaman aşımı' : (e.cause && e.cause.code) || e.message; sayac.neden[k] = (sayac.neden[k] || 0) + 1; return null; }
  finally { sayac.n++; sayac.enUzun = Math.max(sayac.enUzun, Date.now() - t); }
}
const yeniSayac = () => ({ n: 0, hata: 0, enUzun: 0, neden: {} });

async function havuz(isler, es) { const q = isler.slice(); await Promise.all(Array.from({ length: es }, async () => { while (q.length) await q.shift()(); })); }

function rapor(ad, t0, izl, sayaclar) {
  const s = izl.bitir(), sn = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\n== ${ad}`);
  console.log(`  süre ${sn} sn · en düşük boş bellek ${gb(s.minAvail)} · en yüksek takas ${gb(s.maxSwap)}`);
  for (const [k, c] of Object.entries(sayaclar)) {
    const neden = Object.entries(c.neden).map(([a, b]) => `${a}: ${b}`).join(', ');
    console.log(`  ${k}: ${c.n} istek, ${c.hata} hata${neden ? ' (' + neden + ')' : ''}, en uzun ${(c.enUzun / 1000).toFixed(1)} sn`);
  }
  return { minAvail: s.minAvail, maxSwap: s.maxSwap, hata: Object.values(sayaclar).reduce((a, c) => a + c.hata, 0) };
}

async function main() {
  if (!fs.existsSync(PLZ_DOSYA)) { console.error('Posta kodu tablosu yok: ' + PLZ_DOSYA); process.exit(2); }
  const plz = Object.values(JSON.parse(fs.readFileSync(PLZ_DOSYA, 'utf8'))).filter(v => Array.isArray(v) && isFinite(v[0]));
  const plzAd = Object.entries(JSON.parse(fs.readFileSync(PLZ_DOSYA, 'utf8'))).map(([pk, v]) => [v[0], v[1], pk + ' ' + String(v[2] || '').split('|')[0]]);
  // Servisler ayakta mı
  for (const [ad, u] of [['Rota', `${OSRM}/route/v1/driving/6.96,50.94;6.97,50.95`], ['Adres', `${GEO}/api?q=Berlin&limit=1`]]) {
    try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('HTTP ' + r.status); }
    catch (e) { console.error(`${ad} servisine ulaşılamadı (${u}): ${e.message}`); process.exit(1); }
  }
  const m0 = meminfo();
  if (m0) console.log(`Başlangıç: toplam ${gb(m0.total)}, boş ${gb(m0.avail)}, takas kullanımı ${gb(m0.swapUsed)}`);
  const sonuc = [];

  // 1) Tek firma, büyük gün
  {
    const izl = izle(), t0 = Date.now(), tablo = yeniSayac(), rota = yeniSayac();
    const pts = noktalar(plz, MERKEZ[0], BUYUK, 7);
    const j = await istek(`${OSRM}/table/v1/driving/${coords(pts)}?annotations=distance,duration`, tablo);
    if (j && j.distances) console.log(`  tablo: ${j.distances.length}x${j.distances.length}`);
    const tur = Math.max(1, Math.round(BUYUK / 100));
    await havuz(Array.from({ length: tur }, (_, i) => () => istek(`${OSRM}/route/v1/driving/${coords(pts.slice(i * 100, i * 100 + 100))}?overview=simplified&geometries=geojson`, rota)), 3);
    sonuc.push(rapor(`1) Tek firma, ${BUYUK} durak`, t0, izl, { 'mesafe tablosu': tablo, 'tur rotası': rota }));
  }

  // 2) Aynı anda birçok firma, normal gün
  {
    const izl = izle(), t0 = Date.now(), adres = yeniSayac(), tablo = yeniSayac(), rota = yeniSayac();
    await Promise.all(Array.from({ length: FIRMA }, async (_, f) => {
      const pts = noktalar(plz, MERKEZ[f % MERKEZ.length], NORMAL, 100 + f);
      const adlar = noktalar(plzAd, MERKEZ[f % MERKEZ.length], NORMAL, 200 + f);
      await havuz(adlar.map(a => () => istek(`${GEO}/api?${new URLSearchParams({ q: a[2], limit: '5', lang: 'de' })}`, adres, 30000)), 4);
      await istek(`${OSRM}/table/v1/driving/${coords(pts)}?annotations=distance,duration`, tablo);
      const boy = Math.ceil(NORMAL / 8);
      await havuz(Array.from({ length: 8 }, (_, i) => () => istek(`${OSRM}/route/v1/driving/${coords(pts.slice(i * boy, i * boy + boy))}?overview=simplified&geometries=geojson`, rota)), 2);
    }));
    sonuc.push(rapor(`2) Aynı anda ${FIRMA} firma, her biri ${NORMAL} durak`, t0, izl, { 'adres araması': adres, 'mesafe tablosu': tablo, 'tur rotası': rota }));
  }

  const minAvail = Math.min(...sonuc.map(s => s.minAvail)), maxSwap = Math.max(...sonuc.map(s => s.maxSwap)), hata = sonuc.reduce((a, s) => a + s.hata, 0);
  const artis = m0 ? maxSwap - m0.swapUsed : maxSwap;
  console.log('\n== Sonuç');
  console.log(`  en düşük boş bellek ${gb(minAvail)} · takas artışı ${gb(Math.max(0, artis))} · toplam hata ${hata}`);
  const bellekIyi = minAvail >= 1 && artis < 0.5;
  console.log(bellekIyi ? '  BELLEK: yeterli (boş bellek 1 GB üstünde kaldı, takas büyümedi).'
    : '  BELLEK: sınırda (boş bellek 1 GB altına indi ya da takas 0,5 GB+ büyüdü).');
  console.log(hata === 0 ? '  İSTEKLER: hatasız.' : `  İSTEKLER: ${hata} hata (bellekten bağımsız olabilir; nedenleri yukarıda).`);
  process.exit(bellekIyi && hata === 0 ? 0 : 3);
}

main().catch(e => { console.error(e); process.exit(1); });
