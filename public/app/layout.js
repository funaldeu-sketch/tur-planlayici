/* Sayfa düzeni: Planlama ve Ayarlar görünümleri (adres çubuğunda #einstellungen; eski #ayarlar da açılır), hesap menüsü.
   Planlama motoruna ve verilere dokunmaz; yalnız hangi bölümün görüneceğini yönetir. */
(function () {
  // yeniden yüklemede tarayıcı eski kaydırma konumuna dönmesin: üstteki uyarılar (örnek veri, deneme) görünsün
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const $ = id => document.getElementById(id);
  const views = [...document.querySelectorAll('[data-view]')];
  const links = [...document.querySelectorAll('[data-view-link]')];

  function show() {
    const h = location.hash.slice(1);
    const v = /^(einstellungen|ayarlar)/.test(h) ? 'settings' : /^(auswertung|analiz)$/.test(h) ? 'stats' : 'plan';
    views.forEach(el => { el.hidden = el.dataset.view !== v; });
    links.forEach(a => { if (a.dataset.viewLink === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.body.dataset.view = v;
    window.dispatchEvent(new CustomEvent('tp-view', { detail: v }));
    // harita gizliyken boyutunu bilemez; görünür olunca Leaflet'e haber ver
    if (v === 'plan') requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    const target = h && !/^(einstellungen|ayarlar|planung|planlama|auswertung|analiz)$/.test(h) ? $(h) : null;
    if (target && !target.closest('[hidden]')) target.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }
  addEventListener('hashchange', show);
  show();
  addEventListener('load', () => { if (!/^einstellungen-/.test(location.hash.slice(1))) window.scrollTo(0, 0); });

  // plan varken dar ekranda harita siparişlerin üstüne çıkar (telefonda uzun listenin altında kalmasın)
  const sum = $('summary');
  if (sum) { const mark = () => { document.body.toggleAttribute('data-plan', !sum.hidden); };
    new MutationObserver(mark).observe(sum, { attributes: true, attributeFilter: ['hidden'] }); mark(); }

  // hesap menüsü: baş harfler, dışarı tıklayınca kapanır
  const acct = document.querySelector('details.acct');
  const name = ($('companyName') && $('companyName').textContent.trim()) || ($('userEmail') && $('userEmail').textContent.trim()) || '';
  const ini = name.split(/[\s@.]+/).filter(w => /^[\p{L}\d]/u.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  if ($('avatar')) $('avatar').textContent = ini || '•';
  if (acct) {
    document.addEventListener('click', e => { if (acct.open && !acct.contains(e.target)) acct.open = false; });
    acct.addEventListener('keydown', e => { if (e.key === 'Escape') { acct.open = false; acct.querySelector('summary').focus(); } });
    acct.querySelectorAll('a').forEach(a => a.addEventListener('click', () => { acct.open = false; }));
  }
})();
