// The top plate of a wall under a beam or a glulam post of the roof: pressed across its grain over the width of what stands
// on it, not over the whole pack of studs below. Where that is too much a steel plate as long as the pack spreads the load
// (as crossplate.js does in a floor).
import { refOf } from './plan.js';
import { result } from './bracing.js';

/** The thickness (mm) a steel plate needs that overhangs its support by c mm under σ N/mm²: c = t·√(fy / (3·σ·γM0)), EN 1993-1-8 (6.5). */
export const plateNeed = (S, c, sigma) => c * Math.sqrt((3 * sigma) / S.bearing_plate.f_y);

/** The design strength of a wall's plate across the grain over a pack of studs, kc,90 of a continuous support included (N/mm²). */
export function plateStrength(h, w) {
  const S = h.rules.structure, T = S.timber, m = T[h.b.cat.calcClass(refOf(w).stud ?? '45x95')];
  return (T.k_c_90.continuous.solid * T.kmod[h.loads.serviceClass][S.snow.duration] * m.f_c_90_k) / m.gamma_M;
}

/**
 * The contact of a beam or post, wide mm along wall w, on the top plate over a pack of studs: the check, and the steel plate
 * where it needs one – also where the pack is wider than the load spreads through the plate (45° through its 45 mm).
 * @param {any} h @param {any} w @param {{ N: number, wide: number, deep: number, pack: number, spread?: boolean }} o N kN design; deep: across the wall (mm); spread: the pack is as wide as it is for the load
 * @returns {{ value: number, limit: number, u: number, N: number, on: number, plate: { t: number, along: number, across: number, u: number } | null }}
 */
export function seatOn(h, w, { N, wide, deep, pack, spread = true }) {
  const S = h.rules.structure, X = S.bearing_plate, frame = refOf(w), ts = Number(frame.stud.split('x')[0]), limit = plateStrength(h, w);
  const at = (on, d) => { const value = (N * 1000) / (d * (on + 2 * S.timber.bearing_extra_mm)); return { value, limit, u: value / limit, N, on }; };
  const bare = at(Math.min(wide, pack), Math.min(deep, frame.t));
  if (!(N > 0) || (bare.u <= 1 && !(spread && pack > wide + 2 * ts))) return { ...bare, plate: null };
  const need = plateNeed(S, Math.max(0, pack - wide) / 2, (N * 1000) / (pack * frame.t)), t = [X.thickness_mm, ...X.cross_mm].find((x) => x >= need);
  return t ? { ...at(pack, frame.t), plate: { t, along: pack, across: frame.t, u: (need / t) ** 2 } } : { ...bare, plate: null };
}

/** The strength result of the worst of these contacts under the posts of a roof strip. @param {any} h @param {any} s @param {any[]} posts */
export function seatCheck(h, s, posts) {
  const all = posts.filter((p) => p.seat?.N > 0); if (!all.length) return;
  const p = all.reduce((x, y) => (y.seat.u > x.seat.u ? y : x)), { seat } = p, steel = [...new Set(all.map((x) => x.seat.plate?.t).filter(Boolean))].sort((x, y) => x - y);
  result(h.b, 'stud', `Top plates under the posts of the beams, roof strip ${s.id + 1}`, `worst ${p.name}: N = ${seat.N.toFixed(1)} kN on ${Math.round(seat.on)} mm of the plate${steel.length ? `, steel plates of ${steel.join(' and ')} mm where the timber alone is too soft` : ''}`,
    [{ check: 'top plate: compression across the grain', ref: 'EN 1995-1-1 6.1.5', value: seat.value, limit: seat.limit, u: seat.u, unit: 'N/mm²' }], 'more studs side by side, a wider beam or one more support of the beam is needed – ask the engineer.', 'strength.stud');
}

/** The steel plate of a post, drawn and on the list. @param {any} b @param {any} p the post (seat) @param {number[]} pos its middle on the top plate @param {number[]} axis along the wall @param {number} [deep] longer across the wall: it is the bearing plate of the beam as well */
export function drawSeat(b, p, pos, axis, deep = 0) {
  const { t, along, across } = p.seat.plate, d = Math.max(across, deep), name = `${Math.round(along)} × ${Math.round(d)} × ${t} mm`;
  b.hardware({ id: `bearing_plate_seat_${t}`, pos, n: [0, 0, 1], axis, size: [along, d, t], label: `steel plate ${name}`, note: `on the top plate over all the studs of ${p.name}, S235, ${name}, holes for the screws` });
}
