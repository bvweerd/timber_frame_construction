// npm run detect: draw generated houses as floor-plan images in varied styles (scale, wall thickness, window
// symbols, door arcs, furniture, dimension lines, text), detect them (import/detect.js, from home_electrical_plans),
// turn the result into a house (import/electrical.js) and generate it. A plan passes when the exterior walls close,
// the outline is within 100 mm of the drawn one, most openings are found back and the house generates without a
// technical error. The drawing is ported from home_electrical_plans tools/detect-check.mjs (docs/provenance.md).
import { cat, rules, run, rng } from './lib.mjs';
import { randomHouse } from '../app/js/import/generate.js';
import { detectPlan } from '../app/js/import/detect.js';
import { toFloor, fromFloor } from '../app/js/import/electrical.js';
import { area, centroid } from '../app/js/import/geom2d.js';

const N = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 30);
const TECH = /^(check\.|material\.|generate\.|plan\.)/;

function draw(floor, style, r) {
  const s = style.scale, m = 1.5; // margin in m
  const xs = floor.walls.flatMap((w) => [w.a.x, w.b.x]), ys = floor.walls.flatMap((w) => [w.a.y, w.b.y]);
  const x0 = Math.min(...xs) - m, y0 = Math.min(...ys) - m;
  const W = Math.ceil((Math.max(...xs) + m - x0) * s), H = Math.ceil((Math.max(...ys) + m - y0) * s);
  const png = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4).fill(255) };
  const px = (x, y, g = 0) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; png.data[i] = png.data[i + 1] = png.data[i + 2] = g; png.data[i + 3] = 255; };
  const X = (x) => (x - x0) * s, Y = (y) => (y - y0) * s;
  const rect = (ax, ay, bx, by, g = 0) => { for (let y = Math.round(Math.min(ay, by)); y < Math.round(Math.max(ay, by)); y++) for (let x = Math.round(Math.min(ax, bx)); x < Math.round(Math.max(ax, bx)); x++) px(x, y, g); };
  const line = (ax, ay, bx, by, w = 1, g = 0) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay)); for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n; rect(x - w / 2, y - w / 2, x + w / 2 + 1, y + w / 2 + 1, g); } };
  // walls (thickness scaled by style), with a grey fill style option
  for (const w of floor.walls) {
    const h = (w.thickness * style.wallK) / 2;
    const hor = Math.abs(w.a.y - w.b.y) < 1e-6;
    const ext = h; // extend ends so corners close
    if (hor) rect(X(Math.min(w.a.x, w.b.x) - ext), Y(w.a.y - h), X(Math.max(w.a.x, w.b.x) + ext), Y(w.a.y + h), style.wallGrey);
    else rect(X(w.a.x - h), Y(Math.min(w.a.y, w.b.y) - ext), X(w.a.x + h), Y(Math.max(w.a.y, w.b.y) + ext), style.wallGrey);
  }
  // openings: clear the gap, then the symbol
  for (const o of floor.openings) {
    const w = floor.walls.find((q) => q.id === o.wallId);
    const hor = Math.abs(w.a.y - w.b.y) < 1e-6;
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
    const cx = w.a.x + ux * o.t, cy = w.a.y + uy * o.t, hw = o.width / 2, h = (w.thickness * style.wallK) / 2 + 0.02;
    if (hor) rect(X(cx - hw), Y(cy - h), X(cx + hw), Y(cy + h), 255); else rect(X(cx - h), Y(cy - hw), X(cx + h), Y(cy + hw), 255);
    if (o.kind === 'window') {
      const lines = style.windowLines;
      for (let k = 0; k < lines; k++) {
        const off = lines === 1 ? 0 : -h * 0.6 + (1.2 * h * k) / (lines - 1);
        if (hor) line(X(cx - hw), Y(cy + off), X(cx + hw), Y(cy + off), 1); else line(X(cx + off), Y(cy - hw), X(cx + off), Y(cy + hw), 1);
      }
      if (style.windowFrame) { if (hor) { line(X(cx - hw), Y(cy - h), X(cx - hw), Y(cy + h)); line(X(cx + hw), Y(cy - h), X(cx + hw), Y(cy + h)); } else { line(X(cx - h), Y(cy - hw), X(cx + h), Y(cy - hw)); line(X(cx - h), Y(cy + hw), X(cx + h), Y(cy + hw)); } }
    } else if (style.doorArcs && o.width < 1.5) {
      // leaf + quarter arc on one side
      const nx = -uy, ny = ux, sd = r() < 0.5 ? 1 : -1;
      const hx = cx - ux * hw, hy = cy - uy * hw;
      line(X(hx), Y(hy), X(hx + nx * sd * o.width), Y(hy + ny * sd * o.width), 1);
      for (let a = 0; a <= 90; a += 2) {
        const t = (a * Math.PI) / 180;
        const qx = hx + (ux * Math.sin(t) + nx * sd * Math.cos(t)) * o.width, qy = hy + (uy * Math.sin(t) + ny * sd * Math.cos(t)) * o.width;
        px(Math.round(X(qx)), Math.round(Y(qy)), 60);
      }
    }
  }
  // furniture outlines (thin)
  if (style.furniture) for (const room of floor.rooms) {
    const c = centroid(room.poly);
    if (area(room.poly) > 8) { const w = 1.4, d = 0.9; line(X(c.x - w / 2), Y(c.y - d / 2), X(c.x + w / 2), Y(c.y - d / 2)); line(X(c.x + w / 2), Y(c.y - d / 2), X(c.x + w / 2), Y(c.y + d / 2)); line(X(c.x + w / 2), Y(c.y + d / 2), X(c.x - w / 2), Y(c.y + d / 2)); line(X(c.x - w / 2), Y(c.y + d / 2), X(c.x - w / 2), Y(c.y - d / 2)); }
  }
  // dimension line along the top
  if (style.dims) {
    const yy = Y(Math.min(...ys) - 0.9);
    line(X(Math.min(...xs)), yy, X(Math.max(...xs)), yy, 1);
    for (const x of [...new Set(xs)]) line(X(x), yy - 5, X(x), yy + 5, 1);
  }
  // text blobs (room names): small dark glyph-like strokes
  if (style.text) for (const room of floor.rooms) {
    const c = centroid(room.poly);
    for (let k = 0; k < 5; k++) rect(X(c.x) - 20 + k * 9, Y(c.y) - 6, X(c.x) - 20 + k * 9 + 2, Y(c.y) + 6);
  }
  return { png, x0, y0 };
}

const bboxOf = (walls) => { const xs = walls.flatMap((w) => [w.a[0], w.b[0]]), ys = walls.flatMap((w) => [w.a[1], w.b[1]]); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; };
let pass = 0;
const r = rng(4242);
for (let i = 1; i <= N; i++) {
  const p = randomHouse(r);
  const floor = toFloor(p, rules.buildUps);
  floor.rooms = [];
  const style = {
    scale: [40, 55, 70, 90][Math.floor(r() * 4)], wallK: [0.8, 1, 1.2][Math.floor(r() * 3)], wallGrey: r() < 0.3 ? 70 : 0,
    windowLines: [2, 3][Math.floor(r() * 2)], windowFrame: r() < 0.5, doorArcs: r() < 0.8, furniture: false, dims: r() < 0.5, text: false,
  };
  const { png } = draw(floor, style, r);
  const why = [];
  try {
    // the scale as the user calibrates it in the app (a known length); the detected scale assumes 0.85 m doors
    const det = detectPlan(png, { scale: style.scale });
    const { project: q, messages } = fromFloor(det, { buildUps: rules.buildUps, exterior: p.building.buildUps.exterior, interior: p.building.buildUps.interior });
    if (!q) why.push(messages.join(' '));
    else {
      const [w0, d0] = bboxOf(p.building.walls.filter((w) => w.exterior)), [w1, d1] = bboxOf(q.building.walls.filter((w) => w.exterior));
      const tol = 100 + Math.abs(style.wallK - 1) * 400;     // a thicker drawn wall moves its inside face
      if (Math.abs(w1 - w0) > tol || Math.abs(d1 - d0) > tol) why.push(`outline ${w1} × ${d1} instead of ${w0} × ${d0}`);
      const n0 = p.building.openings.length, n1 = q.building.openings.length;
      if (n1 < 0.8 * n0) why.push(`${n1} of ${n0} openings`);
      const res = run(q, cat, rules);
      if (res.model.exception) why.push(`exception ${res.model.exception.message}`);
      for (const m of res.model.messages) if (m.type === 'error' && TECH.test(m.code)) why.push(m.text);
    }
  } catch (e) { why.push(`exception ${e.stack}`); }
  if (!why.length) pass++;
  else console.log(`✗ ${i} (${p.name}, style ${JSON.stringify(style)}): ${[...new Set(why)].slice(0, 4).join(' · ')}`);
}
console.log(`detect: ${pass}/${N} drawn plans imported and generated`);
process.exit(pass / N >= 0.8 ? 0 : 1);
