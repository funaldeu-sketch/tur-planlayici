/*
  Bir kullanıcının şifresini sunucudan sıfırlar (e-posta servisi yokken ya da kullanıcı erişemediğinde).
  Yeni geçici şifre yalnız bu terminalde gösterilir; kullanıcının tüm oturumları kapanır.
  Kullanım: node scripts/sifre-sifirla.js kisi@firma.de
  Giriş yaptıktan sonra Konto sayfasında "Passwort ändern" ile kendi şifrenizi koyun.
*/
const crypto = require('crypto');
const { pool, migrate } = require('../server/db');
const auth = require('../server/auth');

(async () => {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  if (!email) { console.error('Kullanım: node scripts/sifre-sifirla.js <e-posta>'); process.exit(2); }
  await migrate();
  const pw = crypto.randomBytes(12).toString('base64url');
  const r = await pool.query('UPDATE users SET pass_hash=$1 WHERE lower(email)=$2 RETURNING id', [auth.hashPassword(pw), email]);
  if (!r.rows[0]) { console.error('Bu e-postayla kullanıcı yok: ' + email); process.exit(1); }
  await pool.query('DELETE FROM sessions WHERE user_id=$1', [r.rows[0].id]);
  await pool.query('DELETE FROM password_resets WHERE user_id=$1', [r.rows[0].id]);
  console.log(`Kullanıcı #${r.rows[0].id} (${email}) için geçici şifre: ${pw}`);
  console.log('Bu şifreyi kimseyle paylaşmayın; girişten sonra Konto → "Passwort ändern" ile değiştirin.');
  await pool.end();
})().catch(e => { console.error(e); process.exit(1); });
