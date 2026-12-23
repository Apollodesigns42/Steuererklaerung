import test from 'node:test';
import assert from 'node:assert/strict';
import { PARAMETER, JAHRE } from '../src/kern/parameter.js';
import { grundtarif, tarif, tarifMitProgression, soli, kindMonate, werbungskosten, zumutbareBelastung, rechne } from '../src/kern/rechner.js';
import { neuerFall, neuesKind, uebernimm } from '../src/kern/felder.js';
import { tipps } from '../src/kern/tipps.js';
import { elsterListe } from '../src/kern/elster.js';

const heute = new Date(2026, 11, 23);
const fall = (jahr = 2025, person = {}, rest = {}) => {
  const f = neuerFall(jahr);
  Object.assign(f, rest);
  Object.assign(f.personen[0], { brutto: 50000, lohnsteuer: 7500, rvAn: 4650, rvAg: 4650, kv: 4275, pv: 1200, av: 650 }, person);
  return f;
};

test('Tarif ist an allen Zonengrenzen stetig und steigt', () => {
  for (const j of JAHRE) {
    const p = PARAMETER[j];
    for (const g of [p.tarif.g, p.tarif.e2, p.tarif.e3, p.tarif.e4]) {
      const d = grundtarif(g + 1, p) - grundtarif(g, p);
      assert.ok(d >= 0 && d <= 1, `${j} Grenze ${g}: Sprung ${d}`);
    }
    for (let x = 0, v = 0; x < 300000; x += 97) { const s = grundtarif(x, p); assert.ok(s >= v); v = s; }
  }
});
test('Tarif: von Hand gerechnete Werte', () => {
  // 2025, 50.000: z = 3,2557; (176,64z + 2397)z + 1015,13 = 10.691,3
  assert.equal(grundtarif(50000, PARAMETER[2025]), 10691);
  assert.equal(grundtarif(100000, PARAMETER[2025]), 31088);
  // 2026, 50.000: z = 3,2201; (173,10z + 2397)z + 1034,87 = 10.548,3
  assert.equal(grundtarif(50000, PARAMETER[2026]), 10548);
  assert.equal(grundtarif(12348, PARAMETER[2026]), 0);
  assert.equal(tarif(100000, PARAMETER[2025], true), 21382);
});
test('Progressionsvorbehalt erhöht die Steuer', () => {
  const p = PARAMETER[2025];
  assert.equal(tarifMitProgression(30000, 0, p, false), tarif(30000, p, false));
  assert.ok(tarifMitProgression(30000, 10000, p, false) > tarif(30000, p, false));
  assert.equal(tarifMitProgression(0, 10000, p, false), 0);
});
test('Soli: Freigrenze und Milderungszone', () => {
  const p = PARAMETER[2025];
  assert.equal(soli(19950, p, false), 0);
  assert.equal(soli(20950, p, false), 119);
  assert.equal(soli(60000, p, false), 3300);
});
test('Kindergeldmonate', () => {
  assert.equal(kindMonate({ geburt: '2020-03-10' }, 2025), 12);
  assert.equal(kindMonate({ geburt: '2025-11-30' }, 2025), 2);
  assert.equal(kindMonate({ geburt: '2007-05-15' }, 2025), 5);
  assert.equal(kindMonate({ geburt: '2007-05-01' }, 2025), 4);
  assert.equal(kindMonate({ geburt: '2007-05-15', inAusbildung: true }, 2025), 12);
  assert.equal(kindMonate({ geburt: '2026-01-01' }, 2025), 0);
});
test('Pendlerpauschale 2025 gestaffelt, 2026 ab dem ersten Kilometer', () => {
  const x = { brutto: 50000, wegKm: 30.9, wegTage: 200, wegAuto: true };
  assert.equal(werbungskosten(x, PARAMETER[2025]).gesamt, 1960);
  assert.equal(werbungskosten(x, PARAMETER[2026]).gesamt, 2280);
});
test('Pendlerpauschale ohne Auto ist gedeckelt, Tickets können höher sein', () => {
  const x = { brutto: 50000, wegKm: 100, wegTage: 200 };
  assert.equal(werbungskosten(x, PARAMETER[2026]).gesamt, 4500);
  assert.equal(werbungskosten({ ...x, oepnvKosten: 5000 }, PARAMETER[2026]).gesamt, 5000);
});
test('Gewerkschaft zählt erst 2026 zusätzlich zur Pauschale', () => {
  assert.equal(werbungskosten({ brutto: 50000, gewerkschaft: 400 }, PARAMETER[2025]).abzug, 1230);
  assert.equal(werbungskosten({ brutto: 50000, gewerkschaft: 400 }, PARAMETER[2026]).abzug, 1630);
});
test('Homeoffice ist bei 210 Tagen gedeckelt', () => {
  assert.equal(werbungskosten({ brutto: 50000, homeofficeTage: 230 }, PARAMETER[2025]).gesamt, 1260);
});
test('Zumutbare Belastung stufenweise', () => {
  assert.equal(zumutbareBelastung(20000, 0, false), 1046.6);
  assert.equal(zumutbareBelastung(60000, 1, true), cent(306.8 + 1073.7 + 354.8));
  function cent(x) { return Math.round(x * 100) / 100; }
});
test('Vollständiger Einzelfall 2025, von Hand nachgerechnet', () => {
  // 50.000 − 1.230 = 48.770; Altersvorsorge 4.650; KV 4.104 + PV 1.200 = 5.304; Pauschbetrag 36 → zvE 38.780
  const r = rechne(fall());
  assert.equal(r.haupt.zvE, 38780);
  assert.equal(r.haupt.est, grundtarif(38780, PARAMETER[2025]));
  assert.equal(r.erstattung, 7500 - r.haupt.est);
});
test('Ehepaar wählt die günstigere Veranlagung', () => {
  const f = fall(2025, {}, { verheiratet: true });
  const r = rechne(f);
  assert.equal(r.art, 'zusammen');
  assert.ok(r.vergleich.zusammen > r.vergleich.einzel);
});
test('Kinderfreibetrag bei hohem, Kindergeld bei niedrigem Einkommen', () => {
  const kind = { ...neuesKind(), geburt: '2018-01-01' };
  const hoch = rechne(fall(2025, { brutto: 200000 }, { verheiratet: true, kinder: [kind] }));
  const niedrig = rechne(fall(2025, {}, { verheiratet: true, kinder: [kind] }));
  assert.ok(hoch.haupt.mitFreibetrag);
  assert.ok(!niedrig.haupt.mitFreibetrag);
});
test('Kapitalerträge: ungenutzter Sparerpauschbetrag wird erstattet', () => {
  const ohne = rechne(fall(2025, { brutto: 90000 }));
  const mit = rechne(fall(2025, { brutto: 90000, kapitalErtrag: 1000, kest: 250, kestSoli: 13.75 }));
  assert.equal(Math.round((mit.erstattung - ohne.erstattung) * 100), 26375);
});
test('Günstigerprüfung greift bei niedrigem Einkommen', () => {
  assert.ok(rechne(fall(2025, { brutto: 14000, kapitalErtrag: 3000, kest: 500 })).haupt.guenstiger);
});
test('Steuerermäßigung kann die Steuer nur auf null senken', () => {
  const r = rechne(fall(2025, { brutto: 20000, lohnsteuer: 100 }, { handwerker: 6000 }));
  assert.equal(r.haupt.est, 0);
  assert.equal(r.erstattung, 100);
});

test('Tipps: Betrag entspricht der tatsächlichen Änderung nach Eingabe', () => {
  const f = fall(2025, { wegKm: 25, wegTage: 180, wegAuto: true });
  const t = tipps(f, heute).find((x) => x.id === 'nebenkosten');
  const neu = structuredClone(f); neu.dienstleistungen = 200;
  assert.equal(t.wert, Math.round(rechne(neu).erstattung - rechne(f).erstattung));
});
test('Tipps: kein Geldversprechen, wenn keine Steuer anfällt', () => {
  const f = fall(2025, { brutto: 11000, lohnsteuer: 0, rvAn: 1000, rvAg: 1000 }, { kinder: [{ ...neuesKind(), geburt: '2020-01-01' }] });
  assert.deepEqual(tipps(f, heute).filter((t) => t.art === 'geld'), []);
});
test('Tipps: Frist erkennt Pflichtabgabe und Verspätung', () => {
  const t = tipps(fall(2025, { lohnersatz: 5000 }), heute).find((x) => x.id === 'pflicht');
  assert.match(t.titel, /31\.7\.2026/);
  assert.equal(t.art, 'pruefen');
  assert.ok(tipps(fall(), heute).some((x) => x.id === 'freiwillig'));
});
test('Tipps: zwei verschiedene Menschen bekommen verschiedene Tipps', () => {
  const ids = (f) => tipps(f, heute).map((t) => t.id).join();
  assert.notEqual(ids(fall()), ids(fall(2026, { gewerkschaft: 300, wegKm: 60, wegTage: 210 }, { verheiratet: true, wohnen: 'eigentum' })));
});
test('ELSTER-Liste enthält nur ausgefüllte Felder', () => {
  const f = fall(2025, { wegTage: 100, wegKm: 12 });
  const l = elsterListe(f, rechne(f));
  assert.deepEqual(l.map((b) => b.id), ['n0', 'v0']);
  assert.ok(l[0].zeilen.every((z) => z.wert));
});
test('Übernahme ins nächste Jahr lässt Beträge leer', () => {
  const u = uebernimm(fall(2025, { name: 'A', wegKm: 12 }, { handwerker: 500, bundesland: 'Bayern' }), 2026);
  assert.equal(u.personen[0].name, 'A');
  assert.equal(u.personen[0].wegKm, 12);
  assert.equal(u.personen[0].brutto, 0);
  assert.equal(u.handwerker, 0);
  assert.equal(u.bundesland, 'Bayern');
});
