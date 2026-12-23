// Kopiert nur die nötigen Dateien der Texterkennung nach src/vendor. Läuft vor Start und Build.
import { cp, mkdir, rm } from 'node:fs/promises';
const n = 'node_modules/', z = 'src/vendor/', core = 'tesseract.js-core/tesseract-core-';
await rm(z, { recursive: true, force: true });
await mkdir(z, { recursive: true });
for (const [von, nach] of [
  ['pdfjs-dist/legacy/build/pdf.min.mjs', 'pdf.min.mjs'], ['pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'pdf.worker.min.mjs'], ['pdfjs-dist/legacy/build/pdf.renderer.min.mjs', 'pdf.renderer.min.mjs'], ['pdfjs-dist/LICENSE', 'pdfjs-LICENSE.txt'],
  ['tesseract.js/dist/tesseract.esm.min.js', 'tesseract.esm.min.js'], ['tesseract.js/dist/worker.min.js', 'worker.min.js'], ['tesseract.js/LICENSE.md', 'tesseract-LICENSE.txt'],
  [`${core}simd-lstm.wasm.js`, 'tesseract-core.wasm.js'], ['@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz', 'deu.traineddata.gz'],
]) await cp(n + von, z + nach);
