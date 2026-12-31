// The joints of a carport and its piers: the bolted ends of the knee braces, post – beam – rafter, the pad and the pier in the ground
// against uplift and the horizontal force at the foot of the post. Rules: structure.yaml canopy, connections, foundation.
import { boltRow, beamColumn } from '../../structure/timber.js';
import { splitting } from '../../structure/notch.js';
import { plateJoint } from '../../structure/nailplate.js';
import { pierPad } from '../house/piers.js';
import { row } from './geometry.js';

/** Design capacity (kN) of the two bolts at one end of a brace, into a member of class cls, t2 thick, at a2 degrees to its grain. */
export const boltsOf = (c, br, cls, t2, a2, duration) => boltRow(c.S, { cls1: 'C24', cls2: cls, t1: Number(br.section.split('x')[0]), t2, a1: 0, a2, d: br.d, n: 2, serviceClass: 3, duration }).Rd;

/** The knee braces: a strut bolted on the side of post and beam (eccentric by half its thickness), its bolts, the splitting of what they pull at. */
export function braceChecks(c, g, x, A, put) {
  const { S } = c, br = g.brace, [t, h] = br.section.split('x').map(Number), long = Math.max(...A.along.map((f) => f.b[0].a));
  for (const [N0, a, other, thick, depth] of [...A.across.flatMap((f) => f.r.braces.map((N) => [g.double ? N / 2 : N, g.a, c.rafter.cls, g.tr, g.hr])), ...A.along.flatMap((f) => f.r.braces.map((N) => [N, long, 'GL30c', g.w, g.hb]))]) {
    const N = Math.abs(N0), strut = beamColumn(S, { cls: 'C24', b: h, h: t, L: a * Math.SQRT2, N: N0, M: (N * t) / 2000, serviceClass: 3, duration: x.duration });
    put('brace', row(`the brace as a strut, bolted on its side (${x.name})`, strut.ref, strut.u, 1));
    put('brace', row(`2 bolts M${br.d} at each end (${x.name})`, 'EN 1995-1-1 8.5.1, 8.6', N, Math.min(boltsOf(c, br, 'GL30c', g.w, 45, x.duration), boltsOf(c, br, other, thick, 45 + g.pitch, x.duration)), 'kN'));
    put('brace', row(`splitting of the rafter or beam at the bolts (${x.name})`, 'EN 1995-1-1 8.1.4', N * Math.SQRT1_2, splitting(S, { b: thick, h: depth, he: depth / 2, serviceClass: 2, duration: x.duration }), 'kN'));
  }
}

/** The plates between post and beam: one on each face, their nails above and below the joint. */
export function plateOf(c, g, duration) {
  const [l, w] = c.rules.framing.carport.plate.size, half = g.d / 2, far = 2000, key = `${g.d}x${g.hb}/${duration}`;
  c.plates ??= new Map();
  if (!c.plates.has(key)) c.plates.set(key, plateJoint(c.S, {
    plates: [{ at: [0, 0], axis: [0, 1], size: [l, w] }], members: [{ poly: [[-half, -far], [half, -far], [half, 0], [-half, 0]], grain: [0, 1] }, { poly: [[-far, 0], [far, 0], [far, g.hb], [-far, g.hb]], grain: [1, 0] }],
    line: [[-half, 0], [half, 0]], force: [0, 1], faces: 1, serviceClass: 3, duration, cls: 'GL30c' }));
  return c.plates.get(key);
}

/** Post – beam (nailing plates on both faces: uplift and the moment of the frame) and rafter – beam over a post (anchors, screws). */
export function jointChecks(c, g, x, { p, a, P }, put) {
  const { S } = c, J = plateOf(c, g, x.duration), pull = Math.max(0, p.joint / (g.w / 1000) - Math.min(p.hold, a.hold) / 2);
  put('joint', row(`nailing plate 100 × 300 on each face, post – beam: uplift and the moment of the frame (${x.name})`, 'EN 1995-1-1 8.3', pull, J.Rd, 'kN'));
  put('joint', row(`rafter – beam at the post, sideways: 2 screws 8 mm each (${x.name})`, 'rules canopy.screw_8_shear', p.V, (g.double ? 4 : 2) * S.canopy.screw_8_shear, 'kN'));
  put('joint', row(`rafter – beam at the post, uplift: 2 rafter anchors each (${x.name})`, 'rules anchors.truss_anchor_uplift', Math.max(0, P - p.hold), (g.double ? 4 : 2) * S.anchors.truss_anchor_uplift, 'kN'));
}

/** The pad of a pier: the smallest that carries the post and, with the fill on it, holds the uplift; the pier sideways in the ground. */
export function pierChecks(c, g, feet) {
  const own = Number(c.project.building.foundation?.depth) || 0, list = c.rules.framing.carport.pier_depths_mm.filter((d) => d > own);
  let r;
  for (const depth of own ? [own, ...list] : list) { r = pierAt(c, g, feet, depth); if (r.checks.every((x) => x.u <= 1)) break; }
  return r;
}

/** The checks of a pier `depth` mm in the ground. */
function pierAt(c, g, feet, depth) {
  const { S, rules, project, loads } = c, K = S.canopy, C = rules.framing.house.crawl, h = { rules, project, loads }, F = S.foundation;
  const down = pierPad(h, feet.down), above = rules.framing.carport.pier_above_ground_mm;
  // the weight that holds the uplift, 0.9 G: the pier 200 × 200 (ø200 taken off its corners), the pad, the fill straight above the pad
  const hold = (B, t) => 0.9 * (((Math.PI / 4) * 0.04 * (depth + above) + B * B * 1e-6 * t) * F.concrete_kn_m3 + (B * B * 1e-6 - 0.04) * depth * K.soil.gamma_kn_m3) / 1000;
  const pad = C.pier_pads_mm.filter((B) => B >= down.B).map((B) => ({ B, t: down.t })).find((x) => hold(x.B, x.t) >= feet.up) ?? { B: C.pier_pads_mm.at(-1), t: down.t };
  const phi = Math.atan(Math.tan((K.soil.phi_k * Math.PI) / 180) / K.soil.gamma_phi), Kp = Math.tan(Math.PI / 4 + phi / 2) ** 2, L = depth / 1000, e = g.foot / 1000;
  const Hu = (0.5 * K.soil.gamma_kn_m3 * 0.2 * L ** 3 * Kp) / (e + L), M = feet.H * (e + L), MR = (K.pier_bars.as_mm2 * F.reinforced.f_yd * K.pier_bars.lever_mm) / 1e6;
  return { ...pad, depth, checks: [...down.checks.map((x) => ({ ...x })),
    row('uplift against 0.9 · the weight of pier, pad and the fill on it', 'EN 1997-1 2.4.7.4 (UPL), rules canopy.soil', feet.up, hold(pad.B, pad.t), 'kN'),
    row('the pier pushed sideways in the ground (Broms, short pier in friction soil)', 'rules canopy.soil', feet.H, Hu, 'kN'),
    row('bending of the pier, 4 bars ø12', 'EN 1992-1-1 6.1', M, MR, 'kNm')] };
}
