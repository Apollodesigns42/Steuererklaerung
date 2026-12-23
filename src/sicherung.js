import { scrypt, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { promisify } from 'node:util';

const KENNUNG = Buffer.from('LOTSE1');
const schluessel = (passwort, salz) => promisify(scrypt)(passwort, salz, 32, { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 2 ** 20 });

export async function verschluessle(text, passwort) {
  const salz = randomBytes(16), iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', await schluessel(passwort, salz), iv);
  const inhalt = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([KENNUNG, salz, iv, c.getAuthTag(), inhalt]);
}
export async function entschluessle(b, passwort) {
  if (!b.subarray(0, 6).equals(KENNUNG)) throw new Error('Das ist keine Steuerlotse-Sicherung.');
  const d = createDecipheriv('aes-256-gcm', await schluessel(passwort, b.subarray(6, 22)), b.subarray(22, 34));
  d.setAuthTag(b.subarray(34, 50));
  try { return Buffer.concat([d.update(b.subarray(50)), d.final()]).toString('utf8'); }
  catch { throw new Error('Das Passwort ist falsch oder die Datei beschädigt.'); }
}
