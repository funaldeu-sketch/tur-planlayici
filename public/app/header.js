/* Başlık: firma adı, kullanıcı, sayfa başlığı */
(function(){ const B=window.__BOOT||{}, P=B.profile||{}, $=id=>document.getElementById(id);
  if(P.title){ $('appTitle').textContent=P.title; document.title=P.title; }
  if(P.subtitle) $('appSub').textContent=P.subtitle;
  $('companyName').textContent=(B.company&&B.company.name)||''; $('userEmail').textContent=(B.user&&B.user.email)||''; })();
