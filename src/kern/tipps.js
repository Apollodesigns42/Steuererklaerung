import { PARAMETER } from './parameter.js';
import { rechne, kindMonate, alterAmJahresende, entfernungspauschale } from './rechner.js';

export const euro = (x, stellen = 0) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: stellen, maximumFractionDigits: stellen }).format(x);
const datum = (iso) => iso.split('-').reverse().map(Number).join('.');
const n = (x) => +x || 0;

export const erwarteteTage = (x) => Math.max(0, Math.round(n(x.wochentage) * 50 - n(x.urlaub) - n(x.krank)));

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
  const wer = (i) => P[i].name || (i ? 'Person 2' : 'Du');
  const vor = (i) => (fall.verheiratet ? `${wer(i)}: ` : '');
  const bescheidVon = (i) => (basis.art === 'einzel' ? basis.bescheide[i] : h);
  const wkVon = (i) => (basis.art === 'einzel' ? basis.bescheide[i].wk[0] : h.wk[i]);

  if (!P.some((x) => n(x.brutto))) return liste;

  if (P.some((x) => x.andereEinkuenfte)) tipp('umfang', 'pruefen', 'person', 'Das Ergebnis ist unvollständig',
    'Renten, Vermietung, Selbstständigkeit, Gewerbe und Auslandseinkünfte kann Steuerlotse noch nicht berechnen. Nutze die Werte hier nur für die übrigen Teile.');

  // ---------- Arbeit ----------
  P.forEach((x, i) => {
    if (!n(x.brutto)) return;
    const wk = wkVon(i), luecke = wk.pausch - wk.imVergleich;
    const tage = erwarteteTage(x), belegt = n(x.wegTage) + n(x.homeofficeTage), offen = tage - belegt;

    if (belegt > tage + 5) tipp(`tage-viel-${i}`, 'pruefen', 'arbeit', `${vor(i)}${belegt} Arbeitstage sind mehr als plausibel`,
      `Bei ${x.wochentage} Tagen pro Woche, ${n(x.urlaub)} Urlaubs- und ${n(x.krank)} Fehltagen bleiben rund ${tage} Arbeitstage. Eingetragen sind ${n(x.wegTage)} Fahrtage und ${n(x.homeofficeTage)} Tage im Homeoffice. Das Finanzamt fragt hier gern nach.`);
    else if (offen >= 10) {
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
    if (n(x.brutto) > 25000 && !n(x.lohnsteuer)) tipp(`lst-${i}`, 'pruefen', 'lohn', `${vor(i)}Lohnsteuer fehlt`,
      'Bei deinem Bruttolohn wurde mit großer Wahrscheinlichkeit Lohnsteuer einbehalten. Ohne sie zeigt das Ergebnis eine viel zu hohe Nachzahlung.');
    if (x.beamter && n(x.ruerup)) tipp(`beamte-${i}`, 'pruefen', 'vorsorge', `${vor(i)}Basisrente bei Beamten`,
      'Für Beamte kürzt das Finanzamt den Höchstbetrag. Steuerlotse rechnet diese Kürzung noch nicht, bei hohen Beiträgen ist die echte Erstattung kleiner.');
    if (n(x.geburtsjahr) && n(x.geburtsjahr) <= fall.jahr - 65) tipp(`alter-${i}`, 'pruefen', 'person', `${vor(i)}Altersentlastungsbetrag nicht enthalten`,
      'Dir steht ein zusätzlicher Freibetrag zu, den das Finanzamt automatisch abzieht. Dein echtes Ergebnis fällt etwas besser aus.');
    if (n(x.lohnersatz)) {
      const v = -wert((f) => { f.personen[i].lohnersatz = 0; });
      if (v < -1) tipp(`progression-${i}`, 'info', 'lohn', `${vor(i)}${euro(n(x.lohnersatz))} Lohnersatz kosten dich ${euro(-v)}`,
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

  // ---------- Familie ----------
  const kinder = fall.kinder.filter((k) => kindMonate(k, fall.jahr) > 0);
  if (!fall.verheiratet && kinder.length && !fall.alleinerziehend) {
    const v = wert((f) => { f.alleinerziehend = true; });
    if (v >= 1) tipp('alleinerz', 'geld', 'person', 'Lebst du allein mit deinem Kind?',
      `Dann steht dir der Entlastungsbetrag für Alleinerziehende zu. Das sind ${euro(v)}. Voraussetzung: Keine weitere erwachsene Person führt mit dir den Haushalt.`, v);
  }
  fall.kinder.forEach((k, i) => {
    const alter = alterAmJahresende(k, fall.jahr), name = k.name || `Kind ${i + 1}`;
    if (alter === null) { tipp(`geburt-${i}`, 'pruefen', 'kinder', `${name}: Geburtsdatum fehlt`, 'Ohne Datum wird das Kind nicht berücksichtigt.'); return; }
    if (alter >= 0 && alter <= 14 && !n(k.betreuung)) {
      const v = wert((f) => { f.kinder[i].betreuung = 1000; });
      if (v >= 1) tipp(`betreuung-${i}`, 'geld', 'kinder', `${name}: Betreuungskosten fehlen`,
        `Je 1.000 € für ${alter < 6 ? 'Kita, Tagesmutter' : 'Hort, Ferienbetreuung'} oder Babysitter bekommst du ${euro(v)} zurück. Auch Fahrtkosten der Großeltern zählen, wenn ihr sie schriftlich vereinbart und überweist.`, v);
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
  if (P.some((x) => n(x.lohnersatz) > 410)) gruende.push('mehr als 410 € Lohnersatzleistungen');
  if (P.some((x) => x.mehrereJobs)) gruende.push('mehrere Arbeitgeber gleichzeitig');
  if (fall.verheiratet && P.every((x) => n(x.brutto)) && klassen.some((k) => ['3', '5', '4F'].includes(k))) gruende.push(`Steuerklassen ${klassen.map((k) => k.replace('F', ' mit Faktor')).join(' und ')}`);
  const tagHeute = `${heute.getFullYear()}-${String(heute.getMonth() + 1).padStart(2, '0')}-${String(heute.getDate()).padStart(2, '0')}`;
  if (heute.getFullYear() <= fall.jahr) tipp('vorlaeufig', 'info', 'lohn', `Das Jahr ${fall.jahr} läuft noch`,
    'Abgeben kannst du erst im neuen Jahr, wenn dein Arbeitgeber die Daten gemeldet hat. Ausgaben, die du bis 31. Dezember bezahlst, zählen noch mit.');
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

  const rang = { pruefen: 0, geld: 1, info: 2, plan: 3, egal: 4 };
  return liste.sort((a, b) => rang[a.art] - rang[b.art] || b.wert - a.wert);
}
