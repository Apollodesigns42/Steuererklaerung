import test from 'node:test';
import assert from 'node:assert/strict';
import { SEITEN, neuerFall, neuesKind, neuerBetrieb, neueAnlage } from '../src/kern/felder.js';
import { rechne } from '../src/kern/rechner.js';
import { tipps } from '../src/kern/tipps.js';
import { elsterListe } from '../src/kern/elster.js';

let saat = 7;
const zufall = () => { saat = (saat * 1103515245 + 12345) % 2147483648; return saat / 2147483648; };
const GROSS = { brutto: 150000, lohnsteuer: 40000 };
function fuelle(o, fuer) {
  for (const s of SEITEN) for (const g of s.gruppen) if (g.fuer === fuer) for (const f of g.felder) {
    if (zufall() < 0.4) continue;
    if (f.typ === 'ja') o[f.k] = zufall() < 0.5;
    else if (f.typ === 'wahl') o[f.k] = f.optionen[Math.floor(zufall() * f.optionen.length)][0];
    else if (f.k === 'geburtsjahr') o[f.k] = 1950 + Math.floor(zufall() * 55);
    else if (f.typ === 'datum') o[f.k] = `${1998 + Math.floor(zufall() * 29)}-0${1 + Math.floor(zufall() * 9)}-15`;
    else if (f.typ === 'zahl') o[f.k] = Math.floor(zufall() * 250);
    else if (f.typ === 'euro') o[f.k] = Math.floor(zufall() * (GROSS[f.k] || 4000));
  }
}
test('300 Zufallsfälle: endliche Ergebnisse, vollständige Texte, Tipps nie negativ', () => {
  for (let i = 0; i < 300; i++) {
    const f = neuerFall(i % 2 ? 2025 : 2026);
    fuelle(f, 'fall'); f.personen.forEach((p) => fuelle(p, 'person'));
    for (let k = 0; k < i % 4; k++) { const kind = neuesKind(); fuelle(kind, 'kind'); f.kinder.push(kind); }
    for (let k = 0; k < i % 3; k++) {
      const b = neuerBetrieb(); fuelle(b, 'betrieb'); if (i % 5 === 0) b.einnahmen = 90000;
      b.anlagen.push({ ...neueAnlage(), datum: `202${3 + (i % 4)}-0${1 + (i % 9)}-10`, preis: zufall() * 9000, nutzungsdauer: 1 + (i % 13) });
      f.betriebe.push(b);
    }
    const r = rechne(f);
    assert.ok(Number.isFinite(r.erstattung), `Fall ${i}`);
    for (const b of r.bescheide) assert.ok(b.zvE >= 0 && b.est >= 0 && b.festgesetzt >= 0);
    const t = tipps(f, new Date(2026, 11, 23));
    assert.equal(new Set(t.map((x) => x.id)).size, t.length);
    for (const x of t) { assert.doesNotMatch(x.titel + x.text, /NaN|undefined|Infinity|-\d+ €/, x.id); assert.ok(x.wert >= 0); }
    for (const b of elsterListe(f, r)) for (const z of b.zeilen) assert.ok(z.wert === 'ja' || typeof z.wert === 'string' || Number.isFinite(z.wert));
  }
});
