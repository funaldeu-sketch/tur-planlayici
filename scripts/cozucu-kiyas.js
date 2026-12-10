/* Çözücü regresyon kıyası: aynı günleri eski ve yeni core.js ile çözer; km, tur sayısı, ceza ve süreyi karşılaştırır.
   Kullanım: node scripts/cozucu-kiyas.js <eski-core.js> [gün.json ...]
   Gün dosyası yoksa yalnız üretilen deneme günleri kullanılır (Köln/Ruhr çevresi, sabit tohumla, tekrar üretilebilir).
   Mesafe: kuş uçuşu × 1,3; süre: km / 55 km/sa (OSRM değil). */
const path = require('path');
const fs = require('fs');
const NEW = require('../public/app/core.js');
const OLD = require(path.resolve(process.argv[2]));

const hav = NEW.hav;
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
function synth(seed, n) {
  const r = rng(seed), depot = { lat: 50.988, lng: 6.887 };
  const centers = Array.from({ length: 2 + Math.floor(r() * 4) }, (_, i) => ({ lat: 50.6 + r() * 1.1, lng: 6.2 + r() * 1.6, tur: 'T' + (i + 1) }));
  const stops = Array.from({ length: n }, (_, i) => { const c = centers[Math.floor(r() * centers.length)];
    const big = r() < 0.12; return { id: 'S' + (i + 1), lat: c.lat + (r() - 0.5) * 0.25, lng: c.lng + (r() - 0.5) * 0.35, kg: Math.round(big ? 300 + r() * 400 : 20 + r() * 150), tur: c.tur,
      note: r() < 0.08 ? 'zwischen 10:00 und 12:00' : null }; });
  const nv = Math.max(3, Math.ceil(stops.reduce((a, s) => a + s.kg, 0) / 900) + 1);
  const vehicles = [{ cap: 3000 }, ...Array.from({ length: nv }, () => ({ cap: 1100 }))];
  return { day: 'synth-' + seed + '-' + n, depot, vehicles, svcH: 0.3, solveBase: { maxH: 8, maxHFar: 10, bigTh: 2800, bigPen: 50, departH: 7, openH: 7 }, stops };
}
function inst(day) {
  const pts = [{ ...day.depot }, ...day.stops.map(s => { const nt = NEW.parseNote(s.note || ''); return { ...s, turs: [s.tur], first: false, fixed: !!s.fixedTour, deadline: nt.deadline, open: nt.open, twSoft: !process.env.KIYAS_HARD && nt.deadline != null, openSoft: !process.env.KIYAS_HARD && nt.open != null, far: NEW.hav(day.depot, s) > 180, near: NEW.hav(day.depot, s) < 50 }; })];
  const D = pts.map(a => pts.map(b => hav(a, b) * 1.3)), T = D.map(r => r.map(v => v / 55));
  const kg = pts.map((p, i) => i ? p.kg : 0), first = pts.map(() => false), svcH = pts.map((p, i) => i ? (day.svcH || 0.3) : 0);
  const groups = new Map(); pts.forEach((p, k) => { if (!k) return; const g = NEW.tourKey(p.tur) || '(tursuz)'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(k); });
  const veh = day.vehicles.map(v => ({ cap: v.cap, drivers: [] }));
  return { pts, D, T, kg, first, svcH, groups, veh };
}
const SETS = [['Serbest+Dengeli', 'auto', 25, 0], ['Serbest+Az araç', 'auto', 60, 0], ['Serbest+Kısa', 'auto', 5, 0], ['Korumalı+Dengeli', 'auto', 25, 40], ['Korumalı+Az araç', 'auto', 60, 40], ['Karma', 'mix', 25, 40]];
function run(C, day, set) {
  const x = inst(day), b = day.solveBase || {};
  const t0 = process.hrtime.bigint();
  const rs = C.solve({ ...x, maxH: b.maxH || 8, maxHFar: b.maxHFar, mode: set[1], fix: set[2], tourPen: set[3], bigPen: b.bigPen ?? 50, bigTh: b.bigTh, departH: b.departH ?? 7, openH: b.openH ?? 7, smallDepH: b.smallDepH || 0 });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  let wait = 0, work = 0, softKm = 0;   // softKm: esnek saat (nottan) 30 dk'dan fazla kaçarsa müşteri başı en fazla 20 km sayılır (kullanıcı 9.12.2026)   // bekleme (açılış saatinden önce varış) ve dönüşe kadar toplam çalışma süresi
  const late = rs.reduce((a, r) => { const d0 = (b.departH ?? 7) + (r.v >= 0 && x.veh[r.v].cap < (b.bigTh || 2800) ? (b.smallDepH || 0) : 0); let t = d0, prev = 0, L = 0; for (const i of r.stops) { t += x.T[prev][i]; const p = x.pts[i]; const o = p.open != null ? p.open - (p.openSoft ? 0.5 : 0) : null; if (o != null && t < o) { wait += o - t; t = o; } if (p.deadline != null) { const x = t - p.deadline - (p.twSoft ? 0.5 : 0); if (x > 0) { if (p.twSoft) softKm += Math.min(20, 40 * x); else L += x; } } t += x.svcH[i]; prev = i; } work += t + x.T[prev][0] - d0; return a + L; }, 0);
  const over = rs.reduce((a, r) => a + (r.v >= 0 ? Math.max(0, r.kg - x.veh[r.v].cap) : r.kg), 0);
  const overH = rs.reduce((a, r) => a + Math.max(0, r.h - (b.maxH || 8)), 0);
  return { km: rs.reduce((a, r) => a + r.km, 0) + softKm, softKm, n: rs.length, late, over, overH, ms, wait, work };
}
const days = process.argv.slice(3).map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
for (const [seed, n] of [[1, 15], [2, 19], [3, 25], [4, 30], [5, 40], [6, 50], [7, 60], [8, 80], [9, 22], [10, 35], [11, 45], [12, 120]]) days.push(synth(seed, n));
let worse = 0; const tot = { o: 0, n: 0, to: 0, tn: 0 };
for (const day of days) for (const set of SETS) {
  const a = run(OLD, day, set), c = run(NEW, day, set);
  // önce kurallar (gecikme, fazla yük, fazla süre), sonra tur sayısı ve km
  const viol = r => r.late * 1000 + r.over * 10 + r.overH * 300, va = viol(a), vc = viol(c);
  // km biraz artıp bekleme ve toplam çalışma süresi azaldıysa (açılış saatine erken varıp beklemek yerine) kötüleşme sayılmaz
  const lessWait = c.km > a.km + 0.5 && c.wait < a.wait - 0.05 && c.work < a.work - 0.05;
  const bad = vc > va + 1e-3 || (Math.abs(vc - va) <= 1e-3 && (c.n > a.n || (c.km > a.km + 0.5 && !lessWait)));
  const fixed = vc < va - 1e-3;
  if (bad) worse++; tot.o += a.km; tot.n += c.km; tot.to += a.ms; tot.tn += c.ms;
  console.log(`${day.day.padEnd(16)} ${set[0].padEnd(17)} eski ${a.n} tur ${a.km.toFixed(0).padStart(5)} km ${a.ms.toFixed(0).padStart(5)} ms | yeni ${c.n} tur ${c.km.toFixed(0).padStart(5)} km ${c.ms.toFixed(0).padStart(5)} ms ${bad ? ' <-- KÖTÜ' : fixed ? ' kural ihlali azaldı' : lessWait ? ` bekleme ${(a.wait * 60).toFixed(0)}→${(c.wait * 60).toFixed(0)} dk, çalışma ${a.work.toFixed(1)}→${c.work.toFixed(1)} sa` : c.km < a.km - 0.5 || c.n < a.n ? ' iyi' : ''}${va + vc > 1e-3 ? ` [eski: gecikme ${a.late.toFixed(2)} sa, fazla yük ${a.over.toFixed(0)} kg, fazla süre ${a.overH.toFixed(2)} sa]` : ''}${c.late > 1e-6 || c.over > 0.5 || c.overH > 1e-6 ? ` (gecikme ${c.late.toFixed(2)} sa, fazla yük ${c.over.toFixed(0)} kg, fazla süre ${c.overH.toFixed(2)} sa)` : ''}`);
}
console.log(`\nToplam km: eski ${tot.o.toFixed(0)}, yeni ${tot.n.toFixed(0)} (${((tot.n / tot.o - 1) * 100).toFixed(1)} %); süre: eski ${tot.to.toFixed(0)} ms, yeni ${tot.tn.toFixed(0)} ms; kötüleşen: ${worse}`);
process.exitCode = worse ? 1 : 0;
