// Floor plan import in the browser: an image or PDF → pixels → detection (import/detect.js) → a house
// (import/electrical.js). fileToCanvas and canvasToDataUrl are ported from home_electrical_plans
// app/js/ui/importer.js (docs/provenance.md), and so is ocrLabels; pdf.js and Tesseract.js are loaded from a CDN only
// when needed. The words read inside a room name it (import/rooms.js nameRooms); without OCR it is "Room n".
import { detectPlan } from '../import/detect.js';
import { nameRooms } from '../import/rooms.js';
import { t } from './i18n.js';
import { fromFloor, scaleFloor, outsideSize } from '../import/electrical.js';

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';
const MAX_SIDE = 2400;

/** File → canvas (images directly, PDFs: first page at ~200 dpi). */
export async function fileToCanvas(file, { page = 1 } = {}) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const pdfjs = await import(PDFJS).catch(() => { throw new Error(t('reading a PDF needs internet. Without it, import a picture of the plan (PNG or JPEG).')); });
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

/** OCR words with their centre and height in pixels. Returns null if Tesseract cannot be loaded.
 * @param {HTMLCanvasElement} canvas @param {(status: string, progress: number) => void} [onProgress] */
export async function ocrLabels(canvas, onProgress = () => {}) {
  if (!navigator.onLine) return null;
  let worker;
  try { worker = await (await import(TESSERACT)).default.createWorker(['swe', 'eng'], 1, { logger: (m) => m.progress != null && onProgress(m.status, m.progress) }); } catch { return null; }
  try {
    // sparse text: a plan has loose words between lines, not a page of text
    await worker.setParameters({ tessedit_pageseg_mode: '11' });
    const { data } = await worker.recognize(canvas);
    const words = (data.words ?? []).filter((w) => w.confidence > 55 && /[\p{L}\d]/u.test(w.text));
    return words.map((w) => ({ text: w.text, x: (w.bbox.x0 + w.bbox.x1) / 2, y: (w.bbox.y0 + w.bbox.y1) / 2, h: w.bbox.y1 - w.bbox.y0 }));
  } catch { return []; } finally {
    await worker.terminate();
  }
}

/** A copy of the plan with the walls found painted white: a wall beside a name is read as a letter ("laundry|"). */
function withoutWalls(canvas, det) {
  const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
  const ctx = c.getContext('2d'); ctx.drawImage(canvas, 0, 0); ctx.strokeStyle = '#fff'; ctx.lineCap = 'square';
  for (const w of det.walls) { ctx.lineWidth = w.thickness * det.scale + 3; ctx.beginPath(); ctx.moveTo(w.a.x * det.scale, w.a.y * det.scale); ctx.lineTo(w.b.x * det.scale, w.b.y * det.scale); ctx.stroke(); }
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
 * @param {File} file @param {any} rules @param {{ exterior: string, interior: string, ask: (q: string, def: string) => string|null, ocr?: boolean, onProgress?: (s: string, p: number) => void }} o
 */
export async function importImage(file, rules, { exterior, interior, ask, ocr = true, onProgress = () => {} }) {
  const canvas = await fileToCanvas(file);
  const img = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let det = detectPlan(img);
  if (!det.walls.length) return { project: null, messages: ['No walls were found in the image.'] };
  let unread = false;
  // room names: the text read in the image, in metres like the rooms (before the calibration scales both)
  if (ocr && det.rooms.length) {
    const labels = await ocrLabels(withoutWalls(canvas, det), onProgress);
    unread = !labels;
    nameRooms(det.rooms, (labels ?? []).map((l) => ({ text: l.text, x: l.x / det.scale, y: l.y / det.scale, h: l.h / det.scale })));
  }
  // calibration: the detected scale assumes 0.85 m doors; the user gives the real width of the building
  const [W] = outsideSize(det);
  const given = Number(ask('Width of the building from outside to outside (mm), as written on the plan:', String(Math.round(W * 100) * 10)));
  if (given > 0 && W > 0) det = scaleFloor(det, given / 1000 / W);
  const res = fromFloor(det, { buildUps: rules.buildUps, exterior, interior, name: file.name.replace(/\.[^.]+$/, '') });
  if (unread) res.messages.push(t('The room names in the picture were not read: that needs internet.'));
  return { ...res, background: { src: canvasToDataUrl(canvas), w: canvas.width, h: canvas.height, scale: det.scale * (given > 0 && W > 0 ? W / (given / 1000) : 1) } };
}
