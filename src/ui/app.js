import { JAHRE, PARAMETER } from '../kern/parameter.js';
import { rechne, werbungskosten } from '../kern/rechner.js';
import { tipps, grenzsteuer, euro, erwarteteTage, beschaeftigt } from '../kern/tipps.js';
import { elsterListe } from '../kern/elster.js';
import { wechsel } from '../kern/betrieb.js';
import { SEITEN, ANLAGE, neuerFall, neuesKind, neuerBetrieb, neueAnlage, uebernimm, vervollstaendige, rufname, ergaenze, gleichesKind } from '../kern/felder.js';
import { umsatzsteuer, abgabe, gleicheAb } from '../kern/umsatzsteuer.js';
import { liesProtokoll, uebernimmEintraege, bisher } from '../kern/einlesen.js';
import { liesPdf, liesFoto } from './pdfleser.js';
import { liesXlsx } from '../kern/xlsx.js';
import { liesVine, vineQuartale, uebernimmVine, liesVoranmeldung, uebernimmVoranmeldung, liesRechnung, ziele, passendesZiel, bucheBeleg, entferneBeleg, zielEntfernt, belegListe, nurArbeitskosten, arbeitBrutto, arbeitsBeleg } from '../kern/belege.js';
import { zahl, zeige } from './format.js';

const $ = (id) => document.getElementById(id);
/** Baut DOM-Elemente. Texte landen immer als Text, nie als HTML. */
function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v;
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kinder.flat().filter((x) => x != null && x !== false));
  return e;
}
const knopf = (text, onclick, klasse = '') => el('button', { type: 'button', className: `knopf ${klasse}`, onclick }, text);

const ENDE = [{ id: 'belege', titel: 'Belege und Arbeitsordner' }, { id: 'tipps', titel: 'Alle Tipps' }, { id: 'ergebnis', titel: 'Ergebnis' }, { id: 'elster', titel: 'An ELSTER übertragen' }, { id: 'daten', titel: 'Datensicherung und Import' }];
let daten = { jahr: 2026, faelle: { 2026: neuerFall(2026) } };
let seite = 'person', laufend, geladen = false;
const fall = () => daten.faelle[daten.jahr];

// ---------- Speichern ----------
let uhr;
function speichere() {
  if (!geladen || !window.lotse) return;
  clearTimeout(uhr);
  uhr = setTimeout(schreibe, 400);
}
async function schreibe() {
  clearTimeout(uhr); uhr = null;
  try { await window.lotse.speichern(daten); } catch (e) { melde('Speichern fehlgeschlagen', `${e.message} Sichere deine Daten unter „Datensicherung“, bevor du das Programm schließt.`); }
}
// Wird vom Hauptprozess vor dem Schließen aufgerufen.
window.speichereJetzt = () => (uhr ? schreibe() : undefined);

function melde(titel, text) {
  const d = $('dialog');
  if (d.open) d.close();
  d.replaceChildren(el('h2', {}, titel), el('p', {}, text), knopf('Schließen', () => d.close()));
  d.showModal();
}

// ---------- Kopf, Navigation, Rand ----------
function aktualisiere() {
  const f = fall();
  if (gleicheAb(f)) speichere();
  laufend = { r: rechne(f), t: tipps(f) };
  const P = f.personen.slice(0, f.verheiratet ? 2 : 1);
  const leer = laufend.leer = !P.some((x) => x.brutto) && !laufend.r.bescheide.some((b) => b.betriebe.flat().some((x) => x.einnahmen));
  const e = laufend.r.erstattung, ohneLohn = leer ? [] : P.filter((x) => !x.brutto).map((x, i) => rufname(x) || `Person ${i + 1}`);
  // Unterschied zum Stand vor der aktuellen Eingabe
  if (vergleich?.jahr !== f.jahr || leer || vergleich.leer) vergleich = { jahr: f.jahr, wert: e, leer };
  const d = Math.round(e) - Math.round(vergleich.wert);
  $('stand').replaceChildren(...(leer ? [el('small', {}, 'Erstattung: erscheint, sobald Bruttolohn und Lohnsteuer eingetragen sind')]
    : [el('small', {}, `${e >= 0 ? 'Voraussichtliche Erstattung' : 'Voraussichtliche Nachzahlung'} ${f.jahr}`), euro(Math.abs(e)),
      d ? el('span', { className: d > 0 ? 'mehr' : 'weniger' }, `${d > 0 ? '+' : '−'}${euro(Math.abs(d))}`) : '', ohneLohn.length ? el('small', { className: 'offen' }, `ohne Lohn von ${ohneLohn.join(' und ')}`) : '']));
  const offen = laufend.t.filter((t) => ['frist', 'geld', 'pruefen'].includes(t.art) && !f.ausgeblendet[t.id]);
  const punkt = (s) => el('button', { type: 'button', 'aria-current': s.id === seite ? 'page' : null, onclick: () => gehe(s.id) }, s.titel,
    s.id === 'tipps' && offen.length ? el('span', {}, String(offen.length)) : null);
  $('nav').replaceChildren(...SEITEN.map(punkt), el('hr'), ...ENDE.map(punkt));
  $('jahr').replaceChildren(...JAHRE.map((j) => el('option', { value: j, selected: j === daten.jahr }, String(j))));
  const hier = SEITEN.some((s) => s.id === seite) ? laufend.t.filter((t) => t.seite === seite && !f.ausgeblendet[t.id]) : [];
  $('wtab')?.replaceWith(wechselTabelle());
  P.forEach((_, i) => $(`wk${i}`)?.replaceWith(wkTabelle(i)));
  f.quartale.forEach((_, i) => $(`ustq${i}`)?.replaceWith(quartalTabelle(i)));
  $('ustjahr')?.replaceWith(ustJahr());
  $('rand').replaceChildren(...(SEITEN.some((s) => s.id === seite) ? [el('h2', {}, 'Für dich'),
    ...(hier.length ? hier.map((t) => karte(t, false)) : [el('p', { className: 'leise' }, leer ? 'Tipps erscheinen, sobald Lohn oder Selbstständigkeit eingetragen sind.' : 'Hier ist gerade nichts zu holen.')])] : []));
}

let vergleich;
addEventListener('focusin', (x) => { if (laufend && $('inhalt').contains(x.target)) vergleich = { jahr: daten.jahr, wert: laufend.r.erstattung, leer: laufend.leer }; });

function karte(t, mitSprung) {
  const f = fall(), weg = f.ausgeblendet[t.id];
  return el('article', { className: `tipp ${t.art}` },
    el('div', { className: 'kopf' }, el('h3', {}, t.titel), ['geld', 'frist'].includes(t.art) && t.wert > 0 ? el('span', { className: 'plus' }, `+${euro(t.wert)}`) : null),
    el('p', {}, t.text),
    el('div', { className: 'fuss' }, mitSprung ? knopf('Zur Eingabe', () => gehe(t.seite), 'zwei klein') : null,
      knopf(weg ? 'Wieder zeigen' : 'Trifft nicht zu', () => { if (weg) delete f.ausgeblendet[t.id]; else f.ausgeblendet[t.id] = true; speichere(); zeichne(); }, 'zwei klein')));
}

// ---------- Formulare ----------
let nr = 0;
/** Dasselbe Objekt im Vorjahr, für Vorschläge neben leeren Feldern. */
function vorjahr(o) {
  const f = fall(), v = daten.faelle[f.jahr - 1];
  if (!v) return null;
  if (o === f) return v;
  const i = f.personen.indexOf(o);
  return i >= 0 ? v.personen[i] : f.kinder.includes(o) ? gleichesKind(v.kinder, o) : null;
}
function feld(o, d, neu) {
  const id = `f${nr++}`, f = fall();
  const zeile = el('div', { className: 'feld' });
  const hilfe = d.hilfe ? el('small', { id: `${id}h` }, d.hilfe) : null;
  const alt = ['euro', 'zahl'].includes(d.typ) && !d.stamm && !o[d.k] ? vorjahr(o)?.[d.k] : 0;
  const vorschlag = alt ? el('button', { type: 'button', className: 'vorjahr', title: 'Vorjahreswert übernehmen', onclick: () => { vergleich = { jahr: f.jahr, wert: laufend.r.erstattung, leer: laufend.leer }; o[d.k] = alt; speichere(); zeichne(); } }, `${f.jahr - 1}: ${d.typ === 'euro' ? euro(alt, alt % 1 ? 2 : 0) : zeige(alt, 'zahl')} übernehmen`) : null;
  const setze = (v) => { o[d.k] = v; speichere(); if (d.typ === 'ja' || d.typ === 'wahl') neu(); else aktualisiere(); };
  const gem = { id, 'aria-describedby': d.hilfe ? `${id}h` : null };
  let ein;
  if (d.typ === 'ja') ein = el('input', { ...gem, type: 'checkbox', checked: o[d.k], onchange: (e) => setze(e.target.checked) });
  else if (d.typ === 'wahl') ein = el('select', { ...gem, onchange: (e) => setze(e.target.value) }, d.optionen.map(([w, t]) => el('option', { value: w, selected: String(o[d.k]) === w }, d.titel?.(w, f) || t)));
  else if (d.typ === 'text') ein = el('input', { ...gem, type: 'text', value: o[d.k], oninput: (e) => setze(e.target.value) });
  else if (d.typ === 'datum') ein = el('input', { ...gem, type: 'date', value: o[d.k], max: d.k === 'datum' || d.k.startsWith('pv') || d.k === 'geburt' ? `${f.jahr}-12-31` : null, onchange: (e) => setze(e.target.value) });
  else {
    const fehler = el('span', { className: 'fehler', role: 'alert' });
    ein = el('input', { ...gem, type: 'text', inputMode: 'decimal', autocomplete: 'off', value: zeige(o[d.k], d.typ),
      oninput: (e) => {
        const v = zahl(e.target.value);
        e.target.setAttribute('aria-invalid', String(v === null));
        fehler.textContent = v === null ? 'Bitte eine Zahl eingeben, zum Beispiel 1.234,56. Der bisherige Wert bleibt gespeichert.' : '';
        if (fehler.textContent) zeile.append(fehler); else { fehler.remove(); setze(v); }
      },
      onblur: (e) => { if (zahl(e.target.value) !== null) e.target.value = zeige(o[d.k], d.typ); } });
  }
  zeile.append(el('label', { htmlFor: id }, d.label + (d.typ === 'euro' ? ' (€)' : ''), hilfe), ein);
  if (vorschlag) zeile.append(vorschlag);
  return zeile;
}

function formular(s) {
  const f = fall(), teile = [el('h1', {}, s.titel), s.text ? el('p', { className: 'leise' }, s.text) : null];
  const block = (titel, zu, o, felder, extra) => {
    const inhalt = felder.filter((d) => !d.wenn || d.wenn(o, f)).map((d) => feld(o, d, zeichne));
    if (!zu) return el('section', { className: 'gruppe' }, titel ? el('h2', {}, titel) : null, inhalt, extra);
    return el('details', { className: 'gruppe', open: felder.some((d) => o[d.k] && o[d.k] !== '0') }, el('summary', {}, titel), inhalt);
  };
  for (const g of s.gruppen) {
    if (g.fuer === 'quartal') {
      if (f.ustStatus !== 'regel') teile.push(el('p', {}, f.ustStatus === 'ku' ? `${f.jahr} bist du Kleinunternehmer. Du brauchst keine Voranmeldungen und keine Umsatzsteuererklärung abzugeben.` : 'Wähle zuerst unter „Umsatzsteuer“ deinen Status für dieses Jahr.'), knopf('Status ändern', () => gehe('wechsel'), 'zwei'));
      else {
        f.quartale.forEach((q, i) => teile.push(block(`${i + 1}. Quartal`, false, q, g.felder, quartalTabelle(i))));
        teile.push(ustJahr());
      }
    } else if (g.fuer === 'fall') teile.push(block(g.titel, g.zu, f, g.felder));
    else if (g.fuer === 'person') f.personen.slice(0, f.verheiratet ? 2 : 1).forEach((x, i) => {
      const name = f.verheiratet ? rufname(x) || (i ? 'Person 2' : 'Du') : '';
      const extra = g.titel === 'Arbeitstage und Arbeitsweg' ? el('p', { className: 'leise' }, beschaeftigt(x, f.jahr) < 1 ? `Für deine Beschäftigungszeit (unter „Lohn“, Zeile 1) ergeben sich rund ${erwarteteTage(x, f.jahr)} Arbeitstage. Trag bei Urlaub und Fehltagen nur Tage aus dieser Zeit ein.`
        : `Aus Wochentagen, Urlaub und Fehltagen ergeben sich rund ${erwarteteTage(x, f.jahr)} Arbeitstage. Warst du nicht das ganze Jahr beschäftigt, trag den Zeitraum unter „Lohn“ in Zeile 1 ein.`) : null;
      teile.push(block([name, g.titel].filter(Boolean).join(': '), g.zu, x, g.felder, extra));
    });
    else if (g.fuer === 'betrieb') {
      f.betriebe.forEach((x, i) => {
        const weg = knopf('Eintrag entfernen', () => { f.betriebe.splice(i, 1); zielEntfernt(f, 'betrieb', i); f.ausgeblendet = {}; speichere(); zeichne(); }, 'zwei');
        const anlagen = el('div', {}, el('h3', {}, 'Anschaffungen'), el('p', { className: 'leise' }, 'Geräte, Möbel und Computer, auch aus Vorjahren. Bis 800 € netto zählen sie sofort voll.'),
          x.anlagen.map((a, j) => el('fieldset', {}, el('legend', {}, a.name || `Anschaffung ${j + 1}`), ANLAGE.filter((d) => !d.wenn || d.wenn(a, f)).map((d) => feld(a, d, zeichne)),
            knopf('Anschaffung entfernen', () => { x.anlagen.splice(j, 1); speichere(); zeichne(); }, 'zwei klein'))),
          el('div', { className: 'reihe' }, knopf('Anschaffung hinzufügen', () => { x.anlagen.push({ ...neueAnlage(), vorsteuer: f.ustStatus === 'regel' }); speichere(); zeichne(); }, 'zwei'),
            weg));
        teile.push(block(x.name || `Tätigkeit ${i + 1}`, false, x, g.felder, anlagen));
      });
      const neu = (art, name) => () => { f.betriebe.push({ ...neuerBetrieb(), art, name }); speichere(); zeichne(); };
      teile.push(el('div', { className: 'reihe' }, knopf('Tätigkeit hinzufügen', neu('frei', '')), knopf('Amazon Vine hinzufügen', neu('vine', 'Amazon Vine'), 'zwei')));
    } else {
      f.kinder.forEach((k, i) => teile.push(block(rufname(k) || `Kind ${i + 1}`, false, k, g.felder,
        knopf('Kind entfernen', () => { f.kinder.splice(i, 1); zielEntfernt(f, 'kind', i); f.ausgeblendet = {}; speichere(); zeichne(); }, 'zwei klein'))));
      if (!f.kinder.length) teile.push(el('p', {}, 'Noch kein Kind eingetragen.'));
      teile.push(knopf('Kind hinzufügen', () => { f.kinder.push(neuesKind()); speichere(); zeichne(); }));
    }
  }
  if (s.id === 'haushalt') teile.push(...rechnungen());
  if (s.id === 'arbeit') f.personen.slice(0, f.verheiratet ? 2 : 1).forEach((_, i) => teile.push(wkTabelle(i)));
  if (s.id === 'wechsel' && f.wPlan && f.ustStatus !== 'offen') teile.push(wechselTabelle());
  const i = SEITEN.indexOf(s);
  const weiter = SEITEN[i + 1] || ENDE[0];
  teile.push(el('div', { className: 'reihe' }, i ? knopf('Zurück', () => gehe(SEITEN[i - 1].id), 'zwei') : null, knopf(`Weiter: ${weiter.titel}`, () => gehe(weiter.id))));
  return teile;
}

const betragZeile = (a, b, s) => el('tr', { className: s ? 'summe' : '' }, el('th', { scope: 'row' }, a), el('td', {}, typeof b === 'string' ? b : euro(b, 2)));

function quartalTabelle(i) {
  const f = fall(), q = umsatzsteuer(f).quartale[i];
  if (q.leer) return el('div', { id: `ustq${i}` });
  const tag = abgabe(f.jahr, i + 1).toLocaleDateString('de-DE');
  const teil = (a, b) => (b ? betragZeile(a, b) : null), z = q.gemeldet;
  return el('div', { id: `ustq${i}` }, el('h3', {}, z ? 'So wäre es richtig' : 'So meldest du es an'), el('table', {}, el('tbody', {},
    teil('Vine, netto', q.vine), teil('Weitere Umsätze', q.weitere), teil('Eigenverbrauch', q.eigen), teil('Einspeisung', q.einspeisung),
    betragZeile('Kennzahl 81: Umsätze zu 19 %, volle Euro', `${q.umsatz.toLocaleString('de-DE')} €`, true), betragZeile('Steuer darauf', q.steuer), betragZeile('Kennzahl 66: Vorsteuer', q.vorsteuer),
    betragZeile(q.zahllast < 0 ? 'Kennzahl 83: Überschuss für dich' : 'Kennzahl 83: Vorauszahlung', q.zahllast, true),
    z ? betragZeile('Von dir gemeldet', z.zahllast) : null, z ? betragZeile('Unterschied', q.zahllast - z.zahllast) : null)),
  z ? null : el('p', { className: 'leise' }, `Abgeben und zahlen bis ${tag}, mit Dauerfristverlängerung einen Monat später.`));
}

function ustJahr() {
  const f = fall(), u = umsatzsteuer(f);
  if (u.leer) return el('div', { id: 'ustjahr' });
  const vb = f.betriebe.find((b) => b.art === 'vine'), x = u.uebernahme, pv = +f.pvKwp > 0;
  return el('section', { className: 'gruppe', id: 'ustjahr' }, el('h2', {}, `Umsatzsteuererklärung ${f.jahr}`),
    u.offen ? el('p', { className: 'leise' }, 'Vollständig erst, wenn alle vier Quartale eingetragen sind. Noch nicht abgegebene Voranmeldungen zählen so, wie sie oben berechnet sind.') : null,
    el('table', {}, el('tbody', {},
      betragZeile('Lieferungen und sonstige Leistungen zu 19 %', `${u.lieferungen.toLocaleString('de-DE')} €`), betragZeile('Unentgeltliche Wertabgaben zu 19 % (Eigenverbrauch)', `${u.wertabgaben.toLocaleString('de-DE')} €`),
      betragZeile('Summe der Steuer', u.steuer), betragZeile('Vorsteuer', -u.vorsteuer), betragZeile('Vorauszahlungssoll', -u.soll),
      betragZeile(u.abschluss < 0 ? 'Erstattung' : 'Abschlusszahlung', Math.abs(u.abschluss), true))),
    vb || pv ? el('div', {}, el('h3', {}, 'Für die Einkommensteuer und den Wechsel'), el('p', { className: 'leise' }, 'Wird bei Vine und Photovoltaik automatisch eingetragen, solange dort nichts anderes steht.'), el('table', {}, el('tbody', {},
      vb ? betragZeile('Vine, Amazon-Wert im Jahr', x.vineWert) : null, vb ? betragZeile('Umsatzsteuer auf Vine, im Steuerjahr gezahlt', x.vineUst) : null,
      pv ? betragZeile('Umsatzsteuer auf Eigenverbrauch', x.pvEigenUst) : null, pv ? betragZeile('Einspeisevergütung', x.pvEinspeisung) : null)),
    el('div', { className: 'reihe' }, knopf('Diese Werte übernehmen', () => {
      if (vb) Object.assign(vb, { vineWert: x.vineWert, vineUst: x.vineUst });
      if (pv) Object.assign(f, { pvEigenUst: x.pvEigenUst, pvEinspeisung: x.pvEinspeisung });
      speichere(); zeichne(); melde('Übernommen', 'Die Werte stehen jetzt bei Vine und Photovoltaik.');
    }, 'zwei'))) : null);
}

const ANGABE = { k: 'angabe', label: 'Der Betrag ist', typ: 'wahl', hilfe: 'Wähle „brutto“ auch, wenn auf der Rechnung gar keine Mehrwertsteuer steht.',
  optionen: [['', 'Bitte wählen'], ['netto', 'netto, 19 % dazurechnen'], ['brutto', 'brutto, so übernehmen']] };
/** Felder für Arbeitskosten mit laufend angezeigtem Bruttobetrag. */
function arbeitsFelder(w, hilfe, label = 'Arbeits- und Fahrtkosten') {
  const text = () => (w.betrag > 0 && w.angabe ? `Eingetragen werden ${euro(arbeitBrutto(w.betrag, w.angabe), 2)}.` : '');
  const summe = el('p', { className: 'leise', role: 'status' }, text()), neu = () => { summe.textContent = text(); };
  return el('div', { oninput: neu, onchange: neu }, feld(w, { k: 'betrag', label, typ: 'euro', hilfe: `${hilfe} Mehrere Posten zählst du mit Plus zusammen, z. B. 120 + 45,50.` }, neu), feld(w, ANGABE, neu), summe);
}
const belegFehler = (w, f) => (!w.datum ? 'Trage ein, wann du bezahlt hast.' : !w.datum.startsWith(f.jahr) ? `Der Beleg wurde nicht ${f.jahr} bezahlt. Es zählt das Jahr der Zahlung. Wähle oben das passende Steuerjahr oder ändere das Datum.`
  : !(w.betrag > 0) ? 'Trage einen Betrag ein.' : nurArbeitskosten(w.ziel) && !w.angabe ? 'Wähle aus, ob der Betrag netto oder brutto ist.' : '');
const belegTabelle = (f, liste) => el('table', {}, el('tbody', {}, liste.map((x) => el('tr', {},
  el('th', { scope: 'row' }, x.absender || x.datei || 'Rechnung', el('small', { className: 'leise' }, ` ${x.datum.split('-').reverse().join('.')} · ${x.titel}${x.netto ? ` · ${euro(x.netto, 2)} netto` : ''}`)), el('td', {}, euro(x.betrag, 2)),
  el('td', {}, knopf('Entfernen', () => { entferneBeleg(f, x.hash); delete f.dateien[x.kennung]; speichere(); zeichne(); }, 'zwei klein'))))));

let rechnung;
/** Rechnungen von Hand eintragen, ohne Datei. */
function rechnungen() {
  const f = fall(), w = rechnung ||= { ziel: 'fall|0|handwerker', absender: '', datum: '', betrag: 0, angabe: '' };
  const da = f.belege.filter((b) => b.buchungen.some((x) => ['handwerker', 'dienstleistungen'].includes(x.k)));
  return [el('section', { className: 'gruppe', id: 'rechnung' }, el('h2', {}, 'Rechnung eintragen'),
    el('p', { className: 'leise' }, 'Rechne Arbeitslohn, Anfahrt und Maschinenkosten zusammen, ohne Material. Was oben in der Summe schon steckt, trägst du hier nicht noch einmal ein.'),
    feld(w, { k: 'ziel', label: 'Art', typ: 'wahl', optionen: [['fall|0|handwerker', 'Handwerker, Schornsteinfeger'], ['fall|0|dienstleistungen', 'Putzhilfe, Gärtner und Ähnliches']] }),
    feld(w, { k: 'absender', label: 'Firma', typ: 'text' }), feld(w, { k: 'datum', label: 'Bezahlt am', typ: 'datum' }), arbeitsFelder(w, 'Betrag so, wie er auf der Rechnung steht.'),
    knopf('Rechnung hinzufügen', () => {
      const fehler = belegFehler(w, f);
      if (fehler) { melde('Noch nicht vollständig', fehler); return; }
      const { ziel, ...rest } = w;
      bucheBeleg(f, arbeitsBeleg({ ...rest, hash: crypto.randomUUID(), datei: '' }), ziel);
      rechnung = null; speichere(); zeichne();
    })),
  da.length ? el('section', { className: 'gruppe', id: 'rechnungsliste' }, el('h2', {}, `Rechnungen ${f.jahr}`), belegTabelle(f, da), el('p', { className: 'leise' }, 'Entfernen zieht den Betrag oben wieder ab.')) : null];
}

/** Übersicht: Was ist zusammengekommen und wirkt es überhaupt? */
function wkTabelle(i) {
  const f = fall(), x = f.personen[i], w = werbungskosten(x, PARAMETER[f.jahr], 1 + (f.verheiratet ? 1 : 0) + f.kinder.length);
  return el('section', { className: 'gruppe', id: `wk${i}` }, el('h2', {}, `Werbungskosten${rufname(x) ? ` ${rufname(x)}` : ''}`), el('table', {}, el('tbody', {},
    w.posten.map((e) => betragZeile(e.name, e.betrag)), betragZeile('Zusammen', w.gesamt, true), betragZeile('Pauschale, die das Finanzamt sowieso abzieht', w.pausch), betragZeile('Es zählt', w.abzug, true))),
  el('p', { className: 'leise' }, !x.brutto ? 'Werbungskosten wirken erst, wenn ein Bruttolohn eingetragen ist.' : w.ueberPauschale ? 'Du liegst über der Pauschale. Jeder weitere Euro zählt.' : `Bis zur Pauschale fehlen ${euro(w.pausch - w.imVergleich, 2)}. Weitere Belege wirken erst danach.`));
}

function wechselTabelle() {
  const f = fall(), w = wechsel(f, f.betriebe, grenzsteuer(f));
  const z = (a, b, s) => (b || s) && el('tr', { className: s ? 'summe' : '' }, el('th', { scope: 'row' }, a), el('td', {}, euro(b)));
  return el('section', { className: 'gruppe', id: 'wtab' }, el('h2', {}, `${w.zuKlein ? 'Regelbesteuerung → Kleinunternehmer' : 'Kleinunternehmer → Regelbesteuerung'} zum 1.1.${w.start}`), el('table', {}, el('tbody', {},
    z(`Umsatz ${f.jahr} ohne Vine-Produkte (Grenze 25.000 €)`, w.umsatz), w.vine ? z('Umsatz mit angesetzten Vine-Produkten', w.umsatzMitVine) : null,
    z(`Einmalig: Vorsteuer aus geplanten Käufen, nur bei Lieferung ${w.zuKlein ? f.jahr : `ab ${w.start}`}`, w.kaufVorsteuer),
    w.zuKlein ? z('Über die Restjahre: Rückzahlung von Vorsteuer, bis zu', -w.berichtigungSumme) : z('Über die Restjahre: Vorsteuer aus früheren Käufen, bis zu', w.berichtigungSumme),
    w.zuKlein ? z('Pro Jahr: entfallende Vorsteuer aus laufenden Kosten', -w.vorsteuerLaufend) : z('Pro Jahr: Vorsteuer aus laufenden Kosten', w.vorsteuerLaufend),
    w.zuKlein ? z('Pro Jahr: gesparte Umsatzsteuer bei gleichen Preisen', w.ustPrivat) : z('Pro Jahr: Umsatzsteuer, die du bei gleichen Preisen selbst trägst', -w.ustPrivat),
    w.vineUst ? z(w.zuKlein ? 'Pro Jahr: gesparte Umsatzsteuer auf Vine' : 'Pro Jahr: Umsatzsteuer auf Vine', w.zuKlein ? w.vineUst : -w.vineUst) : null,
    w.vineSteuer ? z(w.zuKlein ? 'Pro Jahr: mehr Einkommensteuer, weil dieser Abzug fehlt' : 'Pro Jahr: weniger Einkommensteuer durch diesen Abzug', w.zuKlein ? -w.vineSteuer : w.vineSteuer) : null,
    w.eigenUst ? z('Pro Jahr: gesparte Umsatzsteuer auf Eigenverbrauch', w.eigenUst) : null,
    w.mietVorsteuer ? z(w.zuKlein ? 'Pro Jahr: entfallende Vorsteuer aus der Anlagenmiete' : 'Pro Jahr: Vorsteuer aus der Anlagenmiete', w.zuKlein ? -w.mietVorsteuer : w.mietVorsteuer) : null,
    z('Pro Jahr unterm Strich', w.saldo, true), w.vineOffen ? z(w.zuKlein ? `Nur noch ${f.jahr}: mögliches Risiko durch Vine` : 'Pro Jahr: mögliches Risiko durch Vine', -w.vineRisiko) : null)),
  el('p', { className: 'leise' }, 'Bei Geschäftskunden, die selbst Vorsteuer abziehen, kommt die Umsatzsteuer auf deinen Preis obendrauf und kostet dich nichts.'));
}

// ---------- Auswertungen ----------
function seiteTipps() {
  const f = fall(), t = laufend.t.filter((x) => !f.ausgeblendet[x.id]), aus = laufend.t.filter((x) => f.ausgeblendet[x.id]);
  const gruppen = [['frist', `Bis zum 31. Dezember ${f.jahr}`], ['pruefen', 'Zuerst prüfen'], ['geld', 'Hier liegt noch Geld'], ['info', 'Gut zu wissen'], ['plan', 'Für die Zukunft'], ['egal', 'Das kannst du dir sparen']];
  return [el('h1', {}, 'Deine Tipps'),
    el('p', { className: 'leise' }, 'Jeder Betrag ist mit deinen Zahlen durchgerechnet. Die Beträge lassen sich nicht einfach addieren, weil sie sich gegenseitig beeinflussen. Trage nur ein, was du wirklich bezahlt hast.'),
    ...(laufend.t.length ? [] : [el('p', {}, 'Noch keine Tipps. Trage zuerst Lohn oder Selbstständigkeit ein.'), knopf('Zum Lohn', () => gehe('lohn'))]),
    ...gruppen.flatMap(([art, titel]) => { const l = t.filter((x) => x.art === art); return l.length ? [el('h2', {}, titel), ...l.map((x) => karte(x, true))] : []; }),
    aus.length ? el('details', { className: 'gruppe' }, el('summary', {}, `Ausgeblendet (${aus.length})`), aus.map((x) => karte(x, true))) : null];
}

function seiteErgebnis() {
  const { r } = laufend, f = fall();
  const tab = (zeilen) => el('table', {}, el('tbody', {}, zeilen.filter(Boolean).map(([a, b, s]) => el('tr', { className: s ? 'summe' : '' }, el('th', { scope: 'row' }, a), el('td', {}, euro(b, 2))))));
  const zeile = (a, b) => (Math.round(b * 100) ? [a, b] : null);
  if (laufend.leer) return [el('h1', {}, `Ergebnis ${f.jahr}`), el('p', {}, 'Hier fehlt noch euer Lohn. Eine Erstattung entsteht aus der Lohnsteuer, die der Arbeitgeber schon abgeführt hat. Solange weder Bruttolohn noch Lohnsteuer eingetragen sind, gibt es nichts zu erstatten.'), knopf('Zum Lohn', () => gehe('lohn'))];
  return [el('h1', {}, `Ergebnis ${f.jahr}`),
    el('p', { className: 'gross' }, euro(Math.abs(r.erstattung), 2)), el('p', {}, r.erstattung >= 0 ? 'bekommst du voraussichtlich zurück.' : 'musst du voraussichtlich nachzahlen.'),
    el('p', { className: 'leise' }, 'Unverbindliche Berechnung. Maßgeblich ist der Steuerbescheid des Finanzamts.'),
    ...r.bescheide.map((b, i) => el('section', { className: 'gruppe' },
      el('h2', {}, r.art === 'einzel' ? `Bescheid für ${rufname(f.personen[i]) || `Person ${i + 1}`}` : 'So kommt es zustande'),
      tab([...b.wk.map((w, j) => zeile(`Bruttoarbeitslohn${b.wk.length > 1 ? ` ${rufname(f.personen[j]) || `Person ${j + 1}`}` : ''}`, b.einkuenfte[j] + w.abzug)),
        ...b.wk.map((w) => zeile(w.ueberPauschale ? 'Werbungskosten' : 'Werbungskosten (Pauschale)', -w.abzug)),
        ...b.betriebe.flat().map((x) => [`${x.gewinn < 0 ? 'Verlust' : 'Gewinn'} ${x.name}`, x.gewinn]), zeile('Freibetrag für kleine Nebeneinkünfte', -b.haerte),
        b.guenstiger ? zeile('Kapitalerträge', b.kapital) : null, zeile('Entlastungsbetrag für Alleinerziehende', -b.alleinerziehend),
        zeile('Altersvorsorge', -b.vorsorge.alter), zeile('Übrige Versicherungen', -b.vorsorge.sonstige), zeile('Kirchensteuer, Spenden, Kinderbetreuung u. a.', -b.uebrigeSa),
        zeile('Riester-Beiträge', -(b.sonderausgaben - b.vorsorge.alter - b.vorsorge.sonstige - b.uebrigeSa)),
        zeile('Außergewöhnliche Belastungen', -b.belastungen), ['Zu versteuerndes Einkommen', b.zvE, true],
        zeile('Ersparnis durch Steuerermäßigungen', -(b.ermaessigung - b.ermaessigungVerfallen)),
        [b.mitFreibetrag ? 'Einkommensteuer (mit Kinderfreibetrag, zuzüglich Kindergeld)' : 'Einkommensteuer', b.est], zeile('Solidaritätszuschlag', b.soli), zeile('Kirchensteuer', b.kirchensteuer), zeile('Steuer auf Kapitalerträge', b.kapitalSteuer),
        ['Bereits gezahlt', -b.gezahlt], [b.erstattung >= 0 ? 'Erstattung' : 'Nachzahlung', Math.abs(b.erstattung), true]]))),
    r.bescheide.some((b) => b.gewerbesteuer) ? el('p', {}, `Zusätzlich fallen ${euro(r.bescheide.reduce((s, b) => s + b.gewerbesteuer, 0))} Gewerbesteuer an, zahlbar an die Gemeinde.`) : null,
    window.lotse ? knopf('Als PDF speichern', () => exportiere(() => window.lotse.pdf('ergebnis', f.jahr)), 'zwei') : null];
}

function seiteElster() {
  const f = fall(), blaetter = elsterListe(f, laufend.r);
  const wert = (z) => (typeof z.wert === 'number' ? (z.zahl ? String(z.wert).replace('.', ',') : zeige(z.wert, 'euro', false)) : z.wert);
  return [el('h1', {}, 'An ELSTER übertragen'),
    el('p', {}, 'Öffne Mein ELSTER, starte die Einkommensteuererklärung und übernimm die Bescheinigungen des Finanzamts. Felder mit „Datenabruf“ sind dann meist schon ausgefüllt und müssen nur verglichen werden. Den Rest kopierst du von hier und hakst ihn ab.'),
    el('p', { className: 'leise' }, 'Steuerlotse sendet nichts selbst. Abgegeben ist deine Erklärung erst, wenn du sie in Mein ELSTER abschickst.'),
    el('div', { className: 'reihe' }, knopf('Mein ELSTER öffnen', () => window.open('https://www.elster.de/eportal/start')),
      window.lotse ? knopf('Liste als PDF', () => exportiere(() => window.lotse.pdf('elster', f.jahr)), 'zwei') : null),
    ...(blaetter.length ? [] : [el('p', {}, 'Es gibt noch nichts zu übertragen.')]),
    ...blaetter.map((b) => el('section', { className: 'gruppe elster' }, el('h2', {}, b.titel), b.hinweis ? el('p', { className: 'leise' }, b.hinweis) : null,
      el('table', {}, el('tbody', {}, b.zeilen.map((z) => {
        const w = wert(z), merk = `${z.id}=${w}`; // geänderter Wert gilt wieder als offen
        const tr = el('tr', { className: f.erledigt[merk] ? 'fertig' : '' });
        tr.append(el('td', {}, el('input', { type: 'checkbox', checked: !!f.erledigt[merk], 'aria-label': `${z.name} übertragen`, onchange: (e) => { if (e.target.checked) f.erledigt[merk] = true; else delete f.erledigt[merk]; tr.className = e.target.checked ? 'fertig' : ''; speichere(); } })),
          el('th', { scope: 'row' }, z.name, z.abruf ? el('span', { className: 'marker' }, 'Datenabruf') : null), el('td', {}, w),
          el('td', {}, knopf('Kopieren', async (e) => { const b2 = e.currentTarget; await navigator.clipboard.writeText(w); b2.textContent = 'Kopiert'; setTimeout(() => { b2.textContent = 'Kopieren'; }, 1200); }, 'zwei klein')));
        return tr;
      })))))];
}

// ---------- PDF einlesen ----------
let einlesung; // { status } oder { ergebnis, aus: Set abgewählter Einträge }
async function einlesen(datei, quelle) {
  const status = (t) => { einlesung = { status: t }; if (seite === 'daten') zeichne(); };
  status('Das PDF wird gelesen …');
  try {
    const ergebnis = liesProtokoll(await liesPdf(datei, (i, n) => status(`Seite ${i} von ${n} gelesen …`)));
    if (!JAHRE.includes(ergebnis.jahr)) throw new Error(ergebnis.jahr ? `Das Steuerjahr ${ergebnis.jahr} kennt dieses Programm nicht.` : 'Das Steuerjahr ließ sich nicht erkennen.');
    einlesung = { ergebnis, aus: new Set(), quelle };
  } catch (e) { einlesung = null; melde('PDF nicht eingelesen', klar(e)); }
  if (seite === 'daten') zeichne();
}

function uebernimmImport(folgejahr) {
  const { ergebnis: r, aus, quelle, nachname } = einlesung;
  // Ohne Berichtigung bleibt das Feld leer, damit kein falscher Name in die Erklärung gerät.
  if (r.defekterName) r.eintraege.forEach((e) => { if (e.k === 'nachname' && e.wert === r.defekterName) e.wert = (nachname || '').trim(); });
  const f = daten.faelle[r.jahr] || neuerFall(r.jahr), j = r.jahr + 1;
  daten.faelle[r.jahr] = uebernimmEintraege(f, r.eintraege.filter((e) => !aus.has(e)), r.eintraege);
  if (quelle) f.dateien[kennung(quelle)] = 'Steuererklärung';
  if (folgejahr) daten.faelle[j] = daten.faelle[j] ? ergaenze(daten.faelle[j], f) : uebernimm(f, j);
  daten.jahr = folgejahr ? j : r.jahr; einlesung = null; speichere(); gehe(folgejahr ? 'person' : 'ergebnis');
}

function einleseBereich() {
  if (einlesung?.status) return el('section', { className: 'gruppe' }, el('h2', {}, 'Steuererklärung aus PDF einlesen'), el('p', { role: 'status' }, einlesung.status));
  if (!einlesung) {
    return el('section', { className: 'gruppe' }, el('h2', {}, 'Steuererklärung aus PDF einlesen'),
      el('p', {}, 'Wähle das ELSTER-Übertragungsprotokoll deiner Einkommensteuererklärung, zum Beispiel aus Taxman. Das Lesen dauert bis zu einer Minute und läuft nur auf diesem PC. Du prüfst alle Werte, bevor sie übernommen werden.'),
      el('input', { type: 'file', accept: '.pdf', 'aria-label': 'PDF auswählen', onchange: (e) => e.target.files[0] && einlesen(e.target.files[0]) }));
  }
  const { ergebnis: r, aus } = einlesung, alt = daten.faelle[r.jahr] || neuerFall(r.jahr);
  const def = (e) => SEITEN.flatMap((s) => s.gruppen).filter((g) => g.fuer === (e.fuer === 'vine' ? 'betrieb' : e.fuer)).flatMap((g) => g.felder).find((d) => d.k === e.k);
  const text = (e, v) => { const d = def(e); return v == null || v === '' || v === 0 ? '–' : typeof v === 'boolean' ? (v ? 'ja' : 'nein') : d.typ === 'datum' ? v.split('-').reverse().join('.') : d.typ === 'euro' ? euro(v, 2) : String(v); };
  const name = (e) => rufname({ name: r.eintraege.find((x) => x.fuer === e.fuer && x.nr === e.nr && x.k === 'name')?.wert });
  const gruppen = new Map();
  for (const e of r.eintraege) {
    const g = { fall: 'Allgemein', person: name(e) || `Person ${e.nr + 1}`, kind: `Kind: ${name(e) || e.nr + 1}`, vine: 'Amazon Vine' }[e.fuer];
    gruppen.set(g, [...(gruppen.get(g) || []), e]);
  }
  return el('section', { className: 'gruppe', id: 'vorschau' }, el('h2', {}, `Erkannt: Steuererklärung ${r.jahr}`),
    el('p', {}, `Vergleiche die Werte mit deinem PDF. Entferne das Häkchen bei allem, was nicht übernommen werden soll. Angehakte Werte ersetzen deine Eingaben für ${r.jahr}.`),
    ...r.hinweise.map((h) => el('p', { className: 'hinweis' }, h)),
    r.defekterName ? el('div', { className: 'feld' }, el('label', { htmlFor: 'nachname' }, 'Nachname', el('small', {}, `Im PDF steht er fehlerhaft als „${r.defekterName}“. Schreib ihn hier richtig, dann stimmt er bei allen.`)),
      el('input', { id: 'nachname', value: einlesung.nachname || '', oninput: (x) => { einlesung.nachname = x.target.value; } })) : null,
    ...[...gruppen].flatMap(([g, l]) => [el('h3', {}, g), el('table', { className: 'elster' }, el('tbody', {}, l.map((e) => {
      const vorher = text(e, bisher(alt, e, r.eintraege)), neu = text(e, e.wert), label = def(e).label;
      return el('tr', {}, el('td', {}, el('input', { type: 'checkbox', checked: !aus.has(e), 'aria-label': `${label} übernehmen`, onchange: (x) => { if (x.target.checked) aus.delete(e); else aus.add(e); } })),
        el('th', { scope: 'row' }, label, vorher !== '–' && vorher !== neu ? el('small', { className: 'leise' }, ` bisher ${vorher}`) : null), el('td', {}, neu));
    })))]),
    r.rest.length ? el('div', {}, el('h3', {}, 'Nicht übernommen'), el('p', { className: 'leise' }, 'Dafür gibt es kein passendes Feld. Prüfe, ob du etwas davon selbst eintragen willst.'),
      el('table', {}, el('tbody', {}, r.rest.map((x) => el('tr', {}, el('th', { scope: 'row' }, `${x.wo}: ${x.label}`), el('td', {}, x.wert)))))) : null,
    el('div', { className: 'reihe' }, knopf(`In ${r.jahr} übernehmen`, () => uebernimmImport(false)),
      JAHRE.includes(r.jahr + 1) ? knopf(`Übernehmen und ${r.jahr + 1} vorbereiten`, () => uebernimmImport(true), 'zwei') : null, knopf('Verwerfen', () => { einlesung = null; zeichne(); }, 'zwei')));
}

// ---------- Belege und Arbeitsordner ----------
const klar = (e) => String(e?.message || e || 'Unbekannter Fehler.').replace(/^.*?Error: /, '');
async function exportiere(tun) {
  try { const ort = await tun(); if (ort) melde('Gespeichert', ort); } catch (e) { melde('Nicht gespeichert', klar(e)); }
}
let ordner; // { pfad, dateien, fehler } laut Hauptprozess, null = keiner gewählt
let beleg; // { datei, status } oder { datei, art, … } zur Prüfung
async function ladeOrdner() {
  if (!window.lotse) return;
  try { ordner = await window.lotse.ordnerListe(); } catch (e) { ordner = { pfad: '', dateien: [], fehler: klar(e) }; }
  if (seite === 'belege') zeichne();
}
const kennung = (d) => `${d.pfad}|${d.groesse}`;
/** In welchem Jahr und als was wurde die Datei übernommen? */
const stand = (d) => { for (const [j, f] of Object.entries(daten.faelle)) if (f.dateien[kennung(d)]) return `${f.dateien[kennung(d)]} (${j})`; return ''; };

async function pruefeDatei(d) {
  const lauf = { datei: d, status: 'Die Datei wird gelesen …' }, zeigen = (x) => { if (beleg !== lauf) return false; Object.assign(lauf, x); if (seite === 'belege') zeichne(); return true; };
  beleg = lauf; zeichne(); $('inhalt').scrollTop = 0;
  try {
    const bytes = await window.lotse.ordnerLesen(d.pfad), hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((x) => x.toString(16).padStart(2, '0')).join('');
    if (/\.xlsx$/i.test(d.pfad)) {
      const v = liesVine(await liesXlsx(bytes));
      if (!v) throw new Error('Das ist keine Vine-Tabelle von Amazon. Andere Excel-Dateien kann das Programm nicht auswerten.');
      if (!JAHRE.includes(v.jahr)) throw new Error(`Die Tabelle gehört zum Jahr ${v.jahr}. Das Programm kennt nur ${JAHRE.join(' und ')}.`);
      const alt = daten.faelle[v.jahr]?.betriebe.find((b) => b.art === 'vine')?.vineAnteil;
      zeigen({ status: '', art: 'vine', vine: v, anteil: v.anteil ?? alt ?? 100 });
      return;
    }
    const blob = new Blob([bytes]), pdf = /\.pdf$/i.test(d.pfad);
    const zeilen = (pdf ? await liesPdf(blob, (i, n) => zeigen({ status: `Seite ${i} von ${n} gelesen …` }), true) : await liesFoto(blob)).map((z) => `${z.links} ${z.rechts}`.trim()).filter(Boolean);
    if (pdf && zeilen.some((z) => /Hauptvordruck ESt/.test(z))) { if (beleg === lauf) { beleg = null; gehe('daten'); einlesen(blob, d); } return; }
    const ust = liesVoranmeldung(zeilen);
    if (ust?.fehler) throw new Error(ust.fehler);
    if (ust && !JAHRE.includes(ust.jahr)) throw new Error(`Die Voranmeldung gehört zum Jahr ${ust.jahr}. Das Programm kennt nur ${JAHRE.join(' und ')}.`);
    if (ust) { zeigen({ status: '', art: 'ust', ust }); return; }
    const f = fall(), r = liesRechnung(zeilen, String(f.jahr)), z = passendesZiel(f, r.rubrik);
    const nurArbeit = ['handwerker', 'dienstleistungen'].includes(r.rubrik);
    zeigen({ status: '', art: 'rechnung', arbeit: r.arbeit, w: { hash, datei: d.pfad, absender: r.absender, datum: r.datum, betrag: nurArbeit && r.arbeit ? r.arbeit : r.betrag, angabe: r.arbeit ? r.angabe : r.ust ? 'brutto' : '', ust: r.ust, ziel: z } });
  } catch (e) { if (beleg === lauf) { beleg = null; if (seite === 'belege') zeichne(); melde('Datei nicht eingelesen', klar(e)); } }
}

function belegPruefen() {
  const b = beleg, f = fall(), weg = knopf('Abbrechen', () => { beleg = null; zeichne(); }, 'zwei');
  const fertig = (x, text) => { x.dateien[kennung(b.datei)] = text; daten.jahr = x.jahr; beleg = null; speichere(); zeichne(); };
  const von = (j) => (daten.faelle[j] ||= neuerFall(j));
  const kopf = [el('h2', {}, b.datei.pfad)];
  if (b.status) return el('section', { className: 'gruppe', id: 'beleg' }, kopf, el('p', { role: 'status' }, b.status), el('div', { className: 'reihe' }, weg));
  if (b.art === 'vine') {
    const j = b.vine.jahr, posten = { ...daten.faelle[j]?.vinePosten, ...b.vine.posten }, q = vineQuartale(posten, j), n = Object.keys(b.vine.posten).length;
    return el('section', { className: 'gruppe', id: 'beleg' }, kopf, el('p', {}, `Vine-Tabelle ${j} mit ${n} Einträgen. Schon eingelesene Bestellungen zählen nicht doppelt. Der Tag des Versands bestimmt das Quartal.`),
      b.vine.unklar ? el('p', { className: 'hinweis' }, `${b.vine.unklar} Zeilen waren nicht lesbar und fehlen in der Summe.`) : null,
      el('table', {}, el('tbody', {}, q.map((x, i) => betragZeile(`${i + 1}. Quartal, Amazon-Wert`, x)), betragZeile(`Zusammen ${j}`, q.reduce((s, x) => s + x, 0), true))),
      feld(b, { k: 'anteil', label: 'Davon steuerlich angesetzt (%)', typ: 'zahl', hilfe: b.vine.anteil ? 'Aus der Formel in deiner Tabelle.' : '100, wenn du keinen Abschlag machst.' }, zeichne),
      el('p', { className: 'leise' }, `Ersetzt für ${j} die Vine-Werte in den Quartalen und bei „Selbstständigkeit und Vine“.`),
      el('div', { className: 'reihe' }, knopf('Übernehmen', () => { if (!(b.anteil > 0 && b.anteil <= 100)) { melde('Prozentsatz prüfen', 'Trage einen Wert zwischen 1 und 100 ein.'); return; } fertig(uebernimmVine(von(j), b.vine, b.anteil), 'Vine-Tabelle'); }), weg));
  }
  if (b.art === 'ust') {
    const u = b.ust;
    return el('section', { className: 'gruppe', id: 'beleg' }, kopf, el('p', {}, `Umsatzsteuer-Voranmeldung ${u.quartal}. Quartal ${u.jahr}`),
      el('table', {}, el('tbody', {}, betragZeile('Kennzahl 81: Umsätze zu 19 %', u.umsatz), betragZeile('Kennzahl 66: Vorsteuer', u.vorsteuer), betragZeile('Kennzahl 83: Vorauszahlung', u.zahllast, true))),
      el('div', { className: 'reihe' }, knopf('Als abgegeben übernehmen', () => fertig(uebernimmVoranmeldung(von(u.jahr), u), `Voranmeldung ${u.quartal}. Quartal`)), weg));
  }
  const w = b.w, liste = [['', 'Bitte wählen'], ...ziele(f).map((z) => [z.id, z.titel]), ['ablage', 'Nur ablegen, nichts eintragen']];
  const nurArbeit = nurArbeitskosten(w.ziel), betrieb = w.ziel.startsWith('betrieb') && f.ustStatus === 'regel';
  return el('section', { className: 'gruppe', id: 'beleg' }, kopf, el('p', {}, 'Prüfe die erkannten Angaben mit deinem Beleg. Die Erkennung kann danebenliegen.'),
    feld(w, { k: 'ziel', label: 'Eintragen bei', typ: 'wahl', optionen: liste }, zeichne),
    feld(w, { k: 'absender', label: 'Absender', typ: 'text' }, zeichne), feld(w, { k: 'datum', label: 'Bezahlt am', typ: 'datum', hilfe: 'Vorgeschlagen ist das Rechnungsdatum. Entscheidend ist, wann du bezahlt hast.' }, zeichne),
    !w.ziel ? arbeitsFelder(w, 'Wähle zuerst oben aus, wofür die Rechnung ist. Bei Handwerkern zählen nur Arbeits- und Fahrtkosten.', 'Betrag')
      : nurArbeit ? arbeitsFelder(w, b.arbeit ? 'Auf der Rechnung ausgewiesener Arbeitsanteil. Material zählt nicht.' : 'Auf der Rechnung war kein Arbeitsanteil erkennbar. Trage ihn ohne Material ein.')
      : feld(w, { k: 'betrag', label: 'Betrag, brutto', typ: 'euro', hilfe: w.ziel.startsWith('person') ? 'Nur der berufliche Anteil. Einzelstücke über 800 € netto werden meist über mehrere Jahre verteilt.' : '' }, zeichne),
    betrieb ? feld(w, { k: 'ust', label: 'Darin enthaltene Umsatzsteuer', typ: 'euro', hilfe: 'Wird als Vorsteuer eingetragen, der Rest als Ausgabe. Für die Voranmeldung trägst du sie selbst beim Quartal ein.' }, zeichne) : null,
    el('div', { className: 'reihe' }, knopf(`In ${f.jahr} übernehmen`, () => {
      const fehler = !w.ziel ? 'Wähle aus, wo der Beleg eingetragen werden soll.' : w.ziel === 'ablage' ? (w.datum ? '' : 'Trage ein, wann du bezahlt hast.')
        : belegFehler(w, f) || (betrieb && w.ust > w.betrag ? 'Die Umsatzsteuer ist höher als der Betrag.' : '');
      if (fehler) { melde('Noch nicht vollständig', fehler); return; }
      const { ziel, angabe, ...rest } = w;
      try { bucheBeleg(f, { ...(nurArbeit ? arbeitsBeleg({ ...rest, angabe }) : rest), kennung: kennung(b.datei) }, ziel); } catch (e) { melde('Nicht übernommen', e.message); return; }
      fertig(f, f.belege.at(-1).titel);
    }), weg));
}

function seiteBelege() {
  const f = fall(), teile = [el('h1', {}, 'Belege und Arbeitsordner')];
  if (!window.lotse) return [...teile, el('p', {}, 'Den Arbeitsordner gibt es nur im installierten Programm.')];
  const waehle = async () => { try { if (await window.lotse.ordnerWaehlen()) { beleg = null; await ladeOrdner(); } } catch (e) { melde('Ordner nicht gespeichert', klar(e)); } };
  if (!ordner) return [...teile, el('p', {}, 'Wähle einen Ordner, in dem du Rechnungen und Nachweise sammelst. Das Programm liest dort Vine-Tabellen, ELSTER-Protokolle, PDF-Rechnungen und Fotos. Exporte landen im Unterordner „Export“.'),
    el('p', { className: 'leise' }, 'Deine Dateien werden nur gelesen, nie verändert oder gelöscht. Alles bleibt auf diesem PC.'), knopf('Ordner auswählen', waehle)];
  if (beleg) return [...teile, belegPruefen()];
  const neu = ordner.dateien.filter((d) => !stand(d)), alt = ordner.dateien.filter(stand);
  const zeile = (d) => el('tr', {}, el('th', { scope: 'row' }, d.pfad, stand(d) ? el('small', { className: 'leise' }, ` ${stand(d)}`) : null), el('td', {}, knopf(stand(d) ? 'Erneut prüfen' : 'Prüfen', () => pruefeDatei(d), 'zwei klein')));
  return [...teile, el('p', {}, ordner.pfad),
    el('div', { className: 'reihe' }, knopf('Ordner öffnen', () => window.lotse.ordnerOeffnen().catch((e) => melde('Ordner nicht geöffnet', klar(e))), 'zwei'), knopf('Neu einlesen', ladeOrdner, 'zwei'), knopf('Anderen Ordner auswählen', waehle, 'zwei')),
    ordner.fehler ? el('p', { className: 'hinweis' }, ordner.fehler) : null, ordner.mehr ? el('p', { className: 'hinweis' }, 'Der Ordner enthält sehr viele Dateien. Angezeigt werden die ersten 1.000.') : null,
    ordner.fehler ? null : el('section', { className: 'gruppe', id: 'neu' }, el('h2', {}, `Neue Dateien (${neu.length})`), neu.length ? el('table', {}, el('tbody', {}, neu.map(zeile))) : el('p', { className: 'leise' }, 'Nichts Neues. Unterstützt werden PDF, Excel (Vine-Tabelle), JPG und PNG.')),
    alt.length ? el('details', { className: 'gruppe' }, el('summary', {}, `Schon übernommen (${alt.length})`), el('table', {}, el('tbody', {}, alt.map(zeile)))) : null,
    f.belege.length ? el('section', { className: 'gruppe', id: 'belegliste' }, el('h2', {}, `Belege ${f.jahr}`), belegTabelle(f, f.belege),
    el('p', { className: 'leise' }, 'Entfernen zieht den Betrag wieder ab. Die Datei im Ordner bleibt erhalten.'),
    el('div', { className: 'reihe' }, knopf('Belegliste für Excel speichern', () => exportiere(() => window.lotse.belegliste(belegListe(f), f.jahr)), 'zwei'))) : null];
}

function seiteDaten() {
  const frage = (titel, text, zweimal, tun) => {
    const d = $('dialog'), a = el('input', { type: 'password', id: 'pw1', required: true, minLength: zweimal ? 10 : 1 }), b = el('input', { type: 'password', id: 'pw2' });
    const fehler = el('p', { role: 'alert' });
    d.replaceChildren(el('form', { onsubmit: async (e) => {
      e.preventDefault();
      if (zweimal && a.value !== b.value) { fehler.textContent = 'Die Passwörter stimmen nicht überein.'; return; }
      try { const ok = await tun(a.value); d.close(); if (ok) melde(titel, ok); } catch (x) { fehler.textContent = x.message.replace(/^.*Error: /, ''); }
    } }, el('h2', {}, titel), el('p', {}, text), el('label', { htmlFor: 'pw1' }, 'Passwort'), a, zweimal ? [el('label', { htmlFor: 'pw2' }, 'Passwort wiederholen'), b] : null, fehler,
    el('div', { className: 'reihe' }, el('button', { type: 'submit', className: 'knopf' }, 'Weiter'), knopf('Abbrechen', () => d.close(), 'zwei'))));
    d.showModal();
  };
  const f = fall(), andere = JAHRE.filter((j) => j !== f.jahr && daten.faelle[j]);
  return [el('h1', {}, 'Datensicherung'),
    el('p', {}, 'Deine Eingaben bleiben auf diesem PC. Sie werden automatisch gespeichert und mit deinem Windows-Konto verschlüsselt. Für einen anderen PC brauchst du eine Sicherung.'),
    window.lotse ? el('div', { className: 'reihe' },
      knopf('Sicherung erstellen', () => frage('Sicherung erstellen', 'Mindestens 10 Zeichen. Ohne das Passwort lässt sich die Datei nicht mehr öffnen.', true, async (p) => { const ort = await window.lotse.sichern(daten, p); return ort && `Die Sicherung liegt hier: ${ort}`; })),
      knopf('Sicherung einlesen', () => frage('Sicherung einlesen', 'Das ersetzt alle Eingaben in diesem Programm.', false, async (p) => {
        const neu = await window.lotse.wiederherstellen(p);
        if (!neu) return '';
        uebernehmeDaten(neu); await schreibe(); zeichne();
        return 'Deine Daten sind wieder da.';
      }), 'zwei')) : el('p', {}, 'Sicherungen gibt es nur im installierten Programm.'),
    einleseBereich(),
    andere.length ? el('section', { className: 'gruppe' }, el('h2', {}, 'Stammdaten übernehmen'), el('p', {}, `Namen, Anschrift, Kinder, Arbeitsweg und ähnliche Angaben aus einem anderen Jahr. „Ergänzen“ füllt nur leere Felder in ${f.jahr}. „Alles ersetzen“ löscht vorher deine Eingaben für ${f.jahr}.`),
      andere.map((j) => knopf(`Aus ${j} ergänzen`, () => { ergaenze(f, daten.faelle[j]); speichere(); gehe('person'); })), ' ',
      andere.map((j) => knopf(`Alles aus ${j} ersetzen`, () => { const d = $('dialog'); d.replaceChildren(el('h2', {}, `Eingaben für ${f.jahr} ersetzen?`), el('p', {}, 'Das lässt sich nicht rückgängig machen.'), el('div', { className: 'reihe' }, knopf('Ersetzen', () => { daten.faelle[f.jahr] = uebernimm(daten.faelle[j], f.jahr); speichere(); d.close(); gehe('person'); }), knopf('Abbrechen', () => d.close(), 'zwei'))); d.showModal(); }, 'zwei'))) : null];
}

// ---------- Ablauf ----------
function zeichne() {
  // Fokus nach dem Neuzeichnen erhalten: gleiche Position im Formular
  const m = $('inhalt'), aktiv = m.contains(document.activeElement) ? [...m.querySelectorAll('input,select,button')].indexOf(document.activeElement) : -1;
  nr = 0;
  aktualisiere();
  const s = SEITEN.find((x) => x.id === seite);
  const teile = s ? formular(s) : { tipps: seiteTipps, ergebnis: seiteErgebnis, elster: seiteElster, daten: seiteDaten, belege: seiteBelege }[seite]();
  m.replaceChildren(...teile.filter(Boolean));
  if (aktiv >= 0) m.querySelectorAll('input,select,button')[aktiv]?.focus();
}
function gehe(id) { seite = id; if (id === 'belege') ladeOrdner(); zeichne(); $('inhalt').scrollTop = 0; $('inhalt').focus(); }

function uebernehmeDaten(d) {
  const faelle = {};
  for (const j of JAHRE) if (d?.faelle?.[j]) faelle[j] = vervollstaendige({ ...d.faelle[j], jahr: j });
  if (!Object.keys(faelle).length) throw new Error('Die Datei enthält keine passenden Steuerdaten.');
  daten = { jahr: faelle[d.jahr] ? d.jahr : Number(Object.keys(faelle)[0]), faelle };
}

$('jahr').addEventListener('change', (e) => {
  const j = Number(e.target.value), alt = fall();
  if (!daten.faelle[j]) daten.faelle[j] = uebernimm(alt, j);
  daten.jahr = j; speichere(); zeichne();
});

let ladefehler;
try {
  const { daten: d, fehler } = window.lotse ? await window.lotse.laden() : {};
  if (d) uebernehmeDaten(d);
  ladefehler = fehler;
  geladen = true;
} catch (e) { ladefehler = `${e.message} Es wird nichts gespeichert, damit deine vorhandene Datei erhalten bleibt.`; }
zeichne();
if (ladefehler) melde('Daten konnten nicht geladen werden', ladefehler);
