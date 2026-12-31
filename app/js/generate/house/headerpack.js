// A header (*växel*) that is bent down and sideways: under a dormer or beside a stairs opening in a rafter roof whose
// thrust goes through it. Planks beside each other are screwed together only to share the load: sideways each of them
// bends on its own, W = n · h · 45² / 6 (not h · (45 n)² / 6 of one solid piece – the screws for that would have to carry
// the full shear between the planks). The planks lie against each other in the way of the thrust, or the nailing plates
// of the joints reach over them, so each takes its share. Where three planks are not enough a dormer gets glulam.
import { screw } from './planks.js';
import { pullOf } from '../../structure/screws.js';

const T45 = 45, round2 = (x) => Math.round(x * 100) / 100;

/** A pack of n planks 45 × depth on edge. */
export function planks(cat, n, depth) {
  const cls = cat.calcClass(`45x${depth}`);
  return { n, width: T45 * n, depth, plies: n, glulam: false, cls, groups: ['structural'], section: `45x${depth}`, text: `${n} × 45 × ${depth} ${cls}` };
}

/**
 * What a dormer header may be, from small to large: two or three planks as deep as the rafters, then glulam at least as
 * deep and at most as deep as a rafter cut plumb (room). plies: the size of the joist hanger, in planks of 45.
 */
export function dormerPacks(cat, depth, room) {
  const gl = cat.sections(['glulam']).map((x) => x.split('x').map(Number)).filter(([w, d]) => (w === 90 || w === 140) && d >= depth && d <= room).sort((p, q) => p[1] - q[1] || p[0] - q[0]);   // a deeper one hangs lower in the room: a wider one first
  const cls = cat.glulamClass();
  return [planks(cat, 2, depth), planks(cat, 3, depth), ...gl.map(([w, d]) => ({ n: 1, width: w, depth: d, plies: w === 90 ? 2 : 3, glulam: true, cls, groups: ['glulam'], section: `${w}x${d}`, text: `${w} × ${d} ${cls}` })), ...(gl.length ? [] : [planks(cat, 4, depth)])];
}

/**
 * What a header in a floor d deep may be: nMin planks or more, then glulam planed to the depth of the floor (rip). A
 * joist hanger in two halves takes 4 × 45 as well as 190.
 */
export function floorPacks(cat, d, nMin = 2) {
  const cls = cat.glulamClass(), all = cat.sections(['glulam']).map((x) => x.split('x').map(Number));
  const gl = [90, 140, 190].map((w) => all.filter(([b, x]) => b === w && x >= d && x <= d + 50).sort((p, q) => p[1] - q[1])[0]).filter(Boolean);
  return [...[2, 3, 4].filter((n) => n >= nMin).map((n) => planks(cat, n, d)), ...gl.map(([w, x], i) => ({ n: 1, width: w, depth: d, plies: i + 2, glulam: true, cls, groups: ['glulam'], section: `${w}x${x}`, text: `${w} × ${d} ${cls}`, ...(x > d ? { rip: d } : {}) }))];
}

/** The strips of a pack across the header: [from, to] in mm, one per plank. */
export const strips = (p) => (p.glulam ? [[0, p.width]] : Array.from({ length: p.n }, (_, j) => [T45 * j, T45 * (j + 1)]));

/**
 * Bending of a pack about both axes (EN 1995-1-1 6.1.6, km for a rectangular section): My down, Mz sideways (Nmm).
 * Glulam sideways: the strength of its weaker lamellas, without a size factor (rules timber.glulam_sideways).
 */
export function bothWays(S, p, { My = 0, Mz = 0, serviceClass, duration }) {
  const T = S.timber, m = T[p.cls], k = T.kmod[serviceClass][duration] / m.gamma_M, kh = (x) => Math.min(m.kh_max, Math.max(1, (m.kh_ref / x) ** m.kh_exp));
  const y = My / ((p.width * p.depth ** 2) / 6) / (k * kh(p.depth) * m.f_m_k);
  const z = p.glulam ? Mz / ((p.depth * p.width ** 2) / 6) / (k * T.glulam_sideways.f_m_k) : Mz / ((p.n * p.depth * T45 ** 2) / 6) / (k * kh(T45) * m.f_m_k);
  return Math.max(y + T.k_m * z, T.k_m * y + z);
}

/**
 * The screws ø6 between the planks of a pack: rows of two, from one face (2 planks) or from both (3, 4), as long as it
 * takes to reach the next one but one with four. inner, outer: what lands on the first and the last plank (N per mm
 * along the header, down); pull: what pulls the pack at the first plank (N/mm sideways) – the nailing plates over the
 * joints reach three planks, the share of a fourth hangs on the screws.
 * @returns {{ step: number, L: number, faces: number, checks: any[] } | null} null: glulam
 */
export function plyJoint(h, p, { inner = 0, outer = 0, pull = 0, duration, name }) {
  if (p.glulam || p.n < 2) return null;
  const S = h.rules.structure, w = (inner + outer) / p.n, flow = Math.max(...Array.from({ length: p.n - 1 }, (_, j) => Math.abs(inner - w * (j + 1))));
  const pen = p.n > 3 ? 75 : 35, R = screw(S, 'structural_screw_6', p.cls, T45, p.n > 3 ? 30 : pen, h, duration);
  const f = S.fasteners.structural_screw_6, out = p.n > 3 ? pull / p.n : 0, Rt = p.n > 3 ? pullOf(S, { cls: p.cls, d: f.thread, dh: f.dh, pen, screw: true, serviceClass: h.loads.serviceClass, duration }) : 0;
  const use = (x) => Math.hypot((flow * x) / 2000 / R, Rt ? (out * x) / 2000 / Rt : 0), step = [300, 200, 150, 100].find((x) => use(x) <= 1) ?? 100;
  return { step, L: T45 + pen, faces: p.n > 2 ? 2 : 1, checks: [{ check: `${name}: the screws ø6 × ${T45 + pen} between the planks, two every ${step} mm${p.n > 2 ? ' from both faces' : ''}, each plank its share of the load`, ref: 'EN 1995-1-1 8.2.2, 8.7.1', value: round2((flow * step) / 2000), limit: round2(R), u: use(step), unit: 'kN' }] };
}

/** How much of its joist hanger an end of the pack uses: F down, H sideways (kN), as connections.js checks it. */
export function hangerUse(h, p, { F, H, duration }) {
  const S = h.rules.structure, J = S.joist_hangers, fits = J.types.filter((x) => p.plies <= x.plies), t = fits.filter((x) => x.plies === fits[0]?.plies && p.depth >= x.min_depth).at(-1);
  const k = S.timber.kmod[h.loads.serviceClass][duration] / J.gamma_M;
  return t ? Math.hypot(F / (k * t.R1_k), H / (k * t.R3_k)) : Infinity;
}

/** Draw those screws: put(a, face, o) places a pair at a along the header, on its first (0) or last (1) face. */
export function plyScrewsAt(p, J, a0, a1, put) {
  if (!J) return;
  const o = { through: T45, receive: T45 * (p.n - 1), penetration: J.L - T45, type: 'structural_screw_6', pair: true };
  for (let face = 0; face < J.faces; face++) for (let a = a0 + 150 + (face * J.step) / 2; a < a1 - 60; a += J.step) put(a, face, o);
}
