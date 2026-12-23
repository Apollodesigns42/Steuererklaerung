const { contextBridge, ipcRenderer } = require('electron');
const ruf = (kanal) => (...a) => ipcRenderer.invoke(kanal, ...a);
contextBridge.exposeInMainWorld('lotse', {
  laden: ruf('laden'), speichern: ruf('speichern'), sichern: ruf('sichern'), wiederherstellen: ruf('wiederherstellen'), pdf: ruf('pdf'), belegliste: ruf('belegliste'),
  ordnerWaehlen: ruf('ordnerWaehlen'), ordnerListe: ruf('ordnerListe'), ordnerLesen: ruf('ordnerLesen'), ordnerOeffnen: ruf('ordnerOeffnen'),
});
