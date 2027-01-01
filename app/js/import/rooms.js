// Rooms from walls: click inside a closed set of walls and get the room polygon (the wall faces).
// Walls are rasterised on a 5 cm grid, openings count as closed, the click cell is flood-filled; a fill that
// reaches the border means the walls are not closed.
import { traceRegion } from './detect.js';
import { bbox, simplify, area, pointInPoly } from './geom2d.js';

const CELL = 0.05;

export function roomAt(floor, p, { cell = CELL } = {}) {
  if (!floor.walls.length) return null;
  const b = bbox(floor.walls.flatMap((w) => [w.a, w.b]));
  const pad = 0.6;
  const x0 = b.x0 - pad, y0 = b.y0 - pad;
  const gw = Math.ceil((b.w + 2 * pad) / cell), gh = Math.ceil((b.h + 2 * pad) / cell);
  if (gw * gh > 4e6) return null;
  if (p.x < b.x0 || p.y < b.y0 || p.x > b.x0 + b.w || p.y > b.y0 + b.h) return null;
  const solid = new Uint8Array(gw * gh);
  for (const w of floor.walls) {
    const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, L = Math.hypot(dx, dy) || 1;
    const ux = dx / L, uy = dy / L, h = w.thickness / 2;
    const xs = [w.a.x, w.b.x], ys = [w.a.y, w.b.y];
    const gx0 = Math.max(0, Math.floor((Math.min(...xs) - h - x0) / cell) - 1), gx1 = Math.min(gw - 1, Math.ceil((Math.max(...xs) + h - x0) / cell) + 1);
    const gy0 = Math.max(0, Math.floor((Math.min(...ys) - h - y0) / cell) - 1), gy1 = Math.min(gh - 1, Math.ceil((Math.max(...ys) + h - y0) / cell) + 1);
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const cx = x0 + (gx + 0.5) * cell - w.a.x, cy = y0 + (gy + 0.5) * cell - w.a.y;
      const s = cx * ux + cy * uy, d = Math.abs(-cx * uy + cy * ux);
      // walls extend by half their thickness at the ends so corners close
      if (s >= -h - cell / 2 && s <= L + h + cell / 2 && d <= h + cell / 2) solid[gy * gw + gx] = 1;
    }
  }
  const sx = Math.floor((p.x - x0) / cell), sy = Math.floor((p.y - y0) / cell);
  if (solid[sy * gw + sx]) return null;
  const label = new Int32Array(gw * gh);
  const stack = [sy * gw + sx];
  label[stack[0]] = 1;
  let n = 0;
  while (stack.length) {
    const i = stack.pop();
    n++;
    const x = i % gw, y = (i - x) / gw;
    if (x === 0 || y === 0 || x === gw - 1 || y === gh - 1) return null; // leaks out: walls not closed
    for (const j of [i - 1, i + 1, i - gw, i + gw]) if (!solid[j] && !label[j]) { label[j] = 1; stack.push(j); }
  }
  const loop = traceRegion(label, gw, gh, 1);
  if (!loop) return null;
  const poly = simplify(loop.map((q) => ({ x: Math.round((x0 + q.x * cell) * 1000) / 1000, y: Math.round((y0 + q.y * cell) * 1000) / 1000 })));
  // snap to the exact wall faces (the raster is 5 cm)
  const faces = { x: [], y: [] };
  for (const w of floor.walls) {
    const h = w.thickness / 2;
    if (Math.abs(w.a.x - w.b.x) < 1e-6) faces.x.push(w.a.x - h, w.a.x + h);
    if (Math.abs(w.a.y - w.b.y) < 1e-6) faces.y.push(w.a.y - h, w.a.y + h);
  }
  const snap = (v, list) => list.reduce((best, f) => (Math.abs(f - v) <= cell && (best == null || Math.abs(f - v) < Math.abs(best - v)) ? f : best), null) ?? v;
  for (const q of poly) { q.x = Math.round(snap(q.x, faces.x) * 1000) / 1000; q.y = Math.round(snap(q.y, faces.y) * 1000) / 1000; }
  return area(poly) > 0.5 ? poly : null;
}

/** A word of a room name: two letters or more and not a unit (Sovrum, Kök), or a number of one or two digits (the 2
 * of Sovrum 2); not an area, a size or a level (12,5 m², 125m, 3600, +0, ca). */
const NAME_WORD = (w) => (/\p{L}{2}/u.test(w) && !/\d/.test(w) && !/^(?:m[²2]|mm|cm|ca|c:a|kvm|rok|bta|boa)$/i.test(w)) || /^\d{1,2}$/.test(w);

/**
 * Room names from text read in the plan (OCR): the words whose centre lies in a room, in reading order (lines of
 * about one word height, top to bottom, left to right), without areas and sizes; at most the first two lines.
 * A room that has a name keeps it; one named bastu or sauna gets the type sauna. rooms: [{ poly: [{x, y}], name? }]; labels: [{ text, x, y, h? }] in the same
 * units as the polygons (y down, as in the image). Returns the number of rooms named.
 */
export function nameRooms(rooms, labels) {
  let n = 0;
  for (const r of rooms) {
    if (r.name) continue;
    const words = labels.filter((l) => pointInPoly(l, r.poly) && NAME_WORD(l.text.trim()));
    if (!words.some((w) => /\p{L}{2}/u.test(w.text))) continue;
    const h = Math.max(...words.map((w) => w.h ?? 0)) || 0.25;
    words.sort((a, b) => a.y - b.y);
    const lines = [];
    for (const w of words) { const L = lines.find((l) => Math.abs(l.y - w.y) < h * 0.6); if (L) L.words.push(w); else lines.push({ y: w.y, words: [w] }); }
    const name = lines.slice(0, 2).map((l) => l.words.sort((a, b) => a.x - b.x).map((w) => w.text.trim()).join(' ')).join(' ').replace(/\s+/g, ' ').trim();
    if (name) { r.name = name.charAt(0).toUpperCase() + name.slice(1); n++; if (!r.type && /^(bastu|sauna)( \d+)?$/i.test(name)) r.type = 'sauna'; }
  }
  return n;
}
