/* Konto formları: JSON olarak gönderir; data-ok varsa onay metnini gösterir, yoksa planlayıcıya geçer */
document.querySelectorAll('form[data-api]').forEach(f => {
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = f.querySelector('button'), err = f.querySelector('.err');
    err.textContent = ''; btn.disabled = true; { const ok = f.querySelector('.ok'); if (ok) ok.hidden = true; }
    try {
      const body = Object.fromEntries(new FormData(f).entries());
      if (body.password2 != null && body.password2 !== body.password) throw new Error('Die Passwörter stimmen nicht überein.');
      delete body.password2;
      const r = await fetch(f.dataset.api, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'app' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Es ist ein Fehler aufgetreten.');
      if (f.hasAttribute('data-ok')) { const ok = f.querySelector('.ok'); if (ok) ok.hidden = false; f.reset(); btn.disabled = false; return; }
      location.href = f.dataset.next || '/planer';
    } catch (x) {
      err.textContent = x.message === 'Failed to fetch' ? 'Server nicht erreichbar.' : x.message;
      btn.disabled = false;
    }
  });
});
