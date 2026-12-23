// Steuerwerte je Veranlagungsjahr. Beim Jahreswechsel hier ergänzen und die Tests laufen lassen.
const gemeinsam = {
  arbeitnehmerPauschbetrag: 1230,
  homeofficeTag: 6, homeofficeMax: 1260,
  ohneAutoMax: 4500,
  verpflegung8h: 14, verpflegung24h: 28, dienstreiseKm: 0.30,
  bewerbungOnline: 2.5, bewerbungPost: 8.5, // übliche Schätzwerte, nicht gesetzlich festgelegt
  zweitwohnungMonat: 1000,
  umzugBerechtigter: 964, umzugWeitere: 643,
  sparerPauschbetrag: 1000,
  sonderausgabenPauschbetrag: 36,
  sonstigeVorsorgeMax: 1900, sonstigeVorsorgeSelbst: 2800,
  betreuungSatz: 0.8, betreuungMax: 4800,
  schulgeldSatz: 0.3, schulgeldMax: 5000,
  erstausbildungMax: 6000,
  alleinerziehend: 4260, alleinerziehendWeiteres: 240,
  ausbildungsfreibetrag: 1200,
  unterhaltAnrechnungsfrei: 624,
  riesterMax: 2100,
  behinderung: { 0: 0, 20: 384, 30: 620, 40: 860, 50: 1140, 60: 1440, 70: 1780, 80: 2120, 90: 2460, 100: 2840 },
  hilflos: 7400,
  pflege: { 0: 0, 2: 600, 3: 1100, 4: 1800, 5: 1800 },
  minijobMax: 510, dienstleistungMax: 4000, handwerkerMax: 1200,
};

export const PARAMETER = {
  2025: {
    ...gemeinsam, jahr: 2025,
    tarif: { g: 12096, e2: 17443, e3: 68480, e4: 277825, a2: 932.30, a3: 176.64, c3: 1015.13, c4: 10911.92, c5: 19246.67 },
    soliFreigrenze: 19950,
    kinderfreibetrag: 9600, kindergeld: 255,
    kmBis20: 0.30, kmAb21: 0.38,
    gewerkschaftZusaetzlich: false,
    altersvorsorgeMax: 29344,
    parteiErmaessigungMax: 825, parteiSonderausgabeMax: 1650,
    bbgRente: 96600,
    fristPflicht: '2026-07-31', fristBerater: '2027-03-01', fristFreiwillig: '2029-12-31',
  },
  2026: {
    ...gemeinsam, jahr: 2026,
    tarif: { g: 12348, e2: 17799, e3: 69878, e4: 277825, a2: 914.51, a3: 173.10, c3: 1034.87, c4: 11135.63, c5: 19470.38 },
    soliFreigrenze: 20350,
    kinderfreibetrag: 9756, kindergeld: 259,
    kmBis20: 0.38, kmAb21: 0.38,
    gewerkschaftZusaetzlich: true,
    altersvorsorgeMax: 30826,
    parteiErmaessigungMax: 1650, parteiSonderausgabeMax: 3300,
    bbgRente: 101400,
    fristPflicht: '2027-08-02', fristBerater: '2028-02-29', fristFreiwillig: '2030-12-31',
  },
};

export const JAHRE = Object.keys(PARAMETER).map(Number);
export const LAENDER = ['Baden-Württemberg', 'Bayern', 'Berlin', 'Brandenburg', 'Bremen', 'Hamburg', 'Hessen',
  'Mecklenburg-Vorpommern', 'Niedersachsen', 'Nordrhein-Westfalen', 'Rheinland-Pfalz', 'Saarland', 'Sachsen',
  'Sachsen-Anhalt', 'Schleswig-Holstein', 'Thüringen'];
export const kirchensatz = (land) => (land === 'Bayern' || land === 'Baden-Württemberg' ? 0.08 : 0.09);
