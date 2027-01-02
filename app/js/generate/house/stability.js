// Wind, studs, racking and anchors of a house (docs/plan.md §8, phase 6): after the walls and the roof, with the
// loads of the site (snow sk, wind vb and terrain). Every result goes to b.strength with its checks (value, limit,
// utilisation, clause), so the Structure tab and the calculation report can write it out; a check that fails is an
// error that says what would help. Planning values: the structural engineer decides.
import { peakPressure } from '../../structure/loads.js';
import { centreOf, monoWind, wallShares } from '../../structure/racking.js';
import { stud } from '../../structure/timber.js';
import { tributary, trussSpacing } from './roofplan.js';
import { highest, meanHeight, refOf } from './plan.js';
import { landingUls } from './landings.js';
import { timberFloor } from './frame.js';
import { wallAbove } from './floorgeom.js';
import { rackingPerMetre, rackingSheets, panels, result } from './bracing.js';
import { headerJoints } from './joints.js';
import { studEnds } from './studends.js';
import { hangerChecks, plateAnchors, sillAnchors, upliftPath } from './connections.js';
import { plates } from './diaphragm.js';
import { freeTops } from './walltops.js';
import { endStuds } from './endstuds.js';
import { pinnedBay, studCombos, studWind } from './studloads.js';

/** Net horizontal coefficient of the roof across the ridge by its pitch (rules/structure.yaml). */
export const roofPush = (W, pitch) => { const [[p0, c0], [p1, c1]] = W.cpe_roof_horizontal; return c0 + (c1 - c0) * Math.min(1, Math.max(0, (pitch - p0) / (p1 - p0))); };

const r2 = (x) => Math.round(x * 100) / 100;

/** The peak wind pressure at the ridge (mm above the slab) with the site's wind speed and terrain. */
export function siteWind(h, ridge) {
  const W = h.rules.structure.wind, site = h.project.site;
  return peakPressure(h.rules.structure, site?.windSpeed ?? W.default_vb, site?.terrain ?? W.default_terrain, ridge / 1000);
}

/**
 * The king and jack studs beside an opening as one pack (screwed together, frame.js): the reaction of the header, what
 * lands on the king stud, and the wind on half the opening and half a stud bay (EN 1995-1-1 6.3.2). Above the header
 * only the king stud goes on; the bending there is less.
 * @param {any} h @param {any} w wall @param {{ width: number, centre?: number, u0?: number, u1?: number, kind?: string }} o opening @param {any} header sized header @param {number} L clear height
 * @param {number} [bay] to the next stud beside it (mm), where pins made that more than the spacing
 */
export function sideStuds(h, w, o, header, L, bay = 0) {
  const S = h.rules.structure, l = refOf(w), [ts, depth] = l.stud.split('x').map(Number), line = h.lineLoads?.(w) ?? { G: 0, Q: 0 };
  const uls = header.load?.uls || 1, R = header.result?.reaction ?? 0;   // the header's reaction in G and Q by its loads
  const sum = header.sums ?? { G: header.load?.G ?? 0, Q: header.load?.Q ?? 0 }, f = R / (S.safety.gamma_d[h.loads.safetyClass] * Math.max(S.combination.g_610a * sum.G, S.combination.g_610b * sum.G + S.combination.q * sum.Q) || uls);
  const s = Math.max(l.spacing, bay) / 1000, rest = w.landings ? w.rest : line;
  // a truss, rafter or joist that lands on the pack itself, past the end of the header: the heavier side
  const mid = o.u0 != null ? (o.u0 + o.u1) / 2 : w.len / 2 + o.centre, on = [-1, 1].map((d) => (w.landings ?? []).filter((x) => { const e = (x.u - mid) * d - o.width / 2; return e >= ts && e < (1 + header.jacks) * ts; }).reduce((a, x) => ({ G: a.G + x.G, Q: a.Q + x.Q }), { G: 0, Q: 0 })).reduce((a, x) => (x.G + x.Q > a.G + a.Q ? x : a));
  const G = sum.G * f + rest.G * s / 2 + on.G, Q = sum.Q * f + rest.Q * s / 2 + on.Q;
  const qw = w.exterior && h.loads.wind ? studWind(S, h.loads.wind) * (o.width / 2000 + s / 2) : 0;
  const cls = h.b.cat.calcClass(l.stud);
  return stud(S, { cls, b: (1 + header.jacks) * ts, h: depth, L, serviceClass: h.loads.serviceClass, combos: studCombos(h, G, Q, qw, line), plate: { cls } });
}

/** @param {any} h house context @param {any} roof result of buildRoof @param {Map<string, any>} members per wall */
export function stability(h, roof, members) {
  const { b, rules, loads } = h, S = rules.structure;
  const levels = h.levels ?? [h], top = levels.at(-1), zTop = (top.z ?? 0) + top.H;
  const zr = Math.max(zTop, roof.ridgeHeight ?? zTop) / 1000, q = siteWind(h, zr * 1000), { vb, terrain } = q;
  loads.wind = { ...q, hr: Math.max(0, zr * 1000 - zTop) };
  b.windForces = [];
  freeTops(h);                                               // interior walls that nothing pushes: no bracing
  for (const lv of levels) lv.windForces = b.windForces;     // what every wall takes, for the joints (docs/architecture.md)
  const gd = S.safety.gamma_d[loads.safetyClass];
  for (const [i, lv] of [...levels.entries()].reverse()) {
    studs(lv, q, members);
    // under a tie roof the upper storey has walls only across the ridge (the gables): the wind along the ridge goes
    // through the roof boarding and the gables into the floor – a diaphragm the engineer designs
    if (lv.tie) { b.message('info', 'Racking of the upper storey under the tie roof: the wind on it goes through the roof boarding (råspont, a diaphragm) and the gable walls into the floor; the structural engineer designs the bracing (wind braces in the roof plane, the nailing of the boarding). The ground storey is checked with the whole wind.', 'strength.racking'); continue; }
    // wind on the walls from the base of this storey up, and on the roof
    racking(lv, q, gd, zr, { face: zTop - (lv.z ?? 0), zTop, label: levels.length > 1 ? (i ? ', upper storey' : ', ground storey') : '' });
  }
  plates(h);
  for (const lv of levels) { headerJoints(lv); studEnds(lv, members); endStuds(lv, members); }
  holdDowns(h);
  hangerChecks(h);
  uplift(top, q, gd, zr);
  b.infoLine('Wind', `vb ${vb} m/s, terrain ${terrain}, qp(${zr.toFixed(1)} m) = ${q.qp.toFixed(2)} kN/m² (BFS 2024:6 4 kap. 38 §)`);
}

/** The worst stud of every load-bearing wall: roof and snow from above, wind across the wall. */
function studs(h, q, members) {
  const { b, project, rules, loads } = h, S = rules.structure, w = studWind(S, q);
  for (const wall of h.walls.filter((x) => x.exterior || x.loadBearing)) {
    const m = members.get(wall.id), l = m.refLayer, [ts, depth] = l.stud.split('x').map(Number);
    // under an upper storey the roof, the floor and the walls above come as line loads (storey.js)
    const trib = h.lineLoads ? 0 : tributary(wall, h.strips, project.building.roof, rules.framing.roof) / 1000;
    const line = h.lineLoads?.(wall) ?? { G: 0, Q: 0 };
    // a truss, rafter or joist brings its whole reaction to the stud under it (landings.js), the rest is a line load
    const pin = pinnedBay(h, wall, m.ref), s = Math.max(l.spacing, pin?.width ?? 0) / 1000, press = (x) => landingUls(h, x) / ((x.studs ?? 1) * ts + 2 * S.timber.bearing_extra_mm), P = (wall.landings ?? []).reduce((x, y) => (!x || press(y) > press(x) ? y : x), null);
    const byLine = [(loads.gRoof * trib + line.G) * s, (loads.snow.s * trib + line.Q) * s], onStud = P ? [Math.max(P.G, pin?.G ?? 0) + wall.rest.G * s, Math.max(P.Q, pin?.Q ?? 0) + wall.rest.Q * s] : byLine;
    const [G, Q] = onStud[0] + onStud[1] > byLine[0] + byLine[1] ? onStud : byLine;
    // a raked wall (up to a sloping ceiling or the rafters): its longest stud
    const qw = wall.exterior ? w * s : 0, L = (wall.top ? Math.max(...wall.top.map(([, z]) => z)) : h.H) - 2 * ts;
    const combos = studCombos(h, G, Q, qw, line);
    const cls = b.cat.calcClass(l.stud);
    const two = P && G === onStud[0] && P.studs === 2;
    const r = stud(S, { cls, b: two ? 2 * ts : ts, h: depth, L, serviceClass: loads.serviceClass, combos, plate: { cls } });
    result(b, 'stud', `Studs, wall ${wall.id}`, `${two ? '2 × ' : ''}${l.stud.replace('x', ' × ')} ${cls} c/c ${Math.round(s * 1000)}, ${Math.round(L)} mm between the plates${line.G ? ', with the storey above' : ''}${P && G === onStud[0] ? `, under a ${P.what} (${P.G.toFixed(1)} + ${P.Q.toFixed(1)} kN, G + Q)` : ''}`, r.checks.map((c) => ({ ...c, value: r2(c.value), limit: r2(c.limit) })), `a deeper stud or a closer spacing is needed (build-up of the wall).`, 'strength.stud');
  }
  // the king and jack studs beside the openings, the worst of each wall
  for (const wall of h.walls.filter((x) => (x.exterior || x.loadBearing) && !x.top)) {
    const l = refOf(wall), ts = Number(l.stud.split('x')[0]), pin = pinnedBay(h, wall, members.get(wall.id).ref);
    const bay = (o) => (pin ? Math.max(pin.beside(o.u0 - (o.header.jacks + 0.5) * ts, -1), pin.beside(o.u1 + (o.header.jacks + 0.5) * ts, 1)) : 0);
    const all = (h.openings.get(wall.id) ?? []).filter((o) => o.header.result).map((o) => ({ o, r: sideStuds(h, wall, o, o.header, h.H - 2 * ts, bay(o)) }));
    if (!all.length) continue;
    const { o, r } = all.reduce((x, y) => (y.r.utilisation > x.r.utilisation ? y : x));
    result(b, 'stud', `King and jack studs, wall ${wall.id}`, `${1 + o.header.jacks} × ${l.stud.replace('x', ' × ')} ${b.cat.calcClass(l.stud)} beside opening ${o.id}, wind on ${Math.round((o.width + l.spacing) / 2)} mm`, r.checks.map((c) => ({ ...c, value: r2(c.value), limit: r2(c.limit) })), 'a deeper stud (build-up of the wall) or a narrower opening is needed.', 'strength.stud');
  }
  // studs under the posts of a ridge beam: the beam reaction on as many studs as stand under the post
  // (in an outer wall with the wind on the strip of wall it holds)
  for (const wall of h.walls.filter((x) => x.posts?.length)) {
    const l = members.get(wall.id).refLayer, [ts, depth] = l.stud.split('x').map(Number);
    for (const p of wall.posts.filter((x) => !x.header)) {
      const n = Math.round((2 * p.half) / ts), N = p.N ?? 0, cls = b.cat.calcClass(l.stud);
      if (!N) continue;
      const r = stud(S, { cls, b: n * ts, h: depth, L: p.L ?? h.H - 2 * ts, serviceClass: loads.serviceClass, combos: [{ name: 'snow', N, q: 0, duration: S.snow.duration }, ...(wall.exterior ? studCombos(h, p.G ?? 0, p.Q ?? 0, (w * (l.spacing + (n - 1) * ts)) / 1000, h.lineLoads?.(wall) ?? {}) : [])], plate: { cls } });
      result(b, 'stud', `Studs under ${p.wall} (wall ${wall.id})`, `${n} × ${l.stud.replace('x', ' × ')} ${cls}, N = ${N.toFixed(1)} kN${wall.exterior ? ', with the wind across the wall' : ''}`, r.checks.map((c) => ({ ...c, value: r2(c.value), limit: r2(c.limit) })), 'a deeper stud (build-up of the wall) or a glulam post down to the slab.', 'strength.stud');
    }
  }
}

/**
 * The pull at the ends of the sheathed panels of one direction (EN 1995-1-1 9.2.4.2 (method A): F = Fv · h / b), the wind
 * shared over the panels by their capacity, less the weight that stands on the panel (0.9 × permanent, half at each end).
 * The pull of the storey above on the same wall comes on top; the weight on that wall is already taken off it, so it does
 * not count again here, nor do solar panels (they can come off again). The same wind lifts the roof: its suction comes off the
 * weight of the roof, first on the top storey and from there down (the pull of the storey above has it already); where it is more
 * than the weight, half the openings beside the panel pull at its end studs too. Returns the largest and all of them (all).
 * @param {any} h storey @param {{ wall: any, a?: number, p: number, r: number }[]} list panels with their capacity (kN) @param {number} Fd kN
 * @param {(wall: any) => number | null} [above] the pull from the storey above (kN), null without a sheathed panel there
 * @param {number} [suction] of this wind on the roof (kN/m² of plan, design)
 * @param {(wall: any) => number} [press] what the storey above presses on the end of a panel in this wind (kN); C of the result is
 *   the pressure on the other end of the panel: F · h / b with that, without the weight
 */
export function holdDown(h, list, Fd, above = () => null, suction = 0, press = () => 0) {
  const { project, rules, loads } = h, R = list.reduce((a, x) => a + x.r, 0);
  const all = list.map(({ wall, a, p, r }) => {
    // a raked wall (up to a sloping ceiling or roof): the lever at its highest over the panel, its weight by the mean
    const from = a ?? 0, H = highest(wall, from, from + p, h.H) / 1000, Hm = meanHeight(wall, from, from + p, h.H) / 1000;
    const line = h.lineLoads?.(wall), pull = above(wall), width = h.lineLoads ? (pull == null ? line?.roof : line?.own) ?? 0 : tributary(wall, h.strips, project.building.roof, rules.framing.roof) / 1000;
    if (suction && line && (line.roof == null || line.own == null)) h.b.message('error', `Check: the load on wall ${wall.id} does not say how much roof it carries, so the suction of the wind on it is not calculated.`, 'check.roofWidth');
    // (of a lean-to roof against the wall neither its weight nor its suction)
    const roof = () => (loads.gRoof - loads.gSolar) * width, lean = suction && pull == null ? line?.lean ?? 0 : 0;
    const g = (h.lineLoads ? (line?.G ?? 0) - (pull == null ? line?.solar ?? 0 : line?.up ?? 0) - lean : roof()) + rules.structure.dead_loads[wall.exterior === false ? 'interior_wall' : 'wall'] * Hm, b = p / 1000;
    const net = 0.9 * g - suction * width, beside = net < 0 ? Math.max(0, ...(h.openings?.get(wall.id) ?? []).filter((o) => Math.abs(o.u1 + o.k - from) < 2 || Math.abs(o.u0 - o.k - from - p) < 2).map((o) => (o.u1 - o.u0) / 2000 + o.k / 1000)) : 0;
    return { wall: wall.id, a, p, T: (Fd * r / R) * H / b - net * (b / 2 + beside) + (pull ?? 0), C: (Fd * r / R) * H / b + press(wall) };
  });
  return { ...all.reduce((a, x) => (x.T > a.T ? x : a), { wall: '', p: 0, T: -Infinity }), all };
}

/**
 * The concrete round the anchors of the hold-downs of one end (EN 1992-4 7.2.1.4): the cone of one or more, side by side across the
 * wall from the inner face of its studs (holddowns.js), to the edge of the slab beside an outer wall from the outer rod, in an
 * interior wall to both edges of its pad.
 */
export function anchorCone(h, lv, x, n) {
  const K = h.rules.structure.anchors.hold_down_anchor, wall = lv.walls.find((w) => w.id === x.wall), l = refOf(wall), ccr = 1.5 * K.hef_mm, pad = h.rules.framing.house.slab.hold_down_pad_mm / 2, out = wall.exterior, wide = (n - 1) * K.apart_mm;
  const c = out ? (n * K.apart_mm <= l.q - l.p && n > 1 ? l.q - 30 - wide : (l.p + l.q) / 2) : pad - wide / 2, side = Math.min(c, ccr);
  const area = (side + wide + (out ? ccr : side)) / (2 * ccr), edge = Math.min(1, 0.7 + (0.3 * c) / ccr), R = c < K.c_min_mm - 0.5 ? 0.001 : ((K.k * Math.sqrt(K.f_ck) * K.hef_mm ** 1.5) / 1000 / K.gamma_Mc) * area * edge;
  return { check: `concrete round the anchors of the hold-downs at one end (${n}), ${K.hef_mm} mm deep, ${Math.round(c)} mm from the edge`, ref: 'EN 1992-4 7.2.1.4', value: r2(x.T), limit: r2(R), u: x.T / R, unit: 'kN' };
}

/** Hold-downs at the ends of the panels that are pulled up, on the shopping list and against their capacity. */
function holdDowns(h) {
  const { b } = h, A = h.rules.structure.anchors;
  for (const lv of h.levels ?? [h]) {
    const pulled = (lv.pulls ?? []).filter((x) => x.T > A.hold_down_from_kn);
    if (!pulled.length) continue;
    const most = (x) => Math.max(2, Math.min(A.max_hold_downs, Math.floor(Number(refOf(lv.walls.find((w) => w.id === x.wall)).stud.split('x')[1]) / A.hold_down_anchor.apart_mm)));
    const per = (x) => Math.min(most(x), Math.ceil(x.T / A.hold_down)), n = pulled.reduce((a, x) => a + 2 * per(x), 0), w = pulled.reduce((a, x) => (x.T > a.T ? x : a));
    const at = (h.levels?.length ?? 1) > 1 ? (lv.onFloor ? ', upper storey' : ', ground storey') : '';
    lv.holdDowns = pulled.map((x) => ({ wall: x.wall, u0: x.a, u1: x.a + x.p, T: x.T, n: per(x), note: `at both ends of ${pulled.length} sheathed panels${at}: walls ${[...new Set(pulled.map((y) => y.wall))].join(', ')}` }));     // placed by holddowns.js
    if (lv.onFloor) continue;                      // past the floor: steel straps, floorstraps.js
    result(b, 'anchor', `Hold-downs of the sheathed panels${at}`, `${n} hold-downs, the pull ${w.T.toFixed(1)} kN at the ends of a panel of ${Math.round(w.p)} mm in wall ${w.wall}`,
      [{ check: `pull at the end of a sheathed panel${per(w) > 1 ? `, ${per(w)} hold-downs` : ''}`, ref: 'EN 1995-1-1 9.2.4.2, product data', value: r2(w.T), limit: per(w) * A.hold_down, u: w.T / (per(w) * A.hold_down), unit: 'kN' }, ...(h.foundation?.kind === 'crawl' ? [] : [anchorCone(h, lv, w, per(w))])],
      'longer closed walls along the wind or a stronger hold-down – ask the engineer.', 'strength.holdDown');
  }
}

/** Racking per direction: wind on the building against the sheathed walls along it; sliding against the anchors. */
function racking(h, q, gd, zr, o = {}) {
  const RK = h.rules.structure.racking, osb = RK.sheets.osb;
  // the first step from close_from on: nails stay for the stud ends and the uplift; the next ones only where the wall fails without
  // them, for stiffer outer walls draw more of the wind through the ceiling and into their hold-downs
  let k = -1;
  while (k + 1 < osb.s_close.length && rackingOnce(h, q, gd, zr, { ...o, dry: k < 0 ? RK.close_from : 1 })) h.nailClose = osb.s_close[++k];
  if (k >= 0) {
    const { b } = h, A = h.walls.filter((w) => rackingSheets(w.layers).some((l) => l.material === 'osb')).reduce((a, w) => a + (w.len * meanHeight(w, 0, w.len, h.H)) / 1e6, 0);
    b.item('osb_nail', Math.ceil((RK.fasteners_per_m2.osb_close[k] - RK.fasteners_per_m2.osb) * A), 'edges of the OSB nailed closer, from the racking calculation');
    b.message('info', `Racking${o.label ?? ''}: the OSB on the studs is nailed c/c ${osb.s_close[k]} along all its edges instead of ${osb.s} (EN 1995-1-1 9.2.4.2)${osb.s_close[k] < 100 ? ', in two staggered rows where two sheets meet on a stud' : ''}; the extra nails are on the shopping list.`, 'strength.racking');
  }
  rackingOnce(h, q, gd, zr, o);
}

/** The mono-pitch roof seen by the wind from its high side: the coefficients of structure/racking.js monoWind. */
function monoOf(h, zr) {
  const roof = h.project.building.roof, s0 = h.strips[0];
  if (!s0?.mono) return null;
  const b = (Math.max(...h.strips.map((s) => s.a1)) - Math.min(...h.strips.map((s) => s.a0))) / 1000;
  return { ...monoWind(h.rules.structure.wind.cpe_roof_mono, roof.pitch, { b, d: Math.min(...h.strips.map((s) => s.c1 - s.c0)) / 1000, h: zr }), k: s0.mono, lean: !!s0.lean };
}

/**
 * The suction (kN/m² of plan, characteristic) on the roof over the walls along this wind, with the pressure inside: the mean of
 * uplift(), of a mono-pitch roof with the wind from its high side the mean of its zones. Under the overhang beside these walls
 * the wind sucks as well, so nothing is added for it.
 */
function roofSuction(h, q, dir, zr) {
  const W = h.rules.structure.wind, across = (dir === 'x') !== ((h.project.building.roof.ridge ?? 'x') === 'x'), mono = across ? monoOf(h, zr) : null;
  return q.qp * (Math.max(Math.abs(W.cpe_roof_uplift), Math.abs(mono?.mean ?? 0)) + W.cpi.pressure);
}

/**
 * The wind on a storey and what is above it, blowing along dir: F the whole force (kN, characteristic), top the part that
 * comes in at the top of the walls (without the lower half of the storey, which goes into the floor or the slab), the area
 * (m²) and the place of the resultant across dir (m). walls: windward + leeward with the lack of correlation; the roof
 * across the ridge its own net coefficient, along the ridge the gable triangles like the walls.
 */
function windOn(h, q, dir, zr, { Hf, zTop }) {
  const W = h.rules.structure.wind, lim = (k) => { const v = h.outline.map((p) => p[k]); return [Math.min(...v) / 1000, Math.max(...v) / 1000]; };
  const [x0, x1] = lim(0), [y0, y1] = lim(1), [lo, hi] = dir === 'x' ? [y0, y1] : [x0, x1], face = hi - lo, hr = zr - zTop / 1000;
  const across = (dir === 'x') !== ((h.project.building.roof.ridge ?? 'x') === 'x'), cw = (W.cpe.D - W.cpe.E) * W.correlation;
  // (a hip roof has a slope on every side: the trapezium of the long one, the triangle of the hip)
  const hip = !!h.strips[0]?.hip, D = Math.min(x1 - x0, y1 - y0), roofArea = across ? (hip ? face - D / 2 : face) * hr : (face * hr) / 2, mono = monoOf(h, zr);
  // from the high side of a mono-pitch roof: the high wall takes the pressure over its whole height, and the suction on
  // the slope behind it (square to it: its level part is as large as on the same height upright) pulls the same way.
  // Against an existing building (a lean-to roof) that wall is not there, the suction is
  const push = across && mono ? (mono.lean ? 0 : W.cpe.D * W.correlation) + Math.abs(mono.mean) : across || hip ? roofPush(W, h.project.building.roof.pitch) : cw;
  const wall = cw * face, F = q.qp * (wall * Hf / 1000 + push * roofArea);
  // the gable of a mono-pitch roof is higher on one side: its triangle stands a sixth of the depth out of the middle
  const shift = !across && mono ? (q.qp * push * roofArea * mono.k * face) / 6 / F : 0;
  return { F, top: F - q.qp * wall * h.H / 2000, area: face * Hf / 1000 + roofArea, centre: (lo + hi) / 2 + shift, lo, hi };
}

/** The racking checks of a storey; with dry: only whether a wall uses more than that part of its racking capacity and has OSB to nail closer (true), nothing reported. */
function rackingOnce(h, q, gd, zr, { face: Hf = h.H, zTop = h.H, label = '', dry = 0 } = {}) {
  const { b, rules } = h, S = rules.structure, RK = S.racking, upper = !!h.onFloor;
  // the capacity of every sheathed piece, both directions: the walls across the wind hold the twist of the building
  // building.innerBracing false: partition walls without load or OSB carry no wind, and need no hold-downs
  const counts = (w) => !w.freeTop && (h.project.building.innerBracing !== false || w.exterior || w.loadBearing || w.sheathing === 'osb');
  const alongX = (w) => Math.abs(w.u[0]) >= 0.5, lines = h.walls.filter(counts).map((wall) => {
    const perM = rackingPerMetre(h, wall.layers, b.cat.calcClass(refOf(wall).stud), h.nailClose), ps = panels(h, wall, RK.min_panel_mm);
    return { wall, dir: /** @type {'x'|'y'} */ (alongX(wall) ? 'x' : 'y'), at: (alongX(wall) ? wall.a[1] : wall.a[0]) / 1000, ps, braced: ps.map(({ a, p, eff }) => ({ wall, a, p, r: (eff / 1000) * perM })).filter((x) => x.r > 0) };
  }).map((l) => ({ ...l, r: l.braced.reduce((a, x) => a + x.r, 0) }));
  // which walls the house stands on for the wind, for who gets the model without this calculation (output/ifc.js): true, false (left
  // out by the user's choice), or nothing where only its anchors count
  if (!dry) h.racking = Object.fromEntries(h.walls.map((w) => [w.id, counts(w) ? (lines.some((l) => l.wall === w && l.r > 0) || undefined) : w.freeTop ? undefined : false]));
  // an extension: the existing building is far stiffer than its walls and takes the wind along its wall through the connection;
  // what lies beside that wall still turns the extension around it
  const stiff = 1e3 * Math.max(1, lines.reduce((a, l) => a + l.r, 0));
  const held = [...lines, ...(h.existing ?? []).filter((w) => !upper && w.u).map((wall) => ({ wall, existing: true, dir: /** @type {'x'|'y'} */ (alongX(wall) ? 'x' : 'y'), at: (alongX(wall) ? wall.a[1] : wall.a[0]) / 1000, ps: [], braced: [], r: stiff }))];
  // both directions at once: a wall also takes wind that blows across it, where the building turns
  const winds = /** @type {const} */ (['x', 'y']).map((dir) => {
    const wind = windOn(h, q, dir, zr, { Hf, zTop }), k = gd * S.combination.q, Fd = k * wind.F;
    return { dir, wind, Fd, suction: k * roofSuction(h, q, dir, zr), Ftop: k * wind.top, ...wallShares(held, { dir, F: Fd, centre: wind.centre }) };
  });
  const own = (w) => w.shares.filter((s) => !s.line.existing), tight = (s) => s.force > s.line.r * (dry || 1);
  // OSB is nailed closer along its edges where the wind asks for it, before all of it is used: the same nails hold the ends of
  // the studs and the uplift beside it (joints.js, connections.js)
  if (dry) return winds.some((w) => own(w).some(tight)) && lines.some((l) => rackingSheets(l.wall.layers).some((x) => RK.sheets[x.material]?.s_close));
  for (const w of winds) for (const s of own(w)) if (s.force > 0) {
    const top = w.Ftop / w.Fd, r2k = (x) => Math.round(x * 1000) / 1000;
    h.windForces.push({ wall: s.line.wall.id, storey: upper ? 1 : 0, along: s.line.dir, wind: w.dir, foot: r2k(s.force), top: r2k(s.force * top), twist: r2k(Math.abs(s.twist)), capacity: r2k(s.line.r), signed: s.signed });
  }
  // the plate over this storey as a beam (diaphragm.js): the wind on it and what every wall holds of it
  h.plate = Object.fromEntries(winds.map((w) => [w.dir, { F: w.Fd, Ftop: w.Ftop, lo: w.wind.lo, hi: w.wind.hi,
    walls: w.shares.filter((s) => s.line.dir === w.dir).map((s) => ({ at: s.line.at, F: s.signed })), across: w.shares.filter((s) => s.line.dir !== w.dir).map((s) => ({ F: s.signed, len: s.line.wall.len / 1000 })) }]));
  const most = (l) => Math.max(0, ...winds.map((w) => w.shares.find((s) => s.line === l)?.force ?? 0));
  for (const { dir } of winds) (h.rackU ??= {})[dir] = Math.max(0, ...lines.filter((l) => l.dir === dir && l.r > 0).map((l) => most(l) / l.r)) || 1;
  // each wall slides on its own fasteners: the anchor bolts, or on a timber floor the screws through its bottom plate;
  // more than the c/c of practice where the share of the wall asks for it, as far as there is closed wall for them
  const feet = lines.map((l) => {
    const p = plateAnchors(h, l.wall), F = most(l), room = l.ps.reduce((a, c) => a + Math.floor(c.p / p.min), 0);
    return { ...p, wall: l.wall, dir: l.dir, F, own: p.n, n: p.each ? Math.max(p.n, Math.min(room, Math.ceil(F / p.each - 1e-9))) : 0 };
  });
  h.feet = [...(h.feet ?? []), ...feet];
  const pulls = new Map();
  for (const w of winds) windReport(h, w, { lines, feet, label, upper, pulls });
  h.pulls = [...pulls.values()];
  const inner = lines.filter((l) => !l.wall.exterior && l.r > 0 && most(l) > 0.5);
  if (inner.length) b.message('info', `Racking${label}: the interior walls ${inner.map((l) => `${l.wall.id} (${most(l).toFixed(1)} kN)`).join(', ')} brace the building against the wind with their plasterboard. Do not take one away, open it up or build it without its boards and fasteners unless the calculation is done again (Bracing: leave the partitions out).`, 'strength.racking');
}

/** The rows of one wind direction: the walls along it, the walls across it under the twist, sliding, and the pulls of its panels. */
function windReport(h, w, { lines, feet, label, upper, pulls }) {
  const { b, rules } = h, S = rules.structure, { dir, wind, Fd, shares, e } = w, on = lines.filter((l) => l.dir === dir), R = centreOf(on, dir).R, rows = [];
  const existing = shares.find((s) => s.line.existing && s.line.dir === dir), braced = on.flatMap((l) => l.braced);
  if (existing) b.message('info', `Racking, wind along ${dir}: ${existing.force.toFixed(1)} kN (design) goes into the existing building along wall ${existing.line.wall.id}; the connection (bolts or screws through the wall plate and the end studs into the existing frame) is designed by the structural engineer.`, 'strength.racking');
  else rows.push({ check: 'racking: sheathed wall panels', ref: 'EN 1995-1-1 9.2.4.2, Gyproc', value: r2(Fd), limit: r2(R), u: R > 0 ? Fd / R : 9, unit: 'kN' });
  const worst = (list) => list.filter((s) => !s.line.existing && s.line.r > 0 && s.force > 0.01).reduce((a, s) => (!a || s.force / s.line.r > a.force / a.line.r ? s : a), null);
  const a = worst(shares.filter((s) => s.line.dir === dir)), c = worst(shares.filter((s) => s.line.dir !== dir));
  if (a) rows.push({ check: `racking of wall ${a.line.wall.id} with the twist (the bracing walls ${r2(Math.abs(e))} m out of the middle)`, ref: 'EN 1995-1-1 9.2.4.2, stiff ceiling', value: r2(a.force), limit: r2(a.line.r), u: a.force / a.line.r, unit: 'kN' });
  if (c) rows.push({ check: `racking of wall ${c.line.wall.id}, across the wind, from the twist of the building`, ref: 'EN 1995-1-1 9.2.4.2, stiff ceiling', value: r2(c.force), limit: r2(c.line.r), u: c.force / c.line.r, unit: 'kN' });
  if (!w.stable) rows.push({ check: 'bracing walls in both directions, not all through one point: nothing holds the twist of the building', ref: 'EN 1995-1-1 9.2.4.1, statics', value: 0, limit: 1, u: 9, unit: '' });
  const mine = feet.map((x) => ({ ...x, F: shares.find((s) => s.line.wall === x.wall)?.force ?? 0 }));
  const more = feet.filter((x) => x.dir === dir && x.each && x.n > x.own), hold = mine.filter((x) => x.dir === dir).reduce((t, x) => t + x.n * x.each, 0), weak = mine.filter((x) => x.F > 0.01 && x.each).reduce((t, x) => (!t || x.F / x.n > t.F / t.n ? x : t), null);
  if (more.length) b.message('info', `Anchors: the wind along ${dir}${label} needs more fasteners in the bottom plates than at their usual spacing: ${more.map((x) => `wall ${x.wall.id} ${x.n} instead of ${x.own}`).join(', ')}; they are on the shopping list.`, 'strength.anchors');
  if (!existing) rows.push({ check: timberFloor(h) ? 'sliding: screws of the bottom plates into the floor' : 'sliding: anchor bolts of the bottom plates', ref: 'EN 1995-1-1 8, product data', value: r2(Fd), limit: r2(hold), u: hold > 0 ? Fd / hold : 9, unit: 'kN' });
  if (weak) rows.push({ check: `sliding of wall ${weak.wall.id} on its ${weak.n} fasteners`, ref: 'EN 1995-1-1 8, product data', value: r2(weak.F), limit: r2(weak.n * weak.each), u: weak.F / (weak.n * weak.each), unit: 'kN' });
  if (!upper && !existing && h.foundation?.kind === 'crawl') rows.push(sillAnchors(h, dir, Fd));
  const names = on.filter((l) => l.r > 0).map((l) => l.wall.id).join(', ') || 'none';
  if (rows.length) result(b, 'racking', `Racking, wind along ${dir}${label}`, `wind ${Fd.toFixed(1)} kN (design) on ${wind.area.toFixed(1)} m²; sheathed walls along ${dir}: ${names}`, rows,
    `${lines.some((l) => l.wall.exterior && l.wall.bu.heated && !l.wall.layers.some((x) => x.bracing)) ? 'choose OSB on the studs (Bracing of the exterior walls, or of the walls along this direction alone), ' : ''}more closed wall in the walls named here, more anchor bolts, or a bracing wall nearer the side that turns – ask the engineer.`, 'strength.racking');
  // the pull of each panel in this wind, the storey above it in the same wind; the largest of the two winds is kept
  const over = h.levels?.[1] && !upper ? h.levels[1] : null, worstPull = { T: -Infinity };
  for (const s of shares) if (s.force > 0.01 && s.line.braced.length) {
    const on2 = (/** @type {any} */ wall, /** @type {'by' | 'byC'} */ key) => { const u = over && wallAbove(over, wall); return u ? (over.pulls ?? []).filter((x) => x.wall === u.id).map((x) => x[key][dir] ?? 0) : []; };
    const pull = holdDown(h, s.line.braced, s.force, (wall) => { const T = on2(wall, 'by'); return T.length ? Math.max(0, ...T) : null; }, w.suction, (wall) => Math.max(0, ...on2(wall, 'byC')));
    worstPull.T = Math.max(worstPull.T, pull.T);
    for (const x of pull.all) { const k = `${x.wall}/${x.a}`, had = pulls.get(k); pulls.set(k, { ...(had && had.T > x.T ? had : x), C: Math.max(x.C, had?.C ?? 0), by: { ...had?.by, [dir]: x.T }, byC: { ...had?.byC, [dir]: x.C } }); }
  }
  if (braced.length && worstPull.T <= S.anchors.hold_down_from_kn) b.message('info', `Hold-down, wind along ${dir}${label}: the pull at the ends of the sheathed panels less the weight on them is at most ${Math.max(0, worstPull.T).toFixed(1)} kN (EN 1995-1-1 9.2.4.2 (method A)); the edge fasteners of the sheathing and the anchor bolts hold it (practice).`, 'strength.holdDown');
}

/** Roof uplift on the truss/rafter anchors and on the anchor bolts of the eaves walls. */
function uplift(h, q, gd, zr) {
  const { b, rules, project, loads } = h, S = rules.structure, W = S.wind, A = S.anchors;
  // a mono-pitch roof with the wind from its high side: the reaction there with the zones along the high edge
  const mono = monoOf(h, zr), cU = mono ? Math.abs(mono.high) : Math.abs(W.cpe_roof_uplift), cO = mono ? Math.max(cU, Math.abs(mono.edge)) : cU;
  const up = q.qp * (cU + W.cpi.pressure);
  const net = gd * S.combination.q * up - 0.9 * (loads.gRoof - loads.gSolar);            // kN/m² of plan, upwards when positive
  // the overhang: the pressure of the wall under it as well, and no ceiling to hold it down
  const ceiling = project.heated ? S.dead_loads.ceiling.insulated : 0, netO = gd * S.combination.q * q.qp * (cO + W.cpe_overhang) - 0.9 * (loads.gRoof - loads.gSolar - ceiling);
  const tie = !!h.tie, sp = (tie ? h.levels[0].floor.spacing : project.building.roof.structure === 'ridge_beam' ? rules.framing.roof.rafter_spacing_mm : trussSpacing(rules.framing.roof, project.building.roof)) / 1000;
  const D = Math.max(0, ...h.strips.map((s) => s.c1 - s.c0)) / 1000, ov = project.building.roof.overhang / 1000;
  const half = project.building.roof.structure === 'ridge_beam' ? Math.max(0, ...h.strips.flatMap((s) => s.eavesShare ?? [(s.c1 - s.c0) / 4])) / 1000 : D / 2;
  const F = Math.max(0, net * half + netO * ov) * sp, g = (h.strips[0]?.hip?.g ?? 0) / 1000, Fg = (F * (sp + g)) / (2 * sp), per = F > A.truss_anchor_uplift ? 2 : 1;                                 // per anchor
  const wallLine = Math.max(0, net * half + netO * ov - 0.9 * S.dead_loads.wall * h.H / 1000);
  const perBolt = wallLine * rules.framing.house.anchor_spacing_mm / 1000, crawl = (h.levels?.[0] ?? h).foundation?.kind === 'crawl', bolt = crawl ? A.chemical_anchor_tension : A.expansion_bolt_tension;
  // the girder trusses of a hip roof have two from the start (hiproof.js)
  const H0 = h.strips[0]?.hip && b.items.find((x) => x.id === 'truss_anchor'), girder = (y) => !!H0 && b.shapes.some((q) => q !== y && q.hardware?.id === 'truss_anchor' && Math.hypot(...[0, 1, 2].map((k) => q.bottom[0][k] - y.bottom[0][k])) < 80);
  if (per > 1) {
    for (const x of b.shapes.filter((y) => y.hardware?.id === 'truss_anchor' && !girder(y))) {
      const pos = [0, 1, 2].map((k) => x.bottom.reduce((a, p) => a + p[k], 0) / x.bottom.length - 47 * x.n[k]);
      b.hardware({ id: 'truss_anchor', pos, n: x.n.map((v) => -v), axis: x.U, size: [170, 40, 2], label: x.hardware.label, note: 'the second anchor, on the other side of the bearing (wind uplift)' });
    }
    b.message('info', `Anchors against roof uplift: ${F.toFixed(1)} kN on a bearing is more than one anchor holds (${A.truss_anchor_uplift} kN): two at every bearing, one on each side.`, 'strength.anchor');
  }
  result(b, 'anchor', 'Anchors against roof uplift', `wind uplift ${up.toFixed(2)} kN/m², net ${net.toFixed(2)} kN/m² (design, 0.9 × dead load), ${netO.toFixed(2)} kN/m² on the overhang`,
    [{ check: per > 1 ? 'uplift on two truss/rafter anchors per bearing' : 'uplift on a truss/rafter anchor', ref: 'EN 1991-1-4 7.2.5, product data', value: r2(F), limit: per * A.truss_anchor_uplift, u: F / (per * A.truss_anchor_uplift), unit: 'kN' },
      ...(g ? [{ check: 'uplift on the two truss anchors of a girder truss', ref: 'EN 1991-1-4 7.2.5, product data', value: r2(Fg), limit: 2 * A.truss_anchor_uplift, u: Fg / (2 * A.truss_anchor_uplift), unit: 'kN' }] : []),
      { check: `uplift on an anchor ${crawl ? 'of the sill' : 'bolt of an eaves wall'}`, ref: 'EN 1991-1-4, product data', value: r2(perBolt), limit: bolt, u: perBolt / bolt, unit: 'kN' }],
    `anchors rated for ${Math.ceil(F)} kN; for the walls closer anchor bolts.`, 'strength.anchor');
  upliftPath(h, { net, line: Math.max(0, net * half + netO * ov), wallLine });
}
