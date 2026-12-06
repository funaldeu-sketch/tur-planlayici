/*
  Bir kullanıcı için Türkçe arayüzü açar ya da kapatır (yalnız sunucudan; varsayılan kapalı, müşteriler hep Almanca görür).
  Kullanım:
    node scripts/turkce-arayuz.js kisi@firma.de ac
    node scripts/turkce-arayuz.js kisi@firma.de kapat
*/
const { pool, migrate } = require('../server/db');

(async () => {
  const [email, cmd] = process.argv.slice(2);
  if (!email || !['ac', 'kapat'].includes(cmd)) { console.error('Kullanım: node scripts/turkce-arayuz.js <e-posta> <ac|kapat>'); process.exit(2); }
  await migrate();
  const r = await pool.query('UPDATE users SET ui_tr=$1 WHERE lower(email)=lower($2) RETURNING id, email, ui_tr', [cmd === 'ac', email]);
  if (!r.rows[0]) { console.error('Bu e-postayla kullanıcı yok: ' + email); process.exit(1); }
  console.log(`Kullanıcı #${r.rows[0].id} (${r.rows[0].email}): Türkçe arayüz ${r.rows[0].ui_tr ? 'AÇIK' : 'kapalı'}`);
  await pool.end();
})().catch(e => { console.error(e); process.exit(1); });
