/** Liest deutsche Zahleneingaben. Gibt null zurück, wenn die Eingabe keine Zahl ab 0 ist. */
function einzeln(text) {
  let s = String(text).replace(/[\s€]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d*)?$/.test(s) ? Number(s) : null;
}
export const zeige = (x, typ, gruppiert = true) => (x === 0 ? '' : new Intl.NumberFormat('de-DE', {
  useGrouping: gruppiert && typ === 'euro', minimumFractionDigits: typ === 'euro' && x % 1 ? 2 : 0, maximumFractionDigits: 2,
}).format(x));

/** Wie oben, zählt aber auch Posten zusammen: „120 + 45,50“. Ein offenes Plus am Ende stört beim Tippen nicht. */
export function zahl(text) {
  const teile = String(text).split('+');
  if (teile.length === 1) return einzeln(text);
  if (!teile.at(-1).trim()) teile.pop();
  const werte = teile.map((t) => (t.trim() ? einzeln(t) : null));
  return werte.includes(null) ? null : Math.round(werte.reduce((s, x) => s + x, 0) * 100) / 100;
}
