const express = require('express');
const fs = require('fs');
const path = require('path');
const { pool, migrate } = require('./db');
const auth = require('./auth');
const services = require('./services');
const legal = require('./legal');
const site = require('./site');
const hanware = require('./hanware');
const abonelik = require('./abonelik');
const arayuz = require('./arayuz');
const eposta = require('./eposta');
const crypto = require('crypto');
const vorlage = require('./vorlage');
const arsiv = require('./arsiv');
const konum = require('./konum');
const analiz = require('./analiz');
const wegwerf = require('./wegwerf');

const PUB = path.join(__dirname, '..', 'public');
const DEFAULT_PROFILE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'profiles', 'default.json'), 'utf8'));
const STATE_KEY = /^tp_[a-z0-9_]{1,40}$/;

const app = express();
// API hata metinleri: kaynak Türkçe, müşteriye her zaman Almanca (Türkçe yalnız ui_tr açık kullanıcıda)
app.use((req, res, next) => {
  const json = res.json.bind(res);
  res.json = body => {
    if (body && typeof body.error === 'string' && !(req.user && req.user.ui_tr)) body = { ...body, error: arayuz.tx(body.error) };
    return json(body);
  };
  next();
});
/* İçerik güvenlik politikası: kod, stil, yazı tipi ve veri yalnız kendi sunucumuzdan. Satır içi betik (sayfa açılış verisi) şimdilik izinli.
   Drive aktarımı (firmaya özel) script.google.com'a gider; harita yedeği (kendi harita dosyası yoksa) Esri döşemeleri. Geliştirmede dış OSM servisleri de. */
const DEV_EXT = process.env.NODE_ENV === 'production' ? '' : ' https://router.project-osrm.org https://photon.komoot.io https://nominatim.openstreetmap.org';
const CSP = ["default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https://server.arcgisonline.com",
  "font-src 'self' data:", "connect-src 'self' https://script.google.com https://script.googleusercontent.com" + DEV_EXT, "worker-src 'self' blob:",
  "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"].join('; ');
app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback'); // Docker'da Caddy arkasında: uniquelocal

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': CSP,
  });
  next();
});

/* Durum değiştiren her istek fetch ile, bu başlıkla gelmeli (başka sitelerden form gönderimini engeller) */
function sameApp(req, res, next) {
  if (req.get('X-Requested-With') !== 'app') return res.status(403).json({ error: 'Geçersiz istek' });
  next();
}

app.use(express.json({ limit: '5mb' }));
app.use(auth.loadUser);

app.get('/saglik', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ ok: true }); } catch (e) { res.status(500).json({ ok: false }); }
});

app.use(site.router);
app.use(vorlage.router);
// eski (Türkçe) adresler kalıcı olarak Almanca karşılıklarına yönlenir
for (const [eski, yeni] of [['/giris', '/anmelden'], ['/kayit', '/registrieren'], ['/hesap', '/konto'], ['/cikis', '/abmelden'], ['/uygulama', '/planer']]) {
  app.get(eski, (req, res) => res.redirect(301, yeni + (req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '')));
}
app.get('/anmelden', (req, res) => req.user ? res.redirect('/planer') : res.type('html').send(site.konto('giris')));
app.get('/registrieren', (req, res) => req.user ? res.redirect('/planer') : res.type('html').send(site.konto('kayit')));
app.get('/passwort-vergessen', (req, res) => res.type('html').send(site.konto('sifre-unuttum')));
app.get('/passwort-neu', (req, res) => res.type('html').send(site.konto('sifre-yeni')));
app.get('/abmelden', async (req, res, next) => {
  // başka bir siteden tetiklenen çıkış yok sayılır (tarayıcı Sec-Fetch-Site gönderir)
  if (req.get('Sec-Fetch-Site') === 'cross-site') return res.redirect('/planer');
  try { await auth.destroySession(req, res); res.redirect('/anmelden'); } catch (e) { next(e); }
});

/* Kayıt sınırı: aynı IP'den saatte KAYIT_SAAT_LIMIT (varsayılan 5) yeni hesap. Yerel (loopback) istekler sayılmaz: testler ve sunucunun kendisi. */
const signups = new Map();
const LOOP = /^(127\.|::1$|::ffff:127\.)/;
function signupLimited(ip) {
  if (!ip || LOOP.test(ip)) return false;
  const lim = Math.max(1, +process.env.KAYIT_SAAT_LIMIT || 5), now = Date.now();
  const l = (signups.get(ip) || []).filter(t => now - t < 3600e3); signups.set(ip, l);
  return l.length >= lim;
}
setInterval(() => { const now = Date.now(); for (const [k, l] of signups) if (!l.some(t => now - t < 3600e3)) signups.delete(k); }, 600e3).unref();

const validEmail = e => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);

app.post('/api/kayit', sameApp, async (req, res, next) => {
  const company = String(req.body.company || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (company.length < 2 || company.length > 120) return res.status(400).json({ error: 'Firma adını yazın.' });
  if (!validEmail(email)) return res.status(400).json({ error: 'Geçerli bir e-posta adresi yazın.' });
  if (wegwerf.wegwerf(email)) return res.status(400).json({ error: 'Lütfen kalıcı bir iş e-posta adresi kullanın.' });
  if (password.length < 10) return res.status(400).json({ error: 'Şifre en az 10 karakter olmalı.' });
  if (![true, 'on', 'true'].includes(req.body.agb)) return res.status(400).json({ error: 'Kayıt için firma adına hareket ettiğinizi onaylayıp AGB\'yi kabul edin.' });
  if (signupLimited(req.ip)) return res.status(429).json({ error: 'Bu bağlantıdan çok fazla kayıt yapıldı. Lütfen bir saat sonra tekrar deneyin.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const exists = await client.query('SELECT 1 FROM users WHERE lower(email)=$1', [email]);
    if (exists.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Bu e-posta ile zaten bir hesap var. Giriş yapın.' }); }
    // e-posta servisi ayarlıysa: deneme ancak doğrulama bağlantısına tıklanınca başlar; değilse eskisi gibi hemen
    const dogrula = eposta.hazir();
    const c = await client.query('INSERT INTO companies (name, profile, plan, trial_ends) VALUES ($1,$2,$3,$4) RETURNING id', [company, DEFAULT_PROFILE, 'deneme', dogrula ? null : abonelik.trialEnd()]);
    const u = await client.query('INSERT INTO users (company_id, email, pass_hash, role, agb_accepted_at, agb_version, email_verified_at) VALUES ($1,$2,$3,$4,now(),$5,$6) RETURNING id',
      [c.rows[0].id, email, auth.hashPassword(password), 'owner', legal.AGB_VERSION, dogrula ? null : new Date()]);
    await client.query('COMMIT');
    if (req.ip && !LOOP.test(req.ip)) signups.get(req.ip).push(Date.now());
    await auth.createSession(res, u.rows[0].id);
    if (dogrula) dogrulamaSinir(u.rows[0].id), dogrulamaGonder(u.rows[0].id, email).catch(e => { dogrulamaGeriAl(u.rows[0].id); console.error('dogrulama e-postasi gonderilemedi:', e.message); });
    res.json({ ok: true, verify: dogrula });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    // aynı e-postayla aynı anda iki kayıt: ikincisi benzersizlik hatası alır, kullanıcıya normal mesaj
    if (e && e.code === '23505') return res.status(409).json({ error: 'Bu e-posta ile zaten bir hesap var. Giriş yapın.' });
    next(e);
  } finally { client.release(); }
});

/* E-posta doğrulaması: 48 saat geçerli tek kullanımlık bağlantı (yalnız özeti saklanır); tıklanınca deneme başlar.
   Yeniden gönderme: 2 dakikada bir, günde en çok 5. Doğrulanmayan hesap DOGRULAMA_SILME_GUN (varsayılan 7) gün sonra silinir. */
const DOGRULAMA_SAAT = 48;
const dogrulamaSayac = new Map();
function dogrulamaSinir(userId) {
  const now = Date.now(), l = (dogrulamaSayac.get(userId) || []).filter(t => now - t < 864e5);
  if (l.length && now - l[l.length - 1] < 120e3) return 'Lütfen iki dakika bekleyip tekrar deneyin.';
  if (l.length >= 5) return 'Bugün çok fazla bağlantı istendi. Lütfen yarın tekrar deneyin.';
  l.push(now); dogrulamaSayac.set(userId, l); if (dogrulamaSayac.size > 10000) dogrulamaSayac.clear();
  return null;
}
// gönderilemeyen e-posta yeniden gönderme hakkından düşülmez
function dogrulamaGeriAl(userId) { const l = dogrulamaSayac.get(userId); if (l) l.pop(); }
async function dogrulamaGonder(userId, email) {
  const token = crypto.randomBytes(32).toString('base64url');
  await pool.query('DELETE FROM email_verifications WHERE expires_at < now()');
  await pool.query('INSERT INTO email_verifications (token_hash, user_id, expires_at) VALUES ($1,$2, now() + make_interval(hours => $3))', [shaHex(token), userId, DOGRULAMA_SAAT]);
  const site_ = String(process.env.SITE_URL).replace(/\/+$/, '');
  const marka = (process.env.MARKA_ADI || '').trim() || 'Tourenfix';
  await eposta.gonder({ to: email, subject: `${marka}: Bitte bestätigen Sie Ihre E-Mail-Adresse`,
    text: `Guten Tag,\n\nvielen Dank für Ihre Registrierung bei ${marka}. Bitte bestätigen Sie Ihre E-Mail-Adresse über diesen Link:\n\n${site_}/e-mail-bestaetigen?t=${token}\n\nIhre kostenlose Testphase (${abonelik.num(process.env.DENEME_GUN, 14, 1, 90)} Tage) beginnt mit der Bestätigung. Der Link ist ${DOGRULAMA_SAAT} Stunden gültig.\n\nFalls Sie sich nicht registriert haben, ignorieren Sie diese E-Mail. Das Konto wird dann automatisch gelöscht.\n\n${marka}\nImpressum: ${site_}/impressum` })
    .catch(async e => { await pool.query('DELETE FROM email_verifications WHERE token_hash=$1', [shaHex(token)]).catch(() => {}); throw e; });
  // gönderim başarılıysa eski bağlantılar geçersiz; başarısızsa önceki bağlantı çalışmaya devam eder
  await pool.query('DELETE FROM email_verifications WHERE user_id=$1 AND token_hash<>$2', [userId, shaHex(token)]);
}
app.get('/bestaetigen', (req, res) => { res.set('Cache-Control', 'no-store'); if (req.user && !req.user.unverified) return res.redirect('/planer'); res.type('html').send(site.konto('bestaetigen')); });
app.get('/api/bestaetigung', auth.requireUser(true, true), (req, res) => { res.set('Cache-Control', 'no-store').json({ email: req.user.email, verified: !req.user.unverified }); });
app.post('/api/bestaetigung/erneut', sameApp, auth.requireUser(true, true), async (req, res, next) => {
  try {
    if (!req.user.unverified) return res.json({ ok: true, verified: true });
    if (!eposta.hazir()) return res.status(503).json({ error: 'E-posta servisi şu an kullanılamıyor. Lütfen bizimle iletişime geçin.' });
    const sinir = dogrulamaSinir(req.user.id); if (sinir) return res.status(429).json({ error: sinir });
    try { await dogrulamaGonder(req.user.id, req.user.email); }
    catch (e) { dogrulamaGeriAl(req.user.id); console.error('dogrulama e-postasi gonderilemedi:', e.message); return res.status(502).json({ error: 'E-posta şu an gönderilemedi. Lütfen birkaç dakika sonra tekrar deneyin.' }); }
    res.json({ ok: true });
  } catch (e) { next(e); }
});
// bağlantı: e-postayı doğrular ve denemeyi başlatır. Oturum açmaz (e-posta tarayıcıları bağlantıyı önceden açabilir); giriş yoksa giriş sayfasına gider
app.get('/e-mail-bestaetigen', async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    // bağlantı süresi bitene kadar silinmez: e-posta tarayıcısı önce açtıysa kullanıcının kendi tıklaması da "doğrulandı" görür
    const r = await pool.query('SELECT user_id FROM email_verifications WHERE token_hash=$1 AND expires_at > now()', [shaHex(String(req.query.t || ''))]);
    if (!r.rows[0]) return res.redirect('/bestaetigen?ungueltig=1');
    const uid = r.rows[0].user_id;
    const u = await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1 AND email_verified_at IS NULL RETURNING company_id', [uid]);
    if (u.rows[0]) await pool.query(`UPDATE companies SET trial_ends=$2 WHERE id=$1 AND plan='deneme' AND trial_ends IS NULL`, [u.rows[0].company_id, abonelik.trialEnd()]);
    await pool.query('DELETE FROM email_verifications WHERE user_id=$1 AND token_hash<>$2', [uid, shaHex(String(req.query.t || ''))]);
    res.redirect(req.user && req.user.id === uid ? '/planer' : '/anmelden?bestaetigt=1');
  } catch (e) { next(e); }
});

app.post('/api/giris', sameApp, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const key = req.ip + '|' + email;
    if (auth.tooMany(key)) return res.status(429).json({ error: 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.' });
    const r = await pool.query('SELECT id, pass_hash FROM users WHERE lower(email)=$1', [email]);
    if (!r.rows[0] || !auth.checkPassword(password, r.rows[0].pass_hash)) {
      auth.noteFail(key);
      return res.status(401).json({ error: 'E-posta veya şifre hatalı.' });
    }
    await auth.createSession(res, r.rows[0].id);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* Şifre: unuttum (e-postayla tek kullanımlık bağlantı), yeni şifre, oturumdayken değiştirme */
const shaHex = t => crypto.createHash('sha256').update(t).digest('hex');
const RESET_DK = 60;
app.post('/api/passwort-vergessen', sameApp, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!validEmail(email)) return res.status(400).json({ error: 'Geçerli bir e-posta adresi yazın.' });
    const key = req.ip + '|unuttum';
    if (auth.tooMany(key)) return res.status(429).json({ error: 'Çok fazla istek; bir dakika sonra tekrar deneyin.' });
    auth.noteFail(key); // her istek sayılır: IP başına 15 dakikada en çok 8
    if (!eposta.hazir()) return res.status(503).json({ error: 'Şifre sıfırlama e-postası henüz kullanılamıyor. Lütfen bizimle iletişime geçin.' });
    res.json({ ok: true }); // hesap var mı yok mu, yanıt aynı ve aynı hızda: iş yanıttan sonra yapılır
    sifreBaglantisi(email).catch(e => console.error('sifre baglantisi:', e.message));
  } catch (e) { next(e); }
});
// e-posta başına 15 dakikada en çok 3 bağlantı (çok IP'den tek kişiye e-posta yağmasın)
const epostaSayac = new Map();
async function sifreBaglantisi(email) {
  const now = Date.now(), l = (epostaSayac.get(email) || []).filter(t => now - t < 15 * 60e3);
  if (l.length >= 3) return;
  l.push(now); epostaSayac.set(email, l);
  if (epostaSayac.size > 10000) epostaSayac.clear();
  const u = await pool.query('SELECT id FROM users WHERE lower(email)=$1', [email]);
  if (u.rows[0]) {
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query('DELETE FROM password_resets WHERE user_id=$1 OR expires_at < now()', [u.rows[0].id]);
    await pool.query(`INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES ($1,$2, now() + make_interval(mins => $3))`, [shaHex(token), u.rows[0].id, RESET_DK]);
    const link = String(process.env.SITE_URL).replace(/\/+$/, '') + '/passwort-neu?t=' + token;
    const marka = (process.env.MARKA_ADI || '').trim() || 'Tourenfix';
    await eposta.gonder({ to: email, subject: `${marka}: Passwort zurücksetzen`,
      text: `Guten Tag,\n\nüber diesen Link können Sie ein neues Passwort für Ihr ${marka}-Konto festlegen. Der Link ist ${RESET_DK} Minuten gültig und kann einmal verwendet werden:\n\n${link}\n\nWenn Sie das nicht angefordert haben, ignorieren Sie diese E-Mail; Ihr Passwort bleibt unverändert.\n\n${marka}` });
  }
}
app.post('/api/passwort-neu', sameApp, async (req, res, next) => {
  try {
    const token = String(req.body.token || ''), password = String(req.body.password || '');
    if (password.length < 10) return res.status(400).json({ error: 'Şifre en az 10 karakter olmalı.' });
    const r = await pool.query('UPDATE password_resets SET used_at=now() WHERE token_hash=$1 AND used_at IS NULL AND expires_at > now() RETURNING user_id', [shaHex(token)]);
    if (!r.rows[0]) return res.status(400).json({ error: 'Bağlantı geçersiz ya da süresi dolmuş. Yeni bir bağlantı isteyin.' });
    await pool.query('UPDATE users SET pass_hash=$1 WHERE id=$2', [auth.hashPassword(password), r.rows[0].user_id]);
    await pool.query('DELETE FROM sessions WHERE user_id=$1', [r.rows[0].user_id]);
    await pool.query('DELETE FROM password_resets WHERE user_id=$1', [r.rows[0].user_id]);
    await auth.createSession(res, r.rows[0].user_id);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
app.post('/api/passwort-aendern', sameApp, auth.requireUser(true), async (req, res, next) => {
  try {
    const key = req.ip + '|degis|' + req.user.id;
    if (auth.tooMany(key)) return res.status(429).json({ error: 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.' });
    const password = String(req.body.password || '');
    const u = await pool.query('SELECT pass_hash FROM users WHERE id=$1', [req.user.id]);
    if (!auth.checkPassword(String(req.body.current || ''), u.rows[0].pass_hash)) { auth.noteFail(key); return res.status(401).json({ error: 'Mevcut şifre hatalı.' }); }
    if (password.length < 10) return res.status(400).json({ error: 'Şifre en az 10 karakter olmalı.' });
    await pool.query('UPDATE users SET pass_hash=$1 WHERE id=$2', [auth.hashPassword(password), req.user.id]);
    await pool.query('DELETE FROM password_resets WHERE user_id=$1', [req.user.id]); // bekleyen sıfırlama bağlantıları da geçersiz
    await pool.query('DELETE FROM sessions WHERE user_id=$1', [req.user.id]); // diğer cihazlar çıkar
    await auth.createSession(res, req.user.id);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* Planlayıcı: firma profili ve kayıtlı ayarlar sayfaya gömülür */
// şablon statik klasörün DIŞINDA: ham (Türkçe kaynak) hali hiçbir URL'den sunulamaz, yalnız /uygulama çevirip gönderir
const APP_HTML = fs.readFileSync(path.join(__dirname, 'views', 'app.html'), 'utf8');
const APP_HTML_DE = arayuz.sayfa(APP_HTML, 'de'), APP_HTML_TR = arayuz.sayfa(APP_HTML, 'tr');
const safeJson = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

app.get('/konto', auth.requireUser(false), (_req, res) => { res.set('Cache-Control', 'no-store'); res.type('html').send(site.konto('hesap')); });

/* Veri taşınabilirliği (DSGVO Art. 20): firmanın tüm verisi tek JSON */
app.get('/api/disa-aktar', auth.requireUser(true), async (req, res, next) => {
  try {
    const c = await pool.query('SELECT name, profile, created_at FROM companies WHERE id=$1', [req.user.company_id]);
    const st = await pool.query('SELECT key, value, updated_at FROM company_state WHERE company_id=$1 ORDER BY key', [req.user.company_id]);
    const users = await pool.query('SELECT email, role, created_at FROM users WHERE company_id=$1 ORDER BY id', [req.user.company_id]);
    const co = { ...c.rows[0], profile: { ...(c.rows[0].profile || {}) } }; if (/^tur planlayıcı$/i.test(String(co.profile.title || '').trim())) co.profile.title = 'Tourenfix';
    const out = { exportedAt: new Date().toISOString(), company: co, users: users.rows, state: Object.fromEntries(st.rows.map(r => [r.key, r.value])), archive: await arsiv.exportFor(req.user.company_id), customerLocations: await konum.listFor(req.user.company_id) };
    res.set('Cache-Control', 'no-store').attachment(`tourenfix-${new Date().toISOString().slice(0, 10)}.json`).type('application/json').send(JSON.stringify(out, null, 2));
  } catch (e) { next(e); }
});

/* Abonelik durumu (hesap sayfası için) */
app.get('/api/abonelik', auth.requireUser(true), (req, res) => { res.set('Cache-Control', 'no-store').json(req.user.account); });

/* Arayüz dili: kullanıcı seçemez (dil seçici yok); Türkçe yalnız sunucuda scripts/turkce-arayuz.js ile açılır */

/* Hesap silme: sahip silerse firma ve tüm verisi (ON DELETE CASCADE), değilse yalnız kendi kullanıcısı */
app.post('/api/hesap-sil', sameApp, auth.requireUser(true, true), async (req, res, next) => {
  try {
    if (!['SİL', 'LÖSCHEN'].includes(String(req.body.confirm || '').trim())) return res.status(400).json({ error: 'Onay için SİL yazın.' });
    const key = req.ip + '|sil|' + req.user.id;
    if (auth.tooMany(key)) return res.status(429).json({ error: 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.' });
    const u = await pool.query('SELECT pass_hash, role FROM users WHERE id=$1', [req.user.id]);
    if (!u.rows[0] || !auth.checkPassword(String(req.body.password || ''), u.rows[0].pass_hash)) { auth.noteFail(key); return res.status(401).json({ error: 'Şifre hatalı.' }); }
    if (u.rows[0].role === 'owner') await pool.query('DELETE FROM companies WHERE id=$1', [req.user.company_id]);
    else await pool.query('DELETE FROM users WHERE id=$1', [req.user.id]);
    await auth.destroySession(req, res);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

app.get('/planer', auth.requireUser(false), async (req, res, next) => {
  try {
    const c = await pool.query('SELECT name, profile FROM companies WHERE id=$1', [req.user.company_id]);
    const st = await pool.query('SELECT key, value FROM company_state WHERE company_id=$1', [req.user.company_id]);
    const state = {};
    st.rows.forEach(r => { state[r.key] = r.value; });
    const boot = {
      company: { name: c.rows[0].name },
      user: { email: req.user.email, role: req.user.role },
      account: req.user.account,
      profile: c.rows[0].profile || {},
      state,
      services: services.info(),
      locs: await konum.listFor(req.user.company_id),
    };
    res.set('Cache-Control', 'no-store');
    const html = req.user.ui_tr ? APP_HTML_TR : APP_HTML_DE;
    res.type('html').send(html.replace('/*BOOT*/null', () => safeJson(boot)));
  } catch (e) { next(e); }
});

/* Ayar kaydı: { anahtar: değer, ... }; değer null ise anahtar silinir */
app.put('/api/state', auth.requireUser(true), sameApp, async (req, res, next) => {
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : null;
  if (!body) return res.status(400).json({ error: 'Geçersiz veri' });
  const keys = Object.keys(body);
  if (!keys.length || keys.length > 50 || keys.some(k => !STATE_KEY.test(k))) return res.status(400).json({ error: 'Geçersiz anahtar' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const k of keys) {
      if (body[k] === null) {
        await client.query('DELETE FROM company_state WHERE company_id=$1 AND key=$2', [req.user.company_id, k]);
      } else {
        await client.query(
          `INSERT INTO company_state (company_id, key, value, updated_at, updated_by) VALUES ($1,$2,$3,now(),$4)
           ON CONFLICT (company_id, key) DO UPDATE SET value=EXCLUDED.value, updated_at=now(), updated_by=EXCLUDED.updated_by`,
          [req.user.company_id, k, JSON.stringify(body[k]), req.user.id]);
      }
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); next(e); } finally { client.release(); }
});

/* Gün arşivi (ayrıntı 90 gün, adressiz özet 2 yıl) */
app.use(arsiv.router(sameApp));
app.use(konum.router(sameApp));
app.use(analiz.router);

/* Statik dosyalar (planlayıcı kodu, stil, giriş sayfası stili). Firma verisi içermez. */
// uygulama dosyaları her açılışta ETag ile yeniden doğrulanır (304): güncelleme sonrası tarayıcı eski planlama kodunu kullanmasın (9.12.2026)
app.use('/app', express.static(path.join(PUB, 'app'), { index: false, maxAge: 0 }));
app.use('/static', express.static(path.join(PUB, 'static'), { maxAge: '1h' }));

/* Tarayıcı kütüphaneleri ve yazı tipleri kendi sunucumuzdan (dış CDN ve Google Fonts yok: GDPR) */
const NM = path.join(__dirname, '..', 'node_modules');
const vendor = { leaflet: 'leaflet/dist', xlsx: 'xlsx/dist', protomaps: 'protomaps-leaflet/dist',
  'fonts/barlow-condensed': '@fontsource/barlow-condensed', 'fonts/ibm-plex-sans': '@fontsource/ibm-plex-sans', 'fonts/ibm-plex-mono': '@fontsource/ibm-plex-mono' };
for (const [url, dir] of Object.entries(vendor)) app.use('/vendor/' + url, express.static(path.join(NM, dir), { maxAge: '30d', index: false }));

app.use(services.router);
app.use(legal.router);
app.use(hanware.router);

app.use((req, res) => res.status(404).type('text').send('Seite nicht gefunden'));
app.use((err, req, res, _next) => {
  console.error(err);
  if (req.path.startsWith('/api/')) return res.status(500).json({ error: 'Sunucu hatası' });
  res.status(500).type('text').send('Serverfehler');
});

const PORT = +process.env.PORT || 3000;
if (require.main === module) {
  migrate()
    .then(() => { abonelik.startCleanup(); arsiv.startCleanup(); wegwerf.startGuncelleme(); })
    // 1000 duraklı mesafe tablosu adresi ~17 KB: Node'un 16 KB başlık sınırı yetmez (431), 64 KB'a çıkarıldı
    .then(() => require('http').createServer({ maxHeaderSize: 64 * 1024 }, app).listen(PORT, () => console.log(`Tourenfix çalışıyor: http://localhost:${PORT}`)))
    .catch(e => { console.error(e); process.exit(1); });
}

module.exports = app;
