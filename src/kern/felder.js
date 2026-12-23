import { LAENDER } from './parameter.js';
// Eine Quelle für Formulare, Leerwerte und Übernahme ins nächste Jahr. stamm = wird übernommen.
const e = (k, label, hilfe, x) => ({ k, label, hilfe, typ: 'euro', ...x });
const z = (k, label, hilfe, x) => ({ k, label, hilfe, typ: 'zahl', ...x });
const b = (k, label, hilfe, x) => ({ k, label, hilfe, typ: 'ja', ...x });
const w = (k, label, optionen, hilfe, x) => ({ k, label, optionen, hilfe, typ: 'wahl', ...x });
const S = { stamm: true };

export const SEITEN = [
  { id: 'person', titel: 'Über dich', gruppen: [
    { fuer: 'fall', felder: [
      w('bundesland', 'Bundesland', LAENDER.map((l) => [l, l]), 'Bestimmt den Kirchensteuersatz.', S),
      b('verheiratet', 'Verheiratet oder verpartnert und zusammenlebend', 'Wir vergleichen dann automatisch gemeinsame und getrennte Abgabe.', S),
      b('alleinerziehend', 'Alleinerziehend', 'Du lebst mit mindestens einem Kind und ohne weitere erwachsene Person im Haushalt.', { ...S, wenn: (o) => !o.verheiratet }),
      w('wohnen', 'Du wohnst', [['miete', 'zur Miete'], ['eigentum', 'im Eigentum']], '', S),
    ] },
    { fuer: 'person', felder: [
      { k: 'name', label: 'Vorname', typ: 'text', ...S },
      z('geburtsjahr', 'Geburtsjahr', '', S),
      b('kirche', 'Kirchensteuerpflichtig', '', S),
      w('steuerklasse', 'Steuerklasse', ['1', '2', '3', '4', '4F', '5'].map((s) => [s, s === '4F' ? '4 mit Faktor' : s]), '', S),
      b('mehrereJobs', 'Mehrere Arbeitgeber gleichzeitig (Steuerklasse 6)'),
      b('beamter', 'Beamtin, Beamter oder Soldat:in', '', S),
      w('gdb', 'Grad der Behinderung', [0, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((g) => [String(g), g ? String(g) : 'keiner']), '', S),
      b('hilflos', 'Merkzeichen H, Bl, TBl oder Pflegegrad 4/5', '', S),
      b('andereEinkuenfte', 'Ich habe auch Rente, Mieteinnahmen, Selbstständigkeit, Gewerbe oder Auslandseinkünfte'),
    ] },
  ] },
  { id: 'lohn', titel: 'Lohn', text: 'Die Zahlen stehen auf deiner Lohnsteuerbescheinigung. Hattest du mehrere, trage die Summe ein.', gruppen: [
    { fuer: 'person', felder: [
      e('brutto', 'Bruttoarbeitslohn', 'Zeile 3'),
      e('lohnsteuer', 'Lohnsteuer', 'Zeile 4'),
      e('soli', 'Solidaritätszuschlag', 'Zeile 5'),
      e('kirchensteuer', 'Kirchensteuer', 'Zeile 6 (und 7)'),
      e('rvAg', 'Rentenversicherung, Arbeitgeberanteil', 'Zeile 22'),
      e('rvAn', 'Rentenversicherung, dein Anteil', 'Zeile 23'),
      e('kv', 'Krankenversicherung', 'Zeile 25, bei privater Versicherung der Basisbeitrag abzüglich Arbeitgeberzuschuss'),
      e('pv', 'Pflegeversicherung', 'Zeile 26'),
      e('av', 'Arbeitslosenversicherung', 'Zeile 27'),
      b('kvOhneKrankengeld', 'Privat oder ohne Krankengeldanspruch versichert', '', S),
      e('lohnersatz', 'Eltern-, Arbeitslosen-, Kranken- oder Kurzarbeitergeld', 'Steuerfrei, erhöht aber deinen Steuersatz.'),
    ] },
    { fuer: 'fall', felder: [e('vorauszahlungen', 'Geleistete Einkommensteuer-Vorauszahlungen')] },
  ] },
  { id: 'arbeit', titel: 'Arbeit und Weg', gruppen: [
    { titel: 'Arbeitstage', fuer: 'person', felder: [
      z('wochentage', 'Arbeitstage pro Woche', '', S),
      z('urlaub', 'Urlaubstage im Jahr', '', S),
      z('krank', 'Krankheitstage und andere Fehltage'),
      z('wegTage', 'Tage, an denen du zur Arbeit gefahren bist'),
      z('homeofficeTage', 'Tage im Homeoffice', 'Tage, an denen du überwiegend zu Hause gearbeitet hast.'),
      z('wegKm', 'Einfache Entfernung in km', 'Kürzeste Straßenverbindung, nur volle Kilometer.', S),
      b('wegAuto', 'Mit dem eigenen oder überlassenen Auto', 'Ohne Auto ist die Pauschale auf 4.500 € begrenzt.', S),
      e('oepnvKosten', 'Tickets für Bus und Bahn im Jahr'),
      e('wegErstattung', 'Fahrtkostenzuschuss des Arbeitgebers', 'Zeilen 17 und 18 der Lohnsteuerbescheinigung.'),
    ] },
    { titel: 'Weitere Ausgaben für den Job', fuer: 'person', felder: [
      e('arbeitsmittel', 'Arbeitsmittel', 'Laptop, Schreibtisch, Fachbücher, Arbeitskleidung: der berufliche Anteil.'),
      e('fortbildung', 'Fortbildung'),
      e('gewerkschaft', 'Gewerkschaft oder Berufsverband'),
      e('bewerbung', 'Bewerbungen'),
      e('telefonMonat', 'Telefon und Internet pro Monat', 'Bei beruflicher Nutzung zählen 20 %, höchstens 20 € im Monat.', S),
      z('telefonMonate', 'Monate mit beruflicher Nutzung'),
      e('konto', 'Kontoführung', 'Üblich sind 16 € ohne Nachweis.'),
      e('erstausbildung', 'Eigene erste Ausbildung oder erstes Studium'),
      e('sonstigeWk', 'Sonstiges', 'z. B. Berufsrechtsschutz, berufliche Unfallversicherung, Steuerberatung zum Lohn'),
    ] },
    { titel: 'Dienstreisen', fuer: 'person', zu: true, felder: [
      z('reise8h', 'Tage mit mehr als 8 Stunden sowie An- und Abreisetage'),
      z('reise24h', 'Volle Tage (24 Stunden)'),
      z('reiseKm', 'Gefahrene Kilometer im eigenen Auto', 'Hin- und Rückweg'),
      e('reiseKosten', 'Hotel, Tickets, Nebenkosten'),
      e('reiseErstattung', 'Vom Arbeitgeber erstattet'),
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
  { id: 'kinder', titel: 'Kinder', gruppen: [{ fuer: 'kind', felder: [
    { k: 'name', label: 'Vorname', typ: 'text', ...S },
    { k: 'geburt', label: 'Geburtsdatum', typ: 'datum', ...S },
    b('inAusbildung', 'Über 18 und in Ausbildung, Studium oder Freiwilligendienst', '', S),
    b('auswaerts', 'Wohnt für die Ausbildung auswärts', '', { ...S, wenn: (o) => o.inAusbildung }),
    b('vollerFreibetrag', 'Der volle Kinderfreibetrag steht mir zu', 'z. B. weil der andere Elternteil keinen Unterhalt zahlt', { ...S, wenn: (o, f) => !f.verheiratet }),
    e('betreuung', 'Kita, Hort, Tagesmutter, Babysitter', 'Ohne Essensgeld, bezahlt per Überweisung, bis zum 14. Geburtstag.'),
    e('schulgeld', 'Schulgeld für Privatschulen', 'Ohne Unterkunft und Verpflegung.'),
  ] }] },
  { id: 'vorsorge', titel: 'Versicherungen', gruppen: [{ fuer: 'person', felder: [
    e('versicherungen', 'Haftpflicht, Unfall, Berufsunfähigkeit, Risikoleben, Krankenzusatz', 'Jahresbeitrag. Ohne Hausrat, Rechtsschutz und Kasko.'),
    e('ruerup', 'Basisrente (Rürup)'),
    e('riesterBeitrag', 'Riester, eigene Beiträge'),
    e('riesterZulage', 'Riester, Zulagen'),
    e('kirchensteuerGezahlt', 'Kirchensteuer nachgezahlt', 'Für frühere Jahre, laut Steuerbescheid.'),
    e('kirchensteuerErstattet', 'Kirchensteuer erstattet', 'Für frühere Jahre, laut Steuerbescheid.'),
  ] }] },
  { id: 'haushalt', titel: 'Haushalt', text: 'Es zählen nur Arbeits-, Fahrt- und Maschinenkosten, kein Material. Bezahlt per Überweisung, nicht bar.', gruppen: [{ fuer: 'fall', felder: [
    e('handwerker', 'Handwerker, Schornsteinfeger, Wartung', 'Einschließlich der Anteile aus der Nebenkostenabrechnung.'),
    e('dienstleistungen', 'Putzhilfe, Gärtner, Winterdienst, Hausmeister, Umzug privat', 'Einschließlich der Anteile aus der Nebenkostenabrechnung.'),
    e('minijob', 'Minijob im Haushalt', 'Über die Minijob-Zentrale angemeldet.'),
    e('sanierung', 'Energetische Sanierung', 'Gesamtkosten im selbst bewohnten Haus, mindestens 10 Jahre alt.', { wenn: (o) => o.wohnen === 'eigentum' }),
    w('sanierungJahr', 'Jahr der Förderung', [['1', '1. Jahr'], ['2', '2. Jahr'], ['3', '3. Jahr']], '', { wenn: (o) => o.wohnen === 'eigentum' }),
  ] }] },
  { id: 'gesundheit', titel: 'Gesundheit und Hilfe', gruppen: [{ fuer: 'fall', felder: [
    e('krankheit', 'Selbst bezahlte Krankheitskosten', 'Zahnersatz, Brille, Zuzahlungen, Physiotherapie, Fahrten zum Arzt'),
    e('krankheitErstattet', 'Davon erstattet'),
    w('pflegegrad', 'Du pflegst unentgeltlich jemanden mit Pflegegrad', [['0', 'nein'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']]),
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

const leer = (fuer) => {
  const o = {};
  for (const s of SEITEN) for (const g of s.gruppen) if (g.fuer === fuer) for (const f of g.felder) {
    o[f.k] = f.typ === 'ja' ? false : f.typ === 'wahl' ? f.optionen[0][0] : f.typ === 'text' || f.typ === 'datum' ? '' : 0;
  }
  return o;
};
export const neuePerson = () => ({ ...leer('person'), wochentage: 5, urlaub: 28, telefonMonate: 12 });
export const neuesKind = () => leer('kind');
export const neuerFall = (jahr) => ({ ...leer('fall'), unterhaltMonate: 12, jahr, personen: [neuePerson(), neuePerson()], kinder: [], erledigt: {}, ausgeblendet: {} });

/** Ergänzt fehlende Felder, damit ältere Dateien nach Updates weiter funktionieren. */
export const vervollstaendige = (f) => ({
  ...neuerFall(f.jahr), ...f,
  personen: [0, 1].map((i) => ({ ...neuePerson(), ...f.personen?.[i] })),
  kinder: (f.kinder || []).map((k) => ({ ...neuesKind(), ...k })),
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
  return neu;
}
