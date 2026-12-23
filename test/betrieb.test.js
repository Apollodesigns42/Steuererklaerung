import test from 'node:test';
import assert from 'node:assert/strict';
import { afa, gewinn, pvFrei, wechsel } from '../src/kern/betrieb.js';
import { rechne } from '../src/kern/rechner.js';
import { tipps } from '../src/kern/tipps.js';
import { elsterListe } from '../src/kern/elster.js';
import { neuerFall, neuerBetrieb, neueAnlage, neuesKind, neuePerson, uebernimm, vervollstaendige } from '../src/kern/felder.js';

const heute = new Date(2026, 11, 23);
const betrieb = (x) => ({ ...neuerBetrieb(), ...x });
const anlage = (x) => ({ ...neueAnlage(), ...x });
const fall = (betriebe, person = {}, rest = {}) => {
  const f = Object.assign(neuerFall(2026), rest, { betriebe });
  Object.assign(f.personen[0], { brutto: 50000, lohnsteuer: 7500, rvAn: 4650, rvAg: 4650, kv: 4275, pv: 1200 }, person);
  return f;
};

test('Abschreibung: sofort bis 800 € netto, darüber monatsgenau', () => {
  assert.equal(afa(anlage({ datum: '2026-05-01', preis: 952, nutzungsdauer: 7 }), 2026), 952);
  assert.equal(afa(anlage({ datum: '2026-05-01', preis: 952, nutzungsdauer: 7 }), 2027), 0);
  const a = anlage({ datum: '2025-07-10', preis: 6000, nutzungsdauer: 5 });
  assert.deepEqual([2025, 2026, 2029, 2030, 2031].map((j) => afa(a, j)), [600, 1200, 1200, 600, 0]);
});
test('Degressive Abschreibung: höchstens 30 %, Summe ergibt den Preis', () => {
  const a = anlage({ datum: '2026-01-10', preis: 10000, nutzungsdauer: 10, methode: 'degressiv' });
  assert.equal(afa(a, 2026), 3000);
  assert.equal(afa(a, 2027), 2100);
  let s = 0; for (let j = 2026; j < 2040; j++) s += afa(a, j);
  assert.ok(Math.abs(s - 10000) < 0.1);
  assert.equal(afa({ ...a, datum: '2025-06-30' }, 2026), 1000);
});
test('Vine: privat voll steuerpflichtig, betrieblich neutral, Verkauf zählt mit Erlös', () => {
  const g = (x) => gewinn(betrieb({ art: 'vine', vineWert: 3000, ...x }), 2026).gewinn;
  assert.equal(g({}), 3000);
  assert.equal(g({ vineBetrieblich: 1000 }), 2000);
  assert.equal(g({ vineVerkauft: 1000, vineErloes: 400 }), 2400);
});
test('Gewerbesteuer erst über 24.500 € und fast ganz angerechnet', () => {
  assert.equal(gewinn(betrieb({ art: 'gewerbe', einnahmen: 24500 }), 2026).gewerbesteuer, 0);
  const b = gewinn(betrieb({ art: 'gewerbe', einnahmen: 44500 }), 2026);
  assert.equal(b.messbetrag, 700); assert.equal(b.gewerbesteuer, 2800);
  assert.equal(gewinn(betrieb({ art: 'frei', einnahmen: 44500 }), 2026).messbetrag, 0);
  assert.equal(rechne(fall([betrieb({ art: 'gewerbe', einnahmen: 44500 })])).haupt.erm.gewerbe, 2800);
});
test('Gewinn erhöht das zu versteuernde Einkommen', () => {
  const ohne = rechne(fall([])).haupt.zvE;
  assert.equal(rechne(fall([betrieb({ einnahmen: 5000, sonstige: 1000 })])).haupt.zvE, ohne + 4000);
});
test('Härteausgleich bei 410, zwischen 410 und 820 und darüber', () => {
  const ohne = rechne(fall([])).haupt.zvE;
  for (const [g, plus] of [[410, 0], [600, 380], [820, 820], [1000, 1000]]) assert.equal(rechne(fall([betrieb({ einnahmen: g })])).haupt.zvE, ohne + plus);
});
test('Homeoffice-Pauschale gibt es je Person nur einmal', () => {
  const b = rechne(fall([betrieb({ einnahmen: 9000, homeofficeTage: 150 })], { homeofficeTage: 150 })).haupt;
  assert.equal(b.betriebe[0][0].homeoffice + b.wk[0].posten.find((x) => x.id === 'homeoffice').betrag, 1260);
});
test('Photovoltaik-Grenzen vor und ab 2025', () => {
  assert.deepEqual(pvFrei({ pvKwp: 9.8, pvHaus: 'efh', pvDatum: '2022-05-01' }), { frei: true, grenze: 30 });
  assert.equal(pvFrei({ pvKwp: 40, pvHaus: 'mehr', pvEinheiten: 2, pvDatum: '2024-05-01' }).frei, false);
  assert.equal(pvFrei({ pvKwp: 40, pvHaus: 'mehr', pvEinheiten: 2, pvDatum: '2025-05-01' }).frei, true);
  assert.equal(pvFrei({ pvKwp: 0 }), null);
});
test('Steuerfreie Photovoltaik ändert die Einkommensteuer nicht', () => {
  assert.equal(rechne(fall([], {}, { pvKwp: 9, pvEinspeisung: 800 })).erstattung, rechne(fall([])).erstattung);
});
test('Wechsel: Vorsteuerberichtigung nur über 1.000 € Vorsteuer und zeitanteilig', () => {
  const f = fall([betrieb({ einnahmen: 20000, anlagen: [anlage({ datum: '2026-01-05', preis: 11900, nutzungsdauer: 7 }), anlage({ datum: '2026-01-05', preis: 5000, nutzungsdauer: 7 })] })],
    {}, { pvKwp: 9, pvPreis: 17850, pvUst: '19', pvDatum: '2022-07-01', pvEinspeisung: 700 });
  const w = wechsel(f, f.betriebe, 0.4);
  // 1.900 € × 48/60 und 2.850 € × 6/60
  assert.deepEqual(w.berichtigung.map((x) => x.betrag), [1520, 285]);
  assert.equal(w.umsatz, 20700); assert.equal(w.pflicht, 'nein');
});
test('Wechsel: späterer Kauf bringt Vorsteuer abzüglich Steuerwirkung', () => {
  const w = wechsel(fall([], {}, { wKaeufe: 1190 }), [], 0.4);
  assert.equal(w.kaufVorsteuer, 190); assert.equal(w.kaufVorteil, 114);
});
test('Silvester-Tipps gibt es nur bis zum Jahresende', () => {
  const f = fall([betrieb({ einnahmen: 20000 })], {}, { ustStatus: 'ku', wPlan: true, wKaeufe: 2380 });
  const arten = (d) => tipps(f, d).filter((t) => t.art === 'frist').map((t) => t.id);
  assert.deepEqual(arten(heute).sort(), ['w-auftraege', 'w-kauf']);
  assert.deepEqual(arten(new Date(2027, 0, 1)), []);
});
test('Nur selbstständig: Tipps, Pflichtabgabe und höherer Versicherungs-Höchstbetrag', () => {
  const f = fall([betrieb({ einnahmen: 40000 })], { brutto: 0, lohnsteuer: 0, rvAn: 0, rvAg: 0, kv: 1000, pv: 100, versicherungen: 3000 });
  assert.equal(rechne(f).haupt.vorsorge.sonstige, 2800);
  assert.ok(tipps(f, heute).some((t) => t.id === 'pflicht'));
});
test('Paare: Betrieb zählt bei der richtigen Person, auch bei Einzelveranlagung', () => {
  const f = fall([betrieb({ einnahmen: 9000, person: '1' })], {}, { verheiratet: true });
  assert.deepEqual(rechne(f).haupt.gewinne, [0, 9000]);
  assert.ok(tipps(f, heute).some((t) => t.id === 'ba-0'));
});
test('ELSTER-Liste: EÜR und Anlage G, keine PV-Anlage', () => {
  const f = fall([betrieb({ art: 'vine', name: 'Vine', vineWert: 3000 })], {}, { pvKwp: 9 });
  const l = elsterListe(f, rechne(f));
  assert.ok(l.some((b) => b.titel === 'Anlage EÜR: Vine') && l.some((b) => b.titel === 'Anlage G: Vine'));
  assert.match(l.find((b) => b.id === 'pv').hinweis, /steuerfrei/);
});
test('Alte Datei ohne Betriebe lädt, Anschaffungen wandern ins Folgejahr', () => {
  const alt = neuerFall(2025); delete alt.betriebe;
  assert.deepEqual(vervollstaendige(alt).betriebe, []);
  const u = uebernimm({ ...neuerFall(2025), betriebe: [betrieb({ einnahmen: 5, name: 'X', anlagen: [anlage({ preis: 3000 })] })] }, 2026);
  assert.equal(u.betriebe[0].einnahmen, 0); assert.equal(u.betriebe[0].anlagen[0].preis, 3000);
});

test('Behinderung des Kindes: 620 € bei GdB 30, geteilt bei Einzelveranlagung', () => {
  const kind = (x) => ({ ...neuesKind(), geburt: '2021-05-05', ...x });
  const paar = { verheiratet: true };
  assert.equal(rechne(fall([], {}, { ...paar, kinder: [kind({ gdb: '30' })] })).haupt.behinderung, 620);
  assert.equal(rechne(fall([], {}, { kinder: [kind({ gdb: '30' })] })).haupt.behinderung, 310);
  assert.equal(rechne(fall([], {}, { ...paar, kinder: [kind({ hilflos: true })] })).haupt.behinderung, 7400);
});
test('Kita: 80 % nach Abzug des Arbeitgeberzuschusses', () => {
  const k = { ...neuesKind(), geburt: '2021-05-05', betreuung: 3000, betreuungZuschuss: 1000 };
  assert.equal(rechne(fall([], {}, { verheiratet: true, kinder: [k] })).haupt.betreuung, 1600);
});
test('Arbeitsweg-Tipp nennt die richtige Schwelle', () => {
  // 222 Tage × 0,38 € × 15 km = 1.265,40 € > 1.230 €; 14 km reichen nicht
  const t = tipps(fall([]), heute).find((x) => x.id === 'weg-0');
  assert.match(t.titel, /ab 15 km/);
});

test('Regelbesteuerung: Umsatzsteuer ist durchlaufend, Abschreibung vom Nettopreis', () => {
  // 10.000 netto + 1.900 USt − 1.190 brutto Technik (1.000 netto, 190 VSt) − 1.710 Zahlung = 9.000
  const b = betrieb({ einnahmen: 10000, ustEin: 1900, vorsteuer: 190, ustGezahlt: 1710, anlagen: [anlage({ datum: '2026-05-01', preis: 1190, vorsteuer: true })] });
  assert.equal(rechne(fall([b], {}, { ustStatus: 'regel' })).haupt.gewinne[0], 9000);
});
test('Wechsel zum Kleinunternehmer: erstattete Vorsteuer anteilig zurück', () => {
  const basis = { ustStatus: 'regel', wPlan: true, pvKwp: 9, pvPreis: 17850, pvUst: '19', pvVorsteuer: true, pvEinspeisung: 700 };
  const w = (x) => { const f = fall([], {}, { ...basis, ...x }); return wechsel(f, [], 0.4); };
  // 2.850 € Vorsteuer, Inbetriebnahme Juli 2022: noch 6 von 60 Monaten
  assert.equal(w({ pvDatum: '2022-07-01' }).berichtigungSumme, 285);
  assert.equal(w({ pvDatum: '2021-12-01' }).berichtigungSumme, 0);
  assert.equal(w({ pvDatum: '2022-07-01', pvVorsteuer: false }).berichtigungSumme, 0);
  assert.equal(w({ pvDatum: '2024-01-01' }).berichtigungJahr, 570);
});
test('Beide Richtungen geben gegensätzliche Silvester-Tipps', () => {
  const t = (s) => Object.fromEntries(tipps(fall([betrieb({ einnahmen: 9000 })], {}, { ustStatus: s, wPlan: true, wKaeufe: 1190, wOffen: 500 }), heute).map((x) => [x.id, x]));
  assert.match(t('ku')['w-kauf'].titel, /erst ab 1\.1\.2027/); assert.match(t('regel')['w-kauf'].titel, /jetzt kaufen/);
  assert.match(t('ku')['w-auftraege'].titel, /bis Silvester/); assert.match(t('regel')['w-auftraege'].titel, /erst ab 1\.1\.2027/);
});
test('Ohne Umsatzsteuer-Status keine Wechsel-Tipps, sondern Rückfrage', () => {
  const ids = tipps(fall([betrieb({ einnahmen: 9000 })], {}, { wPlan: true }), heute).map((x) => x.id);
  assert.ok(ids.includes('ust-status')); assert.ok(!ids.some((i) => i.startsWith('w-')));
});
test('ELSTER-Liste erinnert an die Umsatzsteuererklärung', () => {
  const f = fall([betrieb({ einnahmen: 9000 })], {}, { ustStatus: 'regel' });
  assert.ok(elsterListe(f, rechne(f)).some((b) => b.id === 'ust'));
});

test('Vine als sonstige Einkünfte: Prozentansatz, Freigrenze, kein Verlust, kein Gewerbe', () => {
  const g = (x) => gewinn(betrieb({ art: 'vineSo', vineAnteil: 60, ...x }), 2026);
  assert.equal(g({ vineWert: 3000 }).gewinn, 1800);
  assert.equal(g({ vineWert: 3000, vineUst: 287.4 }).gewinn, 1512.6);
  assert.equal(g({ vineWert: 425 }).gewinn, 0);
  assert.equal(g({ vineWert: 100, sonstige: 500 }).gewinn, 0);
  assert.equal(g({ vineWert: 90000 }).messbetrag, 0);
});
test('Gemietete Anlage beim Wechsel: keine Rückzahlung, Miet-Vorsteuer gegen Vine', () => {
  const b = betrieb({ art: 'vineSo', vineAnteil: 60, vineWert: 3000, vineUst: 300 });
  const f = fall([b], {}, { ustStatus: 'regel', wPlan: true, pvModell: 'miete', pvKwp: 9, pvDatum: '2022-07-01', pvPreis: 17850, pvUst: '19', pvVorsteuer: true, pvMieteUst: 20, pvEigenUst: 90 });
  const w = wechsel(f, f.betriebe, 0.3);
  assert.equal(w.berichtigungSumme, 0);
  // 30 % der Vine-Umsatzsteuer gehen als fehlender Abzug wieder verloren
  assert.equal(w.saldo, 300 * 0.7 + 90 - 240);
  const ids = tipps(f, heute).map((t) => t.id);
  assert.ok(ids.includes('pv-miete') && ids.includes('w-vine-neu') && ids.includes('so-anteil-0'));
  assert.ok(!ids.includes('w-kauf') && !ids.includes('w-auftraege'));
  assert.ok(!ids.includes('w-15a') && !ids.includes('w-pv-daten') && !ids.includes('w-vine') && !ids.includes('ba-0'));
  const l = elsterListe(f, rechne(f));
  assert.ok(l.some((x) => x.titel === 'Anlage SO: Amazon Vine') && !l.some((x) => x.titel.startsWith('Anlage EÜR')));
});

test('Umsatzsteuer für Vorjahre: Abzug bei Zahlung, aber kein jährlicher Vorteil des Wechsels', () => {
  const b = betrieb({ art: 'vineSo', vineAnteil: 60, vineWert: 5000, vineUst: 400, vineUstAlt: 1500 });
  const f = fall([b], {}, { ustStatus: 'regel', wPlan: true });
  assert.equal(gewinn(b, 2026).gewinn, 1100);
  assert.equal(wechsel(f, f.betriebe, 0.3).vineUst, 400);
  assert.ok(tipps(f, heute).some((t) => t.id === 'so-ust-alt-0'));
  const v = fall([{ ...b, vineUstAlt: 4000 }], {}, { ustStatus: 'regel' });
  assert.equal(gewinn(v.betriebe[0], 2026).gewinn, 0);
  const ids = tipps(v, heute).map((t) => t.id);
  assert.ok(ids.includes('so-verlust-0') && !ids.includes('so-frei-0'));
});

test('Vine als Gewerbe mit Prozentansatz: nachgezahlte Umsatzsteuer mindert auch den Lohn', () => {
  const b = betrieb({ art: 'vine', vineAnteil: 60, vineWert: 5000, vineUst: 400, vineUstAlt: 4000 });
  assert.equal(gewinn({ ...b, vineUst: 0, vineUstAlt: 0 }, 2026).gewinn, 3000);
  assert.equal(gewinn({ ...b, vineUst: 0, vineUstAlt: 0, vineBetrieblich: 1000 }, 2026).gewinn, 2400);
  assert.equal(gewinn(b, 2026, 0, true).gewinn, -1400);
  const f = fall([b], {}, { ustStatus: 'regel', wPlan: true }), w = wechsel(f, f.betriebe, 0.3);
  assert.equal(w.vineUst, 400); assert.equal(w.vineOffen, 0);
  const ids = tipps(f, heute).map((t) => t.id);
  assert.ok(ids.includes('so-ust-alt-0') && ids.includes('so-anteil-0') && ids.includes('w-vine-neu'));
  assert.ok(!ids.includes('so-verlust-0') && !ids.includes('w-vine') && !ids.includes('vine-wert-0'));
});
test('Besonderes Kirchgeld nur in glaubensverschiedener Ehe und nur, wenn höher', () => {
  const p = (k) => ({ ...neuePerson(), brutto: 40000, kirche: k });
  const k = (a, b, kirchgeld) => rechne({ ...neuerFall(2026), verheiratet: true, personen: [p(a), p(b)], kirchgeld }).vergleich.zusammen;
  assert.ok(k(false, true, 0) > k(false, true, 5000));
  assert.equal(k(false, true, 1), k(false, true, 0));
  assert.equal(k(true, true, 5000), k(true, true, 0));
  assert.equal(k(false, false, 5000), k(false, false, 0));
});

test('Umsatzsteuer auf Vine wird herausgerechnet, nicht aufgeschlagen', () => {
  const f = fall([betrieb({ art: 'vine', vineAnteil: 60, vineWert: 5000 })], {}, { ustStatus: 'regel' });
  const z = elsterListe(f, rechne(f)).find((b) => b.id === 'ust').zeilen;
  assert.deepEqual(z.map((x) => x.wert), [2521, 478.99]);
});
