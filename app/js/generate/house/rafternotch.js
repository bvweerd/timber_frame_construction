// The notch (*hak*) in the underside of a rafter on the top plate and over a purlin (building.roof.seat: notch): a level
// seat and a plumb cut on the eaves side, instead of the bevelled block. The rafter sinks by its depth. What is left of
// the section is checked: shear at the notch, bending over the support, the bearing on the seat. Not at the ridge beam:
// there the rafter ends, and a notch on the tension side of an end splits it.
import { ROLE } from '../../core/roles.js';
import { refOf } from './plan.js';
import { compressionAt, notchFactor } from '../../structure/notch.js';
import { clsOf } from '../common.js';

/**
 * Sets R.notch when the project asks for a notch: its depth square to the rafter (mm). building.roof.seatDepth: a depth, or
 * 'auto' – the smallest of the rule with which the shallowest rafters pass and every seat and butt joint is long enough,
 * found by planning the rafters with each depth in turn (`plan`: without a word, on copies of the walls).
 * @param {any} h @param {any} R @param {(h: any, R: any) => void} plan sets R.lift and plans the rafters and their supports
 */
export function prepareNotch(h, R, plan) {
  const N = h.rules.structure.rafter_notch, seat = (d) => d / Math.sin(Math.atan(R.tan)), t = refOf(h.walls.find((w) => w.exterior)).t, asked = R.roof.seatDepth ?? N.depth_mm;
  R.notch = null;
  if (R.roof.seat !== 'notch') return;
  if (asked === 'auto') {
    const tried = N.depths_mm.filter((d) => seat(d) >= N.min_seat_mm).map((depth) => ({ depth, ...trial(h, R, { depth, t }, plan) })).sort((p, q) => p.errors - q.errors || p.rafter - q.rafter || p.depth - q.depth);
    if (tried.length) {
      // what fails without a notch too is not its fault
      const c = tried[0], bare = c.errors ? trial(h, R, null, plan).errors : 0;
      R.notch = { depth: c.depth, t };
      if (c.errors > bare) h.b.message('warning', `Rafters: no depth of the notch (hak) from ${N.depths_mm[0]} to ${N.depths_mm.at(-1)} mm passes at ${R.pitch}°; drawn with ${c.depth} mm. The bevelled seat block keeps the whole rafter.`, 'roof.notch');
      else h.b.message('info', `Rafters notched (hak) ${c.depth} mm deep, by calculation: the smallest depth with which rafters of 45 × ${c.rafter} pass and every seat is at least ${N.min_seat_mm} mm long.`, 'roof.notch');
      return;
    }
  }
  const depth = asked === 'auto' ? N.depths_mm.at(-1) : Number(asked);
  if (!N.depths_mm.includes(depth)) { h.b.message('error', `Rafters: a notch (hak) of ${R.roof.seatDepth} mm is not one of the depths of the rule (${N.depths_mm.join(', ')} mm); choose one of those, or by calculation.`, 'roof.notch'); return; }
  if (seat(depth) < N.min_seat_mm) { h.b.message('error', `Rafters: a notch (hak) of ${depth} mm at ${R.pitch}° gives a seat of only ${Math.round(seat(depth))} mm (at least ${N.min_seat_mm}, practice); choose a deeper notch or the bevelled seat block.`, 'roof.notch'); return; }
  R.notch = { depth, t };
}

/** The roof planned with one depth of the notch: how many errors, and the deepest rafter it takes. Nothing of it stays. */
function trial(h, R, notch, plan) {
  let errors = 0;
  const b = Object.assign(Object.create(h.b), { message: (/** @type {string} */ type) => { if (type === 'error') errors++; }, infoLine() {}, strength: [] });
  const copy = (/** @type {any} */ x) => ({ ...x, b, walls: x.walls.map((/** @type {any} */ w) => ({ ...w })), freePosts: x.freePosts && [...x.freePosts], floorPosts: x.floorPosts && [...x.floorPosts] });
  const levels = h.levels?.map(copy), top = { ...copy(h), strips: h.strips.map((/** @type {any} */ s) => ({ ...s })), ...(levels ? { levels, walls: levels.at(-1).walls } : {}) }, Rt = { ...R, notch };
  plan(top, Rt);
  const rafters = [...(Rt.strip?.values() ?? [])].map((x) => x.rafter?.depth ?? 0);
  return { errors: errors + (rafters.length ? 0 : 1), rafter: Math.max(0, ...rafters) };
}

/** The notch on a support of `width` mm across the ridge: dv its height at the plumb cut, len the level seat. */
export function seatOf(R, width) {
  if (!R.notch) return { dv: 0, len: 0, deep: 0 };
  const dv = Math.min(R.notch.depth / R.ca, width * R.tan);
  return { dv, len: dv / R.tan, deep: dv * R.ca };
}

/**
 * A butt joint in the middle of a purlin under notched rafters: the level seat starts at the eaves side of the purlin, so
 * the lower piece lies on half its width and the upper one on what the seat runs on past the middle. On a low pitch the
 * seat covers the whole purlin; on a steep one it ends too soon, and that is an error.
 * @param {any} h @param {any} R @param {any} s strip @param {any[]} lines the purlins with a joint over them @param {number} length of the rafter
 */
export function notchedJoints(h, R, s, lines, length) {
  if (!R.notch || !lines.length) return;
  const min = h.rules.structure.rafter_notch.min_seat_mm, upper = Math.min(...lines.map((l) => seatOf(R, l.beam.width).len - l.beam.width / 2));
  if (upper < min) h.b.message('error', `Rafters, roof strip ${s.id + 1}: notched (hak) and ${Math.round(length)} mm long, so with butt joints over the purlins – at ${R.pitch}° the upper piece lies on only ${Math.max(0, Math.round(upper))} mm of the purlin (at least ${min}); choose the bevelled seat block, or a smaller overhang so that the rafters come in one piece.`, 'roof.notch');
}

/**
 * The checks of a rafter of depth d at its notches. side: rafterSpans of the hardest side (mm of plan for q = 1),
 * load: the line load normal to the rafter (kN per m of rafter).
 */
export function notchChecks(h, R, { d, load, sides, purlin }) {
  if (!R.notch) return [];
  const S = h.rules.structure, T = S.timber, m = T[clsOf(h, d)], sc = h.loads.serviceClass, out = [], N = S.rafter_notch;
  const most = (f) => Math.max(...sides.map(f));
  for (const [q, dur] of [[load.uls, S.snow.duration], [load.ulsPermanent, 'permanent']]) {
    const k = T.kmod[sc][dur] / m.gamma_M, fv = k * m.f_v_k, kh = (x) => Math.min(m.kh_max, Math.max(1, (m.kh_ref / x) ** m.kh_exp));
    const at = (what, seat, V, M, Rv, taper) => {
      const hef = d - seat.deep, tau = (1.5 * V * 1000) / (T.k_cr * 45 * hef), kv = notchFactor({ h: d, hef, x: seat.len / 2 }), kt = taper == null ? 1 : notchFactor({ h: d, hef, x: 0, i: 1 / R.tan });
      const run = taper == null ? 0 : (1.5 * taper * 1000) / (T.k_cr * 45 * hef), u = Math.max(tau / kv, run / kt);
      out.push({ check: `shear at the notch ${what} (${dur})`, ref: 'EN 1995-1-1 6.5.2', value: u, limit: fv, u: u / fv });
      const sm = (M * 1e6) / ((45 * hef * hef) / 6), fm = k * kh(hef) * m.f_m_k;
      out.push({ check: `bending in the notched section ${what} (${dur})`, ref: 'EN 1995-1-1 6.1.6', value: sm, limit: fm, u: sm / fm });
      // the level seat: the force at 90° − pitch to the grain; the wood runs on past the seat on the upper side only
      const sb = (Rv * 1000) / (45 * (seat.len + T.bearing_extra_mm)), fb = compressionAt(k * m.f_c_0_k, k * m.f_c_90_k, T.k_c_90.discrete.solid, 90 - R.pitch);
      out.push({ check: `bearing on the seat of the notch ${what} (${dur})`, ref: 'EN 1995-1-1 6.1.5, 6.2.2', value: sb, limit: fb, u: sb / fb });
    };
    const n = (mm) => (q * mm) / 1000 / R.ca, qv = q / R.ca ** 2;       // kN along the rafter from mm of plan; kN/m of plan
    // on the plate: the cantilever of the eaves on the side of the plumb cut, the span on the side where the notch runs out
    at('on the top plate', seatOf(R, R.notch.t), n(R.ov), (q * (R.ov / R.ca) ** 2) / 2e6, (qv * (most((x) => x.R[0]) + R.ov)) / 1000, n(most((x) => x.R[0])));
    if (purlin) at('over the purlin', seatOf(R, purlin), n(most((x) => x.Vmax)), (q * most((x) => x.Mmax)) / R.ca ** 2 / 1e6, (qv * most((x) => Math.max(...x.R.slice(1, -1)))) / 1000);
  }
  const deep = seatOf(R, R.notch.t).deep;
  if (deep > N.max_fraction * d) out.push({ check: 'depth of the notch', ref: 'practice: at most a quarter of the rafter', value: deep, limit: N.max_fraction * d, u: deep / (N.max_fraction * d), unit: 'mm' });
  return out;
}

/**
 * The place of the screw from above on the seat of a notch (mm from the plumb cut): where a stock length goes deepest
 * into the 45 top plate, 40 at most. through(x): the rafter there, along the screw.
 */
export function screwAt(b, len, through) {
  const Ls = b.cat.fasteners.screws.structural_screw_8.lengths, deep = (x) => Math.max(0, ...Ls.map((L) => L - through(x)).filter((d) => d <= 40));
  let best = len / 2;
  for (let x = 20; x <= Math.max(20, len - 10); x += 1) if (deep(x) > deep(best) + 0.5) best = x;
  return best;
}

/**
 * A rafter board from c0 (the eaves side) to c1, notched where it lies on `seats` [{ c (the plumb cut), len, z }]: parts
 * of convex pieces, the last one cut and weighed as the whole board, the others drawn as pieces of it.
 */
export function rafterBoard(A, { a, c0, c1, sd, lo, up, seats, section, opt }) {
  const inward = -sd, cuts = [c0, ...seats.map((x) => x.c).filter((c) => (c - c0) * inward > 1 && (c1 - c) * inward > 1).sort((p, q) => (p - q) * inward), c1];
  const pieces = cuts.slice(1).map((e, i) => {
    const s = cuts[i], on = seats.find((x) => (s - x.c) * inward > -1 && (x.c + x.len * inward - s) * inward > 1);
    if (!on) return [[s, lo(s)], [e, lo(e)], [e, up(e)], [s, up(s)]];
    const end = on.c + on.len * inward, last = (end - e) * inward > -1;
    return [[s, on.z], ...(last ? [[e, on.z]] : [[end, on.z], [e, lo(e)]]), [e, up(e)], [s, up(s)]];
  });
  const draw = (p, x) => A.part('Rafter', section, p.map(([c, z]) => [a, c, z]), [1, 0, 0], opt.axis, { ...opt.part, role: ROLE.rafter, ...x });
  const whole = draw(pieces.pop(), {});
  pieces.forEach((p, i) => draw(p, { of: whole, element: `${opt.part.element}/tail/${i}` }));
  return whole;
}
