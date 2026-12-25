import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { mkdtemp, mkdir, writeFile, symlink, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { liesXlsx } from '../src/kern/xlsx.js';
import { zahl } from '../src/ui/format.js';
import * as B from '../src/kern/belege.js';
import { neuerFall, neuesKind, neuerBetrieb } from '../src/kern/felder.js';
import { liste, lies, ablegen } from '../ordner.js';

function zip(dateien) {
  const lokal = [], zentral = []; let ort = 0;
  for (const [name, text] of Object.entries(dateien)) {
    const nb = Buffer.from(name), roh = Buffer.from(text), d = deflateRawSync(roh), l = Buffer.alloc(30), z = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(roh.length, 22); l.writeUInt16LE(nb.length, 26);
    z.writeUInt32LE(0x02014b50, 0); z.writeUInt16LE(8, 10); z.writeUInt32LE(d.length, 20); z.writeUInt32LE(roh.length, 24); z.writeUInt16LE(nb.length, 28); z.writeUInt32LE(ort, 42);
    lokal.push(l, nb, d); zentral.push(z, nb); ort += 30 + nb.length + d.length;
  }
  const c = Buffer.concat(zentral), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(dateien).length, 8); e.writeUInt16LE(Object.keys(dateien).length, 10); e.writeUInt32LE(c.length, 12); e.writeUInt32LE(ort, 16);
  return new Uint8Array(Buffer.concat([...lokal, c, e]));
}
const KOPF = ['Order Number', 'ASIN', 'Product Name', 'Order Type', 'Order Date', 'Shipped Date', 'Cancelled Date', 'Consideration Amount'];
function vineDatei(posten) {
  const worte = [], w = (t) => { if (!worte.includes(t)) worte.push(t); return worte.indexOf(t); };
  const zelle = (v, i, r) => (typeof v === 'number' ? `<c r="${'ABCDEFGH'[i]}${r}"><v>${v}</v></c>` : `<c r="${'ABCDEFGH'[i]}${r}" t="s"><v>${w(v)}</v></c>`);
  const z = [['Amazon Vine Itemized Report for 2026'], KOPF, ...posten].map((l, r) => `<row r="${r + 1}">${l.map((v, i) => zelle(v, i, r + 1)).join('')}${r > 1 ? `<c r="I${r + 1}"><f>H${r + 1}*0.6</f><v>1</v></c>` : ''}</row>`).join('');
  return zip({ 'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${z}</sheetData></worksheet>`, 'xl/sharedStrings.xml': `<sst>${worte.map((t) => `<si><t>${t.replace(/&/g, '&amp;')}</t></si>`).join('')}</sst>` });
}
const A = ['1', 'A1', 'Kabel & Co', 'ORDER', '28/12/2025', '02/01/2026', '', 10], C = ['2', 'A2', 'Lampe', 'ORDER', '30/06/2026', '01/07/2026', '', 20.5], S = ['1', 'A1', 'Kabel & Co', 'CANCELLATION', '28/12/2025', '02/01/2026', '05/04/2026', -10];

test('Vine-Tabelle: Quartale nach Versand, Storno, Prozentsatz aus der Formel', async () => {
  const v = B.liesVine(await liesXlsx(vineDatei([A, C, S])));
  assert.equal(v.jahr, 2026); assert.equal(v.anteil, 60); assert.equal(v.unklar, 0);
  assert.deepEqual(B.vineQuartale(v.posten, 2026), [10, -10, 20.5, 0]);
});
test('Vine: überlappende Tabellen zählen nichts doppelt', async () => {
  const f = neuerFall(2026);
  for (const p of [[A, C], [C], [A, C, S]]) B.uebernimmVine(f, B.liesVine(await liesXlsx(vineDatei(p))), 60);
  assert.equal(f.betriebe.length, 1); assert.equal(f.betriebe[0].vineWert, 20.5); assert.equal(f.betriebe[0].vineAnteil, 60);
});
test('Gleiche Bestellung zweimal in einer Datei zählt zweimal', async () => {
  assert.deepEqual(B.vineQuartale(B.liesVine(await liesXlsx(vineDatei([A, A]))).posten, 2026), [20, 0, 0, 0]);
});
test('Falsche Dateien werden erkannt', async () => {
  await assert.rejects(liesXlsx(new Uint8Array(100)), /keine lesbare Excel/);
  assert.equal(B.liesVine([{ A: { v: 'Hallo' } }]), null);
  assert.equal(B.liesVoranmeldung(['Rechnung']), null);
});
const UST = ['Umsatzsteuer-Voranmeldung', 'Jahr 2026', 'Zeitraum III. Kalendervierteljahr', 'zum Steuersatz von 19 Prozent 81 1.000 €', 'Vorsteuerbeträge (§ 15 Nummer 1 66 50,00 €', 'Vorauszahlung 83 140,00 €'];
test('Voranmeldung wird übernommen, unbekannte Angaben fallen auf', () => {
  const v = B.liesVoranmeldung(UST), f = B.uebernimmVoranmeldung(neuerFall(2026), v);
  assert.deepEqual([v.quartal, f.quartale[2].gemeldet, f.quartale[2].gemUmsatz, f.quartale[2].gemVorsteuer], [3, true, 1000, 50]);
  assert.match(B.liesVoranmeldung([...UST.slice(0, 5), 'Vorauszahlung 83 210,00 €']).fehler, /nicht kennt/);
});
test('Rechnung: Betrag, Datum, Arbeitskosten und Vorschlag', () => {
  const r = B.liesRechnung(['Schornsteinfeger Muster', 'Kundennummer 12.345', 'Rechnungsdatum: 5.3.2026', 'Leistung vom 01.02.2026', 'Nettobetrag 100,00 €', '19 % MwSt 19,00 €', 'Rechnungsbetrag 119,00 €', 'darin enthaltene Arbeitskosten 95,20 €'], '2026');
  assert.deepEqual(r, { absender: 'Schornsteinfeger Muster', datum: '2026-03-05', betrag: 119, ust: 19, arbeit: 95.2, angabe: '', rubrik: 'handwerker' });
  assert.equal(B.liesRechnung(['Laden', 'Summe EUR 1.234,56', 'Bar 2.000,00'], '2026').betrag, 1234.56);
});
const beleg = (o) => ({ hash: 'x', datei: 'a.pdf', datum: '2026-03-05', absender: 'Laden', betrag: 119, ust: 19, ...o });
test('Beleg buchen, doppelt ablehnen und wieder entfernen', () => {
  const f = neuerFall(2026); f.handwerker = 50;
  B.bucheBeleg(f, beleg(), 'fall|0|handwerker'); assert.equal(f.handwerker, 169);
  assert.throws(() => B.bucheBeleg(f, beleg({ datei: 'kopie.pdf' }), 'fall|0|handwerker'), /schon übernommen/);
  B.entferneBeleg(f, 'x'); assert.equal(f.handwerker, 50); assert.equal(f.belege.length, 0);
});
test('Betrieblicher Beleg: netto und Vorsteuer nur bei Regelbesteuerung', () => {
  for (const [status, netto, vst] of [['regel', 100, 19], ['ku', 119, 0]]) {
    const f = { ...neuerFall(2026), ustStatus: status, betriebe: [neuerBetrieb()] };
    B.bucheBeleg(f, beleg(), 'betrieb|0|sonstige'); assert.deepEqual([f.betriebe[0].sonstige, f.betriebe[0].vorsteuer], [netto, vst]);
  }
});
test('Nach dem Löschen eines Kindes stimmt die Zuordnung noch', () => {
  const f = neuerFall(2026); f.kinder = [neuesKind(), neuesKind()];
  B.bucheBeleg(f, beleg(), 'kind|1|betreuung'); f.kinder.splice(0, 1); B.zielEntfernt(f, 'kind', 0);
  assert.equal(f.kinder[0].betreuung, 119); B.entferneBeleg(f, 'x'); assert.equal(f.kinder[0].betreuung, 0);
});
test('Belegliste entschärft Formeln', () => {
  const f = neuerFall(2026); B.bucheBeleg(f, beleg({ absender: '=1+1"' }), '');
  assert.match(B.belegListe(f), /"05.03.2026";"'=1\+1""";119,00;19,00;"Nur abgelegt";"a.pdf"/);
});
test('Arbeitsordner: nur passende Dateien, kein Ausbruch, nie überschreiben', async () => {
  const o = await mkdtemp(path.join(os.tmpdir(), 'lotse-')), aussen = `${o}-aussen.pdf`;
  try {
    await mkdir(path.join(o, 'Kita')); await mkdir(path.join(o, 'Export'));
    for (const d of ['a.pdf', 'Kita/b.PDF', 'c.txt', '.d.pdf', '~$e.xlsx', 'Export/f.pdf']) await writeFile(path.join(o, d), 'x');
    await writeFile(aussen, 'geheim'); await symlink(aussen, path.join(o, 'link.pdf'));
    assert.deepEqual((await liste(o)).dateien.map((d) => d.pfad), ['a.pdf', path.join('Kita', 'b.PDF')]);
    assert.equal(String(await lies(o, 'a.pdf')), 'x');
    for (const p of [`../${path.basename(aussen)}`, aussen, 'link.pdf', 'c.txt']) await assert.rejects(lies(o, p), /nicht im Arbeitsordner/);
    const eins = await ablegen(o, 'Liste', 'csv', '1'), zwei = await ablegen(o, 'Liste', 'csv', '2');
    assert.notEqual(eins, zwei); assert.equal(await readFile(eins, 'utf8'), '1');
    await assert.rejects(ablegen(path.join(o, 'weg'), 'x', 'csv', ''));
  } finally { await rm(o, { recursive: true, force: true }); await rm(aussen, { force: true }); }
});

test('Arbeitskosten: netto bekommt 19 % dazu, brutto bleibt', () => {
  const f = neuerFall(2026), b = (x) => B.arbeitsBeleg({ hash: x.angabe, datei: '', datum: '2026-05-01', absender: 'Dach', ust: 500, ...x });
  B.bucheBeleg(f, b({ betrag: 200, angabe: 'netto' }), 'fall|0|handwerker'); assert.equal(f.handwerker, 238);
  assert.deepEqual([f.belege[0].netto, f.belege[0].ust, 'angabe' in f.belege[0]], [200, 38, false]);
  B.bucheBeleg(f, b({ betrag: 100, angabe: 'brutto' }), 'fall|0|handwerker'); assert.equal(f.handwerker, 338); assert.equal(f.belege[1].ust, 0);
  B.entferneBeleg(f, 'netto'); assert.equal(f.handwerker, 100);
  const a = (z) => B.liesRechnung(['Dach GmbH', z, 'Rechnungsbetrag 500,00 €'], '2026').angabe;
  assert.deepEqual([a('Arbeitskosten netto 200,00 €'), a('Arbeitskosten inkl. MwSt 238,00 €'), a('Arbeitskosten 200,00 €'), a('Dachrinne 90,00 €')], ['netto', 'brutto', '', '']);
});
test('Rechnung mit Werbespruch, Absenderzeile und Steuer neben dem Nettobetrag', () => {
  const r = B.liesRechnung(['BLITZBLANK Rechnung', 'Glasreinigung, Max Muster, Musterweg 45, 12345 Musterdorf', 'Musterdorf, 08.09.2026', '1 1,00 Reinigung 180,00 180,00', 'zzgl. 19% USt. auf Gesamt Netto: 180,00 34,20', 'Gesamtbetrag 214,20 €', 'Bitte bis zum 22.09.2026'], '2026');
  assert.deepEqual([r.absender, r.datum, r.betrag, r.ust], ['Glasreinigung, Max Muster', '2026-09-08', 214.2, 34.2]);
  assert.equal(B.liesRechnung(['Laden', 'Netto zzgl. MwSt 100,00', 'Gesamtbetrag 119,00 €'], '2026').ust, 0);
});
test('Beträge mit Plus zusammenzählen', () => {
  assert.deepEqual(['120 + 45,50', '1.200,10+0,2', '120 +', '12', '120 + x', '+ 5', '120 + + 3'].map(zahl), [165.5, 1200.3, 120, 12, null, null, null]);
});
test('Klimatechnik: Vorschlag Handwerker und Absender vor dem Trennzeichen', () => {
  const r = B.liesRechnung(['Klimex__Musterstraße 12__12345 Musterstadt', 'Montage Klimaanlage 300,00', 'Gesamtbetrag 357,00 €'], '2026');
  assert.deepEqual([r.absender, r.rubrik], ['Klimex', 'handwerker']);
});
