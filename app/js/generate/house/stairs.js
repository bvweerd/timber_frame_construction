// The stair in the stairs opening (*trappa*), built on site as a joiner or a self-builder does it: a straight flight
// of two stringers (*vangstycken*) with treads (*plansteg*) ripped from glued pine boards (limfog) and a child-safety
// strip under every nosing so the open rise stays under 100 mm. Two ways to carry the treads:
// - 'site' (default): housed treads (*inspårade plansteg*), the joiner's way: limträ stringers with a routed housing
//   of `housing_mm` for each tread, the tread glued in and screwed through the stringer into its ends, the stringers
//   held together by the glued treads and the child-safety strips, both screwed through the stringers into their ends
//   (no tie rods in sight). The stringer must be deep enough to hold the housing with
//   wood above the nosing and below the back of the tread: ± 233 mm at 36°, so limträ 56 × 270 (45 × 220 is too shallow).
// - 'cut': cut stringers (*sågade vangstycken*) of konstruktionsvirke 45 × 220 C24, the treads on the
//   seats, glued and screwed from above (holes plugged). A cut 45 × 220 keeps a throat of only ± 72 mm under the
//   notches – a free-spanning cut stringer needs ≥ 127 mm and spans ≤ 1.8 m (AWC DCA 6, practice) – so each stringer
//   is carried along its length by a stud wall (*trappvägg*: bottom plate, studs c/c 600, a sloping top plate), the
//   usual way with a closet under the stair.
// The rise follows from the storey height, the going from the step
// rule 2 · rise + going (rules/framing.yaml house.storey.stairs); the shortest flight that meets them is chosen. The
// stringers and the treads are sized by calculation (EN 1995-1-1 with the imposed load of a stair in a dwelling,
// EN 1991-1-1 cat. A). The flight runs from the edge of the opening where it arrives, along the long side of the
// opening, and down beyond it: it is checked against the walls of the ground storey and for headroom under the floor
// edge (BBR 8:232). With building.stairs 'bought' a ready-made stair is an item instead. docs/variants.md (Stairs).
import { sizeMember } from '../../structure/members.js';
import { beam } from '../../structure/timber.js';
import { lineLoad } from '../../structure/loads.js';
import { axes } from '../../core/builder.js';
import { clip } from '../../core/geometry.js';
import { cutStringers } from './stairwall.js';

const ceil5 = (x) => Math.ceil(x / 5 - 1e-9) * 5;

/**
 * The shortest straight flight for a total rise: n risers of h, n − 1 treads of going d, run (n − 1) · d.
 * @param {number} Htot mm from floor to floor @param {any} T rules.framing.house.storey.stairs
 * @returns {{ n: number, h: number, d: number, run: number, step: number } | null}
 */
export function flight(Htot, T) {
  let best = null;
  for (let n = Math.ceil(Htot / T.rise_mm[1] - 1e-9); n <= Math.floor(Htot / T.rise_mm[0] + 1e-9); n++) {
    const h = Htot / n, d = Math.max(T.going_min_mm, ceil5(T.step_length_mm[0] - 2 * h));
    if (2 * h + d > T.step_length_mm[1] + 1e-6) continue;
    const run = (n - 1) * d;
    if (!best || run < best.run) best = { n, h, d, run, step: 2 * h + d };
  }
  return best;
}

/** The footprint of a wall (its layers across the line) as a polygon in plan. */
function wallPoly(w) {
  const lo = Math.min(...w.layers.map((l) => l.p)), hi = Math.max(...w.layers.map((l) => l.q));
  const P = (p, k) => [p[0] + w.v[0] * k, p[1] + w.v[1] * k];
  return [P(w.a, lo), P(w.b, lo), P(w.b, hi), P(w.a, hi)];
}

/** Do two convex polygons in plan overlap by more than `tol` (separating axes)? */
function overlap(A, B, tol = 1) {
  for (const poly of [A, B]) for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], n = [q[1] - p[1], p[0] - q[0]], l = Math.hypot(...n);
    const pr = (X) => X.map((x) => (x[0] * n[0] + x[1] * n[1]) / l);
    const a = pr(A), b = pr(B);
    if (Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b)) <= tol) return false;
  }
  return true;
}

const insidePoly = (poly, p) => poly.every((q, i) => { const r = poly[(i + 1) % poly.length]; return (r[0] - q[0]) * (p[1] - q[1]) - (r[1] - q[1]) * (p[0] - q[0]) >= 0; }) || poly.every((q, i) => { const r = poly[(i + 1) % poly.length]; return (r[0] - q[0]) * (p[1] - q[1]) - (r[1] - q[1]) * (p[0] - q[0]) <= 0; });

/** Free distance from p in direction e (plan) to the nearest wall, up to `max`. */
function freeRun(walls, p, e, max = 3000) {
  const polys = walls.map(wallPoly);
  for (let k = 0; k <= max; k += 10) if (polys.some((q) => insidePoly(q, [p[0] + e[0] * k, p[1] + e[1] * k]))) return k;
  return max;
}

/**
 * The ends the flight can arrive at (the short sides of the opening), with its footprint and the free space at the
 * top (upstairs) and in front of the bottom step (downstairs).
 */
function candidates(h, hU, st, F, T) {
  const [xa, ya, xb, yb] = st.rect, along = xb - xa >= yb - ya, out = [];
  const W = (along ? yb - ya : xb - xa) - 2 * T.clearance_mm, Lg = along ? xb - xa : yb - ya;
  for (const [id, e] of along ? [['x0', [-1, 0]], ['x1', [1, 0]]] : [['y0', [0, -1]], ['y1', [0, 1]]]) {
    const v = along ? [0, 1] : [1, 0];
    const edge = id.endsWith('0') ? (along ? xa : ya) : (along ? xb : yb);
    const mid = along ? [edge, (ya + yb) / 2] : [(xa + xb) / 2, edge];
    const o = [mid[0] - e[0] * F.run - v[0] * (W / 2), mid[1] - e[1] * F.run - v[1] * (W / 2)];
    const at = (a, c) => [o[0] + e[0] * a + v[0] * c, o[1] + e[1] * a + v[1] * c];
    const foot = [at(-T.nosing_mm, 0), at(F.run, 0), at(F.run, W), at(-T.nosing_mm, W)];
    const clash = h.walls.filter((w) => overlap(foot, wallPoly(w)));
    const down = Math.min(...[0.15, 0.5, 0.85].map((f) => freeRun(h.walls, at(-T.nosing_mm, f * W), [-e[0], -e[1]])));
    const up = Math.min(...[0.15, 0.5, 0.85].map((f) => freeRun(hU.walls, at(F.run, f * W), e)));
    out.push({ id, e, v, o, at, W, Lg, foot, clash, down, up });
  }
  return out;
}

/** Build the stair in the stairs opening of the floor; returns its layout for the drawings, or null. */
export function buildStairs(h, fl, hU) {
  const { b, rules, project } = h, C = rules.framing.house.storey, T = C.stairs, st = fl.stairs, src = hU.src.stairs ?? {};
  const kind = project.building.stairs ?? T.kind, solid = kind === 'cut';
  if (kind === 'bought') {
    b.item('stair_straight', 1, `straight stair in the opening ${Math.round(st.sa1 - st.sa0)} × ${Math.round(st.sc1 - st.sc0)}; the stair maker measures on site`);
    return null;
  }
  const Htot = fl.zTop, F = flight(Htot, T);
  if (!F) {
    b.message('error', `Stairs: no straight stair from ${Math.round(Htot)} mm floor to floor meets rise ${T.rise_mm.join('–')} mm, going ≥ ${T.going_min_mm} mm and 2 · rise + going ${T.step_length_mm.join('–')} mm (BBR 8:232, practice); choose a bought stair or change the storey height.`, 'storey.stairs');
    return null;
  }
  const cands = candidates(h, hU, st, F, T);
  const want = ['x0', 'x1', 'y0', 'y1'].includes(src.top) ? cands.find((c) => c.id === src.top) : null;
  if (src.top && src.top !== 'auto' && !want) b.message('warning', `Stairs: top ${src.top} is not an end of the opening along its long side (${cands.map((c) => c.id).join(' or ')}); the stair arrives at the end chosen below.`, 'storey.stairs');
  const score = (c) => (c.clash.length ? -1e6 : 0) + Math.min(c.up, c.down);
  const K = want ?? cands.slice().sort((p, q) => score(q) - score(p))[0];
  const { e, v, o, W, Lg } = K, n = F.n, rise = F.h, going = F.d, run = F.run, nos = T.nosing_mm;
  if (!K.clash.length) for (const [where, free] of [['upstairs in front of the top step', K.up], ['in front of the bottom step', K.down]]) if (free < T.landing_min_mm) b.message('warning', `Stairs: ${Math.round(free)} mm free ${where} (to a wall) – keep at least ${T.landing_min_mm} mm (practice), or arrive at the other end of the opening (top).`, 'storey.stairs');
  if (K.clash.length) b.message('warning', `Stairs: the flight (run ${Math.round(run)} mm from the ${K.id} end of the opening) runs into wall${K.clash.length > 1 ? 's' : ''} ${K.clash.map((w) => w.id).join(', ')} of the ground storey; ${want ? 'arrive at the other end, ' : ''}move or lengthen the opening, or move the wall.`, 'storey.stairs');
  const tread = String(T.tread).split('x').map(Number), strip = String(T.strip).split('x').map(Number);
  const tt = tread[0], depth = going + nos, ts = solid ? Number(String(T.solid_stringers[0]).split('x')[0]) : 56, inner = solid ? W : W - 2 * ts;
  if (inner < T.min_width_mm) b.message('warning', `Stairs: free width between the stringers ${Math.round(inner)} mm; a stair in a dwelling usually has at least ${T.min_width_mm} mm (BBR 8:232 vägledning) – widen the opening to ${Math.round(T.min_width_mm + 2 * ts + 2 * T.clearance_mm)} mm.`, 'storey.stairs');
  if (depth > tread[1]) b.message('error', `Stairs: a tread of ${Math.round(depth)} mm does not come out of a ${T.tread} board.`, 'storey.stairs');
  const k = rise / going, cosA = going / Math.hypot(rise, going), angle = (Math.atan(k) * 180) / Math.PI;
  // headroom under the edge of the floor at the bottom end of the opening (ceiling battens and plasterboard below)
  const zUnder = fl.z0 - Number(String(C.ceiling_battens).split('x')[0]) - 13;
  const aEdge = run - Lg, headroom = aEdge > -nos ? zUnder - (rise + (aEdge + nos) * k) : Infinity;
  if (headroom < T.headroom_mm) b.message('warning', `Stairs: ${Math.round(headroom)} mm headroom under the floor edge at the bottom end of the opening; BBR 8:232 asks ${T.headroom_mm} mm – lengthen the opening by ${Math.round((T.headroom_mm - headroom) / k)} mm.`, 'storey.stairs');
  // --- strength: the stringers (inclined beams: the load per horizontal m, cos² α across the member) and a tread
  const S = rules.structure, I = S.imposed.stairs, L = h.loads;
  const common = { S, cat: b.cat, snow: L.snow, serviceClass: L.serviceClass, safetyClass: L.safetyClass, duration: I.duration, psi2: I.psi2 };
  const gl = b.cat.group('glulam')?.strength_class ?? 'GL30c', group = solid ? 'structural' : 'glulam', cls = solid ? 'C24' : gl;
  // housed: deep enough for the housing with wood above the nosing line and below the back corner of the tread
  const Dmin = solid ? 0 : cosA * (rise + T.stringer_above_nosing_mm + nos * k + tt) + T.housing_below_mm, gd = T.housing_mm;
  const list = solid ? T.solid_stringers : T.stringers, fits = list.filter((s) => Number(s.split('x')[1]) >= Dmin);
  if (!fits.length) b.message('error', `Stairs: no stringer of ${list.join(', ')} is deep enough (${Math.round(Dmin)} mm) to house the treads (${T.stringer_above_nosing_mm} mm above the nosing, ${T.housing_below_mm} mm below the tread).`, 'storey.stairs');
  const cand = (fits.length ? fits : list.slice(-1)).filter((s) => b.cat.findSection(s, [group])).map((s) => { const [w, d] = s.split('x').map(Number); return { kind: solid ? 'solid' : 'glulam', width: w, depth: d, section: s, groups: [group], cls }; });
  const Lh = run + nos, Ls = Lh / cosA, mat = solid ? 'konstruktionsvirke' : 'limträ';
  const str = solid ? { ...cand[0], result: null } : sizeMember({ ...common, candidates: cand, L: Ls, load: { g: T.dead_load_kn_m2, q: I.q, width: (W / 2) * cosA * cosA }, limit: S.deflection.joist, bearing: 100, support: 'the floor and the header' });
  if (!solid) report(b, 'Stair stringers (vangstycken)', str, `2 × ${mat} ${str.section.replace('x', ' × ')} ${cls}, ${Math.round(Lh)} mm horizontal at ${angle.toFixed(1)}°`);
  const Lt = solid ? W - ts : inner + gd;
  const gSelf = (depth * tt * 1e-6 * b.cat.density('panels') * 9.81) / 1000;
  const lu = lineLoad(S, { g: 0, q: I.q, width: depth, gSelf, safetyClass: L.safetyClass });
  const base = { cls: 'C14', b: depth, h: tt, L: Lt, psi2: I.psi2, serviceClass: L.serviceClass, duration: I.duration, limit: S.deflection.joist, bearing: solid ? ts : gd, support: solid ? 'the stringers' : 'the housings' };
  const tU = beam(S, { ...base, uls: lu.uls, ulsPermanent: lu.ulsPermanent, G: lu.G, Q: lu.Q });
  // the concentrated load Qk for local effects, not together with qk (EN 1991-1-1 6.2.1 (4)); ULS only
  const ls = lineLoad(S, { g: 0, q: 0, width: 0, gSelf, safetyClass: L.safetyClass }), lp = lineLoad(S, { g: 0, q: 0, width: 0, qLine: I.Q, safetyClass: L.safetyClass });
  const tP = beam(S, { ...base, uls: ls.uls, ulsPermanent: ls.ulsPermanent, G: ls.G, Q: 0, points: [{ a: Lt / 2, uls: lp.uls, ulsPermanent: 0, G: 0, Q: 0 }] });
  const tr = tU.utilisation >= tP.utilisation ? tU : tP;
  report(b, 'Stair treads (plansteg)', { ok: tr.ok, result: tr, L: Lt, load: lu }, `limfog furu ${tt} × ${Math.round(depth)} (taken as C14), span ${Math.round(Lt)} mm, ${tr === tP ? `${I.Q} kN at midspan` : `${I.q} kN/m²`}`);
  const D = str.depth || Number(list.slice(-1)[0].split('x')[1]), vD = D / cosA;
  // --- the parts, in the axes of the flight: a up the stair from the bottom riser, c across, z up from the floor
  const A = axes(b, { o: [o[0], o[1], 0], u: [e[0], e[1], 0], v: [v[0], v[1], 0] });
  b.begin('Stairs', `${n} risers of ${rise.toFixed(1)} mm, going ${going} mm, stringers ${mat} ${str.section}`);
  // limträ: the top edge above the nosing line, the treads housed; konstruktionsvirke: cut stringers
  const top = (a) => rise + T.stringer_above_nosing_mm + (a + nos) * k;
  let poly = [[-nos - 2000, top(-nos - 2000)], [run + 2000, top(run + 2000)], [run + 2000, top(run + 2000) - vD], [-nos - 2000, top(-nos - 2000) - vD]];
  poly = clip(clip(clip(clip(poly, [-1, 0], nos), [1, 0], run), [0, -1], 0), [0, 1], Htot);
  const cut = solid ? cutStringers(b, A, { T, n, rise, going, run, k, cosA, vD, tt, W, ts, section: str.section, angle, slab: (project.building.foundation?.kind ?? 'slab') !== 'crawl' }) : null;
  if (cut) { poly = cut.outline; b.message('info', `Stair stringers (vangstycken): 2 × konstruktionsvirke ${str.section.replace('x', ' × ')} C24, cut (sågade), throat ${Math.round(cut.throat)} mm, carried along their length by a stud wall (trappvägg) ${T.wall.replace('x', ' × ')} c/c ${T.wall_spacing_mm}: a free-spanning cut stringer needs a throat ≥ ${T.throat_free_mm} mm and spans ≤ ${T.span_free_mm} mm (AWC DCA 6, practice).`, 'strength.stairs'); }
  const stringers = cut ? cut.stringers : [0, W - ts].map((c, i) => A.part('Stair stringer (vangstycke)', str.section, poly.map(([a, z]) => [a, c, z]), [0, 1, 0], [going, 0, rise], { groups: [group], origin: 'rule:storey.stairs', element: `stairs/stringer/${i}`, note: `${mat} ${cls}: plumb cut at the top, level cut on the floor (${angle.toFixed(1)}°)` }));
    const sh = Math.max(0, Math.min(strip[1], ceil5(rise - tt - T.open_gap_mm)));
  const scr = (pos, dir, o2) => A.screw(pos, dir, o2);
  const along = (c0, c1) => { const m = Math.max(2, Math.ceil((c1 - c0) / 300)); return Array.from({ length: m }, (_, j) => c0 + ((j + 0.5) * (c1 - c0)) / m); };
  for (let i = 1; i < n; i++) {
    const zt = i * rise, a0 = (i - 1) * going;
    A.box('Stair tread (plansteg)', T.tread, [a0 - nos, solid ? 0 : ts, zt - tt], [i * going, solid ? W : W - ts, zt], { groups: ['panels'], rip: depth, ...(solid ? {} : { length: inner + 2 * gd }), origin: 'rule:storey.stairs', element: `stairs/tread/${i}`, note: `limfog furu, ripped to ${Math.round(depth)}, nosing rounded${solid ? '' : `, ${gd} mm into the housing at each end`}` });
    // cut stringers: the tread on the seat, glued and screwed from above into the stringer (holes plugged)
    if (solid) for (const c of [ts / 2, W - ts / 2]) for (const a of [a0 + 40, i * going - 40]) scr([a, c, zt - 10], [0, 0, -1], { through: tt - 10, receive: 60, penetration: 40, type: 'structural_screw_5', label: 'stair tread – stringer, from above, hole plugged (+ glue)' });
    // housed: glued in the housing, two screws through each stringer into the end of the tread (heads plugged)
    else for (const [c, d] of [[0, 1], [W, -1]]) for (const a of [a0 + 40, i * going - 60]) scr([a, c, zt - tt / 2], [0, d, 0], { through: ts, receive: inner, penetration: 70, type: 'structural_screw_5', label: 'stair stringer – tread end, through the housing (+ glue), hole plugged' });
    if (sh > 0) {
      A.box('Stair child-safety strip', T.strip, [a0, ts, zt - tt - sh], [a0 + strip[0], W - ts, zt - tt], { groups: ['structural'], rip: sh, origin: 'rule:storey.stairs', element: `stairs/strip/${i}`, note: `under the nosing: the open rise ${Math.round(rise - tt - sh)} mm (≤ 100)` });
      for (const c of along(ts, W - ts)) scr([a0 + strip[0] / 2, c, zt - tt - sh], [0, 0, 1], { through: sh, receive: tt, penetration: 30, type: 'structural_screw_5', label: 'stair strip – tread, from below (+ glue)' });
      // housed: the strip ties the stringers too, a screw through each stringer into its end (hole plugged)
      if (!solid) for (const [c, d] of [[0, 1], [W, -1]]) scr([a0 + strip[0] / 2, c, zt - tt - sh / 2], [0, d, 0], { through: ts, receive: inner, penetration: 70, type: 'structural_screw_5', label: 'stair stringer – strip end (+ glue), hole plugged' });
    }
  }
  // the stringers: angle brackets to the header at the top and to the floor at the bottom
  const slab = (project.building.foundation?.kind ?? 'slab') !== 'crawl';
  if (solid) for (const [c, s] of [[ts, 1], [W - ts, -1]]) b.angleBracket({ c: A.p(run, c, (n - 1) * rise - tt - 15), nA: A.d(-1, 0, 0), nB: A.d(0, s, 0), note: 'cut stair stringer to the header of the opening' });
  else for (const [c, s] of [[ts, 1], [W - ts, -1]]) {
    for (const z of [Htot - 80, Htot - 200]) b.angleBracket({ c: A.p(run, c, z), nA: A.d(-1, 0, 0), nB: A.d(0, s, 0), note: 'stair stringer to the header of the opening' });
    b.angleBracket({ c: A.p(60, c, 0), nA: A.d(0, 0, 1), nB: A.d(0, s, 0), note: `stair stringer to the floor${slab ? ' (2 expansion anchors)' : ' (screws into the floor joists)'}` });
  }
  if (slab) b.item('expansion_bolt', solid ? cut.anchors : 4, solid ? 'bottom plates of the stair walls to the slab' : 'stair stringers to the slab');
  b.item('wood_glue_pu', 1, `stair: treads${solid ? '' : ' in the housings'} and strips glued`);
  // guarding: a railing along every open side of the flight, a handrail on the wall where a side is against one
  const slope = Math.hypot(run + nos, Htot) / 1000;
  const sides = [[-120, 0], [W, W + 120]].map(([c0, c1]) => h.walls.some((w) => overlap([K.at(-nos, c0), K.at(run, c0), K.at(run, c1), K.at(-nos, c1)], wallPoly(w))));
  const open = sides.filter((x) => !x).length;
  if (open) b.item('railing_indoor', Math.ceil(open * slope), `m along the open side${open > 1 ? 's' : ''} of the flight, with the handrail (BBR 8:232, 8:2321)`);
  if (open < 2) b.item('stair_handrail', Math.ceil((2 - open) * slope), 'm on the wall beside the flight, with brackets');
  b.end();
  b.message('info', `Stairs: built on site (stringers ${mat} ${str.section}), ${n} risers of ${rise.toFixed(1)} mm and ${n - 1} treads, going ${going} mm (2 · rise + going = ${Math.round(F.step)} mm), ${angle.toFixed(1)}°, run ${Math.round(run)} mm, free width ${Math.round(inner)} mm, arriving at the ${K.id} end of the opening; headroom ${Number.isFinite(headroom) ? `${Math.round(headroom)} mm` : 'open above'}. Checked against BBR 8:232 (going ≥ ${T.going_min_mm}, headroom ${T.headroom_mm}) and the step rule (practice).`, 'storey.stairs');
  const world = (a, c) => K.at(a, c);
  // the section across at the middle of a tread: heights relative to the tread top
  return {
    n, rise, going, run, nosing: nos, width: W, inner, angle, Htot, step: F.step, top: K.id, headroom, aEdge, zUnder,
    e, v, o, stringer: { kind: solid ? 'solid' : 'glulam', section: str.section, cls, depth: D, width: ts, length: Math.round(stringers[0].length), poly, throat: cut?.throat }, wall: cut ? { ...cut.wall, topLength: Math.round(b.parts.find((d) => d.name === 'Stair wall top plate')?.length ?? 0) } : null, wallSection: solid ? T.wall : null,
    cut: solid ? { stringer: [rise / 2 - tt - vD, -tt], tread: [0, W], wall: [rise / 2 - tt - vD - cut.tp, rise / 2 - tt - vD], ww: cut.ww } : { stringer: [T.stringer_above_nosing_mm + (depth / 2) * k - vD, T.stringer_above_nosing_mm + (depth / 2) * k], tread: [ts - gd, W - ts + gd] }, tread: { t: tt, depth, length: solid ? W : inner + 2 * gd, board: T.tread },
    housing: solid ? 0 : gd, strip: sh ? { section: T.strip, h: sh } : null, open,
    treads: Array.from({ length: n - 1 }, (_, j) => [world((j) * going - nos, 0), world((j + 1) * going, 0), world((j + 1) * going, W), world(j * going - nos, W)]),
    footprint: K.foot, strength: { stringer: str.result?.utilisation, tread: tr.utilisation },
  };
}

/** b.strength and a message for a member of the stair. */
function report(b, member, r, name) {
  if (!r?.result) return;
  b.strength.push({ kind: 'beam', member, section: name, span: r.L, load: r.load, ok: r.ok, utilisation: r.result.utilisation, governs: r.result.governs, checks: r.result.checks ?? [] });
  b.message(r.ok ? 'info' : 'error', `${member}: ${name}, utilisation ${Math.round(r.result.utilisation * 100)} % (${r.result.governs}).`, 'strength.stairs');
}
