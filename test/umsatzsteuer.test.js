import test from 'node:test';
import assert from 'node:assert/strict';
import { umsatzsteuer, abgabe } from '../src/kern/umsatzsteuer.js';
import { rechne } from '../src/kern/rechner.js';
import { tipps } from '../src/kern/tipps.js';
import { elsterListe } from '../src/kern/elster.js';
import { neuerFall, neuerBetrieb, neuesQuartal, vervollstaendige } from '../src/kern/felder.js';

const heute = new Date(2026, 11, 23);
const fall = (qs, rest = {}) => ({ ...neuerFall(2026), ustStatus: 'regel', pvKwp: 9, betriebe: [{ ...neuerBetrieb(), art: 'vine', name: 'Vine', vineAnteil: 60 }],
  quartale: [0, 1, 2, 3].map((i) => ({ ...neuesQuartal(i + 1), ...qs[i] })), ...rest });
// 1.190 € × 60 % ÷ 1,19 = 600 netto; 500 kWh × 20 ct = 100; 1.000 kWh × 8 ct = 80
const q = { vine: 1190, eigenKwh: 500, eigenCent: 20, einspKwh: 1000, einspCent: 8, vorsteuer: 100 };

test('Voranmeldung: Vine herausgerechnet, Photovoltaik dazu, Vorsteuer ab', () => {
  const r = umsatzsteuer(fall([q])).quartale[0];
  assert.equal(r.umsatz, 780); assert.equal(r.steuer, 148.2); assert.equal(r.zahllast, 48.2);
});
test('Umsatz wird auf volle Euro abgerundet, Überschuss ist negativ', () => {
  const r = umsatzsteuer(fall([{ ...q, vine: 0, eigenCent: 20.19 }])).quartale[0];
  assert.equal(r.umsatz, 180); assert.equal(r.zahllast, -65.8);
});
test('Jahreserklärung gleicht zu hohe Voranmeldungen aus', () => {
  // gemeldet 714 + 180 = 894 → 169,86 − 100 = 69,86; richtig 48,20
  const u = umsatzsteuer(fall([{ ...q, gemeldet: true, gemUmsatz: 894, gemVorsteuer: 100 }, q]));
  assert.equal(u.lieferungen, 1360); assert.equal(u.wertabgaben, 200); assert.equal(u.steuer, 296.4); assert.equal(u.vorsteuer, 200);
  assert.equal(u.soll, 118.06); assert.equal(u.abschluss, -21.66);
  assert.equal(u.uebernahme.vineWert, 2380); assert.equal(u.uebernahme.vineUst, 249.66); // 714 × 19 % + 600 × 19 %
});
test('Viertes Quartal zählt für die Einkommensteuer nur bei Zahlung bis 10. Januar', () => {
  const u = (bezahlt) => umsatzsteuer(fall([{}, {}, {}, { ...q, bezahlt }])).uebernahme.vineUst;
  assert.equal(u(false), 0); assert.equal(u(true), 114);
});
test('Abgabetermine weichen dem Wochenende aus', () => {
  assert.equal(abgabe(2026, 4).toDateString(), new Date(2027, 0, 11).toDateString());
  assert.equal(abgabe(2026, 1).toDateString(), new Date(2026, 3, 10).toDateString());
});
test('Tipps unterscheiden zu viel und zu wenig gemeldet', () => {
  const ids = (gemUmsatz) => tipps(fall([{ ...q, gemeldet: true, gemUmsatz, gemVorsteuer: 100 }]), heute).map((t) => t.id);
  assert.ok(ids(894).includes('ust-viel') && !ids(894).includes('ust-wenig'));
  assert.ok(ids(700).includes('ust-wenig') && !ids(700).includes('ust-viel'));
  assert.ok(!ids(780).some((i) => i === 'ust-viel' || i === 'ust-wenig'));
});
test('ELSTER-Liste: nur offene Voranmeldungen, Jahreserklärung vollständig', () => {
  const f = fall([{ ...q, gemeldet: true, gemUmsatz: 780, gemVorsteuer: 100 }, q]), l = elsterListe(f, rechne(f));
  assert.deepEqual(l.filter((b) => b.id.startsWith('ustva')).map((b) => b.id), ['ustva2']);
  assert.equal(l.find((b) => b.id === 'ust').zeilen.length, 7);
});
test('Alte Dateien ohne Quartale laden weiter', () => {
  const { quartale, ...alt } = neuerFall(2026);
  assert.equal(vervollstaendige(alt).quartale.length, 4);
  assert.equal(umsatzsteuer(vervollstaendige(alt)).leer, true);
});
