/* Auswertung (analiz ekranı): gün arşivinin adressiz özet katmanından (day_tours, day_customers) hesaplanır.
   Dönem 7 / 30 / 365 gün; her rakam önceki aynı uzunluktaki dönemle karşılaştırılır.
   Start paketinde yalnız 7 gün (uyarılar dahil); diğer paketlerde ve denemede hepsi. */
const express = require('express');
const { pool } = require('./db');
const auth = require('./auth');

const DAY = 864e5;
const iso = t => new Date(t).toISOString().slice(0, 10);
// bugün Almanya saatine göre (sunucu UTC'de çalışır)
const today = () => new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date()) + 'T12:00:00Z').getTime();
const PERIODS = [7, 30, 365];
const r2 = (x, n = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : null);

/* Tur satırlarından KPI'lar */
function kpis(rows) {
  const k = { days: new Set(rows.map(r => r.day)).size, tours: rows.length, stops: 0, kg: 0, km: 0, hours: 0, cost: 0 };
  let cap = 0, capKg = 0;
  rows.forEach(r => { k.stops += r.stops; k.kg += r.kg; k.km += r.km; k.hours += r.hours; k.cost += r.cost; if (r.cap > 0) { cap += r.cap; capKg += r.kg; } });
  return { ...k, kg: Math.round(k.kg), km: Math.round(k.km), hours: r2(k.hours, 1), cost: Math.round(k.cost),
    eurKg: k.kg > 0 ? r2(k.cost / k.kg, 3) : null, kmT: k.kg > 0 ? r2(k.km / (k.kg / 1000), 1) : null,
    kgStop: k.stops > 0 ? Math.round(k.kg / k.stops) : null, stopsTour: k.tours > 0 ? r2(k.stops / k.tours, 1) : null,
    util: cap > 0 ? r2(capKg / cap * 100, 0) : null };
}

/* Gruplama (depo, tur) */
function groupBy(rows, key) {
  const m = new Map(); rows.forEach(r => { const k = r[key] || '–'; if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
  return [...m].map(([name, rs]) => ({ name, ...kpis(rs) })).sort((a, b) => b.cost - a.cost);
}

/* Trend: 7/30 gün günlük, 365 gün haftalık (pazartesi başlangıçlı) */
function trend(rows, from, to, weekly) {
  const key = d => { if (!weekly) return d; const t = new Date(d + 'T12:00:00Z'); const wd = (t.getUTCDay() + 6) % 7; return iso(t.getTime() - wd * DAY); };
  const m = new Map(); rows.forEach(r => { const k = key(r.day); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
  const out = [];
  for (let t = new Date(key(iso(from)) + 'T12:00:00Z').getTime(); t <= to; t += (weekly ? 7 : 1) * DAY) {
    const k = iso(t), rs = m.get(k); if (!rs) continue; const x = kpis(rs);
    out.push({ x: k, eurKg: x.eurKg, kmT: x.kmT, kg: x.kg, tours: x.tours });
  }
  return out;
}

/* Müşteri uyarıları: düzenli olup son 7 günde sipariş vermeyen; hacmi düşen */
function customerAlerts(rows, t0, quiet) {
  const by = new Map();
  rows.forEach(r => { if (!by.has(r.cust)) by.set(r.cust, { cust: r.cust, name: r.name, depot: r.depot, tour: r.tour, orders: [] }); const c = by.get(r.cust); c.orders.push(r); if (r.name) c.name = r.name; });
  const missing = [], falling = [];
  for (const c of by.values()) {
    const ago = o => Math.floor((t0 - new Date(o.day + 'T12:00:00Z').getTime()) / DAY);   // 0 = bugün
    const wk = new Set(c.orders.map(o => Math.floor(ago(o) / 7)).filter(w => w >= 0));
    const last = c.orders.reduce((a, o) => (o.day > a ? o.day : a), '');
    const avgKg = c.orders.reduce((a, o) => a + o.kg, 0) / c.orders.length;
    const prevWeeks = [1, 2, 3, 4].filter(w => wk.has(w)).length;
    if (!quiet && !wk.has(0) && prevWeeks >= 3) { missing.push({ cust: c.cust, name: c.name, depot: c.depot, tour: c.tour, last, avgKg: Math.round(avgKg), weeks: prevWeeks }); continue; }
    const kgIn = (a, b) => c.orders.filter(o => { const d = ago(o); return d >= a && d < b; }).reduce((s, o) => s + o.kg, 0);
    const nIn = (a, b) => c.orders.filter(o => { const d = ago(o); return d >= a && d < b; }).length;
    const now = kgIn(0, 28), before = kgIn(28, 84) / 2;
    if (nIn(28, 84) >= 4 && nIn(0, 28) >= 1 && before > 0 && now <= before * 0.7)
      falling.push({ cust: c.cust, name: c.name, depot: c.depot, tour: c.tour, now: Math.round(now), before: Math.round(before), pct: Math.round((now / before - 1) * 100) });
  }
  missing.sort((a, b) => b.avgKg - a.avgKg); falling.sort((a, b) => (a.now - a.before) - (b.now - b.before));
  return { missing: missing.slice(0, 30), falling: falling.slice(0, 30) };
}

/* Pahalı turlar (hedefin 1,5 katı) ve birleştirme adayları (aynı gün, aynı depo, ikisi de yarıdan az dolu, toplam büyük araca ve en uzun tur süresine sığar) */
function tourAlerts(rows, target, maxH = 8) {
  const expensive = target ? rows.filter(r => r.kg > 0 && r.cost / r.kg > target * 1.5)
    .map(r => ({ day: r.day, depot: r.depot, tour: r.tour, plate: r.plate, kg: Math.round(r.kg), eurKg: r2(r.cost / r.kg, 3) }))
    .sort((a, b) => b.eurKg - a.eurKg || (b.day > a.day ? 1 : b.day < a.day ? -1 : 0)).slice(0, 10) : [];
  const merge = [], byDay = new Map();
  rows.forEach(r => { if (!(r.cap > 0) || r.kg / r.cap >= 0.5) return; const k = r.day + '|' + r.depot; if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(r); });
  for (const rs of byDay.values()) {
    rs.sort((a, b) => a.kg - b.kg); const used = new Set();
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j]; if (used.has(a) || used.has(b)) continue;
      if (a.kg + b.kg <= Math.max(a.cap, b.cap) && a.hours + b.hours <= maxH) { used.add(a); used.add(b);
        merge.push({ day: a.day, depot: a.depot, tours: [a.tour, b.tour], kg: Math.round(a.kg + b.kg), cap: Math.round(Math.max(a.cap, b.cap)), cost: Math.round(Math.min(a.cost, b.cost)) }); }
    }
  }
  merge.sort((a, b) => (b.day > a.day ? 1 : b.day < a.day ? -1 : b.cost - a.cost));
  return { expensive, merge: merge.slice(0, 10) };
}

const num = r => ({ ...r, cap: +r.cap, stops: +r.stops, kg: +r.kg, km: +r.km, hours: +r.hours, cost: +r.cost });

async function analiz(companyId, days, t0 = today()) {
  // yarının planı genelde bugünden yapılır: yarın için arşivde gün varsa dönem yarına kadar uzar
  if (arguments.length < 3) { const n = await pool.query('SELECT 1 FROM day_tours WHERE company_id=$1 AND day=$2 LIMIT 1', [companyId, iso(t0 + DAY)]); if (n.rowCount) t0 += DAY; }
  const to = t0, from = t0 - (days - 1) * DAY, pFrom = from - days * DAY;
  const tq = await pool.query(`SELECT to_char(day,'YYYY-MM-DD') AS day, depot, tour, plate, cap, stops, kg, km, hours, cost FROM day_tours
    WHERE company_id=$1 AND day BETWEEN $2 AND $3`, [companyId, iso(Math.min(pFrom, t0 - 89 * DAY)), iso(to)]);
  const all = tq.rows.map(num);
  const cur = all.filter(r => r.day >= iso(from)), prev = all.filter(r => r.day >= iso(pFrom) && r.day < iso(from));
  // €/kg hedefi: son 90 günün ortalaması (en az 10 gün veri varsa)
  const last90 = all.filter(r => r.day > iso(t0 - 90 * DAY)), k90 = kpis(last90);
  const target = k90.days >= 10 && k90.eurKg ? k90.eurKg : null;
  const cq = await pool.query(`SELECT to_char(day,'YYYY-MM-DD') AS day, cust, name, depot, tour, kg FROM day_customers
    WHERE company_id=$1 AND day BETWEEN $2 AND $3`, [companyId, iso(t0 - 83 * DAY), iso(to)]);
  // firma son 7 günde normalden çok az teslimat yaptıysa (tatil, kapalı hafta) "sipariş vermedi" uyarısı anlamsız: atlanır
  const dIn = (a, b) => new Set(all.filter(r => r.day > iso(t0 - b * DAY) && r.day <= iso(t0 - a * DAY)).map(r => r.day)).size;
  const d0 = dIn(0, 7), dAvg = [1, 2, 3, 4].reduce((s, w) => s + dIn(w * 7, w * 7 + 7), 0) / 4;
  const quiet = d0 < 2 || d0 < dAvg * 0.5;
  const st = await pool.query("SELECT value->>'maxH' AS h FROM company_state WHERE company_id=$1 AND key='tp_settings'", [companyId]);
  const maxH = Math.max(1, +(st.rows[0] && st.rows[0].h) || 8);
  const first = await pool.query(`SELECT to_char(min(day),'YYYY-MM-DD') AS d FROM day_tours WHERE company_id=$1`, [companyId]);
  return {
    days, from: iso(from), to: iso(to), firstDay: first.rows[0].d, target, targetDays: k90.days,
    now: kpis(cur), prev: prev.length ? kpis(prev) : null,
    trend: trend(cur, from, to, days > 60),
    depots: groupBy(cur, 'depot'), tours: groupBy(cur, 'tour').slice(0, 30),
    alerts: { ...customerAlerts(cq.rows.map(r => ({ ...r, kg: +r.kg })), t0, quiet), ...tourAlerts(cur, target, maxH), quiet, maxH },
  };
}

const router = express.Router();
router.get('/api/analiz', auth.requireUser(true), async (req, res, next) => {
  const days = +req.query.tage || 7;
  if (!PERIODS.includes(days)) return res.status(400).json({ error: 'Geçersiz dönem' });
  const plan = (req.user.account && req.user.account.plan) || 'deneme';
  if (plan === 'start' && days > 7) return res.status(403).json({ error: 'Bu dönem Standard paketinde', locked: true });
  try { res.set('Cache-Control', 'no-store').json({ plan, ...(await analiz(req.user.company_id, days)) }); } catch (e) { next(e); }
});

module.exports = { router, analiz, kpis, customerAlerts, tourAlerts };
