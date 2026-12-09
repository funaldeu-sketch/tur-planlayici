/*
  Tek kullanımlık (Wegwerf) e-posta adresleri kayıtta reddedilir. Kontrol sunucudaki listeyle yapılır; kayıt sırasında dışarıya sorgu gitmez.
  Liste: github.com/disposable-email-domains/disposable-email-domains (CC0), kopyası server/data/wegwerf-domains.txt.
  Üretimde liste 30 günde bir kaynaktan yenilenir (WEGWERF_GUNCELLE=0 kapatır); indirme başarısız ya da şüpheliyse eldeki liste kalır.
  Alt alan adları da yakalanır (x.mailinator.com). Yaygın ücretsiz posta servisleri hiçbir zaman engellenmez.
*/
const fs = require('fs');
const path = require('path');

const DOSYA = path.join(__dirname, 'data', 'wegwerf-domains.txt');
const KAYNAK = process.env.WEGWERF_URL || 'https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf';
const ASLA = new Set(['gmail.com', 'googlemail.com', 'gmx.de', 'gmx.net', 'gmx.at', 'gmx.ch', 'web.de', 't-online.de', 'outlook.com', 'outlook.de', 'hotmail.com', 'hotmail.de',
  'live.com', 'live.de', 'yahoo.com', 'yahoo.de', 'icloud.com', 'me.com', 'posteo.de', 'mailbox.org', 'freenet.de', 'arcor.de', 'aol.com', 'proton.me', 'protonmail.com']);

const ayikla = txt => {
  const set = new Set();
  for (const l of String(txt).split(/\r?\n/)) { const d = l.trim().toLowerCase(); if (d && !d.startsWith('#') && /^[a-z0-9.-]+\.[a-z0-9-]{2,}$/.test(d) && !ASLA.has(d)) set.add(d); }
  return set;
};
let liste = new Set();
try { liste = ayikla(fs.readFileSync(DOSYA, 'utf8')); } catch (e) { console.error('Wegwerf listesi okunamadı:', e.message); }

function wegwerf(email) {
  const dom = String(email || '').toLowerCase().split('@')[1] || '';
  const p = dom.split('.');
  for (let i = 0; i < p.length - 1; i++) if (liste.has(p.slice(i).join('.'))) return true;
  return false;
}

async function guncelle() {
  const r = await fetch(KAYNAK, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const yeni = ayikla(await r.text());
  // yarım ya da bozuk indirme eldeki listeyi bozmasın
  if (yeni.size < 1000 || yeni.size < liste.size * 0.7) throw new Error('liste şüpheli kısa: ' + yeni.size);
  liste = yeni;
  return yeni.size;
}

// Node zamanlayıcıları en çok ~24,8 gün bekler (daha uzunu 1 ms'ye düşer): günde bir bakılır, son başarılı indirme 30 günden eskiyse indirilir
const KONTROL_MS = 864e5, YENILEME_MS = 30 * 864e5;
let son = 0;
const gerekli = (now = Date.now()) => now - son >= YENILEME_MS;
function startGuncelleme() {
  console.log('Wegwerf e-posta listesi:', liste.size, 'alan adı');
  if (process.env.NODE_ENV !== 'production' || process.env.WEGWERF_GUNCELLE === '0') return;
  let calisiyor = false;
  const run = () => {
    if (calisiyor || !gerekli()) return; calisiyor = true;
    guncelle().then(n => { son = Date.now(); console.log('Wegwerf listesi yenilendi:', n); })
      .catch(e => { son = Date.now() - YENILEME_MS + KONTROL_MS; console.error('Wegwerf listesi yenilenemedi:', e.message); }) // hata: ertesi gün tekrar
      .finally(() => { calisiyor = false; });
  };
  setTimeout(run, 60e3).unref(); setInterval(run, KONTROL_MS).unref();
}

module.exports = { wegwerf, guncelle, startGuncelleme, gerekli, KONTROL_MS, _boyut: () => liste.size };
