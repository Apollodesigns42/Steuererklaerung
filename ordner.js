// Arbeitsordner: Dateien auflisten, lesen und Exporte ablegen. Zugriff nur innerhalb des gewählten Ordners.
import { readdir, stat, readFile, writeFile, mkdir, realpath } from 'node:fs/promises';
import path from 'node:path';
export const EXPORT = 'Export';
const ARTEN = /\.(pdf|xlsx|jpe?g|png)$/i, TIEFE = 5, ANZAHL = 1000, GROESSE = 40e6;

export async function liste(ordner) {
  const dateien = [];
  let mehr = false;
  const lauf = async (rel, tiefe) => {
    for (const e of (await readdir(path.join(ordner, rel), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }))) {
      if (/^[.~]/.test(e.name) || (!rel && e.name === EXPORT)) continue;
      const ziel = path.join(rel, e.name);
      if (e.isDirectory()) { if (tiefe < TIEFE) await lauf(ziel, tiefe + 1).catch(() => {}); } // gesperrte Unterordner überspringen
      else if (e.isFile() && ARTEN.test(e.name)) {
        if (dateien.length >= ANZAHL) { mehr = true; return; }
        const s = await stat(path.join(ordner, ziel)).catch(() => null);
        if (s) dateien.push({ pfad: ziel, groesse: s.size });
      }
    }
  };
  await lauf('', 0);
  return { dateien, mehr };
}
export async function lies(ordner, rel) {
  const wurzel = await realpath(ordner), ziel = await realpath(path.resolve(wurzel, String(rel)));
  const innen = path.relative(wurzel, ziel);
  if (!innen || innen.startsWith('..') || path.isAbsolute(innen) || !ARTEN.test(ziel)) throw new Error('Diese Datei liegt nicht im Arbeitsordner.');
  if ((await stat(ziel)).size > GROESSE) throw new Error('Die Datei ist größer als 40 MB.');
  return readFile(ziel);
}
/** Speichert unter Export/ und überschreibt nie: bei gleichem Namen wird eine Nummer angehängt. */
export async function ablegen(ordner, name, endung, inhalt) {
  await stat(ordner); // fehlender Ordner soll auffallen, nicht neu entstehen
  const z = path.join(ordner, EXPORT);
  await mkdir(z, { recursive: true });
  for (let i = 1; ; i++) {
    const datei = path.join(z, `${name}${i > 1 ? ` (${i})` : ''}.${endung}`);
    try { await writeFile(datei, inhalt, { flag: 'wx' }); return datei; } catch (e) { if (e.code !== 'EEXIST' || i > 999) throw e; }
  }
}
