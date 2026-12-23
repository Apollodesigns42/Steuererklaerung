import test from 'node:test';
import assert from 'node:assert/strict';
import { PARAMETER } from '../src/kern/parameter.js';
import { rechne, tarif, tarifMitFuenftel } from '../src/kern/rechner.js';
import { tipps } from '../src/kern/tipps.js';
import { wechsel } from '../src/kern/betrieb.js';
import { gleicheAb } from '../src/kern/umsatzsteuer.js';
import { neuerFall, neuerBetrieb, neuesKind, ergaenze } from '../src/kern/felder.js';

const lohn = (x = {}) => { const f = neuerFall(2026); Object.assign(f.personen[0], { brutto: 60000, lohnsteuer: 10000, rvAn: 5580, rvAg: 5580, kv: 5000, pv: 1100 }, x); return f; };
const heute = new Date(2026, 11, 23);

test('Arbeitgeberzuschuss: brutto minus Zeile 24 ergibt dasselbe wie der eigene Anteil', () => {
  assert.equal(rechne(lohn({ kv: 10000, kvAg: 5000, pv: 2200, pvAg: 1100 })).erstattung, rechne(lohn()).erstattung);
  const ids = (x) => tipps(lohn(x), heute).map((t) => t.id);
  assert.ok(ids({ kv: 10000 }).includes('kvag-0')); assert.ok(!ids({ kv: 10000, kvAg: 5000 }).includes('kvag-0')); assert.ok(!ids({}).includes('kvag-0'));
});
test('Fünftelregelung', () => {
  const p = PARAMETER[2026], t = (x) => tarif(x, p, false);
  assert.equal(tarifMitFuenftel(50000, 20000, 0, p, false), t(30000) + 5 * (t(34000) - t(30000)));
  assert.equal(tarifMitFuenftel(50000, 60000, 0, p, false), 5 * t(10000));
  assert.equal(tarifMitFuenftel(50000, 0, 0, p, false), t(50000));
  assert.ok(tarifMitFuenftel(300000, 1000, 0, p, false) <= t(300000));
  assert.ok(rechne(lohn({ mehrjahr: 20000 })).erstattung > rechne(lohn()).erstattung);
});
test('Aufgeteilte Ersatzleistungen wirken wie die Summe', () => {
  assert.equal(rechne(lohn({ elterngeld: 3000, krankengeld: 1000, kinderkrankengeld: 500 })).erstattung, rechne(lohn({ lohnersatz: 4500 })).erstattung);
});
function vineFall() {
  const f = { ...lohn(), ustStatus: 'regel', wPlan: true, pvKwp: 9, pvDatum: '2022-07-01', pvModell: 'miete', pvMieteUst: 40, betriebe: [{ ...neuerBetrieb(), art: 'vine', name: 'Vine', vineAnteil: 60 }] };
  f.quartale.slice(0, 3).forEach((q) => Object.assign(q, { vine: 2380, eigenKwh: 1000, eigenCent: 20 })); // je 1.200 € netto Vine
  return f;
}
test('Wechsel: Vine und Eigenverbrauch aus den Quartalen zählen mit', () => {
  const f = vineFall(), w = wechsel(f, f.betriebe, 0.3);
  assert.equal(w.vineUst, 684); assert.equal(w.eigenUst, 114); assert.equal(w.vineOffen, 0);
  assert.equal(w.saldo, Math.round((684 * 0.7 + 114 - 480) * 100) / 100);
  assert.match(tipps(f, heute).find((t) => t.id === 'w-saldo').titel, /bringt/);
  f.quartale.forEach((q) => { q.eigenKwh = 0; });
  assert.match(tipps(f, heute).find((t) => t.id === 'w-saldo').text, /Eigenverbrauch fehlt/);
});
test('Quartalswerte füllen Vine und Photovoltaik, eigene Eingaben bleiben', () => {
  const f = vineFall(), b = f.betriebe[0];
  assert.equal(gleicheAb(f), true); assert.equal(b.vineWert, 7140); assert.equal(b.vineUst, 684); assert.equal(f.pvEigenUst, 114);
  assert.equal(gleicheAb(f), false);
  f.quartale[3].vine = 100; gleicheAb(f); assert.equal(b.vineWert, 7240);
  b.vineUst = 999; f.quartale[0].vine = 0; gleicheAb(f); assert.equal(b.vineUst, 999); assert.equal(b.vineWert, 4860);
});
test('Ergänzen füllt nur Lücken', () => {
  const q = neuerFall(2025), z = neuerFall(2026);
  Object.assign(q, { ort: 'Musterstadt', spenden: 40 }); Object.assign(q.personen[0], { name: 'Max Moritz', nachname: 'Muster', geburt: '1980-02-01', wegKm: 44, brutto: 5 });
  q.verheiratet = true; q.personen[1].name = 'Erika'; q.personen[1].wegAuto = true; q.betriebe = [{ ...neuerBetrieb(), art: 'vine', name: 'Vine', vineWert: 50 }];
  q.kinder = [{ ...neuesKind(), name: 'Lena Marie', geburt: '2020-06-05', betreuung: 9 }, { ...neuesKind(), name: 'Tom', geburt: '2022-01-01' }];
  Object.assign(z.personen[0], { name: 'Max', wegKm: 20, brutto: 100 }); z.kinder = [{ ...neuesKind(), name: 'Lena', geburt: '2020-06-05', gdb: '30' }];
  ergaenze(z, q); const p = z.personen[0];
  assert.deepEqual([z.ort, z.spenden, p.name, p.nachname, p.geburt, p.wegKm, p.brutto], ['Musterstadt', 0, 'Max Moritz', 'Muster', '1980-02-01', 20, 100]);
  assert.deepEqual([z.verheiratet, z.personen[1].name, z.personen[1].wegAuto, z.betriebe.length, z.betriebe[0].vineWert], [true, 'Erika', true, 1, 0]);
  assert.deepEqual(z.kinder.map((k) => [k.name, k.gdb, k.betreuung]), [['Lena Marie', '30', 0], ['Tom', '0', 0]]);
});
