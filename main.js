import { app, BrowserWindow, ipcMain, dialog, protocol, net, safeStorage, session, shell } from 'electron';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { liste, lies, ablegen } from './ordner.js';
import { verschluessle, entschluessle } from './src/sicherung.js';

const wurzel = path.dirname(fileURLToPath(import.meta.url));
const quellen = path.join(wurzel, 'src');
const datei = () => path.join(app.getPath('userData'), 'steuerdaten.bin');
let fenster;

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (fenster) { if (fenster.isMinimized()) fenster.restore(); fenster.focus(); } });

app.commandLine.appendSwitch('lang', 'de');
// Chromium soll im Hintergrund nichts nachladen.
for (const s of ['disable-component-update', 'disable-background-networking', 'disable-domain-reliability']) app.commandLine.appendSwitch(s);

// Zusätzlich jede Namensauflösung sperren. Das Programm lädt nur eigene Dateien über app://.
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
app.commandLine.appendSwitch('no-proxy-server');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

app.whenReady().then(() => {
  // Nur beim Entwickeln unter Linux ohne Schlüsselbund. Das fertige Windows-Programm nutzt immer DPAPI.
  if (!app.isPackaged && process.platform === 'linux') safeStorage.setUsePlainTextEncryption(true);
  session.defaultSession.setSpellCheckerEnabled(false);
  // Das Programm braucht kein Internet: alles außer den eigenen Dateien blockieren.
  session.defaultSession.webRequest.onBeforeRequest((d, weiter) => weiter({ cancel: !/^(app|file|devtools|blob|data):/.test(d.url) }));
  protocol.handle('app', (anfrage) => {
    const ziel = path.normalize(path.join(quellen, decodeURIComponent(new URL(anfrage.url).pathname)));
    if (!ziel.startsWith(quellen + path.sep)) return new Response('Nicht gefunden', { status: 404 });
    return net.fetch(pathToFileURL(ziel).toString());
  });
  fenster = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 600, title: 'Steuerlotse', autoHideMenuBar: true,
    webPreferences: { preload: path.join(wurzel, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  fenster.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'https://www.elster.de/eportal/start') shell.openExternal(url);
    return { action: 'deny' };
  });
  fenster.webContents.on('will-navigate', (e) => e.preventDefault());
  // Vor dem Schließen letzte Eingaben sichern; nach 3 Sekunden trotzdem schließen.
  fenster.on('close', (e) => {
    e.preventDefault();
    const sichern = fenster.webContents.executeJavaScript('window.speichereJetzt?.()').then(() => schlange).catch(() => {});
    Promise.race([sichern, new Promise((ok) => setTimeout(ok, 3000))]).then(() => fenster.destroy());
  });
  fenster.loadURL('app://lokal/ui/index.html');
});
app.on('window-all-closed', () => app.quit());

// Schreibvorgänge nacheinander ausführen und erst komplett schreiben, dann austauschen.
let schlange = Promise.resolve();
ipcMain.handle('speichern', (_e, daten) => {
  const lauf = schlange.then(async () => {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Die Verschlüsselung des Betriebssystems ist nicht verfügbar.');
    await writeFile(`${datei()}.neu`, safeStorage.encryptString(JSON.stringify(daten)));
    await rename(`${datei()}.neu`, datei());
  });
  schlange = lauf.catch(() => {});
  return lauf;
});
ipcMain.handle('laden', async () => {
  if (!existsSync(datei())) return { daten: null };
  // Vorübergehendes Problem: Datei nicht anfassen, die Oberfläche speichert dann auch nichts.
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Die Verschlüsselung des Betriebssystems ist nicht verfügbar.');
  try {
    return { daten: JSON.parse(safeStorage.decryptString(await readFile(datei()))) };
  } catch {
    // Unlesbare Datei aufheben statt überschreiben.
    const kopie = datei().replace(/\.bin$/, `-unlesbar-${Date.now()}.bin`);
    await rename(datei(), kopie);
    return { daten: null, fehler: `Deine gespeicherten Daten ließen sich nicht entschlüsseln. Die Datei liegt jetzt hier: ${kopie}` };
  }
});

const filter = [{ name: 'Steuerlotse-Sicherung', extensions: ['steuer'] }];
// ---------- Arbeitsordner ----------
const ordnerDatei = () => path.join(app.getPath('userData'), 'arbeitsordner.json');
const arbeitsordner = async () => { try { return JSON.parse(await readFile(ordnerDatei(), 'utf8')).pfad || null; } catch { return null; } };
const mitOrdner = async (tun) => {
  const o = await arbeitsordner();
  if (!o) throw new Error('Es ist kein Arbeitsordner ausgewählt.');
  try { return await tun(o); } catch (e) {
    if (!existsSync(o)) throw new Error(`Der Arbeitsordner ist nicht erreichbar: ${o}`);
    throw e;
  }
};
ipcMain.handle('ordnerWaehlen', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(fenster, { title: 'Arbeitsordner auswählen', buttonLabel: 'Auswählen', properties: ['openDirectory', 'createDirectory'] });
  if (canceled) return false;
  await writeFile(ordnerDatei(), JSON.stringify({ pfad: filePaths[0] }));
  return true;
});
ipcMain.handle('ordnerListe', async () => {
  const pfad = await arbeitsordner();
  if (!pfad) return null;
  try { return { pfad, ...(await liste(pfad)) }; } catch { return { pfad, dateien: [], fehler: 'Der Ordner ist gerade nicht erreichbar. Ist das Laufwerk angeschlossen?' }; }
});
ipcMain.handle('ordnerLesen', (_e, rel) => mitOrdner((o) => lies(o, rel)));
ipcMain.handle('ordnerOeffnen', () => mitOrdner(async (o) => { const f = await shell.openPath(o); if (f) throw new Error(f); }));

/** Legt eine Datei im Arbeitsordner ab oder fragt nach dem Speicherort. Ergebnis: Pfad oder false. */
async function speichereDatei(name, endung, art, inhalt) {
  if (await arbeitsordner()) { const daten = await inhalt(); return mitOrdner((o) => ablegen(o, name, endung, daten)); }
  const { canceled, filePath } = await dialog.showSaveDialog(fenster, { defaultPath: `${name}.${endung}`, filters: [{ name: art, extensions: [endung] }] });
  if (canceled) return false;
  await writeFile(filePath, await inhalt());
  return filePath;
}
const NAMEN = { ergebnis: 'Ergebnis', elster: 'ELSTER-Liste' };
const jahrText = (j) => (/^20\d\d$/.test(String(j)) ? ` ${j}` : '');
ipcMain.handle('sichern', (_e, daten, passwort) => speichereDatei('Steuerlotse-Sicherung', 'steuer', filter[0].name, () => verschluessle(JSON.stringify(daten), passwort)));
ipcMain.handle('pdf', (_e, art, jahr) => speichereDatei(`${NAMEN[art] || 'Steuerlotse'}${jahrText(jahr)}`, 'pdf', 'PDF', () => fenster.webContents.printToPDF({ pageSize: 'A4', printBackground: true })));
ipcMain.handle('belegliste', (_e, text, jahr) => speichereDatei(`Belegliste${jahrText(jahr)}`, 'csv', 'CSV', async () => String(text)));
ipcMain.handle('wiederherstellen', async (_e, passwort) => {
  const { canceled, filePaths } = await dialog.showOpenDialog(fenster, { filters: filter, properties: ['openFile'] });
  if (canceled) return null;
  return JSON.parse(await entschluessle(await readFile(filePaths[0]), passwort));
});
