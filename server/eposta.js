/*
  E-posta gönderimi (Brevo HTTP API; ek paket yok). Ayarlar sunucunun .env dosyasında:
    BREVO_API_KEY, MAIL_FROM (ör. "Tourenfix <noreply@tourenfix.de>"), SITE_URL (ör. https://tourenfix.de)
  Ayarlı değilse hazir() false döner ve hiçbir şey gönderilmez.
*/
const API = process.env.BREVO_URL || 'https://api.brevo.com/v3/smtp/email';

function hazir() { return !!(process.env.BREVO_API_KEY && process.env.MAIL_FROM && process.env.SITE_URL); }

function gonderen() {
  const m = String(process.env.MAIL_FROM || '').match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1] || undefined, email: m[2] } : { email: String(process.env.MAIL_FROM).trim() };
}

async function gonder({ to, subject, text }) {
  if (!hazir()) throw new Error('E-posta servisi ayarlı değil');
  const r = await fetch(API, {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: gonderen(), to: [{ email: to }], subject, textContent: text }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error('E-posta servisi ' + r.status);
}

module.exports = { hazir, gonder };
