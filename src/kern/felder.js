import { LAENDER } from './parameter.js';
// Eine Quelle für Formulare, Leerwerte und Übernahme ins nächste Jahr. stamm = wird übernommen.
const e = (k, label, hilfe, x) => ({ k, label, hilfe, typ: 'euro', ...x });
const z = (k, label, hilfe, x) => ({ k, label, hilfe, typ: 'zahl', ...x });
const b = (k, label, hilfe, x) => ({ k, label, hilfe, typ: 'ja', ...x });
const w = (k, label, optionen, hilfe, x) => ({ k, label, optionen, hilfe, typ: 'wahl', ...x });
const S = { stamm: true };
/** Erster Vorname für kurze Überschriften. */
export const rufname = (x) => String(x?.name || '').trim().split(/\s+/)[0];
/** Geburtsjahr, auch aus Dateien älterer Versionen. */
export const geburtsjahr = (x) => Number(String(x.geburt || '').slice(0, 4)) || +x.geburtsjahr || 0;

export const SEITEN = [
  { id: 'person', titel: 'Über dich', gruppen: [
    { fuer: 'fall', felder: [
      w('bundesland', 'Bundesland', LAENDER.map((l) => [l, l]), 'Bestimmt den Kirchensteuersatz.', S),
      b('verheiratet', 'Verheiratet oder verpartnert und zusammenlebend', 'Wir vergleichen dann automatisch gemeinsame und getrennte Abgabe.', S),
      b('alleinerziehend', 'Alleinerziehend', 'Du lebst mit mindestens einem Kind und ohne weitere erwachsene Person im Haushalt.', { ...S, wenn: (o) => !o.verheiratet }),
      { k: 'strasse', label: 'Straße und Hausnummer', typ: 'text', ...S }, { k: 'plz', label: 'Postleitzahl', typ: 'text', ...S }, { k: 'ort', label: 'Wohnort', typ: 'text', ...S },
      { k: 'finanzamt', label: 'Zuständiges Finanzamt', typ: 'text', ...S },
      { k: 'steuernummer', label: 'Steuernummer für die Einkommensteuer', hilfe: 'Steht oben auf deinem Steuerbescheid.', typ: 'text', ...S },
      w('wohnen', 'Du wohnst', [['miete', 'zur Miete'], ['eigentum', 'im Eigentum']], '', S),
    ] },
    { fuer: 'person', felder: [
      { k: 'name', label: 'Vorname(n)', typ: 'text', ...S }, { k: 'nachname', label: 'Nachname', typ: 'text', ...S },
      { k: 'geburt', label: 'Geburtsdatum', typ: 'datum', ...S },
      { k: 'idnr', label: 'Steuer-Identifikationsnummer', typ: 'text', ...S }, { k: 'beruf', label: 'Ausgeübter Beruf', typ: 'text', ...S },
      b('kirche', 'Kirchensteuerpflichtig', '', S),
      w('steuerklasse', 'Steuerklasse', ['1', '2', '3', '4', '4F', '5'].map((s) => [s, s === '4F' ? '4 mit Faktor' : s]), '', S),
      b('mehrereJobs', 'Mehrere Arbeitgeber gleichzeitig (Steuerklasse 6)'),
      b('beamter', 'Beamtin, Beamter oder Soldat:in', '', S),
      w('gdb', 'Grad der Behinderung', [0, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((g) => [String(g), g ? String(g) : 'keiner']), '', S),
      b('hilflos', 'Merkzeichen H, Bl, TBl oder Pflegegrad 4/5', '', S),
      b('andereEinkuenfte', 'Ich habe auch Rente, Mieteinnahmen oder Auslandseinkünfte'),
    ] },
  ] },
  { id: 'lohn', titel: 'Lohn', text: 'Reihenfolge und Nummern wie auf der Lohnsteuerbescheinigung. Was dort leer ist oder Striche hat, lässt du leer. Hattest du mehrere Bescheinigungen, trage je Zeile die Summe ein. Weicht eine Nummer ab, gilt der Text.', gruppen: [
    { titel: 'Lohnsteuerbescheinigung', fuer: 'person', felder: [
      { k: 'arbeitgeber', label: 'Arbeitgeber', hilfe: 'Nur für deine Übersicht. Mehrere mit Komma trennen.', typ: 'text', ...S },
      { k: 'beschVon', label: 'Zeile 1: Beschäftigt von', hilfe: 'Leer lassen, wenn du das ganze Jahr beschäftigt warst. Bei mehreren Arbeitgebern der erste Tag.', typ: 'datum' },
      { k: 'beschBis', label: 'Zeile 1: Beschäftigt bis', hilfe: 'Leer lassen, wenn du am Jahresende noch beschäftigt warst.', typ: 'datum' },
      z('lstbU', 'Zeile 2: Zeiträume ohne Anspruch auf Arbeitslohn', 'Anzahl „U“'),
      { k: 'lstbBuchstaben', label: 'Zeile 2: Großbuchstaben', hilfe: 'z. B. S, M oder F', typ: 'text' },
      e('brutto', 'Zeile 3: Bruttoarbeitslohn'),
      e('lohnsteuer', 'Zeile 4: Lohnsteuer'),
      e('soli', 'Zeile 5: Solidaritätszuschlag'),
      e('kirchensteuer', 'Zeile 6: Kirchensteuer'),
      e('kirchensteuerEhe', 'Zeile 7: Kirchensteuer des Ehepartners', 'Nur gefüllt, wenn ihr verschiedenen Kirchen angehört.'),
      e('mehrjahr', 'Zeile 10: Arbeitslohn für mehrere Jahre, Abfindung', 'Ist in Zeile 3 schon enthalten. Zieh ihn dort nicht ab.'),
      e('kurzarbeitergeld', 'Zeile 15: Kurzarbeitergeld, Zuschuss zum Mutterschaftsgeld, Aufstockung', 'Steuerfrei, erhöht aber den Steuersatz.'),
      e('wegErstattung', 'Zeile 17: Steuerfreie Arbeitgeberleistungen für den Arbeitsweg', 'z. B. Jobticket. Mindert deine Fahrtkosten.'),
      e('wegPauschal', 'Zeile 18: Pauschal besteuerte Arbeitgeberleistungen für den Arbeitsweg', 'Mindert deine Fahrtkosten.'),
      e('verpflegungFrei', 'Zeile 20: Steuerfreie Verpflegungszuschüsse bei Auswärtstätigkeit', 'Mindert deine Dienstreisekosten.'),
      e('dhErstattung', 'Zeile 21: Steuerfreie Leistungen bei doppelter Haushaltsführung'),
      e('rvAg', 'Zeile 22a: Rentenversicherung, Arbeitgeberanteil'),
      e('rvAgWerk', 'Zeile 22b: Versorgungswerk, Arbeitgeberanteil'),
      e('rvAn', 'Zeile 23a: Rentenversicherung, dein Anteil'),
      e('rvAnWerk', 'Zeile 23b: Versorgungswerk, dein Anteil'),
      e('kvAg', 'Zeile 24a: Zuschuss zur gesetzlichen Krankenversicherung'),
      e('kvAgPrivat', 'Zeile 24b: Zuschuss zur privaten Krankenversicherung'),
      e('pvAg', 'Zeile 24c: Zuschuss zur gesetzlichen Pflegeversicherung'),
      e('kv', 'Zeile 25: Krankenversicherung', 'Trage den Betrag ein, wie er dasteht. Bist du privat versichert, trage hier den Basisbeitrag deiner Versicherung ein.'),
      e('pv', 'Zeile 26: Pflegeversicherung', 'Trage den Betrag ein, wie er dasteht.'),
      e('av', 'Zeile 27: Arbeitslosenversicherung'),
      e('kvPrivat', 'Zeile 28: Private Kranken- und Pflegeversicherung', 'Nur zur Übertragung. Gerechnet wird mit dem Basisbeitrag aus Zeile 25.', { wenn: (o, f) => f.jahr < 2026 }),
      b('kvOhneKrankengeld', 'Privat oder ohne Krankengeldanspruch versichert', '', S),
    ] },
    { titel: 'Seltene Zeilen: Pension, Ausland, Entschädigung', fuer: 'person', zu: true, felder: [
      e('versorgung', 'Zeile 8: Versorgungsbezüge', 'Die Zeilen 8, 9, 16 und 29 bis 34 kommen in die ELSTER-Liste, werden aber nicht mitgerechnet.'),
      e('versorgungMehrjahr', 'Zeile 9: Versorgungsbezüge für mehrere Jahre'),
      e('dba', 'Zeile 16a: Steuerfreier Lohn nach Doppelbesteuerungsabkommen'),
      e('ate', 'Zeile 16b: Steuerfreier Lohn nach Auslandstätigkeitserlass'),
      e('entschaedigung', 'Zeile 19: Entschädigungen, nicht ermäßigt besteuert', 'Nur, falls die Zeile bei dir gefüllt ist und der Betrag nicht schon in Zeile 10 steht.'),
      e('versorgungBasis', 'Zeile 29: Bemessungsgrundlage für den Versorgungsfreibetrag'),
      { k: 'versorgungBeginn', label: 'Zeile 30: Jahr des Versorgungsbeginns', typ: 'text' },
      { k: 'versorgungMonate', label: 'Zeile 31: Erster und letzter Monat der Versorgungsbezüge', typ: 'text' },
      e('versorgungEinmal', 'Zeile 32: Sterbegeld, Kapitalauszahlungen, Nachzahlungen'),
      e('kindergeldAg', 'Zeile 33: Ausgezahltes Kindergeld'),
      e('freibetragTuerkei', 'Zeile 34: Freibetrag nach Abkommen mit der Türkei'),
    ] },
    { fuer: 'fall', felder: [e('vorauszahlungen', 'Geleistete Einkommensteuer-Vorauszahlungen')] },
  ] },
  { id: 'ersatz', titel: 'Elterngeld, Krankengeld und Co.', text: 'Diese Leistungen sind steuerfrei, erhöhen aber den Steuersatz auf euer übriges Einkommen. Die Beträge stehen in den Bescheinigungen von Krankenkasse, Elterngeldstelle oder Agentur für Arbeit.', gruppen: [{ fuer: 'person', felder: [
    e('elterngeld', 'Elterngeld'), e('mutterschaftsgeld', 'Mutterschaftsgeld', 'Von der Krankenkasse. Den Zuschuss des Arbeitgebers und Kurzarbeitergeld trägst du unter „Lohn“ in Zeile 15 ein.'),
    e('krankengeld', 'Krankengeld'), e('kinderkrankengeld', 'Kinderkrankengeld'), e('arbeitslosengeld', 'Arbeitslosengeld', 'Betrag aus dem Leistungsnachweis der Agentur für Arbeit, bis dahin die Summe der Zahlungen auf deinem Konto. Nicht das „Entgelt für Rentenversicherung“ aus dem Aufhebungsbescheid. Kein Bürgergeld.'),
    e('lohnersatz', 'Andere Leistungen', 'z. B. Insolvenzgeld, Verdienstausfall. Was oben schon steht, hier nicht noch einmal eintragen.'),
  ] }] },
  { id: 'arbeit', titel: 'Werbungskosten', text: 'Alles, was du für deinen Job ausgibst. Ohne Nachweis zieht das Finanzamt 1.230 € pro Person ab. Erst was darüber liegt, bringt zusätzlich Geld.', gruppen: [
    { titel: 'Arbeitstage und Arbeitsweg', fuer: 'person', felder: [
      z('wochentage', 'Arbeitstage pro Woche', '', S),
      z('urlaub', 'Urlaubstage im Jahr', '', S),
      z('krank', 'Krankheitstage und andere Fehltage'),
      z('wegTage', 'Tage, an denen du zur Arbeit gefahren bist'),
      z('homeofficeTage', 'Tage im Homeoffice', 'Tage, an denen du überwiegend zu Hause gearbeitet hast.'),
      z('wegKm', 'Einfache Entfernung in km', 'Kürzeste Straßenverbindung, nur volle Kilometer.', S),
      { k: 'arbeitsort', label: 'Anschrift der ersten Tätigkeitsstätte', hilfe: 'ELSTER fragt danach.', typ: 'text', ...S },
      b('wegAuto', 'Mit dem eigenen oder überlassenen Auto', 'Ohne Auto ist die Pauschale auf 4.500 € begrenzt.', S),
      e('oepnvKosten', 'Tickets für Bus und Bahn im Jahr'),
    ] },
    { titel: 'Weitere Ausgaben für den Job', fuer: 'person', felder: [
      e('arbeitsmittel', 'Arbeitsmittel', 'Laptop, Schreibtisch, Fachbücher, Arbeitskleidung: der berufliche Anteil. Bis 110 € verlangen viele Finanzämter keine Belege. Trage das nur ein, wenn du solche Ausgaben hattest.'),
      e('fortbildung', 'Fortbildung'),
      e('gewerkschaft', 'Gewerkschaft oder Berufsverband'),
      z('bewerbungenOnline', 'Anzahl digitaler Bewerbungen', 'Das Programm rechnet 2,50 € je Bewerbung. Das ist ein üblicher Schätzwert, kein gesetzlicher Anspruch. Hebe eine Liste und die Bestätigungen auf.'),
      z('bewerbungenPost', 'Anzahl Bewerbungen per Post mit Mappe', 'Das Programm rechnet 8,50 € je Bewerbung.'),
      z('bewerbungKm', 'Gefahrene Kilometer zu Vorstellungsgesprächen', 'Mit dem eigenen Auto, Hin- und Rückweg zusammen. Das Programm rechnet 0,30 € je Kilometer. Nur Fahrten, die dir niemand erstattet hat.'),
      e('bewerbung', 'Weitere Bewerbungskosten', 'z. B. Fotos, Beratung, Bahntickets oder Parkgebühren. Nur, was dir niemand erstattet hat.'),
      e('telefonMonat', 'Telefon und Internet pro Monat', 'Bei beruflicher Nutzung zählen 20 %, höchstens 20 € im Monat.', S),
      z('telefonMonate', 'Monate mit beruflicher Nutzung', 'Auch Monate, in denen du dich nur beworben hast.'),
      e('konto', 'Kontoführung', 'Üblich sind 16 € ohne Nachweis.'),
      e('erstausbildung', 'Eigene erste Ausbildung oder erstes Studium'),
      e('sonstigeWk', 'Sonstiges', 'z. B. Berufsrechtsschutz, berufliche Unfallversicherung, Steuerberatung zum Lohn'),
    ] },
    { titel: 'Dienstreisen', fuer: 'person', zu: true, felder: [
      z('reise8h', 'Tage mit mehr als 8 Stunden sowie An- und Abreisetage'),
      z('reise24h', 'Volle Tage (24 Stunden)'),
      z('reiseKm', 'Gefahrene Kilometer im eigenen Auto', 'Hin- und Rückweg'),
      e('reiseKosten', 'Hotel, Tickets, Nebenkosten'),
      e('reiseErstattung', 'Vom Arbeitgeber erstattet', 'Ohne den Betrag aus Zeile 20 der Lohnsteuerbescheinigung.'),
    ] },
    { titel: 'Zweitwohnung und Umzug', fuer: 'person', zu: true, felder: [
      e('dhMiete', 'Zweitwohnung am Arbeitsort, Kosten pro Monat', 'Höchstens 1.000 € zählen.'),
      z('dhMonate', 'Monate mit Zweitwohnung'),
      z('dhKm', 'Entfernung zwischen beiden Wohnungen in km'),
      z('dhFahrten', 'Heimfahrten im Jahr', 'Höchstens eine pro Woche.'),
      b('umzug', 'Beruflich veranlasster Umzug', 'z. B. neuer Job oder mindestens eine Stunde weniger Fahrzeit am Tag'),
      e('umzugKosten', 'Umzugskosten', 'Spedition, doppelte Miete, Makler für die Mietwohnung'),
    ] },
  ] },
  { id: 'wechsel', titel: 'Umsatzsteuer', text: 'Dein Status gilt für alle Tätigkeiten zusammen, auch für die Photovoltaik. Er steht in den Schreiben des Finanzamts.', gruppen: [{ fuer: 'fall', felder: [
    w('ustStatus', 'Status im gewählten Steuerjahr', [['offen', 'bitte wählen'], ['ku', 'Kleinunternehmer (ohne Umsatzsteuer)'], ['regel', 'Regelbesteuerung (mit Umsatzsteuer)']]),
    b('wPlan', 'Ich wechsle zum 1. Januar des Folgejahres in den anderen Status', '', { wenn: (o) => o.ustStatus !== 'offen' }),
    e('wKaeufe', 'Geplante betriebliche Käufe rund um den Jahreswechsel, brutto', 'Mit 19 % Umsatzsteuer', { wenn: (o) => o.wPlan }),
    e('wOffen', 'Aufträge für Privatkunden rund um den Jahreswechsel, brutto', 'Nur solche, bei denen du den Leistungstermin noch steuern kannst.', { wenn: (o) => o.wPlan }),
    e('wPrivatkunden', 'Jahresumsatz mit Privatkunden und Kleinunternehmern nach dem Wechsel', 'Sie können deine Umsatzsteuer nicht abziehen.', { wenn: (o) => o.wPlan }),
    e('wKosten', 'Laufende Kosten mit 19 % Umsatzsteuer nach dem Wechsel, brutto im Jahr', '', { wenn: (o) => o.wPlan }),
  ] }] },
  { id: 'betrieb', titel: 'Selbstständigkeit und Vine', text: 'Lege jede Tätigkeit einzeln an. Amazon Vine bekommt einen eigenen Eintrag. Als Kleinunternehmer trägst du alle Beträge brutto ein. In der Regelbesteuerung trägst du sie netto ein und die Umsatzsteuer in den eigenen Feldern.', gruppen: [{ fuer: 'betrieb', felder: [
    { k: 'name', label: 'Bezeichnung', typ: 'text', ...S },
    w('art', 'Art der Tätigkeit', [['frei', 'Freiberuflich (Anlage S)'], ['gewerbe', 'Gewerbe (Anlage G)']], 'Bleib bei der Einordnung aus deinem letzten Steuerbescheid.', { ...S, wenn: (o) => o.art !== 'vine' }),
    w('person', 'Gehört zu', [['0', 'Person 1'], ['1', 'Person 2']], '', { ...S, wenn: (o, f) => f.verheiratet, titel: (w, f) => rufname(f.personen[w]) }),
    e('einnahmen', 'Einnahmen', 'Zahlungseingänge im Steuerjahr. Ohne Photovoltaik und ohne Vine-Produkte.'),
    e('ustEin', 'Vereinnahmte Umsatzsteuer', 'Von Kunden erhalten. Ohne Photovoltaik.', { wenn: (o, f) => f.ustStatus === 'regel' }),
    e('ustErstattet', 'Umsatzsteuer vom Finanzamt erstattet', 'Im Steuerjahr eingegangen. Ohne den Anteil der Photovoltaik.', { wenn: (o, f) => f.ustStatus === 'regel' }),
    e('vorsteuer', 'Gezahlte Vorsteuer', 'Umsatzsteuer aus allen bezahlten Rechnungen, auch für Anschaffungen. Ohne Photovoltaik.', { wenn: (o, f) => f.ustStatus === 'regel' }),
    e('ustGezahlt', 'Umsatzsteuer an das Finanzamt gezahlt', 'Im Steuerjahr abgeflossen. Ohne die Anteile für Photovoltaik und Vine.', { wenn: (o, f) => f.ustStatus === 'regel' }),
    e('vineWert', 'Wert aller erhaltenen Vine-Produkte', 'Jahressumme laut Amazon-Steuerübersicht im Vine-Konto.', { wenn: (o) => o.art === 'vine' }),
    z('vineAnteil', 'Davon steuerlich angesetzt (%)', '100, wenn du keinen Abschlag machst. Ein Abschlag gehört begründet und offengelegt.', { ...S, wenn: (o) => o.art === 'vine' }),
    e('vineUst', 'Umsatzsteuer auf Vine für das Steuerjahr, bereits gezahlt', 'Laut deinen Voranmeldungen, nur der Teil für Vine. Es zählen Zahlungen im Steuerjahr.', { wenn: (o) => o.art === 'vine' }),
    e('vineUstAlt', 'Umsatzsteuer auf Vine für frühere Jahre, im Steuerjahr nachgezahlt', 'Nur der Teil für Vine, ohne Photovoltaik.', { wenn: (o) => o.art === 'vine' }),
    e('vineBetrieblich', 'Davon betrieblich genutzt', 'Zum Beispiel ein Mikrofon oder Licht für deine Arbeit. Wert laut Amazon.', { wenn: (o) => o.art === 'vine' }),
    e('vineVerkauft', 'Davon verkauft', 'Wert laut Amazon', { wenn: (o) => o.art === 'vine' }),
    e('vineErloes', 'Verkaufserlöse dafür', '', { wenn: (o) => o.art === 'vine' }),
    e('vineEntnahme', 'Abweichender Wert der privat behaltenen Produkte', 'Leer lassen, um den vollen Amazon-Wert anzusetzen. Ein niedrigerer Wert braucht Belege.', { wenn: (o) => o.art === 'vine' && (+o.vineAnteil === 100 || +o.vineEntnahme > 0) }),
    e('waren', 'Waren und Fremdleistungen', ''),
    z('homeofficeTage', 'Homeoffice-Tage für diese Tätigkeit', '6 € am Tag. Tage aus deinem Angestelltenjob hier nicht noch einmal eintragen.'),
    e('telefon', 'Telefon, Internet, Software', 'Nur der betriebliche Anteil im Jahr. Was schon bei den Werbungskosten zählt, hier nicht noch einmal.'),
    z('km', 'Betrieblich gefahrene km mit dem Privatauto', '0,30 € je Kilometer'),
    e('fortbildung', 'Fortbildung und Fachliteratur', ''),
    e('versicherung', 'Betriebliche Versicherungen und Beiträge', 'z. B. Berufshaftpflicht, IHK, Berufsverband'),
    e('sonstige', 'Übrige Betriebsausgaben', 'Büro, Porto, Werbung, Kontogebühren, Steuerberatung'),
    e('iab', 'Investitionsabzugsbetrag', 'Bis zu 50 % der Kosten für bewegliche Anschaffungen der nächsten drei Jahre, die du fast nur betrieblich nutzt.'),
    z('hebesatz', 'Gewerbesteuer-Hebesatz deiner Gemeinde (%)', 'Zählt erst ab 24.500 € Gewinn.', { ...S, wenn: (o) => o.art === 'gewerbe' || o.art === 'vine' }),
  ] }] },
  { id: 'pv', titel: 'Photovoltaik', gruppen: [{ fuer: 'fall', felder: [
    z('pvKwp', 'Leistung in kWp', 'Laut Marktstammdatenregister. 0 oder leer, wenn du keine Anlage hast.', S),
    { k: 'pvDatum', label: 'Inbetriebnahme', typ: 'datum', ...S },
    w('pvModell', 'Die Anlage ist', [['kauf', 'gekauft'], ['miete', 'gemietet']], '', S),
    w('pvHaus', 'Gebäude', [['efh', 'Einfamilienhaus oder Nichtwohngebäude'], ['mehr', 'Mehrere Wohn- oder Gewerbeeinheiten']], '', S),
    z('pvEinheiten', 'Anzahl der Einheiten', '', { ...S, wenn: (o) => o.pvHaus === 'mehr' }),
    e('pvEinspeisung', 'Einspeisevergütung im Jahr', 'Laut Abrechnung des Netzbetreibers'),
    e('pvPreis', 'Kaufpreis brutto', 'Wichtig für einen Wechsel bei der Umsatzsteuer.', { ...S, wenn: (o) => o.pvModell === 'kauf' }),
    w('pvUst', 'Umsatzsteuer auf der Kaufrechnung', [['0', '0 % (üblich seit 2023)'], ['19', '19 %'], ['16', '16 %']], '', { ...S, wenn: (o) => o.pvModell === 'kauf' }),
    b('pvVorsteuer', 'Das Finanzamt hat mir diese Umsatzsteuer erstattet', '', { ...S, wenn: (o) => o.pvModell === 'kauf' && o.pvUst !== '0' }),
    e('pvMieteUst', 'Umsatzsteuer in deiner Monatsrate', 'Steht auf der Rechnung des Vermieters.', { ...S, wenn: (o) => o.pvModell === 'miete' }),
    e('pvEigenUst', 'Umsatzsteuer auf deinen Eigenverbrauch im Jahr', 'Laut deinen Voranmeldungen.', { wenn: (o) => o.ustStatus === 'regel' }),
  ] }] },
  { id: 'ust', titel: 'Umsatzsteuer melden', text: 'Trage je Quartal deine Werte ein. Das Programm rechnet daraus die Voranmeldung und die Umsatzsteuererklärung. Es kennt nur Umsätze zu 19 % aus Deutschland.', gruppen: [{ fuer: 'quartal', felder: [
    e('vine', 'Vine: Amazon-Wert', 'Voller Wert laut Amazon-Tabelle. Deinen Prozentsatz und die Umsatzsteuer rechnet das Programm heraus.', { wenn: (o, f) => f.betriebe.some((x) => x.art === 'vine') }),
    e('umsatz', 'Weitere Umsätze zu 19 %, netto', '', { wenn: (o, f) => f.betriebe.some((x) => x.art === 'frei' || x.art === 'gewerbe') }),
    z('eigenKwh', 'Photovoltaik: Eigenverbrauch in kWh', '', { wenn: (o, f) => +f.pvKwp > 0 }),
    z('eigenCent', 'Dein Strompreis netto in Cent je kWh', 'Bei einem Preiswechsel im Quartal den Durchschnitt.', { wenn: (o, f) => +f.pvKwp > 0 }),
    z('einspKwh', 'Photovoltaik: Einspeisung in kWh', '', { wenn: (o, f) => +f.pvKwp > 0 }),
    z('einspCent', 'Einspeisevergütung netto in Cent je kWh', '', { wenn: (o, f) => +f.pvKwp > 0 }),
    e('vorsteuer', 'Vorsteuer aus Rechnungen', 'Zum Beispiel aus der Miete für die Photovoltaikanlage.'),
    b('gemeldet', 'Voranmeldung ist schon abgegeben'),
    e('gemUmsatz', 'Gemeldeter Umsatz (Kennzahl 81)', '', { wenn: (o) => o.gemeldet }),
    e('gemVorsteuer', 'Gemeldete Vorsteuer (Kennzahl 66)', '', { wenn: (o) => o.gemeldet }),
    b('bezahlt', 'Bis zum 10. Januar des Folgejahres bezahlt', 'Dann zählt die Zahlung bei der Einkommensteuer noch für dieses Jahr.', { wenn: (o) => o.nr === 4 }),
  ] }] },
  { id: 'kinder', titel: 'Kinder', gruppen: [{ fuer: 'kind', felder: [
    { k: 'name', label: 'Vorname(n)', typ: 'text', ...S }, { k: 'nachname', label: 'Nachname', typ: 'text', ...S },
    { k: 'idnr', label: 'Steuer-Identifikationsnummer', typ: 'text', ...S },
    { k: 'geburt', label: 'Geburtsdatum', typ: 'datum', ...S },
    b('inAusbildung', 'Über 18 und in Ausbildung, Studium oder Freiwilligendienst', '', S),
    b('auswaerts', 'Wohnt für die Ausbildung auswärts', '', { ...S, wenn: (o) => o.inAusbildung }),
    b('vollerFreibetrag', 'Der volle Kinderfreibetrag steht mir zu', 'z. B. weil der andere Elternteil keinen Unterhalt zahlt', { ...S, wenn: (o, f) => !f.verheiratet }),
    e('betreuung', 'Kita, Hort, Tagesmutter, Babysitter', 'Ohne Essensgeld, bezahlt per Überweisung, bis zum 14. Geburtstag.'),
    e('betreuungZuschuss', 'Steuerfreier Kita-Zuschuss der Arbeitgeber', 'Mindert die abziehbaren Kosten.'),
    w('gdb', 'Grad der Behinderung', [0, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((g) => [String(g), g ? String(g) : 'keiner']), 'Der Pauschbetrag wird auf euch Eltern übertragen.', S),
    b('hilflos', 'Merkzeichen H, Bl, TBl oder Pflegegrad 4/5', '', S),
    e('schulgeld', 'Schulgeld für Privatschulen', 'Ohne Unterkunft und Verpflegung.'),
  ] }] },
  { id: 'vorsorge', titel: 'Versicherungen', gruppen: [{ fuer: 'person', felder: [
    e('versicherungen', 'Haftpflicht, Unfall, Berufsunfähigkeit, Risikoleben, Krankenzusatz', 'Jahresbeitrag. Ohne Hausrat, Rechtsschutz und Kasko.'),
    e('ruerup', 'Basisrente (Rürup)'),
    e('riesterBeitrag', 'Riester, eigene Beiträge'),
    e('riesterZulage', 'Riester, Zulagen'),
    e('kirchensteuerGezahlt', 'Kirchensteuer nachgezahlt', 'Für frühere Jahre, laut Steuerbescheid.'),
    e('kirchensteuerErstattet', 'Kirchensteuer erstattet', 'Für frühere Jahre, laut Steuerbescheid.'),
  ] }, { fuer: 'fall', felder: [
    e('kirchgeld', 'Besonderes Kirchgeld für das ganze Jahr', 'Fällt an, wenn nur einer von euch in der Kirche ist. Rechne den Betrag aus deinem letzten Bescheid auf zwölf Monate hoch.', { ...S, wenn: (o) => o.verheiratet && !!o.personen[0].kirche !== !!o.personen[1]?.kirche }),
  ] }] },
  { id: 'haushalt', titel: 'Haushalt', text: 'Es zählen nur Arbeits-, Fahrt- und Maschinenkosten, kein Material. Bezahlt per Überweisung, nicht bar.', gruppen: [{ fuer: 'fall', felder: [
    e('handwerker', 'Handwerker, Schornsteinfeger, Wartung', 'Summe brutto. Unten eingetragene Rechnungen kommen automatisch dazu. Auch Anteile aus der Nebenkostenabrechnung zählen.'),
    e('dienstleistungen', 'Putzhilfe, Gärtner, Winterdienst, Hausmeister, Umzug privat', 'Summe brutto. Unten eingetragene Rechnungen kommen automatisch dazu. Auch Anteile aus der Nebenkostenabrechnung zählen.'),
    e('minijob', 'Minijob im Haushalt', 'Über die Minijob-Zentrale angemeldet.'),
    e('sanierung', 'Energetische Sanierung', 'Gesamtkosten im selbst bewohnten Haus, mindestens 10 Jahre alt.', { wenn: (o) => o.wohnen === 'eigentum' }),
    w('sanierungJahr', 'Jahr der Förderung', [['1', '1. Jahr'], ['2', '2. Jahr'], ['3', '3. Jahr']], '', { wenn: (o) => o.wohnen === 'eigentum' }),
  ] }] },
  { id: 'gesundheit', titel: 'Gesundheit und Hilfe', gruppen: [{ fuer: 'fall', felder: [
    e('krankheit', 'Selbst bezahlte Krankheitskosten', 'Zahnersatz, Brille, Zuzahlungen, Physiotherapie, Fahrten zum Arzt'),
    e('krankheitErstattet', 'Davon erstattet'),
    w('pflegegrad', 'Du pflegst unentgeltlich jemanden mit Pflegegrad, auch das eigene Kind', [['0', 'nein'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']]),
    e('unterhalt', 'Unterhalt an bedürftige Angehörige', 'z. B. Eltern oder Kinder ohne Kindergeldanspruch'),
    z('unterhaltMonate', 'Monate mit Unterhalt'),
    e('unterhaltEinkuenfte', 'Eigene Einkünfte der unterstützten Person'),
    e('unterhaltKv', 'Davon übernommene Kranken- und Pflegeversicherung'),
  ] }] },
  { id: 'kapital', titel: 'Geldanlage', text: 'Die Zahlen stehen auf der Jahressteuerbescheinigung deiner Bank.', gruppen: [{ fuer: 'person', felder: [
    e('kapitalErtrag', 'Zinsen, Dividenden, Gewinne insgesamt', 'Vor Abzug des Sparerpauschbetrags, alle Banken zusammen.'),
    e('kest', 'Einbehaltene Kapitalertragsteuer'),
    e('kestSoli', 'Solidaritätszuschlag darauf'),
    e('kestKirche', 'Kirchensteuer darauf'),
  ] }] },
  { id: 'spenden', titel: 'Spenden', gruppen: [{ fuer: 'fall', felder: [
    e('spenden', 'Spenden und Beiträge an gemeinnützige Organisationen'),
    e('parteispenden', 'Spenden und Beiträge an Parteien'),
  ] }] },
];

export const ANLAGE = [
  { k: 'name', label: 'Gegenstand', typ: 'text' }, { k: 'datum', label: 'Gekauft am', typ: 'datum' },
  e('preis', 'Kaufpreis brutto'), w('ust', 'Umsatzsteuer auf der Rechnung', [['19', '19 %'], ['7', '7 %'], ['0', 'keine']]),
  b('vorsteuer', 'Das Finanzamt hat mir diese Umsatzsteuer erstattet', 'Oder du machst sie noch als Vorsteuer geltend.', { wenn: (o) => o.ust !== '0' }),
  z('anteil', 'Betrieblicher Anteil in %'),
  z('nutzungsdauer', 'Nutzungsdauer in Jahren', 'Computer und Software 1, Kamera 7, Büromöbel 13'),
  w('methode', 'Abschreibung', [['linear', 'gleichmäßig'], ['degressiv', 'degressiv (am Anfang mehr)']], 'Degressiv geht für bewegliche Gegenstände, gekauft von Juli 2025 bis Dezember 2027.'),
];
export const neueAnlage = () => ({ name: '', datum: '', preis: 0, ust: '19', vorsteuer: false, anteil: 100, nutzungsdauer: 1, methode: 'linear' });

const leer = (fuer) => {
  const o = {};
  for (const s of SEITEN) for (const g of s.gruppen) if (g.fuer === fuer) for (const f of g.felder) {
    o[f.k] = f.typ === 'ja' ? false : f.typ === 'wahl' ? f.optionen[0][0] : f.typ === 'text' || f.typ === 'datum' ? '' : 0;
  }
  return o;
};
export const neuePerson = () => ({ ...leer('person'), wochentage: 5, urlaub: 28, telefonMonate: 12 });
export const neuesKind = () => leer('kind');
export const neuerBetrieb = () => ({ ...leer('betrieb'), hebesatz: 400, vineAnteil: 100, anlagen: [] });
export const neuesQuartal = (nr) => ({ ...leer('quartal'), nr });
const QUARTALE = [1, 2, 3, 4];
export const neuerFall = (jahr) => ({ ...leer('fall'), quartale: QUARTALE.map(neuesQuartal), pvEinheiten: 1, betriebe: [], unterhaltMonate: 12, jahr, personen: [neuePerson(), neuePerson()], kinder: [], erledigt: {}, ausgeblendet: {}, belege: [], vinePosten: {}, dateien: {} });

/** Version 0.9.1 bis 0.9.4 kannte den Zeitraum nur als Text, z. B. „01.05. - 31.12.“. */
function zeitraum({ lstbZeitraum, ...x } = {}, jahr) {
  const d = [...String(lstbZeitraum || '').matchAll(/(\d{1,2})\.(\d{1,2})\./g)].map(([, t, m]) => `${jahr}-${m.padStart(2, '0')}-${t.padStart(2, '0')}`);
  return d.length === 2 && !x.beschVon && !x.beschBis ? { ...x, beschVon: d[0], beschBis: d[1] } : x;
}
/** Ergänzt fehlende Felder, damit ältere Dateien nach Updates weiter funktionieren. */
export const vervollstaendige = (f) => ({
  ...neuerFall(f.jahr), ...f,
  personen: [0, 1].map((i) => ({ ...neuePerson(), ...zeitraum(f.personen?.[i], f.jahr) })),
  kinder: (f.kinder || []).map((k) => ({ ...neuesKind(), ...k })),
  quartale: QUARTALE.map((nr, i) => ({ ...neuesQuartal(nr), ...f.quartale?.[i], nr })),
  betriebe: (f.betriebe || []).map((x) => ({ ...neuerBetrieb(), ...x, art: x.art === 'vineSo' ? 'vine' : x.art, anlagen: (x.anlagen || []).map((a) => ({ ...neueAnlage(), ...a })) })),
});

/** Übernimmt nur Stammdaten, keine Beträge. */
export function uebernimm(alt, jahr) {
  const stamm = (fuer, quelle, ziel) => {
    for (const s of SEITEN) for (const g of s.gruppen) if (g.fuer === fuer) for (const f of g.felder) if (f.stamm) ziel[f.k] = quelle[f.k];
    return ziel;
  };
  const neu = stamm('fall', alt, neuerFall(jahr));
  neu.personen = alt.personen.map((x) => stamm('person', x, neuePerson()));
  neu.kinder = alt.kinder.map((x) => stamm('kind', x, neuesKind()));
  // Anschaffungen wandern mit, weil sie über mehrere Jahre abgeschrieben werden.
  neu.betriebe = (alt.betriebe || []).map((x) => ({ ...stamm('betrieb', x, neuerBetrieb()), anlagen: structuredClone(x.anlagen || []) }));
  return neu;
}

/** Findet dasselbe Kind in einem anderen Jahr. */
export const gleichesKind = (liste, k) => liste.find((x) => (k.geburt && x.geburt === k.geburt) || (rufname(k) && rufname(x) === rufname(k) && (!x.geburt || !k.geburt)));

/** Füllt nur leere Stammdaten aus einem anderen Jahr. Vorhandene Eingaben und Häkchen bleiben. */
export function ergaenze(ziel, quelle) {
  const leerwert = { fall: neuerFall(ziel.jahr), person: neuePerson(), kind: neuesKind() };
  const fuelle = (fuer, von, nach) => {
    const felder = SEITEN.flatMap((s) => s.gruppen).filter((g) => g.fuer === fuer).flatMap((g) => g.felder).filter((f) => f.stamm);
    // Häkchen nur übernehmen, wenn dort noch gar nichts eingetragen war. Sonst wäre „nein“ von „nicht beantwortet“ nicht zu unterscheiden.
    const unberuehrt = felder.every((f) => nach[f.k] === leerwert[fuer][f.k]);
    if (unberuehrt) for (const f of felder) if (f.typ === 'ja') nach[f.k] = von[f.k];
    for (const s of SEITEN) for (const g of s.gruppen) if (g.fuer === fuer) for (const f of g.felder) {
      if (!f.stamm || f.typ === 'ja') continue;
      const kuerzer = f.typ === 'text' && nach[f.k] && String(von[f.k]).startsWith(`${nach[f.k]} `); // „Max“ → „Max Moritz“
      if (kuerzer || nach[f.k] === leerwert[fuer][f.k]) nach[f.k] = von[f.k];
    }
  };
  fuelle('fall', quelle, ziel);
  if (!ziel.betriebe.length) ziel.betriebe = uebernimm(quelle, ziel.jahr).betriebe;
  ziel.personen.forEach((x, i) => fuelle('person', quelle.personen[i], x));
  for (const k of quelle.kinder) {
    const da = gleichesKind(ziel.kinder, k);
    if (da) fuelle('kind', k, da); else ziel.kinder.push(uebernimm({ ...neuerFall(ziel.jahr), kinder: [k] }, ziel.jahr).kinder[0]);
  }
  return ziel;
}
