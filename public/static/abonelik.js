/* Hesap sayfası: abonelik durumu ve paketler (online ödeme açılana kadar bilgi amaçlı) */
(async () => {
  const box = document.getElementById('abonelik'); if (!box) return;
  const I = window.I18N, f = (k, ...a) => I ? I.f(k, ...a) : k.replace(/\{(\d)\}/g, (_, i) => a[+i] ?? '');
  const day = d => d ? new Date(d).toLocaleDateString(I && I.lang === 'de' ? 'de-DE' : 'tr-TR') : '';
  const p = (t, cls) => { const e = document.createElement('p'); e.className = cls || 'alt'; e.style.marginTop = '0'; e.textContent = t; box.append(e); return e; };
  let a; try { const r = await fetch('/api/abonelik'); if (!r.ok) return; a = await r.json(); } catch { return; }
  if (a.plan === 'deneme') p(a.active ? f('Deneme sürümü {0} tarihinde bitiyor ({1} gün kaldı).', day(a.trialEnds), a.daysLeft)
    : f('Deneme süreniz doldu. Verileriniz {0} tarihine kadar saklanır.', day(a.deleteAt)), a.active ? 'alt' : 'err');
  else if (a.plan === 'pilot') p(f('Pilot müşteri: süresiz kullanım.'));
  else p(f('Paketiniz: {0}', ({ start: 'Start', standard: 'Standard', pro: 'Pro' })[a.plan] || a.plan));
  if (a.plan === 'pilot') return;
  const ul = document.createElement('ul'); ul.className = 'paketler';
  [['Start', '49 €', '5 araca kadar'], ['Standard', '149 €', '10 araca kadar, müşteri kuralları ve raporlar'], ['Pro', '299 €', '20 araca kadar, API ile ERP bağlantısı']].forEach(([n, pr, d]) => {
    const li = document.createElement('li'); const b = document.createElement('b'); b.textContent = n + ' · ' + pr; li.append(b, ' ', f(d)); ul.append(li); });
  box.append(ul);
  p(f('Aylık, KDV hariç. Her ay iptal edilebilir.'));
  p(f('Online ödeme çok yakında açılacak. Verileriniz korunur.'));
})();
