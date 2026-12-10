/* Geotab yolculuk raporu ile programın yol ve durak sürelerini karşılaştırır (araç sınıfına göre hız/durak payı ayarı için).
   Geotab "Gelişmiş Yolculuk Ayrıntılı Raporu" (xlsx, Data sayfası) okunur; her yolculuk için bir önceki duraktan bu durağa
   programın kullandığı OSRM süresi (× firmanın "Yol süresi payı") istenir ve Geotab'ın gerçek sürüş süresiyle kıyaslanır.
   Araç sınıfı firmanın araç listesindeki kapasiteden çıkar (plaka eşleşmesi). Veri sunucudan çıkmaz; dosyayı iş bitince silin.
   Kullanım (sunucuda):
     docker compose cp /tmp/geotab.xlsx app:/tmp/geotab.xlsx
     docker compose exec app node scripts/geotab-kiyas.js /tmp/geotab.xlsx kisi@firma.de
     docker compose exec app rm /tmp/geotab.xlsx */
const XLSX = require('xlsx');
const { pool } = require('../server/db');

const OSRM = (process.env.OSRM_URL || 'http://localhost:5000').replace(/\/+$/, '');
const [file, email] = process.argv.slice(2);
if (!file || !email) { console.error('Kullanım: node scripts/geotab-kiyas.js <geotab.xlsx> <firma kullanıcısının e-postası>'); process.exit(2); }

const N = s => String(s || '').toUpperCase().replace(/[\s-]+/g, '');   // plaka: boşluk ve tire yok sayılır
const hav = (a, b) => { const r = x => x * Math.PI / 180, dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]);
  return 2 * 6371 * Math.asin(Math.sqrt(Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2)); };
// Excel tarih/süre: sayı (gün) ya da Date
const days = v => { if (v instanceof Date) return v.getTime() / 864e5 + 25569; if (typeof v === 'number') return v;
  const m = String(v || '').match(/^(\d+):(\d{2}):(\d{2})(?:[.,]\d+)?$/); return m ? (+m[1] * 3600 + +m[2] * 60 + +m[3]) / 86400 : null; };   // süre "hh:mm:ss" metni de olabilir
// sınıflar uygulamadaki gibi (taşıma kapasitesi): ≤1,5 t, ≤4 t, ≤8 t, üstü
const sinif = cap => cap == null ? null : cap <= 1500 ? '≤1,5 t' : cap <= 4000 ? '1,5-4 t' : cap <= 8000 ? '4-8 t' : '>8 t';
const SINIFLAR = ['≤1,5 t', '1,5-4 t', '4-8 t', '>8 t'];
const bant = km => km < 15 ? 'şehir <15 km' : km < 50 ? 'orta 15-50 km' : 'uzun ≥50 km';
const BANTLAR = ['şehir <15 km', 'orta 15-50 km', 'uzun ≥50 km'];
const med = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const r1 = x => x == null ? '-' : (Math.round(x * 10) / 10).toLocaleString('de-DE');

async function osrm(a, b) {
  const r = await fetch(`${OSRM}/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=false`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) return null; const j = await r.json(); const x = j.routes && j.routes[0];
  return x ? { km: x.distance / 1000, h: x.duration / 3600 } : null;
}

(async () => {
  // firma: araç listesi, depolar, ayarlar
  const u = await pool.query('SELECT company_id FROM users WHERE lower(email)=lower($1)', [email]);
  if (!u.rows[0]) throw new Error('Kullanıcı bulunamadı');
  const st = Object.fromEntries((await pool.query('SELECT key, value FROM company_state WHERE company_id=$1', [u.rows[0].company_id])).rows.map(r => [r.key, r.value]));
  const fleet = st.tp_fleet3 || [], set = st.tp_settings || {};
  const cap = new Map(fleet.map(v => [N(v.plate), +v.cap || 0]));
  // yol süresi payı: v7'den beri sınıf başına (drivePcts), önce tek değer (drivePct)
  const PCT = set.v >= 7 && Array.isArray(set.drivePcts) ? set.drivePcts.map(Number) : [23, 40, 42, 36].map(() => +(set.drivePct ?? 15));
  const fOf = k => 1 + Math.max(0, PCT[SINIFLAR.indexOf(k)] || 0) / 100;
  const svcMin = +(set.svc ?? 18), svcKg = +(set.svcKg ?? 0.5);
  const depots = (st.tp_depots || []).map(d => d.pos || (d.lat != null ? { lat: d.lat, lng: d.lng } : null)).filter(Boolean).map(p => [p.lat, p.lng]);

  // Geotab Data sayfası: başlık satırı "DeviceName" ile başlar
  const wb = XLSX.readFile(file, { cellDates: false })   // tarihler seri sayı kalır: duvar saati, konteynerin saat diliminden bağımsız;
  const ws = wb.Sheets.Data || wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true });
  const hi = rows.findIndex(r => r && r[0] === 'DeviceName'); if (hi < 0) throw new Error('Geotab Data sayfası bulunamadı (DeviceName başlığı yok)');
  const H = rows[hi], col = k => H.indexOf(k);
  const C = { dev: col('DeviceName'), start: col('TripDetailStartDateTime'), drive: col('TripDetailDrivingDuraion'), stop: col('TripDetailStopDateTime'),
    km: col('TripDetailDistance'), stopDur: col('TripDetailStopDuration'), lat: col('TripDetailLatitude'), lng: col('TripDetailLongitude') };
  if (Object.values(C).some(i => i < 0)) throw new Error('Beklenen sütunlar eksik: ' + Object.entries(C).filter(([, i]) => i < 0).map(([k]) => k).join(', '));
  const trips = rows.slice(hi + 1).filter(r => r && r[C.dev]).map(r => ({ dev: N(r[C.dev]), start: days(r[C.start]), driveH: (days(r[C.drive]) || 0) * 24,
    km: +r[C.km] || 0, stopMin: (days(r[C.stopDur]) || 0) * 1440, ll: [+r[C.lat], +r[C.lng]] })).sort((a, b) => a.dev < b.dev ? -1 : a.dev > b.dev ? 1 : a.start - b.start);

  // depo konumu kayıtlı değilse: her aracın en sık durduğu nokta (~500 m hücre) depo sayılır
  const cell = ll => Math.round(ll[0] * 200) + ',' + Math.round(ll[1] * 130);
  if (!depots.length) { const cnt = new Map(); trips.forEach(t => { const c = cell(t.ll); cnt.set(c, (cnt.get(c) || 0) + 1); });
    const top = [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3); trips.filter(t => top.some(([c]) => c === cell(t.ll))).slice(0, 1).forEach(t => depots.push(t.ll));
    top.slice(1).forEach(([c]) => { const t = trips.find(x => cell(x.ll) === c); if (t && !depots.some(d => hav(d, t.ll) < 1.5)) depots.push(t.ll); }); }
  // yolculuk çiftleri: bir önceki durak → bu durak (hafta içi 4-20 arası başlayan, ≥2 km)
  const pairs = [], stops = {}, skipped = { sinif: 0, saat: 0, kisa: 0 };
  const wd = d => { const t = new Date((d - 25569) * 864e5); return { day: t.getUTCDay(), hour: t.getUTCHours() }; };   // Excel saati yerel saattir
  for (let i = 1; i < trips.length; i++) {
    const a = trips[i - 1], b = trips[i]; if (a.dev !== b.dev) continue;
    const k = sinif(cap.get(b.dev)); if (!k) { skipped.sinif++; continue; }
    const w = wd(b.start); if (w.day === 0 || w.day === 6 || w.hour < 4 || w.hour >= 20) { skipped.saat++; continue; }
    if (b.km < 2 || b.driveH <= 0) { skipped.kisa++; continue; }
    pairs.push({ k, a: a.ll, b: b.ll, km: b.km, h: b.driveH, dev: b.dev });
    // durak süresi: depo dışı, 3-120 dk
    if (b.stopMin >= 3 && b.stopMin <= 120 && !depots.some(d => hav(d, b.ll) < 1.5)) (stops[k] = stops[k] || []).push(b.stopMin);
  }
  const bilinmeyen = [...new Set(trips.map(t => t.dev))].filter(d => !cap.has(d));
  if (bilinmeyen.length) console.log('Araç listesinde olmayan (sınıflandırılmadı): ' + bilinmeyen.join(', '));
  if (!pairs.length) throw new Error('Karşılaştırılacak yolculuk yok: plakalar araç listesiyle eşleşmiyor ya da süre/mesafe sütunları okunamadı.');
  console.log(`Geotab: ${trips.length} yolculuk, karşılaştırılan ${pairs.length} (sınıfsız araç ${skipped.sinif}, hafta sonu/gece ${skipped.saat}, 2 km altı ${skipped.kisa}).`);
  console.log(`Program ayarları: yol süresi payı ${SINIFLAR.map((k, i) => k + ' %' + PCT[i]).join(', ')}, durak ${svcMin} dk + ${svcKg} dk/100 kg. Depo: ${depots.length}.`);

  // OSRM süreleri (8 paralel)
  let done = 0, sapma = 0;
  for (let i = 0; i < pairs.length; i += 8) {
    await Promise.all(pairs.slice(i, i + 8).map(async p => { p.o = await osrm(p.a, p.b).catch(() => null); }));
    done = Math.min(pairs.length, i + 8); if (done % 200 < 8) process.stderr.write(`OSRM ${done}/${pairs.length}\r`);
  }
  // gerçek yol OSRM yolundan çok farklıysa (ara durak, sapma) karşılaştırma dışı
  const ok = pairs.filter(p => { if (!p.o) return false; const r = p.km / p.o.km; if (r < 0.8 || r > 1.25) { sapma++; return false; } return true; });
  if (!pairs.some(p => p.o)) throw new Error('Yol servisi (OSRM) yanıt vermedi: ' + OSRM);
  if (!ok.length) throw new Error('Hiçbir yolculuk OSRM güzergâhıyla eşleşmedi (mesafe birimi km mi?).');
  console.log(`OSRM'den farklı güzergâh (km farkı %20'den fazla) ${sapma}, yanıtsız ${pairs.filter(p => !p.o).length}; kalan ${ok.length}.\n`);

  // sınıf × mesafe bandı: gerçek süre / programın süresi
  console.log('YOL SÜRESİ (gerçek sürüş ÷ program tahmini; 1,10 = gerçek %10 daha uzun)');
  console.log(['Sınıf', 'Bant', 'Yolculuk', 'Gerçek km/s', 'Program km/s', 'Oran (toplam)', 'Oran (medyan)'].join(' | '));
  const sonuc = {};
  for (const k of SINIFLAR) for (const b of BANTLAR.concat('hepsi')) {
    const g = ok.filter(p => p.k === k && (b === 'hepsi' || bant(p.km) === b)); if (!g.length) continue;
    const km = g.reduce((s, p) => s + p.km, 0), h = g.reduce((s, p) => s + p.h, 0), ph = g.reduce((s, p) => s + p.o.h * fOf(p.k), 0);
    const oran = h / ph; if (b === 'hepsi') sonuc[k] = oran;
    console.log([k, b, g.length, r1(km / h), r1(g.reduce((s, p) => s + p.o.km, 0) / ph), r1(oran * 100) + ' %', r1(med(g.map(p => p.h / (p.o.h * fOf(p.k)))) * 100) + ' %'].join(' | '));
  }
  console.log('\nDURAK SÜRESİ (depo hariç, 3-120 dk, hafta içi; program: ' + svcMin + ' dk + kg payı)');
  for (const k of SINIFLAR) { const s = stops[k] || []; if (!s.length) continue;
    console.log(`${k}: ${s.length} durak, medyan ${r1(med(s))} dk, ortalama ${r1(s.reduce((a, b) => a + b, 0) / s.length)} dk`); }
  console.log('\nARAÇ BAZINDA (tüm bantlar)');
  for (const dev of [...new Set(ok.map(p => p.dev))].sort()) { const g = ok.filter(p => p.dev === dev);
    const h = g.reduce((s, p) => s + p.h, 0), ph = g.reduce((s, p) => s + p.o.h * fOf(p.k), 0);
    console.log(`${dev} (${g[0].k}): ${g.length} yolculuk, oran ${r1(h / ph * 100)} %`); }
  console.log('\nÖNERİLEN TOPLAM YOL PAYI (sınıfa göre) = (1 + mevcut pay) × oran − 1');
  for (const k of SINIFLAR) if (sonuc[k]) console.log(`${k}: %${Math.round((fOf(k) * sonuc[k] - 1) * 100)} (şu an %${Math.round((fOf(k) - 1) * 100)})`);
  console.log('\nBu çıktıyı olduğu gibi geliştiriciye gönderin.');
  await pool.end();
})().catch(async e => { console.error('Hata:', e.message); await pool.end().catch(() => {}); process.exit(1); });
