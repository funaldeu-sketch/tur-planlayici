/*
  Arayüz dili (Türkçe / Almanca).
  Kaynak metinler Türkçedir; Almanca seçiliyse ekrandaki metinler bu sözlükle çevrilir. Sayfa dinamik olarak
  yeniden çizildiğinde de (MutationObserver) çeviri uygulanır, böylece uygulama kodundaki metinlere tek tek
  dokunmak gerekmez.
  - DE.exact: birebir metinler
  - DE.pat: değişken içeren metinler; {0}, {1} … herhangi bir değeri yakalar
  Uzun mesajlar cümle cümle çevrilir. Yeni bir metin eklerken buraya Almancasını ekleyin;
  test/e2e/almanca.e2e.js çevrilmemiş Türkçe metin kalırsa uyarır.
  Dil: her zaman Almanca. Türkçe yalnız sunucuda hesap bazında açılır (users.ui_tr, scripts/turkce-arayuz.js);
  kullanıcı arayüzünde dil seçici yoktur.
*/
(function () {
  // Sunucuda (Node) da yüklenir: sayfa HTML'i gönderilmeden önce Almancaya çevrilir (server/arayuz.js)
  const NODE = typeof window === 'undefined';
  // Dil yalnız sunucudan gelir: <html data-dil="tr"> yalnız sunucuda bilerek açılmış hesaplarda (scripts/turkce-arayuz.js).
  // Çerez, tarayıcı dili, URL ya da yerel kayıt dili DEĞİŞTİREMEZ; başka her durumda Almanca.
  const lang = !NODE && document.documentElement.getAttribute('data-dil') === 'tr' ? 'tr' : 'de';

  const DE = { exact: {
    // başlık ve genel
    'Firma profilindeki özel kg raporu tanımı geçersiz; genel kg raporu gösteriliyor.': 'Der firmenspezifische kg-Bericht im Firmenprofil ist ungültig; der allgemeine kg-Bericht wird angezeigt.',
    '14 gün ücretsiz.': '14 Tage kostenlos.', 'Ödeme bilgisi gerekmez; deneme kendiliğinden ücretli pakete geçmez.': 'Keine Zahlungsdaten nötig; der Test geht nicht automatisch in ein kostenpflichtiges Paket über.',
    'Önce denemek ister misiniz?': 'Erst ausprobieren?', 'Örnek verilerle dene': 'Mit Beispieldaten testen',
    'Uydurma bir firmayla (1 depo, 4 araç, 30 sipariş) hemen rota hesaplayın. Kendi verilerinize sonra tek tıkla geçersiniz.': 'Berechnen Sie sofort Routen mit einer erfundenen Firma (1 Depot, 4 Fahrzeuge, 30 Aufträge). Zu Ihren eigenen Daten wechseln Sie später mit einem Klick.',
    'Örnek verilerle çalışıyorsunuz (uydurma firma, Köln çevresi). Siparişler hazır: "Rotaları hesapla"ya basın.': 'Sie arbeiten mit Beispieldaten (erfundene Firma, Raum Köln). Die Aufträge sind geladen: Klicken Sie auf „Routen berechnen“.',
    'Kendi verilerimle başla': 'Mit eigenen Daten starten',
    'Örnek veriler ve örnek verilerde yaptığınız tüm değişiklikler silinecek, ardından kurulum sihirbazı açılacak. Devam edilsin mi?': 'Die Beispieldaten und alle Änderungen, die Sie daran vorgenommen haben, werden gelöscht. Danach öffnet sich der Einrichtungsassistent. Fortfahren?',
    'Şablon indir (CSV)': 'Vorlage herunterladen (CSV)', 'Sütun başlıkları hazır örnek dosya (CSV, Excel ile açılır)': 'Beispieldatei mit fertigen Spaltenüberschriften (CSV, öffnet in Excel)',
    "Firma adına hareket ediyorum (Unternehmer, § 14 BGB) ve AGB'yi kabul ediyorum.": 'Ich handle als Unternehmer (§ 14 BGB) und akzeptiere die AGB.',
    "AGB'yi oku": 'AGB lesen',
    "Kayıt için firma adına hareket ettiğinizi onaylayıp AGB'yi kabul edin.": 'Bitte bestätigen Sie, dass Sie als Unternehmer handeln, und akzeptieren Sie die AGB.',
    'Sonraki adım, günün siparişlerini yüklemek.': 'Als Nächstes laden Sie die Aufträge des Tages.',
    'ERP\'nizden günün sipariş ya da irsaliye listesini Excel/CSV olarak indirip "Dosya yükle" ile seçin ya da ekrandan kopyalayıp yapıştırın.': 'Exportieren Sie die Auftrags- oder Lieferscheinliste des Tages aus Ihrem ERP als Excel/CSV und wählen Sie sie mit „Datei hochladen“, oder kopieren Sie sie vom Bildschirm und fügen Sie sie ein.',
    'Program şu sütunları tanır:': 'Das Programm erkennt diese Spalten:',
    'ERP bağlantısı Pro paketine dahildir.': 'Die ERP-Anbindung ist im Pro-Paket enthalten.',
    'Paket seçin': 'Paket wählen', 'Deneme süreniz doldu. Planlamaya devam etmek için bir paket seçin.': 'Ihre Testphase ist abgelaufen. Wählen Sie ein Paket, um weiter zu planen.',
    'Abonelik': 'Abonnement', 'Paketler': 'Pakete', 'Pilot müşteri: süresiz kullanım.': 'Pilotkunde: unbefristete Nutzung.',
    'Aylık, KDV hariç. Her ay iptal edilebilir.': 'Monatspreise zzgl. MwSt., monatlich kündbar.',
    'Online ödeme çok yakında açılacak. Verileriniz korunur.': 'Die Online-Zahlung wird in Kürze freigeschaltet. Ihre Daten bleiben erhalten.',
    '5 araca kadar': 'bis 5 Fahrzeuge', '10 araca kadar, müşteri kuralları ve raporlar': 'bis 10 Fahrzeuge, Kundenregeln und Berichte', '20 araca kadar, API ile ERP bağlantısı': 'bis 20 Fahrzeuge, ERP-Anbindung per API',
    'Ana sayfa': 'Startseite', 'Tur Planlayıcı': 'Tourenplaner', 'araç kapasitesine göre tur ve rota': 'Touren und Routen nach Fahrzeugkapazität',
    'Kurulum sihirbazı': 'Einrichtungsassistent', 'Hesap': 'Konto', 'Çıkış': 'Abmelden',
    'Son değişiklikler sunucuya kaydedilemedi. İnternet bağlantınızı kontrol edin; sayfa açık kaldıkça tekrar denenir.': 'Die letzten Änderungen konnten nicht gespeichert werden. Bitte Internetverbindung prüfen; solange die Seite offen ist, wird es erneut versucht.',
    'Teslim tarihi': 'Lieferdatum', 'Rotaları hesapla': 'Routen berechnen', 'Sıralamaları yap': 'Nur Reihenfolge neu',
    'Turların içeriğine ve araçlarına dokunmadan sadece durak sıralarını yeniden yapar': 'Optimiert nur die Reihenfolge der Stopps, ohne Touren oder Fahrzeuge zu ändern',
    'Kopyalandı': 'Kopiert', 'Kapat': 'Schließen', 'Ekle': 'Hinzufügen', 'Dil': 'Sprache',
    'bugün yok': 'heute nicht da', 'bu araçta yetkisiz': 'für dieses Fahrzeug nicht berechtigt',
    'Şoför adları, virgülle': 'Fahrernamen, mit Komma getrennt',
    'dosya + elle giriş': 'Datei + manuelle Eingabe',
    'Şoför listesini yazdır': 'Fahrerliste drucken', 'Tüm şoför listelerini yazdır': 'Alle Fahrerlisten drucken', 'Şoför listeleri': 'Fahrerlisten',
    "Posta kodu + şehir (tek sütun)": "PLZ + Ort (eine Spalte)", "Ev no (ayrı sütun)": "Hausnr. (eigene Spalte)", "kullanılmıyor": "nicht verwendet", "Sütunları kontrol edin": "Spalten prüfen", "Dosyanızın ilk 5 satırı. Her sütunun üstünde programın o sütunu ne olarak okuduğu yazıyor; yanlışsa açılır listeden düzeltin. Onaylayınca eşleştirme firmanız için kaydedilir; aynı formattaki dosyalar sonra kendiliğinden okunur. * zorunlu.": "Die ersten 5 Zeilen Ihrer Datei. Über jeder Spalte steht, wie das Programm sie liest; falls falsch, in der Auswahl korrigieren. Nach dem Bestätigen wird die Zuordnung für Ihre Firma gespeichert; Dateien im gleichen Format werden danach automatisch gelesen. * Pflichtfeld.", "Eşleştirmeyi onayla": "Zuordnung übernehmen", "Planlanabilir durak yok.": "Keine planbaren Stopps.", "Bütün satırlar 0 kg: ağırlık sütunu bulunamamış ya da yanlış seçilmiş olabilir.": "Alle Zeilen haben 0 kg: Die Gewichtsspalte wurde nicht gefunden oder falsch zugeordnet.", "Lütfen aşağıdaki önizlemede sütunları kontrol edip \"Eşleştirmeyi onayla\"ya basın; onaydan sonra planlanabilir.": "Bitte prüfen Sie unten die Spalten und klicken Sie auf „Zuordnung übernehmen“; danach kann geplant werden.", "Önce sütun eşleştirmesini onaylayın (siparişlerin altındaki önizleme).": "Bitte zuerst die Spaltenzuordnung bestätigen (Vorschau unter den Aufträgen).", "Taşıma kapasitesi (kg)": "Nutzlast (kg)", "ör. 1100 (Sprinter)": "z. B. 1100 (Sprinter)", "içerik": "Spalteninhalt",
    "Adresi düzelt": "Adresse korrigieren", "Düzeltilmiş konum": "Korrigierter Standort", "ERP adresi değişti: kayıtlı konum düzeltmesi kullanılmadı": "Adresse im ERP geändert: gespeicherte Korrektur nicht verwendet", "Konum yanlışsa iki yoldan biriyle düzeltin. Düzeltme bu müşteri için firma genelinde saklanır ve sonraki dosyalarda da kullanılır.": "Standort falsch? Korrigieren Sie ihn auf einem der beiden Wege. Die Korrektur gilt firmenweit für diesen Kunden und wird auch in künftigen Dateien verwendet.", "1) Adresi düzeltip yeniden arayın": "1) Adresse korrigieren und neu suchen", "Sokak ve no": "Straße und Nr.", "Ara": "Suchen", "2) ya da Google Maps linki veya koordinat yapıştırın": "2) oder Google-Maps-Link bzw. Koordinaten einfügen", "Oku": "Einlesen", "Google Maps'te müşterinin yerine dokunun, \"Paylaş\" ile linki kopyalayın ya da görünen koordinatları kopyalayın.": "Tippen Sie in Google Maps auf den Standort des Kunden und kopieren Sie über „Teilen“ den Link oder die angezeigten Koordinaten.", "Bu konumu kaydet": "Diesen Standort speichern", "Kayıtlı düzeltmeyi sil": "Gespeicherte Korrektur löschen", "Adres bulundu.": "Adresse gefunden.", "Sokak bulundu, ev numarası bulunamadı (nokta sokak ortasında olabilir).": "Straße gefunden, Hausnummer nicht (der Punkt kann in der Straßenmitte liegen).", "Adres tam eşleşmedi, sonucu kontrol edin.": "Adresse nicht eindeutig, bitte Ergebnis prüfen.", "Yalnız posta kodu bölgesi bulundu.": "Nur das PLZ-Gebiet wurde gefunden.", "Yalnız şehir bulundu.": "Nur der Ort wurde gefunden.", "Google Maps'te kontrol et": "In Google Maps prüfen", "Posta kodu ya da şehir girin.": "Bitte PLZ oder Ort eingeben.", "Aranıyor…": "Suche läuft …", "Adres servisi şu an yanıt vermiyor. Google Maps linki ya da koordinat yapıştırın.": "Die Adresssuche antwortet gerade nicht. Bitte Google-Maps-Link oder Koordinaten einfügen.", "Adres bulunamadı. Yazımı kontrol edin ya da Google Maps linki yapıştırın.": "Adresse nicht gefunden. Bitte Schreibweise prüfen oder Google-Maps-Link einfügen.", "Link çözülüyor…": "Link wird gelesen …", "Linkte ya da metinde koordinat bulunamadı. Google Maps'te yere dokunun ve görünen koordinatları (ör. 50.93752, 6.96012) kopyalayın.": "Keine Koordinaten im Link oder Text gefunden. Tippen Sie in Google Maps auf den Ort und kopieren Sie die angezeigten Koordinaten (z. B. 50.93752, 6.96012).", "Konum okundu.": "Standort übernommen.", "Rotayı güncellemek için yeniden planlayın.": "Zum Aktualisieren der Route bitte neu planen.", "Aramaya uyan kayıt yok.": "Keine passenden Einträge.", "Henüz kayıtlı adres düzeltmesi yok. Durak listesinde \"Adresi düzelt\" ile eklenir.": "Noch keine gespeicherten Adresskorrekturen. Sie werden in der Stoppliste über „Adresse korrigieren“ angelegt.", "Link / koordinat": "Link / Koordinaten", "Harita (eski)": "Karte (alt)", "Konum yanlışsa ya da bulunamadıysa \"Adresi düzelt\"e basın: adresi düzeltip yeniden arayın ya da Google Maps linki yapıştırın. Program bunu o müşteri için hatırlar.": "Ist ein Standort falsch oder fehlt er, klicken Sie auf „Adresse korrigieren“: Adresse korrigieren und neu suchen oder Google-Maps-Link einfügen. Das Programm merkt sich das für diesen Kunden.", "Kayıtlı adres düzeltmeleri (": "Gespeicherte Adresskorrekturen (", "Durak listesinde \"Adresi düzelt\" ile kaydedilen konumlar. Firmadaki herkes için geçerlidir; müşteri numarasıyla (yoksa ad ve posta koduyla) eşleşir. ERP'deki adres değişirse düzeltme kullanılmaz.": "In der Stoppliste über „Adresse korrigieren“ gespeicherte Standorte. Sie gelten für alle in der Firma und werden über die Kundennummer (sonst Name und PLZ) zugeordnet. Ändert sich die Adresse im ERP, wird die Korrektur nicht verwendet.", "Düzeltilmiş adres / konum": "Korrigierte Adresse / Standort", "Kaynak": "Quelle", "Müşteri, posta kodu ya da şehir ara": "Kunde, PLZ oder Ort suchen",
    'Haritada göster': 'Auf Karte zeigen', 'Haritada yerini seç': 'Auf Karte setzen', 'Konum': 'Standort', 'Diğer kurallar': 'Weitere Regeln',
    'Konum yanlışsa haritada iğneyi doğru yere sürükleyin; konum yoksa "Haritada yerini seç"e basıp haritaya tıklayın. Program bunu o müşteri için hatırlar.': 'Steht eine Nadel falsch, ziehen Sie sie auf der Karte an die richtige Stelle. Fehlt der Standort, klicken Sie auf „Auf Karte setzen“ und dann in die Karte. Das Programm merkt sich den Standort für diesen Kunden.',
    'ERP tur grupları (yalnız siparişlerinizde tur sütunu varsa)': 'Touren aus dem ERP (nur wenn Ihre Aufträge eine Tour-Spalte haben)',
    "Siparişleriniz ERP'den tur adıyla geliyorsa programın bu turları nasıl kullanacağını burada seçin. Tur sütunu yoksa bu bölümü değiştirmeniz gerekmez.": 'Kommen Ihre Aufträge mit Tournamen aus dem ERP, legen Sie hier fest, wie das Programm diese Touren verwendet. Ohne Tour-Spalte müssen Sie hier nichts ändern.', 'Yazdırma penceresi açılamadı. Tarayıcının açılır pencere engelini bu site için kapatın.': 'Das Druckfenster konnte nicht geöffnet werden. Bitte erlauben Sie Pop-ups für diese Seite.',
    'araç yok': 'kein Fahrzeug', 'Aktif': 'Aktiv', 'Örnek verilerle çalışıyorsunuz (uydurma firma, Köln çevresi).': 'Sie arbeiten mit Beispieldaten (erfundene Firma, Raum Köln).',
    // sayfa düzeni (Planlama / Ayarlar)
    'Planlama': 'Planung', 'Ayarlar': 'Einstellungen', 'Bölümler': 'Bereiche', 'Hesap menüsü': 'Kontomenü',
    'Tur oluşturma': 'Tourenbildung', 'Diğer ayarlar': 'Weitere Einstellungen', 'Günün siparişleri': 'Aufträge des Tages',
    'Her tura bir araç ve o aracı kullanabilen bir şoför verilir. Bugün çalışan şoförleri planlama ekranında işaretlersiniz.': 'Jede Tour erhält ein Fahrzeug und einen Fahrer, der dafür freigegeben ist. Wer heute arbeitet, markieren Sie in der Planung.',
    'Her gün geçerlidir. Çoğu firmanın burada bir şey değiştirmesi gerekmez.': 'Gilt für jeden Tag. Die meisten Betriebe müssen hier nichts ändern.',
    // 1. bölüm
    '1 · Depolar ve kurallar': '1 · Depots und Regeln', 'Planla': 'Planen', 'Depo': 'Depot', 'Merkezden planlanır': 'Wird zentral geplant',
    'Adres (çıkış ve dönüş)': 'Adresse (Abfahrt und Rückkehr)', '+ Depo ekle': '+ Depot hinzufügen', 'Depoyu sil': 'Depot löschen',
    'Henüz depo yok. "+ Depo ekle" ile deponuzu ekleyin ve adresini "Sokak No, PK Şehir, Ülke" şeklinde yazın.': 'Noch kein Depot. Fügen Sie mit „+ Depot hinzufügen“ Ihr Depot hinzu und geben Sie die Adresse als „Straße Nr., PLZ Ort, Land“ ein.',
    'Her depo kendi araçlarıyla ayrı planlanır. Turu listede olmayan müşteri, adresine en yakın depoya verilir.': 'Jedes Depot wird mit seinen eigenen Fahrzeugen geplant. Kunden ohne bekannte Tour werden dem nächstgelegenen Depot zugeordnet.',
    'İlk çıkış saati': 'Erste Abfahrt', 'En erken teslim': 'Früheste Lieferung', 'Durak süresi sabit (dk)': 'Standzeit fix (Min.)',
    '+ 100 kg başına (dk)': '+ je 100 kg (Min.)', 'Yol süresi payı (%)': 'Fahrzeitzuschlag (%)', 'Maks. tur süresi (saat)': 'Max. Tourdauer (Std.)',
    'Uzak tur süre sınırı (saat)': 'Max. Dauer Ferntour (Std.)', 'Depodan kuş uçuşu 180 km\'den uzak durağı olan turlar': 'Touren mit einem Stopp über 180 km Luftlinie vom Depot',
    'Program, turları bu süreyi aşmayacak şekilde oluşturur. Sabit turlara (tur listesinde SABİT işaretli uzun turlar) uygulanmaz.': 'Touren werden so gebildet, dass diese Dauer nicht überschritten wird. Gilt nicht für feste Touren (in der Tourenliste als FEST markierte Ferntouren).',
    'Büyük araç (kg ve üstü)': 'Großes Fahrzeug (ab kg)', 'Büyük araçtan sonra (dk)': 'Nach großem Fahrzeug (Min.)', 'Küçük araçtan sonra (dk)': 'Nach kleinem Fahrzeug (Min.)',
    'Her depoda önce büyük araçlar çıkar. Bir araç çıktıktan sonra sıradaki araç, büyük araçtan sonra 60 dk, küçük araçtan sonra 30 dk bekler. İlk müşteriye 07:00\'den önce varacak araç daha geç çıkar.': 'In jedem Depot fahren große Fahrzeuge zuerst. Danach wartet das nächste Fahrzeug 60 Min. nach einem großen und 30 Min. nach einem kleinen Fahrzeug. Ein Fahrzeug, das vor 07:00 beim ersten Kunden wäre, fährt später ab.',
    'Turlar nasıl oluşsun?': 'Wie sollen Touren gebildet werden?',
    'Program turları kendisi oluştursun (kapasite + mesafe)': 'Touren automatisch bilden (Kapazität + Entfernung)',
    'CRM\'deki "Tur" gruplarını koru, sadece sırayı optimize et': '„Tour“-Gruppen aus dem ERP beibehalten, nur Reihenfolge optimieren',
    'Karma: CRM turları korunur, araç tonajı ve tur süresi dolana kadar başka turlardan durak eklenir (sabit turlar sadece sıralanır)': 'Gemischt: ERP-Touren bleiben, bis Tonnage und Tourdauer erreicht sind, werden Stopps anderer Touren ergänzt (feste Touren werden nur sortiert)',
    'CRM tur bütünlüğü': 'Treue zu ERP-Touren', 'Serbest: müşteriler turlar arasında serbestçe taşınır': 'Frei: Kunden werden frei zwischen Touren verschoben',
    'Korumalı: müşteri ancak ~40 km\'den fazla kazanç varsa başka tura geçer': 'Geschützt: Kunden wechseln nur bei mehr als ~40 km Ersparnis die Tour',
    'Sıkı: CRM turları neredeyse hiç bölünmez': 'Streng: ERP-Touren werden fast nie aufgeteilt',
    'Planlama hedefi': 'Planungsziel', 'Dengeli': 'Ausgewogen', 'Yol süresi payı (araç sınıfına göre)': 'Fahrzeitaufschlag (nach Fahrzeugklasse)', 'Taşıma kapasitesi': 'Nutzlast', 'Araçlarınız': 'Ihre Fahrzeuge', 'Pay %': 'Aufschlag %', "1,5 t'a kadar": 'bis 1,5 t', '1,5–4 t': '1,5–4 t', '4–8 t': '4–8 t', '8 t üstü': 'über 8 t', 'Harita süresine eklenir (trafik, kamyon hızı, molalar). Değerler gerçek araç verisinden ölçüldü.': 'Wird auf die Kartenfahrzeit aufgeschlagen (Verkehr, Lkw-Tempo, Pausen). Die Werte wurden aus echten Fahrzeugdaten ermittelt.', 'Varsayılan değerlere dön': 'Standardwerte wiederherstellen', "1,5 t'a kadar araçlarda durak süresi 4 dk kısa hesaplanır (ölçüm).": 'Bei Fahrzeugen bis 1,5 t wird die Standzeit je Stopp 4 Min. kürzer gerechnet (Messung).', 'Az araç: en az km ve araç (önerilen)': 'Wenige Fahrzeuge: wenigste km und Fahrzeuge (empfohlen)', 'Turlar araç kapasitesine ve tur süresine kadar doldurulur; toplam km en az olur.': 'Touren werden bis zur Kapazität und maximalen Tourdauer gefüllt; die Gesamtstrecke ist am kürzesten.', 'Her uygun araç ve şoför bir tur alır; turlar kısalır, toplam km artar.': 'Jedes verfügbare Fahrzeug mit Fahrer bekommt eine Tour; die Touren werden kürzer, die Gesamtstrecke steigt.', 'Serbest: program turları kendisi kurar (önerilen)': 'Frei: Programm bildet die Touren selbst (empfohlen)', 'ERP turları da denenir, en kısa plan seçilir.': 'Die ERP-Touren werden mitgeprüft, der kürzeste Plan wird gewählt.', 'ERP turları kalır, boş yer yakın duraklarla doldurulur.': 'ERP-Touren bleiben, freie Kapazität wird mit nahen Stopps gefüllt.', 'Turlarınızı kendiniz kurduysanız: program yalnız sırayı belirler.': 'Wenn Sie die Touren selbst bilden: Das Programm legt nur die Reihenfolge fest.', 'Kısa turlar: mevcut şoförlerin hepsini kullan': 'Kurze Touren: alle verfügbaren Fahrer einsetzen',
    'Az araç: turları doldur (araç/şoför azalınca)': 'Wenige Fahrzeuge: Touren auffüllen (bei wenig Fahrzeugen/Fahrern)',
    'HTL alımı (her gün)': 'HTL-Abholung (täglich)', 'Sefer adı': 'Name der Fahrt', 'Saat': 'Uhrzeit', 'Şoför': 'Fahrer', 'Otomatik (boştaki şoför)': 'Automatisch (freier Fahrer)',
    'Boş bırakılırsa program turlardan boş kalan, HTL aracını kullanabilen bir şoför seçer. İsim yazılırsa o şoför teslimat turlarına verilmez.': 'Leer lassen: Das Programm wählt einen freien Fahrer, der das HTL-Fahrzeug fahren darf. Mit Namen wird dieser Fahrer keiner Liefertour zugeteilt.',
    'Bu şoför teslimat turlarına verilmez. Araç: çarşamba–cuma tır; diğer günler turlardan boş kalan en büyük araç.': 'Dieser Fahrer wird keiner Liefertour zugeteilt. Fahrzeug: Mittwoch–Freitag Sattelzug; an anderen Tagen das größte freie Fahrzeug.',
    'Sipariş hatırlatma (düzenli müşteriler)': 'Bestellerinnerung (Stammkunden)', 'Her satır:': 'Jede Zeile:', 'Günler: CRM\'deki müşteri adı | açıklama': 'Tage: Kundenname im ERP | Bemerkung',
    '. Teslim gününün dosyasında bu müşterinin hiç satırı yoksa (Selbstabholung ve spedisyon dahil) durak listesinin üstünde hatırlatılır. Ad, CRM adının başı olarak yazılabilir (ör. "Müller GmbH" Müller GmbH\'nin tüm şubelerini kapsar).': '. Enthält die Datei des Liefertags keine Zeile dieses Kunden (auch Selbstabholung und Spedition), erscheint oberhalb der Stoppliste eine Erinnerung. Der Name kann als Anfang des ERP-Namens geschrieben werden (z. B. „Müller GmbH“ umfasst alle Filialen der Müller GmbH).',
    'Varsayılana dön': 'Zurücksetzen', 'Haftalık tur günleri': 'Wöchentliche Tourtage', 'Gün: şehir, tur ya da müşteri, …': 'Tag: Ort, Tour oder Kunde, …',
    '. Şehir, CRM turu veya müşteri adı başka bir günün listesinde olup o günün listesinde olmayan duraklar işaretlenir.': '. Stopps, deren Ort, ERP-Tour oder Kunde nur in der Liste eines anderen Tages steht, werden markiert.',
    'Drive bağlantısı (özlük tablosu)': 'Drive-Verbindung (Personaltabelle)', 'Google Apps Script web uygulaması adresi': 'Adresse der Google-Apps-Script-Web-App', 'Anahtar': 'Schlüssel',
    'Apps Script kodundaki TOKEN': 'TOKEN aus dem Apps-Script-Code',
    '"Drive\'a kaydet" o günün tur satırlarını Drive\'daki tabloya yazar; aynı tarih tekrar kaydedilirse eski satırlar yenileriyle değişir.': '„In Drive speichern“ schreibt die Tourzeilen des Tages in die Drive-Tabelle; wird dasselbe Datum erneut gespeichert, werden die alten Zeilen ersetzt.',
    'Maliyet varsayımları (sadece rapor için)': 'Kostenannahmen (nur für den Bericht)', 'Motorin €/L': 'Diesel €/l', 'Şoför €/saat': 'Fahrer €/Std.', 'Araç sınıfı': 'Fahrzeugklasse',
    'L/100 km': 'l/100 km', 'Aşınma €/km': 'Verschleiß €/km', 'Minibüs (<2,8 t)': 'Transporter (<2,8 t)', 'Iveco (2,8–6 t)': 'Iveco (2,8–6 t)', 'Kamyon (6–12 t)': 'Lkw (6–12 t)', 'Tır (12 t+)': 'Sattelzug (12 t+)',
    'Varsayılanlar tahmindir; kendi rakamlarınızı girin. Planlama bu rakamları kullanmaz, sadece günlük rapordaki maliyet tablosu.': 'Die Standardwerte sind Schätzungen; tragen Sie Ihre eigenen Zahlen ein. Die Planung nutzt sie nicht, nur die Kostentabelle im Tagesbericht.',
    // 2. bölüm
    '2 · Araçlar ve şoförler': '2 · Fahrzeuge und Fahrer', 'Plaka': 'Kennzeichen', 'Kapasite kg': 'Kapazität kg', 'Kullanabilen şoförler': 'Berechtigte Fahrer', '+ Araç ekle': '+ Fahrzeug hinzufügen',
    'Bugün kullanılabilir': 'Heute verfügbar', 'Şoför adları': 'Fahrernamen', 'Aracı sil': 'Fahrzeug löschen', 'Yeni araç': 'Neues Fahrzeug', 'Önce bir depo ekleyin.': 'Bitte zuerst ein Depot hinzufügen.',
    'Bugün çalışan şoförler': 'Heute arbeitende Fahrer',
    'Bugün çalışan şoförleri işaretleyin; izinli veya hasta olanın işaretini kaldırın. Program her tura, o aracı kullanabilen ve boşta olan bir şoför verir; günlük tur sayısı çalışan şoför sayısını geçmez.': 'Markieren Sie die heute arbeitenden Fahrer; entfernen Sie die Markierung bei Urlaub oder Krankheit. Jede Tour erhält einen freien Fahrer, der das Fahrzeug fahren darf; es gibt nicht mehr Touren als Fahrer.',
    'Listeyi yapıştır': 'Liste einfügen', 'Listeyi değiştir': 'Liste übernehmen',
    'Her satır: plaka, tonaj (kg), aracı kullanabilen şoförler (virgülle ayrılmış). Depo parantez içinde yazılabilir, örn. "Jan Weber (DEPO 2)"; yazılmazsa ilk depo sayılır.': 'Jede Zeile: Kennzeichen, Tonnage (kg), berechtigte Fahrer (durch Komma getrennt). Das Depot kann in Klammern stehen, z. B. „Jan Weber (DEPOT 2)“; sonst gilt das erste Depot.',
    // 3. bölüm
    '3 · Günün siparişleri': '3 · Aufträge des Tages', 'Sipariş girişi': 'Auftragserfassung', 'Dosya / yapıştır': 'Datei / Einfügen', 'Elle giriş': 'Manuelle Eingabe',
    'CRM tablosunu (Belge ekranı) seçip kopyalayın ve buraya yapıştırın, ya da Excel/CSV dosyasını yükleyin. Aynı müşterinin birden fazla belgesi tek durakta birleşir.': 'Kopieren Sie die Belegtabelle aus Ihrem ERP und fügen Sie sie hier ein, oder laden Sie eine Excel-/CSV-Datei hoch. Mehrere Belege desselben Kunden werden zu einem Stopp zusammengefasst.',
    'CRM tablosunu buraya yapıştırın': 'ERP-Tabelle hier einfügen', 'Dosya yükle…': 'Datei hochladen…', 'Verileri oku': 'Daten einlesen', 'Sütunları eşleştir': 'Spalten zuordnen',
    'ERP çıktınızdaki sütunları bir kez eşleştirin': 'Ordnen Sie die Spalten Ihres ERP-Exports einmalig zu',
    'Müşteri adının, numarasının ya da şehrinin ilk harflerini yazın, listeden seçin, kg girip Enter\'a basın. Liste seçili tarih için kaydedilir. Müşteri listesi okunan her sipariş dosyasından kendiliğinden öğrenilir (': 'Geben Sie die ersten Buchstaben von Kundenname, Kundennummer oder Ort ein, wählen Sie aus der Liste, tragen Sie kg ein und drücken Sie Enter. Die Liste wird für das gewählte Datum gespeichert. Die Kundenliste wird aus jeder eingelesenen Auftragsdatei automatisch übernommen (',
    'müşteri).': 'Kunden).', 'Müşteri': 'Kunde', 'PK / Şehir': 'PLZ / Ort', 'kg': 'kg', 'Not': 'Notiz', 'Siparişi sil': 'Auftrag löschen',
    'Bu tarih için henüz sipariş yok.': 'Für dieses Datum gibt es noch keine Aufträge.', 'Planlamaya al': 'In die Planung übernehmen', 'Geçen seferkileri ekle': 'Aufträge vom letzten Mal hinzufügen',
    'Listeyi temizle': 'Liste leeren', 'Yeni müşteri ekle': 'Neuen Kunden anlegen', 'Müşteri adı *': 'Kundenname *', 'Müşteri no': 'Kundennr.', 'Sokak / adres': 'Straße / Adresse',
    'Posta kodu *': 'PLZ *', 'Şehir *': 'Ort *', 'Ülke': 'Land', 'Tur': 'Tour', 'Müşteriyi kaydet': 'Kunden speichern', 'Müşteri listesini dosyadan yükle': 'Kundenliste aus Datei laden',
    'Başlık satırı olan bir Excel/CSV dosyası (ör. Kundennr, Name, PLZ, Ort, Straße, Land). Var olan müşteriler güncellenir.': 'Eine Excel-/CSV-Datei mit Kopfzeile (z. B. Kundennr, Name, PLZ, Ort, Straße, Land). Vorhandene Kunden werden aktualisiert.',
    'Müşteri dosyası seç…': 'Kundendatei wählen…', 'Müşteri ara…': 'Kunde suchen…', 'Müşteri ara': 'Kunde suchen', 'Ağırlık (kg)': 'Gewicht (kg)',
    'Bulunamadı. Aşağıdan "Yeni müşteri ekle"yi kullanın.': 'Nicht gefunden. Nutzen Sie unten „Neuen Kunden anlegen“.',
    'Listeden bir müşteri seçin ya da "Yeni müşteri ekle" ile müşteriyi kaydedin.': 'Wählen Sie einen Kunden aus der Liste oder legen Sie ihn mit „Neuen Kunden anlegen“ an.',
    'Ağırlığı (kg) girin.': 'Bitte Gewicht (kg) eingeben.', 'kg sıfırdan büyük olmalı.': 'kg muss größer als null sein.', 'Geçen seferkilerin hepsi zaten listede.': 'Alle Aufträge vom letzten Mal sind schon in der Liste.',
    'Bu tarihin elle girilen siparişleri silinsin mi?': 'Manuell erfasste Aufträge dieses Datums löschen?', 'Yeni müşteri için ad, posta kodu ve şehir gerekli.': 'Für einen neuen Kunden sind Name, PLZ und Ort erforderlich.',
    '(silinmiş müşteri)': '(gelöschter Kunde)',
    'Başlık satırı tanınamadı. İlk satırda en az müşteri adı, posta kodu ve şehir başlıkları olmalı (ör. Name, PLZ, Ort).': 'Kopfzeile nicht erkannt. Die erste Zeile muss mindestens Kundenname, PLZ und Ort enthalten (z. B. Name, PLZ, Ort).',
    'Bu tarih için elle girilmiş sipariş yok. Müşteri arayıp kg girerek ekleyin.': 'Für dieses Datum gibt es keine manuell erfassten Aufträge. Suchen Sie einen Kunden und tragen Sie kg ein.',
    'Planlamaya alma': 'Von der Planung ausschließen', 'Planlanan depoların turları alınır (şu an:': 'Übernommen werden die Touren der geplanten Depots (derzeit:',
    '). Selbstabholung ve spedisyon (SP.) turları hariç tutulur.': '). Selbstabholung und Spedition (SP.) werden ausgeschlossen.', 'hiçbiri': 'keines',
    '0 kg satırları da alma': 'Zeilen mit 0 kg ebenfalls ausschließen', 'Tur – depo listesi (': 'Tour – Depot-Liste (', 'tur)': 'Touren)',
    'Her satır: tur adı, depo (depo tablosundaki adlardan biri ya da SPEDITION) ve isteğe bağlı SABİT sütunu. SABİT sütununa "x" yazılan turlar (uzun mesafe turları) bölünmez ve başka turla karıştırılmaz; sadece durak sırası optimize edilir. Diğer turların durakları program tarafından yeniden gruplanır.': 'Jede Zeile: Tourname, Depot (ein Name aus der Depottabelle oder SPEDITION) und optional die Spalte FEST. Mit „x“ in FEST markierte Touren (Ferntouren) werden nicht aufgeteilt und nicht gemischt; nur die Reihenfolge wird optimiert. Stopps anderer Touren werden neu gruppiert.',
    'Listeyi kaydet': 'Liste speichern', 'Önce CRM tablosunu yapıştırın veya dosya yükleyin.': 'Bitte zuerst die ERP-Tabelle einfügen oder eine Datei hochladen.',
    'Sütunlar tanınamadı. Aşağıdaki eşleştirme ekranında hangi sütunun ne olduğunu seçip "Kaydet ve oku"ya basın.': 'Spalten nicht erkannt. Wählen Sie unten in der Zuordnung, welche Spalte was enthält, und klicken Sie auf „Speichern und einlesen“.',
    'Satırlar okunamadı. Tabloyu başlık satırıyla birlikte (MüsteriNo, Irsaliye Ismi1, Teslim PK …) kopyalamayı deneyin.': 'Zeilen konnten nicht gelesen werden. Kopieren Sie die Tabelle mitsamt Kopfzeile.',
    'Önce siparişleri yapıştırın ya da dosya yükleyin.': 'Bitte zuerst Aufträge einfügen oder eine Datei hochladen.',
    'Sütun eşleştirme': 'Spaltenzuordnung', 'ERP çıktınızdaki her bilginin hangi sütunda olduğunu seçin. Bir kez kaydedilir; sonraki dosyalarda başlık adlarına göre kendiliğinden bulunur. * zorunlu.': 'Wählen Sie, in welcher Spalte Ihres ERP-Exports welche Angabe steht. Die Zuordnung wird einmal gespeichert und in weiteren Dateien anhand der Spaltenüberschriften automatisch gefunden. * Pflichtfeld.',
    'Başlık satırı': 'Kopfzeile', 'Başlık satırı yok': 'Keine Kopfzeile', '— yok —': '— keine —', 'Kaydet ve oku': 'Speichern und einlesen', 'Kayıtlı eşleştirmeyi sil': 'Gespeicherte Zuordnung löschen',
    'Müşteri adı': 'Kundenname', 'Posta kodu': 'PLZ', 'Şehir': 'Ort', 'Teslim tarihi ': 'Lieferdatum', 'Belge no': 'Belegnr.',
    'kayıtlı eşleştirme': 'gespeicherte Zuordnung', 'başlık': 'Kopfzeile', 'CRM sütun sırası': 'ERP-Spaltenreihenfolge', 'elle giriş': 'manuelle Eingabe',
    // veri kontrolü
    'Veri kontrolü: sorun yok': 'Datenprüfung: keine Probleme', 'Düzelt': 'Korrigieren', 'Hepsini sil': 'Alle löschen', 'ülke yok': 'kein Land',
    'Düzeltip "Düzelt"e basın. Düzeltme bu müşteri için hatırlanır; sonraki günlerde aynı hatalı veri gelirse kendiliğinden uygulanır. Asıl kaydı ERP\'de de düzeltmenizi öneririz.': 'Korrigieren Sie die Angaben und klicken Sie auf „Korrigieren“. Die Korrektur wird für diesen Kunden gespeichert und künftig automatisch angewendet. Wir empfehlen, den Datensatz auch im ERP zu korrigieren.',
    'Ülke boş': 'Land fehlt', 'Posta kodu boş': 'PLZ fehlt', 'Şehir boş': 'Ort fehlt',
    // turlar ve rapor
    'Turlar': 'Touren', 'Excel\'e aktar': 'Nach Excel exportieren', 'Tüm turları kopyala': 'Alle Touren kopieren',
    'Siparişler okundu. Turları ve rotaları oluşturmak için': 'Aufträge eingelesen. Um Touren und Routen zu erstellen, klicken Sie auf', '\'ya basın.': '.',
    'Önce günün siparişlerini yapıştırın.': 'Bitte zuerst die Aufträge des Tages einfügen.',
    'Günlük rapor': 'Tagesbericht', 'Tur listesini kopyala': 'Tourenliste kopieren', 'KG raporunu kopyala': 'kg-Bericht kopieren', 'Drive satırlarını kopyala': 'Drive-Zeilen kopieren',
    'Drive\'a kaydet': 'In Drive speichern', 'Bugün WSC alımı var': 'Heute WSC-Abholung', 'Tur listesi': 'Tourenliste',
    '— tur adı, şoför, plaka ve saat tıklanarak düzeltilebilir; kopyalama ve Excel düzeltilmiş hali kullanır': '— Tourname, Fahrer, Kennzeichen und Uhrzeit lassen sich per Klick ändern; Kopie und Excel übernehmen die Änderungen',
    'Günlük mal çıkış detaylı kg raporu': 'Täglicher Warenausgang – kg-Bericht', 'Tur maliyetleri (tahmini)': 'Tourkosten (geschätzt)', 'Maliyet tablosunu kopyala': 'Kostentabelle kopieren',
    'KG raporu günün tüm siparişlerinden hesaplanır (planlanmayanlar dahil). Müşterinin kendisi aldığı ve spedisyonla giden siparişler ayrı satırda gösterilir.': 'Der kg-Bericht wird aus allen Aufträgen des Tages berechnet (auch nicht geplanten). Selbstabholung und Spedition stehen in eigenen Zeilen.',
    'Rotaları hesaplayınca tur listesi burada oluşur.': 'Nach der Routenberechnung erscheint hier die Tourenliste.', 'Rotaları hesaplayınca tur maliyetleri burada oluşur.': 'Nach der Routenberechnung erscheinen hier die Tourkosten.',
    'Düzeltmek için tıklayın': 'Zum Ändern klicken', 'Tarih': 'Datum', 'No': 'Nr.', 'TUR ROTASI': 'TOURROUTE', 'TUR SÜRÜCÜ': 'TOUR FAHRER', 'PLAKA': 'KENNZEICHEN', 'SAAT': 'UHRZEIT',
    'Süre (sa)': 'Dauer (Std.)', 'Yakıt+aşınma €': 'Kraftstoff+Verschleiß €', 'Şoför €': 'Fahrer €', 'KAPASİTE': 'KAPAZITÄT', 'GÜN': 'TAG',
    'Yük': 'Ladung', 'Yol': 'Strecke', 'Süre': 'Dauer', 'Dönüş': 'Rückkehr', 'Araç': 'Fahrzeug', 'sabit': 'fest',
    '— araç yok —': '— kein Fahrzeug —', '— şoför yok —': '— kein Fahrer —', ' (bugün yok)': ' (heute nicht da)', ' (bu araçta yetkisiz)': ' (für dieses Fahrzeug nicht berechtigt)',
    'Taşı…': 'Verschieben…', 'Yeni tur': 'Neue Tour', 'Araç / şoför atanmadı': 'Fahrzeug / Fahrer nicht zugeteilt', 'Google Maps\'te aç': 'In Google Maps öffnen', 'Şoför için kopyala': 'Für Fahrer kopieren',
    'Sürükleyip başka tura ya da bu turda başka sıraya bırakın': 'Auf eine andere Tour oder Position ziehen', ' (en yakın depo)': ' (nächstes Depot)', 'Toplam yol': 'Gesamtstrecke', 'Toplam yük': 'Gesamtladung',
    'Varış': 'Ankunft', 'Sıra': 'Nr.', 'MüsteriNo': 'Kundennr.', 'DEPO çıkış': 'DEPOT Abfahrt', 'DEPO dönüş': 'DEPOT Rückkehr', 'ATANMADI': 'NICHT ZUGETEILT',
    'Önce rotaları hesaplayın.': 'Bitte zuerst die Routen berechnen.',
    'Elle değişiklik uygulandı. Taşınan durak bırakıldığı sırada duruyor; en iyi sıra için "Sıralamaları yap"a basın.': 'Manuelle Änderung übernommen. Der verschobene Stopp steht an der abgelegten Position; für die beste Reihenfolge „Nur Reihenfolge neu“ klicken.',
    'Sıralamalar yapıldı. Turların içeriği, araçları ve şoförleri değişmedi.': 'Reihenfolgen optimiert. Inhalt, Fahrzeuge und Fahrer der Touren sind unverändert.',
    'Harita yüklenemedi (internet bağlantısı gerekli).': 'Karte konnte nicht geladen werden (Internetverbindung nötig).', 'Harita dosyası yüklenmedi': 'Kartendatei nicht geladen',
    ' (planlanmıyor)': ' (wird nicht geplant)', 'Planlanacak tur çıkmadı.': 'Es ergaben sich keine Touren.',
    'Excel kütüphanesi yüklenemedi; "kopyala" düğmeleriyle Excel\'e yapıştırabilirsiniz.': 'Excel-Bibliothek nicht geladen; Sie können über die „Kopieren“-Schaltflächen in Excel einfügen.',
    'Durak listesi': 'Stoppliste', 'Tur gününde olmayanları çıkar': 'Stopps ohne Tourtag entfernen', 'Haftalık tur listesine göre bugün gitmeyen durakları plandan çıkarır (kutucuktan geri alınabilir)': 'Entfernt Stopps, die laut Wochenplan heute nicht angefahren werden (per Kästchen rückgängig)',
    'Planlamaya dahil': 'In Planung', 'CRM Tur': 'ERP-Tour', 'Durum': 'Status', 'Koordinat': 'Koordinate', 'enlem, boylam': 'Breite, Länge',
    'Koordinat bulunamazsa ya da yanlışsa Google Maps\'te yeri sağ tıklayıp koordinatı kopyalayın ve "enlem, boylam" olarak yazın. Program bunu o müşteri için hatırlar.': 'Fehlt die Koordinate oder ist sie falsch: In Google Maps mit Rechtsklick die Koordinate kopieren und als „Breite, Länge“ eintragen. Das Programm merkt sie sich für diesen Kunden.',
    'en yakın': 'nächstes', 'Adresine en yakın depo olarak atandı': 'Als nächstgelegenes Depot zugeordnet', 'Tur listede yok': 'Tour nicht in Liste', 'İlk durak': 'Erster Stopp',
    'Ödeme notu: planlamada yok sayıldı': 'Zahlungshinweis: in der Planung ignoriert', 'Sabit tur': 'Feste Tour', 'Konum yok': 'Kein Standort', 'Manuel konum': 'Manueller Standort', 'Şifre sıfırlama e-postası henüz kullanılamıyor. Lütfen bizimle iletişime geçin.': 'Das Zurücksetzen per E-Mail ist noch nicht verfügbar. Bitte kontaktieren Sie uns.', 'Bağlantı geçersiz ya da süresi dolmuş. Yeni bir bağlantı isteyin.': 'Der Link ist ungültig oder abgelaufen. Bitte fordern Sie einen neuen Link an.', 'Mevcut şifre hatalı.': 'Aktuelles Passwort ist falsch.', '1 depo': '1 Depot', '1 araç': '1 Fahrzeug', '1 şoför': '1 Fahrer', '1 tur': '1 Tour', '1 durak': '1 Stopp', '1 sipariş': '1 Auftrag', '1 müşteri': '1 Kunde', 'Kurulum tamam:': 'Einrichtung abgeschlossen:', 'Geçersiz istek': 'Ungültige Anfrage', 'Geçersiz istek.': 'Ungültige Anfrage.', 'Geçersiz veri': 'Ungültige Daten', 'Geçersiz anahtar': 'Ungültiger Schlüssel', 'Geçersiz tarih': 'Ungültiges Datum', 'Bu bağlantıdan çok fazla kayıt yapıldı. Lütfen bir saat sonra tekrar deneyin.': 'Von dieser Verbindung wurden zu viele Konten angelegt. Bitte versuchen Sie es in einer Stunde erneut.', 'Analiz': 'Auswertung', 'Dönem': 'Zeitraum', '7 gün': '7 Tage', '30 gün': '30 Tage', '12 ay': '12 Monate', 'Göstergeler': 'Kennzahlen', 'Dikkat': 'Hinweise', 'Gidişat': 'Entwicklung', 'Depolar ve turlar': 'Depots und Touren', 'Maliyetler, günlük rapordaki maliyet varsayımlarıyla tahmin edilir. Rakamlar rotası hesaplanan günlerden gelir.': 'Die Kosten werden mit den Kostenannahmen aus dem Tagesbericht geschätzt. Die Zahlen stammen aus den Tagen, für die Routen berechnet wurden.', '30 gün ve 12 ay Standard paketinde. Start paketinde son 7 gün görünür.': '30 Tage und 12 Monate sind im Paket Standard enthalten. Im Paket Start sehen Sie die letzten 7 Tage.', 'Analiz yüklenemedi.': 'Auswertung konnte nicht geladen werden.', 'Maliyet / kg': 'Kosten / kg', 'km / ton': 'km / Tonne', 'kg / durak': 'kg / Stopp', 'Doluluk': 'Auslastung', 'Durak / tur': 'Stopps / Tour', 'Tahmini tur maliyeti bölü teslim edilen kg': 'Geschätzte Tourkosten geteilt durch gelieferte kg', 'Bir ton mal için sürülen km': 'Gefahrene km je Tonne Ware', 'Durak başına ortalama teslimat': 'Durchschnittliche Liefermenge je Stopp', 'Yük / araç kapasitesi': 'Ladung / Fahrzeugkapazität', 'Tur başına durak': 'Stopps je Tour', 'önceki döneme göre': 'zum Vorzeitraum', 'karşılaştırma yok': 'kein Vergleich', 'Planlanan gün': 'Geplante Tage', 'Sipariş vermeyen düzenli müşteriler': 'Stammkunden ohne Bestellung', 'Son 4 haftanın en az 3\'ünde sipariş verdi, son 7 günde vermedi.': 'In mindestens 3 der letzten 4 Wochen bestellt, in den letzten 7 Tagen nicht.', 'Düzenli müşterilerin hepsi sipariş verdi.': 'Alle Stammkunden haben bestellt.', 'Hacmi düşen müşteriler': 'Kunden mit sinkender Menge', 'Son 4 hafta, önceki 8 haftanın 4 haftalık ortalamasından en az %30 az.': 'Letzte 4 Wochen mindestens 30 % unter dem 4-Wochen-Durchschnitt der 8 Wochen davor.', 'Belirgin düşüş yok.': 'Kein deutlicher Rückgang.', 'Pahalı turlar': 'Teure Touren', 'Hedef için en az 10 günlük veri gerekir.': 'Für einen Zielwert werden Daten von mindestens 10 Tagen benötigt.', 'Hedefin çok üstünde tur yok.': 'Keine Tour deutlich über dem Ziel.', 'Henüz hedef yok.': 'Noch kein Zielwert.', 'Birleştirilebilecek turlar': 'Touren zum Zusammenlegen', 'Son 7 günde normalden çok az teslimat günü var (tatil?); bu kontrol atlandı.': 'In den letzten 7 Tagen gab es deutlich weniger Liefertage als üblich (Urlaub?); diese Prüfung wurde ausgelassen.', 'Birleştirme adayı yok.': 'Keine Kandidaten zum Zusammenlegen.', 'Grafik için en az 2 gün veri gerekir.': 'Für die Grafik werden Daten von mindestens 2 Tagen benötigt.', 'hedef': 'Ziel', 'hafta': 'Woche', 'Maliyet / kg (haftalık)': 'Kosten / kg (wöchentlich)', 'Maliyet / kg (günlük)': 'Kosten / kg (täglich)', 'km / ton (haftalık)': 'km / Tonne (wöchentlich)', 'km / ton (günlük)': 'km / Tonne (täglich)', 'Bu dönemde veri yok.': 'Keine Daten in diesem Zeitraum.', 'Veriler toplanıyor. Rotaları hesapladığınız her gün buraya otomatik eklenir; ilk rakamlar birkaç gün sonra anlamlı olur.': 'Daten werden gesammelt. Jeder Tag, für den Sie Routen berechnen, kommt automatisch hinzu; aussagekräftig werden die Zahlen nach einigen Tagen.', 'Bu dönemde planlanmış gün yok.': 'In diesem Zeitraum gibt es keine geplanten Tage.', 'Bu dönemde planlanmış gün yok. Daha uzun bir dönem seçin.': 'In diesem Zeitraum gibt es keine geplanten Tage. Wählen Sie einen längeren Zeitraum.', 'Geçersiz dönem': 'Ungültiger Zeitraum', 'Bu dönem Standard paketinde': 'Dieser Zeitraum ist im Paket Standard enthalten', 'Geçmiş günler': 'Frühere Tage', 'Arşivlenmiş günlerin turları ve raporu': 'Touren und Bericht archivierter Tage', 'Henüz arşivlenmiş gün yok. Rotaları hesapladığınız her gün burada otomatik saklanır.': 'Noch keine archivierten Tage. Jeder Tag, für den Sie Routen berechnen, wird hier automatisch gespeichert.', 'yalnız özet': 'nur Kennzahlen', 'Duraklar': 'Stopps', '1 satır': '1 Zeile', 'Yükleniyor…': 'Wird geladen…', 'Arşiv okunamadı.': 'Archiv konnte nicht geladen werden.', 'Günlük rapor (Excel)': 'Tagesbericht (Excel)', 'Tur planı (Excel)': 'Tourenplan (Excel)', 'Bu tarih arşivlenemez': 'Dieser Tag kann nicht archiviert werden', 'Bu gün için ayrıntı yok': 'Für diesen Tag gibt es keine Details', 'Sunucu hatası': 'Serverfehler', 'Servis yanıt vermedi': 'Dienst antwortet nicht', 'Rota servisi ayarlı değil': 'Routendienst nicht eingerichtet', 'Geçersiz koordinat': 'Ungültige Koordinate', 'Adres servisi ayarlı değil': 'Adressdienst nicht eingerichtet', 'Adres boş': 'Adresse leer', 'Oturum yok': 'Nicht angemeldet', 'https://sunucu/HanwareBusinessApi': 'https://server/HanwareBusinessApi', 'Almanya': 'Deutschland', 'Hollanda': 'Niederlande', 'Fransa': 'Frankreich', 'Belçika': 'Belgien', 'Avusturya': 'Österreich', 'İsviçre': 'Schweiz', 'Norveç': 'Norwegen', 'Danimarka': 'Dänemark', 'Lüksemburg': 'Luxemburg', 'Polonya': 'Polen', 'İtalya': 'Italien', 'Çekya': 'Tschechien', 'İsveç': 'Schweden', 'İspanya': 'Spanien', 'şehir': 'Ort',
    'Şehir merkezi (adres bulunamadı)': 'Ortsmitte (Adresse nicht gefunden)', 'Posta kodu merkezi (adres bulunamadı)': 'PLZ-Mitte (Adresse nicht gefunden)', 'Geri al': 'Rückgängig', 'Plandan çıkar': 'Aus dem Plan entfernen', 'Plandan çıkarıldı': 'Aus dem Plan entfernt', 'Sırayı sabitle': 'Position fixieren', 'Sıra sabit: "Sıralamaları yap" bu durağı yerinde bırakır. Kaldırmak için tıklayın.': 'Position fixiert: „Nur Reihenfolge neu“ lässt diesen Stopp an seiner Stelle. Zum Lösen klicken.', 'Oturum sona erdi, yeniden giriş yapın.': 'Sitzung abgelaufen, bitte erneut anmelden.', 'Konum değişikliği geri alındı.': 'Standortänderung rückgängig gemacht.', 'Ev numarası bulunamadı, konumu kontrol edin': 'Hausnummer nicht gefunden, Standort prüfen', 'Adres tam eşleşmedi, konumu kontrol edin': 'Adresse nicht eindeutig, Standort prüfen', 'kayıt': 'gespeichert', 'Kayıtlı konum': 'Gespeicherter Standort',
    'adres': 'Adresse', 'posta kodu': 'PLZ', 'manuel': 'manuell',
    'Müşteri kendisi alıyor': 'Selbstabholung', 'Spedisyon': 'Spedition', 'varmadan önce aranacak': 'vor Ankunft anrufen', 'Kısa turlar': 'Kurze Touren',
    'Harita ve yol verisi © OpenStreetMap katkıcıları. Posta kodu verisi: GeoNames (CC BY 4.0).': 'Karten- und Straßendaten © OpenStreetMap-Mitwirkende. PLZ-Daten: GeoNames (CC BY 4.0).',
    // planlama durum mesajları
    'Rota servisi ayarlı değil (sunucu yöneticisine bildirin).': 'Routendienst nicht eingerichtet (bitte den Administrator informieren).',
    'Hiçbir depo planlamaya açık değil. Depolar tablosunda en az birini işaretleyin.': 'Kein Depot ist zur Planung freigegeben. Markieren Sie mindestens eines in der Depottabelle.',
    'Planlanacak durak yok. Siparişleri okuyun ve listede en az bir durağı işaretleyin.': 'Keine Stopps zu planen. Lesen Sie die Aufträge ein und markieren Sie mindestens einen Stopp.',
    'Depo konumları bulunuyor…': 'Depotstandorte werden ermittelt…', 'HTL alımı için uygun şoför yok.': 'Kein passender Fahrer für die HTL-Abholung.',
    'HTL için boşta şoför kalmadı; tur listesindeki HTL satırına şoförü yazın.': 'Kein freier Fahrer für HTL; tragen Sie den Fahrer in der HTL-Zeile der Tourenliste ein.', 'HTL alımı için boş araç kalmadı.': 'Kein freies Fahrzeug für die HTL-Abholung.',
    'İnternet bağlantısı yok ya da servis engellendi. Bağlantıyı kontrol edip tekrar deneyin.': 'Keine Internetverbindung oder Dienst blockiert. Bitte Verbindung prüfen und erneut versuchen.',
    // Drive
    'Drive bağlantısı kurulmamış: Ayarlar → "Drive bağlantısı" alanına Apps Script adresini girin. O zamana kadar "Drive satırlarını kopyala" ile tabloya yapıştırabilirsiniz.': 'Drive-Verbindung nicht eingerichtet: Tragen Sie unter „Drive-Verbindung“ die Apps-Script-Adresse ein. Bis dahin können Sie mit „Drive-Zeilen kopieren“ in die Tabelle einfügen.',
    'Drive anahtarı girilmemiş: Ayarlar → "Drive bağlantısı" → Anahtar alanına Apps Script kodundaki TOKEN değerini yapıştırın.': 'Drive-Schlüssel fehlt: Tragen Sie unter „Drive-Verbindung“ → Schlüssel den TOKEN aus dem Apps-Script-Code ein.',
    'Drive\'a gönderildi (onay okunamadı). Tabloyu açıp bugünün satırlarını kontrol edin.': 'An Drive gesendet (Bestätigung nicht lesbar). Bitte die Tabelle öffnen und die Zeilen von heute prüfen.',
    // örnek ve başlangıç
    'Örnek veriler yüklü.': 'Beispieldaten geladen.', 'Kendi verinizi yapıştırıp "Verileri oku"ya basın.': 'Fügen Sie Ihre eigenen Daten ein und klicken Sie auf „Daten einlesen“.',
    'Günün siparişlerini (Excel/CSV ya da ERP ekranından kopyala-yapıştır) yükleyip "Verileri oku"ya basın.': 'Laden Sie die Aufträge des Tages (Excel/CSV oder per Kopieren aus dem ERP) und klicken Sie auf „Daten einlesen“.',
    'Başlamak için Ayarlar\'da deponuzu ve araçlarınızı girin, sonra günün siparişlerini yükleyin.': 'Tragen Sie zum Start unter Einstellungen Ihr Depot und Ihre Fahrzeuge ein und laden Sie dann die Aufträge des Tages.',
    // kurulum sihirbazı
    'Depolar': 'Depots', 'Araçlar ve şoförler': 'Fahrzeuge und Fahrer', 'Çalışma kuralları': 'Arbeitsregeln', 'Hazır': 'Fertig',
    'Turlar ve depolar (': 'Touren und Depots (', 'Bölünmez, yalnız sırası optimize edilir': 'Wird nicht aufgeteilt, nur die Reihenfolge wird optimiert', 'Yeni tur adı': 'Neuer Tourname',
    'Metin olarak düzenle ya da yapıştır': 'Als Text bearbeiten oder einfügen', 'Henüz tur yok. Siparişlerinizde tur adı yoksa bu listeye gerek yok.': 'Noch keine Touren. Haben Ihre Aufträge keinen Tournamen, wird diese Liste nicht gebraucht.',
    'Siparişlerinizde ERP tur adı varsa her turun hangi depodan çıktığını burada seçin. Listede olmayan tur en yakın depodan çıkar. "Sabit" tur bölünmez ve başka turla karıştırılmaz; yalnız durak sırası optimize edilir.': 'Haben Ihre Aufträge einen Tournamen aus dem ERP, wählen Sie hier, von welchem Depot jede Tour fährt. Eine Tour, die nicht in der Liste steht, fährt vom nächsten Depot. Eine „feste“ Tour wird nicht aufgeteilt und nicht mit anderen gemischt; nur die Reihenfolge wird optimiert.',
    'Her satır: tur adı, depo (depo tablosundaki adlardan biri ya da SPEDITION) ve isteğe bağlı SABİT sütunu. Excel\'den kopyalayıp yapıştırabilirsiniz.': 'Jede Zeile: Tourname, Depot (ein Name aus der Depot-Tabelle oder SPEDITION) und optional FEST. Sie können aus Excel kopieren und einfügen.',
    'Gelişmiş': 'Erweitert', 'İki çıkış arası bekleme (dk)': 'Wartezeit zwischen zwei Abfahrten (Min.)', 'Büyük araçtan (2,8 t ve üstü) sonra iki katı beklenir': 'Nach großen Fahrzeugen (ab 2,8 t) doppelt so lange',
    'Çoğu firma için varsayılan değerler uygundur. Her depoda önce büyük araçlar çıkar; ilk müşteriye en erken teslim saatinden önce varacak araç daha geç çıkar.': 'Für die meisten Betriebe passen die Standardwerte. In jedem Depot fahren große Fahrzeuge zuerst; ein Fahrzeug, das vor der frühesten Lieferzeit beim ersten Kunden wäre, fährt später ab.',
    'ERP turları': 'Touren aus dem ERP', 'Program turları oluşturur, ERP turları mümkün olduğunca korunur': 'Programm bildet die Touren, ERP-Touren bleiben möglichst erhalten',
    'Program turları serbestçe yeniden oluşturur': 'Programm bildet die Touren frei neu', 'Karma: ERP turları kalır, kapasite dolana kadar başka duraklar eklenir': 'Gemischt: ERP-Touren bleiben, bis zur Kapazität werden weitere Stopps ergänzt',
    'ERP turları aynen kalır, yalnız sıra optimize edilir': 'ERP-Touren bleiben unverändert, nur die Reihenfolge wird optimiert',
    'yeni': 'neu', 'Turları dosyadan yükle': 'Touren aus Datei laden',
    'Bugün kontrol et': 'Heute prüfen', 'Her şey yolunda': 'Alles in Ordnung', 'Kopyala': 'Kopieren',
    'Tur adı, şoför, plaka ve saat tıklanarak düzeltilebilir; kopyalama ve Excel düzeltilmiş hali kullanır.': 'Tourname, Fahrer, Kennzeichen und Uhrzeit lassen sich per Klick korrigieren; Kopieren und Excel nutzen die korrigierte Fassung.',
    'Sabit': 'Fest', 'Okunuyor…': 'Wird gelesen…', 'öneri': 'Vorschlag', '— depo seçin —': '— Depot wählen —', 'Tur adı elle ekle': 'Tourname von Hand', '+ Tur ekle': '+ Tour hinzufügen',
    'Sipariş dosyası': 'Auftragsdatei', 'Turları dosyadan bulun:': 'Touren aus einer Datei finden:', 'Sabit tur: bölünmez, yalnız sırası optimize edilir': 'Feste Tour: wird nicht aufgeteilt, nur die Reihenfolge wird optimiert',
    'Siparişlerimde tur adı yok (program turları kendisi oluşturur)': 'Meine Aufträge haben keinen Tournamen (das Programm bildet die Touren selbst)',
    'Dosyada "Tur" sütunu bulunamadı. Başlık satırında Tour ya da Tur yazan bir sütun olmalı.': 'In der Datei wurde keine Spalte „Tour“ gefunden. Die Kopfzeile braucht eine Spalte mit Tour.',
    'Siparişlerinizde ERP\'den gelen bir tur adı varsa (ör. "NORD 1"), her turun hangi depodan çıktığını burada bir kez belirleyin. Program bunu her gün kullanır; listede olmayan yeni bir tur en yakın depodan çıkar.': 'Wenn Ihre Aufträge einen Tournamen aus dem ERP haben (z. B. „NORD 1“), legen Sie hier einmal fest, von welchem Depot jede Tour fährt. Das Programm nutzt das jeden Tag; eine neue Tour, die nicht in der Liste steht, fährt vom nächsten Depot.',
    'ERP\'nizden birkaç günlük sipariş listesini (Excel/CSV, tur sütunuyla) seçin. Program bütün turları listeler ve adreslere göre bir depo önerir; siz yalnız kontrol edersiniz.': 'Wählen Sie eine Auftragsliste aus Ihrem ERP über einige Tage (Excel/CSV, mit Tour-Spalte). Das Programm listet alle Touren und schlägt nach den Adressen ein Depot vor; Sie prüfen nur.',
    'Sonra yaparım': 'Später', 'Geri': 'Zurück', 'İleri': 'Weiter', 'Kaydet ve başla': 'Speichern und starten',
    'Araçlarınızın sabah çıkıp akşam döndüğü depoları girin. Adresi "Sokak No, Posta kodu Şehir, Ülke" şeklinde yazın; program depoyu haritada bu adresle bulur.': 'Geben Sie die Depots ein, von denen Ihre Fahrzeuge morgens abfahren und zu denen sie abends zurückkehren. Adresse als „Straße Nr., PLZ Ort, Land“ – damit findet das Programm das Depot auf der Karte.',
    'Depo adı': 'Depotname', 'Adres': 'Adresse', 'Bu depo buradan planlanır': 'Dieses Depot wird hier geplant', 'ör. KÖLN': 'z. B. KÖLN', 'ör. Domstraße 1, 50668 Köln, Deutschland': 'z. B. Domstraße 1, 50668 Köln, Deutschland',
    '+ Depo ekle ': '+ Depot hinzufügen', 'Sil': 'Löschen', 'ör. Thomas Müller, Jan Weber': 'z. B. Thomas Müller, Jan Weber', 'ör. K AB 123': 'z. B. K AB 123', 'Şoförler': 'Fahrer', 'Kapasite (kg)': 'Kapazität (kg)',
    'Her araç için plaka, taşıyabileceği en fazla yük (kg) ve o aracı kullanabilen şoförleri yazın. Toplam ağırlığı değil, taşıma kapasitesini yazın: 3,5 t\'luk bir Sprinter yaklaşık 1.100 kg taşır. Şoför adlarını virgülle ayırın; bir şoför birden fazla araçta yazılabilir. Program her tura, o aracı kullanabilen ve o gün çalışan bir şoför verir.': 'Geben Sie für jedes Fahrzeug Kennzeichen, maximale Zuladung (kg) und die berechtigten Fahrer ein. Bitte die Nutzlast angeben, nicht das zulässige Gesamtgewicht: Ein 3,5-t-Sprinter lädt etwa 1.100 kg. Mehrere Fahrer durch Komma trennen; ein Fahrer darf bei mehreren Fahrzeugen stehen. Jede Tour erhält einen berechtigten Fahrer, der an dem Tag arbeitet.',
    'Bu değerler her gün kullanılır; sonra Ayarlar\'dan değiştirebilirsiniz.': 'Diese Werte gelten täglich; Sie können sie später unter Einstellungen ändern.',
    'İlk araç çıkış saati': 'Abfahrt erstes Fahrzeug', 'Müşteriye en erken teslim': 'Früheste Lieferung beim Kunden', 'Durak başına süre (dk)': 'Standzeit je Stopp (Min.)',
    'Durakta geçen süre (dk)': 'Standzeit je Stopp (Min.)', '+ her 100 kg için ek süre (dk)': '+ Zusatzzeit je 100 kg (Min.)',
    'Uzak turlarda en uzun süre (saat)': 'Längste Dauer bei Ferntouren (Std.)', 'Harita süresine eklenecek pay (%)': 'Zuschlag auf die Kartenfahrzeit (%)',
    '"Uzak tur": depodan kuş uçuşu 180 km\'den uzak durağı olan tur.': '„Ferntour“: Tour mit einem Stopp, der Luftlinie mehr als 180 km vom Depot entfernt ist.',
    'ör. 3500': 'z. B. 3500',
    'Müşteri no, Müşteri adı, Ülke, Posta kodu, Şehir, Sokak (varsa), Tur (varsa), Ağırlık, Belge no, Not (teslim saati notları okunur).': 'Kundennr., Kundenname, Land, PLZ, Ort, Straße (falls vorhanden), Tour (falls vorhanden), Gewicht, Belegnr., Notiz (Hinweise zur Lieferzeit werden gelesen).',
    'Her şeyi sonra Ayarlar\'dan değiştirebilirsiniz.': 'Alles lässt sich später unter Einstellungen ändern.',
    'En uzun tur süresi (saat)': 'Längste Tourdauer (Std.)', 'Yol süresine eklenecek pay (%)': 'Zuschlag auf die Fahrzeit (%)',
    'En az bir depo girin.': 'Bitte mindestens ein Depot eingeben.', 'Her deponun bir adı olmalı.': 'Jedes Depot braucht einen Namen.', 'İki depo aynı adı taşıyamaz.': 'Zwei Depots dürfen nicht gleich heißen.',
    'En az bir depoda "Planla" işaretli olmalı.': 'Mindestens ein Depot muss „Planen“ markiert haben.', 'En az bir araç girin.': 'Bitte mindestens ein Fahrzeug eingeben.', 'Her aracın plakası olmalı.': 'Jedes Fahrzeug braucht ein Kennzeichen.',
    'En uzun tur süresi en az 1 saat olmalı.': 'Die längste Tourdauer muss mindestens 1 Stunde betragen.',
    // giriş, kayıt, hesap
    'Giriş · Tur Planlayıcı': 'Anmelden · Tourenplaner', 'Kayıt · Tur Planlayıcı': 'Registrieren · Tourenplaner', 'Hesap · Tur Planlayıcı': 'Konto · Tourenplaner',
    'Hesabınıza giriş yapın.': 'Melden Sie sich an.', 'E-posta': 'E-Mail', 'Şifre': 'Passwort', 'Giriş yap': 'Anmelden', 'Hesabınız yok mu?': 'Noch kein Konto?', 'Firma hesabı oluşturun': 'Firmenkonto anlegen',
    'Hesabınız silindi.': 'Ihr Konto wurde gelöscht.', 'Firma hesabı oluşturun ve tur planlamaya başlayın.': 'Legen Sie ein Firmenkonto an und starten Sie mit der Tourenplanung.',
    'Firma adı': 'Firmenname', 'Şifre (en az 10 karakter)': 'Passwort (mind. 10 Zeichen)', 'Şifre tekrar': 'Passwort wiederholen', 'Hesap oluştur': 'Konto anlegen',
    'Hesap oluşturarak': 'Mit dem Anlegen des Kontos bestätigen Sie, die', '\'ı okuduğunuzu onaylarsınız.': ' gelesen zu haben.', 'Datenschutzerklärung': 'Datenschutzerklärung',
    'Zaten hesabınız var mı?': 'Schon ein Konto?', 'Giriş yapın': 'Anmelden', 'Şifreler aynı değil.': 'Die Passwörter stimmen nicht überein.', 'Bir hata oluştu.': 'Es ist ein Fehler aufgetreten.', 'Sunucuya ulaşılamadı.': 'Server nicht erreichbar.',
    '← Planlayıcıya dön': '← Zurück zum Planer', 'Verilerinizi indirin': 'Daten herunterladen',
    'Firma ayarlarınız, müşteri listeniz, siparişleriniz ve kayıtlı konumlarınız tek bir JSON dosyası olarak.': 'Ihre Einstellungen, Kundenliste, Aufträge und gespeicherten Standorte als eine JSON-Datei.',
    'Verilerimi indir': 'Meine Daten herunterladen', 'Hesabı sil': 'Konto löschen',
    'Firma hesabının sahibi silerse firmanın tüm verileri ve tüm kullanıcıları kalıcı olarak silinir. Sahip olmayan bir kullanıcı silerse yalnız kendi kullanıcısı silinir. Yedeklerden de en geç 14 gün içinde kalkar. Geri alınamaz.': 'Löscht der Inhaber des Firmenkontos, werden alle Daten und alle Benutzer der Firma dauerhaft gelöscht. Löscht ein anderer Benutzer, wird nur sein eigener Zugang gelöscht. Aus Sicherungen verschwinden die Daten spätestens nach 14 Tagen. Dies kann nicht rückgängig gemacht werden.',
    'Şifreniz': 'Ihr Passwort', 'Onay için büyük harflerle SİL yazın': 'Zur Bestätigung LÖSCHEN in Großbuchstaben eingeben', 'Hesabı kalıcı olarak sil': 'Konto endgültig löschen',
    'Onay için SİL yazın.': 'Zur Bestätigung LÖSCHEN eingeben.', 'Şifre hatalı.': 'Passwort falsch.',
    // sunucu hata mesajları
    'Firma adını yazın.': 'Bitte Firmennamen eingeben.', 'Lütfen kalıcı bir iş e-posta adresi kullanın.': 'Bitte verwenden Sie eine dauerhafte geschäftliche E-Mail-Adresse.', 'E-posta adresinizi henüz doğrulamadınız.': 'Bitte bestätigen Sie zuerst Ihre E-Mail-Adresse.', 'Lütfen iki dakika bekleyip tekrar deneyin.': 'Bitte warten Sie zwei Minuten und versuchen Sie es dann erneut.', 'Bugün çok fazla bağlantı istendi. Lütfen yarın tekrar deneyin.': 'Heute wurden zu viele Links angefordert. Bitte versuchen Sie es morgen erneut.', 'E-posta servisi şu an kullanılamıyor. Lütfen bizimle iletişime geçin.': 'Der E-Mail-Versand ist derzeit nicht verfügbar. Bitte kontaktieren Sie uns.', 'E-posta şu an gönderilemedi. Lütfen birkaç dakika sonra tekrar deneyin.': 'Die E-Mail konnte gerade nicht gesendet werden. Bitte versuchen Sie es in einigen Minuten erneut.', 'Geçerli bir e-posta adresi yazın.': 'Bitte eine gültige E-Mail-Adresse eingeben.', 'Şifre en az 10 karakter olmalı.': 'Das Passwort muss mindestens 10 Zeichen haben.',
    'Bu e-posta ile zaten bir hesap var. Giriş yapın.': 'Für diese E-Mail gibt es bereits ein Konto. Bitte anmelden.', 'E-posta veya şifre hatalı.': 'E-Mail oder Passwort falsch.',
    'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.': 'Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.', 'Çok fazla istek; bir dakika sonra tekrar deneyin.': 'Zu viele Anfragen; bitte in einer Minute erneut versuchen.',
    // günler
    'Pazar': 'Sonntag', 'Pazartesi': 'Montag', 'Salı': 'Dienstag', 'Çarşamba': 'Mittwoch', 'Perşembe': 'Donnerstag', 'Cuma': 'Freitag', 'Cumartesi': 'Samstag', 'Pazar': 'Sonntag',
    'Depolarınızı ve araçlarınızı girip aynı gün planlamaya başlayın.': 'Depots und Fahrzeuge eingeben und noch am selben Tag mit der Planung beginnen.',
    'TUR': 'TOUR', 'Toplam €': 'Gesamt €', 'TOPLAM': 'GESAMT', 'DEPOSU BELİRSİZ': 'OHNE DEPOT', 'MÜŞTERİ KENDİSİ ALIYOR': 'SELBSTABHOLUNG', 'SPEDİSYON': 'SPEDITION', 'KG': 'KG',
    'GÜNLÜK MAL CIKIS DETAYLI KG RAPORU': 'TÄGLICHER WARENAUSGANG – KG-BERICHT', 'Taşı': 'Verschieben', 'Çıkış → dönüş': 'Abfahrt → Rückkehr', 'Belge': 'Beleg',
    'Durağı başka tura taşı (ya da satırı sürükleyip başka turun üzerine bırakın)': 'Stopp auf eine andere Tour verschieben (oder die Zeile auf eine andere Tour ziehen)',
    "WSC alımı genelde çarşamba veya perşembe; işaretlenince HTL satırı 'HTL +WSC+HTL' olur": "WSC-Abholung meist mittwochs oder donnerstags; markiert wird die HTL-Zeile zu 'HTL +WSC+HTL'",
    'K AB 123\t12000\tThomas Müller, Jan Weber\nK AB 456\t3500\tLena Koch (DEPO 2)': 'K AB 123\t12000\tThomas Müller, Jan Weber\nK AB 456\t3500\tLena Koch (DEPOT 2)',
    'Tur Listesi': 'Tourenliste', 'KG Raporu': 'kg-Bericht', 'Maliyet': 'Kosten', 'Plaka': 'Kennzeichen', 'PK': 'PLZ', 'BelgeNo': 'Belegnr.',
    'YIL': 'JAHR', 'AY': 'MONAT', 'HAFTA': 'WOCHE', 'TONAJ': 'TONNAGE', 'Top Km': 'Gesamt km',
    'Adres servisleri şu an yanıt vermiyor. Kayıtlı müşteriler kayıtlı konumla planlandı.': 'Die Adressdienste antworten gerade nicht. Gespeicherte Kunden wurden mit gespeichertem Standort geplant.',
    '(en yakın depo)': '(nächstes Depot)', '(müşteriye sabit)': '(Kunde fest)', '(tura sabit)': '(Tour fest)', '(tur listesine göre)': '(laut Tourliste)', 'en yakın depo': 'nächstes Depot', 'Tur listesine ekle': 'In Tour-Liste übernehmen', 'Tur listesi değişti; plan silindi. Lütfen yeniden planlayın.': 'Tour-Liste geändert; der Plan wurde verworfen. Bitte neu planen.',
    'Bu turlar hangi depodan çıkıyor? Seçin, listeye eklensin:': 'Von welchem Depot fahren diese Touren? Auswählen und in die Liste übernehmen:',
    'Hanware beklenmeyen bir yanıt verdi (JSON değil).': 'Hanware hat unerwartet geantwortet (kein JSON).', 'Hanware yanıtları çok büyük.': 'Die Hanware-Antworten sind zu groß.',
    'Adres ya da kullanıcı adı değiştiği için Web-API şifresini yeniden girin.': 'Da Adresse oder Benutzername geändert wurden, bitte das Web-API-Passwort erneut eingeben.',
    'örn.': 'z. B.', 'Hanware': 'Hanware', 'Siparişleri Hanware\'den al': 'Aufträge aus Hanware holen', 'Bağlantı ayarları': 'Verbindungseinstellungen',
    'Teslim tarihindeki belgeler Hanware\'den alınır. Bağlantı:': 'Die Belege des Lieferdatums werden aus Hanware geholt. Verbindung:',
    'Hanware Business API bilgilerinizi girin. Şifre şifreli saklanır ve bir daha ekranda gösterilmez. Kaydetmeden önce bağlantı denenir.': 'Geben Sie Ihre Zugangsdaten zur Hanware Business API ein. Das Passwort wird verschlüsselt gespeichert und nie wieder angezeigt. Vor dem Speichern wird die Verbindung getestet.',
    'Hanware API adresi *': 'Hanware-API-Adresse *', 'Web-API kullanıcı adı *': 'Web-API-Benutzername *', 'Web-API şifresi *': 'Web-API-Passwort *', 'Belge türü': 'Belegart',
    'İrsaliyeler (Lieferscheine)': 'Lieferscheine', 'Siparişler (Aufträge)': 'Aufträge', 'Satış siparişleri (Aufträge)': 'Aufträge (Verkauf)', 'Belgelerde toplam ağırlık yok; ağırlık ürün satırlarından (artikel ağırlığı × miktar) hesaplandı. Kontrol edin.': 'Die Belege enthalten kein Gesamtgewicht; das Gewicht wurde aus den Positionen berechnet (Artikelgewicht × Menge). Bitte prüfen.', 'Faturalar (Rechnungen)': 'Rechnungen',
    'Kaydet ve bağlantıyı dene': 'Speichern und Verbindung testen', 'Vazgeç': 'Abbrechen', 'Bağlantıyı kaldır': 'Verbindung entfernen',
    'Hanware bağlantısını firma hesabının sahibi kurabilir.': 'Die Hanware-Verbindung kann der Inhaber des Firmenkontos einrichten.',
    '(değişmeyecekse boş bırakın)': '(leer lassen, wenn unverändert)', 'Hanware bağlantısı kuruldu.': 'Hanware-Verbindung eingerichtet.',
    'Hanware bağlantısı ve kayıtlı şifre silinsin mi?': 'Hanware-Verbindung und gespeichertes Passwort löschen?', 'Önce teslim tarihini seçin.': 'Bitte zuerst das Lieferdatum wählen.',
    'Önce "Siparişleri Hanware\'den al"a basın.': 'Klicken Sie zuerst auf „Aufträge aus Hanware holen“.',
    'Hanware bağlantısı kurulmamış.': 'Die Hanware-Verbindung ist nicht eingerichtet.', 'Geçersiz tarih.': 'Ungültiges Datum.', 'Bir hata oluştu.': 'Es ist ein Fehler aufgetreten.',
    'Geçerli bir Hanware adresi yazın (https://… ile başlamalı).': 'Bitte eine gültige Hanware-Adresse eingeben (muss mit https://… beginnen).',
    'Hanware Web-API kullanıcı adını yazın.': 'Bitte den Hanware-Web-API-Benutzernamen eingeben.', 'Hanware Web-API şifresini yazın.': 'Bitte das Hanware-Web-API-Passwort eingeben.', 'Şifre çok uzun.': 'Passwort zu lang.',
    'Bu ayarı yalnız firma hesabının sahibi değiştirebilir.': 'Nur der Inhaber des Firmenkontos kann diese Einstellung ändern.',
    'Bu adrese bağlanılamaz (iç ağ adresi). Hanware\'in internetten erişilen adresini girin.': 'Diese Adresse ist nicht erlaubt (internes Netz). Geben Sie die über das Internet erreichbare Hanware-Adresse ein.',
    'Hanware zamanında yanıt vermedi. Daha sonra tekrar deneyin.': 'Hanware hat nicht rechtzeitig geantwortet. Bitte später erneut versuchen.', 'Hanware yanıtı çok büyük.': 'Die Hanware-Antwort ist zu groß.',
    'Hanware adresi bulunamadı. Adresi kontrol edin.': 'Hanware-Adresse nicht gefunden. Bitte prüfen.', 'Hanware sunucusuna ulaşılamadı. Adresi ve internet bağlantısını kontrol edin.': 'Hanware-Server nicht erreichbar. Bitte Adresse und Internetverbindung prüfen.',
    'Hanware kullanıcı adı veya şifresi hatalı (Web-API erişimi).': 'Hanware-Benutzername oder -Passwort falsch (Web-API-Zugang).', 'Hanware bu işlem için yetki vermiyor.': 'Hanware erlaubt diesen Vorgang nicht.',
    'Hanware\'de bu adres bulunamadı. Adresin API adresi olduğunu kontrol edin (ör. https://sunucu/HanwareBusinessApi).': 'Diese Adresse gibt es in Hanware nicht. Prüfen Sie, ob es die API-Adresse ist (z. B. https://server/HanwareBusinessApi).',
    'Hanware istek sınırı aşıldı; bir dakika sonra tekrar deneyin.': 'Hanware-Anfragelimit überschritten; bitte in einer Minute erneut versuchen.', 'Hanware yanıtı beklenen biçimde değil.': 'Die Hanware-Antwort hat ein unerwartetes Format.',
    'Kayıtlı Hanware şifresi okunamadı; ayarlardan şifreyi yeniden girin.': 'Gespeichertes Hanware-Passwort nicht lesbar; bitte in den Einstellungen neu eingeben.',
    'Sunucuda VERI_ANAHTARI ayarlı değil; yönetici .env dosyasına eklemeli.': 'Auf dem Server fehlt VERI_ANAHTARI; der Administrator muss ihn in der .env-Datei eintragen.',
    'Çok fazla istek; bir dakika sonra tekrar deneyin.': 'Zu viele Anfragen; bitte in einer Minute erneut versuchen.', 'Hanware': 'Hanware',
    '(arandı / bu hafta yok)': '(angerufen / diese Woche nicht)', '(arandı / bu hafta yok işaretle)': '(als angerufen / diese Woche nicht markieren)',
  }, pat: [
    ['{0} tur araçsız', '{0} Touren ohne Fahrzeug'], ['{0} tur şoförsüz', '{0} Touren ohne Fahrer'], ['{0} tur aşırı yüklü', '{0} Touren überladen'], ['{0} tur çok uzun', '{0} Touren zu lang'],
    ['{0} durak gecikiyor', '{0} Stopps verspätet'], ['{0} durak', '{0} Stopps'], ['Hedef (son 90 gün ort.): {0} €', 'Ziel (Ø letzte 90 Tage): {0} €'], ['{0} tane daha', '{0} weitere'], ['son: {0} · ort. {1} kg', 'zuletzt: {0} · Ø {1} kg'], ['{0} kg → {1} kg ({2} %)', '{0} kg → {1} kg ({2} %)'], ['Maliyet / kg hedefin 1,5 katından fazla (hedef {0} €).', 'Kosten / kg über dem 1,5-fachen des Ziels (Ziel {0} €).'], ['{0} €/kg · {1} kg', '{0} €/kg · {1} kg'], ['{0} / {1} kg · küçük tur {2} €', '{0} / {1} kg · kleinere Tour {2} €'], ['veri {0} tarihinden beri', 'Daten seit {0}'], ['Bu kontrol için {0} haftalık veri gerekir (şu an {1} gün).', 'Für diese Prüfung werden Daten von {0} Wochen benötigt (bisher {1} Tage).'], ['Aynı gün aynı depodan, ikisi de yarıdan az dolu; toplam yük büyük araca, toplam süre {0} saate sığıyor.', 'Gleicher Tag, gleiches Depot, beide weniger als halb voll; Ladung passt in das größere Fahrzeug, Gesamtdauer in {0} Stunden.'], ['{0} satır', '{0} Zeilen'], ['kayıt: {0}', 'gespeichert: {0}'], ['Bu günün ayrıntıları {0} gün sonra silindi; yalnız özet rakamlar duruyor.', 'Die Details dieses Tages wurden nach {0} Tagen gelöscht; nur die Kennzahlen sind noch vorhanden.'], ['Ayrıntılar {0} gün, özet rakamlar {1} gün saklanır.', 'Details werden {0} Tage, Kennzahlen {1} Tage gespeichert.'], ['{0} durağın konumu yok (planlanmadı)', '{0} Stopps ohne Standort (nicht geplant)'], ['{0} durağın adresinde sorun var', '{0} Stopps mit Adressproblem'], ['{0} tur listede yok', '{0} Touren nicht in der Tourenliste'], ['{0} sipariş spedisyonla', '{0} Aufträge per Spedition'], ['depo atanmamış {0}', 'ohne Depot {0}'], ['Tur {0}: {1} €/kg (ort. {2})', 'Tour {0}: {1} €/kg (Ø {2})'],
    ['{0} yeni tur eklendi (işaretli). Depoyu kontrol edin.', '{0} neue Touren übernommen (markiert). Bitte das Depot prüfen.'], ['{0} tur dosyaya göre değişti (işaretli).', '{0} Touren laut Datei geändert (markiert).'], ['Dosyadaki şu depolar tanımlı değil: {0}. Önceki adımda depo olarak ekleyin ya da bu turlar için depo seçin.', 'Diese Depots aus der Datei sind nicht angelegt: {0}. Legen Sie sie im vorherigen Schritt als Depot an oder wählen Sie für diese Touren ein Depot.'], ['Dosyadaki şu depolar ayarlarda yok: {0}. Bu turlar depo eklenene kadar planlanmaz; depoyu Einstellungen → Depots altında ekleyin.', 'Diese Depots aus der Datei gibt es in den Einstellungen nicht: {0}. Diese Touren werden erst geplant, wenn das Depot angelegt ist; legen Sie es unter Einstellungen → Depots an.'],
    ['{0} tur için adres bulunamadı, ana depo seçildi.', 'Für {0} Touren wurde keine Adresse gefunden; das Hauptdepot wurde gewählt.'],
    ['Dosyadaki {0} turun hepsi zaten listede.', 'Alle {0} Touren aus der Datei stehen schon in der Liste.'],
    ['Her tura bir depo seçin. Depo seçilmemiş tur: {0}', 'Bitte jeder Tour ein Depot zuordnen. Ohne Depot: {0}'],
    ['{0} yeni tur bulundu.', '{0} neue Touren gefunden.'],
    ['Depolar tablosunda olmayan depo: {0}. Bu turların siparişleri planlanmaz.', 'Depot nicht in der Depot-Tabelle: {0}. Aufträge dieser Touren werden nicht geplant.'],
    ['Anlaşılamayan satırlar ({0}): {1}. Her satır: tur adı, sonra Depolar tablosundaki depo adı.', 'Nicht erkannte Zeilen ({0}): {1}. Jede Zeile: Tourname, danach der Depotname aus der Depot-Tabelle.'],
    ['{0}: yeni konum kaydedildi. Rotayı güncellemek için yeniden planlayın.', '{0}: neuer Standort gespeichert. Für eine aktualisierte Route bitte neu planen.'],
    ['Deneme sürümü: {0} gün kaldı.', 'Testphase: noch {0} Tage.'],
    ['Deneme süreniz doldu. Verileriniz {0} tarihine kadar saklanır.', 'Ihre Testphase ist abgelaufen. Ihre Daten bleiben bis {0} gespeichert.'],
    ['Paketiniz: {0}', 'Ihr Paket: {0}'],
    ['Kaydedilemedi ({0}). Tekrar deneyin.', 'Speichern fehlgeschlagen ({0}). Bitte erneut versuchen.'],
    ['Deneme sürümü {0} tarihinde bitiyor ({1} gün kaldı).', 'Die Testphase endet am {0} (noch {1} Tage).'],
    ['Tur gününde olmayanları çıkar ({0})', 'Stopps ohne Tourtag entfernen ({0})'],
    ['Sipariş hatırlatma: bugün beklenen {0} müşterinin hepsinin siparişi dosyada var.', 'Bestellerinnerung: Alle {0} heute erwarteten Kunden haben einen Auftrag in der Datei.'],
    ['Siparişi beklenen ama dosyada olmayan {0} müşteri ({1}):', '{0} erwartete Kunden ohne Auftrag in der Datei ({1}):'],
    ['Sipariş hatırlatma: eksikler kontrol edildi ({0}).', 'Bestellerinnerung: Fehlende Kunden geprüft ({0}).'],
    ['{0}: {1} araç, {2} şoför', '{0}: {1} Fahrzeuge, {2} Fahrer'],
    ['{0} deposunun araçları var. Depo yine de silinsin mi?', 'Depot {0} hat Fahrzeuge. Trotzdem löschen?'],
    ['Planlamaya al ({0} sipariş, {1} kg)', 'In die Planung übernehmen ({0} Aufträge, {1} kg)'],
    ['Geçen seferkileri ekle ({0})', 'Aufträge vom {0} hinzufügen'],
    ['"{0}" ({1}) zaten kayıtlı. Bilgileri yeni girdiklerinizle güncellensin mi?', '„{0}“ ({1}) ist bereits gespeichert. Mit den neuen Angaben aktualisieren?'],
    ['Dosya okunamadı: {0}', 'Datei konnte nicht gelesen werden: {0}'], ['Excel dosyası okunamadı: {0}', 'Excel-Datei konnte nicht gelesen werden: {0}'],
    ['{0} müşteri satırı okundu; {1} müşteri eklendi ya da güncellendi.', '{0} Kundenzeilen eingelesen; {1} Kunden hinzugefügt oder aktualisiert.'], ['Toplam {0} müşteri.', 'Insgesamt {0} Kunden.'],
    ['Dosyada {0} teslim tarihi var; {1} alındı (üstteki tarihten değiştirebilirsiniz).', 'Die Datei enthält {0} Liefertermine; {1} wurde übernommen (oben änderbar).'],
    ['{0} satır okundu ({1}) → {2} müşteri.', '{0} Zeilen eingelesen ({1}) → {2} Kunden.'],
    ['Planlanacak: {0} durak, {1} kg ({2}).', 'Zu planen: {0} Stopps, {1} kg ({2}).'], ['Planlanacak: {0} durak, {1} kg.', 'Zu planen: {0} Stopps, {1} kg.'],
    ['Tur gününde olmayan {0} müşteri var (durak listesinde işaretli).', '{0} Kunden ohne Tourtag (in der Stoppliste markiert).'],
    ['Listede olmayan turlar ({0}) adrese göre en yakın depoya verilecek.', 'Touren ohne Eintrag in der Liste ({0}) werden nach Adresse dem nächsten Depot zugeordnet.'],
    ['Bulunamayan sütunlar: {0} (eşleştirme ekranına bakın).', 'Nicht gefundene Spalten: {0} (siehe Zuordnung).'],
    ['{0} durağın adres verisinde sorun var (Veri kontrolü kutusuna bakın).', 'Bei {0} Stopps gibt es Adressprobleme (siehe Datenprüfung).'],
    ['[{0} yüklendi]', '[{0} geladen]'], ['{0}. satır', '{0}. Zeile'], ['{0} (örn. {1})', '{0} (z. B. {1})'],
    ['Seçilmesi gereken: {0}', 'Bitte auswählen: {0}'], ['Aynı sütun birden fazla alana seçilmiş: {0}', 'Dieselbe Spalte ist mehreren Feldern zugeordnet: {0}'],
    ['Veri kontrolü: {0} durağın adresinde sorun var', 'Datenprüfung: Adressprobleme bei {0} Stopps'], ['{0} kayıtlı adres düzeltmesi uygulanıyor.', '{0} gespeicherte Adresskorrekturen werden angewendet.'],
    ['Ülke tanınmadı: "{0}"', 'Land nicht erkannt: „{0}“'], ['Posta kodu {0} biçimine uymuyor: "{1}"', 'PLZ passt nicht zum Format {0}: „{1}“'], ['{0} posta koduna benziyor, ülkeyi kontrol edin.', 'Sieht aus wie eine PLZ aus {0}, bitte Land prüfen.'],
    ['Posta kodu "{0}" geçersiz ({1}, örnek: {2})', 'PLZ „{0}“ ist ungültig ({1}, Beispiel: {2})'], ['Daha çok {0} posta koduna benziyor, ülkeyi kontrol edin.', 'Passt eher zu {0}, bitte Land prüfen.'],
    ['{0}: iğne yanlış yerdeyse doğru yere sürükleyin. Program bu konumu o müşteri için hatırlar.', '{0}: Steht die Nadel falsch, ziehen Sie sie an die richtige Stelle. Das Programm merkt sich den Standort für diesen Kunden.'],
    ['{0}: haritada doğru yere tıklayın. Program bu konumu o müşteri için hatırlar.', '{0}: Klicken Sie auf der Karte auf die richtige Stelle. Das Programm merkt sich den Standort für diesen Kunden.'],
    ['Posta kodu {0} mevcut değil ({1})', 'PLZ {0} gibt es nicht ({1})'], ['Posta kodu {0} "{1}" şehrine ait değil, şuraya ait: {2}', 'PLZ {0} gehört nicht zu „{1}“, sondern zu {2}'],
    ['Posta kodu {0} {1} listesinde yok', 'PLZ {0} ist in der Liste {1} nicht vorhanden'], ['Posta kodu {0} "{1}" ile uyuşmuyor (listede: {2})', 'PLZ {0} passt nicht zu „{1}“ (laut Liste: {2})'],
    ["Bulunamayan zorunlu alanlar: {0}. Hangi sütunda olduklarını yukarıdan seçin.", "Nicht gefundene Pflichtfelder: {0}. Bitte oben die passende Spalte auswählen."], ["Sütunlar tanınamadı. Aşağıdaki önizlemede her sütunun üstünden ne olduğunu seçin. Eksik: {0}.", "Spalten nicht erkannt. Bitte in der Vorschau unten über jeder Spalte auswählen, was sie enthält. Es fehlt: {0}."],
    ["Düzeltilmiş adres: {0}", "Korrigierte Adresse: {0}"], ["Önceki konuma uzaklık: {0} km", "Abstand zum bisherigen Standort: {0} km"], ["Konum {0} posta kodu bölgesinden {1} km uzakta. Lütfen kontrol edin.", "Der Standort liegt {1} km vom PLZ-Gebiet {0} entfernt. Bitte prüfen."], ["{0}: konum kaydedildi. Bu müşteri sonraki dosyalarda da bu konumla gelir.", "{0}: Standort gespeichert. Der Kunde kommt auch in künftigen Dateien mit diesem Standort."], ["{0}: kayıtlı düzeltme silindi; konum bir sonraki planlamada adresten bulunur.", "{0}: Gespeicherte Korrektur gelöscht; der Standort wird bei der nächsten Planung aus der Adresse ermittelt."], ["{0}: konum yanlışsa durak listesinde \"Adresi düzelt\"e basın.", "{0}: Ist der Standort falsch, klicken Sie in der Stoppliste auf „Adresse korrigieren“."],
    ['Adres: {0}', 'Adresse: {0}'], ['{0} deposu', 'Depot {0}'], ['{0} sa {1} dk', '{0} Std. {1} Min.'], ['{0} DEPO', 'DEPOT {0}'],
    ['· {0} durak · {1} kg', '· {0} Stopps · {1} kg'], ['Tur günü değil (normal günü: {0})', 'Kein Tourtag (üblich: {0})'],
    ['En geç {0}', 'Spätestens {0}'], ['Açılış {0}', 'Öffnung {0}'], ['açılış {0}', 'Öffnung {0}'], ['Durak süresi {0} dk', 'Standzeit {0} Min.'], ['Durak süresi {0}', 'Standzeit {0}'], ['{0} (bugün yok)', '{0} (heute nicht da)'], ['{0} (bu araçta yetkisiz)', '{0} (für dieses Fahrzeug nicht berechtigt)'], ['{0} (bugün yok) (bu araçta yetkisiz)', '{0} (heute nicht da) (für dieses Fahrzeug nicht berechtigt)'], ['Adresler bulunuyor: {0}/{1} · {2}', 'Adressen werden gesucht: {0}/{1} · {2}'], ['Depo: {0} (merkez planlamıyor)', 'Depot: {0} (nicht zentral geplant)'], ['ağırlık nottan {0} kg (CRM {1} kg)', 'Gewicht aus Notiz {0} kg (CRM {1} kg)'], ['Not: {0}', 'Notiz: {0}'], ['{0} arası', '{0}'], ['en geç {0}', 'spätestens {0}'], ['ağırlık nottan {0}', 'Gewicht aus Notiz {0}'],
    ['{0} deposunun adresi bulunamadı; adresi "Sokak No, PK Şehir, Ülke" şeklinde yazın.', 'Adresse von Depot {0} nicht gefunden; bitte als „Straße Nr., PLZ Ort, Land“ eingeben.'],
    ['En yakın depo: {0} (merkez planlamıyor)', 'Nächstes Depot: {0} (wird nicht zentral geplant)'],
    ['{0} deposunda aktif araç yok; {1} durak planlanamadı. Araç listesine {2} aracı ekleyin.', 'Depot {0} hat kein aktives Fahrzeug; {1} Stopps nicht geplant. Fügen Sie ein Fahrzeug für {2} hinzu.'],
    ['{0} deposunda bugün çalışan şoför yok; {1} durak planlanamadı.', 'Depot {0} hat heute keinen arbeitenden Fahrer; {1} Stopps nicht geplant.'],
    ['{0}: yol mesafeleri hesaplanıyor…', '{0}: Fahrstrecken werden berechnet…'], ['{0}: turlar oluşturuluyor…', '{0}: Touren werden optimiert…'], ['{0} isteniyor, varış {1}', '{0} gewünscht, Ankunft {1}'], ['{0} plandan çıkarıldı.', '{0} wurde aus dem Plan entfernt.'], ['{0} plana geri alındı.', '{0} ist wieder im Plan.'], ['{0}: yol servisine ulaşılamadı, mesafeler tahmini.', '{0}: Routendienst nicht erreichbar, Entfernungen geschätzt.'],
    ['{0}: rota çiziliyor {1}', '{0}: Route wird gezeichnet {1}'], ['Yol çizgileri güncelleniyor {0}', 'Routenlinien werden aktualisiert {0}'],
    ['{0} durağın konumu bulunamadı ve plana alınmadı. Durak listesinde koordinat girin.', 'Für {0} Stopps wurde kein Standort gefunden; sie wurden nicht geplant. Tragen Sie in der Stoppliste Koordinaten ein.'],
    ['Listede olmayan turdan {0} müşteri, en yakın depo planlamaya kapalı olduğu için alınmadı: {1}.', '{0} Kunden ohne Tour wurden nicht übernommen, weil ihr nächstes Depot nicht geplant wird: {1}.'],
    ['Plan hazır: {0}', 'Plan fertig: {0}'], ['{0} {1} tur', '{0} {1} Touren'], ['{0} tur', '{0} Touren'], ['{0} tur · {1} km · {2} kg', '{0} Touren · {1} km · {2} kg'],
    ['Tur {0}', 'Tour {0}'], ['Tur {0} · {1}', 'Tour {0} · {1}'], ['Tur {0} · {1}. durak', 'Tour {0} · {1}. Stopp'], ['{0}. durak', '{0}. Stopp'],
    ['Google Maps {0}. kısım', 'Google Maps Teil {0}'], [' · 2. sefer (Tur {0} dönüşünden sonra)', ' · 2. Fahrt (nach Rückkehr von Tour {0})'], ['2. sefer (Tur {0} dönüşünden sonra)', '2. Fahrt (nach Rückkehr von Tour {0})'],
    ['Teslim saati kaçıyor: {0}. Bu turu daha erken çıkacak bir araca verin ya da ilk çıkış saatini öne alın.', 'Lieferzeit wird verpasst: {0}. Geben Sie die Tour einem früher abfahrenden Fahrzeug oder ziehen Sie die erste Abfahrt vor.'],
    ['Kapasite sınırında: +{0} kg (%5 tolerans içinde).', 'An der Kapazitätsgrenze: +{0} kg (innerhalb 5 % Toleranz).'], ['Kapasite {0} kg aşılıyor.', 'Kapazität um {0} kg überschritten.'],
    ['{0} aynı saatlerde Tur {1} için de seçili.', '{0} ist zur selben Zeit auch für Tour {1} eingeteilt.'], ['2. sefer: şoförün günü {0} oluyor (10 saati aşıyor).', '2. Fahrt: Der Arbeitstag des Fahrers wird {0} (über 10 Stunden).'],
    ['{0}, araç listesinde {1} için yetkili görünmüyor.', '{0} ist laut Fahrzeugliste für {1} nicht berechtigt.'], ['Tur süresi {0} saati aşıyor (uzak tur sınırı).', 'Tourdauer überschreitet {0} Std. (Grenze Ferntour).'], ['Tur süresi {0} saati aşıyor.', 'Tourdauer überschreitet {0} Std..'],
    ['{0} deposunda bu tur için boş araç veya uygun şoför kalmadı.', 'Im Depot {0} ist kein freies Fahrzeug oder passender Fahrer für diese Tour übrig.'],
    ['Adresler bulunuyor: {0}/{1} · {2}', 'Adressen werden gesucht: {0}/{1} · {2}'], ['Not: {0}', 'Hinweis: {0}'],
    ['{0} tarihli siparişler geri yüklendi. Turlar için "Rotaları hesapla"ya basın.', 'Aufträge vom {0} wiederhergestellt. Klicken Sie auf „Routen berechnen“, um die Touren zu bilden.'],
    ['{0} araç ve {1} şoför okundu: {2}. Birden fazla şoförü virgülle ayırın.', '{0} Fahrzeuge und {1} Fahrer eingelesen: {2}. Mehrere Fahrer bitte mit Komma trennen.'],
    ['Dikkat: {0} turda sorun var ({1}); tur kartlarına bakın.', 'Achtung: {0} Touren mit Problemen ({1}); siehe Tourkarten.'], ['Dikkat: {0}', 'Achtung: {0}'],
    ['{0} kg fazla', '{0} kg zu viel'], ['{0} saati aşıyor', 'über {0} Std.'], ['{0} tarihli plan geri yüklendi (son değişiklik {1}).', 'Plan vom {0} wiederhergestellt (letzte Änderung {1}).'],
    ['{0}: boş kalan araçlar {1}', '{0}: freie Fahrzeuge {1}'], [' · boşta şoförler {0}', ' · freie Fahrer {0}'],
    ['Drive\'a kaydedildi: {0} satır ({1}).', 'In Drive gespeichert: {0} Zeilen ({1}).'], ['Bu tarihin eski {0} satırı değiştirildi.', '{0} alte Zeilen dieses Datums wurden ersetzt.'],
    ['Drive kaydı reddedildi: {0}. Anahtarın Apps Script\'teki ile aynı olduğunu kontrol edin.', 'Drive hat das Speichern abgelehnt: {0}. Prüfen Sie, ob der Schlüssel mit dem im Apps Script übereinstimmt.'], ['Drive\'a bağlanılamadı: {0}', 'Keine Verbindung zu Drive: {0}'],
    ['Kurulum tamam: {0}, {1}, {2}.', 'Einrichtung abgeschlossen: {0}, {1}, {2}.'], ['{0} depo', '{0} Depots'], ['{0} araç', '{0} Fahrzeuge'], ['{0} şoför', '{0} Fahrer'],
    ['{0} deposunun adresinde posta kodu olmalı (ör. "Domstraße 1, 50668 Köln, Deutschland").', 'Die Adresse von Depot {0} braucht eine PLZ (z. B. „Domstraße 1, 50668 Köln, Deutschland“).'],
    ['{0} için kapasiteyi kg olarak yazın.', 'Bitte Kapazität für {0} in kg angeben.'], ['{0} aracını kullanabilen en az bir şoför yazın.', 'Bitte mindestens einen Fahrer für {0} angeben.'],
    ['Adım {0} / {1}', 'Schritt {0} / {1}'],
    // şoför föyü (panoya kopyalanan metin)
    ['TUR {0} — {1} deposu — {2}', 'TOUR {0} — Depot {1} — {2}'], ['Araç: {0} · Şoför: {1}', 'Fahrzeug: {0} · Fahrer: {1}'],
    ['Çıkış: {0} {1} depo', 'Abfahrt: {0} Depot {1}'], ['Dönüş: ~{0} · {1} km · {2} kg', 'Rückkehr: ~{0} · {1} km · {2} kg'], ['Rota: {0}', 'Route: {0}'],
    ['2. SEFER (Tur {0} dönüşünden sonra)', '2. FAHRT (nach Rückkehr von Tour {0})'],
    ['hedef {0} dk', 'Ziel {0} Min.'], ['Belge: {0}', 'Beleg: {0}'], ['NOT: {0}', 'NOTIZ: {0}'],
    ['{0} yeni adres bulunamadı (durak listesinde koordinat girin).', '{0} neue Adressen nicht gefunden (Koordinaten in der Stoppliste eintragen).'],
    ["{0}'dan sonra", 'ab {0}'], ['{0} civarı', 'gegen {0}'], ['{0}: {1} şoför için araç yok.', '{0}: {1} Fahrer ohne Fahrzeug.'], ['{0} palet', '{0} Paletten'], ['{0}–{1} arası', '{0}–{1}'],
    ['{0} tarihli belge Hanware\'de yok.', 'Für den {0} gibt es in Hanware keine Belege.'], ['Hanware\'de {0} belge var, ilk {1} tanesi alındı.', 'Hanware enthält {0} Belege; die ersten {1} wurden übernommen.'],
    ['Hanware hata verdi ({0}): {1}', 'Hanware meldet einen Fehler ({0}): {1}'], ['Hanware hata verdi ({0}).', 'Hanware meldet einen Fehler ({0}).'],
    ['Hanware bu işlem için yetki vermiyor. ({0})', 'Hanware erlaubt diesen Vorgang nicht. ({0})'],
    ['{0} satır okundu ({1})', '{0} Zeilen eingelesen ({1})'], ['{0} müşteri.', '{0} Kunden.'],
    ['{0} belgede bazı ürünlerin ağırlığı bilinmiyor; bu belgelerin kg değeri eksik olabilir (durak listesinde kontrol edin).', 'Bei {0} Belegen ist das Gewicht einzelner Artikel unbekannt; deren kg-Wert kann zu niedrig sein (bitte in der Stoppliste prüfen).'],
    // genel kalıplar en sonda (parçalar ayrı ayrı çevrilir)
    ['{0} · {1} · {2}', '{0} · {1} · {2}'], ['{0} · {1}', '{0} · {1}'], ['{0} *', '{0} *'],
  ] };
  // Almanca tekil: "1 Touren" → "1 Tour"
  const SG = { Touren: 'Tour', Stopps: 'Stopp', Fahrzeuge: 'Fahrzeug', Depots: 'Depot', Kunden: 'Kunde', Zeilen: 'Zeile', Aufträge: 'Auftrag', Kundenzeilen: 'Kundenzeile', Liefertermine: 'Liefertermin', Korrekturen: 'Korrektur', Adresskorrekturen: 'Adresskorrektur' };
  const sing = r => r.replace(/(^|[^\d,.])1 (\p{L}+)/gu, (m, a, w) => (SG[w] ? a + '1 ' + SG[w] : m));

  // Kaynak metindeki hatalara dayanıklı olmak için boşlukları sadeleştir
  const sq = s => s.replace(/\s+/g, ' ').trim();
  const EX = new Map(Object.entries(DE.exact).map(([k, v]) => [sq(k), v]));
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Sabit kısmı kısa kalıplar (ör. 'Tur {0}', '{0} DEPO') yalnız metnin tamamına uygulanır, başka bir kalıbın değerine asla
  const PAT = DE.pat.map(([k, v]) => [new RegExp('^' + reEsc(sq(k)).replace(/\\\{(\d)\\\}/g, '(.+?)') + '$', 's'), v, k, k.replace(/\{\d\}/g, '').replace(/[^\p{L}]/gu, '').length < 6])
    // en uzun sabit kısım önce: 'Tur süresi {0} saati aşıyor.' gibi özel kalıbı 'Tur {0}' yutmasın
    .map((x, i) => [x, i, x[2].replace(/\{\d\}/g, '').length]).sort((a, b) => b[2] - a[2] || a[1] - b[1]).map(x => x[0]);

  // Müşteri/ERP verisi (ad, şehir, tur adı, plaka, şoför, not…) asla çevrilmez. Uygulama veri listesini setData ile verir.
  let dataFn = null, dataSet = null, guard = true;
  const isData = x => { if (!dataFn) return false; if (!dataSet) { dataSet = new Set(); try { for (const v of dataFn()) if (v != null && v !== '') dataSet.add(sq(String(v))); } catch (e) { console.error("i18n veri", e); } } return dataSet.has(x); };
  const dataChanged = () => { dataSet = null; };

  let lastKey = '';
  const nSent = k => sq(k).split(/(?<=[.!?])\s+(?=\S)/).length;
  function one(s, d = 0) {
    if (guard && isData(s)) return null;
    if (EX.has(s)) { if (!d) lastKey = s; return EX.get(s); }
    if (d > 3) return null;
    for (const [re, v, k, short] of PAT) {
      if (short && d > 0) continue;
      const m = s.match(re); if (!m) continue;
      let hit = v !== k;
      const r = v.replace(/\{(\d)\}/g, (_, i) => { const x = m[+i + 1]; const y = one(x, d + 1); if (y != null) { hit = true; return y; } return x; });
      if (r !== s || hit) { if (!d) lastKey = k; return sing(r); }
    }
    // virgüllü liste: parçaları ayrı ayrı çevir
    if (s.includes(', ')) { let h = false; const r = s.split(', ').map(x => { const y = one(x, d + 1); if (y != null) { h = true; return y; } return x; }).join(', '); if (h) return r; }
    // sondaki nokta olmadan dene
    if (/[.:]$/.test(s) && s.length > 1) { const r = one(s.slice(0, -1), d + 1); if (r != null) return r + s.slice(-1); }
    return null;
  }
  // Tek metni çevirir (cümle cümle de dener). Çeviri yoksa null.
  function tx(text) {
    const core = sq(String(text));
    if (!core) return null;
    const parts = core.split(/(?<=[.!?])\s+(?=\S)/);
    if (parts.length < 2) return one(core);
    if (EX.has(core)) return one(core);
    // Birleşik mesaj: her konumdan başlayıp en uzun çevrilebilen cümle dizisini al
    // (böylece bir kalıbın {0}'ı önceki cümleleri yutamaz)
    const out = []; let hit = false;
    for (let i = 0; i < parts.length;) {
      let done = false;
      for (let j = parts.length; j > i; j--) {
        lastKey = '';
        const r = one(parts.slice(i, j).join(' '));
        // birden çok cümleyi ancak kalıbın kendisi o kadar cümleyse kabul et
        if (r != null && (j - i === 1 || nSent(lastKey) === j - i)) { out.push(r); hit = true; i = j; done = true; break; }
      }
      if (!done) { out.push(parts[i]); i++; }
    }
    return hit ? out.join(' ') : null;
  }

  // t(): uygulamanın kendi kaynak metni (veri değil); veri korumasına takılmaz
  const t = s => { if (lang !== 'de') return s; guard = false; try { return tx(s) ?? s; } finally { guard = true; } };
  // Kaynakta biçimlendirme: f('Çıkış: {0} {1} depo', a, b). Değerler (müşteri verisi) çeviriden geçmez.
  const PK = new Map(DE.pat.map(([k, v]) => [k, v]));
  const f = (k, ...a) => { const r = (lang === 'de' ? (PK.get(k) ?? EX.get(sq(k)) ?? k) : k).replace(/\{(\d)\}/g, (_, i) => (a[+i] == null ? '' : a[+i])); return lang === 'de' ? sing(r) : r; };
  // Çok satırlı metin (panoya kopyalanan şoför föyü vb.)
  const tLines = s => (lang === 'de' ? String(s).split('\n').map(l => { const m = l.match(/^(\s*)(.*?)(\s*)$/); const r = m[2] ? tx(m[2]) : null; return r == null ? l : m[1] + r + m[3]; }).join('\n') : s);

  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE']);
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  function trText(n) {
    const p = n.parentNode; if (!p || SKIP.has(p.nodeName) || (p.closest && p.closest('[data-noi18n]'))) return;
    const v = n.nodeValue; if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(v)) return;
    const r = tx(v); if (r == null) return;
    const lead = v.match(/^\s*/)[0], tail = v.match(/\s*$/)[0];
    const nv = lead + r + tail; if (nv !== v) n.nodeValue = nv;
  }
  function trEl(el) {
    if (el.closest && el.closest('[data-noi18n]')) return;
    for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v) { const r = tx(v); if (r != null && r !== v) el.setAttribute(a, r); } }
  }
  function walk(root) {
    if (root.nodeType === 3) return trText(root);
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    if (root.nodeType === 1) { if (SKIP.has(root.nodeName)) return; trEl(root); }
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) trText(n); else trEl(n); }
  }

  function start() {
    document.documentElement.lang = lang;
    if (lang !== 'de') return;
    const tt = tx(document.title); if (tt) document.title = tt;
    walk(document.body);
    new MutationObserver(ms => {
      dataChanged();
      for (const m of ms) {
        if (m.type === 'characterData') trText(m.target);
        else if (m.type === 'attributes') trEl(m.target);
        else m.addedNodes.forEach(walk);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    // tarayıcı pencereleri
    const c = window.confirm, a = window.alert;
    window.confirm = m => c.call(window, tLines(m)); window.alert = m => a.call(window, tLines(m));
  }

  if (NODE) { module.exports = { tx: s => { guard = false; try { return tx(s); } finally { guard = true; } } }; return; }
  window.I18N = { lang, t, tx, tLines, f, setData: fn => { dataFn = fn; dataSet = null; }, dataChanged };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
