// Liest die Zeilen eines ELSTER-Übertragungsprotokolls zur Einkommensteuer (ERiC-Ausdruck).
// Eingabe: [{ links, rechts }], links = Bezeichnung oder Überschrift, rechts = Wert.
import { neuesKind, neuerBetrieb, rufname } from './felder.js';

export function betrag(text) {
  const s = String(text).replace(/\s/g, '').replace(/^[–—]/, '-');
  return /^-?\d{1,3}(\.\d{3})*(,\d{1,2})?$|^-?\d+(,\d{1,2})?$/.test(s) ? Number(s.replace(/\./g, '').replace(',', '.')) : null;
}
const datum = (t) => { const m = /(\d{2})\.(\d{2})\.(\d{4})/.exec(t); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };

const THEMEN = [
  [/^Lohnsteuerbescheinigung/, 'lohnEinzel'], [/^Summe Lohnsteuerbescheinigung/, 'lohnSumme'],
  [/^\d{4} gezahlt$/, 'gezahlt'], [/^\d{4} erstattet$/, 'erstattet'], [/^Aufwendungen für Arbeitsmittel/, 'arbeitsmittel'], [/^Weitere Werbungskosten/, 'weitere'],
  [/^freiwilligen eigenständigen Erwerbs/, 'versicherung'], [/^Unfall- und Haftpflicht/, 'versicherung'], [/^Rentenversicherungen (mit|ohne)/, 'altvertrag'],
  [/Tätigkeitsgebiet \((\d+)\. Angabe/, 'weg'],
];
// [Abschnitt, Bezeichnung, Feld, Optionen] · einzel = Einzelwert zur Kontrolle der Summe
const REGELN = [
  ['Haupt', /^Einkommensersatzleistungen, die dem/, 'lohnersatz'], 
  ['N', /^Steuerklasse$/, 'steuerklasse', { text: true, thema: 'lohnSumme' }],
  ...['lohnSumme', 'lohnEinzel'].flatMap((thema) => { const o = { thema, einzel: thema === 'lohnEinzel' }; return [
    ['N', /^Bruttoarbeitslohn/, 'brutto', o], ['N', /^Lohnsteuer$/, 'lohnsteuer', o], ['N', /^Solidaritätszuschlag/, 'soli', o],
    ['N', /^Kirchensteuer (des Arbeitnehmers|für den Ehe)|^Nur bei Konfessionsverschiedenheit/, 'kirchensteuer', o]]; }),
  ['N', /^aufgesucht an Tagen/, 'wegTage', { weg: true }], ['N', /^einfache Entfernung/, 'wegKm', { weg: true }], ['N', /^davon mit eigenem/, 'wegAuto', { weg: true, ja: true }],
  ['N', /^Summe$/, 'arbeitsmittel', { thema: 'arbeitsmittel' }], ['N', /^Betrag$/, 'arbeitsmittel', { thema: 'arbeitsmittel', einzel: true }],
  ['N', /^Für die berufliche Tätigkeit steht/, 'homeofficeTage'], ['N', /^Beiträge zu Berufsverbänden/, 'gewerkschaft'],
  ['N', /^Summe der weiteren Werbungskosten/, 'sonstigeWk'], ['N', /^Betrag$/, 'sonstigeWk', { thema: 'weitere', einzel: true }],
  ['KAP', /^Kapitalerträge$|^Ausländische Kapitalerträge/, 'kapitalErtrag'], ['KAP', /^Kapitalertragsteuer/, 'kest'], ['KAP', /^Solidaritätszuschlag/, 'kestSoli'], ['KAP', /^Kirchensteuer zur/, 'kestKirche'],
  ['Vorsorgeaufwand', /^Arbeitnehmeranteil laut Nr/, 'rvAn'], ['Vorsorgeaufwand', /^Arbeitgeberanteil/, 'rvAg'],
  ['Vorsorgeaufwand', /^Arbeitnehmerbeiträge zu Krankenversicherungen/, 'kv'], ['Vorsorgeaufwand', /^Gesetzliche Krankenversicherung laut Nr/, 'kvAg'],
  ['Vorsorgeaufwand', /^Arbeitnehmerbeiträge zu sozialen Pflege/, 'pv'], ['Vorsorgeaufwand', /^Gesetzliche Pflegeversicherung laut Nr/, 'pvAg'],
  ['Vorsorgeaufwand', /^Arbeitnehmerbeiträge zur Arbeitslosen/, 'av'], ['Vorsorgeaufwand', /^Summe$/, 'versicherungen', { thema: 'versicherung', zusammen: true }],
];
// Bekannt und ohne eigenes Feld im Programm, wird nicht gemeldet
const EGAL = /^(Telefonische|Identifikations|Name$|Straße|Hausnummer|Postleitzahl|Wohnort|Verheiratet|Ausgeübter|IBAN|BIC|Religion|Steuerpflichtige Person|Anspruch auf Kindergeld|Für die Kindergeld|vom - bis|ggf\. abweichende|Art de|Welche Person|Es bestand ein|Das Kind gehörte|Finanzamt|Steuernummer|Ziel des Weges|PLZ, Ort|Arbeitstage je Woche|Urlaubs-, Krank|Bezeichnung|Beschreibung|Ich beantrage die Günstiger|In Anspruch genommener Sparer|Ich bin für das Jahr|genaue Bezeichnung|Einnahmen aus)/;

/** Ordnet die Zeilen Abschnitten, Personen und Themen zu. */
function gliedere(zeilen) {
  const daten = [];
  const amt = {};
  let abschnitt = 'Haupt', person = 0, kind = -1, thema = '', letzte = null, jahr = 0, zusammen = false, wegNr = 0;
  for (const { links, rechts } of zeilen) {
    const ganz = `${links} ${rechts}`.trim();
    if (/^Hinweis zu Währungsangaben/.test(ganz)) break;
    const k = /Finanzamt (.+?) Steuernummer ([\d/]{8,})/.exec(ganz);
    if (k && !amt.nummer) Object.assign(amt, { name: k[1], nummer: k[2] });
    const seite = /(\d{4}) Seite \d+ von \d+/.exec(ganz);
    if (seite) { jahr ||= +seite[1]; continue; }
    if (!ganz || /^Finanzamt .*Steuernummer|Wolters Kluwer|gedruckt mit|Datum der Ausfertigung/.test(ganz)) continue;
    const a = /^(?:(\d+)\. ?)?Anlage ([A-ZÄÖÜ][\wäöüß-]*)( ?\(.*)?$/.exec(ganz);
    if (a) { abschnitt = a[2]; thema = ''; person = 0; letzte = null; if (abschnitt === 'Kind') kind++; }
    if (/^Zusammenveranlagung$/.test(ganz)) zusammen = true;
    if (/(^|[(:]\s*)(Ehefrau|Person B|Ehepartner\/-in B)/.test(links)) person = 1;
    else if (/(^|[(:]\s*)(Steuerpflichtige Person|Ehemann|Person A)/.test(links)) person = 0;
    const t = THEMEN.find(([r]) => r.test(ganz));
    if (t) { thema = t[1]; if (thema === 'weg') wegNr = +t[0].exec(ganz)[1]; }
    if (links && rechts && !a && !t) { letzte = { abschnitt, person, kind, thema, wegNr, label: links, wert: rechts }; daten.push(letzte); }
    else if (rechts && !links && letzte) letzte.wert += ` ${rechts}`; // umgebrochener Wert
  }
  return { daten, jahr, zusammen, amt };
}

/** Ergebnis: { jahr, eintraege: [{ fuer, nr, k, wert }], hinweise, rest } */
export function liesProtokoll(zeilen) {
  const { daten, jahr, zusammen, amt } = gliedere(zeilen);
  if (!daten.some((d) => d.abschnitt !== 'Haupt') || !zeilen.some((z) => /Hauptvordruck ESt|Einkommensteuererklärung/.test(z.links + z.rechts))) {
    throw new Error('Das ist kein ELSTER-Protokoll einer Einkommensteuererklärung, oder es ließ sich nicht lesen.');
  }
  const eintraege = [], hinweise = [], rest = [], kinder = [], summen = new Map(), betriebe = [];
  let so = 0, art = '';
  const setze = (fuer, nr, k, wert) => eintraege.push({ fuer, nr, k, wert });
  if (zusammen) setze('fall', 0, 'verheiratet', true);
  if (amt.nummer) { setze('fall', 0, 'finanzamt', amt.name); setze('fall', 0, 'steuernummer', amt.nummer); }
  // ELSTER druckt Umlaute im Namen teils kaputt („MÃller“), die Texterkennung liest daraus z. B. „MÄller“.
  let defekterName = '';
  const familienname = (t) => { if (/\p{L}[ÃÂÄÖÜ�](?=\p{Ll}|$)/u.test(t)) defekterName = t; return t; };
  const ersatz = [[], []];

  for (const d of daten) {
    const b = betrag(d.wert), { abschnitt: ab, label: l } = d;
    const offen = () => { if (b && !EGAL.test(l)) rest.push({ wo: ab === 'Haupt' ? 'Hauptvordruck' : `Anlage ${ab}`, person: d.person, label: l, wert: d.wert }); };
    if (/^(Art de|Beschreibung|Bezeichnung)/.test(l)) art = d.wert;
    if (ab === 'Haupt') {
      if (/^Vorname/.test(l)) { setze('person', d.person, 'name', d.wert); continue; }
      if (/^Name$/.test(l)) { setze('person', d.person, 'nachname', familienname(d.wert)); continue; }
      if (/^Geburtsdatum/.test(l) && datum(d.wert)) { setze('person', d.person, 'geburt', datum(d.wert)); continue; }
      if (/^Identifikationsnummer/.test(l)) { setze('person', d.person, 'idnr', d.wert); continue; }
      if (/^Ausgeübter Beruf/.test(l)) { setze('person', d.person, 'beruf', d.wert); continue; }
      const wo = [[/^Straße/, 'strasse'], [/^Hausnummer/, 'haus'], [/^Postleitzahl/, 'plz'], [/^Wohnort/, 'ort']].find(([r]) => r.test(l))?.[1];
      if (wo === 'haus') { const s = eintraege.find((e) => e.k === 'strasse'); if (s && !/\d$/.test(s.wert)) s.wert += ` ${d.wert}`; continue; }
      if (wo) { if (!eintraege.some((e) => e.k === wo)) setze('fall', 0, wo, d.wert); continue; }
      if (/^Betrag$/.test(l) && b !== null) {
        const k = [[/Elterngeld/i, 'elterngeld'], [/Kinderkrank|Kinderpflege/i, 'kinderkrankengeld'], [/Krankengeld/i, 'krankengeld'], [/Mutterschaft/i, 'mutterschaftsgeld'], [/Kurzarbeit/i, 'kurzarbeitergeld'], [/Arbeitslosen|Agentur für Arbeit/i, 'arbeitslosengeld']].find(([r]) => r.test(art))?.[1] || 'lohnersatz';
        ersatz[d.person].push([k, b]); art = ''; continue;
      }
      if (/^Religion/.test(l)) { setze('person', d.person, 'kirche', !/^nicht/i.test(d.wert)); continue; }
    }
    if (ab === 'Kind') {
      const k = (kinder[d.kind] ||= {});
      if (/^Vorname/.test(l)) k.name = d.wert;
      else if (/^(Abweichender )?(Familienn|N)ame/i.test(l)) k.nachname = familienname(d.wert);
      else if (/^Identifikationsnummer/.test(l)) k.idnr = d.wert;
      else if (/^Geburtsdatum/.test(l)) k.geburt = datum(d.wert);
      else if (/^berücksichtigungsfähige Gesamtaufwendungen/.test(l) && b !== null) k.betreuung = b;
      else if (/^Betrag$/.test(l)) continue;
      else offen();
      continue;
    }
    if (ab === 'Sonderausgaben') {
      const f = (k) => summen.set(`fall|0|${k}`, { summe: b });
      if (d.thema === 'gezahlt' && b !== null) {
        // Kirchensteuer laut Lohnsteuerbescheinigung rechnet das Programm selbst dazu. Nur andere Zahlungen übernehmen.
        if (/Betrag/.test(l) || /^soweit/.test(l)) { if (art && !/Lohnsteuer/.test(art)) setze('person', 0, 'kirchensteuerGezahlt', b); art = ''; }
      } else if (d.thema === 'erstattet' && /^soweit/.test(l) && b) setze('person', 0, 'kirchensteuerErstattet', b);
      else if (/^- ?zur Förderung steuerbegünstigter/.test(l)) f('spenden');
      else if (/politische Partei/.test(l)) f('parteispenden');
      else if (!/^Betrag laut/.test(l)) offen();
      continue;
    }
    if (ab === 'S' || ab === 'G') {
      if (/Bezeichnung|Tätigkeit/i.test(l) && b === null) betriebe.push({ name: d.wert, ab, person: d.person, wert: 0 });
      else if (b && betriebe.length && !betriebe.at(-1).wert) Object.assign(betriebe.at(-1), { wert: b, veraeusserung: /^Veräußerungsgewinn/.test(l) });
      else if (b) offen();
      continue;
    }
    if (ab === 'SO') { if (/^Einkünfte/.test(l) && b) so = b; else if (!/^(Einnahmen aus|Betrag Einnahmen|Summe der Einnahmen)/.test(l)) offen(); continue; }

    if (ab === 'N' && /^PLZ, Ort und Straße/.test(l)) { if (d.wegNr <= 1) setze('person', d.person, 'arbeitsort', d.wert); continue; }
    const r = REGELN.find(([x, re, , o = {}]) => x === ab && re.test(l) && (!o.thema || o.thema === d.thema));
    if (!r) { offen(); continue; }
    const [, , k, o = {}] = r, person = o.zusammen ? 0 : d.person;
    if (o.text) { setze('person', person, k, d.wert.trim()); continue; }
    if (b === null) { hinweise.push(`„${l}“ war nicht sicher lesbar (${d.wert}). Trage den Wert selbst ein.`); continue; }
    if (o.weg && d.wegNr > 1) { offen(); continue; }
    if (o.ja) { setze('person', person, k, b > 0); continue; }
    const id = `person|${person}|${k}`, s = summen.get(id) || {};
    if (o.einzel) s.einzel = (s.einzel || 0) + b; else s.summe = (s.summe || 0) + b;
    s.anzahl = (s.anzahl || 0) + 1; summen.set(id, s);
  }

  ersatz.forEach((l, nr) => {
    const id = `person|${nr}|lohnersatz`, s = summen.get(id), einzel = l.reduce((x, [, b]) => x + b, 0);
    if (!l.length) return;
    if (s && Math.abs(s.summe - einzel) > l.length) { hinweise.push(`Die Ersatzleistungen ließen sich nicht sicher aufteilen (${s.summe} und ${einzel}). Die Summe steht bei „Andere Leistungen“.`); return; }
    summen.delete(id);
    const je = { lohnersatz: 0 }; // 0 überschreibt eine früher eingelesene Summe
    for (const [k, b] of l) je[k] = (je[k] || 0) + b;
    for (const [k, b] of Object.entries(je)) setze('person', nr, k, b);
  });
  for (const [id, s] of summen) {
    const [fuer, nr, k] = id.split('|'), wert = Math.round((s.summe ?? s.einzel) * 100) / 100;
    // Einzelwerte sind teils auf volle Euro gerundet, daher etwas Spielraum
    if (s.summe != null && s.einzel != null && Math.abs(s.summe - s.einzel) > s.anzahl) hinweise.push(`Summe und Einzelbeträge passen nicht zusammen (${s.summe} und ${s.einzel}). Prüfe den Wert mit dem PDF.`);
    if (wert < 0) hinweise.push('Ein Wert wäre negativ und wurde weggelassen. Vergleiche die Versicherungen mit dem PDF.');
    else if (wert) setze(fuer, +nr, k, wert);
  }
  const nachname = eintraege.find((e) => e.k === 'nachname' && !e.nr)?.wert;
  kinder.forEach((x, i) => { x.nachname ||= nachname; for (const [k, v] of Object.entries(x)) if (v) setze('kind', i, k, v); });

  for (const b of betriebe) {
    if (!b.wert) continue;
    if (!/vine|produkttest/i.test(b.name)) { rest.push({ wo: `Anlage ${b.ab}`, person: b.person, label: b.name, wert: String(b.wert) }); continue; }
    setze('vine', b.person, 'vineWert', b.wert);
    if (so === b.wert) { hinweise.push('Vine steht in deiner Erklärung zweimal mit demselben Betrag, einmal als Selbstständigkeit und einmal in Anlage SO. Übernommen wird es nur einmal. Prüfe im Steuerbescheid, dass das Finanzamt es auch nur einmal besteuert hat, und gib es künftig nur an einer Stelle an.'); so = 0; }
    if (b.veraeusserung) hinweise.push('Vine steht als Veräußerungsgewinn in deiner Erklärung. Dieses Feld gilt nur, wenn du einen Betrieb verkaufst oder aufgibst. Laufende Einnahmen gehören zum laufenden Gewinn.');
    hinweise.push('Vine ist mit dem erklärten Betrag eingetragen, also zu 100 %. Dein Abschlag ist darin schon enthalten.');
  }
  if (so) rest.push({ wo: 'Anlage SO', person: 0, label: 'Einkünfte aus Leistungen', wert: String(so) });
  if (daten.some((d) => d.abschnitt === 'AV')) hinweise.push('Beiträge und Zulagen deiner Riester-Rente stehen nicht im Protokoll. Du findest sie auf der Bescheinigung des Anbieters.');
  hinweise.push('Bundesland, Vorauszahlungen und Photovoltaik stehen nicht im Protokoll. Prüfe diese Angaben selbst.');
  return { jahr, eintraege, hinweise: [...new Set(hinweise)], rest, defekterName };
}

/** Sucht das passende Objekt im Fall. anlegen = fehlende Kinder und Vine-Einträge ergänzen. */
function ziel(fall, e, alle, anlegen) {
  if (e.fuer === 'fall') return fall;
  if (e.fuer === 'person') return fall.personen[e.nr];
  if (e.fuer === 'vine') {
    let v = fall.betriebe.find((b) => b.art === 'vine' || b.art === 'vineSo');
    if (!v && anlegen) fall.betriebe.push(v = { ...neuerBetrieb(), art: 'vine', name: 'Amazon Vine', person: String(e.nr) });
    return v;
  }
  const von = (k) => alle.find((x) => x.fuer === 'kind' && x.nr === e.nr && x.k === k)?.wert;
  let kind = fall.kinder.find((k) => (von('geburt') && k.geburt === von('geburt')) || (!k.geburt && k.name && rufname(k) === rufname({ name: von('name') })));
  if (!kind && anlegen) fall.kinder.push(kind = { ...neuesKind(), geburt: von('geburt') || '', name: von('name') || '' });
  return kind;
}
export const bisher = (fall, e, alle) => ziel(fall, e, alle, false)?.[e.k];

/** Schreibt die ausgewählten Werte in den Fall. alle = sämtliche erkannten Einträge, um Kinder zuzuordnen. */
export function uebernimmEintraege(fall, auswahl, alle = auswahl) {
  for (const e of auswahl) {
    const o = ziel(fall, e, alle, true);
    o[e.k] = e.wert;
    if (e.fuer === 'vine') o.vineAnteil = 100;
  }
  return fall;
}
