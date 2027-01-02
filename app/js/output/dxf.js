// DXF export (AutoCAD R12, ASCII) of the floor plan for the engineer or the architect: the cut of every part and layer
// at the cut height as closed polylines on a layer per kind, the openings, the roof outline and the room names.
// Units mm, x to the east, y to the north of the plan. Readable by any CAD program (LibreCAD, AutoCAD, DraftSight).
import { cut, viewFrame, PLAN_CUT as CUT } from './project2d.js';
import { ROLE } from '../core/roles.js';

const LAYERS = { TIMBER: 30, GLULAM: 32, CLADDING: 42, SHEETS: 8, INSULATION: 2, MEMBRANE: 5, SLAB: 9, OPENINGS: 4, ROOF: 1, TEXT: 7 };

/** Layer name of a part or shape. */
function layerOf(d) {
  if (d.group === 'glulam') return 'GLULAM';
  if (d.layer === 'insulation') return 'INSULATION';
  if (d.role === ROLE.vapourBarrier) return 'MEMBRANE';
  if (d.layer === 'cladding' || d.group === 'battens' || d.role === ROLE.claddingBoard || d.role === ROLE.cladding) return 'CLADDING';
  if (d.layer === 'sheets') return 'SHEETS';
  if (d.layer === 'floor') return 'SLAB';
  return 'TIMBER';
}

const num = (x) => (Math.round(x * 100) / 100).toString();

/** @param {any} model the builder after generation @returns {string} DXF text */
export function planDxf(model) {
  const L = model.layout, F = viewFrame('top'), z = (L?.zF ?? 0) + CUT, out = [];
  const g = (code, value) => out.push(String(code), String(value));
  const poly = (layer, pts, closed = true) => {
    g(0, 'POLYLINE'); g(8, layer); g(66, 1); g(70, closed ? 1 : 0);
    for (const p of pts) { g(0, 'VERTEX'); g(8, layer); g(10, num(p[0])); g(20, num(p[1])); g(30, 0); }
    g(0, 'SEQEND'); g(8, layer);
  };
  const text = (layer, p, h, s) => { g(0, 'TEXT'); g(8, layer); g(10, num(p[0])); g(20, num(p[1])); g(30, 0); g(40, h); g(1, String(s).replace(/[\r\n]/g, ' ')); };
  // header and the layer table
  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$DWGCODEPAGE'); g(3, 'ANSI_1252'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES'); g(0, 'TABLE'); g(2, 'LAYER'); g(70, Object.keys(LAYERS).length);
  for (const [name, colour] of Object.entries(LAYERS)) { g(0, 'LAYER'); g(2, name); g(70, 0); g(62, colour); g(6, 'CONTINUOUS'); }
  g(0, 'ENDTAB'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES');
  for (const d of [...(model.shapes ?? []).filter((x) => !x.hardware), ...model.parts]) {
    const p = cut(d, F, z);
    if (p.length) poly(layerOf(d), p);
  }
  const ground = L?.storeys?.length ? new Set(L.storeys[0].walls) : null;   // the cut goes through the ground storey
  for (const [wall, list] of Object.entries(L?.openings ?? {})) {
    if (ground && !ground.has(wall)) continue;
    const A = L.wallAxes[wall], [lo, hi] = L.spans?.[wall] ?? [0, 200];
    const w = (u, v) => [A.o[0] + u * A.u[0] + v * A.v[0], A.o[1] + u * A.u[1] + v * A.v[1]];
    for (const o of list) {
      poly('OPENINGS', [w(o.u0, lo), w(o.u1, lo), w(o.u1, hi), w(o.u0, hi)]);
      text('TEXT', w((o.u0 + o.u1) / 2, hi + 150), 120, `${o.id} ${Math.round(o.u1 - o.u0)}x${Math.round(o.z1 - o.z0)}`);
    }
  }
  for (const r of L?.roofRects ?? []) poly('ROOF', [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]]);
  for (const r of L?.rooms ?? []) {
    if (!r.poly?.length) continue;
    const c = r.poly.reduce((a, p) => [a[0] + p[0] / r.poly.length, a[1] + p[1] / r.poly.length], [0, 0]);
    text('TEXT', c, 200, r.name);
  }
  g(0, 'ENDSEC'); g(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}

/** The characters of Windows-1252 that Latin-1 has elsewhere (80–9F). */
const CP1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
/** A DXF of R12 as bytes in the code page its header names: å, ä and ö in a room name are read as they are. @param {string} dxf */
export function dxfBytes(dxf) {
  return Uint8Array.from(dxf, (c) => { const n = c.charCodeAt(0), k = CP1252.indexOf(c); return k >= 0 ? 0x80 + k : n < 0x80 || (n >= 0xa0 && n <= 0xff) ? n : 0x3f; });
}

/** A minimal reader for the check: entity counts per type and layer. @param {string} dxf */
export function readDxf(dxf) {
  const lines = dxf.split(/\r?\n/), counts = {};
  let section = null;
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim(), value = lines[i + 1].trim();
    if (code === '2' && lines[i - 2]?.trim() === '0' && lines[i - 1]?.trim() === 'SECTION') section = value;
    if (code === '0' && section === 'ENTITIES' && /^(POLYLINE|TEXT)$/.test(value)) {
      const layer = lines[i + 3]?.trim();
      counts[`${value}:${layer}`] = (counts[`${value}:${layer}`] ?? 0) + 1;
    }
  }
  return counts;
}
