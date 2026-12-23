import { umsatzsteuer } from './umsatzsteuer.js';
import { PARAMETER } from './parameter.js';
import { pvFrei, wechsel } from './betrieb.js';
import { rufname, geburtsjahr } from './felder.js';
import { rechne, lohnersatzSumme, ohneLohnersatz, kindMonate, alterAmJahresende, entfernungspauschale } from './rechner.js';

export const euro = (x, stellen = 0) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: stellen, maximumFractionDigits: stellen }).format(x);
const datum = (iso) => iso.split('-').reverse().map(Number).join('.');
const n = (x) => +x || 0;

export const erwarteteTage = (x) => Math.max(0, Math.round(n(x.wochentage) * 50 - n(x.urlaub) - n(x.krank)));

/** Anteil, der vom nächsten Euro Gewinn an Steuern abgeht (0 bis 1). */
export function grenzsteuer(fall, basis = rechne(fall)) {
  if (!fall.betriebe?.length) return 0;
  const mehr = structuredClone(fall);
  mehr.betriebe[0].einnahmen = n(mehr.betriebe[0].einnahmen) + 1000;
  return Math.min(1, Math.max(0, (basis.erstattung - rechne(mehr).erstattung) / 1000));
}

/**
 * Persönliche Tipps. Jeder Geldbetrag stammt aus einer zweiten Rechnung mit geänderten Eingaben,
 * nie aus einem Durchschnittswert.
 * art: geld (jetzt eintragen) | pruefen (Angabe fehlt oder ist unplausibel) | egal (lohnt nicht) | plan (künftig) | info
 */
export function tipps(fall, heute = new Date()) {
  const p = PARAMETER[fall.jahr], basis = rechne(fall), h = basis.haupt;
  const P = fall.personen.slice(0, fall.verheiratet ? 2 : 1);
  const liste = [];
  const tipp = (id, art, seite, titel, text, wert = 0) => liste.push({ id, art, seite, titel, text, wert: Math.round(wert) });
  const wert = (aendere) => {
    const f = structuredClone(fall);
    aendere(f);
    return rechne(f).erstattung - basis.erstattung;
  };
  const wer = (i) => rufname(P[i]) || (i ? 'Person 2' : 'Du');
  const vor = (i) => (fall.verheiratet ? `${wer(i)}: ` : '');
  const bescheidVon = (i) => (basis.art === 'einzel' ? basis.bescheide[i] : h);
  const wkVon = (i) => (basis.art === 'einzel' ? basis.bescheide[i].wk[0] : h.wk[i]);

  const betriebe = (fall.betriebe || []);
  const ergebnisse = basis.bescheide.flatMap((b) => b.betriebe).flat();
  if (!P.some((x) => n(x.brutto)) && !ergebnisse.some((b) => b.einnahmen) && !n(fall.pvKwp)) return liste;

  if (P.some((x) => x.andereEinkuenfte)) tipp('umfang', 'pruefen', 'person', 'Das Ergebnis ist unvollständig',
    'Renten, Vermietung und Auslandseinkünfte kann Steuerlotse noch nicht berechnen. Nutze die Werte hier nur für die übrigen Teile.');

  // ---------- Arbeit ----------
  P.forEach((x, i) => {
    if (!n(x.brutto)) return;
    const wk = wkVon(i), luecke = wk.pausch - wk.imVergleich;
    const tage = erwarteteTage(x), belegt = n(x.wegTage) + n(x.homeofficeTage), offen = tage - belegt;

    if (belegt > tage + 5) tipp(`tage-viel-${i}`, 'pruefen', 'arbeit', `${vor(i)}${belegt} Arbeitstage sind mehr als plausibel`,
      `Bei ${x.wochentage} Tagen pro Woche, ${n(x.urlaub)} Urlaubs- und ${n(x.krank)} Fehltagen bleiben rund ${tage} Arbeitstage. Eingetragen sind ${n(x.wegTage)} Fahrtage und ${n(x.homeofficeTage)} Tage im Homeoffice. Das Finanzamt fragt hier gern nach.`);
    else if (!belegt && !n(x.wegKm) && tage) {
      let ab = 1;
      while (ab < 200 && entfernungspauschale(ab, tage, p) <= wk.pausch - wk.imVergleich) ab++;
      const v = wert((f) => { Object.assign(f.personen[i], { wegKm: ab + 10, wegTage: tage, wegAuto: true }); });
      if (v >= 1) tipp(`weg-${i}`, 'geld', 'arbeit', `${vor(i)}Arbeitsweg ab ${ab} km eintragen`,
        `Fährst du an allen rund ${tage} Arbeitstagen, liegst du ab ${ab} km einfacher Strecke über der Pauschale. Bei ${ab + 10} km wären es ${euro(v)}. Homeoffice und andere Ausgaben für den Job senken diese Schwelle.`, v);
    } else if (offen >= 10) {
      const hoWert = wert((f) => { f.personen[i].homeofficeTage = n(x.homeofficeTage) + offen; });
      const wegWert = n(x.wegKm) ? wert((f) => { f.personen[i].wegTage = n(x.wegTage) + offen; }) : 0;
      const teile = [];
      if (hoWert >= 1) teile.push(`Waren es Homeoffice-Tage, bekommst du ${euro(hoWert)} mehr zurück.`);
      if (wegWert >= 1) teile.push(`Bist du an diesen Tagen ${n(x.wegKm)} km gefahren, sind es ${euro(wegWert)}.`);
      if (teile.length) tipp(`tage-offen-${i}`, 'geld', 'arbeit', `${vor(i)}${offen} Arbeitstage fehlen noch`,
        `Aus deinen Angaben ergeben sich rund ${tage} Arbeitstage, eingetragen sind ${belegt}. ${teile.join(' ')}`, Math.max(hoWert, wegWert));
    }

    if (luecke > 0 && wk.imVergleich > 0) {
      const probe = wert((f) => { f.personen[i].sonstigeWk = n(x.sonstigeWk) + luecke + 300; });
      const fehlt = [];
      if (!n(x.arbeitsmittel)) fehlt.push('Arbeitsmittel');
      if (!n(x.telefonMonat)) fehlt.push('Telefon und Internet (bis 240 €)');
      if (!n(x.konto)) fehlt.push('Kontoführung (16 €)');
      if (!n(x.fortbildung)) fehlt.push('Fortbildung');
      if (probe >= 1) tipp(`pausch-${i}`, 'info', 'arbeit', `${vor(i)}Noch ${euro(luecke)} bis zur Pauschale`,
        `Deine Ausgaben für den Job ergeben ${euro(wk.imVergleich)}. Ohne Nachweis zieht das Finanzamt sowieso ${euro(wk.pausch)} ab. Erst was darüber liegt, bringt Geld: 300 € über der Grenze wären ${euro(probe)}.${fehlt.length ? ` Noch leer: ${fehlt.join(', ')}.` : ''}`);
    }
    if (wk.ueberPauschale) {
      const plus = (id, feld, betrag, titel, text) => {
        if (n(x[feld])) return;
        const v = wert((f) => { f.personen[i][feld] = betrag; });
        if (v >= 1) tipp(`${id}-${i}`, 'geld', 'arbeit', `${vor(i)}${titel}`, text(euro(v)), v);
      };
      plus('konto', 'konto', 16, 'Kontoführung fehlt', (v) => `Du liegst über der Pauschale, also zählt jeder Euro. 16 € Kontoführung akzeptieren Finanzämter meist ohne Beleg. Das bringt dir ${v}.`);
      plus('telefon', 'telefonMonat', 40, 'Telefon und Internet fehlen', (v) => `Nutzt du deinen privaten Anschluss auch beruflich? Bei 40 € im Monat zählen 20 %. Das wären ${v} mehr.`);
      if (!n(x.arbeitsmittel)) {
        const v = wert((f) => { f.personen[i].arbeitsmittel = 100; });
        if (v >= 1) tipp(`mittel-${i}`, 'geld', 'arbeit', `${vor(i)}Hast du etwas für die Arbeit gekauft?`,
          `Je 100 € für Bürostuhl, Monitor, Fachbücher oder Arbeitskleidung bekommst du ${euro(v)} zurück. Laptop und Software darfst du im Kaufjahr voll ansetzen.`, v);
      }
    }
    if (n(x.wegKm) >= 100 && n(x.wegTage) > 100 && !n(x.dhMiete)) tipp(`fern-${i}`, 'pruefen', 'arbeit', `${vor(i)}${n(x.wegKm)} km an ${n(x.wegTage)} Tagen`,
      'Bei so langen Strecken verlangt das Finanzamt oft Nachweise wie Werkstattrechnungen mit Kilometerstand. Hast du am Arbeitsort übernachtet, kann stattdessen eine doppelte Haushaltsführung günstiger sein.');
    const wegOhneDeckel = entfernungspauschale(x.wegKm, x.wegTage, p);
    if (!x.wegAuto && wegOhneDeckel > p.ohneAutoMax && n(x.oepnvKosten) < wegOhneDeckel) {
      const v = wert((f) => { f.personen[i].wegAuto = true; });
      if (v >= 1) tipp(`deckel-${i}`, 'geld', 'arbeit', `${vor(i)}Pauschale ist bei 4.500 € gekappt`,
        `Dein Arbeitsweg ergibt ${euro(wegOhneDeckel)}. Ohne Auto zählen nur 4.500 €. Bist du doch mit dem eigenen Auto gefahren, trage es ein: ${euro(v)} mehr.`, v);
    }
    if (x.umzug && !n(x.umzugKosten)) {
      const v = wert((f) => { f.personen[i].umzugKosten = 1000; });
      if (v >= 1) tipp(`umzug-${i}`, 'geld', 'arbeit', `${vor(i)}Umzugskosten sind noch leer`,
        `Die Pauschale ist schon berücksichtigt. Spedition, Transporter und doppelte Miete kommen obendrauf. Je 1.000 € sind das ${euro(v)}.`, v);
    }
    // ---------- Eingaben prüfen ----------
    const rvSoll = Math.min(n(x.brutto), p.bbgRente) * 0.093;
    if (!x.beamter && n(x.brutto) > 25000 && n(x.rvAn) < rvSoll * 0.7) {
      const v = wert((f) => { f.personen[i].rvAn = rvSoll; f.personen[i].rvAg = rvSoll; });
      tipp(`rv-${i}`, 'pruefen', 'lohn', `${vor(i)}Rentenbeitrag prüfen`,
        `Zu ${euro(n(x.brutto))} Brutto passen etwa ${euro(rvSoll)} eigener Beitrag, eingetragen sind ${euro(n(x.rvAn))}. Schau in Zeile 23 der Lohnsteuerbescheinigung.${v >= 1 ? ` Mit diesem Wert stiege deine Erstattung um etwa ${euro(v)}.` : ''}`, 0);
    }
    if (n(x.brutto) > 10000 && !n(x.kv)) tipp(`kv-${i}`, 'pruefen', 'lohn', `${vor(i)}Krankenversicherung fehlt`,
      'Ohne diesen Betrag ist dein Ergebnis deutlich zu niedrig. Er steht in Zeile 25 der Lohnsteuerbescheinigung oder in der Bescheinigung deiner privaten Versicherung.');
    if (n(x.kv) && !n(x.kvAg) && !x.kvOhneKrankengeld && n(x.kv) > Math.min(n(x.brutto), 70000) * 0.13) tipp(`kvag-${i}`, 'pruefen', 'lohn', `${vor(i)}Zuschuss zur Krankenversicherung eintragen?`,
      `${euro(n(x.kv))} sind für den eigenen Anteil ungewöhnlich viel. Meist steht dann in Zeile 24a und 24c ein Zuschuss des Arbeitgebers. Ohne ihn zeigt das Programm eine zu hohe Erstattung.`);
    if (n(x.mehrjahr)) {
      const v = -wert((f) => { f.personen[i].mehrjahr = 0; });
      tipp(`fuenftel-${i}`, 'info', 'lohn', `${vor(i)}Zeile 10 ${v >= 1 ? `spart ${euro(v)}` : 'ändert dein Ergebnis kaum'}`,
        `Für ${euro(n(x.mehrjahr))} Arbeitslohn aus mehreren Jahren gibt es die Fünftelregelung. Seit 2025 rechnet sie nur noch das Finanzamt, nicht mehr der Arbeitgeber. Trage den Betrag deshalb in der Anlage N ein.${v >= 1 ? '' : ' Bei kleinen Beträgen bringt sie fast nichts.'}`);
    }
    if (n(x.brutto) > 25000 && !n(x.lohnsteuer)) tipp(`lst-${i}`, 'pruefen', 'lohn', `${vor(i)}Lohnsteuer fehlt`,
      'Bei deinem Bruttolohn wurde mit großer Wahrscheinlichkeit Lohnsteuer einbehalten. Ohne sie zeigt das Ergebnis eine viel zu hohe Nachzahlung.');
    if (x.beamter && n(x.ruerup)) tipp(`beamte-${i}`, 'pruefen', 'vorsorge', `${vor(i)}Basisrente bei Beamten`,
      'Für Beamte kürzt das Finanzamt den Höchstbetrag. Steuerlotse rechnet diese Kürzung noch nicht, bei hohen Beiträgen ist die echte Erstattung kleiner.');
    if (geburtsjahr(x) && geburtsjahr(x) <= fall.jahr - 65) tipp(`alter-${i}`, 'pruefen', 'person', `${vor(i)}Altersentlastungsbetrag nicht enthalten`,
      'Dir steht ein zusätzlicher Freibetrag zu, den das Finanzamt automatisch abzieht. Dein echtes Ergebnis fällt etwas besser aus.');
    if (lohnersatzSumme(x)) {
      const v = -wert((f) => { ohneLohnersatz(f.personen[i]); });
      if (v < -1) tipp(`progression-${i}`, 'info', 'ersatz', `${vor(i)}${euro(lohnersatzSumme(x))} Elterngeld, Krankengeld und Co. kosten dich ${euro(-v)}`,
        'Das Geld selbst ist steuerfrei, hebt aber den Steuersatz auf deinen Lohn. Das ist in deinem Ergebnis bereits eingerechnet.');
    }

    // ---------- Versicherungen ----------
    const vs = bescheidVon(i).vorsorge;
    if (n(x.versicherungen) > 0) {
      const v = -wert((f) => { f.personen[i].versicherungen = 0; });
      if (v < 1) tipp(`vers-egal-${i}`, 'egal', 'vorsorge', `${vor(i)}Haftpflicht und Co. bringen dir nichts`,
        `Deine Kranken- und Pflegebeiträge schöpfen den Höchstbetrag schon aus. Die ${euro(n(x.versicherungen))} ändern dein Ergebnis um 0 €. Belege dafür brauchst du nicht zu suchen.`);
    } else if (n(x.kv) && vs.weitereFrei >= 50) {
      const v = wert((f) => { f.personen[i].versicherungen = 100; });
      if (v >= 1) tipp(`vers-${i}`, 'geld', 'vorsorge', `${vor(i)}Versicherungen lohnen sich bei dir`,
        `Du hast noch ${euro(vs.weitereFrei)} Spielraum. Je 100 € für Haftpflicht, Unfall oder Berufsunfähigkeit gibt es ${euro(v)}.`, v);
    }
    if (!n(x.ruerup) && !x.beamter && n(x.brutto) > 60000 && vs.alterFrei >= 1000) {
      const v = wert((f) => { f.personen[i].ruerup = 1000; });
      if (v >= 300) tipp(`ruerup-${i}`, 'plan', 'vorsorge', `${vor(i)}1.000 € Basisrente kosten dich ${euro(1000 - v)}`,
        `Dein Steuersatz ist hoch: ${euro(v)} kämen vom Finanzamt zurück. Das Geld ist aber bis zur Rente gebunden und die Auszahlung wird versteuert. Es lohnt nur, wenn du ohnehin vorsorgen willst.`);
    }
    if (n(x.gewerkschaft) && p.gewerkschaftZusaetzlich && !wk.ueberPauschale) {
      const v = -wert((f) => { f.personen[i].gewerkschaft = 0; });
      if (v >= 1) tipp(`gew-${i}`, 'info', 'arbeit', `${vor(i)}Dein Gewerkschaftsbeitrag wirkt voll`,
        `Seit 2026 zählt er zusätzlich zur Pauschale von ${euro(wk.pausch)}. Das sind ${euro(v)} für dich.`);
    }
  });

  // ---------- Selbstständigkeit ----------
  const tagHeute = `${heute.getFullYear()}-${String(heute.getMonth() + 1).padStart(2, '0')}-${String(heute.getDate()).padStart(2, '0')}`;
  const jahrLaeuft = tagHeute <= `${fall.jahr}-12-31`;
  const zuordnung = (b) => (fall.verheiratet ? Number(b.person) : 0);
  // Ergebnisse liegen je Person in Eingabereihenfolge vor
  const ergebnisVon = (i) => { const p0 = zuordnung(betriebe[i]); return basis.bescheide.flatMap((b) => b.betriebe)[p0][betriebe.slice(0, i).filter((b) => zuordnung(b) === p0).length]; };
  const grenzsatz = grenzsteuer(fall, basis);
  betriebe.forEach((b, i) => {
    const e = ergebnisVon(i), name = e.name;
    if (!e.einnahmen && !e.ausgaben) return;
    if (b.art === 'vine' || b.art === 'vineSo') {
      const ort = e.sonstige ? 'in der Anlage SO als Werbungskosten' : 'in der Anlage EÜR als an das Finanzamt gezahlte Umsatzsteuer';
      if (n(b.vineUstAlt)) {
        const v = -wert((f) => { f.betriebe[i].vineUstAlt = 0; });
        tipp(`so-ust-alt-${i}`, 'pruefen', 'betrieb', `${name}: Nachgezahlte Umsatzsteuer ${v >= 1 ? `spart dir ${euro(v)}` : 'abziehen'}`, `Du hast ${euro(b.vineUstAlt)} für frühere Jahre im Jahr ${fall.jahr} gezahlt. Für den Abzug zählt das Jahr der Zahlung. Trage den Betrag ${ort} ein und lege Umsatzsteuerbescheide und Zahlungsnachweise bereit. Der Teil für die Photovoltaik gehört nicht dazu.`);
      }
      const frei = e.sonstige && e.ueberschuss < 256;
      if (n(b.vineAnteil) < 100 && !frei) {
        const v = -wert((f) => { f.betriebe[i].vineAnteil = 100; });
        tipp(`so-anteil-${i}`, 'info', 'betrieb', `${name}: Der Ansatz mit ${n(b.vineAnteil)} % spart dir ${euro(v)}`, `Amazon meldet den vollen Wert. Reiche deshalb für ${fall.jahr} wieder die Amazon-Tabelle mit vollem und angesetztem Wert ein und begründe den Abschlag kurz. Dass er in Vorjahren anerkannt wurde, hilft dir, bindet das Finanzamt aber nicht für neue Jahre.`);
      }
      if (fall.ustStatus === 'regel' && !n(b.vineUst) && !frei && (e.sonstige || n(b.vineUstAlt))) {
        const u = n(b.vineWert) * n(b.vineAnteil) / 100 * 19 / 119, v = wert((f) => { f.betriebe[i].vineUst = u; });
        if (v >= 1) tipp(`so-ust-${i}`, 'pruefen', 'betrieb', `${name}: Hast du die Umsatzsteuer abgezogen?`, `Was du ${fall.jahr} an Umsatzsteuer für Vine schon gezahlt hast, trägst du ${ort} ein. Steckt sie im angesetzten Wert, sind das für das ganze Jahr geschätzt ${euro(u)}, also ${euro(v)} weniger Steuer.${e.sonstige ? ' Sicher ist das bei sonstigen Einkünften nicht. Mach den Abzug kenntlich oder frag vorher nach.' : ''}`);
      }
    }
    if (e.sonstige) {
      if (e.ueberschuss < 0) tipp(`so-verlust-${i}`, 'pruefen', 'betrieb', `${name}: Verlust von ${euro(-e.ueberschuss)} nicht verschenken`, `Mit deinem Lohn darfst du ihn nicht verrechnen, aber mit Vine-Einkünften aus dem Vorjahr oder aus späteren Jahren. Trage die Werbungskosten deshalb vollständig ein und prüfe im Bescheid, ob der Verlust berücksichtigt ist. In deinem Ergebnis hier ist er nicht enthalten.`);
      else if (e.ueberschuss < 256) tipp(`so-frei-${i}`, 'info', 'betrieb', `${name}: steuerfrei`, `Deine sonstigen Einkünfte liegen mit ${euro(e.ueberschuss)} unter der Freigrenze von 256 €.`);
      return;
    }
    const probe = wert((f) => { f.betriebe[i].sonstige = n(b.sonstige) + 100; });
    const leerFelder = [['telefon', 'Telefon und Internet'], ['km', 'Fahrten'], ['fortbildung', 'Fortbildung'], ['versicherung', 'Versicherungen']].filter(([k]) => !n(b[k])).map(([, t]) => t);
    if (probe >= 1 && leerFelder.length) tipp(`ba-${i}`, 'geld', 'betrieb', `${name}: Je 100 € Ausgaben ${euro(probe)} zurück`,
      `Hier zählt jeder Euro, es gibt keine Pauschale wie beim Lohn. Noch leer: ${leerFelder.join(', ')}. Bei gemischter Nutzung nur den betrieblichen Anteil.`, probe);
    if (!n(b.homeofficeTage)) {
      const v = wert((f) => { f.betriebe[i].homeofficeTage = 50; });
      if (v >= 1) tipp(`ba-ho-${i}`, 'geld', 'betrieb', `${name}: Arbeitest du zu Hause?`, `50 Homeoffice-Tage für diese Tätigkeit bringen ${euro(v)}. Pro Kalendertag gibt es die 6 € nur einmal, auch wenn du am selben Tag im Homeoffice für deinen Arbeitgeber warst.`, v);
    }
    (b.anlagen || []).forEach((a, j) => {
      if (a.methode === 'degressiv') return;
      const v = wert((f) => { f.betriebe[i].anlagen[j].methode = 'degressiv'; });
      if (v >= 5) tipp(`degressiv-${i}-${j}`, 'geld', 'betrieb', `${a.name || 'Anschaffung'}: anders abschreiben`, `Degressiv abgeschrieben bekommst du für ${fall.jahr} ${euro(v)} mehr. Dafür sinkt der Abzug in späteren Jahren, du ziehst die Ersparnis also vor. Die Wahl triffst du im ersten Jahr.`, v);
    });
    if (e.vine) {
      if (e.vine.privat > 0) {
        const teil = Math.min(100, e.vine.privat);
        const v = wert((f) => { f.betriebe[i].vineBetrieblich = e.vine.betrieblich + teil; });
        if (v >= 1 && !n(b.vineEntnahme)) tipp(`vine-betrieb-${i}`, 'geld', 'betrieb', 'Vine: Was nutzt du für deine Arbeit?',
          `${euro(e.vine.privat)} deiner Vine-Produkte sind als privat behalten erfasst und voll steuerpflichtig. Produkte, die du betrieblich nutzt, heben sich auf: Je ${euro(teil)} sparst du ${euro(v)}. Führe eine Liste mit Produkt, Datum, Wert und Verwendung.`, v);
        if (!n(b.vineEntnahme) && n(b.vineAnteil) === 100) tipp(`vine-wert-${i}`, 'info', 'betrieb', 'Vine: Der Amazon-Wert ist nicht in Stein gemeißelt',
          'Maßgeblich ist der Marktwert. Liegt er unter dem Amazon-Wert, zum Beispiel bei No-Name-Produkten, sichere Screenshots günstigerer Angebote vom Empfangstag. Finanzämter handhaben das unterschiedlich, bleib deshalb bei der Methode deiner letzten Erklärungen oder kläre eine Änderung vorher.');
        else if (n(b.vineEntnahme)) tipp(`vine-abweichung-${i}`, 'pruefen', 'betrieb', 'Vine: Abweichender Wert', `Du setzt ${euro(e.vine.entnahme)} statt ${euro(e.vine.privat)} an. Amazon meldet seine Werte an die Steuerbehörden. Lege die Abweichung in der Erklärung offen und hebe Belege auf.`);
      }
      if (n(b.vineVerkauft) && !n(b.vineErloes)) tipp(`vine-erloes-${i}`, 'pruefen', 'betrieb', 'Vine: Verkaufserlöse fehlen', 'Du hast verkaufte Produkte eingetragen, aber keine Erlöse. So ist dein Gewinn zu niedrig.');
      if (n(b.vineBetrieblich) + n(b.vineVerkauft) > n(b.vineWert)) tipp(`vine-summe-${i}`, 'pruefen', 'betrieb', 'Vine: Summen passen nicht', 'Betrieblich genutzte und verkaufte Produkte sind zusammen mehr wert als alle erhaltenen.');
    }
    if (!n(b.iab) && n(fall.wKaeufe) && e.gewinn > 0 && i === betriebe.reduce((m, _, k) => (!ergebnisVon(k).sonstige && (ergebnisVon(m).sonstige || ergebnisVon(k).gewinn > ergebnisVon(m).gewinn) ? k : m), 0)) {
      const netto = n(fall.wKaeufe) / ((fall.ustStatus === 'regel') !== !!fall.wPlan ? 1.19 : 1), v = wert((f) => { f.betriebe[i].iab = Math.min(netto / 2, e.gewinn); });
      if (v >= 1) tipp('iab', 'geld', 'betrieb', `${name}: Kauf im neuen Jahr, Steuerersparnis schon jetzt`, `Für geplante Anschaffungen darfst du die Hälfte schon ${fall.jahr} abziehen (Investitionsabzugsbetrag). Bei deinen ${euro(n(fall.wKaeufe))} sind das ${euro(v)}. Bedingung: beweglich, mindestens 90 % betrieblich genutzt und innerhalb von drei Jahren gekauft. Kaufst du nicht, zahlst du die Steuer mit Zinsen nach.`, v);
    }
    if (n(b.iab) && e.vine === null && n(b.iab) > n(fall.wKaeufe) / 2 && n(fall.wKaeufe)) tipp(`iab-hoch-${i}`, 'pruefen', 'betrieb', `${name}: Investitionsabzugsbetrag prüfen`, `Erlaubt sind höchstens 50 % der geplanten Kosten. Bei ${euro(n(fall.wKaeufe))} wären das ${euro(n(fall.wKaeufe) / 2)}.`);
    if (e.gewinn < 0) tipp(`verlust-${i}`, 'info', 'betrieb', `${name}: Verlust von ${euro(-e.gewinn)}`, 'Er mindert die Steuer auf dein übriges Einkommen. Nach mehreren Verlustjahren fragt das Finanzamt, ob du Gewinn erzielen willst.');
    if (e.messbetrag) tipp(`gewst-${i}`, 'info', 'betrieb', `${name}: ${euro(e.gewerbesteuer)} Gewerbesteuer`, 'Die zahlst du an die Gemeinde. Das meiste davon rechnet das Finanzamt auf deine Einkommensteuer an, das ist hier eingerechnet. Du brauchst zusätzlich eine Gewerbesteuererklärung.');
  });
  if (betriebe.length) {
    const last = wert((f) => { f.betriebe = []; });
    if (h.haerte > 0) tipp('haerte', 'info', 'betrieb', 'Dein kleiner Nebengewinn ist begünstigt', `Neben Arbeitslohn bleiben bis 410 € Nebeneinkünfte steuerfrei, bis 820 € teilweise. Bei dir sind ${euro(h.haerte)} frei.`);
    if (last >= 400) tipp('vorauszahlung', 'plan', 'betrieb', `Leg ${euro(last)} für die Steuer zurück`, `So viel Einkommensteuer lösen deine Nebeneinkünfte ${fall.jahr} aus. Ab 400 € im Jahr setzt das Finanzamt meist vierteljährliche Vorauszahlungen fest, hier etwa ${euro(last / 4)}.`);
  }

  // ---------- Photovoltaik ----------
  const pv = pvFrei(fall), kwp = n(fall.pvKwp).toLocaleString('de-DE');
  if (pv?.frei) tipp('pv-frei', 'egal', 'pv', 'Für die Einkommensteuer brauchst du hier nichts zu tun', `Mit ${kwp} kWp liegt deine Anlage unter der Grenze von ${pv.grenze} kWp. Einspeisung und Eigenverbrauch sind steuerfrei, dafür sind Reparaturen und Abschreibung nicht abziehbar. Hast du mehrere Anlagen, dürfen es zusammen höchstens 100 kWp sein.`);
  if (pv?.frei && fall.pvModell === 'miete') tipp('pv-miete', 'pruefen', 'pv', 'Die Miete gehört nicht in die Einkommensteuer', 'Die Steuerbefreiung gilt für den Betreiber, auch wenn die Anlage gemietet ist. Deshalb ist die Rate nicht abziehbar, und Einspeisung und Eigenverbrauch bleiben außen vor. Das gilt schon seit 2022. Hast du die Rate seitdem nur bei der Umsatzsteuer verrechnet, ist alles richtig. Hast du sie auch in der Einkommensteuer abgezogen, sprich dein Finanzamt darauf an.');
  if (pv && !pv.frei) tipp('pv-pflicht', 'pruefen', 'pv', 'Deine Anlage ist vermutlich steuerpflichtig', `${kwp} kWp liegen über der Grenze von ${pv.grenze} kWp. Lege unter „Selbstständigkeit“ ein Gewerbe dafür an und trage dort Einspeisevergütung und Eigenverbrauch als Einnahmen ein.`);

  // ---------- Umsatzsteuer ----------
  const w = wechsel(fall, betriebe, grenzsatz), J = w.start;
  const eigeneTaetigkeit = betriebe.some((b) => b.art === 'frei' || b.art === 'gewerbe'); // mit Kunden und Einkäufen
  if (fall.ustStatus === 'offen' && (betriebe.length || pv)) tipp('ust-status', 'pruefen', 'wechsel', `Kleinunternehmer oder Regelbesteuerung ${fall.jahr}?`,
    'Davon hängen dein Gewinn und alle Tipps zum Jahreswechsel ab. Schau in das letzte Schreiben deines Finanzamts zur Umsatzsteuer und wähle den Status aus.');
  else if (fall.wPlan && (betriebe.length || pv) && w.zuKlein) {
    if (jahrLaeuft) {
      if (w.kaufVorsteuer || eigeneTaetigkeit) tipp('w-kauf', 'frist', 'wechsel', w.kaufVorsteuer ? `Was du ${fall.jahr} noch brauchst, jetzt kaufen: ${euro(w.kaufVorteil)}` : `Was du ${fall.jahr} noch brauchst, jetzt kaufen`,
        `${w.kaufVorsteuer ? `In deinen geplanten Käufen stecken ${euro(w.kaufVorsteuer)} Umsatzsteuer. ` : ''}Ab 1.1.${J} bekommst du keine Vorsteuer mehr. Die Lieferung muss noch ${fall.jahr} ankommen, eine Anzahlung reicht nicht. Der Abzug ist nur sicher, wenn du den Gegenstand auch ${fall.jahr} schon für umsatzsteuerpflichtige Umsätze einsetzt. Kaufst du erkennbar nur für die Zeit danach, kann das Finanzamt ihn ablehnen.`, w.kaufVorteil);
      if (w.offeneAuftraege || eigeneTaetigkeit) tipp('w-auftraege', 'frist', 'wechsel', w.offeneAuftraege ? `Privatkunden erst ab 1.1.${J} beliefern: ${euro(w.offeneAuftraege)}` : `Leistungen an Privatkunden erst ab 1.1.${J}`,
        `Entscheidend ist, wann du die Leistung erbringst, nicht wann der Kunde zahlt. Was du ${fall.jahr} noch erbringst, kostet Umsatzsteuer, auch bei Zahlung im neuen Jahr. Ab ${J} bleibt der volle Preis bei dir. Bei Geschäftskunden macht es keinen Unterschied.`, w.offeneAuftraege);
    }
    if (jahrLaeuft && w.vineUst) {
      const anteil = n(betriebe.find((b) => b.art === 'vineSo' || b.art === 'vine')?.vineAnteil ?? 100);
      tipp('w-vine-neu', 'frist', 'wechsel', 'Vine: neue Produkte erst im Januar', `Bestellst und bewertest du erst ab 1.1.${J}, fällt keine Umsatzsteuer mehr an. Je 100 € Warenwert sparst du rund ${euro((anteil * 19 / 119) * (1 - grenzsatz))}.`);
    }
    if (w.saldo) tipp('w-saldo', 'info', 'wechsel', `Der Wechsel ${w.saldo > 0 ? 'bringt' : 'kostet'} dich rund ${euro(Math.abs(w.saldo))} im Jahr`,
      `${w.vineUst ? `Umsatzsteuer auf Vine: ${euro(w.vineUst)} gespart, dafür fehlt sie als Abzug (${euro(w.vineSteuer)} mehr Einkommensteuer). ` : ''}${w.eigenUst ? `Umsatzsteuer auf Eigenverbrauch: ${euro(w.eigenUst)} gespart. ` : ''}${w.mietVorsteuer ? `Vorsteuer aus der Anlagenmiete: ${euro(w.mietVorsteuer)} fallen weg. ` : ''}Die Einspeisung ändert nichts, weil der Netzbetreiber die Umsatzsteuer bisher zusätzlich gezahlt hat. Die Voranmeldungen entfallen.${w.letztesQuartalFehlt ? ' Vine aus dem 4. Quartal fehlt noch, der Vorteil wird also eher größer.' : ''}${w.eigenFehlt ? ' Achtung: Dein Eigenverbrauch fehlt noch. Trage die kWh unter „Umsatzsteuer melden“ ein, sonst ist das Ergebnis zu schlecht.' : ''}${P.some((x) => n(x.brutto)) ? '' : ' Genau wird die Zahl erst, wenn der Lohn eingetragen ist.'}`);
    if (w.pflicht !== 'nein') tipp('w-grenze', 'pruefen', 'wechsel', 'Umsatzgrenze prüfen', `Kleinunternehmer kannst du ${J} nur sein, wenn dein Umsatz ${fall.jahr} höchstens 25.000 € betrug. Ohne Vine liegst du bei ${euro(w.umsatz)}, mit Vine bei ${euro(w.umsatzMitVine)}.`);
    if (w.berichtigungSumme) tipp('w-15a', 'pruefen', 'wechsel', `Bis zu ${euro(w.berichtigungSumme)} Vorsteuer zurückzahlen`,
      `${w.berichtigung.map((x) => `${x.name}: ${euro(x.betrag)}, noch ${x.rest} Monate`).join('; ')}. Das betrifft Käufe mit mehr als 1.000 € erstatteter Umsatzsteuer, verteilt über den Rest von fünf Jahren. Für ${J} wären es ${euro(w.berichtigungJahr)}. Trotz Kleinunternehmerstatus musst du das dem Finanzamt melden.`);
    if (pv && fall.pvModell === 'kauf' && String(fall.pvUst) !== '0' && (!fall.pvDatum || !n(fall.pvPreis))) tipp('w-pv-daten', 'pruefen', 'pv', 'Musst du Vorsteuer für die Photovoltaik zurückzahlen?', `Das hängt an Inbetriebnahme und Kaufpreis. Liegt die Inbetriebnahme beim Wechsel weniger als fünf Jahre zurück, fordert das Finanzamt einen Teil der erstatteten Umsatzsteuer zurück. Bei Anlagen, die ins Dach integriert sind, können es zehn Jahre sein. Trage beides hier ein.`);
    if (w.vineOffen) tipp('w-vine', 'pruefen', 'wechsel', `Vine und Umsatzsteuer ${fall.jahr}`,
      `In der Regelbesteuerung ist deine Rezension ein Tausch gegen Ware. Teils gilt der Umsatz als in Luxemburg ausgeführt, teils als hier steuerpflichtig. Dann ginge es für ${fall.jahr} um rund ${euro(w.vineRisiko)}, dazu kommt möglicherweise Umsatzsteuer auf privat behaltene Produkte. Bleib bei der bisherigen Behandlung oder kläre sie vor der Umsatzsteuererklärung. Ab ${J} erledigt sich die Frage für dich weitgehend.`);
    if (pv) tipp('w-pv', 'plan', 'wechsel', 'Netzbetreiber informieren', `Ab 1.1.${J} muss die Einspeisevergütung ohne Umsatzsteuer abgerechnet werden. Weist der Netzbetreiber sie weiter aus und du widersprichst nicht, schuldest du sie dem Finanzamt. Für den Strom aus ${fall.jahr} gilt noch die Umsatzsteuer, auch wenn die Abrechnung erst ${J} kommt.`);
    tipp('w-formal', 'plan', 'wechsel', 'Deine letzten Pflichten bei der Umsatzsteuer', `Gib die letzte Voranmeldung für ${fall.jahr} im Januar ab, mit Dauerfristverlängerung im Februar. Die Umsatzsteuererklärung ${fall.jahr} ist zusammen mit der Einkommensteuer bis ${datum(p.fristPflicht)} fällig.${eigeneTaetigkeit ? ` Rechnungen für Leistungen ab 1.1.${J} schreibst du ohne Umsatzsteuer und mit dem Hinweis auf die Steuerbefreiung für Kleinunternehmer.` : ''}`);
  } else if (fall.wPlan && (betriebe.length || pv)) {
    if (jahrLaeuft) {
      tipp('w-kauf', 'frist', 'wechsel', w.kaufVorsteuer ? `Kaufe erst ab 1.1.${J}: ${euro(w.kaufVorteil)} Vorteil` : `Größere Käufe erst ab 1.1.${J}`,
        `${w.kaufVorsteuer ? `In deinen geplanten Käufen stecken ${euro(w.kaufVorsteuer)} Umsatzsteuer. ` : ''}Die Umsatzsteuer bekommst du nur zurück, wenn du erst nach dem Wechsel beliefert wirst. Leiste vorher auch keine Anzahlung: Für sie gibt es ebenfalls keine Vorsteuer.`, w.kaufVorteil);
      tipp('w-auftraege', 'frist', 'wechsel', w.offeneAuftraege ? `Aufträge bis Silvester fertigstellen: ${euro(w.offeneAuftraege)}` : 'Aufträge für Privatkunden noch abschließen',
        `Entscheidend ist, wann die Leistung erbracht ist, nicht wann der Kunde zahlt. Was du bis 31.12.${fall.jahr} abschließt, bleibt ohne Umsatzsteuer. Halte das Leistungsdatum auf der Rechnung fest.`, w.offeneAuftraege);
    }
    if (w.pflicht !== 'ja') tipp('w-pflicht', 'pruefen', 'wechsel', w.pflicht === 'nein' ? 'Du müsstest gar nicht wechseln' : 'Ob du wechseln musst, hängt an Vine',
      `${w.pflicht === 'nein' ? `Dein Umsatz ${fall.jahr} liegt mit ${euro(w.umsatzMitVine)} (Vine mitgezählt) unter 25.000 €.` : `Ohne Vine liegst du bei ${euro(w.umsatz)}, mit Vine bei ${euro(w.umsatzMitVine)}. Die Grenze ist 25.000 €.`} Ein freiwilliger Wechsel bindet dich fünf Jahre.${n(fall.wPrivatkunden) || n(fall.wKosten) ? ` Nach deinen Schätzungen ${w.saldo >= 0 ? 'bringt' : 'kostet'} er im laufenden Betrieb rund ${euro(Math.abs(w.saldo))} pro Jahr.` : ''}`);
    if (w.berichtigungSumme) tipp('w-15a', 'plan', 'wechsel', `Bis zu ${euro(w.berichtigungSumme)} Vorsteuer nachholen`,
      `${w.berichtigung.map((x) => `${x.name}: ${euro(x.betrag)}`).join(', ')}. Das geht für Käufe mit mehr als 1.000 € Umsatzsteuer, verteilt über den Rest von fünf Jahren. Voraussetzung sind eine ordentliche Rechnung und die Nutzung für umsatzsteuerpflichtige Umsätze.`);
    if (w.vineOffen) tipp('w-vine', 'pruefen', 'wechsel', 'Kläre Vine vor dem Wechsel',
      `Als Regelbesteuerer ist deine Rezension ein Tausch gegen Ware. Fachleute sind uneins: Teils gilt der Umsatz als in Luxemburg ausgeführt (keine deutsche Umsatzsteuer, aber USt-IdNr. und Meldung), teils als hier steuerpflichtig. Dann ginge es bei gleichem Warenwert um rund ${euro(w.vineRisiko)} im Jahr, dazu kommt möglicherweise Umsatzsteuer auf privat behaltene Produkte. Frag dein Finanzamt schriftlich.`);
    if (pv) tipp('w-pv', 'plan', 'wechsel', 'Netzbetreiber informieren', `Ab 1.1.${J} gehört auf die Einspeisevergütung 19 % Umsatzsteuer. Teile deinem Netzbetreiber den Wechsel mit, dann zahlt er sie zusätzlich und du führst sie ab. ${fall.pvModell === 'miete' ? 'Aus der Miete kannst du dann Vorsteuer ziehen, dafür wird dein Eigenverbrauch umsatzsteuerpflichtig.' : String(fall.pvUst) === '0' ? 'Auf deinen Eigenverbrauch fällt bei einer Anlage mit 0 % normalerweise keine Umsatzsteuer an.' : 'Holst du dir Vorsteuer aus dem Kauf zurück, wird dafür dein Eigenverbrauch umsatzsteuerpflichtig.'}`);
    tipp('w-formal', 'plan', 'wechsel', 'Was sich im Alltag ändert', `Rechnungen ab Leistungsdatum 1.1.${J} mit 19 % oder 7 %, der Kleinunternehmer-Hinweis entfällt. Beantrage beim Finanzamt die Ist-Versteuerung, dann zahlst du Umsatzsteuer erst nach Zahlungseingang. Frag auch, ob du monatlich oder vierteljährlich voranmelden musst. Die Regelbesteuerung gilt für alle Tätigkeiten zusammen, auch für die Photovoltaik.`);
  } else if (fall.ustStatus === 'ku' && betriebe.length && w.pflicht === 'ja') tipp('ku-grenze', 'pruefen', 'wechsel', 'Kleinunternehmergrenze überschritten', `Dein Umsatz von ${euro(w.umsatz)} liegt über 25.000 €. Ab 1.1.${J} gilt für dich die Regelbesteuerung. Aktiviere hier den Wechsel, dann rechnen wir ihn durch.`);

  // ---------- Umsatzsteuer melden ----------
  if (fall.ustStatus === 'regel') {
    const u = umsatzsteuer(fall), abw = u.quartale.map((q, i) => ({ nr: i + 1, d: q.gemeldet ? q.gemeldet.zahllast - q.zahllast : 0 }));
    const liste = (l) => l.map((q) => `${q.nr}. Quartal ${euro(Math.abs(q.d), 2)}`).join(', ');
    const viel = abw.filter((q) => q.d > 1), wenig = abw.filter((q) => q.d < -1);
    if (wenig.length) tipp('ust-wenig', 'pruefen', 'ust', 'Zu wenig Umsatzsteuer gemeldet', `Nach deinen Eingaben fehlen: ${liste(wenig)}. Prüfe die Werte. Stimmen sie, musst du die Voranmeldung berichtigen.`);
    if (viel.length) tipp('ust-viel', 'info', 'ust', `${euro(viel.reduce((s, q) => s + q.d, 0))} zu viel Umsatzsteuer gemeldet`, `${liste(viel)}. Du brauchst die Voranmeldungen dafür nicht zu berichtigen. Mit den richtigen Jahreswerten in der Umsatzsteuererklärung bekommst du das Geld zurück.`);
    if (u.quartale.some((q) => q.preisFehlt)) tipp('ust-preis', 'pruefen', 'ust', 'Strompreis fehlt', 'Du hast Kilowattstunden ohne Preis eingetragen. Der Umsatz ist deshalb zu niedrig.');
    const vb = betriebe.find((b) => b.art === 'vine' || b.art === 'vineSo');
    if (vb && fall.quartale.every((q) => n(q.vine)) && Math.abs(u.uebernahme.vineWert - n(vb.vineWert)) > 1) tipp('ust-vine', 'pruefen', 'ust', 'Vine: Quartale und Jahreswert passen nicht zusammen', `Die Quartale ergeben ${euro(u.uebernahme.vineWert, 2)}, bei der Einkommensteuer stehen ${euro(n(vb.vineWert), 2)}. Stornos fehlen oft in früh heruntergeladenen Tabellen. Maßgeblich ist die Tabelle für das ganze Jahr.`);
  }

  // ---------- Familie ----------
  const kinder = fall.kinder.filter((k) => kindMonate(k, fall.jahr) > 0);
  if (!fall.verheiratet && kinder.length && !fall.alleinerziehend) {
    const v = wert((f) => { f.alleinerziehend = true; });
    if (v >= 1) tipp('alleinerz', 'geld', 'person', 'Lebst du allein mit deinem Kind?',
      `Dann steht dir der Entlastungsbetrag für Alleinerziehende zu. Das sind ${euro(v)}. Voraussetzung: Keine weitere erwachsene Person führt mit dir den Haushalt.`, v);
  }
  fall.kinder.forEach((k, i) => {
    const alter = alterAmJahresende(k, fall.jahr), name = rufname(k) || `Kind ${i + 1}`;
    if (alter === null) { tipp(`geburt-${i}`, 'pruefen', 'kinder', `${name}: Geburtsdatum fehlt`, 'Ohne Datum wird das Kind nicht berücksichtigt.'); return; }
    if (alter >= 0 && alter <= 14 && !n(k.betreuung)) {
      const v = wert((f) => { f.kinder[i].betreuung = 1000; });
      if (v >= 1) tipp(`betreuung-${i}`, 'geld', 'kinder', `${name}: Betreuungskosten fehlen`,
        `Je 1.000 € für ${alter < 6 ? 'Kita, Tagesmutter' : 'Hort, Ferienbetreuung'} oder Babysitter bekommst du ${euro(v)} zurück. Auch Fahrtkosten der Großeltern zählen, wenn ihr sie schriftlich vereinbart und überweist.`, v);
    }
    if (kindMonate(k, fall.jahr) && (n(k.gdb) || k.hilflos)) {
      const v = -wert((f) => { f.kinder[i].gdb = '0'; f.kinder[i].hilflos = false; });
      if (v >= 1) tipp(`kind-gdb-${i}`, 'info', 'kinder', `${name}: Pauschbetrag bringt euch ${euro(v)}`, `Beantrage in der Anlage Kind die Übertragung auf dich${fall.verheiratet ? ' und deine Partnerin oder deinen Partner' : ''}. Der Bescheid muss für ${fall.jahr} gelten. Neue oder geänderte Feststellungen übermittelt die Behörde seit 2026 elektronisch, dafür braucht sie die Steuer-ID. Arzt- und Therapiekosten sowie Hilfsmittel kannst du zusätzlich unter „Gesundheit und Hilfe“ eintragen.`);
      if (!n(fall.pflegegrad)) {
        const pf = wert((f) => { f.pflegegrad = '2'; });
        if (pf >= 1) tipp(`kind-pflege-${i}`, 'geld', 'gesundheit', `Hat ${name} einen Pflegegrad?`, `Er wird unabhängig vom Grad der Behinderung festgestellt. Pflegst du dein Kind selbst, bringt schon Pflegegrad 2 zusätzlich ${euro(pf)}. Voraussetzung ist, dass du kein Geld dafür erhältst. Pflegegeld für das eigene Kind mit Behinderung schadet nicht.`, pf);
      }
    }
    if (n(k.betreuung) > p.betreuungMax / p.betreuungSatz) tipp(`betreuung-max-${i}`, 'egal', 'kinder', `${name}: Höchstbetrag erreicht`,
      `Von ${euro(n(k.betreuung))} zählen höchstens ${euro(p.betreuungMax / p.betreuungSatz)}. Weitere Belege brauchst du nicht zu suchen.`);
    if (alter >= 18 && alter <= 25 && !k.inAusbildung) {
      const v = wert((f) => { f.kinder[i].inAusbildung = true; f.kinder[i].auswaerts = true; });
      if (v >= 1) tipp(`ausbildung-${i}`, 'geld', 'kinder', `${name} ist ${alter}: Ausbildung oder Studium?`,
        `Dann läuft der Kinderfreibetrag weiter. Wohnt ${name} dafür auswärts, bringt das zusammen bis zu ${euro(v)}.`, v);
    } else if (alter >= 18 && k.inAusbildung && !k.auswaerts) {
      const v = wert((f) => { f.kinder[i].auswaerts = true; });
      if (v >= 1) tipp(`auswaerts-${i}`, 'geld', 'kinder', `Wohnt ${name} auswärts?`, `Der Ausbildungsfreibetrag brächte dir ${euro(v)}. Ein WG-Zimmer am Studienort genügt.`, v);
    }
    if (alter >= 25 && !n(fall.unterhalt)) {
      const v = wert((f) => { f.unterhalt = 1000; });
      if (v >= 1) tipp(`unterhalt-${i}`, 'geld', 'gesundheit', `Unterstützt du ${name} noch?`,
        `Ab 25 gibt es kein Kindergeld mehr, dafür zählt Unterhalt. Je 1.000 € wären das ${euro(v)}. Eigene Einkünfte und Vermögen von ${name} mindern den Betrag.`, v);
    }
  });
  if (kinder.length) {
    if (h.mitFreibetrag) tipp('kfb', 'info', 'kinder', `Kinderfreibetrag schlägt Kindergeld um ${euro(h.steuerOhne - h.steuerMit - h.kindergeld)}`,
      'Das Finanzamt prüft das automatisch. Du musst nur die Anlage Kind für jedes Kind abgeben.');
    else tipp('kindergeld', 'info', 'kinder', 'Kindergeld ist für dich günstiger',
      `Der Freibetrag brächte ${euro(h.steuerOhne - h.steuerMit)}, das Kindergeld ${euro(h.kindergeld)}. Die Anlage Kind lohnt trotzdem: Sie ist Voraussetzung für Betreuungskosten und senkt Soli und Kirchensteuer.`);
  }
  if (kinder.some((k) => alterAmJahresende(k, fall.jahr) < 12) && P.some((x) => n(x.brutto)) && P.every((x) => !lohnersatzSumme(x))) tipp('kinderkrank', 'info', 'ersatz', 'Kinderkrankengeld bekommen?',
    'Hat eure Krankenkasse Kinderkrankengeld gezahlt, trag es ein. Es ist steuerfrei, erhöht aber den Steuersatz, und das Finanzamt erfährt den Betrag automatisch. Ab 410 € müsst ihr eine Erklärung abgeben.');
  if (basis.vergleich) {
    const d = basis.vergleich.zusammen - basis.vergleich.einzel;
    tipp('veranlagung', 'info', 'person', Math.abs(d) < 1 ? 'Gemeinsam oder getrennt: kein Unterschied' : `${d > 0 ? 'Gemeinsam' : 'Getrennt'} abgeben bringt ${euro(Math.abs(d))} mehr`,
      `Zusammenveranlagung ergibt ${euro(basis.vergleich.zusammen)}, Einzelveranlagung ${euro(basis.vergleich.einzel)}. Haushalt und Kinder sind dabei je zur Hälfte verteilt.`);
  }

  // ---------- Haushalt ----------
  if (!n(fall.handwerker) && !n(fall.dienstleistungen)) {
    const v = wert((f) => { f.dienstleistungen = 200; });
    if (v >= 1) tipp('nebenkosten', 'geld', 'haushalt', fall.wohnen === 'miete' ? 'Schau in deine Nebenkostenabrechnung' : 'Schornsteinfeger, Wartung, Gartenpflege?',
      fall.wohnen === 'miete'
        ? `Hausmeister, Treppenreinigung, Winterdienst und Wartungen zählen auch für Mieter. Stehen dort zusammen 200 €, bekommst du ${euro(v)} direkt von der Steuer ab.`
        : `Von den Arbeitskosten gehen 20 % direkt von deiner Steuer ab. Aus 200 € werden ${euro(v)}.`, v);
  }
  const hwMax = p.handwerkerMax / 0.2;
  if (n(fall.handwerker) > hwMax) tipp('hw-max', 'plan', 'haushalt', `${euro(n(fall.handwerker) - hwMax)} Handwerkerkosten verfallen`,
    `Pro Jahr zählen höchstens ${euro(hwMax)}. Maßgeblich ist das Datum deiner Überweisung. Bei großen Aufträgen kannst du mit einer Abschlagszahlung vor und dem Rest nach Silvester beide Jahre nutzen.`);
  if (h.ermaessigungVerfallen > 0) tipp('erm-verfall', 'egal', 'haushalt', `${euro(h.ermaessigungVerfallen)} Steuerermäßigung verfallen`,
    'Deine Einkommensteuer ist bereits bei null. Weitere Haushalts- und Handwerkerrechnungen helfen dir für dieses Jahr nicht.');

  // ---------- Gesundheit ----------
  if (h.krankheit > 0 && !h.krankheitAbzug) tipp('krank-egal', 'egal', 'gesundheit', `Krankheitskosten wirken bei dir erst ab ${euro(h.zumutbar)}`,
    `Das ist deine persönliche zumutbare Belastung. Du liegst bei ${euro(h.krankheit)}, es fehlen ${euro(h.zumutbar - h.krankheit)}. Bezahle größere Posten wie Zahnersatz und Brille möglichst im selben Jahr.`);
  if (h.krankheitAbzug > 0) {
    const v = wert((f) => { f.krankheit = n(f.krankheit) + 100; });
    if (v >= 1) tipp('krank-mehr', 'geld', 'gesundheit', 'Jetzt zählt jede Quittung aus der Apotheke',
      `Du liegst über deiner Grenze von ${euro(h.zumutbar)}. Je weitere 100 € bekommst du ${euro(v)}. Denk an Fahrten zu Ärzten, Zuzahlungen und Brillen. Rezeptfreies braucht eine ärztliche Verordnung.`, v);
  }

  // ---------- Kapital ----------
  P.forEach((x, i) => {
    const steuer = n(x.kest) + n(x.kestSoli) + n(x.kestKirche);
    if (steuer && !n(x.kapitalErtrag)) tipp(`kap-${i}`, 'pruefen', 'kapital', `${vor(i)}Erträge fehlen`, 'Du hast einbehaltene Steuer eingetragen, aber keine Erträge. So rechnet das Ergebnis die volle Steuer als Erstattung.');
    if (x.kirche && n(x.kest) && !n(x.kestKirche)) tipp(`kap-kirche-${i}`, 'pruefen', 'kapital', `${vor(i)}Kirchensteuer auf Kapitalerträge fehlt`,
      'Hat die Bank keine einbehalten, zum Beispiel wegen eines Sperrvermerks, musst du die Anlage KAP abgeben.');
  });
  if (P.some((x) => n(x.kapitalErtrag))) {
    const v = -wert((f) => f.personen.forEach((x) => { x.kapitalErtrag = x.kest = x.kestSoli = x.kestKirche = 0; }));
    if (v >= 1) tipp('kap-lohnt', 'info', 'kapital', `Die Anlage KAP bringt dir ${euro(v)}`,
      h.guenstiger ? 'Dein Steuersatz liegt unter 25 %. Beantrage in der Anlage KAP die Günstigerprüfung für sämtliche Kapitalerträge.'
        : 'Dein Sparerpauschbetrag wurde bei der Bank nicht voll genutzt. Beantrage in der Anlage KAP die Überprüfung des Steuereinbehalts und passe den Freistellungsauftrag an.');
    else if (v > -1) tipp('kap-egal', 'egal', 'kapital', 'Die Anlage KAP bringt dir nichts', 'Die Bank hat genau richtig abgerechnet. Ist auch die Kirchensteuer einbehalten, kannst du die Anlage weglassen.');
  }

  // ---------- Fristen und Planung ----------
  const klassen = P.map((x) => String(x.steuerklasse));
  const gruende = [];
  if (P.some((x) => lohnersatzSumme(x) > 410)) gruende.push('mehr als 410 € Lohnersatzleistungen');
  if (P.some((x) => x.mehrereJobs)) gruende.push('mehrere Arbeitgeber gleichzeitig');
  if (fall.verheiratet && P.every((x) => n(x.brutto)) && klassen.some((k) => ['3', '5', '4F'].includes(k))) gruende.push(`Steuerklassen ${klassen.map((k) => k.replace('F', ' mit Faktor')).join(' und ')}`);
  if (betriebe.length && (h.neben > 410 || !P.some((x) => n(x.brutto)))) gruende.push('steuerpflichtige Nebeneinkünfte');
  if (jahrLaeuft) tipp('vorlaeufig', 'info', 'lohn', `Das Jahr ${fall.jahr} läuft noch`,
    'Abgeben kannst du erst im neuen Jahr, wenn alle Bescheinigungen da sind. Private Ausgaben, die du bis 31. Dezember bezahlst, zählen noch mit.');
  if (gruende.length) {
    const spaet = tagHeute > p.fristPflicht;
    tipp('pflicht', spaet ? 'pruefen' : 'info', 'person', spaet ? `Deine Abgabefrist war am ${datum(p.fristPflicht)}` : `Du musst bis ${datum(p.fristPflicht)} abgeben`,
      `Grund: ${gruende.join(', ')}. ${spaet ? `Gib möglichst bald ab, falls das noch nicht passiert ist. ${basis.erstattung < 0 ? 'Bei einer Nachzahlung kostet Verspätung mindestens 25 € pro angefangenem Monat, sobald das Finanzamt einen Zuschlag festsetzt.' : 'Einen Verspätungszuschlag kann das Finanzamt trotz Erstattung festsetzen.'}` : ''} Mit Steuerberatung oder Lohnsteuerhilfeverein gilt der ${datum(p.fristBerater)}.`);
  } else tipp('freiwillig', 'info', 'person', `Zeit bis ${datum(p.fristFreiwillig)}`,
    `Nach deinen Angaben gibst du freiwillig ab.${basis.erstattung < 0 ? ` Bei ${euro(-basis.erstattung)} Nachzahlung lohnt sich das nicht. Prüfe erst, ob einer der anderen Pflichtgründe zutrifft, zum Beispiel ein Freibetrag beim Lohnsteuerabzug.` : ' Hattest du einen Freibetrag beim Lohnsteuerabzug oder Nebeneinkünfte über 410 €, bist du trotzdem verpflichtet.'}`);

  P.forEach((x, i) => {
    if (!n(x.brutto)) return;
    const mehr = wkVon(i).imVergleich - wkVon(i).pausch;
    if (mehr <= 600 || wkVon(i).pausch < p.arbeitnehmerPauschbetrag) return;
    const v = -wert((f) => { Object.assign(f.personen[i], { wegTage: 0, oepnvKosten: 0, homeofficeTage: 0, arbeitsmittel: 0, fortbildung: 0, bewerbung: 0, telefonMonat: 0, konto: 0, reise8h: 0, reise24h: 0, reiseKm: 0, reiseKosten: 0, dhMiete: 0, dhFahrten: 0, umzug: false, umzugKosten: 0, sonstigeWk: 0 }); });
    if (v >= 100) tipp(`freibetrag-${i}`, 'plan', 'arbeit', `${vor(i)}Rund ${euro(v / 12)} mehr Netto im Monat`,
      `Bleiben deine Ausgaben ähnlich, trag ${euro(mehr)} als Freibetrag beim Finanzamt ein (Antrag auf Lohnsteuer-Ermäßigung). Dann wartest du nicht auf die Erstattung. Danach bist du zur Abgabe verpflichtet.`);
  });

  const rang = { frist: -1, pruefen: 0, geld: 1, info: 2, plan: 3, egal: 4 };
  return liste.sort((a, b) => rang[a.art] - rang[b.art] || b.wert - a.wert);
}
