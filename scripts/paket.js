/*
  Bir firmanın paketini elle değiştirir (online ödeme açılana kadar ya da pilot müşteriler için).
  Kullanım:
    node scripts/paket.js kisi@firma.de pilot          süresiz pilot
    node scripts/paket.js kisi@firma.de start|standard|pro
    node scripts/paket.js kisi@firma.de deneme 14       denemeyi bugünden 14 gün uzatır
*/
const { pool, migrate } = require('../server/db');
const PLANS = ['pilot', 'start', 'standard', 'pro', 'deneme'];

(async () => {
  const [email, plan, gun] = process.argv.slice(2);
  if (!email || !PLANS.includes(plan)) { console.error('Kullanım: node scripts/paket.js <e-posta> <' + PLANS.join('|') + '> [gün]'); process.exit(2); }
  await migrate();
  const days = plan === 'deneme' ? Number(gun || 14) : null;
  if (plan === 'deneme' && !(days > 0 && days <= 365)) { console.error('Gün 1-365 olmalı'); process.exit(2); }
  const r = await pool.query(
    `UPDATE companies SET plan=$1, trial_ends = CASE WHEN $2::int IS NULL THEN trial_ends ELSE now() + make_interval(days => $2::int) END
      WHERE id = (SELECT company_id FROM users WHERE lower(email)=lower($3)) RETURNING id, name, plan, trial_ends`, [plan, days, email]);
  if (!r.rows[0]) { console.error('Bu e-postayla kullanıcı yok: ' + email); process.exit(1); }
  const c = r.rows[0];
  console.log(`Firma #${c.id} (${c.name}): paket ${c.plan}` + (c.plan === 'deneme' ? `, deneme bitişi ${c.trial_ends.toISOString().slice(0, 10)}` : ''));
  await pool.end();
})().catch(e => { console.error(e); process.exit(1); });
