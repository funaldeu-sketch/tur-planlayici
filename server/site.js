/*
  Tanıtım sitesi: / ve giriş/kayıt/hesap sayfaları (yalnız Almanca). Ürün adı henüz kesin değil, ortam değişkeninden gelir:
  MARKA_ADI (varsayılan "Tourenfix"). İletişim düğmesi yalnız YASAL_EMAIL verilmişse görünür.
  Sayfalar sunucu açılırken bir kez oluşturulur.
*/
const fs = require('fs');
const path = require('path');
const express = require('express');

const DIR = path.join(__dirname, '..', 'public', 'site');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOGO = '<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><rect width="26" height="26" rx="6" fill="var(--accent)"/><path d="M6 19 L11 9 L16 15 L20 7" fill="none" stroke="var(--accent-ink)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="7" r="2.2" fill="var(--accent-ink)"/></svg>';
const MAP_LABEL = { de: 'Beispiel: drei Touren ab einem Depot' };

function marka() { return (process.env.MARKA_ADI || '').trim() || 'Tourenfix'; }

function render(lang, file) {
  const name = marka();
  const email = (process.env.YASAL_EMAIL || '').trim();
  const okEmail = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,}$/i.test(email);
  let html = fs.readFileSync(path.join(DIR, file || lang + '.html'), 'utf8');
  if (!okEmail) html = html.replace(/<!--kontakt-->[\s\S]*?<!--\/kontakt-->/g, '');
  const map = fs.readFileSync(path.join(DIR, 'karte.svg'), 'utf8').replace('{{MAPLABEL}}', esc(MAP_LABEL[lang]));
  const vals = { MARKA: esc(name), MARKA_URL: encodeURIComponent(name), EMAIL: okEmail ? esc(email) : '', JAHR: String(new Date().getFullYear()), LOGO, MAP: map };
  return html.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => (k in vals ? vals[k] : m));
}

const pages = {};
function page(lang) { return pages[lang] || (pages[lang] = render(lang)); }
// Giriş, kayıt ve hesap sayfaları: sitenin başlığı/altlığıyla, yalnız Almanca (public/site/konto/)
const KONTO = ['giris', 'kayit', 'hesap', 'sifre-unuttum', 'sifre-yeni', 'bestaetigen'];
function konto(name) { if (!KONTO.includes(name)) throw new Error('bilinmeyen sayfa'); const k = 'konto/' + name; return pages[k] || (pages[k] = render('de', k + '.html')); }

const router = express.Router();
router.get('/', (req, res) => req.user ? res.redirect('/planer') : res.type('html').send(page('de')));
router.get('/tr', (_req, res) => res.redirect(301, '/'));   // Türkçe tanıtım sayfası kaldırıldı
router.get('/robots.txt', (_req, res) => res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /planer\nDisallow: /api/\nDisallow: /konto\n'));
router.use('/site/img', express.static(path.join(DIR, 'img'), { index: false, maxAge: '7d' }));
for (const f of ['site.css', 'site.js']) router.get('/site/' + f, (_req, res) => res.sendFile(path.join(DIR, f), { maxAge: '1h' }));

module.exports = { router, render, marka, konto };
