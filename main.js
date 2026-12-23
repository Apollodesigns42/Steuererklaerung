import { app, BrowserWindow, ipcMain, dialog, protocol, net, safeStorage, session, shell } from 'electron';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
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
ipcMain.handle('sichern', async (_e, daten, passwort) => {
  const { canceled, filePath } = await dialog.showSaveDialog(fenster, { defaultPath: 'Steuerlotse.steuer', filters: filter });
  if (canceled) return false;
  await writeFile(filePath, await verschluessle(JSON.stringify(daten), passwort));
  return true;
});
ipcMain.handle('wiederherstellen', async (_e, passwort) => {
  const { canceled, filePaths } = await dialog.showOpenDialog(fenster, { filters: filter, properties: ['openFile'] });
  if (canceled) return null;
  return JSON.parse(await entschluessle(await readFile(filePaths[0]), passwort));
});
ipcMain.handle('pdf', async () => {
  const { canceled, filePath } = await dialog.showSaveDialog(fenster, { defaultPath: 'Steuerlotse.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (canceled) return false;
  await writeFile(filePath, await fenster.webContents.printToPDF({ pageSize: 'A4', printBackground: true }));
  return true;
});
