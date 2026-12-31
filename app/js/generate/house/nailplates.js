// The nailing plates (*spikningsplåtar*) of the house: how many over a joint and where, with their anchor nails, by
// calculation (structure/nailplate.js). One plate for every joint: 100 × 300 × 2 mm, its long side across the joint, so
// the first nail keeps 60 mm to a loaded end (15 d) – a plate of 160 has room for one row of nails only.
import { plateJoint } from '../../structure/nailplate.js';
import { clsOf } from '../common.js';

const SIZE = [300, 100];
const rect = (a, c, z0, z1) => [[a, z0], [c, z0], [c, z1], [a, z1]];
const cls = (h, ...depths) => ({ cls: clsOf(h, ...depths), serviceClass: h.loads.serviceClass, duration: h.rules.structure.snow.duration });

/** A plate at pos with its share of the anchor nails (n of them), in the model and in the lists. */
export function placePlate(b, { pos, n, axis, nails, note, long = false }) {
  b.hardware({ id: 'nail_plate_300', pos, n, axis, size: [...SIZE, 2], label: 'nailing plate', note: `${note}; ${nails} anchor nails${long ? ' 4.0 × 60' : ''}` });
  b.item(long ? 'anchor_nail_60' : 'anchor_nail_40', nails);
}

/** Nails on face k (0 | 1) of the n in all on two faces: the odd one on the first. */
export const share = (nails, plates, k = 0) => Math[k ? 'floor' : 'ceil'](nails / plates);

/** A joint without a calculated force (it only holds the parts together): four nails in each member and plate. */
export const HOLD = 8;

/** A butt joint in tension F (kN) of two members 45 × d: rows of plates over each other, one or two on each face. */
export function splicePlates(h, d, F) {
  let r = null;
  for (const n of [1, 2]) {
    if (n === 2 && d < 210) break;
    const at = n === 1 ? [d / 2] : [d / 2 - 52, d / 2 + 52];
    r = { ...plateJoint(h.rules.structure, { ...cls(h, d), faces: 2, plates: at.map((z) => ({ at: [0, z], axis: [1, 0], size: SIZE })), members: [{ poly: rect(-3000, 0, 0, d), grain: [1, 0] }, { poly: rect(0, 3000, 0, d), grain: [1, 0] }], line: [[0, 0], [0, d]], force: [1, 0] }), n, at };
    if (r.Rd >= F) break;
  }
  return r;
}

/**
 * The heel: the rafter on the bevel of the joist end or the heel block (rise f, running on `inside` mm past the bevel),
 * pushed along the bevel with N (kN). One to five plates side by side across the bevel on each face, where the nails
 * hold most. Coordinates from the tip of the bevel: u along it (up the slope), v across it.
 * @param {any} h @param {{ pitch: number, f: number, inside: number, hr: number, N: number,
 *   faces?: 1 | 2, under?: number }} o
 *   under: the lowest the plate may reach (z from the tip: the underside of the joist) · faces 1: plates on one face of a ply (a trimmer pair: its two outer faces, each with its own nails; N per ply)
 */
export function heelPlates(h, o) {
  const a = (o.pitch * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), e = o.f / Math.tan(a), L = e / ca, P = (u, v) => [u * ca - v * sa, u * sa + v * ca];
  const block = [[0, 0], [e + o.inside, 0], [e + o.inside, o.f], [e, o.f]], rafter = [P(-300, 0), P(4000, 0), P(4000, o.hr), P(-300, o.hr)];
  let best = null;
  for (const n of [1, 2, 3, 4, 5]) {
    for (let du = 0; du <= 200; du += 20) for (const dv of [-40, -20, 0, 20, 40].map((x) => Math.min(x, o.hr - 155))) {
      const us = Array.from({ length: n }, (_, i) => L / 2 + du + 100 * (i - (n - 1) / 2));
      if (P(us[0] - 50, dv - 150)[1] < (o.under ?? 0)) continue;         // the plate would hang out under the joist
      if (P(us[n - 1] + 50, dv - 150)[0] > e + o.inside - 265) continue;  // room for the plates of the heel block
      const r = plateJoint(h.rules.structure, { ...cls(h, o.f, o.hr), faces: o.faces ?? 2, plates: us.map((u) => ({ at: P(u, dv), axis: [-sa, ca], size: SIZE })), members: [{ poly: rafter, grain: [ca, sa] }, { poly: block, grain: [1, 0] }], line: [P(0, 0), P(L, 0)], force: [ca, sa], slide: [-60, 100] });
      if (!best || r.Rd > best.Rd) best = { ...r, n, at: us.map((u) => ({ u, v: dv, p: P(u, dv) })) };
    }
    if (best && best.Rd >= o.N) break;
  }
  return best;
}

/**
 * The heel block (rise f) on the joist (depth d): plates across the joint, spread over the flat part of the block,
 * clear of the plates of the heel (joint `heel`).
 */
export function blockPlates(h, { pitch, f, inside, d, H, heel }) {
  const e = f / Math.tan((pitch * Math.PI) / 180), v = Math.min(0, f - 155), right = Math.max(...heel.drawing.plates.flat().filter((p) => p[1] < v + 160).map((p) => p[0]));
  const x0 = Math.max(e + 60, right + 60), x1 = e + inside - 100;
  let r = null;
  for (const n of [2, 3, 4]) {
    if (n > 2 && (x1 - x0) / (n - 1) < 105) break;
    const xs = Array.from({ length: n }, (_, i) => x0 + ((x1 - x0) * i) / (n - 1));
    r = { ...plateJoint(h.rules.structure, { ...cls(h, f, d), faces: 2, plates: xs.map((x) => ({ at: [x, v], axis: [0, 1], size: SIZE })), members: [{ poly: [[0, 0], [e + inside, 0], [e + inside, f], [e, f]], grain: [1, 0] }, { poly: rect(0, 4000, -d, 0), grain: [1, 0] }], line: [[x0, 0], [x1, 0]], force: [1, 0] }), n, at: xs.map((x) => ({ x: x - e, v })) };
    if (r.Rd >= H) break;
  }
  return r;
}

/**
 * The ridge of a rafter pair: a level plate on each face over the plumb joint, in shear (faces 1: a trimmer pair).
 * @param {any} h @param {{ pitch: number, hr: number, faces?: 1 | 2 }} o
 */
export function ridgePlates(h, { pitch, hr, faces = 2 }) {
  const a = (pitch * Math.PI) / 180, t = Math.tan(a), hv = hr / Math.cos(a), at = hv / 2 - 20;
  const side = (s) => ({ poly: [[0, 0], [s * 3000, -3000 * t], [s * 3000, -3000 * t + hv], [0, hv]], grain: [s, -t] });
  return { ...plateJoint(h.rules.structure, { ...cls(h, hr), faces, plates: [{ at: [0, at], axis: [1, 0], size: SIZE }], members: [side(-1), side(1)], line: [[0, 0], [0, hv]], force: [0, -1], slide: [-100, 100] }), dz: at };
}

/**
 * The joint of a joist d deep and the floor header at its end (a dormer, a stairs opening), w wide, in tension F (kN): a plate over and
 * one under it, one line of nails; anchor nails of 60 where those of 40 do not hold.
 */
export function endPlates(h, d, w = 90, F = 0) {
  const x = endPlate(h, d, w, false);
  return 2 * x.Rd >= F ? x : endPlate(h, d, w, true);
}

function endPlate(h, d, w, long) {
  return { long, ...plateJoint(h.rules.structure, { ...cls(h, d), nail: long ? 'anchor_nail_60' : 'anchor_nail', faces: 1, plates: [{ at: [0, 0], axis: [1, 0], size: SIZE }], members: [{ poly: rect(0, 3000, -22.5, 22.5), grain: [1, 0] }, { poly: rect(-w, 0, -1000, 1000), grain: [0, 1] }], line: [[0, -20], [0, 20]], force: [-1, 0] }) };
}

/**
 * The corner of a header w wide that ends on the side of a trimmer t wide and d deep, pulled along the trimmer: plates over it (and
 * as many under it), across the joint, 20 mm more on the header; two side by side on a header of 180 or more. One face.
 * long: with anchor nails of 60 instead of 40.
 */
export function cornerPlates(h, d, w, t, long = false) {
  const at = w >= 180 ? [-55, 55] : [0], r = plateJoint(h.rules.structure, { ...cls(h, d), nail: long ? 'anchor_nail_60' : 'anchor_nail', faces: 1, plates: at.map((y) => ({ at: [20, y], axis: [1, 0], size: SIZE })), members: [{ poly: rect(0, 3000, -w / 2, w / 2), grain: [1, 0] }, { poly: rect(-t, 0, -1000, 1000), grain: [0, 1] }], line: [[0, -20], [0, 20]], force: [0, 1], slide: [-100, 100] });
  return { ...r, at, long };
}

/**
 * The plates of a rafter pair on its tie and their checks. The rafter is pushed along the bevel with the thrust and the
 * load of its foot, N = H cos + V sin; the line of that force in the plates lies beside the axis of the rafter, so it
 * bends the rafter foot. @param {any} h
 * @param {{ pitch: number, foot: number, d: number, hr: number, inside: number, H: number, V: number, Vr: number }} o
 *   foot: the heel block (0: none), d the joist, hr the rafter (mm); H, V, Vr in kN
 */
export function pairPlates(h, { pitch, foot, d, hr, inside, H, V, Vr }) {
  const S = h.rules.structure, m = S.timber[clsOf(h, hr)], kmod = S.timber.kmod[h.loads.serviceClass][S.snow.duration], a = (pitch * Math.PI) / 180, N = H * Math.cos(a) + V * Math.sin(a);
  const heel = heelPlates(h, { pitch, f: foot || d, inside: foot ? inside : 3000, hr, N, under: foot ? -d : 0 });
  const plates = { heel, block: foot ? blockPlates(h, { pitch, f: foot, inside, d, H, heel }) : null, splice: splicePlates(h, d, H), ridge: ridgePlates(h, { pitch, hr }) };
  const plate = (check, r, F) => ({ check, ref: 'EN 1995-1-1 8.2.3, 8.3', value: F, limit: r.Rd, u: r.Rd > 0 ? F / r.Rd : 99, unit: 'kN' }), count = (r) => `${r.n} each side, ${r.nails} nails`;
  const kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / hr) ** m.kh_exp)), sc = ((N * 1000) / (45 * hr) / (kmod * m.f_c_0_k)) * m.gamma_M, sm = ((N * 1000 * (hr / 2 - heel.offset)) / ((45 * hr * hr) / 6) / (kmod * kh * m.f_m_k)) * m.gamma_M;
  return {
    plates, splice: plate(`nailing plates at the butt joints of the joists (${count(plates.splice)}), tension`, plates.splice, H),
    checks: [
      ...(plates.block ? [plate(`nailing plates heel block – joist (${count(plates.block)}), shear along the joist`, plates.block, H)] : []),
      plate(`nailing plates at the heel (${count(heel)}), rafter foot along the bevel`, heel, N),
      { check: 'rafter foot: compression + bending from the plates beside its axis', ref: 'EN 1995-1-1 6.2.4 (6.19)', value: sc * sc + sm, limit: 1, u: sc * sc + sm, unit: '' },
      plate(`nailing plates at the ridge (one each side, ${plates.ridge.nails} nails), shear under unbalanced snow`, plates.ridge, Vr),
    ],
  };
}

/** The nailed joints of a tie roof for the drawing with the nail patterns (output/nailing.js). */
export function nailing(h, R) {
  if (!R.plates) return [];
  const P = R.plates, D = (h.dormers ?? []).find((d) => d.calc?.heel)?.calc, row = (title, r, n, faces, F, Rd = r.Rd) => ({ title, n, faces, nails: r.nails, F: Math.round(F * 10) / 10, Rd: Math.round(Rd * 10) / 10, drawing: r.drawing });
  const { H, V, Vr, fl } = R.tieInfo, a = (R.pitch * Math.PI) / 180;
  return [
    P.post ? row('Stub post: plywood gusset each face, kamspik', { ...P.heel, nails: P.heel.nails / 2 }, 1, 1, H) : row('Heel: rafter foot on the bevel', P.block ? { ...P.heel, drawing: { ...P.heel.drawing, members: [...P.heel.drawing.members, rect(0, 4000, -fl.depth, 0)] } } : P.heel, P.heel.n, 2, H * Math.cos(a) + V * Math.sin(a)),
    ...(P.block ? [row('Heel block on the joist', P.block, P.block.n, 2, H)] : []),
    row('Butt joint of the joists over a wall', P.splice, P.splice.n, 2, H),
    row('Ridge of the rafter pair', P.ridge, 1, 2, Vr),
    ...(D ? [row('Heel of a trimmer pair (each outer face)', D.heel, D.heel.n, 1, D.tr.N / 2)] : []),
  ];
}
