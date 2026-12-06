// Türkçe metinleri doğrulayan e2e testleri için: test kullanıcısında Türkçe arayüzü veritabanından açar
// (uygulamada dil seçici yok; üretimde bunu yalnız scripts/turkce-arayuz.js yapar).
const { Pool } = require('pg');
module.exports = async function turkce(email) {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgres://tur:tur@localhost/tur_planlayici' });
  try { const r = await pool.query('UPDATE users SET ui_tr=true WHERE lower(email)=lower($1)', [email]); if (!r.rowCount) throw new Error('kullanıcı yok: ' + email); }
  finally { await pool.end(); }
};
