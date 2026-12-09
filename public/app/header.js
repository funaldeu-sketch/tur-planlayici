/* Başlık: firma adı, kullanıcı, sayfa başlığı */
(function(){ const B=window.__BOOT||{}, P=B.profile||{}, $=id=>document.getElementById(id);
  // üst çubukta ürün adı kalır; firma profilindeki başlık yalnız sekme adında
  // eski varsayılan başlık (Türkçe ürün adı) sekmede görünmez; yalnız firmaya özel başlık eklenir
  const own=P.title && !/^(tur planlayıcı|tourenplaner|tourenfix)$/i.test(String(P.title).trim());
  document.title=(own? P.title+' · ' : '')+'Tourenfix';
  if(P.subtitle) $('appSub').textContent=P.subtitle;
  $('companyName').textContent=(B.company&&B.company.name)||''; $('userEmail').textContent=(B.user&&B.user.email)||''; })();
