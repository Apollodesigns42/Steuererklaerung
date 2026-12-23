import { istVine } from './betrieb.js';
const n = (x) => +x || 0;
const rund = (x) => Math.round((x + Math.sign(x) * 1e-9) * 100) / 100;
const volle = (x) => Math.floor(x + 1e-6); // ELSTER erwartet volle Euro, abgerundet
const steuer = (basis) => rund(basis * 0.19);

/** Voranmeldung eines Quartals. anteil = angesetzter Anteil des Amazon-Werts (0 bis 1). */
export function quartal(q, anteil) {
  // Der angesetzte Vine-Wert enthält die Umsatzsteuer, sie wird herausgerechnet (§ 10 Abs. 2 UStG).
  const vineBrutto = n(q.vine) * anteil, vine = vineBrutto / 1.19;
  const eigen = (n(q.eigenKwh) * n(q.eigenCent)) / 100, einspeisung = (n(q.einspKwh) * n(q.einspCent)) / 100;
  const pvUndRest = eigen + einspeisung + n(q.umsatz), vorsteuer = rund(n(q.vorsteuer));
  const umsatz = volle(vine + pvUndRest);
  const gemeldet = q.gemeldet ? { umsatz: n(q.gemUmsatz), vorsteuer: rund(n(q.gemVorsteuer)), zahllast: rund(steuer(n(q.gemUmsatz)) - n(q.gemVorsteuer)) } : null;
  // Vine-Teil der gemeldeten Steuer: was nach PV und übrigen Umsätzen bleibt, höchstens der volle angesetzte Wert
  const vineBasis = gemeldet ? Math.max(0, Math.min(vineBrutto, gemeldet.umsatz - pvUndRest)) : vine;
  return {
    leer: !umsatz && !vorsteuer && !gemeldet, vine, eigen, einspeisung, weitere: n(q.umsatz),
    umsatz, steuer: steuer(umsatz), vorsteuer, zahllast: rund(steuer(umsatz) - vorsteuer), gemeldet, vineSteuer: rund(vineBasis * 0.19),
    preisFehlt: (n(q.eigenKwh) > 0 && !n(q.eigenCent)) || (n(q.einspKwh) > 0 && !n(q.einspCent)),
  };
}

/** Alle Quartale und die Umsatzsteuererklärung. */
export function umsatzsteuer(f) {
  const vineBetrieb = (f.betriebe || []).find(istVine);
  const anteil = vineBetrieb ? Math.min(n(vineBetrieb.vineAnteil), 100) / 100 : 0;
  const quartale = (f.quartale || []).map((q) => quartal(q, anteil));
  const sum = (k) => quartale.reduce((s, q) => s + q[k], 0);
  const lieferungen = volle(sum('vine') + sum('einspeisung') + sum('weitere')), wertabgaben = volle(sum('eigen'));
  const st = rund(steuer(lieferungen) + steuer(wertabgaben)), vorsteuer = rund(sum('vorsteuer'));
  // Noch nicht abgegebene Quartale zählen so, wie sie hier berechnet sind.
  const soll = rund(quartale.reduce((s, q) => s + (q.gemeldet || q).zahllast, 0));
  const gezahlt = quartale.reduce((s, q, i) => s + (i < 3 || f.quartale[i].bezahlt ? q.vineSteuer : 0), 0);
  return {
    quartale, leer: quartale.every((q) => q.leer), lieferungen, wertabgaben, steuer: st, vorsteuer,
    verbleibend: rund(st - vorsteuer), soll, abschluss: rund(st - vorsteuer - soll),
    offen: quartale.filter((q) => !q.gemeldet).length,
    uebernahme: { vineWert: rund((f.quartale || []).reduce((s, q) => s + n(q.vine), 0)), vineUst: rund(gezahlt), pvEigenUst: rund(sum('eigen') * 0.19), pvEinspeisung: rund(sum('einspeisung')) },
  };
}

/** Abgabetermin der Voranmeldung: der 10. nach Quartalsende, am Wochenende der nächste Montag. */
export function abgabe(jahr, nr) {
  const d = new Date(jahr, nr * 3, 10);
  while (d.getDay() % 6 === 0) d.setDate(d.getDate() + 1);
  return d;
}

/** Hält die Felder bei Vine und Photovoltaik mit den Quartalen gleich, solange dort nichts Eigenes steht. */
export function gleicheAb(f) {
  if (f.ustStatus !== 'regel') return false;
  const u = umsatzsteuer(f);
  if (u.leer) return false;
  const vine = f.betriebe.find(istVine), alt = f.ustAuto || {}, neu = {};
  let geaendert = false;
  for (const [k, o] of [['vineWert', vine], ['vineUst', vine], ['pvEigenUst', f], ['pvEinspeisung', f]]) {
    const w = u.uebernahme[k];
    if (!o || (n(o[k]) && n(o[k]) !== alt[k])) continue;
    if (!w && !alt[k]) continue;
    neu[k] = w;
    if (n(o[k]) !== w) { o[k] = w; geaendert = true; }
  }
  f.ustAuto = neu;
  return geaendert;
}
