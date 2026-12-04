/* Sipariş yükleme şablonu (CSV, Excel'de doğrudan açılır): başlıklar ve iki uydurma örnek satır.
   Teslim tarihi her indirmede yarının tarihidir. */
const express = require('express');

function csv(date = new Date(Date.now() + 864e5)) {
  const d = date.toISOString().slice(0, 10).split('-').reverse().join('.');
  const rows = [
    ['Kundennr', 'Kunde', 'Straße', 'PLZ', 'Ort', 'Land', 'Tour', 'Gewicht kg', 'Lieferdatum', 'Notiz'],
    ['1001', 'Beispielmarkt Nord', 'Musterstraße 1', '50667', 'Köln', 'Deutschland', 'NORD', '250', d, 'ab 8 Uhr'],
    ['1002', 'Bistro Muster', 'Musterweg 5', '50823', 'Köln', 'Deutschland', 'WEST', '120', d, ''],
  ];
  return '﻿' + rows.map(r => r.join(';')).join('\r\n') + '\r\n';
}

const router = express.Router();
router.get('/app/vorlage/auftraege-vorlage.csv', (_req, res) => {
  res.set('Cache-Control', 'no-store').type('text/csv; charset=utf-8').attachment('auftraege-vorlage.csv').send(csv());
});
module.exports = { router, csv };
