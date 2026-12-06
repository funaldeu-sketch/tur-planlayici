/*
  Uygulama sayfasının (server/views/app.html) dili.
  Arayüz her zaman Almancadır. HTML tarayıcıya gitmeden önce sunucuda çevrilir; böylece sayfa kaynağında
  da Türkçe metin görünmez. Türkçe yalnız sunucuda bilerek açılmış hesaplarda (users.ui_tr) kullanılır.
*/
const I18N = require('../public/app/i18n.js');

const ATTRS = ['placeholder', 'title', 'aria-label'];
const dec = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&(amp|lt|gt|quot);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"' })[e]);
const enc = (s, attr) => { s = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); return attr ? s.replace(/"/g, '&quot;').replace(/\t/g, '&#9;').replace(/\n/g, '&#10;') : s; };
const tr = (v, attr) => {
  const raw = dec(v); if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(raw)) return v;
  const r = I18N.tx(raw); if (r == null) return v;
  const lead = raw.match(/^\s*/)[0], tail = raw.match(/\s*$/)[0];
  return enc(lead + r + tail, attr);
};

// HTML'deki metin ve placeholder/title/aria-label değerlerini Almancaya çevirir (script/style içine dokunmaz)
function almanca(html) {
  const attrs = tag => tag.replace(new RegExp(`\\b(${ATTRS.join('|')})="([^"]*)"`, 'g'), (m, a, v) => `${a}="${tr(v, true)}"`);
  // textarea'nın yalnız etiketi (placeholder) çevrilir, içeriği değil
  return html.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<textarea\b[\s\S]*?<\/textarea>)/i).map((part, i) => {
    if (i % 2) return /^<textarea/i.test(part) ? part.replace(/^<textarea\b[^>]*>/i, attrs) : part;
    return part.replace(/<[a-z][^>]*>/gi, attrs).replace(/>([^<]+)</g, (m, txt) => '>' + tr(txt, false) + '<');
  }).join('');
}

function sayfa(html, lang) {
  const l = lang === 'tr' ? 'tr' : 'de';
  const h = html.replace(/<html\b[^>]*>/i, `<html lang="${l}" data-dil="${l}">`);
  return l === 'de' ? almanca(h) : h;
}

// tek metin (API hata mesajı vb.); çevirisi yoksa olduğu gibi
const tx = s => I18N.tx(String(s)) ?? s;

module.exports = { sayfa, almanca, tx };
