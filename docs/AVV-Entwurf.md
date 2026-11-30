# Vertrag über Auftragsverarbeitung (Art. 28 DSGVO) – ENTWURF

> Entwurf zur Prüfung durch eine Rechtsanwältin / einen Rechtsanwalt. Nicht ohne Prüfung verwenden.
> Platzhalter in eckigen Klammern.

**zwischen**
[Kunde, Anschrift] – „Verantwortlicher“ –
**und**
[Anbieter, Anschrift] – „Auftragsverarbeiter“ –

## 1. Gegenstand und Dauer

1. Der Auftragsverarbeiter stellt dem Verantwortlichen die webbasierte Tourenplanungssoftware „Tur Planlayıcı“ als Dienst bereit (Hauptvertrag vom [Datum]).
2. Dieser Vertrag gilt für die Dauer des Hauptvertrags.

## 2. Art, Zweck und Umfang der Verarbeitung

| | |
| --- | --- |
| Zweck | Planung von Auslieferungstouren: Zuordnung von Lieferungen zu Fahrzeugen und Fahrern, Berechnung von Reihenfolge, Strecken und Zeiten |
| Art | Speichern, Ordnen, Abfragen, Umrechnen von Adressen in Koordinaten, Berechnen von Routen, Anzeigen, Löschen |
| Datenarten | Namen, Kundennummern und Lieferadressen der Abnehmer des Verantwortlichen; Liefergewichte, Lieferhinweise, Zeitfenster; Namen der Fahrer; Zugangsdaten der Nutzer (E-Mail-Adresse) |
| Betroffene | Abnehmer (Kunden) des Verantwortlichen und deren Ansprechpartner; Fahrer und Beschäftigte des Verantwortlichen; Nutzer der Software |

Besondere Kategorien personenbezogener Daten (Art. 9 DSGVO) werden nicht verarbeitet.

## 3. Weisungen

1. Der Auftragsverarbeiter verarbeitet die Daten nur auf dokumentierte Weisung des Verantwortlichen, auch hinsichtlich Übermittlungen in Drittländer, es sei denn, er ist gesetzlich zur Verarbeitung verpflichtet.
2. Weisungen erteilt der Verantwortliche grundsätzlich durch die Nutzung der Software sowie in Textform.
3. Hält der Auftragsverarbeiter eine Weisung für rechtswidrig, informiert er den Verantwortlichen unverzüglich.

## 4. Pflichten des Auftragsverarbeiters

1. Vertraulichkeit: Personen mit Zugang zu den Daten sind zur Vertraulichkeit verpflichtet.
2. Technische und organisatorische Maßnahmen nach Art. 32 DSGVO gemäß **Anlage 1**.
3. Unterstützung des Verantwortlichen bei Anfragen Betroffener (Art. 12–22 DSGVO) und bei den Pflichten nach Art. 32–36 DSGVO.
4. Meldung von Verletzungen des Schutzes personenbezogener Daten unverzüglich, möglichst innerhalb von 24 Stunden nach Kenntnis.
5. Nachweise und Kontrollen: Der Auftragsverarbeiter stellt die zum Nachweis erforderlichen Informationen bereit und ermöglicht Überprüfungen nach angemessener Vorankündigung.

## 5. Unterauftragsverarbeiter

1. Der Verantwortliche genehmigt die in **Anlage 2** genannten Unterauftragsverarbeiter.
2. Über beabsichtigte Änderungen informiert der Auftragsverarbeiter mindestens 30 Tage vorher in Textform; der Verantwortliche kann aus wichtigem datenschutzrechtlichem Grund widersprechen und den Hauptvertrag in diesem Fall außerordentlich kündigen.

## 6. Ort der Verarbeitung

Die Verarbeitung erfolgt ausschließlich in der Bundesrepublik Deutschland. Eine Verlagerung in ein Drittland bedarf der vorherigen Zustimmung des Verantwortlichen und der Erfüllung der Art. 44 ff. DSGVO.

## 7. Löschung und Rückgabe

Nach Ende des Hauptvertrags löscht der Auftragsverarbeiter alle Daten des Verantwortlichen spätestens nach 30 Tagen; Sicherungskopien werden innerhalb von weiteren 14 Tagen überschrieben. Auf Wunsch stellt er die Daten vorher in einem gängigen Format (JSON/CSV) bereit.

## 8. Haftung

Es gilt Art. 82 DSGVO. [Weitere Regelungen nach anwaltlicher Prüfung.]

---

## Anlage 1 – Technische und organisatorische Maßnahmen (Art. 32 DSGVO)

| Bereich | Maßnahme |
| --- | --- |
| Zutrittskontrolle | Rechenzentren der Hetzner Online GmbH in Deutschland (ISO/IEC 27001 zertifiziert); kein eigener physischer Zugang |
| Zugangskontrolle | Serverzugang nur per SSH-Schlüssel; Firewall lässt nur SSH, HTTP und HTTPS zu; automatische Sicherheitsupdates des Betriebssystems |
| Zugriffskontrolle | Jeder Nutzer sieht nur die Daten seines Firmenkontos; Passwörter mit scrypt gehasht; Sitzungs-Token nur als Hash gespeichert; Begrenzung fehlgeschlagener Anmeldeversuche |
| Weitergabekontrolle | Durchgehende TLS-Verschlüsselung (HTTPS, HSTS); Adressumrechnung und Routenberechnung auf eigenem Server, keine Übermittlung an Kartendienste Dritter; keine Inhalte von Drittanbietern im Browser |
| Eingabekontrolle | Speicherung, welcher Nutzer eine Einstellung zuletzt geändert hat |
| Verfügbarkeitskontrolle | Tägliche Datenbanksicherung, 14 Tage aufbewahrt, [zusätzliche Kopie auf getrenntem Speicher]; automatischer Neustart der Dienste |
| Trennungskontrolle | Logische Trennung der Daten je Firmenkonto in der Datenbank |
| Überprüfung | Automatisierte Tests der Software vor jeder Änderung; regelmäßige Überprüfung dieser Maßnahmen |

## Anlage 2 – Unterauftragsverarbeiter

| Unternehmen | Leistung | Ort |
| --- | --- | --- |
| Hetzner Online GmbH, Industriestr. 25, 91710 Gunzenhausen | Serverbetrieb (Hosting), ggf. Speicher für Sicherungskopien | Deutschland |
| [Zahlungsanbieter, falls Kundendaten betroffen] | [Abrechnung] | [Ort] |
