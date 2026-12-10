const test = require('node:test');
const assert = require('node:assert');
const Core = require('../public/app/core.js');

/* Deneme günü: sabit tohumla Köln çevresinde kümeler, her küme bir ERP turu. Mesafe kuş uçuşu × 1,3, süre km / 55 km/sa. */
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
function day(seed, n) {
  const r = rng(seed), depot = { lat: 50.988, lng: 6.887 };
  const centers = Array.from({ length: 2 + Math.floor(r() * 4) }, (_, i) => ({ lat: 50.6 + r() * 1.1, lng: 6.2 + r() * 1.6, tur: 'T' + (i + 1) }));
  const stops = Array.from({ length: n }, () => { const c = centers[Math.floor(r() * centers.length)], big = r() < 0.12;
    const s = { lat: c.lat + (r() - 0.5) * 0.25, lng: c.lng + (r() - 0.5) * 0.35, kg: Math.round(big ? 300 + r() * 400 : 20 + r() * 150), tur: c.tur, turs: [c.tur], first: false, fixed: false };
    r(); return s; });   // scripts/cozucu-kiyas.js ile aynı günler (orada bu çekiliş not için)
  const nv = Math.max(3, Math.ceil(stops.reduce((a, s) => a + s.kg, 0) / 900) + 1);
  const pts = [depot, ...stops], D = pts.map(a => pts.map(b => Core.hav(a, b) * 1.3)), T = D.map(x => x.map(v => v / 55));
  return { pts, D, T, kg: pts.map((p, i) => i ? p.kg : 0), first: pts.map(() => false), svcH: pts.map((p, i) => i ? 0.3 : 0),
    veh: [{ cap: 3000, drivers: [] }, ...Array.from({ length: nv }, () => ({ cap: 1100, drivers: [] }))], maxH: 8, maxHFar: 10, groups: new Map(), bigPen: 50, bigTh: 2800, departH: 7, openH: 7 };
}
const km = rs => rs.reduce((a, r) => a + r.km, 0);
const all = (x, rs) => rs.flatMap(r => r.stops).sort((a, b) => a - b).join() === x.pts.slice(1).map((p, i) => i + 1).join();

test('çözücü: serbest mod ERP turlarından başlayan plandan kötü değil (çoklu başlangıç + takas)', () => {
  for (const [seed, n] of [[1, 19], [4, 25], [31, 25], [36, 25]]) {   // eski çözücü bu günlerde korumalı plandan kötüydü
    const x = day(seed, n);
    const free = Core.solve({ ...x, mode: 'auto', fix: 60, tourPen: 0 }), kept = Core.solve({ ...x, mode: 'auto', fix: 60, tourPen: 40 });
    assert.ok(all(x, free), 'her durak bir kez');
    assert.ok(free.length <= kept.length, `tur sayısı ${seed}`);
    assert.ok(km(free) <= km(kept) + 0.5, `km ${seed}: serbest ${km(free).toFixed(0)} > korumalı ${km(kept).toFixed(0)}`);
    for (const r of free) { assert.ok(r.kg <= x.veh[r.v].cap + 1e-6, 'kapasite'); assert.ok(r.h <= 8 + 1e-6, 'süre'); }
  }
});

test('çözücü: takas, dolu araçta yer açarak tek taşımanın yapamadığını yapar', () => {
  // A kümesi (depodan kuzey) ve B kümesi (doğu); H ağır müşteri B'nin yanında ama başlangıçta A ile aynı ERP turunda.
  // 1100 kg'lık iki araç: H'nin B turuna geçmesi için B'den iki küçük durağın A'ya geçmesi gerekir.
  const depot = { lat: 50.9, lng: 6.9 }, P = (lat, lng, kg, tur) => ({ lat, lng, kg, tur, turs: [tur], first: false, fixed: false });
  const stops = [P(51.4, 6.9, 250, 'A'), P(51.42, 6.92, 200, 'A'), P(51.38, 6.88, 220, 'A'), P(51.2, 7.5, 600, 'A'),
    P(51.22, 7.52, 300, 'B'), P(51.18, 7.48, 300, 'B'), P(51.21, 7.46, 150, 'B'), P(51.3, 7.2, 80, 'B'), P(51.31, 7.18, 80, 'B')];
  const pts = [depot, ...stops], D = pts.map(a => pts.map(b => Core.hav(a, b) * 1.3)), T = D.map(x => x.map(v => v / 55));
  const x = { pts, D, T, kg: pts.map((p, i) => i ? p.kg : 0), first: pts.map(() => false), svcH: pts.map((p, i) => i ? 0.3 : 0),
    veh: [{ cap: 1100, drivers: [] }, { cap: 1100, drivers: [] }], maxH: 8, groups: new Map(), bigPen: 0, departH: 7, openH: 7 };
  const rs = Core.solve({ ...x, mode: 'auto', fix: 60, tourPen: 0 });
  assert.strictEqual(rs.length, 2); assert.ok(all(x, rs));
  for (const r of rs) assert.ok(r.kg <= 1100 + 1e-6, 'kapasite ' + r.kg);
  const tourOf = i => rs.findIndex(r => r.stops.includes(i));
  assert.strictEqual(tourOf(4), tourOf(5), 'ağır müşteri B kümesiyle aynı turda');
});

test('çözücü: ERP turlarını koru seçeneğinde sığan ERP turu bölünmez', () => {
  for (const [seed, n] of [[1, 15], [2, 19], [3, 25]]) {
    const x = day(seed, n), rs = Core.solve({ ...x, mode: 'auto', fix: 60, tourPen: 40 });
    const by = {}; x.pts.forEach((p, i) => { if (i) (by[p.tur] = by[p.tur] || []).push(i); });
    for (const [t, ids] of Object.entries(by)) { const w = ids.reduce((a, i) => a + x.kg[i], 0); if (w > 1100) continue;
      assert.strictEqual(new Set(ids.map(i => rs.findIndex(r => r.stops.includes(i)))).size, 1, `ERP turu ${t} bölündü (${seed})`); }
  }
});

test('çözücü: 120 durak 5 saniyenin altında', () => {
  const x = day(12, 120), t = Date.now(); const rs = Core.solve({ ...x, mode: 'auto', fix: 60, tourPen: 0 });
  assert.ok(Date.now() - t < 5000, (Date.now() - t) + ' ms'); assert.ok(all(x, rs));
});

test('not: boşluklu tireli saat aralığı ve "haber edil…" okunur', () => {
  let r = Core.parseNote('11.30 - 12.00 arasi varmasi isteniliyor'); assert.strictEqual(r.open, 11.5); assert.strictEqual(r.deadline, 12);
  r = Core.parseNote('Lieferung 8 - 10 Uhr'); assert.strictEqual(r.open, 8); assert.strictEqual(r.deadline, 10);
  assert.ok(Core.parseNote('haber edilebilirse').call); assert.ok(Core.parseNote('bitte vorher anrufen').call);
  r = Core.parseNote('Kasse - bar zahlen'); assert.strictEqual(r.open, null); assert.strictEqual(r.call, false);
});

test('not: mola ve olumsuz saatler teslim penceresi sayılmaz', () => {
  for (const t of ['Mittagspause 12 - 13 Uhr', 'nicht 12-13 Uhr', 'öğle arası 12-13', '12-13 arası değil', 'Mittags geschlossen 12-14']) {
    const r = Core.parseNote(t); assert.strictEqual(r.open, null, t); assert.strictEqual(r.deadline, null, t); assert.ok(r.other.length, t);
  }
  let r = Core.parseNote('keine Lieferung vor 9 Uhr'); assert.strictEqual(r.open, 9); assert.strictEqual(r.deadline, null);
  r = Core.parseNote("9'dan önce gelmeyin"); assert.strictEqual(r.open, 9); assert.strictEqual(r.deadline, null);
  r = Core.parseNote('nicht nach 14 Uhr'); assert.strictEqual(r.deadline, 14); assert.strictEqual(r.open, null);
  r = Core.parseNote('Mittag geschlossen, bis 11 Uhr'); assert.strictEqual(r.deadline, 11);
});

test('çözücü: budgetMs süre sınırı uygulanır', () => {
  const x = day(12, 150), t = Date.now(); const rs = Core.solve({ ...x, mode: 'auto', fix: 60, tourPen: 0, budgetMs: 300 });
  assert.ok(Date.now() - t < 2500, (Date.now() - t) + ' ms'); assert.ok(all(x, rs));
});

test('esnek saat: nottan gelen saat ±30 dk serbest, ötesi en fazla ~20 km ceza; firma kuralı kesin', () => {
  const soft = { open: 11.5, deadline: 12, openSoft: true, twSoft: true }, hard = { open: 11.5, deadline: 12 };
  assert.deepStrictEqual(Core.twStep(soft, 11.1, 7), [11.1, 0]);                 // 20 dk erken: beklemez
  assert.strictEqual(Core.twStep(soft, 12.4, 7)[1], 0);                          // 24 dk geç: serbest
  assert.ok(Math.abs(Core.twStep(soft, 15, 7)[1] * 500 - 20) < 1e-9);             // 3 saat geç: tam 20 km
  assert.strictEqual(Core.twStep(hard, 12.5, 7)[1], 0.5);                         // kesin saat: saat başına 500 km
  assert.deepStrictEqual(Core.twStep({ ...soft, open: 11.25, openHard: 11 }, 10.5, 7)[0], 11);   // firma kuralı 11:00 + not 11:15: en erken 11:00
  assert.strictEqual(Core.twMiss(soft, 12.4), 0); assert.ok(Core.twMiss(soft, 12.6) > 0); assert.ok(Core.twMiss(hard, 12.1) > 0);
});

test('çözücü: küçük araç geç çıkışı (smallDepH) saat penceresinde hesaba katılır', () => {
  // X yakın (0,5 sa), Y uzak (1 sa) ve en geç 9:15 (kesin). 07:00 çıkışta iki sıra da yetişir; 08:00 çıkışta Y önce gidilmeli.
  const pts = [{ lat: 0, lng: 0 }, { lat: 0, lng: 0.2 }, { lat: 0, lng: 0.5, deadline: 9.25 }];
  const T = [[0, 0.5, 1], [0.5, 0, 0.6], [1, 0.6, 0]], D = T.map(r => r.map(x => x * 55));
  const veh = [{ cap: 1100, drivers: ['A'] }, { cap: 3000, drivers: ['B'] }];
  const base = { pts, D, T, kg: [0, 100, 100], first: [false, false, false], svcH: [0, 0.3, 0.3], veh, maxH: 8, mode: 'auto', fix: 60, tourPen: 0, bigTh: 2800, departH: 7, openH: 7 };
  const r = Core.solve({ ...base, smallDepH: 1 });
  assert.strictEqual(r.length, 1); assert.deepStrictEqual(r[0].stops, [2, 1]);
});

test('sıra kilidi: kilitli durak yerinde kalır, diğerleri sıralanır', () => {
  // depo 0; 1..4 doğu yönünde bir hat; 4 kilitli olarak 1. sırada
  const pts = [{ lat: 0, lng: 0 }, ...[1, 2, 3, 4].map(i => ({ lat: 0, lng: i * 0.1 }))];
  const D = pts.map(a => pts.map(b => Core.hav(a, b))), T = D.map(r => r.map(x => x / 50));
  const R = { stops: [4, 3, 1, 2], lock: [4], dep: 7 };
  Core.resequence({ routes: [R], pts, T, D, svcH: [0, 0.1, 0.1, 0.1, 0.1], openH: 7 });
  assert.strictEqual(R.stops[0], 4); assert.deepStrictEqual(R.stops.slice(1).sort(), [1, 2, 3]);
  const R2 = { stops: [3, 1, 4, 2], dep: 7 }; Core.resequence({ routes: [R2], pts, T, D, svcH: [0, 0.1, 0.1, 0.1, 0.1], openH: 7 });
  assert.notStrictEqual(R2.stops.join(), '3,1,4,2');
});

test('kapasite: süre çok kısa olsa da araç kapasitesi (%5 tolerans) aşılmaz', () => {
  for (const mode of [['auto', 60, 0], ['auto', 25, 40], ['mix', 25, 40], ['crm', 25, 0]]) {
    const x = day(12, 120); x.pts.forEach((p, i) => { if (i) { if (!x.groups.has(p.tur)) x.groups.set(p.tur, []); x.groups.get(p.tur).push(i); } });
    const rs = Core.solve({ ...x, mode: mode[0], fix: mode[1], tourPen: mode[2], budgetMs: 30 });
    for (const r of rs) if (r.v >= 0 && !r.fixed) assert.ok(r.kg <= x.veh[r.v].cap * 1.05 + 1e-6, `${mode}: ${r.kg} kg > ${x.veh[r.v].cap}`);
    assert.ok(all(x, rs), 'tüm duraklar planda');
  }
});

test('not: yalın saat ("14.30") o saat istenir, esnek ±30 dk', () => {
  let r = Core.parseNote('14.30'); assert.strictEqual(r.open, 14.5); assert.strictEqual(r.deadline, 14.5); assert.deepStrictEqual(r.info, ['14:30 civarı']);
  r = Core.parseNote('14:30 Uhr'); assert.strictEqual(r.open, 14.5);
  r = Core.parseNote('Kasse 12.50 €'); assert.strictEqual(r.open, null);
  r = Core.parseNote('40 Tane Kelle.'); assert.strictEqual(r.open, null);
});

test('uzak tur: depoya yakın (50 km içi) müşteri uzak tura eklenmez', () => {
  // depo Köln; uzak: Würzburg yönü 2 durak (~230 km); yakın: Köln içi 3 durak; orta: Wuppertal yönü 2 durak
  const dep = { lat: 50.94, lng: 6.96 }, P = [[49.79, 9.95], [49.74, 10.16], [50.87, 7.08], [50.86, 7.10], [50.88, 7.07], [51.26, 7.15], [51.18, 7.19]];   // yakın: Köln-Porz (Würzburg dönüş yolu üstünde)
  const pts = [dep, ...P.map(([lat, lng]) => ({ lat, lng }))];
  pts.forEach((p, i) => { if (i) { const km = Core.hav(dep, p); p.far = km > 180; p.near = km < 50; } });
  const D = pts.map(a => pts.map(b => Core.hav(a, b) * 1.3)), T = D.map(r => r.map(x => x / 90));
  const veh = [1100, 3000].map((cap, i) => ({ cap, drivers: ['D' + i] }));
  for (const [mode, fix, tp] of [['auto', 60, 0], ['auto', 25, 0], ['mix', 60, 40]]) {
    const groups = new Map([['FERN', [1, 2]], ['KOELN', [3, 4, 5]], ['WUP', [6, 7]]]);
    pts.forEach((p, i) => { if (i) p.tur = i <= 2 ? 'FERN' : i <= 5 ? 'KOELN' : 'WUP'; p.turs = [p.tur]; });
    const rs = Core.solve({ pts, D, T, kg: pts.map((p, i) => i ? 100 : 0), first: pts.map(() => false), svcH: pts.map((p, i) => i ? 0.1 : 0), veh, groups, maxH: 8, maxHFar: 10, mode, fix, tourPen: tp, bigTh: 2800, bigPen: 50, departH: 7, openH: 7 });
    for (const r of rs) if (r.stops.some(i => pts[i].far)) assert.ok(!r.stops.some(i => pts[i].near), `${mode}/${fix}: yakın durak uzak turda: ${r.stops}`);
    assert.strictEqual(rs.flatMap(r => r.stops).length, 7);
  }
});

test('not: 5 dilde saat okunur (DE, NL/Flaman, FR, EN, TR); sayı/fiyat saat sayılmaz', () => {
  const eq = (t, open, dl) => { const r = Core.parseNote(t); assert.strictEqual(r.open, open, t + ' open'); assert.strictEqual(r.deadline, dl, t + ' deadline'); };
  // aralık
  for (const t of ['zwischen 10 und 12 Uhr', 'tussen 10 en 12 uur', 'entre 10h et 12h', 'de 10h à 12h', 'between 10 and 12', '10-12 arası', 'van 10 tot 12 uur']) eq(t, 10, 12);
  // en erken
  for (const t of ['ab 14 Uhr', 'vanaf 14 uur', 'na 14.00 uur', 'à partir de 14h', 'après 14h', 'after 2 pm', "14'den sonra"]) eq(t, 14, null);
  // en geç
  for (const t of ['bis 10 Uhr', 'uiterlijk om 10 uur', 'vóór 10 uur', 'avant 10h', 'au plus tard à 10h', 'before 10 am', 'by 10', 'en geç 10', "10'a kadar"]) eq(t, null, 10);
  // olumsuz = en erken / en geç
  for (const t of ['nicht vor 9 Uhr', 'niet voor 9 uur', 'ne pas livrer avant 9h', 'not before 9', "9'dan önce gelmeyin"]) eq(t, 9, null);
  eq('no delivery after 15:00', null, 15); eq('niet na 15 uur', null, 15);
  // mola / kapalı pencere sayılmaz
  for (const t of ['middagpauze 12-13', 'lunchpauze 12 - 13 uur', 'gesloten 12-13', 'pause de midi 12h-14h', 'fermé 12h-14h', 'lunch break 12-13', 'closed 12-13', 'Mittagspause 12-13 Uhr']) { eq(t, null, null); assert.ok(Core.parseNote(t).other.length, t); }
  // sabah / öğleden sonra
  for (const t of ["'s ochtends", 'le matin', 'morning delivery', 'vormittags', 'sabah']) eq(t, null, 12);
  for (const t of ["'s middags", "l'après-midi", 'afternoon only', 'nachmittags', 'öğleden sonra']) eq(t, 12, null);
  // önceden arama
  for (const t of ['vooraf bellen', 'eerst bellen aub', 'appeler avant', 'call ahead', 'bitte vorher anrufen', 'gelmeden önce arayın']) assert.ok(Core.parseNote(t).call, t);
  // yalın saat = o saat ±30 dk
  for (const t of ['14.30 uur', '14h30', '2:30 pm', 'à 14h30']) eq(t, 14.5, 14.5);
  // saat değil
  // tarih saat değil
  for (const t of ['22.12.', 'uiterlijk 20.12.', 'bis 12.12.', 'Urlaub bis 15.01.', 'nach 10.12.', 'Lieferung am 20.12.2026']) eq(t, null, null);
  eq('Am 22.12. ab 14 Uhr', 14, null);
  for (const t of ['voor 10 dozen', 'na 10 stuks', 'by 10 boxes', 'Kasse 12.50 €', 'prijs 12.50', '40 Tane Kelle.', 'am Tor 3 klingeln']) eq(t, null, null);
});

test('çözücü: Kısa turlar boşta araç/şoför kaldıkça turları böler, iyileştirme bölünen turları yeniden birleştirmez', () => {
  const x = day(3, 25), n = x.pts.length - 1, base = { pts: x.pts, D: x.D, T: x.T, kg: x.kg, first: x.first, svcH: x.svcH, maxH: 8, mode: 'auto', tourPen: 0, departH: 7, openH: 7 };
  const veh = n => Array.from({ length: n }, (_, i) => ({ cap: i ? 1100 : 3000, drivers: [] }));
  const az = Core.solve({ ...base, veh: veh(7), fix: 60 }), kisa = Core.solve({ ...base, veh: veh(7), fix: 5 });
  assert.ok(kisa.length > az.length, `kısa ${kisa.length} tur, az araç ${az.length} tur`); assert.strictEqual(kisa.length, 7, 'boşta araç kalmamalı');
  assert.ok(kisa.every(r => r.h <= 8 + 1e-6));
  assert.strictEqual(kisa.flatMap(r => r.stops).length, n);
  assert.ok(Core.solve({ ...base, veh: veh(3), fix: 5 }).length <= 3, 'araç sayısını aşmaz');
});

test('çözücü: araç sınıfına göre yol çarpanı (tf) ve durak farkı (sd) tur süresine girer', () => {
  const x = day(2, 19), n = x.pts.length - 1, base = { pts: x.pts, D: x.D, T: x.T, kg: x.kg, first: x.first, svcH: x.svcH, maxH: 8, mode: 'auto', tourPen: 0, departH: 7, openH: 7, fix: 60 };
  const veh = [{ cap: 3000, tf: 1.4, sd: 0, drivers: [] }, { cap: 1100, tf: 1.23, sd: -4 / 60, drivers: [] }, { cap: 1100, tf: 1.23, sd: -4 / 60, drivers: [] }, { cap: 1100, tf: 1.23, sd: -4 / 60, drivers: [] }];
  const rs = Core.solve({ ...base, veh });
  assert.strictEqual(rs.flatMap(r => r.stops).length, n);
  for (const r of rs) { const v = veh[r.v], s = [0, ...r.stops, 0]; let drv = 0; for (let i = 1; i < s.length; i++) drv += x.T[s[i - 1]][s[i]];
    const want = drv * v.tf + r.stops.reduce((a, i) => a + x.svcH[i] + v.sd, 0);
    assert.ok(Math.abs(r.h - want) < 1e-6, `tur süresi araç sınıfıyla: ${r.h} / ${want}`); assert.ok(r.h <= 8 + 1e-6); }
  // çarpan yokken eski davranış: tf/sd verilmeyen araç 1 / 0 sayılır
  const r0 = Core.solve({ ...base, veh: veh.map(v => ({ cap: v.cap, drivers: [] })) });
  for (const r of r0) { const s = [0, ...r.stops, 0]; let drv = 0; for (let i = 1; i < s.length; i++) drv += x.T[s[i - 1]][s[i]];
    assert.ok(Math.abs(r.h - (drv + r.stops.reduce((a, i) => a + x.svcH[i], 0))) < 1e-6); }
});
