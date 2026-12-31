// Where the studs of the knee wall of a mono-pitch roof on rafters stand (monorafters.js): over the studs of the wall
// below, so that the single top plate of the wall carries no stud between its own (in-line framing, as Svenskt Trä
// advises for a stud wall on a stud wall: practice); over an opening, on its header, at most c/c 600. The rafters land on
// the double top plate of the knee wall between its studs: that plate is checked in bending under a rafter.
import { STUDS } from '../../core/roles.js';
import { result } from './bracing.js';
import { clsOf } from '../common.js';

/**
 * The left edges (a) of the knee wall studs: the members of wall w that reach its top plate (studs, king studs,
 * cripples over a header, end studs), one for members closer than 140 mm (a king and its jack), the ends of the strip,
 * and studs added at most c/c sp where the wall has none (a header under the top plate).
 */
export function kneeStuds(h, R, s, w, sp) {
  const { b, H } = h, top = H - 45 - 2;
  const under = b.parts.filter((d) => d.element?.startsWith(`wall/${w.id}/`) && STUDS.has(d.role) && Math.max(...[...d.bottom, ...d.top].map((q) => q[2])) >= top)
    .map((d) => R.F.ac([d.mid[0], d.mid[1]])[0] - 22.5).filter((a) => a > s.a0 - 1 && a < s.a1 - 44);
  const all = [s.a0, ...under, s.a1 - 45].sort((p, q) => p - q), out = [];
  for (const a of all) if (!out.length || a - out.at(-1) >= 140) out.push(a); else if (a === s.a1 - 45) out[out.length - 1] = a;
  // fill a gap wider than the spacing (over a header) at even steps
  const filled = [];
  out.forEach((a, i) => {
    filled.push(a);
    const next = out[i + 1];
    if (next == null || next - a <= sp) return;
    const n = Math.ceil((next - a) / sp);
    for (let j = 1; j < n; j++) filled.push(a + ((next - a) * j) / n);
  });
  return { studs: filled, over: under.length };
}

/**
 * The double top plate of the knee wall under a rafter midway between two of its studs (both plies laid flat, 45 high:
 * bending about their weak axis, EN 1995-1-1 6.1.6 with kh); N the rafter reaction (design, kN, snow leading).
 */
export function kneePlateCheck(h, s, { studs, t, N }) {
  const { b, rules, loads } = h, S = rules.structure, T = S.timber[clsOf(h, t)], gap = Math.max(...studs.slice(1).map((a, i) => a - studs[i]));
  const kh = Math.min(T.kh_max, Math.max(1, (T.kh_ref / 45) ** T.kh_exp)), fm = (S.timber.kmod[loads.serviceClass][S.snow.duration] * kh * T.f_m_k) / T.gamma_M;
  const sm = ((N * 1000 * gap) / 4) / ((2 * t * 45 * 45) / 6);
  result(b, 'beam', `Top plate of the knee wall, roof strip ${s.id + 1}`, `2 × 45 × ${t} ${clsOf(h, t)} laid flat, a rafter (${N.toFixed(1)} kN) midway between knee wall studs ${Math.round(gap)} mm apart (the studs stand over those of the wall below)`,
    [{ check: 'double top plate: bending under a rafter between the studs', ref: 'EN 1995-1-1 6.1.6', value: Math.round(sm * 100) / 100, limit: Math.round(fm * 100) / 100, u: sm / fm, unit: 'N/mm²' }], 'a stud of the knee wall under each rafter (a stud beside it in the wall below), or a deeper knee wall plate – ask the engineer.', 'strength.knee');
}
