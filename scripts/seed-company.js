/*
  Bir firmayı hazır profille oluşturur ya da profilini günceller (ör. mevcut müşterinin ayarlarını taşımak için).
  Kullanım:
    node scripts/seed-company.js --profile private/firma.json --name "Firma GmbH" --email kisi@firma.de [--password ...]
  Şifre verilmezse rastgele bir şifre üretilip ekrana yazılır (yalnız yeni kullanıcıda).
  Bu betikle açılan firmalar 'pilot' paketindedir (deneme süresi yok). Paket değiştirmek için: scripts/paket.js
  Profil dosyaları müşteri verisi içerebilir: private/ klasöründe tutulur, depoya eklenmez.
*/
const fs = require('fs');
const crypto = require('crypto');
const { pool, migrate } = require('../server/db');
const { hashPassword } = require('../server/auth');

const arg = n => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };

(async () => {
  const file = arg('profile'), name = arg('name'), email = (arg('email') || '').toLowerCase();
  if (!file || !name || !email) { console.error('Eksik: --profile, --name, --email'); process.exit(2); }
  const profile = JSON.parse(fs.readFileSync(file, 'utf8'));
  await migrate();
  const u = await pool.query('SELECT u.id, u.company_id FROM users u WHERE lower(u.email)=$1', [email]);
  if (u.rows[0]) {
    await pool.query('UPDATE companies SET name=$1, profile=$2 WHERE id=$3', [name, profile, u.rows[0].company_id]);
    console.log(`Güncellendi: firma #${u.rows[0].company_id} (${name}), kullanıcı ${email}`);
  } else {
    const pw = arg('password') || crypto.randomBytes(9).toString('base64url');
    const c = await pool.query('INSERT INTO companies (name, profile, plan) VALUES ($1,$2,$3) RETURNING id', [name, profile, 'pilot']);
    await pool.query('INSERT INTO users (company_id, email, pass_hash, role, email_verified_at) VALUES ($1,$2,$3,$4,now())', [c.rows[0].id, email, hashPassword(pw), 'owner']);
    console.log(`Oluşturuldu: firma #${c.rows[0].id} (${name}), kullanıcı ${email}` + (arg('password') ? '' : `, şifre: ${pw}`));
  }
  await pool.end();
})().catch(e => { console.error(e); process.exit(1); });
