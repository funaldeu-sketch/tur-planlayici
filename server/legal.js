/*
  Impressum, Datenschutzerklärung ve AGB. Firma bilgileri depoda değil, sunucunun ortam değişkenlerinde (deploy/.env):
  YASAL_FIRMA, YASAL_ADRES, YASAL_VERTRETER, YASAL_EMAIL, YASAL_TELEFON, YASAL_REGISTER, YASAL_USTID,
  YASAL_DSB, YASAL_AUFSICHT, YASAL_STAND. Eksik olan sayfada sarı "[fehlt: …]" olarak görünür.
  Metinler taslaktır; yayından önce bir avukata kontrol ettirilmelidir.
*/
const fs = require('fs');
const path = require('path');
const express = require('express');

const DIR = path.join(__dirname, '..', 'public', 'legal');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DEFAULTS = {};

function render(file) {
  const html = fs.readFileSync(path.join(DIR, file), 'utf8');
  return html.replace(/\{\{([A-Z]+)\}\}/g, (_, k) => {
    const v = k === 'MARKA' ? ((process.env.MARKA_ADI || '').trim() || 'Tourenfix') : process.env['YASAL_' + k] || DEFAULTS[k];
    return v ? esc(v).replace(/\\n/g, '<br>') : `<mark class="fehlt">[fehlt: ${k}]</mark>`;
  });
}

const router = express.Router();
for (const [url, file] of [['/impressum', 'impressum.html'], ['/datenschutz', 'datenschutz.html'], ['/agb', 'agb.html']]) {
  router.get(url, (_req, res) => res.type('html').send(render(file)));
}
/* AGB sürümü: metin değişince artırın; kayıtta kabul edilen sürüm users.agb_version'a yazılır */
const AGB_VERSION = '2026-12-04b';
module.exports = { router, render, AGB_VERSION };
