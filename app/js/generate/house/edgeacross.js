// The thickened edge of a slab under a heavy post, seen across the wall: the wall stands near the outside, so the pressure under
// the edge is largest there and the edge wants to turn. A strip 1 m wide of edge and slab together lies on the EPS (Hetényi,
// structure/elastic.js); where it lifts nothing pulls. Bars at the top, from the edge into the slab, take the moment; crushed
// stone laid deeper under the edge spreads the pressure to the ground.
import { onBed } from '../../structure/elastic.js';

/** Bending (kNm/m) and shear (kN/m) that the slab beside the edge takes with bars at its top, cc apart. EN 1992-1-1 6.1, 6.2.2. */
export function slabTop(rules, cc) {
  const S = rules.structure, R = S.foundation.reinforced, br = rules.framing.house.groundwork.bars, d = rules.framing.house.slab.concrete_mm - br.cover_mm - br.d / 2;
  const As = ((Math.PI * br.d ** 2) / 4) * (1000 / cc), z = d - (As * R.f_yd) / ((R.f_ck / S.foundation.concrete.gamma_c) * 1000) / 2, k = Math.min(2, 1 + Math.sqrt(200 / d));
  return { m: (As * R.f_yd * z) / 1e6, v: (0.035 * k ** 1.5 * Math.sqrt(R.f_ck) * d) };
}

/**
 * A line load q (kN/m) at `at` mm from the outside of an edge B wide.
 * @param {any} rules @param {{ B: number, at: number, q: number, soft?: boolean }} o soft: the EPS after creep on soft ground, uncracked concrete
 * @returns {{ wide: number, m: number, v: number, end: number }} wide: as if q pressed evenly on this width (mm); m (kNm/m, tension at the top)
 *   and v (kN/m) in the slab beside the edge; end: how far from the outside its mesh alone carries the moment
 */
export function acrossEdge(rules, { B, at, q, soft = false }) {
  const Sl = rules.framing.house.slab, F = rules.structure.foundation, X = F.elastic, L = B + 3000, hF = Sl.concrete_mm + Sl.strip_depth_mm, own = (t) => (F.concrete_kn_m3 * t) / 1000;
  const EI = ((X.E_c * 1000 * hF ** 3) / 12) * (soft ? 1 : X.cracked), k = (soft ? X.bed_soft : X.bed_stiff) * 1000, mesh = (F.mesh.as_mm2_m * F.mesh.f_yd * F.mesh.lever_mm) / 1e6;
  const o = { L, points: [{ u: at, G: q, Q: 0 }], segs: [{ u0: 0, u1: B, G: own(hF), Q: 0 }, { u0: B, u1: L, G: own(Sl.concrete_mm), Q: 0 }], bend: [{ u0: B, u1: L, f: (Sl.concrete_mm / hF) ** 3 }] };
  let r, off = '', thin = [];
  for (let i = 0; i < 12; i++) {
    [r] = onBed([{ ...o, thin }], { EI, k, step: 50 });
    // the bed only pushes: where the strip lifts it is not there
    const next = r.us.slice(1).flatMap((u, j) => (r.wG[j] + r.wG[j + 1] < 0 ? [{ u0: r.us[j], u1: u, f: 0 }] : [])), key = next.map((x) => x.u0).join();
    if (key === off) break; off = key; thin = next;
  }
  const peak = Math.max(...r.us.map((u, j) => r.wG[j] * k - own(u <= B ? hF : Sl.concrete_mm))), node = (j) => r.us[Math.floor((j + 1) / 2)];
  const slab = r.MG.map((m, j) => ({ u: node(j), m: -m, v: Math.abs(r.VG[j]) })).filter((x) => x.u >= B - 1);
  return { wide: (q / peak) * 1000, m: Math.max(0, ...slab.map((x) => x.m)), v: Math.max(...slab.map((x) => x.v)), end: Math.max(B, ...slab.filter((x) => x.m > mesh).map((x) => x.u)) };
}

/**
 * The narrowest edge with bars at the top across it that carries the heavy posts: { B, e, cc, stone, high, checks, spot, across: { length, at } }.
 * at: the stretches (beam i, from u0 to u1 mm) where the mesh of the slab is not enough.
 * @param {any} h @param {any[]} beams @param {{ on: Function, checks: Function, along: Function, alone: Function, side: Function, uls: Function, tried: Function }} t what slab.js checks an edge with
 */
export function heavyEdge(h, beams, { on, checks, along, alone, side, uls, tried }) {
  const { rules } = h, S = rules.framing.house.slab, A = S.heavy_edge, br = rules.framing.house.groundwork.bars, e = 'S300';
  return tried(A.widths_mm.flatMap((B) => A.stone_mm.flatMap((stone) => A.bars_cc_mm.map((cc) => ({ B, stone, cc })))), ({ B, stone, cc }) => {
    const m = on(beams, B), top = slabTop(rules, cc), R = m.spots.map((s) => {
      const f = side(s.i), line = uls(s.G, s.Q), inside = s.u < beams[s.i].j0 - 1 || s.u > beams[s.i].j1 + 1;
      if (inside) return { B, e, stone, cc, spot: s, checks: checks(s.G, s.Q, B / 1000, (B - f.t) / 2, e, B, stone) };
      const x = acrossEdge(rules, { B, at: f.at, q: line }), wide = Math.min(B, x.wide);
      return { B, e, stone, cc, spot: s, checks: checks(s.G, s.Q, wide / 1000, Math.max(0, wide - f.q), e, wide, stone) };
    });
    // the slab beside the edge: on the stiff bed and on the soft one, there with the reaction of that bed
    const S1 = [[m.spots[0], false], [m.soft, true]].filter(([s]) => s.u >= beams[s.i].j0 - 1 && s.u <= beams[s.i].j1 + 1).map(([s, soft]) => acrossEdge(rules, { B, at: side(s.i).at, q: uls(s.G, s.Q), soft }));
    const M = Math.max(0, ...S1.map((x) => x.m)), V = Math.max(0, ...S1.map((x) => x.v)), bars = [
      { check: `slab beside the edge: bars ø${br.d} c/c ${cc} at the top across it, bending`, ref: 'SS-EN 1992-1-1 6.1; Hetényi, Beams on Elastic Foundation', value: M, limit: top.m, u: M / top.m, unit: 'kNm/m' },
      { check: 'slab beside the edge: shear without stirrups', ref: 'SS-EN 1992-1-1 6.2.2', value: V, limit: top.v, u: V / top.v, unit: 'kN/m' }];
    const worst = R.reduce((x, y) => (Math.max(...y.checks.map((c) => c.u)) > Math.max(...x.checks.map((c) => c.u)) ? y : x)), { high, list } = along(m, B);
    const out = { ...worst, high, checks: [...worst.checks, ...bars, ...list] };
    if (out.checks.some((c) => c.u > 1)) return out;
    const at = [];
    for (const s of m.all.filter((x) => alone(x, B, m) > 1)) { const [u0, u1] = [Math.max(0, s.u - A.past_mm), Math.min(beams[s.i].L, s.u + A.past_mm)], l = at.findLast((x) => x.i === s.i); if (l && u0 <= l.u1) l.u1 = Math.max(l.u1, u1); else at.push({ i: s.i, u0, u1 }); }
    return { ...out, across: { at, length: Math.ceil((Math.max(...S1.map((x) => x.end), B) + br.bond * br.d) / 100) * 100 - br.cover_mm } };
  });
}

/** Those stretches on the plan: on the outside of the edge from a to b, v the way into the house, bars: the part with bars across it. */
export function barsAcross(r) {
  const at = r.across.at.map(({ i, u0, u1 }) => { const x = r.beams[i], c0 = Math.max(u0, x.j0), c1 = Math.min(u1, x.j1); return { a: x.place(u0), b: x.place(u1), v: x.v, bars: c1 > c0 ? [x.place(c0), x.place(c1)] : null }; });
  return { cc: r.cc, stone: r.stone, length: r.across.length, at };
}

/** What the text of the edge says of them. */
export const heavySays = (rules, r) => (!r.cc ? '' : `, at the heavy posts bars ø${rules.framing.house.groundwork.bars.d} c/c ${r.cc} at the top across it${r.stone > rules.framing.house.groundwork.stone_mm ? ` on ${r.stone} mm crushed stone` : ''}`);
