// Floor plan import in the browser: an image or PDF → pixels → detection (import/detect.js) → a house
// (import/electrical.js). fileToCanvas and canvasToDataUrl are ported from home_electrical_plans
// app/js/ui/importer.js (docs/provenance.md); pdf.js is loaded from a CDN only when a PDF is opened. Reading room
// names with OCR (Tesseract) as there follows later; imported rooms are named "Room n".
import { detectPlan } from '../import/detect.js';
import { fromFloor, scaleFloor, outsideSize } from '../import/electrical.js';

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';
const MAX_SIDE = 2400;

/** File → canvas (images directly, PDFs: first page at ~200 dpi). */
export async function fileToCanvas(file, { page = 1 } = {}) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const pdfjs = await import(PDFJS);
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const pg = await doc.getPage(Math.min(page, doc.numPages));
    const v0 = pg.getViewport({ scale: 1 });
    const scale = Math.min(200 / 72, MAX_SIDE / Math.max(v0.width, v0.height));
    const vp = pg.getViewport({ scale });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: ctx, viewport: vp }).promise;
    return c;
  }
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

/** Background image as a compact data URL (JPEG). */
export function canvasToDataUrl(canvas, maxSide = 2000) {
  const k = Math.min(1, maxSide / Math.max(canvas.width, canvas.height));
  if (k === 1) return canvas.toDataURL('image/jpeg', 0.8);
  const c = document.createElement('canvas');
  c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k);
  c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}


/**
 * Import a plan image: detect, ask for one known size (calibration), make the house.
 * @param {File} file @param {any} rules @param {{ exterior: string, interior: string, ask: (q: string, def: string) => string|null }} o
 */
export async function importImage(file, rules, { exterior, interior, ask }) {
  const canvas = await fileToCanvas(file);
  const img = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let det = detectPlan(img);
  if (!det.walls.length) return { project: null, messages: ['No walls were found in the image.'] };
  // calibration: the detected scale assumes 0.85 m doors; the user gives the real width of the building
  const [W] = outsideSize(det);
  const given = Number(ask('Width of the building from outside to outside (mm), as written on the plan:', String(Math.round(W * 100) * 10)));
  if (given > 0 && W > 0) det = scaleFloor(det, given / 1000 / W);
  const res = fromFloor(det, { buildUps: rules.buildUps, exterior, interior, name: file.name.replace(/\.[^.]+$/, '') });
  return { ...res, background: { src: canvasToDataUrl(canvas), w: canvas.width, h: canvas.height, scale: det.scale * (given > 0 && W > 0 ? W / (given / 1000) : 1) } };
}
