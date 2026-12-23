import { PARAMETER } from './parameter.js';
import { pvFrei, vineAnsatz } from './betrieb.js';
import { umsatzsteuer } from './umsatzsteuer.js';
import { kindMonate, alterAmJahresende, lohnersatzSumme, bewerbungskosten } from './rechner.js';
import { rufname } from './felder.js';
const tag = (d) => String(d || '').split('-').reverse().join('.');
const n = (x) => +x || 0;

/** Übertragungsliste für Mein ELSTER. art 'abruf' = kommt normalerweise per Datenabruf (eDaten). */
export function elsterListe(fall, ergebnis) {
  const p = PARAMETER[fall.jahr], P = fall.personen.slice(0, fall.verheiratet ? 2 : 1);
  const blaetter = [];
  const blatt = (id, titel, zeilen, hinweis) => {
    const z = zeilen.filter(([, w]) => w !== 0 && w !== '' && w !== false && w != null)
      .map(([name, w, o = {}], i) => ({ id: `${id}:${name}:${i}`, name, wert: w === true ? 'ja' : w, ...o }));
    if (z.length) blaetter.push({ id, titel, zeilen: z, hinweis });
  };
  const A = { abruf: true }, Z = { zahl: true };
  const wer = (i) => (P.length > 1 ? ` – ${rufname(P[i]) || `Person ${i + 1}`}` : '');

  blatt('haupt', 'Hauptvordruck', [
    ['Veranlagungsart', fall.verheiratet ? (ergebnis.art === 'zusammen' ? 'Zusammenveranlagung' : 'Einzelveranlagung (zwei Erklärungen)') : ''],
    ['Einkommensersatzleistungen', P.some(lohnersatzSumme) ? 'ja, siehe Beträge je Person' : ''],
    ...P.flatMap((x, i) => [['Elterngeld', x.elterngeld], ['Mutterschaftsgeld', x.mutterschaftsgeld], ['Krankengeld', x.krankengeld], ['Kinderkrankengeld', x.kinderkrankengeld],
      ['Arbeitslosengeld', x.arbeitslosengeld], ['Andere Ersatzleistungen', x.lohnersatz]].map(([t, w]) => [`${t}${wer(i)}`, n(w), A])),
    ['Steuernummer', fall.steuernummer], ['Finanzamt', fall.finanzamt], ['Straße und Hausnummer', fall.strasse], ['Postleitzahl', fall.plz], ['Wohnort', fall.ort],
    ...P.flatMap((x, i) => [['Name', x.nachname], ['Vorname', x.name], ['Geburtsdatum', tag(x.geburt)], ['Identifikationsnummer', x.idnr], ['Ausgeübter Beruf', x.beruf]].map(([t, w]) => [`${t}${wer(i)}`, w])),
  ], 'Die Bankverbindung trägst du direkt in Mein ELSTER ein.');

  P.forEach((x, i) => {
    const nr = `n${i}`;
    blatt(nr, `Anlage N${wer(i)}`, [
      ['Bruttoarbeitslohn', n(x.brutto), A], ['Arbeitslohn für mehrere Jahre, Entschädigungen (Zeile 10 der Bescheinigung)', n(x.mehrjahr), A], ['Kurzarbeitergeld, Zuschuss zum Mutterschaftsgeld u. a. (Zeile 15 der Bescheinigung)', n(x.kurzarbeitergeld), A],
      ['Entschädigungen (Zeile 19 der Bescheinigung)', n(x.entschaedigung), A], ['Versorgungsbezüge', n(x.versorgung), A], ['Versorgungsbezüge für mehrere Jahre', n(x.versorgungMehrjahr), A], ['Bemessungsgrundlage für den Versorgungsfreibetrag', n(x.versorgungBasis), A],
      ['Jahr des Versorgungsbeginns', x.versorgungBeginn, A], ['Erster und letzter Monat der Versorgungsbezüge', x.versorgungMonate, A], ['Sterbegeld, Kapitalauszahlungen, Nachzahlungen', n(x.versorgungEinmal), A],
      ['Steuerfreier Lohn nach Doppelbesteuerungsabkommen (Anlage N-AUS)', n(x.dba), A], ['Steuerfreier Lohn nach Auslandstätigkeitserlass (Anlage N-AUS)', n(x.ate), A], ['Freibetrag nach Abkommen mit der Türkei', n(x.freibetragTuerkei), A], ['Vom Arbeitgeber ausgezahltes Kindergeld', n(x.kindergeldAg), A], ['Lohnsteuer', n(x.lohnsteuer), A], ['Solidaritätszuschlag', n(x.soli), A], ['Kirchensteuer', n(x.kirchensteuer), A], ['Kirchensteuer des Ehepartners', n(x.kirchensteuerEhe), A],
      ['Erste Tätigkeitsstätte: Anschrift', x.arbeitsort], ['Erste Tätigkeitsstätte: aufgesucht an Tagen', n(x.wegTage), Z], ['Einfache Entfernung in km', Math.floor(n(x.wegKm)), Z],
      ['Davon mit eigenem oder überlassenem Pkw in km', x.wegAuto ? Math.floor(n(x.wegKm)) : 0, Z],
      ['Aufwendungen für öffentliche Verkehrsmittel', n(x.oepnvKosten)], ['Steuerfreie Arbeitgeberleistungen für den Weg', n(x.wegErstattung), A], ['Pauschal besteuerte Arbeitgeberleistungen für den Weg', n(x.wegPauschal), A],
      ['Beiträge zu Berufsverbänden', n(x.gewerkschaft)], ['Arbeitsmittel', n(x.arbeitsmittel)],
      ['Homeoffice-Pauschale: Anzahl Tage', Math.min(n(x.homeofficeTage), 210), Z],
      ['Fortbildungskosten', n(x.fortbildung)], ['Bewerbungskosten', bewerbungskosten(x, p)],
      ['Weitere Werbungskosten: Telefon und Internet', Math.min(n(x.telefonMonat) * 0.2, 20) * n(x.telefonMonate)],
      ['Weitere Werbungskosten: Kontoführung', n(x.konto)],
      ['Weitere Werbungskosten: Umzugskosten inkl. Pauschale', ergebnis.bescheide.flatMap((b) => b.wk)[i]?.posten.find((e) => e.id === 'umzug')?.betrag || 0],
      ['Weitere Werbungskosten: Sonstiges', n(x.sonstigeWk)],
      ['Auswärtstätigkeit: Fahrtkosten', n(x.reiseKm) * p.dienstreiseKm], ['Auswärtstätigkeit: Übernachtung und Nebenkosten', n(x.reiseKosten)],
      ['Verpflegung: Tage über 8 Stunden, An- und Abreise', n(x.reise8h), Z], ['Verpflegung: Tage mit 24 Stunden', n(x.reise24h), Z],
      ['Vom Arbeitgeber steuerfrei ersetzt', n(x.reiseErstattung)], ['Steuerfreie Verpflegungszuschüsse', n(x.verpflegungFrei), A],
    ], 'Prüfe übernommene Lohndaten gegen deine Lohnsteuerbescheinigung.');
    blatt(`dh${i}`, `Anlage N-Doppelte Haushaltsführung${wer(i)}`, [
      ['Kosten der Unterkunft im Jahr (höchstens 1.000 € je Monat)', Math.min(n(x.dhMiete), p.zweitwohnungMonat) * n(x.dhMonate)],
      ['Entfernung für Heimfahrten in km', n(x.dhKm), Z], ['Anzahl der Heimfahrten', n(x.dhFahrten), Z], ['Vom Arbeitgeber steuerfrei ersetzt', n(x.dhErstattung), A],
    ], 'ELSTER fragt zusätzlich nach Grund, Beginn und eigenem Hausstand.');
    blatt(`v${i}`, `Anlage Vorsorgeaufwand${wer(i)}`, [
      ['Rentenversicherung, Arbeitnehmeranteil', n(x.rvAn), A], ['Rentenversicherung, Arbeitgeberanteil', n(x.rvAg), A], ['Versorgungswerk, Arbeitnehmeranteil', n(x.rvAnWerk), A], ['Versorgungswerk, Arbeitgeberanteil', n(x.rvAgWerk), A],
      ['Basisrente (Rürup)', n(x.ruerup), A], ['Krankenversicherung', n(x.kv), A], ['Pflegeversicherung', n(x.pv), A], ['Zuschuss des Arbeitgebers zur gesetzlichen Krankenversicherung', n(x.kvAg), A], ['Zuschuss des Arbeitgebers zur privaten Krankenversicherung', n(x.kvAgPrivat), A], ['Private Kranken- und Pflegeversicherung (Zeile 28 der Bescheinigung)', n(x.kvPrivat), A], ['Zuschuss des Arbeitgebers zur Pflegeversicherung', n(x.pvAg), A], ['Arbeitslosenversicherung', n(x.av), A],
      ['Kein Anspruch auf Krankengeld', x.kvOhneKrankengeld],
      ['Unfall-, Haftpflicht-, Risikoleben- und weitere Versicherungen', n(x.versicherungen)],
    ]);
    blatt(`av${i}`, `Anlage AV${wer(i)}`, [['Riester, eigene Beiträge', n(x.riesterBeitrag), A], ['Riester, Zulagen', n(x.riesterZulage)]]);
    blatt(`kap${i}`, `Anlage KAP${wer(i)}`, [
      ['Antrag auf Günstigerprüfung', ergebnis.bescheide[ergebnis.art === 'einzel' ? i : 0].guenstiger],
      ['Antrag auf Überprüfung des Steuereinbehalts', n(x.kapitalErtrag) > 0 && !ergebnis.bescheide[ergebnis.art === 'einzel' ? i : 0].guenstiger],
      ['Kapitalerträge', n(x.kapitalErtrag)], ['Kapitalertragsteuer', n(x.kest)], ['Solidaritätszuschlag', n(x.kestSoli)], ['Kirchensteuer', n(x.kestKirche)],
    ], 'Übernimm die Aufteilung nach Aktiengewinnen und den genutzten Sparerpauschbetrag aus der Steuerbescheinigung.');
  });

  ergebnis.bescheide.flatMap((b) => b.betriebe).forEach((l, i) => l.forEach((b, j) => {
    const id = `eur${i}-${j}`;
    blatt(id, `Anlage EÜR: ${b.name}${wer(i)}`, [
      ...b.ein.map((x) => [x.name, x.betrag]), ...b.aus.map((x) => [x.name, x.betrag]), ['Gewinn oder Verlust', b.gewinn],
    ], `${fall.ustStatus === 'regel' ? 'Trage Einnahmen und Ausgaben netto ein, die Umsatzsteuer in die eigenen Zeilen.' : 'Als Kleinunternehmer trägst du Einnahmen bei „Betriebseinnahmen als umsatzsteuerlicher Kleinunternehmer“ ein, Ausgaben brutto.'}${fall.betriebe.length ? ' Anschaffungen über 800 € netto gehören zusätzlich in die Anlage AVEÜR.' : ''}`);
    blatt(`gs${i}-${j}`, `${b.gewerblich ? 'Anlage G' : 'Anlage S'}: ${b.name}${wer(i)}`, [
      ['Gewinn oder Verlust', b.gewinn], ['Gewerbesteuer-Messbetrag', b.messbetrag], ['Tatsächlich zu zahlende Gewerbesteuer', b.gewerbesteuer],
    ], b.messbetrag ? 'Du musst zusätzlich eine Gewerbesteuererklärung abgeben.' : '');
  }));
  if (fall.ustStatus === 'regel' && (fall.betriebe.length || n(fall.pvKwp))) {
    const u = umsatzsteuer(fall), vineNetto = Math.floor(fall.betriebe.reduce((x, b) => x + vineAnsatz(b), 0) / 1.19);
    const zeile = (id, name, wert, o) => ({ id: `ust:${id}`, name, wert, ...o });
    u.quartale.forEach((q, i) => { if (!q.leer && !q.gemeldet) blaetter.push({ id: `ustva${i + 1}`, titel: `Umsatzsteuer-Voranmeldung ${i + 1}. Quartal ${fall.jahr}`,
      hinweis: 'Eigenes Formular in Mein ELSTER.', zeilen: [zeile(`q${i}u`, 'Kennzahl 81: Umsätze zu 19 %', q.umsatz, Z), zeile(`q${i}v`, 'Kennzahl 66: Vorsteuer', q.vorsteuer), zeile(`q${i}z`, 'Kennzahl 83: Vorauszahlung oder Überschuss', q.zahllast)] }); });
    blaetter.push({ id: 'ust', titel: `Umsatzsteuererklärung ${fall.jahr}`,
      zeilen: !u.leer ? [zeile('l', 'Lieferungen und sonstige Leistungen zu 19 %', u.lieferungen, Z), zeile('w', 'Unentgeltliche Wertabgaben zu 19 % (Eigenverbrauch)', u.wertabgaben, Z), zeile('s', 'Summe der Steuer', u.steuer),
        zeile('v', 'Vorsteuer aus Rechnungen', u.vorsteuer), zeile('r', 'Verbleibende Umsatzsteuer', u.verbleibend), zeile('p', 'Vorauszahlungssoll', u.soll), zeile('a', 'Abschlusszahlung (Minus = Erstattung)', u.abschluss)]
        : vineNetto ? [zeile('vine', 'Vine: Umsätze zu 19 %, ohne Umsatzsteuer', vineNetto, Z), zeile('vineSteuer', 'Vine: Steuer', Math.round(vineNetto * 19) / 100)] : [],
      hinweis: `Eigenes Formular in Mein ELSTER, eine Erklärung für alle Tätigkeiten zusammen. ${u.leer ? 'Trage deine Quartale unter „Umsatzsteuer melden“ ein, dann stehen hier alle Werte.' : 'Vergleiche das Vorauszahlungssoll mit deinen abgegebenen Voranmeldungen.'}` });
  }
  if (pvFrei(fall)?.frei) blaetter.push({ id: 'pv', titel: 'Photovoltaik', zeilen: [], hinweis: 'Deine Anlage ist einkommensteuerfrei. Sie gehört weder in die Anlage G noch in eine Anlage EÜR.' });

  fall.kinder.forEach((k, i) => {
    const monate = kindMonate(k, fall.jahr);
    if (!monate) return;
    blatt(`kind${i}`, `Anlage Kind – ${rufname(k) || `Kind ${i + 1}`}`, [
      ['Identifikationsnummer', k.idnr], ['Vorname', k.name], ['Abweichender Familienname', k.nachname && k.nachname !== P[0].nachname ? k.nachname : ''],
      ['Geburtsdatum', k.geburt.split('-').reverse().join('.')],
      ['Anspruch auf Kindergeld im Jahr', p.kindergeld * monate * (fall.verheiratet || k.vollerFreibetrag ? 1 : 0.5)],
      ['Über 18: in Ausbildung', !!k.inAusbildung && alterAmJahresende(k, fall.jahr) >= 18], ['Auswärtige Unterbringung', k.inAusbildung && k.auswaerts],
      ['Alleinerziehend: Entlastungsbetrag', !fall.verheiratet && fall.alleinerziehend],
      ['Kinderbetreuungskosten (gesamt)', n(k.betreuung)], ['Steuerfreier Ersatz für Kinderbetreuung', n(k.betreuungZuschuss)], ['Schulgeld (gesamt)', n(k.schulgeld)],
      ['Übertragung des Behinderten-Pauschbetrags beantragt', n(k.gdb) > 0 || k.hilflos], ['Grad der Behinderung des Kindes', n(k.gdb), Z], ['Kind ist blind oder hilflos', k.hilflos],
    ], 'ELSTER braucht zusätzlich die Steuer-ID des Kindes und Angaben zum anderen Elternteil.');
  });

  blatt('sa', 'Anlage Sonderausgaben', [
    ...P.flatMap((x, i) => [[`Kirchensteuer gezahlt (ohne Lohnabzug)${wer(i)}`, n(x.kirchensteuerGezahlt)], [`Kirchensteuer erstattet${wer(i)}`, n(x.kirchensteuerErstattet)], [`Eigene Erstausbildung${wer(i)}`, n(x.erstausbildung)]]),
    ['Spenden und Mitgliedsbeiträge, gemeinnützig', n(fall.spenden)], ['Zuwendungen an politische Parteien', n(fall.parteispenden)],
  ]);
  blatt('agb', 'Anlage Außergewöhnliche Belastungen', [
    ...P.flatMap((x, i) => [[`Grad der Behinderung${wer(i)}`, n(x.gdb), Z], [`Blind oder hilflos${wer(i)}`, x.hilflos]]),
    ['Pflege-Pauschbetrag: Pflegegrad', n(fall.pflegegrad), Z],
    ['Krankheitskosten', n(fall.krankheit)], ['Erstattungen dazu', n(fall.krankheitErstattet)],
  ]);
  blatt('unt', 'Anlage Unterhalt', n(fall.unterhalt) ? [
    ['Unterhaltsleistungen', n(fall.unterhalt)], ['Monate', n(fall.unterhaltMonate), Z], ['Einkünfte der unterstützten Person', n(fall.unterhaltEinkuenfte)], ['Übernommene Kranken- und Pflegeversicherung', n(fall.unterhaltKv)],
  ] : [], 'ELSTER fragt zusätzlich nach Name, Steuer-ID und Vermögen der unterstützten Person.');
  blatt('haus', 'Anlage Haushaltsnahe Aufwendungen', [
    ['Minijob im Haushalt', n(fall.minijob)], ['Haushaltsnahe Dienstleistungen', n(fall.dienstleistungen)], ['Handwerkerleistungen (nur Arbeitskosten)', n(fall.handwerker)],
  ]);
  blatt('energie', 'Anlage Energetische Maßnahmen', [['Aufwendungen', n(fall.sanierung)]], 'Du brauchst die Bescheinigung des Fachbetriebs.');
  return blaetter;
}
