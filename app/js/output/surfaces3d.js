// What the 3D view is made of: which surface a part has (sawn wood, roof tiles, concrete, wool …), the small pictures that
// give it grain (drawn here, no files), how they lie on a face, and the paint of the facade. Lengths in mm.
import * as THREE from 'three';
import { ROLE, LAYER, layerOf } from '../core/roles.js';

/** Paints of the facade: boards and trim (the looks of the view only: nothing of the project changes). @type {Record<string, [string, string] | null>} */
export const FACADES = { wood: null, red: ['#8e2f22', '#f3efe6'], white: ['#ece9e0', '#d8d4c8'], yellow: ['#d9b35c', '#f5f1e8'], grey: ['#7d8486', '#f1efea'], black: ['#33342f', '#4a4b45'] };
const BOARDS = new Set([ROLE.cladding, ROLE.claddingBoard, ROLE.coverBatten]), TRIM = new Set([ROLE.cornerBoard, ROLE.casing, ROLE.fascia, ROLE.bargeBoard, ROLE.bargeFiller, ROLE.soffit]);

/** The colour with the paint of the facade. @param {any} d @param {string} colour @param {string} facade */
export const painted = (d, colour, facade) => { const f = FACADES[facade]; return !f ? colour : BOARDS.has(d.role) ? f[0] : TRIM.has(d.role) ? f[1] : colour; };

const CONCRETE = new Set([ROLE.slab, ROLE.footing, ROLE.thickenedStrip, ROLE.postPad, ROLE.foundationWall, ROLE.pier]), WOOL = new Set([ROLE.insulation, ROLE.looseFill, ROLE.groundInsulation]);
const WOOD = new Set([ROLE.floorBoard, ROLE.roofBoarding, ROLE.floorSheet, ROLE.bracingSheet, ROLE.ridgeBatten, ROLE.railing, ROLE.saunaPanel, ROLE.saunaBench, ...BOARDS, ...TRIM]);
/** Which surface a part has. @param {any} d @param {string} covering the roof covering of the project */
export const surfaceOf = (d, covering) => (d.role === ROLE.roofCovering ? covering : CONCRETE.has(d.role) ? 'concrete' : WOOL.has(d.role) ? 'wool' : WOOD.has(d.role) || layerOf(d) === LAYER.framing ? 'wood' : 'plain');

/** The size of one picture on the surface, along the part (or the ridge) and across it. @type {Record<string, [number, number]>} */
const SIZE = { wood: [1400, 180], concrete_tiles: [1200, 1360], sheet_metal: [1000, 4000], shingles: [1320, 840], concrete: [1500, 1500], wool: [700, 700], grass: [3500, 3500] };

const rnd = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
/** @type {Record<string, (g: CanvasRenderingContext2D, n: number) => void>} */
const DRAW = {
  wood(g, n) {
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgb(90 50 10 / ${0.04 + 0.11 * rnd()})`; g.lineWidth = 0.6 + 2 * rnd(); const y = rnd() * n, a = 5 * rnd(); g.beginPath(); for (let x = 0; x <= n; x += 16) g.lineTo(x, y + a * Math.sin((x / n) * Math.PI * 2)); g.stroke(); }
    for (let i = 0; i < 3; i++) { g.fillStyle = 'rgb(80 40 10 / 0.35)'; g.beginPath(); g.ellipse(rnd() * n, rnd() * n, 5, 9, 0, 0, 7); g.fill(); }
  },
  concrete_tiles(g, n) {
    const w = n / 4;
    for (let row = 0; row < 4; row++) for (let k = 0; k < 4; k++) {
      const x = k * w, y = row * w, wave = g.createLinearGradient(x, 0, x + w, 0);
      for (const [at, c] of /** @type {[number, string][]} */ ([[0, 'rgb(0 0 0 / .42)'], [0.12, 'rgb(0 0 0 / .05)'], [0.3, 'rgb(255 255 255 / .3)'], [0.55, 'rgb(0 0 0 / .1)'], [0.75, 'rgb(0 0 0 / .3)'], [0.92, 'rgb(255 255 255 / .12)'], [1, 'rgb(0 0 0 / .35)']])) wave.addColorStop(at, c);
      g.fillStyle = `rgb(0 0 0 / ${0.12 * rnd()})`; g.fillRect(x, y, w, w); g.fillStyle = wave; g.fillRect(x, y, w, w);
      const edge = g.createLinearGradient(0, y, 0, y + w * 0.16); edge.addColorStop(0, 'rgb(0 0 0 / .6)'); edge.addColorStop(1, 'rgb(0 0 0 / 0)'); g.fillStyle = edge; g.fillRect(x, y, w, w * 0.16);
    }
  },
  sheet_metal(g, n) { for (let k = 0; k < 2; k++) { const x = (k * n) / 2; g.fillStyle = 'rgb(0 0 0 / .4)'; g.fillRect(x, 0, 6, n); g.fillStyle = 'rgb(255 255 255 / .5)'; g.fillRect(x + 6, 0, 4, n); } },
  shingles(g, n) {
    for (let r = 0; r < 6; r++) for (let k = 0; k < 8; k++) { const w = n / 8, h = n / 6, x = (k + (r % 2) / 2) * w; g.fillStyle = `rgb(0 0 0 / ${0.25 * rnd()})`; for (const dx of [0, -n]) { g.fillRect(x + dx, r * h, w, h); } g.fillStyle = 'rgb(0 0 0 / .4)'; for (const dx of [0, -n]) g.fillRect(x + dx, r * h, 2, h); }
    for (let r = 0; r < 6; r++) { g.fillStyle = 'rgb(0 0 0 / .5)'; g.fillRect(0, (r * n) / 6, n, 5); }
  },
  concrete(g, n) { for (let i = 0; i < 2600; i++) { g.fillStyle = `rgb(0 0 0 / ${0.1 * rnd()})`; const s = 1 + 3 * rnd(); g.fillRect(rnd() * n, rnd() * n, s, s); } },
  wool(g, n) { for (let i = 0; i < 1400; i++) { g.strokeStyle = `rgb(120 80 0 / ${0.16 * rnd()})`; const x = rnd() * n, y = rnd() * n; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 24 * (rnd() - 0.5), y + 24 * (rnd() - 0.5)); g.stroke(); } },
  grass(g, n) { for (let i = 0; i < 5200; i++) { g.fillStyle = `rgb(${rnd() < 0.5 ? '20 40 0' : '255 255 210'} / ${0.13 * rnd()})`; g.fillRect(rnd() * n, rnd() * n, 1.5 + rnd() * 2, 2 + rnd() * 5); } },
};
/** @type {Map<string, any>} */
const pictures = new Map();
/** The picture of a surface: light and dark over the colour of the part. @param {string} name @returns {any} null for a plain one */
export function picture(name) {
  if (!DRAW[name]) return null;
  if (!pictures.has(name)) {
    const c = document.createElement('canvas'), n = 256; c.width = c.height = n;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); DRAW[name](g, n);
    const m = new THREE.CanvasTexture(c); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8;
    pictures.set(name, m);
  }
  return pictures.get(name);
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-6 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
/** The direction of the longest edge of a part: the way its grain runs. @param {{ pts: number[][] }[]} faces */
export function grain(faces) {
  let best = [1, 0, 0], len = 0;
  for (const f of faces.length > 8 ? faces.slice(0, 8) : faces) for (let i = 0; i < f.pts.length; i++) {
    const a = f.pts[i], b = f.pts[(i + 1) % f.pts.length], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]);
    if (l > len + 1) { len = l; best = [d[0] / l, d[1] / l, d[2] / l]; }
  }
  return best;
}
/**
 * How a picture lies on a face: a function from a point to its place in the picture. Wood follows the grain of the part; a
 * roof covering lies along the ridge. @param {string} surface @param {number[]} n normal of the face @param {number[]} along grain of the part
 */
export function layout(surface, n, along) {
  const [su, sv] = SIZE[surface] ?? [1000, 1000], roof = /tiles|metal|shingles/.test(surface);
  let u = roof ? unit(cross([0, 0, 1], n)) : null;
  if (!u) { const k = roof ? 0 : dot(along, n); u = unit([along[0] - k * n[0], along[1] - k * n[1], along[2] - k * n[2]]); }
  if (!u || Math.abs(dot(u, n)) > 0.5) u = unit(cross(n, Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])) ?? [1, 0, 0];   // the end of a board
  const v = cross(n, u), a = u;
  return (/** @type {number[]} */ p) => [dot(p, a) / su, dot(p, v) / sv];
}
