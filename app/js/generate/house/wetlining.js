// The walls of a wet room (generate/house/wetrooms.js): their real height – under the sloping ceiling of a storey with
// knee walls, up under the ceiling of a dormer, capped by the collar ceiling – and the wet room board in place of the plasterboard in the 3D model, with
// where it lies on each wall for the wall drawings.
import { ROLE } from '../../core/roles.js';
import { wallsOf } from '../../core/furnishplan.js';

/**
 * The height of the ceiling over a point of the floor of storey k (mm above that floor): the storey height under a flat
 * ceiling; with knee walls the knee height at their inner face, rising with the roof pitch to the ridge, up to the
 * sloping ceiling under the rafters of a dormer, capped by a ceiling under the collar ties. The inner faces come from the band of standing height (rooms.js usableBand), which
 * is that face plus (usable − knee height) / tan(pitch). @param {any} h @param {any} L layout @param {number} k
 * @returns {(p: number[]) => number}
 */
export function ceilingOf(h, L, k) {
  const st = L.storeys?.[k] ?? {}, H = st.H ?? h.levels?.[k]?.H ?? h.H, B = st.band;
  const tan = Math.tan(((h.project.building?.roof?.pitch ?? 0) * Math.PI) / 180);
  if (!st.knee || !B || !(tan > 0.01)) return () => H;
  const usable = h.rules.framing.house.rooms?.usable_height_mm ?? 1900, d = Math.max(0, usable - H) / tan, i = B.axis === 'y' ? 1 : 0;
  const lo = B.lo - d, hi = B.hi + d, z0 = st.z ?? 0;
  // the ceilings over the storey: flat under the collar ties (a cap), sloping under the rafters of a dormer (higher there)
  const ceilings = h.b.shapes.filter((s) => s.role === ROLE.ceiling && Math.abs(s.n[2]) > 0.3).map((s) => {
    const xs = s.bottom.map((p) => p[0]), ys = s.bottom.map((p) => p[1]), o = s.bottom[0];
    return { box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], flat: Math.abs(s.n[2]) > 0.9999, at: (/** @type {number[]} */ p) => o[2] - z0 - (s.n[0] * (p[0] - o[0]) + s.n[1] * (p[1] - o[1])) / s.n[2] };
  }).filter((c) => { const z = c.at([(c.box[0] + c.box[2]) / 2, (c.box[1] + c.box[3]) / 2]); return z > H + 1 && z < H + 6000; });
  const inBox = (p, b) => p[0] >= b[0] - 1 && p[0] <= b[2] + 1 && p[1] >= b[1] - 1 && p[1] <= b[3] + 1;
  return (p) => {
    let z = H + Math.max(0, Math.min(p[i] - lo, hi - p[i])) * tan;
    for (const c of ceilings) if (!c.flat && inBox(p, c.box)) z = Math.max(z, c.at(p));
    for (const c of ceilings) if (c.flat && inBox(p, c.box)) z = Math.min(z, c.at(p));
    return z;
  };
}

/** Area (m²) of the wall over the floor line a → b up to the ceiling (midpoint rule, steps of at most 50 mm). */
export function wallUnder(ceil, a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 50));
  let s = 0;
  for (let j = 0; j < n; j++) { const f = (j + 0.5) / n; s += ceil([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
  return (s * L) / n / 1e6;
}

/** Clip a 3D polygon to the side of a plane where dot(p − o, u) ≥ c (sg 1) or ≤ c (sg −1). */
const half = (poly, o, u, c, sg) => poly.flatMap((a, j) => {
  const b = poly[(j + 1) % poly.length], f = (p) => sg * ((p[0] - o[0]) * u[0] + (p[1] - o[1]) * u[1] - c), da = f(a), db = f(b);
  const x = da * db < 0 ? [a.map((v, i) => v + (da / (da - db)) * (b[i] - v))] : [];
  return da >= 0 ? [a, ...x] : x;
});

/** A sheet that ends this close past the end of a room edge ends behind the wall that joins there, on its backing stud (sheetframe.js): it is not cut. */
const BEHIND = 160;

/**
 * The plasterboard on the walls of a room becomes wet room board in the 3D model: every plasterboard sheet in the plane
 * of an edge of the room's floor, on its side. The sheets end behind the walls that join (sheetframe.js); one that runs
 * on further is cut at the end of the edge. The part in the room is named and coloured as the board. @param {any} h @param {any} x the room (net, storey) @param {string} id catalogue id of the board
 * @returns {number} m² turned into board
 */
export function boardIn3d(h, x, id) {
  const { b } = h, lv = h.levels?.[x.storey] ?? h, z0 = lv.z ?? 0, up = h.levels?.[x.storey + 1]?.z ?? Infinity, m = b.cat.material(id), name = 'Wet room board';
  let area = 0;
  for (let i = 0; i < x.net.length; i++) {
    const a = x.net[i], c = x.net[(i + 1) % x.net.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 1) continue;
    const u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
    const mine = b.shapes.filter((s) => s.role === ROLE.plasterboard && Math.abs(s.n[2]) < 0.01 && Math.abs(s.n[0] * u[1] - s.n[1] * u[0]) > 0.99).filter((s) => {
      const off = (s.mid[0] - a[0]) * -u[1] + (s.mid[1] - a[1]) * u[0], zs = s.bottom.map((p) => p[2]), al = s.bottom.map((p) => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]);
      return Math.abs(off) < 40 && Math.min(...zs) > z0 - 150 && Math.min(...zs) < up - 100 && Math.max(...al) > 1 && Math.min(...al) < L - 1;
    });
    for (const s of mine) {
      const keep = { name: s.name, role: s.role, n: s.n, axis: s.U, t: s.t, colour: s.colour, layer: s.layer, ...(s.opacity != null ? { opacity: s.opacity } : {}) };
      const al = s.bottom.map((p) => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]), from = Math.min(...al) > -BEHIND ? -BEHIND : 0, to = Math.max(...al) < L + BEHIND ? L + BEHIND : L;
      const parts = [[half(s.bottom, a, u, from, -1), keep], [half(half(s.bottom, a, u, from, 1), a, u, to, -1), { ...keep, name, colour: m?.colour ?? '#c9dcc6' }], [half(s.bottom, a, u, to, 1), keep]];
      b.shapes.splice(b.shapes.indexOf(s), 1);
      for (const [poly, o] of parts) {
        if (poly.length < 3) continue;
        const e = Object.assign(b.shape({ ...o, poly }), { assembly: s.assembly, outward: s.outward, ...(s.braces ? { braces: s.braces } : {}), ...(s.board ? (o.name === name ? { material: id, board: m?.name ?? s.board, sheet: `${s.sheet}/wet` } : { material: s.material, board: s.board, sheet: s.sheet }) : {}) });
        if (o.name === name) area += polyArea(poly) / 1e6;
        if (!e.assembly) delete e.assembly;
      }
    }
  }
  return area;
}

/** Area of a planar 3D polygon (mm²). */
function polyArea(poly) {
  const s = [0, 0, 0];
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; s[0] += p[1] * q[2] - p[2] * q[1]; s[1] += p[2] * q[0] - p[0] * q[2]; s[2] += p[0] * q[1] - p[1] * q[0]; });
  return Math.hypot(...s) / 2;
}

/** Where the board lies on the walls around a room: [{ wall, u0, u1 }] in the wall's own coordinate (wall drawings). */
export function boardOnWalls(L, k, net) {
  const out = [];
  for (let i = 0; i < net.length; i++) {
    const a = net[i], c = net[(i + 1) % net.length], L0 = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L0 < 1) continue;
    const u = [(c[0] - a[0]) / L0, (c[1] - a[1]) / L0];
    for (const w of wallsOf(L, k)) {
      if (Math.abs(w.u[0] * u[1] - w.u[1] * u[0]) > 0.01) continue;
      const off = (a[0] - w.o[0]) * w.v[0] + (a[1] - w.o[1]) * w.v[1]; if (off < w.lo - 60 || off > w.hi + 60) continue;
      const s0 = (a[0] - w.o[0]) * w.u[0] + (a[1] - w.o[1]) * w.u[1], s1 = (c[0] - w.o[0]) * w.u[0] + (c[1] - w.o[1]) * w.u[1];
      const u0 = Math.max(0, Math.min(s0, s1)), u1 = Math.min(w.len, Math.max(s0, s1));
      if (u1 - u0 > 50) out.push({ wall: w.id, u0: Math.round(u0), u1: Math.round(u1) });
    }
  }
  return out;
}
