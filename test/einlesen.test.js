import test from 'node:test';
import assert from 'node:assert/strict';
import { liesProtokoll, uebernimmEintraege, betrag } from '../src/kern/einlesen.js';
import { zuZeilen } from '../src/ui/pdfleser.js';
import { neuerFall } from '../src/kern/felder.js';

// Erfundene Werte im Aufbau des ERiC-Ausdrucks. „|“ trennt Bezeichnung und Wert.
const text = `Finanzamt Musterstadt Steuernummer 012/345/67890
Hauptvordruck ESt 1 A
Steuerpflichtige Person. Nur bei Zusammenveranlagung: Ehemann oder Person A
Name|MÃller
Vorname|Max Moritz
Straße (derzeitige Adresse)|Musterweg
Hausnummer|6
Postleitzahl (Inland)|12345
Wohnort|Musterstadt
Geburtsdatum|01.02.1980
Religion am 31.12.2025|nicht
|kirchensteuerpflichtig
Zusammenveranlagung
Nur bei Zusammenveranlagung: Ehefrau oder Person B (Ehepartner/-in B /
Vorname|Erika
Geburtsdatum|03.04.1982
Religion am 31.12.2025|Evangelisch
2025 Seite 2 von 5
Einkommensersatzleistungen (Ehefrau / Person B)
Art der Leistung|Elterngeld
Betrag|1.000
Einkommensersatzleistungen, die dem|1.000
Anlage Sonderausgaben
2025 gezahlt
Art der Leistung|Kirchensteuer lt. Lohnsteuerbescheinigung
soweit diese nicht als Zuschlag zur Abgeltungsteuer|300,20
soweit diese nicht als Zuschlag zur Abgeltungsteuer|301
2025 erstattet
soweit diese nicht als Zuschlag zur Abgeltungsteuer|50
- zur Förderung steuerbegünstigter Zwecke an Empfänger|75
1. Anlage Kind
Vorname|Lena
Geburtsdatum|05.06.2020
Betrag|400
berücksichtigungsfähige Gesamtaufwendungen der Eltern|400
Anlage S (Steuerpflichtige Person / Ehemann / Person A)
genaue Bezeichnung des Betriebs / Teilbetriebs /|Produkttester Amazon
|Vine
Veräußerungsgewinn vor Abzug des Freibetrags nach § 16|2.000
Anlage N (Steuerpflichtige Person / Ehemann / Person A)
Lohnsteuerbescheinigung(en) Steuerklasse 1-5
Bruttoarbeitslohn einschließlich Sachbezüge|40.000,00
Summe Lohnsteuerbescheinigung(en) Steuerklasse 1-5
Steuerklasse|4
Bruttoarbeitslohn einschließlich Sachbezüge|40.000
Lohnsteuer|6.000,50
Kirchensteuer des Arbeitnehmers|100,10
Kirchensteuer für den Ehegatten / Lebenspartner (nur bei|100,10
aufgesucht an Tagen|150
einfache Entfernung in Kilometern (auf volle Kilometer|20
davon mit eigenem oder zur Nutzung überlassenem PKW|20
Anlage N (Ehefrau / Person B)
Summe Lohnsteuerbescheinigung(en) Steuerklasse 1-5
Bruttoarbeitslohn einschließlich Sachbezüge|30.000
Anlage SO
Einkünfte|2.000
Anlage Vorsorgeaufwand
Beiträge zur inländischen gesetzlichen Kranken- und Pflegeversicherung (Ehefrau / Person B)
Arbeitnehmerbeiträge zu Krankenversicherungen laut Nr. 25|4.000
Steuerfreie Arbeitgeberzuschüsse (Ehefrau / Person B)
Gesetzliche Krankenversicherung laut Nr. 24 a der|1.900
Steuerpflichtige Person / Ehegatten / Lebenspartner: Beiträge (abzüglich steuerfreier
freiwilligen eigenständigen Erwerbs- und Berufsunfähigkeitsversicherungen
Summe|600
Unfall- und Haftpflichtversicherungen sowie Risikoversicherungen
Summe|200
Rentenversicherungen ohne Kapitalwahlrecht mit Laufzeitbeginn
Summe|-30`;
const zeilen = (t) => t.split('\n').map((z) => { const [links, rechts = ''] = z.split('|'); return { links, rechts }; });

test('Protokoll: Werte landen bei der richtigen Person', () => {
  const r = liesProtokoll(zeilen(text)), f = uebernimmEintraege(neuerFall(2025), r.eintraege), [a, b] = f.personen;
  assert.equal(r.jahr, 2025); assert.equal(f.verheiratet, true);
  assert.deepEqual([a.name, a.geburt, a.kirche, a.brutto, a.lohnsteuer, a.kirchensteuer], ['Max Moritz', '1980-02-01', false, 40000, 6000.5, 200.2]);
  assert.deepEqual([a.wegTage, a.wegKm, a.wegAuto, a.steuerklasse], [150, 20, true, '4']);
  assert.deepEqual([b.name, b.kirche, b.brutto, b.elterngeld, b.lohnersatz, b.kv, b.kvAg], ['Erika', true, 30000, 1000, 0, 4000, 1900]);
  assert.deepEqual([f.finanzamt, f.steuernummer, f.strasse, f.plz, f.ort], ['Musterstadt', '012/345/67890', 'Musterweg 6', '12345', 'Musterstadt']);
  assert.equal(r.defekterName, 'MÃller');
  assert.equal(a.versicherungen, 800); assert.equal(b.versicherungen, 0);
  assert.equal(a.kirchensteuerErstattet, 50); assert.equal(a.kirchensteuerGezahlt, 0); assert.equal(f.spenden, 75);
  assert.deepEqual([f.kinder.length, f.kinder[0].geburt, f.kinder[0].betreuung], [1, '2020-06-05', 400]);
});
test('Vine in zwei Anlagen wird einmal übernommen und gemeldet', () => {
  const r = liesProtokoll(zeilen(text)), f = uebernimmEintraege(neuerFall(2025), r.eintraege);
  assert.equal(f.betriebe.length, 1); assert.equal(f.betriebe[0].vineWert, 2000); assert.equal(f.betriebe[0].vineAnteil, 100);
  assert.ok(r.hinweise.some((h) => h.includes('zweimal')));
  assert.ok(!r.rest.some((x) => x.wo === 'Anlage SO'));
  assert.deepEqual(r.rest.map((x) => x.wert), ['-30']);
});
test('Nochmaliges Einlesen legt nichts doppelt an', () => {
  const r = liesProtokoll(zeilen(text)), f = uebernimmEintraege(neuerFall(2025), r.eintraege);
  uebernimmEintraege(f, r.eintraege);
  assert.equal(f.kinder.length, 1); assert.equal(f.betriebe.length, 1);
});
test('Abgewählte Werte bleiben unverändert', () => {
  const r = liesProtokoll(zeilen(text)), f = neuerFall(2025); f.personen[0].brutto = 5;
  uebernimmEintraege(f, r.eintraege.filter((e) => e.k !== 'brutto'), r.eintraege);
  assert.equal(f.personen[0].brutto, 5); assert.equal(f.personen[0].lohnsteuer, 6000.5);
});
test('Lesefehler: abweichende Summe und unlesbare Zahl werden gemeldet', () => {
  const h = (von, nach) => liesProtokoll(zeilen(text.replace(von, nach))).hinweise.join(' ');
  assert.match(h('Sachbezüge|40.000,00', 'Sachbezüge|46.000,00'), /passen nicht zusammen/);
  assert.match(h('Lohnsteuer|6.000,50', 'Lohnsteuer|6.0O0,50'), /nicht sicher lesbar/);
  assert.doesNotMatch(h('x', 'x'), /passen nicht|nicht sicher/);
});
test('Andere PDFs werden abgelehnt', () => {
  assert.throws(() => liesProtokoll(zeilen('Rechnung\nSumme|12,00')), /kein ELSTER-Protokoll/);
});
test('Beträge und Spalten', () => {
  assert.deepEqual(['1.234,56', '-268', '21.304, 46', '12.34', 'Vine', '01.01-31.12'].map(betrag), [1234.56, -268, 21304.46, null, null, null]);
  const w = (t, x, x2, y) => ({ t, x, x2, y, h: 0.015 });
  assert.deepEqual(zuZeilen([w('Lohnsteuer', 0.14, 0.21, 0.5), w('6.000,50', 0.66, 0.72, 0.502), w('breite', 0.4, 0.533, 0.6), w('Überschrift', 0.54, 0.7, 0.6)]),
    [{ links: 'Lohnsteuer', rechts: '6.000,50' }, { links: 'breite Überschrift', rechts: '' }]);
});
