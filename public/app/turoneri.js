/* Tur adlarını sipariş dosyasından bulur ve her tur için depo önerir (kurulum sihirbazı ve Ayarlar → Touren und Depots).
   Öneri: turun duraklarının posta kodu merkezine en yakın deposu; çoğunluk kazanır. Depo konumu adresindeki posta kodundan. */
(function () {
  const norm = s => String(s ?? '').toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  const cache = {};
  const loadPlz = cc => cache[cc] || (cache[cc] = fetch('/app/plz/' + cc + '.json').then(r => r.ok ? r.json() : null).catch(() => null));
  const posOf = (tab, pk) => { if (!tab) return null; const k = String(pk || '').replace(/\s+/g, '').toUpperCase();
    const v = tab[k] || (/^\d{4}$/.test(k) && tab['0' + k]) || tab[k.slice(0, 4)] || tab[k.slice(0, 5)]; return v ? { lat: v[0], lng: v[1] } : null; };
  async function depotPos(depots) { const out = {};
    for (const d of depots) { const key = String(d.key || '').trim().toUpperCase(), m = String(d.addr || '').match(/\b(\d{4,5})\b/); if (!key || !m) continue;
      const cc = Core.cc((String(d.addr).split(',').pop() || '').trim()) || Core.guessCc(m[1]) || 'de'; const p = posOf(await loadPlz(cc), m[1]); if (p) out[key] = p; }
    return out; }
  /* Tur–depo listesi gibi sipariş dosyası olmayan dosyalar: ilk 15 satırda "Tour" sütunu aranır, başka sütun şartı yok.
     Depot sütunu varsa depo doğrudan oradan; posta kodu/ülke varsa öneri için kullanılır. */
  const H = { tur: ['tur', 'tour', 'touren', 'tournr', 'tournummer', 'tourname', 'tourbezeichnung', 'liefertour', 'route', 'routenname', 'turadi'],
    dep: ['depot', 'depo', 'lager', 'standort', 'niederlassung', 'filiale', 'depotname'],
    fix: ['fest', 'fix', 'sabit', 'fixiert', 'tourfest', 'festetour'],
    pk: ['plz', 'pk', 'postleitzahl', 'postcode', 'zip', 'postakodu', 'teslimpk'], country: ['land', 'country', 'ulke', 'lieferland', 'teslimulkesi'] };
  function looseRows(grid) {
    for (let h = 0; h < Math.min(15, grid.length); h++) {
      const head = (grid[h] || []).map(norm), col = {};
      for (const k in H) { const i = head.findIndex(c => c && H[k].includes(c)); if (i >= 0) col[k] = i; }
      if (col.tur == null) continue;
      return grid.slice(h + 1).map(r => ({ tur: r[col.tur], dep: col.dep != null ? r[col.dep] : '', pk: col.pk != null ? r[col.pk] : '', country: col.country != null ? r[col.country] : '', fix: col.fix != null ? r[col.fix] : undefined }));
    }
    return null;
  }
  /* grid: dosya satırları; depots: [{key, addr}] → [{tour, n, sug, dep, depUnknown, fixed}] (fixed yalnız dosyada Fest sütunu varsa tanımlı)
     sug: önerilen depo (boş olabilir); dep: dosyada yazan ve tanınan depo (öneriden önce gelir); depUnknown: dosyada yazan ama ayarlarda olmayan depo adı */
  async function fromGrid(grid, depots) {
    const g = Core.gridToRows(grid, null);
    const rows = g.map != null && g.map.tur != null ? g.rows : looseRows(grid);
    if (!rows) throw new Error(I18N.t('Dosyada "Tur" sütunu bulunamadı. Başlık satırında Tour ya da Tur yazan bir sütun olmalı.'));
    const dp = await depotPos(depots), keys = Object.keys(dp), by = new Map();
    const depKey = new Map(depots.map(d => [norm(d.key), String(d.key || '').trim()]));
    for (const r of rows) { const t = String(r.tur ?? '').trim().replace(/\s+/g, ' '); if (!t) continue; const k = norm(t); if (!k) continue;
      if (!by.has(k)) by.set(k, { tour: t, n: 0, votes: {}, dep: '', depUnknown: '' }); const e = by.get(k); e.n++;
      if (r.fix !== undefined) e.fixed = e.fixed || /^(x|evet|sabit|ja|fest|1|✓|true|wahr|yes)/i.test(String(r.fix).trim());
      const dn = String(r.dep ?? '').trim(); if (dn) { const m = depKey.get(norm(dn)); if (m) e.dep = m; else if (!e.dep) e.depUnknown = dn; }
      if (!keys.length || !r.pk) continue; const cc = Core.cc(r.country) || Core.guessCc(r.pk) || 'de', p = posOf(await loadPlz(cc), r.pk); if (!p) continue;
      let best = null, bd = Infinity; for (const key of keys) { const x = Core.hav(p, dp[key]); if (x < bd) { bd = x; best = key; } } e.votes[best] = (e.votes[best] || 0) + 1; }
    return [...by.values()].map(e => { const s = Object.entries(e.votes).sort((a, b) => b[1] - a[1])[0];
      return { tour: e.tour, n: e.n, sug: e.dep || (s ? s[0] : ''), dep: e.dep, depUnknown: e.dep ? '' : e.depUnknown, fixed: e.fixed }; }); }
  function readFile(f) { return new Promise((ok, no) => { const rd = new FileReader();
    if (/\.xlsx?$/i.test(f.name)) { rd.onload = () => { try { const wb = XLSX.read(rd.result, { type: 'array' }); ok(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }).map(r => r.map(c => typeof c === 'number' ? c : String(c).trim()))); } catch (e) { no(e); } }; rd.readAsArrayBuffer(f); }
    else { rd.onload = () => ok(Core.splitText(Core.decodeText(rd.result))); rd.onerror = () => no(rd.error); rd.readAsArrayBuffer(f); } }); }
  window.TourSuggest = { fromGrid, readFile };
})();
