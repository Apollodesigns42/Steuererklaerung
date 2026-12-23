// PDF → Zeilen mit linker und rechter Spalte. Läuft vollständig auf diesem PC.
const GRENZE = 0.535, RAND = 0.13, LUECKE = 0.012, KOPF = 0.085; // Kopfzeile mit Finanzamt und Steuernummer // Spaltengrenze und linker Rand mit Zeilennummern, Anteil der Seitenbreite

/** Wörter mit { t, x, x2, y, h } (Anteile der Seitenbreite) zu Zeilen gruppieren. */
export function zuZeilen(woerter) {
  const zeilen = [];
  for (const w of woerter.filter((x) => x.t.trim()).sort((a, b) => a.y - b.y)) {
    const z = zeilen.find((q) => Math.abs(q.y - w.y) < Math.max(q.h, w.h) * 0.5);
    if (z) z.w.push(w); else zeilen.push({ y: w.y, h: w.h, w: [w] });
  }
  return zeilen.sort((a, b) => a.y - b.y).map(({ w }) => {
    w.sort((a, b) => a.x - b.x);
    const text = (l) => l.map((x) => x.t).join(' ').replace(/\s+/g, ' ').trim();
    const i = w.findIndex((x) => x.x >= GRENZE);
    // Nur eine deutliche Lücke trennt Bezeichnung und Wert, sonst ist es eine breite Überschrift.
    if (i < 0 || (i > 0 && w[i].x - w[i - 1].x2 < LUECKE)) return { links: text(w), rechts: '' };
    return { links: text(w.slice(0, i)), rechts: text(w.slice(i)) };
  });
}

/** allgemein = ganze Seite als Text lesen, höchstens drei Seiten (Rechnungen). */
export async function liesPdf(datei, fortschritt, allgemein = false) {
  const pdfjs = await import('../vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
  const laden = pdfjs.getDocument({ data: new Uint8Array(await datei.arrayBuffer()), isEvalSupported: false });
  let pdf;
  try { pdf = await laden.promise; } catch { throw new Error('Die Datei lässt sich nicht als PDF öffnen.'); }
  const arbeiter = [];
  try {
    const anzahl = allgemein ? Math.min(3, pdf.numPages) : pdf.numPages;
    if (anzahl > 60) throw new Error('Das PDF hat mehr als 60 Seiten. Wähle das ELSTER-Übertragungsprotokoll aus.');
    const seiten = Array(anzahl);
    let naechste = 1, fertig = 0;
    const lauf = async () => {
      let ocr;
      while (naechste <= anzahl) {
        const nr = naechste++, seite = await pdf.getPage(nr), v = seite.getViewport({ scale: 1 });
        const text = (await seite.getTextContent()).items.filter((i) => i.str?.trim());
        if (text.length > 3) {
          seiten[nr - 1] = zuZeilen(text.map((i) => ({ t: i.str, x: i.transform[4] / v.width, x2: (i.transform[4] + i.width) / v.width, y: (v.height - i.transform[5]) / v.width, h: i.height / v.width })).filter((w) => allgemein || w.x > RAND || w.y < KOPF));
        } else {
          if (!ocr) { ocr = await starteOcr(allgemein); arbeiter.push(ocr); }
          seiten[nr - 1] = await liesBild(ocr, seite, allgemein);
        }
        fortschritt(++fertig, anzahl);
      }
    };
    // Höchstens drei Seiten gleichzeitig, damit der PC bedienbar bleibt
    const n = Math.max(1, Math.min(3, anzahl, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
    await Promise.all(Array.from({ length: n }, lauf));
    return seiten.flat();
  } finally {
    await Promise.allSettled(arbeiter.map((a) => a.terminate()));
    await laden.destroy();
  }
}

async function starteOcr(allgemein) {
  const { default: T } = await import('../vendor/tesseract.esm.min.js');
  const a = await T.createWorker('deu', 1, { workerPath: '/vendor/worker.min.js', workerBlobURL: false, corePath: '/vendor/tesseract-core.wasm.js', langPath: '/vendor', cacheMethod: 'none' });
  await a.setParameters({ tessedit_pageseg_mode: allgemein ? '3' : '6' });
  return a;
}

async function liesBild(ocr, seite, allgemein) {
  // 300 dpi bei A4. Manche Scan-Programme legen riesige Seiten an, dann wird entsprechend weniger vergrößert.
  const roh = seite.getViewport({ scale: 1 }), v = seite.getViewport({ scale: Math.min(300 / 72, 3508 / Math.max(roh.width, roh.height)) }), ab = allgemein ? 0 : Math.round(v.width * RAND);
  const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
  const g = c.getContext('2d', { willReadFrequently: true });
  await seite.render({ canvasContext: g, canvas: c, viewport: v }).promise;
  // Linken Rand weiß füllen und das hellgraue Wasserzeichen entfernen
  const bild = g.getImageData(0, 0, c.width, c.height), p = bild.data;
  const unterKopf = Math.round(v.width * KOPF) * c.width;
  for (let i = 0; i < p.length; i += 4) if ((!allgemein && p[i] > 150) || (i / 4 > unterKopf && (i / 4) % c.width < ab)) p[i] = p[i + 1] = p[i + 2] = 255;
  g.putImageData(bild, 0, 0);
  return erkenne(ocr, c);
}

/** Foto oder Scan (JPG, PNG) lesen. */
export async function liesFoto(datei) {
  const bild = await createImageBitmap(datei), f = Math.min(1, 3500 / Math.max(bild.width, bild.height));
  const c = document.createElement('canvas'); c.width = Math.round(bild.width * f); c.height = Math.round(bild.height * f);
  c.getContext('2d').drawImage(bild, 0, 0, c.width, c.height);
  const ocr = await starteOcr(true);
  try { return await erkenne(ocr, c); } finally { await ocr.terminate(); }
}

async function erkenne(ocr, c) {
  const breite = c.width;
  let data;
  try { ({ data } = await ocr.recognize(c, {}, { blocks: true })); }
  catch (e) { console.error(e); throw new Error('Der Text im Bild war nicht lesbar. Scanne die Rechnung noch einmal oder trage sie von Hand ein.'); }
  c.width = 0;
  const woerter = (data.blocks || []).flatMap((b) => b.paragraphs).flatMap((a) => a.lines).flatMap((l) => l.words.map((w) => ({
    t: w.text, x: w.bbox.x0 / breite, x2: w.bbox.x1 / breite, y: (l.bbox.y0 + l.bbox.y1) / 2 / breite, h: (l.bbox.y1 - l.bbox.y0) / breite })));
  return zuZeilen(woerter);
}
