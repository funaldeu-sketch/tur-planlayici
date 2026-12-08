/* Gün arşivi (iki katman, bkz. migrations/008_gun_arsivi.sql).
   Planlayıcı plan her değiştiğinde günü yazar: ayrıntı (rapor + durak listeleri) ARSIV_DETAY_GUN,
   adres içermeyen özet (tur ve müşteri bazında kg, km, süre, maliyet) ARSIV_OZET_GUN gün saklanır. */
const express = require('express');
const { pool } = require('./db');
const auth = require('./auth');

const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d; };
const DETAY_GUN = () => num(process.env.ARSIV_DETAY_GUN, 90);
const OZET_GUN = () => num(process.env.ARSIV_OZET_GUN, 730);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TOURS = 1000, MAX_CUST = 20000;

const isoDay = d => d.toISOString().slice(0, 10);
const addDays = (n) => { const d = new Date(); d.setUTCHours(12, 0, 0, 0); d.setUTCDate(d.getUTCDate() + n); return isoDay(d); };
const okDay = s => DAY.test(s) && !isNaN(new Date(s + 'T12:00:00Z')) && isoDay(new Date(s + 'T12:00:00Z')) === s;
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const fin = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n < 1e9 ? n : 0; };

function router(sameApp) {
  const r = express.Router();

  /* Günü yaz: { detail, tours:[{no,depot,tour,plate,cap,stops,kg,km,hours,cost}], customers:[{cust,name,depot,tour,kg}] } */
  r.put('/api/gun/:day', sameApp, auth.requireUser(true), async (req, res, next) => {
    const day = req.params.day, b = req.body || {};
    if (!okDay(day)) return res.status(400).json({ error: 'Geçersiz tarih' });
    // yalnız ayrıntısı saklanan aralık ve yakın gelecek (yarının planı vb.)
    if (day < addDays(-DETAY_GUN()) || day > addDays(60)) return res.status(400).json({ error: 'Bu tarih arşivlenemez' });
    const tours = Array.isArray(b.tours) ? b.tours : null, custs = Array.isArray(b.customers) ? b.customers : null;
    if (!b.detail || typeof b.detail !== 'object' || Array.isArray(b.detail) || !tours || !custs || tours.length > MAX_TOURS || custs.length > MAX_CUST)
      return res.status(400).json({ error: 'Geçersiz veri' });
    const T = tours.map((t, i) => ({ no: i + 1, depot: str(t.depot, 80), tour: str(t.tour, 120), plate: str(t.plate, 40), cap: fin(t.cap),
      stops: Math.round(fin(t.stops)), kg: fin(t.kg), km: fin(t.km), hours: fin(t.hours), cost: fin(t.cost) }));
    const C = new Map();
    custs.forEach(c => { const k = str(c.cust, 120).trim(); if (!k) return; const o = C.get(k); if (o) o.kg += fin(c.kg);
      else C.set(k, { cust: k, name: str(c.name, 160), depot: str(c.depot, 80), tour: str(c.tour, 120), kg: fin(c.kg) }); });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const cid = req.user.company_id;
      await client.query(`INSERT INTO day_detail (company_id, day, data, updated_at, updated_by) VALUES ($1,$2,$3,now(),$4)
        ON CONFLICT (company_id, day) DO UPDATE SET data=EXCLUDED.data, updated_at=now(), updated_by=EXCLUDED.updated_by`, [cid, day, JSON.stringify(b.detail), req.user.id]);
      await client.query('DELETE FROM day_tours WHERE company_id=$1 AND day=$2', [cid, day]);
      await client.query('DELETE FROM day_customers WHERE company_id=$1 AND day=$2', [cid, day]);
      if (T.length) await client.query(`INSERT INTO day_tours (company_id, day, no, depot, tour, plate, cap, stops, kg, km, hours, cost)
        SELECT $1, $2, x.* FROM jsonb_to_recordset($3) AS x(no int, depot text, tour text, plate text, cap real, stops int, kg real, km real, hours real, cost real)`, [cid, day, JSON.stringify(T)]);
      if (C.size) await client.query(`INSERT INTO day_customers (company_id, day, cust, name, depot, tour, kg)
        SELECT $1, $2, x.* FROM jsonb_to_recordset($3) AS x(cust text, name text, depot text, tour text, kg real)`, [cid, day, JSON.stringify([...C.values()])]);
      await client.query('COMMIT');
      res.json({ ok: true });
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); next(e); } finally { client.release(); }
  });

  /* Arşivdeki günler: özet rakamlar + ayrıntı var mı */
  r.get('/api/gunler', auth.requireUser(true), async (req, res, next) => {
    try {
      const q = await pool.query(`SELECT to_char(d.day,'YYYY-MM-DD') AS day, count(t.no)::int AS tours, coalesce(sum(t.stops),0)::int AS stops,
          coalesce(sum(t.kg),0)::float AS kg, coalesce(sum(t.km),0)::float AS km, coalesce(sum(t.cost),0)::float AS cost, bool_or(x.day IS NOT NULL) AS detail
        FROM (SELECT DISTINCT day FROM day_tours WHERE company_id=$1 UNION SELECT day FROM day_detail WHERE company_id=$1) d
        LEFT JOIN day_tours t ON t.company_id=$1 AND t.day=d.day
        LEFT JOIN day_detail x ON x.company_id=$1 AND x.day=d.day
        GROUP BY d.day ORDER BY d.day DESC LIMIT 800`, [req.user.company_id]);
      res.set('Cache-Control', 'no-store').json({ days: q.rows.map(r => ({ ...r, detail: !!r.detail })), detailDays: DETAY_GUN(), summaryDays: OZET_GUN() });
    } catch (e) { next(e); }
  });

  /* Bir günün ayrıntısı */
  r.get('/api/gun/:day', auth.requireUser(true), async (req, res, next) => {
    if (!okDay(req.params.day)) return res.status(400).json({ error: 'Geçersiz tarih' });
    try {
      const q = await pool.query('SELECT data, updated_at FROM day_detail WHERE company_id=$1 AND day=$2', [req.user.company_id, req.params.day]);
      if (!q.rows.length) return res.status(404).json({ error: 'Bu gün için ayrıntı yok' });
      res.set('Cache-Control', 'no-store').json({ day: req.params.day, data: q.rows[0].data, updatedAt: q.rows[0].updated_at });
    } catch (e) { next(e); }
  });

  return r;
}

async function cleanup() {
  const a = await pool.query('DELETE FROM day_detail WHERE day < $1', [addDays(-DETAY_GUN())]);
  const b = await pool.query('DELETE FROM day_tours WHERE day < $1', [addDays(-OZET_GUN())]);
  const c = await pool.query('DELETE FROM day_customers WHERE day < $1', [addDays(-OZET_GUN())]);
  if (a.rowCount || b.rowCount || c.rowCount) console.log('Arşiv temizliği:', a.rowCount, 'gün ayrıntısı,', b.rowCount + c.rowCount, 'özet satırı silindi');
}
function startCleanup() {
  console.log(`Gün arşivi: ayrıntı ${DETAY_GUN()} gün, özet ${OZET_GUN()} gün saklanır.`);
  const run = () => cleanup().catch(e => console.error('Arşiv temizliği:', e.message));
  run(); setInterval(run, 6 * 3600e3).unref();
}

/* Veri dışa aktarma için firmanın arşivi */
async function exportFor(companyId) {
  const [d, t, c] = await Promise.all([
    pool.query(`SELECT to_char(day,'YYYY-MM-DD') AS day, data FROM day_detail WHERE company_id=$1 ORDER BY day`, [companyId]),
    pool.query(`SELECT to_char(day,'YYYY-MM-DD') AS day, no, depot, tour, plate, cap, stops, kg, km, hours, cost FROM day_tours WHERE company_id=$1 ORDER BY day, no`, [companyId]),
    pool.query(`SELECT to_char(day,'YYYY-MM-DD') AS day, cust, name, depot, tour, kg FROM day_customers WHERE company_id=$1 ORDER BY day, cust`, [companyId]),
  ]);
  return { days: d.rows, tours: t.rows, customers: c.rows };
}

module.exports = { router, cleanup, startCleanup, exportFor, DETAY_GUN, OZET_GUN };
