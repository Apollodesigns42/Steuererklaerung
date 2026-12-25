// Erkennt Dateien aus dem Arbeitsordner und bucht sie in den Fall.
import { neuerBetrieb, rufname } from './felder.js';
const n = (x) => +x || 0;
const rund = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

// ---------- Vine-Tabelle von Amazon ----------
function datum(t) {
  if (typeof t === 'number' && t > 20000) return new Date(Date.UTC(1899, 11, 30) + t * 864e5).toISOString().slice(0, 10);
  const m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(String(t).trim());
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}
const zahl = (v) => (typeof v === 'number' ? v : Number(String(v).replace(/[€\s]/g, '').replace(/^(-?\d+),(\d{1,2})$/, '$1.$2')));

/** Ergebnis: { jahr, posten: { schluessel: [datum, wert] }, anteil } oder null, wenn es keine Vine-Tabelle ist. */
export function liesVine(zeilen) {
  const kopf = zeilen.findIndex((z) => Object.values(z).some((c) => c.v === 'Order Number') && Object.values(z).some((c) => c.v === 'Consideration Amount'));
  if (kopf < 0) return null;
  const spalte = (name) => Object.entries(zeilen[kopf]).find(([, c]) => c.v === name)?.[0];
  const s = Object.fromEntries([['nr', 'Order Number'], ['asin', 'ASIN'], ['typ', 'Order Type'], ['best', 'Order Date'], ['versand', 'Shipped Date'], ['storno', 'Cancelled Date'], ['wert', 'Consideration Amount']].map(([k, t]) => [k, spalte(t)]));
  const titel = zeilen.slice(0, kopf).flatMap((z) => Object.values(z)).map((c) => /Vine.*\b(20\d\d)\b/.exec(c.v)?.[1]).find(Boolean);
  const posten = {}, anteile = new Set();
  let unklar = 0;
  for (const z of zeilen.slice(kopf + 1)) {
    const typ = z[s.typ]?.v;
    if (!z[s.nr]?.v || !['ORDER', 'CANCELLATION'].includes(typ)) continue;
    const wert = zahl(z[s.wert]?.v ?? 0), tag = datum((typ === 'CANCELLATION' && z[s.storno]?.v) || z[s.versand]?.v || z[s.best]?.v || '');
    if (!Number.isFinite(wert) || !tag) { unklar++; continue; }
    // Dieselbe Bestellung kann in einer Datei mehrfach vorkommen, in mehreren Dateien zählt sie nur einmal.
    let key = `${z[s.nr].v}|${z[s.asin]?.v}|${typ[0]}`, i = 1;
    while (posten[i > 1 ? `${key}|${i}` : key]) i++;
    if (i > 1) key += `|${i}`;
    posten[key] = [tag, wert];
    for (const c of Object.values(z)) { const m = /\*0?\.(\d+)/.exec(c.f || ''); if (m) anteile.add(rund(Number(`0.${m[1]}`) * 100)); }
  }
  if (!Object.keys(posten).length) return null;
  return { jahr: +titel || +Object.values(posten)[0][0].slice(0, 4), posten, unklar, anteil: anteile.size === 1 ? [...anteile][0] : null };
}

/** Quartalssummen aus allen Posten. Tage außerhalb des Berichtsjahres zählen zum nächstliegenden Quartal. */
export function vineQuartale(posten, jahr) {
  const q = [0, 0, 0, 0];
  for (const [tag, wert] of Object.values(posten)) q[+tag.slice(0, 4) < jahr ? 0 : +tag.slice(0, 4) > jahr ? 3 : Math.floor((+tag.slice(5, 7) - 1) / 3)] += wert;
  return q.map(rund);
}
export function uebernimmVine(fall, tabelle, anteil) {
  fall.vinePosten = { ...fall.vinePosten, ...tabelle.posten };
  const q = vineQuartale(fall.vinePosten, fall.jahr);
  fall.quartale.forEach((x, i) => { x.vine = Math.max(0, q[i]); });
  let v = fall.betriebe.find((b) => b.art === 'vine');
  if (!v) fall.betriebe.push(v = { ...neuerBetrieb(), art: 'vine', name: 'Amazon Vine' });
  v.vineWert = Math.max(0, rund(q.reduce((a, b) => a + b, 0))); v.vineAnteil = anteil;
  return fall;
}

// ---------- Umsatzsteuer-Voranmeldung (ELSTER-Protokoll) ----------
const betragDe = (s) => Number(s.replace(/\./g, '').replace(',', '.'));
export function liesVoranmeldung(zeilen) {
  const t = zeilen.join('\n');
  if (!/Umsatzsteuer-Voranmeldung/.test(t)) return null;
  const jahr = /^Jahr\s+(20\d\d)$/m.exec(t)?.[1], q = /\b(IV|III|II|I)\. Kalendervierteljahr/.exec(t)?.[1];
  const kz = (k) => { const m = new RegExp(`(?:^|\\s)${k}\\s+(-?[\\d.]+(?:,\\d{2})?) ?€`, 'm').exec(t); return m ? betragDe(m[1]) : null; };
  const [umsatz, vorsteuer, zahllast] = [kz(81), kz(66), kz(83)];
  if (!jahr || !q || zahllast === null) return { fehler: 'Diese Voranmeldung lässt sich nicht einlesen. Es klappt nur mit Quartalsmeldungen.' };
  // Gegenprobe: Kennzahl 83 muss sich aus 81 und 66 ergeben, sonst enthält die Meldung weitere Angaben.
  if (Math.abs(n(umsatz) * 0.19 - n(vorsteuer) - zahllast) > 0.02) return { fehler: 'Diese Voranmeldung enthält Angaben, die das Programm nicht kennt. Trage die Werte bitte selbst ein.' };
  return { jahr: +jahr, quartal: ['I', 'II', 'III', 'IV'].indexOf(q) + 1, umsatz: n(umsatz), vorsteuer: n(vorsteuer), zahllast };
}
export function uebernimmVoranmeldung(fall, v) {
  const q = fall.quartale[v.quartal - 1];
  Object.assign(q, { gemeldet: true, gemUmsatz: v.umsatz, gemVorsteuer: v.vorsteuer });
  if (!q.vorsteuer) q.vorsteuer = v.vorsteuer;
  return fall;
}

// ---------- Rechnungen und Nachweise ----------
const GELD = /(?<![\d.,])-?\d{1,3}(?:\.\d{3})*,\d{2}(?![\d%])|(?<![\d.,])-?\d+,\d{2}(?![\d%])/g;
const RUBRIK = [
  [/schornsteinfeger|kehr(bezirk|arbeit)|feuerst[äa]tten|handwerk|elektro(technik|installation)|sanit[äa]r|heizung|dachdecker|maler(betrieb|meister)|klempner|tischler/i, 'handwerker'],
  [/geb[äa]udereinigung|haushaltshilfe|gartenpflege|winterdienst|putzhilfe/i, 'dienstleistungen'],
  [/kindertagesst|kindergarten|\bkita\b|tagesmutter|kinderbetreuung|\bhort\b/i, 'betreuung'],
  [/zuwendungsbest[äa]tigung|spendenbescheinigung|\bspende\b/i, 'spenden'],
  [/zahnarzt|apotheke|physiotherap|optiker|brille|rezeptgeb/i, 'krankheit'],
  [/haftpflicht|unfallversicherung|berufsunf[äa]higkeit|risikoleben|krankenzusatz/i, 'versicherungen'],
  [/seminar|fortbildung|weiterbildung|lehrgang/i, 'fortbildung'],
  [/klima(anlage|technik|ger[äa]t|\b)|k[äa]ltetechnik|w[äa]rmepumpe|monteur|montage|wartung/i, 'handwerker'],
  [/notebook|laptop|monitor\b|tastatur|drucker|schreibtisch|b[üu]rostuhl|fachbuch/i, 'arbeitsmittel'],
];
export function liesRechnung(zeilen, jahr) {
  const t = zeilen.join('\n'), letzter = (z) => { const m = z.match(GELD); return m ? betragDe(m.at(-1)) : null; };
  const suche = (...muster) => { for (const [ja, nein] of muster) { const l = zeilen.filter((z) => ja.test(z) && !nein?.test(z) && letzter(z) !== null).map(letzter); if (l.length) return Math.max(...l); } return 0; };
  const steuerwort = /mwst|m\.w\.st|ust|umsatzsteuer|mehrwertsteuer|netto|zwischensumme|inkl|enthalten/i;
  let betrag = suche([/zu zahlen|zahlbetrag|rechnungsbetrag|gesamtbetrag|endbetrag|bruttobetrag/i, /netto|zwischensumme/i], [/gesamtsumme|gesamtpreis|\bgesamt\b|summe|total|brutto/i, steuerwort], [/\bbetrag\b|€|eur/i, steuerwort]);
  if (!betrag) betrag = Math.max(0, ...(t.match(GELD) || []).map(betragDe));
  let ust = suche([/mwst|m\.w\.st|\bust\b|umsatzsteuer|mehrwertsteuer/i, /ust-?id|netto|brutto|gesamt|zahl|steuernummer/i]);
  // „zzgl. 19 % USt auf 180,00   34,20“: nur glauben, wenn der Betrag rechnerisch passt.
  if (!ust) ust = zeilen.filter((z) => /mwst|m\.w\.st|\bust\b|umsatzsteuer|mehrwertsteuer/i.test(z)).map(letzter).find((u) => u && [0.19, 0.07].some((s) => Math.abs((betrag - u) * s - u) < 0.03)) || 0;
  // Absenderzeile über der Anschrift: „Firma, Straße 1, 12345 Ort“
  const kopf = zeilen.slice(0, 15).map((z) => /^(.{3,60}?)\s*(?:[,·•|]|__+)\s*[^,·•|_]*\d+\s?[a-z]?\s*(?:[,·•|]|__+)\s*\d{5}\s/i.exec(z)?.[1]).find(Boolean);
  const lohnwort = /arbeitskosten|lohnkosten|lohnanteil|arbeitslohn|35 ?a|handwerkerleistung|haushaltsnah/i;
  const arbeit = suche([lohnwort, /material/i]);
  const lohnzeile = zeilen.find((z) => lohnwort.test(z) && !/material/i.test(z) && letzter(z) === arbeit) || '';
  // Nur wenn es auf der Rechnung steht. Sonst entscheidet die Person.
  const angabe = !arbeit ? '' : /netto|zzgl|ohne (mwst|ust|mehrwert|umsatz)/i.test(lohnzeile) ? 'netto' : /brutto|inkl|einschl/i.test(lohnzeile) ? 'brutto' : '';
  const alle = [...t.matchAll(/\b(\d{1,2})\.(\d{1,2})\.(20\d\d)\b/g)].filter((m) => +m[2] <= 12 && +m[1] <= 31).map((m) => `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`);
  const zeile = zeilen.find((z) => /rechnungsdatum|belegdatum|^datum|\bdatum:/i.test(z) && /\d\.\d{1,2}\.20\d\d/.test(z)), m = zeile && /(\d{1,2})\.(\d{1,2})\.(20\d\d)/.exec(zeile);
  const tag = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : alle.find((d) => d.startsWith(jahr)) || alle[0] || '';
  return { absender: (kopf || zeilen.find((z) => /[a-zäöü]{3}/i.test(z))?.split('__')[0] || '').slice(0, 60), datum: tag, betrag: rund(betrag), ust: ust < betrag ? rund(ust) : 0, arbeit: arbeit <= betrag ? rund(arbeit) : 0, angabe, rubrik: RUBRIK.find(([r]) => r.test(t))?.[1] || '' };
}

const ART = { handwerker: 'fall', dienstleistungen: 'fall', spenden: 'fall', krankheit: 'fall' };
/** Mögliche Ziele für einen Beleg: [{ id, titel, fuer, nr, k }] */
export function ziele(fall) {
  const p = (k, titel) => fall.personen.slice(0, fall.verheiratet ? 2 : 1).map((x, nr) => ({ fuer: 'person', nr, k, titel: `${titel}${fall.verheiratet ? `: ${rufname(x) || `Person ${nr + 1}`}` : ''}` }));
  const f = (k, titel) => ({ fuer: 'fall', nr: 0, k, titel });
  return [
    f('handwerker', 'Handwerker, Schornsteinfeger (nur Arbeitskosten)'), f('dienstleistungen', 'Haushaltsnahe Dienstleistung (nur Arbeitskosten)'),
    ...p('arbeitsmittel', 'Arbeitsmittel'), ...p('fortbildung', 'Fortbildung'), ...p('gewerkschaft', 'Gewerkschaft, Berufsverband'), ...p('sonstigeWk', 'Sonstige Ausgaben für den Job'),
    ...fall.kinder.map((x, nr) => ({ fuer: 'kind', nr, k: 'betreuung', titel: `Kinderbetreuung: ${rufname(x) || `Kind ${nr + 1}`}` })),
    ...p('versicherungen', 'Versicherung'), f('krankheit', 'Krankheitskosten'), f('spenden', 'Spende'),
    ...fall.betriebe.flatMap((x, nr) => [['waren', 'Waren'], ['telefon', 'Telefon, Software'], ['fortbildung', 'Fortbildung'], ['sonstige', 'Übrige Ausgaben']].map(([k, t]) => ({ fuer: 'betrieb', nr, k, titel: `${x.name || `Tätigkeit ${nr + 1}`}: ${t}` }))),
  ].map((z) => ({ ...z, id: `${z.fuer}|${z.nr}|${z.k}` }));
}
export const passendesZiel = (fall, rubrik) => (rubrik ? ziele(fall).find((z) => z.k === rubrik && z.fuer === (ART[rubrik] || (rubrik === 'betreuung' ? 'kind' : 'person')))?.id || '' : '');
const objekt = (fall, b) => ({ fall, person: fall.personen[b.nr], kind: fall.kinder[b.nr], betrieb: fall.betriebe[b.nr] })[b.fuer];

/** Nur Arbeitskosten zählen, und zwar brutto (§ 35a EStG). Nettobeträge bekommen 19 % dazu. */
export const nurArbeitskosten = (ziel) => /^fall\|0\|(handwerker|dienstleistungen)$/.test(ziel);
export const arbeitBrutto = (betrag, angabe) => rund(n(betrag) * (angabe === 'netto' ? 1.19 : 1));
export function arbeitsBeleg({ angabe, ...beleg }) {
  const betrag = arbeitBrutto(beleg.betrag, angabe);
  return { ...beleg, betrag, ust: angabe === 'netto' ? rund(betrag - n(beleg.betrag)) : 0, ...(angabe === 'netto' ? { netto: rund(n(beleg.betrag)) } : {}) };
}

/** Bucht einen Beleg. ziel leer = nur ablegen. beleg: { hash, datei, datum, absender, betrag, ust } */
export function bucheBeleg(fall, beleg, zielId) {
  if (fall.belege.some((b) => b.hash === beleg.hash)) throw new Error('Diese Datei ist schon übernommen, vielleicht unter einem anderen Namen.');
  const z = ziele(fall).find((x) => x.id === zielId), buchungen = [];
  if (z) {
    // Bei Regelbesteuerung kommen betriebliche Ausgaben netto ins Feld, die Umsatzsteuer als Vorsteuer.
    const getrennt = z.fuer === 'betrieb' && fall.ustStatus === 'regel' && n(beleg.ust) > 0;
    buchungen.push({ fuer: z.fuer, nr: z.nr, k: z.k, betrag: rund(n(beleg.betrag) - (getrennt ? n(beleg.ust) : 0)) });
    if (getrennt) buchungen.push({ fuer: 'betrieb', nr: z.nr, k: 'vorsteuer', betrag: rund(n(beleg.ust)) });
    for (const b of buchungen) { const o = objekt(fall, b); o[b.k] = rund(n(o[b.k]) + b.betrag); }
  }
  fall.belege.push({ ...beleg, titel: z?.titel || 'Nur abgelegt', buchungen });
}
export function entferneBeleg(fall, hash) {
  const i = fall.belege.findIndex((b) => b.hash === hash);
  if (i < 0) return;
  for (const b of fall.belege[i].buchungen) { const o = objekt(fall, b); if (o) o[b.k] = Math.max(0, rund(n(o[b.k]) - b.betrag)); }
  fall.belege.splice(i, 1);
}
/** Nach dem Löschen eines Kindes oder einer Tätigkeit die Verweise der Belege nachziehen. */
export function zielEntfernt(fall, fuer, nr) {
  for (const b of fall.belege) {
    b.buchungen = b.buchungen.filter((x) => x.fuer !== fuer || x.nr !== nr).map((x) => (x.fuer === fuer && x.nr > nr ? { ...x, nr: x.nr - 1 } : x));
    if (!b.buchungen.length) b.titel = 'Nur abgelegt';
  }
}
export function belegListe(fall) {
  // Führende Sonderzeichen entschärfen, damit Excel Texte nicht als Formel ausführt.
  const t = (x) => `"${String(x ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`, g = (x) => n(x).toFixed(2).replace('.', ',');
  return `\uFEFF${[['Datum', 'Absender', 'Betrag', 'davon Umsatzsteuer', 'Eingetragen bei', 'Datei'].map(t).join(';'),
    ...[...fall.belege].sort((a, b) => a.datum.localeCompare(b.datum)).map((b) => [t(b.datum.split('-').reverse().join('.')), t(b.absender), g(b.betrag), g(b.ust), t(b.titel), t(b.datei)].join(';'))].join('\r\n')}\r\n`;
}
