import { PARAMETER, kirchensatz } from './parameter.js';
import { gewinn } from './betrieb.js';

const pos = (x) => Math.max(0, x);
const n = (x) => (Number.isFinite(+x) ? +x : 0);
const summe = (liste, f) => liste.reduce((s, x) => s + f(x), 0);
export const cent = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

/** Grundtarif § 32a EStG */
export function grundtarif(zvE, p) {
  const t = p.tarif, x = Math.floor(pos(zvE));
  if (x <= t.g) return 0;
  if (x <= t.e2) { const y = (x - t.g) / 10000; return Math.floor((t.a2 * y + 1400) * y); }
  if (x <= t.e3) { const z = (x - t.e2) / 10000; return Math.floor((t.a3 * z + 2397) * z + t.c3); }
  if (x <= t.e4) return Math.floor(0.42 * x - t.c4);
  return Math.floor(0.45 * x - t.c5);
}
export const tarif = (zvE, p, splitting) => (splitting ? 2 * grundtarif(zvE / 2, p) : grundtarif(zvE, p));

/** Tarif mit Progressionsvorbehalt § 32b EStG */
export function tarifMitProgression(zvE, lohnersatz, p, splitting) {
  const x = Math.floor(pos(zvE));
  if (lohnersatz <= 0 || x === 0) return tarif(x, p, splitting);
  const basis = Math.floor(x + lohnersatz);
  const satz = Math.floor((tarif(basis, p, splitting) / basis) * 1e6) / 1e6;
  return Math.floor(x * satz);
}

const ERSATZ = ['elterngeld', 'mutterschaftsgeld', 'krankengeld', 'kinderkrankengeld', 'arbeitslosengeld', 'kurzarbeitergeld', 'lohnersatz'];
export const lohnersatzSumme = (x) => summe(ERSATZ, (k) => n(x[k]));
export const ohneLohnersatz = (x) => { for (const k of ERSATZ) x[k] = 0; };
/** Eigener Beitrag nach Abzug des steuerfreien Arbeitgeberzuschusses (Zeile 24 der Lohnsteuerbescheinigung). */
export const kvEigen = (x) => pos(n(x.kv) - n(x.kvAg) - n(x.kvAgPrivat));
/** Kirchensteuer aus den Zeilen 6 und 7. */
const kirchenLohn = (x) => n(x.kirchensteuer) + n(x.kirchensteuerEhe);
const rvAn = (x) => n(x.rvAn) + n(x.rvAnWerk), rvAg = (x) => n(x.rvAg) + n(x.rvAgWerk);
export const pvEigen = (x) => pos(n(x.pv) - n(x.pvAg));

/** Fünftelregelung § 34 Abs. 1 EStG für Arbeitslohn aus mehreren Jahren. Gilt nur, wenn sie günstiger ist. */
export function tarifMitFuenftel(zvE, ausserordentlich, lohnersatz, p, splitting) {
  const x = Math.floor(pos(zvE)), ao = Math.min(ausserordentlich, x), t = (b) => tarifMitProgression(b, lohnersatz, p, splitting);
  const normal = t(x);
  if (ao <= 0) return normal;
  const rest = x - ao;
  return Math.min(normal, rest > 0 ? t(rest) + pos(t(rest + ao / 5) - t(rest)) * 5 : t(x / 5) * 5);
}

export function soli(est, p, splitting) {
  const frei = p.soliFreigrenze * (splitting ? 2 : 1);
  return est <= frei ? 0 : Math.floor(Math.min(est * 0.055, (est - frei) * 0.119) * 100) / 100;
}

/** Kindergeld-Monate im Steuerjahr */
export function kindMonate(kind, jahr) {
  const [gj, gm, gt] = String(kind.geburt || '').split('-').map(Number);
  if (!gj || !gm) return 0;
  const grenze = kind.inAusbildung ? 25 : 18;
  let monate = 0;
  for (let m = 1; m <= 12; m++) {
    const geboren = gj < jahr || (gj === jahr && gm <= m);
    const alter = (jahr - gj) * 12 + (m - gm); // vollendete Monate, bezogen auf den Geburtsmonat
    // Zu Monatsbeginn darf die Altersgrenze noch nicht erreicht sein.
    if (geboren && (alter < grenze * 12 || (alter === grenze * 12 && gt > 1))) monate++;
  }
  return monate;
}
export const alterAmJahresende = (kind, jahr) => (kind.geburt ? jahr - Number(kind.geburt.slice(0, 4)) : null);

export const entfernungspauschale = (km, fahrten, p) => {
  const k = Math.floor(n(km));
  return (Math.min(k, 20) * p.kmBis20 + pos(k - 20) * p.kmAb21) * n(fahrten);
};

export const bewerbungskosten = (x, p) => n(x.bewerbungenOnline) * p.bewerbungOnline + n(x.bewerbungenPost) * p.bewerbungPost
  + n(x.bewerbungKm) * p.dienstreiseKm + n(x.bewerbung);

export function werbungskosten(x, p, haushaltPersonen = 1) {
  const posten = [];
  const add = (id, name, betrag) => { if (betrag) posten.push({ id, name, betrag: cent(betrag) }); };
  let weg = entfernungspauschale(x.wegKm, x.wegTage, p);
  if (!x.wegAuto) weg = Math.min(weg, p.ohneAutoMax);
  weg = Math.max(weg, n(x.oepnvKosten));
  add('weg', 'Weg zur Arbeit', pos(weg - n(x.wegErstattung) - n(x.wegPauschal)));
  add('homeoffice', 'Homeoffice-Pauschale', Math.min(n(x.homeofficeTage) * p.homeofficeTag, p.homeofficeMax - n(x.homeofficeBetrieb)));
  add('arbeitsmittel', 'Arbeitsmittel', n(x.arbeitsmittel));
  add('fortbildung', 'Fortbildung', n(x.fortbildung));
  add('bewerbung', 'Bewerbungen', bewerbungskosten(x, p));
  add('telefon', 'Telefon und Internet', Math.min(n(x.telefonMonat) * 0.2, 20) * n(x.telefonMonate));
  add('konto', 'Kontoführung', n(x.konto));
  add('reise', 'Dienstreisen', pos(n(x.reise8h) * p.verpflegung8h + n(x.reise24h) * p.verpflegung24h
    + n(x.reiseKm) * p.dienstreiseKm + n(x.reiseKosten) - n(x.reiseErstattung) - n(x.verpflegungFrei)));
  add('zweitwohnung', 'Doppelte Haushaltsführung', pos(Math.min(n(x.dhMiete), p.zweitwohnungMonat) * n(x.dhMonate)
    + entfernungspauschale(x.dhKm, x.dhFahrten, p) - n(x.dhErstattung)));
  add('umzug', 'Beruflicher Umzug', n(x.umzugKosten)
    + (x.umzug ? p.umzugBerechtigter + (haushaltPersonen - 1) * p.umzugWeitere : 0));
  add('sonstige', 'Sonstige Werbungskosten', n(x.sonstigeWk));
  const gewerkschaft = n(x.gewerkschaft);
  add('gewerkschaft', 'Gewerkschaft / Berufsverband', gewerkschaft);

  const gesamt = summe(posten, (e) => e.betrag);
  const imVergleich = p.gewerkschaftZusaetzlich ? gesamt - gewerkschaft : gesamt; // zählt gegen den Pauschbetrag
  const pausch = Math.min(p.arbeitnehmerPauschbetrag, n(x.brutto));
  const abzug = Math.max(imVergleich, pausch) + (gesamt - imVergleich);
  return { posten, gesamt: cent(gesamt), imVergleich: cent(imVergleich), pausch, abzug: cent(abzug), ueberPauschale: imVergleich > pausch };
}

/** § 33 Abs. 3 EStG, stufenweise */
export function zumutbareBelastung(gde, kinder, splitting) {
  const s = kinder >= 3 ? [1, 1, 2] : kinder > 0 ? [2, 3, 4] : splitting ? [4, 5, 6] : [5, 6, 7];
  const g = pos(gde);
  return cent((Math.min(g, 15340) * s[0] + pos(Math.min(g, 51130) - 15340) * s[1] + pos(g - 51130) * s[2]) / 100);
}

function vorsorge(personen, p) {
  const z = personen.length;
  const alterGesamt = summe(personen, (x) => rvAn(x) + rvAg(x) + n(x.ruerup));
  const alter = pos(Math.min(alterGesamt, p.altersvorsorgeMax * z) - summe(personen, rvAg));
  // 4 % der gesetzlichen Krankenversicherung entfallen auf das Krankengeld und zählen nicht zur Basisabsicherung.
  const basis = summe(personen, (x) => kvEigen(x) * (x.kvOhneKrankengeld ? 1 : 0.96) + pvEigen(x));
  const weitere = summe(personen, (x) => (x.kvOhneKrankengeld ? 0 : kvEigen(x) * 0.04) + n(x.av) + n(x.versicherungen));
  // Ohne Arbeitgeberzuschuss (reine Selbstständigkeit) gilt der höhere Höchstbetrag.
  const max = summe(personen, (x) => (!n(x.brutto) && !x.beamter && x.betriebe?.length ? p.sonstigeVorsorgeSelbst : p.sonstigeVorsorgeMax));
  return {
    alter: Math.ceil(alter), alterFrei: pos(p.altersvorsorgeMax * z - alterGesamt),
    sonstige: Math.ceil(Math.max(basis, Math.min(basis + weitere, max))),
    weitereFrei: pos(max - basis - weitere), weitereWirkungslos: basis >= max,
  };
}

/** Rechnet genau eine Veranlagung (ein Bescheid). */
function bescheid(fall, opt) {
  const p = PARAMETER[fall.jahr], P = fall.personen, z = P.length, split = z === 2;
  const teil = fall.teil ?? 1; // 0,5 bei Einzelveranlagung von Eheleuten
  const satz = kirchensatz(fall.bundesland);

  const kinder = fall.kinder.map((k) => {
    const monate = kindMonate(k, p.jahr);
    const anteil = split ? 1 : teil < 1 ? 0.5 : k.vollerFreibetrag ? 1 : 0.5;
    return { k, monate, anteil, freibetrag: (p.kinderfreibetrag / 12) * monate * anteil, kindergeld: p.kindergeld * monate * anteil };
  });
  const zaehlkinder = kinder.filter((k) => k.monate > 0);

  // Einkünfte
  const betriebe = P.map((x) => {
    let hoFrei = p.homeofficeMax; // eine Pauschale je Person, egal für wie viele Tätigkeiten
    return (x.betriebe || []).map((b) => { const g = gewinn(b, p.jahr, hoFrei, fall.ustStatus === 'regel'); hoFrei -= g.homeoffice; return g; });
  });
  const gewinne = betriebe.map((l) => summe(l, (b) => b.gewinn));
  const wk = P.map((x, i) => werbungskosten({ ...x, homeofficeBetrieb: summe(betriebe[i], (b) => b.homeoffice) }, p, 1 + (split || teil < 1 ? 1 : 0) + zaehlkinder.length));
  const einkuenfte = P.map((x, i) => n(x.brutto) - wk[i].abzug);
  const kapitalErtrag = P.map((x) => n(x.kapitalErtrag));
  const kapitalFrei = P.map((_, i) => Math.min(kapitalErtrag[i], p.sparerPauschbetrag));
  if (split) for (const i of [0, 1]) {
    const uebrig = p.sparerPauschbetrag - Math.min(kapitalErtrag[1 - i], p.sparerPauschbetrag);
    kapitalFrei[i] += Math.min(uebrig, kapitalErtrag[i] - kapitalFrei[i]);
  }
  const kapital = P.map((_, i) => pos(kapitalErtrag[i] - kapitalFrei[i]));
  const kapitalSumme = summe(kapital, (x) => x);
  const jeEinkunft = einkuenfte.map((e, i) => e + gewinne[i] + (opt.guenstiger ? kapital[i] : 0));
  const summeEinkuenfte = summe(jeEinkunft, (e) => e);

  let alleinerziehend = 0;
  if (!split && teil === 1 && fall.alleinerziehend && zaehlkinder.length) {
    const monate = Math.max(...zaehlkinder.map((k) => k.monate));
    alleinerziehend = ((p.alleinerziehend + (zaehlkinder.length - 1) * p.alleinerziehendWeiteres) / 12) * monate;
  }
  const gde = summeEinkuenfte - alleinerziehend;

  // Sonderausgaben
  const vs = vorsorge(P, p);
  const kirche = pos(summe(P, (x) => kirchenLohn(x) + n(x.kirchensteuerGezahlt) - n(x.kirchensteuerErstattet)));
  const spenden = Math.min(n(fall.spenden) * teil, pos(gde) * 0.2);
  const partei = n(fall.parteispenden) * teil;
  const parteiErm = Math.min(partei * 0.5, p.parteiErmaessigungMax * z);
  const parteiSa = Math.min(pos(partei - p.parteiErmaessigungMax * 2 * z), p.parteiSonderausgabeMax * z);
  const betreuung = summe(fall.kinder, (k) => (alterAmJahresende(k, p.jahr) <= 14
    ? Math.min(pos(n(k.betreuung) - n(k.betreuungZuschuss)) * p.betreuungSatz, p.betreuungMax) * teil : 0));
  const schulgeld = summe(fall.kinder, (k) => Math.min(n(k.schulgeld) * p.schulgeldSatz, p.schulgeldMax) * teil);
  const erstausbildung = summe(P, (x) => Math.min(n(x.erstausbildung), p.erstausbildungMax));
  const uebrigeSa = Math.max(kirche + spenden + parteiSa + betreuung + schulgeld + erstausbildung, p.sonderausgabenPauschbetrag * z);
  const riester = opt.riester ? summe(P, (x) => Math.min(n(x.riesterBeitrag) + n(x.riesterZulage), p.riesterMax)) : 0;
  const sonderausgaben = vs.alter + vs.sonstige + uebrigeSa + riester;

  // Außergewöhnliche Belastungen
  const zumutbar = zumutbareBelastung(gde, zaehlkinder.length, split);
  const krankheit = pos(n(fall.krankheit) - n(fall.krankheitErstattet)) * teil;
  const krankheitAbzug = pos(krankheit - zumutbar);
  const uMon = Math.min(n(fall.unterhaltMonate), 12) / 12;
  const unterhalt = Math.min(n(fall.unterhalt), pos(p.tarif.g * uMon + n(fall.unterhaltKv)
    - pos(n(fall.unterhaltEinkuenfte) - p.unterhaltAnrechnungsfrei * uMon))) * teil;
  const ausbildung = summe(kinder, ({ k, monate, anteil }) => {
    if (!k.inAusbildung || !k.auswaerts || !k.geburt) return 0;
    const ab18 = monate - kindMonate({ ...k, inAusbildung: false }, p.jahr);
    return (p.ausbildungsfreibetrag / 12) * pos(ab18) * anteil;
  });
  const behinderung = summe(P, (x) => (x.hilflos ? p.hilflos : p.behinderung[n(x.gdb)] || 0))
    // Übertragung vom Kind auf die Eltern, § 33b Abs. 5 EStG
    + summe(kinder, ({ k, monate, anteil }) => (monate ? (k.hilflos ? p.hilflos : p.behinderung[n(k.gdb)] || 0) * anteil : 0));
  const pflege = (p.pflege[n(fall.pflegegrad)] || 0) * teil;
  const belastungen = krankheitAbzug + unterhalt + ausbildung + behinderung + pflege;

  // Härteausgleich § 46 Abs. 3 EStG, § 70 EStDV: kleine Nebeneinkünfte neben Arbeitslohn
  const neben = summe(gewinne, (x) => x) + (opt.guenstiger ? kapitalSumme : 0);
  const haerte = !P.some((x) => n(x.brutto)) || neben <= 0 ? 0 : neben <= 410 ? neben : pos(820 - neben);

  const zvE = Math.floor(pos(gde - sonderausgaben - belastungen - haerte));

  // Tarif, Kinderfreibetrag gegen Kindergeld
  const lohnersatz = summe(P, (x) => pos(lohnersatzSumme(x) - pos(p.arbeitnehmerPauschbetrag - n(x.brutto))));
  const mehrjahr = summe(P, (x) => Math.min(n(x.mehrjahr) + n(x.entschaedigung), n(x.brutto)));
  const kfb = summe(kinder, (k) => k.freibetrag), kindergeld = summe(kinder, (k) => k.kindergeld);
  const steuerOhne = tarifMitFuenftel(zvE, mehrjahr, lohnersatz, p, split);
  const steuerMit = kfb ? tarifMitFuenftel(zvE - kfb, mehrjahr, lohnersatz, p, split) : steuerOhne;
  const mitFreibetrag = kfb > 0 && steuerMit + kindergeld < steuerOhne;

  // Steuerermäßigungen
  const saniert = Number(fall.sanierungJahr) === 3 ? [0.06, 12000] : [0.07, 14000];
  const tarifsteuer = mitFreibetrag ? steuerMit : steuerOhne;
  const gewerbe = betriebe.flat().filter((b) => b.messbetrag > 0);
  const positive = summe(jeEinkunft, pos);
  const gewerbeAnteil = positive ? Math.min(1, summe(gewerbe, (b) => b.gewinn) / positive) : 0;
  const erm = {
    gewerbe: Math.min(summe(gewerbe, (b) => Math.min(b.messbetrag * 4, b.gewerbesteuer)), tarifsteuer * gewerbeAnteil), // § 35 EStG
    partei: parteiErm,
    minijob: Math.min(n(fall.minijob) * 0.2, p.minijobMax) * teil,
    dienst: Math.min(n(fall.dienstleistungen) * 0.2, p.dienstleistungMax) * teil,
    handwerker: Math.min(n(fall.handwerker) * 0.2, p.handwerkerMax) * teil,
    sanierung: Math.min(n(fall.sanierung) * saniert[0], saniert[1]) * teil,
  };
  const ermaessigung = summe(Object.values(erm), (x) => x);
  const est = Math.floor(pos((mitFreibetrag ? steuerMit : steuerOhne) - ermaessigung))
    + (mitFreibetrag ? kindergeld : 0) + (opt.riester ? summe(P, (x) => n(x.riesterZulage)) : 0);

  // Zuschlagsteuern rechnen immer mit Kinderfreibetrag (§ 51a EStG)
  const zuschlagBasis = Math.floor(pos(steuerMit - ermaessigung));
  const soliBetrag = soli(zuschlagBasis, p, split);
  let kirchenAnteil = P[0].kirche ? 1 : 0;
  if (split && P[0].kirche !== P[1].kirche) {
    const [a, b] = jeEinkunft.map((e) => grundtarif(e, p));
    kirchenAnteil = a + b ? (P[0].kirche ? a : b) / (a + b) : 0.5;
  }
  // Glaubensverschiedene Ehe: Es gilt der höhere Betrag aus Kirchensteuer und besonderem Kirchgeld.
  const kirchgeld = split && !!P[0].kirche !== !!P[1].kirche ? n(fall.kirchgeld) : 0;
  const kirchensteuer = Math.max(kirchgeld, Math.floor(zuschlagBasis * kirchenAnteil * satz * 100) / 100);

  // Abgeltungsteuer
  let kest = 0, kestKirche = 0;
  if (!opt.guenstiger) P.forEach((x, i) => {
    const k = x.kirche ? satz : 0, s = kapital[i] / (4 + k);
    kest += s; kestKirche += s * k;
  });
  const kapitalSteuer = cent(kest + kest * 0.055 + kestKirche);

  const festgesetzt = cent(est + soliBetrag + kirchensteuer + kapitalSteuer);
  const gezahlt = cent(summe(P, (x) => n(x.lohnsteuer) + n(x.soli) + kirchenLohn(x)
    + n(x.kest) + n(x.kestSoli) + n(x.kestKirche)) + n(fall.vorauszahlungen) * teil);

  return {
    erstattung: cent(gezahlt - festgesetzt), festgesetzt, gezahlt, est, soli: soliBetrag, kirchensteuer, kapitalSteuer,
    guenstiger: opt.guenstiger, riesterAbzug: opt.riester, einkuenfte, wk, gde, zvE, lohnersatz, alleinerziehend,
    vorsorge: vs, sonderausgaben, uebrigeSa, kirche, spenden, betreuung, schulgeld,
    krankheit, zumutbar, krankheitAbzug, unterhalt, ausbildung, behinderung, pflege, belastungen,
    betriebe, gewinne, neben, haerte, gewerbesteuer: summe(betriebe.flat(), (b) => b.gewerbesteuer),
    kinder: kinder.map(({ k, ...r }) => ({ name: k.name, ...r })), kfb, kindergeld, mitFreibetrag,
    erm, ermaessigung, ermaessigungVerfallen: pos(ermaessigung - (mitFreibetrag ? steuerMit : steuerOhne)),
    kapital: kapitalSumme, kapitalFreiGenutzt: summe(kapitalFrei, (x) => x), steuerOhne, steuerMit,
  };
}

/** Bester Bescheid über alle Günstigerprüfungen (Kapitalerträge, Riester). */
function besterBescheid(fall) {
  const g = fall.personen.some((x) => n(x.kapitalErtrag)) ? [false, true] : [false];
  const r = fall.personen.some((x) => n(x.riesterBeitrag)) ? [false, true] : [false];
  let best;
  for (const guenstiger of g) for (const riester of r) {
    const e = bescheid(fall, { guenstiger, riester });
    if (!best || e.erstattung > best.erstattung) best = e;
  }
  return best;
}

export function rechne(fall) {
  const paar = fall.verheiratet;
  const f = { ...fall, personen: fall.personen.slice(0, paar ? 2 : 1)
    .map((x, i) => ({ ...x, betriebe: (fall.betriebe || []).filter((b) => !paar || Number(b.person) === i) })) };
  if (!paar) { const b = besterBescheid(f); return { art: 'einzeln', bescheide: [b], erstattung: b.erstattung, haupt: b }; }
  const zusammen = besterBescheid(f);
  const einzel = f.personen.map((x) => besterBescheid({ ...f, personen: [x], teil: 0.5 }));
  const einzelSumme = cent(einzel[0].erstattung + einzel[1].erstattung);
  const nimmEinzel = einzelSumme > zusammen.erstattung;
  return {
    art: nimmEinzel ? 'einzel' : 'zusammen',
    bescheide: nimmEinzel ? einzel : [zusammen],
    erstattung: nimmEinzel ? einzelSumme : zusammen.erstattung,
    haupt: nimmEinzel ? einzel[0] : zusammen,
    vergleich: { zusammen: zusammen.erstattung, einzel: einzelSumme },
  };
}
