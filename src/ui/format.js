/** Liest deutsche Zahleneingaben. Gibt null zurück, wenn die Eingabe keine Zahl ab 0 ist. */
export function zahl(text) {
  let s = String(text).replace(/[\s€]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d*)?$/.test(s) ? Number(s) : null;
}
export const zeige = (x, typ, gruppiert = true) => (x === 0 ? '' : new Intl.NumberFormat('de-DE', {
  useGrouping: gruppiert && typ === 'euro', minimumFractionDigits: typ === 'euro' && x % 1 ? 2 : 0, maximumFractionDigits: 2,
}).format(x));
