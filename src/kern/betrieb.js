import { umsatzsteuer } from './umsatzsteuer.js';
const n = (x) => +x || 0;
const pos = (x) => Math.max(0, x);
const rund = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
export const HOMEOFFICE = { tag: 6, max: 1260 };
export const ustAnteil = (brutto, satz = 19) => (n(brutto) * n(satz)) / (100 + n(satz));

/** Abschreibung einer Anschaffung im Jahr: brutto, außer die Vorsteuer wurde erstattet. */
export function afa(a, jahr) {
  const [kj, km] = String(a.datum || '').split('-').map(Number);
  const preis = (n(a.preis) - (a.vorsteuer ? ustAnteil(a.preis, a.ust) : 0)) * (n(a.anteil) / 100), nd = Math.max(1, n(a.nutzungsdauer));
  if (!kj || kj > jahr || !preis) return 0;
  // Die 800-€-Grenze gilt immer netto, auch für Kleinunternehmer.
  const sofort = n(a.preis) - ustAnteil(a.preis, a.ust) <= 800 || nd === 1;
  if (sofort) return kj === jahr ? rund(preis) : 0;
  const degressiv = a.methode === 'degressiv' && a.datum >= '2025-07-01' && a.datum <= '2027-12-31';
  const satz = Math.min(3 / nd, 0.3);
  let rest = preis, restMonate = nd * 12;
  for (let j = kj; j <= jahr && restMonate > 0; j++) {
    const m = Math.min(j === kj ? 13 - km : 12, restMonate);
    const linear = (rest / restMonate) * m;
    const betrag = degressiv ? Math.max(linear, rest * satz * (m / 12)) : linear;
    if (j === jahr) return rund(betrag);
    rest -= betrag; restMonate -= m;
  }
  return 0;
}

/** Angesetzter Anteil der Vine-Werte, 1 = voller Amazon-Wert. */
const vineSatz = (b) => Math.min(n(b.vineAnteil ?? 100), 100) / 100;
export const istVine = (b) => b.art === 'vine' || b.art === 'vineSo';
export const vineAnsatz = (b) => (istVine(b) ? n(b.vineWert) * vineSatz(b) : 0);
/** Behandelt die Person Vine schon als umsatzsteuerpflichtig? Bei Anlage SO ja, bei Gewerbe erst mit eingetragener Zahlung. */
const vineMitUst = (b) => b.art === 'vineSo' || (b.art === 'vine' && (n(b.vineUst) > 0 || n(b.vineUstAlt) > 0));

/** Vine als sonstige Einkünfte, § 22 Nr. 3 EStG: Freigrenze unter 256 €, keine Verluste. */
function sonstigeEinkuenfte(b) {
  const ein = [{ name: 'Einnahmen aus Leistungen (Vine)', betrag: rund(vineAnsatz(b) + n(b.einnahmen)) }].filter((x) => x.betrag);
  const aus = [{ name: 'Umsatzsteuer auf Vine', betrag: rund(n(b.vineUst)) }, { name: 'Umsatzsteuer auf Vine für frühere Jahre', betrag: rund(n(b.vineUstAlt)) }, { name: 'Übrige Werbungskosten', betrag: rund(n(b.sonstige)) }].filter((x) => x.betrag);
  const sum = (l) => l.reduce((s, x) => s + x.betrag, 0);
  const ueberschuss = rund(sum(ein) - sum(aus));
  return { name: b.name || 'Amazon Vine', art: b.art, sonstige: true, gewerblich: false, ein, aus, einnahmen: sum(ein), ausgaben: sum(aus),
    ueberschuss, gewinn: ueberschuss < 256 ? 0 : ueberschuss, homeoffice: 0, iab: 0, vine: null, messbetrag: 0, gewerbesteuer: 0 };
}

/** Überschussrechnung eines Betriebs. hoFrei = noch nicht verbrauchte Homeoffice-Pauschale der Person. */
export function gewinn(b, jahr, hoFrei = HOMEOFFICE.max, regel = false) {
  if (b.art === 'vineSo') return sonstigeEinkuenfte(b);
  const ein = [], aus = [];
  const add = (l, name, betrag) => { if (betrag) l.push({ name, betrag: rund(betrag) }); };
  add(ein, 'Einnahmen', n(b.einnahmen));
  let vine = null;
  if (b.art === 'vine') {
    const s = vineSatz(b), wert = vineAnsatz(b), betrieblich = Math.min(n(b.vineBetrieblich) * s, wert);
    const verkauft = Math.min(n(b.vineVerkauft) * s, wert - betrieblich), privat = wert - betrieblich - verkauft;
    const entnahme = n(b.vineEntnahme) ? Math.min(n(b.vineEntnahme), privat) : privat;
    vine = { wert, betrieblich, verkauft, privat, entnahme };
    add(ein, 'Erhaltene Vine-Produkte', wert);
    add(ein, 'Erlöse aus dem Verkauf von Vine-Produkten', n(b.vineErloes));
    add(ein, 'Entnahme privat behaltener Produkte', entnahme);
    add(aus, 'Wareneinsatz Vine-Produkte', wert);
    add(aus, 'An das Finanzamt gezahlte Umsatzsteuer auf Vine', n(b.vineUst));
    add(aus, 'An das Finanzamt gezahlte Umsatzsteuer auf Vine für frühere Jahre', n(b.vineUstAlt));
  }
  if (regel) {
    // Umsatzsteuer ist in der Überschussrechnung Einnahme bzw. Ausgabe, sobald sie fließt.
    add(ein, 'Vereinnahmte Umsatzsteuer', n(b.ustEin));
    add(ein, 'Vom Finanzamt erstattete Umsatzsteuer', n(b.ustErstattet));
    add(aus, 'Gezahlte Vorsteuer', n(b.vorsteuer));
    add(aus, 'An das Finanzamt gezahlte Umsatzsteuer', n(b.ustGezahlt));
  }
  const homeoffice = Math.min(n(b.homeofficeTage) * HOMEOFFICE.tag, hoFrei);
  add(aus, 'Waren und Fremdleistungen', n(b.waren));
  add(aus, 'Abschreibungen und Kleingeräte', (b.anlagen || []).reduce((s, a) => s + afa(a, jahr), 0));
  add(aus, 'Homeoffice-Tagespauschale', homeoffice);
  add(aus, 'Telefon, Internet, Software', n(b.telefon));
  add(aus, 'Fahrten mit dem Privatauto', n(b.km) * 0.3);
  add(aus, 'Fortbildung', n(b.fortbildung));
  add(aus, 'Versicherungen und Beiträge', n(b.versicherung));
  add(aus, 'Übrige Betriebsausgaben', n(b.sonstige));
  const sum = (l) => l.reduce((s, x) => s + x.betrag, 0);
  const vorIab = sum(ein) - sum(aus);
  const iab = vorIab <= 200000 ? Math.min(n(b.iab), 200000) : 0;
  add(aus, 'Investitionsabzugsbetrag', iab);
  const g = rund(vorIab - iab);
  const gewerblich = b.art !== 'frei';
  const messbetrag = gewerblich ? Math.floor(pos(Math.floor(g / 100) * 100 - 24500) * 0.035) : 0;
  return { name: b.name || { frei: 'Freiberuf', gewerbe: 'Gewerbe', vine: 'Amazon Vine' }[b.art], art: b.art, gewerblich, ein, aus,
    einnahmen: rund(sum(ein)), ausgaben: rund(sum(aus)), gewinn: g, homeoffice, iab, vine, messbetrag, gewerbesteuer: rund((messbetrag * n(b.hebesatz)) / 100) };
}

/** Steuerfreiheit der Photovoltaik nach § 3 Nr. 72 EStG */
export function pvFrei(f) {
  const kwp = n(f.pvKwp), einheiten = Math.max(1, n(f.pvEinheiten));
  if (!kwp) return null;
  const neu = String(f.pvDatum || '') >= '2025-01-01';
  const jeEinheit = neu || f.pvHaus === 'efh' ? 30 : 15;
  const grenze = Math.min(100, jeEinheit * (f.pvHaus === 'efh' && !neu ? 1 : einheiten));
  return { frei: kwp <= grenze, grenze };
}

/**
 * Wechsel zwischen Kleinunternehmer- und Regelbesteuerung zum 1.1. nach dem Steuerjahr.
 * Die Richtung ergibt sich aus dem Status im Steuerjahr: f.ustStatus 'ku' oder 'regel'.
 * grenzsteuer = Steuersatz auf den nächsten Euro Gewinn.
 */
export function wechsel(f, betriebe, grenzsteuer) {
  const start = f.jahr + 1, zuKlein = f.ustStatus === 'regel';
  const umsatz = betriebe.reduce((s, b) => s + n(b.einnahmen) + n(b.vineErloes), 0) + n(f.pvEinspeisung);
  const vine = betriebe.reduce((s, b) => s + vineAnsatz(b), 0);
  // Gezahlter Betrag, sonst Schätzung.
  // Stehen Quartale zur Verfügung, zählt die richtig berechnete Steuer, nicht die gemeldete.
  const q = zuKlein && f.quartale ? umsatzsteuer(f).quartale : [], ausQ = (k) => q.reduce((s, x) => s + x[k], 0) * 0.19;
  const vineQ = ausQ('vine');
  const vineUst = vineQ || betriebe.filter(vineMitUst).reduce((s, b) => s + (n(b.vineUst) || ustAnteil(vineAnsatz(b))), 0);
  const vineOffen = betriebe.reduce((s, b) => s + (vineQ || vineMitUst(b) ? 0 : vineAnsatz(b)), 0);
  const miete = f.pvModell === 'miete';
  const mietVorsteuer = miete ? n(f.pvMieteUst) * 12 : 0, eigenUst = ausQ('eigen') || n(f.pvEigenUst);
  // § 15a UStG: nur Gegenstände mit mehr als 1.000 € Vorsteuer (§ 44 UStDV), fünf Jahre ab Nutzung
  const gueter = betriebe.flatMap((b) => (b.anlagen || []).map((a) => ({ ...a, name: a.name || 'Anschaffung' })));
  // Eine Miete ist mit jedem Monat verbraucht, daran gibt es nichts zu berichtigen.
  if (!miete && n(f.pvPreis) && f.pvDatum) gueter.push({ name: 'Photovoltaikanlage', preis: f.pvPreis, ust: f.pvUst, datum: f.pvDatum, nutzungsdauer: 20, anteil: 100, vorsteuer: f.pvVorsteuer });
  // Zu Kleinunternehmer: erstattete Vorsteuer anteilig zurück. Zu Regelbesteuerung: nicht erstattete anteilig holen.
  const berichtigung = gueter.filter((a) => !!a.vorsteuer === zuKlein).map((a) => {
    const vorsteuer = ustAnteil(a.preis, a.ust) * (n(a.anteil) / 100);
    const [j, m] = String(a.datum || '').split('-').map(Number);
    const zeitraum = Math.min(60, Math.max(1, n(a.nutzungsdauer)) * 12);
    const rest = j ? pos(zeitraum - ((start - j) * 12 - (m - 1))) : 0;
    return { name: a.name, vorsteuer: rund(vorsteuer), rest,
      betrag: vorsteuer > 1000 && j < start ? rund((vorsteuer * Math.min(rest, zeitraum)) / zeitraum) : 0,
      erstesJahr: vorsteuer > 1000 && j < start ? rund((vorsteuer * Math.min(rest, 12)) / zeitraum) : 0 };
  }).filter((x) => x.betrag > 0);
  const kaufVorsteuer = ustAnteil(f.wKaeufe);
  const ustPrivat = ustAnteil(f.wPrivatkunden), vorsteuerLaufend = ustAnteil(f.wKosten);
  return {
    start, zuKlein, umsatz: rund(umsatz), umsatzMitVine: rund(umsatz + vine), vine,
    pflicht: umsatz > 25000 ? 'ja' : umsatz + vine > 25000 ? 'offen' : 'nein',
    berichtigung, berichtigungSumme: rund(berichtigung.reduce((s, x) => s + x.betrag, 0)),
    berichtigungJahr: rund(berichtigung.reduce((s, x) => s + x.erstesJahr, 0)),
    kaufVorsteuer: rund(kaufVorsteuer), kaufVorteil: rund(kaufVorsteuer * (1 - grenzsteuer)),
    offeneAuftraege: rund(ustAnteil(f.wOffen) * (1 - grenzsteuer)), ustPrivat: rund(ustPrivat), vorsteuerLaufend: rund(vorsteuerLaufend),
    mietVorsteuer: rund(mietVorsteuer), eigenUst: rund(eigenUst), vineUst: rund(vineUst), vineSteuer: rund(vineUst * grenzsteuer), // gezahlte Umsatzsteuer mindert den Gewinn
    ausQuartalen: vineQ > 0, letztesQuartalFehlt: vineQ > 0 && !q[3].vine, eigenFehlt: zuKlein && miete && !eigenUst,
    saldo: rund((vorsteuerLaufend + mietVorsteuer - ustPrivat - eigenUst - vineUst * (1 - grenzsteuer)) * (zuKlein ? -1 : 1)), vineOffen, vineRisiko: rund(ustAnteil(vineOffen)),
  };
}
