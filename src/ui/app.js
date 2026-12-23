import { JAHRE } from '../kern/parameter.js';
import { rechne } from '../kern/rechner.js';
import { tipps, grenzsteuer, euro, erwarteteTage } from '../kern/tipps.js';
import { elsterListe } from '../kern/elster.js';
import { wechsel } from '../kern/betrieb.js';
import { SEITEN, ANLAGE, neuerFall, neuesKind, neuerBetrieb, neueAnlage, uebernimm, vervollstaendige } from '../kern/felder.js';
import { umsatzsteuer, abgabe } from '../kern/umsatzsteuer.js';
import { liesProtokoll, uebernimmEintraege, bisher } from '../kern/einlesen.js';
import { liesPdf } from './pdfleser.js';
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

const ENDE = [{ id: 'tipps', titel: 'Alle Tipps' }, { id: 'ergebnis', titel: 'Ergebnis' }, { id: 'elster', titel: 'An ELSTER übertragen' }, { id: 'daten', titel: 'Datensicherung und Import' }];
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
  laufend = { r: rechne(f), t: tipps(f) };
  const leer = !f.personen.slice(0, f.verheiratet ? 2 : 1).some((x) => x.brutto) && !laufend.r.bescheide.some((b) => b.betriebe.flat().some((x) => x.einnahmen));
  const e = laufend.r.erstattung;
  $('stand').replaceChildren(...(leer ? [el('small', {}, 'Trage Lohn oder Selbstständigkeit ein, dann siehst du hier dein Ergebnis.')]
    : [el('small', {}, e >= 0 ? 'Voraussichtliche Erstattung' : 'Voraussichtliche Nachzahlung'), euro(Math.abs(e))]));
  const offen = laufend.t.filter((t) => ['frist', 'geld', 'pruefen'].includes(t.art) && !f.ausgeblendet[t.id]);
  const punkt = (s) => el('button', { type: 'button', 'aria-current': s.id === seite ? 'page' : null, onclick: () => gehe(s.id) }, s.titel,
    s.id === 'tipps' && offen.length ? el('span', {}, String(offen.length)) : null);
  $('nav').replaceChildren(...SEITEN.map(punkt), el('hr'), ...ENDE.map(punkt));
  $('jahr').replaceChildren(...JAHRE.map((j) => el('option', { value: j, selected: j === daten.jahr }, String(j))));
  const hier = SEITEN.some((s) => s.id === seite) ? laufend.t.filter((t) => t.seite === seite && !f.ausgeblendet[t.id]) : [];
  $('wtab')?.replaceWith(wechselTabelle());
  f.quartale.forEach((_, i) => $(`ustq${i}`)?.replaceWith(quartalTabelle(i)));
  $('ustjahr')?.replaceWith(ustJahr());
  $('rand').replaceChildren(...(SEITEN.some((s) => s.id === seite) ? [el('h2', {}, 'Für dich'),
    ...(hier.length ? hier.map((t) => karte(t, false)) : [el('p', { className: 'leise' }, leer ? 'Tipps erscheinen, sobald Lohn oder Selbstständigkeit eingetragen sind.' : 'Hier ist gerade nichts zu holen.')])] : []));
}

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
function feld(o, d, neu) {
  const id = `f${nr++}`, f = fall();
  const zeile = el('div', { className: 'feld' });
  const hilfe = d.hilfe ? el('small', { id: `${id}h` }, d.hilfe) : null;
  const setze = (v) => { o[d.k] = v; speichere(); if (d.typ === 'ja' || d.typ === 'wahl') neu(); else aktualisiere(); };
  const gem = { id, 'aria-describedby': d.hilfe ? `${id}h` : null };
  let ein;
  if (d.typ === 'ja') ein = el('input', { ...gem, type: 'checkbox', checked: o[d.k], onchange: (e) => setze(e.target.checked) });
  else if (d.typ === 'wahl') ein = el('select', { ...gem, onchange: (e) => setze(e.target.value) }, d.optionen.map(([w, t]) => el('option', { value: w, selected: String(o[d.k]) === w }, t)));
  else if (d.typ === 'text') ein = el('input', { ...gem, type: 'text', value: o[d.k], oninput: (e) => setze(e.target.value) });
  else if (d.typ === 'datum') ein = el('input', { ...gem, type: 'date', value: o[d.k], max: `${f.jahr}-12-31`, onchange: (e) => setze(e.target.value) });
  else {
    const fehler = el('span', { className: 'fehler', role: 'alert' });
    ein = el('input', { ...gem, type: 'text', inputMode: 'decimal', autocomplete: 'off', value: d.k === 'geburtsjahr' ? o[d.k] || '' : zeige(o[d.k], d.typ),
      oninput: (e) => {
        const v = zahl(e.target.value);
        e.target.setAttribute('aria-invalid', String(v === null));
        fehler.textContent = v === null ? 'Bitte eine Zahl eingeben, zum Beispiel 1.234,56. Der bisherige Wert bleibt gespeichert.' : '';
        if (fehler.textContent) zeile.append(fehler); else { fehler.remove(); setze(v); }
      },
      onblur: (e) => { if (zahl(e.target.value) !== null && d.k !== 'geburtsjahr') e.target.value = zeige(o[d.k], d.typ); } });
  }
  zeile.append(el('label', { htmlFor: id }, d.label + (d.typ === 'euro' ? ' (€)' : ''), hilfe), ein);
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
      const name = f.verheiratet ? x.name || (i ? 'Person 2' : 'Du') : '';
      const extra = g.titel === 'Arbeitstage' ? el('p', { className: 'leise' }, `Aus Wochentagen, Urlaub und Fehltagen ergeben sich rund ${erwarteteTage(x)} Arbeitstage.`) : null;
      teile.push(block([name, g.titel].filter(Boolean).join(': '), g.zu, x, g.felder, extra));
    });
    else if (g.fuer === 'betrieb') {
      f.betriebe.forEach((x, i) => {
        const weg = knopf('Eintrag entfernen', () => { f.betriebe.splice(i, 1); f.ausgeblendet = {}; speichere(); zeichne(); }, 'zwei');
        const anlagen = x.art === 'vineSo' ? el('div', { className: 'reihe' }, weg) : el('div', {}, el('h3', {}, 'Anschaffungen'), el('p', { className: 'leise' }, 'Geräte, Möbel und Computer, auch aus Vorjahren. Bis 800 € netto zählen sie sofort voll.'),
          x.anlagen.map((a, j) => el('fieldset', {}, el('legend', {}, a.name || `Anschaffung ${j + 1}`), ANLAGE.filter((d) => !d.wenn || d.wenn(a, f)).map((d) => feld(a, d, zeichne)),
            knopf('Anschaffung entfernen', () => { x.anlagen.splice(j, 1); speichere(); zeichne(); }, 'zwei klein'))),
          el('div', { className: 'reihe' }, knopf('Anschaffung hinzufügen', () => { x.anlagen.push({ ...neueAnlage(), vorsteuer: f.ustStatus === 'regel' }); speichere(); zeichne(); }, 'zwei'),
            weg));
        teile.push(block(x.name || `Tätigkeit ${i + 1}`, false, x, g.felder, anlagen));
      });
      const neu = (art, name) => () => { f.betriebe.push({ ...neuerBetrieb(), art, name }); speichere(); zeichne(); };
      teile.push(el('div', { className: 'reihe' }, knopf('Tätigkeit hinzufügen', neu('frei', '')), knopf('Amazon Vine hinzufügen', neu('vine', 'Amazon Vine'), 'zwei')));
    } else {
      f.kinder.forEach((k, i) => teile.push(block(k.name || `Kind ${i + 1}`, false, k, g.felder,
        knopf('Kind entfernen', () => { f.kinder.splice(i, 1); f.ausgeblendet = {}; speichere(); zeichne(); }, 'zwei klein'))));
      if (!f.kinder.length) teile.push(el('p', {}, 'Noch kein Kind eingetragen.'));
      teile.push(knopf('Kind hinzufügen', () => { f.kinder.push(neuesKind()); speichere(); zeichne(); }));
    }
  }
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
  const vb = f.betriebe.find((b) => b.art === 'vine' || b.art === 'vineSo'), x = u.uebernahme, pv = +f.pvKwp > 0;
  return el('section', { className: 'gruppe', id: 'ustjahr' }, el('h2', {}, `Umsatzsteuererklärung ${f.jahr}`),
    u.offen ? el('p', { className: 'leise' }, 'Vollständig erst, wenn alle vier Quartale eingetragen sind. Noch nicht abgegebene Voranmeldungen zählen so, wie sie oben berechnet sind.') : null,
    el('table', {}, el('tbody', {},
      betragZeile('Lieferungen und sonstige Leistungen zu 19 %', `${u.lieferungen.toLocaleString('de-DE')} €`), betragZeile('Unentgeltliche Wertabgaben zu 19 % (Eigenverbrauch)', `${u.wertabgaben.toLocaleString('de-DE')} €`),
      betragZeile('Summe der Steuer', u.steuer), betragZeile('Vorsteuer', -u.vorsteuer), betragZeile('Vorauszahlungssoll', -u.soll),
      betragZeile(u.abschluss < 0 ? 'Erstattung' : 'Abschlusszahlung', Math.abs(u.abschluss), true))),
    vb || pv ? el('div', {}, el('h3', {}, 'Für die Einkommensteuer und den Wechsel'), el('table', {}, el('tbody', {},
      vb ? betragZeile('Vine, Amazon-Wert im Jahr', x.vineWert) : null, vb ? betragZeile('Umsatzsteuer auf Vine, im Steuerjahr gezahlt', x.vineUst) : null,
      pv ? betragZeile('Umsatzsteuer auf Eigenverbrauch', x.pvEigenUst) : null, pv ? betragZeile('Einspeisevergütung', x.pvEinspeisung) : null)),
    el('div', { className: 'reihe' }, knopf('Diese Werte übernehmen', () => {
      if (vb) Object.assign(vb, { vineWert: x.vineWert, vineUst: x.vineUst });
      if (pv) Object.assign(f, { pvEigenUst: x.pvEigenUst, pvEinspeisung: x.pvEinspeisung });
      speichere(); zeichne(); melde('Übernommen', 'Die Werte stehen jetzt bei Vine und Photovoltaik. Änderst du hier später etwas, übernimm sie noch einmal.');
    }, 'zwei'))) : null);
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
  return [el('h1', {}, `Ergebnis ${f.jahr}`),
    el('p', { className: 'gross' }, euro(Math.abs(r.erstattung), 2)), el('p', {}, r.erstattung >= 0 ? 'bekommst du voraussichtlich zurück.' : 'musst du voraussichtlich nachzahlen.'),
    el('p', { className: 'leise' }, 'Unverbindliche Berechnung. Maßgeblich ist der Steuerbescheid des Finanzamts.'),
    ...r.bescheide.map((b, i) => el('section', { className: 'gruppe' },
      el('h2', {}, r.art === 'einzel' ? `Bescheid für ${f.personen[i].name || `Person ${i + 1}`}` : 'So kommt es zustande'),
      tab([...b.wk.map((w, j) => zeile(`Bruttoarbeitslohn${b.wk.length > 1 ? ` ${f.personen[j].name || `Person ${j + 1}`}` : ''}`, b.einkuenfte[j] + w.abzug)),
        ...b.wk.map((w) => zeile(w.ueberPauschale ? 'Werbungskosten' : 'Werbungskosten (Pauschale)', -w.abzug)),
        ...b.betriebe.flat().map((x) => [`${x.sonstige ? 'Sonstige Einkünfte' : x.gewinn < 0 ? 'Verlust' : 'Gewinn'} ${x.name}`, x.gewinn]), zeile('Freibetrag für kleine Nebeneinkünfte', -b.haerte),
        b.guenstiger ? zeile('Kapitalerträge', b.kapital) : null, zeile('Entlastungsbetrag für Alleinerziehende', -b.alleinerziehend),
        zeile('Altersvorsorge', -b.vorsorge.alter), zeile('Übrige Versicherungen', -b.vorsorge.sonstige), zeile('Kirchensteuer, Spenden, Kinderbetreuung u. a.', -b.uebrigeSa),
        zeile('Riester-Beiträge', -(b.sonderausgaben - b.vorsorge.alter - b.vorsorge.sonstige - b.uebrigeSa)),
        zeile('Außergewöhnliche Belastungen', -b.belastungen), ['Zu versteuerndes Einkommen', b.zvE, true],
        zeile('Ersparnis durch Steuerermäßigungen', -(b.ermaessigung - b.ermaessigungVerfallen)),
        [b.mitFreibetrag ? 'Einkommensteuer (mit Kinderfreibetrag, zuzüglich Kindergeld)' : 'Einkommensteuer', b.est], zeile('Solidaritätszuschlag', b.soli), zeile('Kirchensteuer', b.kirchensteuer), zeile('Steuer auf Kapitalerträge', b.kapitalSteuer),
        ['Bereits gezahlt', -b.gezahlt], [b.erstattung >= 0 ? 'Erstattung' : 'Nachzahlung', Math.abs(b.erstattung), true]]))),
    r.bescheide.some((b) => b.gewerbesteuer) ? el('p', {}, `Zusätzlich fallen ${euro(r.bescheide.reduce((s, b) => s + b.gewerbesteuer, 0))} Gewerbesteuer an, zahlbar an die Gemeinde.`) : null,
    window.lotse ? knopf('Als PDF speichern', async () => { try { await window.lotse.pdf(); } catch (e) { melde('PDF nicht gespeichert', e.message); } }, 'zwei') : null];
}

function seiteElster() {
  const f = fall(), blaetter = elsterListe(f, laufend.r);
  const wert = (z) => (typeof z.wert === 'number' ? (z.zahl ? String(z.wert).replace('.', ',') : zeige(z.wert, 'euro', false)) : z.wert);
  return [el('h1', {}, 'An ELSTER übertragen'),
    el('p', {}, 'Öffne Mein ELSTER, starte die Einkommensteuererklärung und übernimm die Bescheinigungen des Finanzamts. Felder mit „Datenabruf“ sind dann meist schon ausgefüllt und müssen nur verglichen werden. Den Rest kopierst du von hier und hakst ihn ab.'),
    el('p', { className: 'leise' }, 'Steuerlotse sendet nichts selbst. Abgegeben ist deine Erklärung erst, wenn du sie in Mein ELSTER abschickst.'),
    el('div', { className: 'reihe' }, knopf('Mein ELSTER öffnen', () => window.open('https://www.elster.de/eportal/start')),
      window.lotse ? knopf('Liste als PDF', async () => { try { await window.lotse.pdf(); } catch (e) { melde('PDF nicht gespeichert', e.message); } }, 'zwei') : null),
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
async function einlesen(datei) {
  const status = (t) => { einlesung = { status: t }; if (seite === 'daten') zeichne(); };
  status('Das PDF wird gelesen …');
  try {
    const ergebnis = liesProtokoll(await liesPdf(datei, (i, n) => status(`Seite ${i} von ${n} gelesen …`)));
    if (!JAHRE.includes(ergebnis.jahr)) throw new Error(ergebnis.jahr ? `Das Steuerjahr ${ergebnis.jahr} kennt dieses Programm nicht.` : 'Das Steuerjahr ließ sich nicht erkennen.');
    einlesung = { ergebnis, aus: new Set() };
  } catch (e) { einlesung = null; melde('PDF nicht eingelesen', e.message); }
  if (seite === 'daten') zeichne();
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
  const name = (e) => r.eintraege.find((x) => x.fuer === e.fuer && x.nr === e.nr && x.k === 'name')?.wert;
  const gruppen = new Map();
  for (const e of r.eintraege) {
    const g = { fall: 'Allgemein', person: name(e) || `Person ${e.nr + 1}`, kind: `Kind: ${name(e) || e.nr + 1}`, vine: 'Amazon Vine' }[e.fuer];
    gruppen.set(g, [...(gruppen.get(g) || []), e]);
  }
  return el('section', { className: 'gruppe', id: 'vorschau' }, el('h2', {}, `Erkannt: Steuererklärung ${r.jahr}`),
    el('p', {}, `Vergleiche die Werte mit deinem PDF. Entferne das Häkchen bei allem, was nicht übernommen werden soll. Angehakte Werte ersetzen deine Eingaben für ${r.jahr}.`),
    ...r.hinweise.map((h) => el('p', { className: 'hinweis' }, h)),
    ...[...gruppen].flatMap(([g, l]) => [el('h3', {}, g), el('table', { className: 'elster' }, el('tbody', {}, l.map((e) => {
      const vorher = text(e, bisher(alt, e, r.eintraege)), neu = text(e, e.wert), label = def(e).label;
      return el('tr', {}, el('td', {}, el('input', { type: 'checkbox', checked: !aus.has(e), 'aria-label': `${label} übernehmen`, onchange: (x) => { if (x.target.checked) aus.delete(e); else aus.add(e); } })),
        el('th', { scope: 'row' }, label, vorher !== '–' && vorher !== neu ? el('small', { className: 'leise' }, ` bisher ${vorher}`) : null), el('td', {}, neu));
    })))]),
    r.rest.length ? el('div', {}, el('h3', {}, 'Nicht übernommen'), el('p', { className: 'leise' }, 'Dafür gibt es kein passendes Feld. Prüfe, ob du etwas davon selbst eintragen willst.'),
      el('table', {}, el('tbody', {}, r.rest.map((x) => el('tr', {}, el('th', { scope: 'row' }, `${x.wo}: ${x.label}`), el('td', {}, x.wert)))))) : null,
    el('div', { className: 'reihe' }, knopf(`In ${r.jahr} übernehmen`, () => {
      daten.faelle[r.jahr] = uebernimmEintraege(alt, r.eintraege.filter((e) => !aus.has(e)), r.eintraege);
      daten.jahr = r.jahr; einlesung = null; speichere(); gehe('ergebnis');
    }), knopf('Verwerfen', () => { einlesung = null; zeichne(); }, 'zwei')));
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
      knopf('Sicherung erstellen', () => frage('Sicherung erstellen', 'Mindestens 10 Zeichen. Ohne das Passwort lässt sich die Datei nicht mehr öffnen.', true, async (p) => (await window.lotse.sichern(daten, p)) && 'Die Sicherung ist gespeichert.')),
      knopf('Sicherung einlesen', () => frage('Sicherung einlesen', 'Das ersetzt alle Eingaben in diesem Programm.', false, async (p) => {
        const neu = await window.lotse.wiederherstellen(p);
        if (!neu) return '';
        uebernehmeDaten(neu); await schreibe(); zeichne();
        return 'Deine Daten sind wieder da.';
      }), 'zwei')) : el('p', {}, 'Sicherungen gibt es nur im installierten Programm.'),
    einleseBereich(),
    andere.length ? el('section', { className: 'gruppe' }, el('h2', {}, 'Stammdaten übernehmen'), el('p', {}, `Ersetzt alle Eingaben für ${f.jahr} durch Namen, Kinder, Arbeitsweg und ähnliche Angaben aus dem gewählten Jahr. Beträge bleiben leer.`),
      andere.map((j) => knopf(`Aus ${j} übernehmen`, () => { const d = $('dialog'); d.replaceChildren(el('h2', {}, `Eingaben für ${f.jahr} ersetzen?`), el('p', {}, 'Das lässt sich nicht rückgängig machen.'), el('div', { className: 'reihe' }, knopf('Ersetzen', () => { daten.faelle[f.jahr] = uebernimm(daten.faelle[j], f.jahr); speichere(); d.close(); gehe('person'); }), knopf('Abbrechen', () => d.close(), 'zwei'))); d.showModal(); }, 'zwei'))) : null];
}

// ---------- Ablauf ----------
function zeichne() {
  // Fokus nach dem Neuzeichnen erhalten: gleiche Position im Formular
  const m = $('inhalt'), aktiv = m.contains(document.activeElement) ? [...m.querySelectorAll('input,select,button')].indexOf(document.activeElement) : -1;
  nr = 0;
  aktualisiere();
  const s = SEITEN.find((x) => x.id === seite);
  const teile = s ? formular(s) : { tipps: seiteTipps, ergebnis: seiteErgebnis, elster: seiteElster, daten: seiteDaten }[seite]();
  m.replaceChildren(...teile.filter(Boolean));
  if (aktiv >= 0) m.querySelectorAll('input,select,button')[aktiv]?.focus();
}
function gehe(id) { seite = id; zeichne(); $('inhalt').scrollTop = 0; $('inhalt').focus(); }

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
