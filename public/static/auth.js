/* Giriş ve kayıt formları: JSON olarak gönderir, başarılıysa planlayıcıya geçer */
document.querySelectorAll('form[data-api]').forEach(f => {
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = f.querySelector('button'), err = f.querySelector('.err');
    err.textContent = ''; btn.disabled = true;
    try {
      const body = Object.fromEntries(new FormData(f).entries());
      if (body.password2 != null && body.password2 !== body.password) throw new Error('Şifreler aynı değil.');
      delete body.password2;
      const r = await fetch(f.dataset.api, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'app' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Es ist ein Fehler aufgetreten.');
      location.href = f.dataset.next || '/uygulama';
    } catch (x) {
      err.textContent = x.message === 'Failed to fetch' ? 'Server nicht erreichbar.' : x.message;
      btn.disabled = false;
    }
  });
});
