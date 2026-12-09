/* Deneme süresi ve abonelik durumu.
   - Yeni kayıt: plan 'deneme', DENEME_GUN gün (varsayılan 14).
   - Süre bitince rota, adres ve Hanware servisleri 402 döner; veriler, ayarlar, dışa aktarma ve hesap silme açık kalır.
   - Süresi dolan deneme firmaları DENEME_SILME_GUN gün (varsayılan 30) sonra tüm verileriyle silinir. */
const { pool } = require('./db');

/* Boş ya da geçersiz değer varsayılana düşer; değer sınırlara çekilir (boş bir .env satırı hesapları hemen sildirmesin) */
const num = (v, d, min, max) => { const s = String(v ?? '').trim(); const n = s === '' ? NaN : Number(s); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d; };
const GUN = () => num(process.env.DENEME_GUN, 14, 1, 90);
const DOGRULAMA_SILME_GUN = () => num(process.env.DOGRULAMA_SILME_GUN, 7, 1, 90);
const SILME_GUN = () => num(process.env.DENEME_SILME_GUN, 30, 7, 365);
const DAY = 864e5;

function trialEnd(now = Date.now()) { return new Date(now + GUN() * DAY); }

/* companies satırından (plan, trial_ends) arayüze gidecek durum */
function status(plan, trialEnds, now = Date.now()) {
  plan = plan || 'deneme';
  if (plan !== 'deneme') return { plan, active: true };
  const end = trialEnds ? new Date(trialEnds).getTime() : 0;
  const left = end - now;
  return {
    plan, active: left > 0, trialEnds: end ? new Date(end).toISOString() : null,
    daysLeft: Math.max(0, Math.ceil(left / DAY)),
    deleteAt: end ? new Date(end + SILME_GUN() * DAY).toISOString() : null,
  };
}

const EXPIRED = 'Testphase abgelaufen. Bitte wählen Sie ein Paket, um weiter zu planen.';
function requireActive(req, res, next) {
  if (req.user && req.user.account && !req.user.account.active) return res.status(402).json({ error: EXPIRED, expired: true });
  next();
}

async function cleanup() {
  const r = await pool.query(
    `DELETE FROM companies WHERE plan = 'deneme' AND trial_ends IS NOT NULL AND trial_ends < now() - make_interval(days => $1::int)`, [Math.floor(SILME_GUN())]);
  if (r.rowCount) console.log('Süresi dolan deneme hesapları silindi:', r.rowCount);
  // e-postası hiç doğrulanmamış firmalar (tüm kullanıcıları doğrulanmamış, kayıt DOGRULAMA_SILME_GUN günden eski)
  const v = await pool.query(
    `DELETE FROM companies c WHERE c.created_at < now() - make_interval(days => $1::int)
       AND EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id)
       AND NOT EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id AND u.email_verified_at IS NOT NULL)`, [DOGRULAMA_SILME_GUN()]);
  if (v.rowCount) console.log('E-postası doğrulanmayan hesaplar silindi:', v.rowCount);
  await pool.query('DELETE FROM email_verifications WHERE expires_at < now()');
}
function startCleanup() {
  console.log(`Deneme süresi: ${GUN()} gün; süresi dolan deneme ${SILME_GUN()} gün, doğrulanmayan hesap ${DOGRULAMA_SILME_GUN()} gün sonra silinir.`);
  const run = () => cleanup().catch(e => console.error('Deneme temizliği:', e.message));
  run(); setInterval(run, 6 * 3600e3).unref();
}

module.exports = { num, trialEnd, status, requireActive, cleanup, startCleanup, EXPIRED };
