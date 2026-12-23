// Kleiner Leser für Excel-Dateien (.xlsx): erstes Tabellenblatt als Zeilen [{ A: { v, f }, B: … }].
const MAX = 60e6;
async function entpacke(teil) {
  const leser = new Blob([teil]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), stuecke = [];
  for (let summe = 0; ;) {
    const { done, value } = await leser.read();
    if (done) break;
    if ((summe += value.length) > MAX) { await leser.cancel(); throw new Error('Die Excel-Datei ist zu groß.'); }
    stuecke.push(value);
  }
  return new Blob(stuecke).text();
}
const text = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|amp);/gi, (_, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e.toLowerCase()]));
const texte = (xml) => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map((m) => text(m[1] || '')).join('');

export async function liesXlsx(bytes) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), falsch = () => new Error('Das ist keine lesbare Excel-Datei (.xlsx).');
  let ende = bytes.length - 22;
  while (ende >= 0 && d.getUint32(ende, true) !== 0x06054b50) ende--;
  if (ende < 0) throw falsch();
  const eintraege = new Map();
  try {
    for (let i = 0, p = d.getUint32(ende + 16, true); i < d.getUint16(ende + 10, true); i++) {
      if (d.getUint32(p, true) !== 0x02014b50) throw falsch();
      const nl = d.getUint16(p + 28, true);
      eintraege.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nl)), { art: d.getUint16(p + 10, true), laenge: d.getUint32(p + 20, true), ort: d.getUint32(p + 42, true) });
      p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
  } catch { throw falsch(); }
  const datei = async (name) => {
    const e = eintraege.get(name);
    if (!e) return '';
    const start = e.ort + 30 + d.getUint16(e.ort + 26, true) + d.getUint16(e.ort + 28, true), teil = bytes.subarray(start, start + e.laenge);
    return e.art === 0 ? new TextDecoder().decode(teil) : entpacke(teil);
  };
  const blatt = [...eintraege.keys()].filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0];
  if (!blatt) throw falsch();
  const [woerter, xml] = await Promise.all([datei('xl/sharedStrings.xml'), datei(blatt)]);
  const liste = [...woerter.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => texte(m[1] || ''));
  return [...xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map(([, zeile = '']) => Object.fromEntries(
    [...zeile.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(([, attr, inhalt = '']) => {
      const typ = /\bt="(\w+)"/.exec(attr)?.[1], v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inhalt)?.[1], f = /<f\b[^>]*>([\s\S]*?)<\/f>/.exec(inhalt)?.[1];
      const wert = typ === 's' ? liste[+v] : typ === 'inlineStr' ? texte(inhalt) : typ === 'str' ? text(v || '') : v === undefined ? '' : Number(v);
      return [/\br="([A-Z]+)/.exec(attr)?.[1] || '?', { v: wert, f: f && text(f) }];
    })));
}
