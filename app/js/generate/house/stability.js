// Wind, studs, racking and anchors of a house (docs/plan.md §8, phase 6): after the walls and the roof, with the
// loads of the site (snow sk, wind vb and terrain). Every result goes to b.strength with its checks (value, limit,
// utilisation, clause), so the Structure tab and the calculation report can write it out; a check that fails is an
// error that says what would help. Planning values: the structural engineer decides.
import { peakPressure } from '../../structure/loads.js';
import { stud } from '../../structure/timber.js';
import { tributary, trussSpacing } from './roofplan.js';
import { extent, refOf } from './plan.js';
import { landingUls } from './landings.js';
import { wallAbove } from './floorgeom.js';

/** Net horizontal coefficient of the roof across the ridge by its pitch (rules/structure.yaml). */
const roofPush = (W, pitch) => { const [[p0, c0], [p1, c1]] = W.cpe_roof_horizontal; return c0 + (c1 - c0) * Math.min(1, Math.max(0, (pitch - p0) / (p1 - p0))); };

const r2 = (x) => Math.round(x * 100) / 100;

/** The peak wind pressure at the ridge (mm above the slab) with the site's wind speed and terrain. */
export function siteWind(h, ridge) {
  const W = h.rules.structure.wind, site = h.project.site;
  return peakPressure(h.rules.structure, site?.windSpeed ?? W.default_vb, site?.terrain ?? W.default_terrain, ridge / 1000);
}

/** Net wind pressure on a stud near a corner (kN/m²): zone A outside, the internal pressure with it. */
const studWind = (S, q) => q.qp * (Math.abs(S.wind.cpe.A) + S.wind.cpi.pressure);

/** The combinations of a stud: N of G and Q (kN), wind q (kN/m) across it, the duration of the imposed load. */
function studCombos(h, G, Q, qw, line) {
  const S = h.rules.structure, C = S.combination, W = S.wind, gd = S.safety.gamma_d[h.loads.safetyClass];
  const psi0 = line.floor ? Math.max(h.loads.snow.psi0, S.imposed.floor.psi0) : h.loads.snow.psi0;
  return [
    { name: 'snow leading, wind', N: gd * (C.g_610b * G + C.q * Q), q: gd * C.q * W.psi0 * qw, duration: W.duration },
    { name: 'wind leading, snow', N: gd * (C.g_610b * G + C.q * psi0 * Q), q: gd * C.q * qw, duration: W.duration },
    { name: line.floor ? 'snow and floor' : 'snow', N: gd * Math.max(C.g_610a * G, C.g_610b * G + C.q * Q), q: 0, duration: line.floor ? S.imposed.floor.duration : S.snow.duration },
    { name: 'permanent', N: gd * C.g_610a * G, q: 0, duration: 'permanent' },
  ];
}

/**
 * The king and jack studs beside an opening as one pack (screwed together, frame.js): the reaction of the header, what
 * lands on the king stud, and the wind on half the opening and half a stud bay (EN 1995-1-1 6.3.2). Above the header
 * only the king stud goes on; the bending there is less.
 * @param {any} h @param {any} w wall @param {{ width: number, kind?: string }} o opening @param {any} header sized header @param {number} L clear height
 */
export function sideStuds(h, w, o, header, L) {
  const S = h.rules.structure, l = refOf(w), [ts, depth] = l.stud.split('x').map(Number), line = h.lineLoads?.(w) ?? { G: 0, Q: 0 };
  const uls = header.load?.uls || 1, R = header.result?.reaction ?? 0;   // the header's reaction in G and Q by its loads
  const sum = header.sums ?? { G: header.load?.G ?? 0, Q: header.load?.Q ?? 0 }, f = R / (S.safety.gamma_d[h.loads.safetyClass] * Math.max(S.combination.g_610a * sum.G, S.combination.g_610b * sum.G + S.combination.q * sum.Q) || uls);
  const s = l.spacing / 1000, rest = w.landings ? w.rest : line;
  const G = sum.G * f + rest.G * s / 2, Q = sum.Q * f + rest.Q * s / 2;
  const qw = w.exterior && h.loads.wind ? studWind(S, h.loads.wind) * (o.width / 2 + l.spacing / 2) / 1000 : 0;
  return stud(S, { cls: 'C24', b: (1 + header.jacks) * ts, h: depth, L, serviceClass: h.loads.serviceClass, combos: studCombos(h, G, Q, qw, line), plate: { cls: 'C24' } });
}

/** @param {any} h house context @param {any} roof result of buildRoof @param {Map<string, any>} members per wall */
export function stability(h, roof, members) {
  const { b, rules, loads } = h, S = rules.structure;
  const levels = h.levels ?? [h], top = levels.at(-1), zTop = (top.z ?? 0) + top.H;
  const zr = Math.max(zTop, roof.ridgeHeight ?? zTop) / 1000, q = siteWind(h, zr * 1000), { vb, terrain } = q;
  loads.wind = q;
  const gd = S.safety.gamma_d[loads.safetyClass];
  for (const [i, lv] of [...levels.entries()].reverse()) {
    studs(lv, q, members);
    // under a tie roof the upper storey has walls only across the ridge (the gables): the wind along the ridge goes
    // through the roof boarding and the gables into the floor – a diaphragm the engineer designs
    if (lv.tie) { b.message('info', 'Racking of the upper storey under the tie roof: the wind on it goes through the roof boarding (råspont, a diaphragm) and the gable walls into the floor; the structural engineer designs the bracing (wind braces in the roof plane, the nailing of the boarding). The ground storey is checked with the whole wind.', 'strength.racking'); continue; }
    // wind on the walls from the base of this storey up, and on the roof
    racking(lv, q, gd, zr, { face: zTop - (lv.z ?? 0), zTop, label: levels.length > 1 ? (i ? ', upper storey' : ', ground storey') : '' });
  }
  holdDowns(h);
  uplift(top, q, gd);
  b.infoLine('Wind', `vb ${vb} m/s, terrain ${terrain}, qp(${zr.toFixed(1)} m) = ${q.qp.toFixed(2)} kN/m² (BFS 2024:6 4 kap. 38 §)`);
}

/** Push a result and report it. */
export function result(b, kind, member, section, checks, help, code) {
  const worst = checks.reduce((a, c) => (c.u > a.u ? c : a), checks[0]);
  const ok = worst.u <= 1;
  b.strength.push({ kind, member, section, ok, utilisation: worst.u, governs: worst.check, checks });
  if (ok) b.message('info', `${member}: ${section}, utilisation ${Math.round(worst.u * 100)} % (${worst.check}).`, code);
  else b.message('error', `Strength: ${member} – ${section} reaches ${Math.round(worst.u * 100)} % in ${worst.check}; ${help}`, code);
  return ok;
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
    const s = l.spacing / 1000, P = (wall.landings ?? []).reduce((x, y) => (!x || landingUls(h, y) > landingUls(h, x) ? y : x), null);
    const byLine = [(loads.gRoof * trib + line.G) * s, (loads.snow.s * trib + line.Q) * s], onStud = P ? [P.G + wall.rest.G * s, P.Q + wall.rest.Q * s] : byLine;
    const [G, Q] = onStud[0] + onStud[1] > byLine[0] + byLine[1] ? onStud : byLine;
    // a raked wall (up to a sloping ceiling or the rafters): its longest stud
    const qw = wall.exterior ? w * s : 0, L = (wall.top ? Math.max(...wall.top.map(([, z]) => z)) : h.H) - 2 * ts;
    const combos = studCombos(h, G, Q, qw, line);
    const cls = b.cat.findSection(l.stud, ['structural'])?.item?.class ?? 'C24';
    const r = stud(S, { cls, b: ts, h: depth, L, serviceClass: loads.serviceClass, combos, plate: { cls } });
    result(b, 'stud', `Studs, wall ${wall.id}`, `${l.stud.replace('x', ' × ')} ${cls} c/c ${l.spacing}, ${Math.round(L)} mm between the plates${line.G ? ', with the storey above' : ''}${P && G === onStud[0] ? `, under a ${P.what} (${P.G.toFixed(1)} + ${P.Q.toFixed(1)} kN, G + Q)` : ''}`, r.checks.map((c) => ({ ...c, value: r2(c.value), limit: r2(c.limit) })), `a deeper stud or a closer spacing is needed (build-up of the wall).`, 'strength.stud');
  }
  // the king and jack studs beside the openings, the worst of each wall
  for (const wall of h.walls.filter((x) => (x.exterior || x.loadBearing) && !x.top)) {
    const l = refOf(wall), ts = Number(l.stud.split('x')[0]);
    const all = (h.openings.get(wall.id) ?? []).filter((o) => o.header.result).map((o) => ({ o, r: sideStuds(h, wall, o, o.header, h.H - 2 * ts) }));
    if (!all.length) continue;
    const { o, r } = all.reduce((x, y) => (y.r.utilisation > x.r.utilisation ? y : x));
    result(b, 'stud', `King and jack studs, wall ${wall.id}`, `${1 + o.header.jacks} × ${l.stud.replace('x', ' × ')} C24 beside opening ${o.id}, wind on ${Math.round((o.width + l.spacing) / 2)} mm`, r.checks.map((c) => ({ ...c, value: r2(c.value), limit: r2(c.limit) })), 'a deeper stud (build-up of the wall) or a narrower opening is needed.', 'strength.stud');
  }
  // studs under the posts of a ridge beam: the beam reaction on as many studs as stand under the post
  for (const wall of h.walls.filter((x) => x.posts?.length)) {
    const l = members.get(wall.id).refLayer, [ts, depth] = l.stud.split('x').map(Number);
    for (const p of wall.posts.filter((x) => !x.header)) {
      const n = Math.round((2 * p.half) / ts), N = p.N ?? 0, cls = 'C24';
      if (!N) continue;
      const r = stud(S, { cls, b: n * ts, h: depth, L: p.L ?? h.H - 2 * ts, serviceClass: loads.serviceClass, combos: [{ name: 'snow', N, q: 0, duration: S.snow.duration }], plate: { cls } });
      result(b, 'stud', `Studs under ${p.wall} (wall ${wall.id})`, `${n} × ${l.stud.replace('x', ' × ')} ${cls}, N = ${N.toFixed(1)} kN`, r.checks.map((c) => ({ ...c, value: r2(c.value), limit: r2(c.limit) })), 'more studs under the post or a glulam post down to the slab.', 'strength.stud');
    }
  }
}

/**
 * The sheets of a wall that brace it: only those fixed to the frame that carries the load (or the studs of a partition),
 * with at most a membrane between. A plasterboard on the battens of a service cavity, or a wind barrier on an outer
 * insulation frame, is not fixed along its edges to the braced frame (EN 1995-1-1 9.2.4.2) and does not count.
 * @param {any[]} layers
 */
export function rackingSheets(layers) {
  const solid = layers.filter((l) => l.kind !== 'membrane');
  return solid.filter((l, i) => l.kind === 'sheet' && [solid[i - 1], solid[i + 1]].some((n) => n?.kind === 'frame' && (n.role === 'loadbearing' || n.role === 'partition')));
}

/**
 * Full-height sheathed pieces of a wall between the openings (with their studs), at least min_panel long, each with
 * its sheets: { p length, eff effective length }. Every sheet counts by its own width b (the joints c/c sheet_width
 * from the start of the wall): b · min(1, b / (h/2)), and not at all under h / 4 (EN 1995-1-1 9.2.4.2 (2), (4)).
 */
export function panels(h, wall, min) {
  const ref = refOf(wall);
  const [u0, u1] = extent(wall, ref);
  let pieces = [[u0, u1]];
  for (const o of h.openings.get(wall.id) ?? []) pieces = pieces.flatMap(([a, c]) => (a < o.u1 + o.k && c > o.u0 - o.k ? [[a, o.u0 - o.k], [o.u1 + o.k, c]] : [[a, c]]));
  const W = h.rules.framing.house.sheet_width_mm, b0 = h.H / 2;
  return pieces.filter(([a, c]) => c - a >= min).map(([a, c]) => {
    const cuts = [a, ...Array.from({ length: Math.ceil((c - u0) / W) }, (_, i) => u0 + (i + 1) * W).filter((x) => x > a + 1 && x < c - 1), c];
    return { a, p: c - a, eff: cuts.slice(1).map((x, i) => x - cuts[i]).reduce((t, x) => t + (x < h.H / 4 ? 0 : x * Math.min(1, x / b0)), 0) };
  });
}

/**
 * The pull at the ends of the sheathed panels of one direction (EN 1995-1-1 9.2.4.2 (method A): F = Fv · h / b), the wind
 * shared over the panels by their capacity, less the weight that stands on the panel (0.9 × permanent, half at each end).
 * The pull of the storey above on the same wall comes on top. Returns the largest and all of them (all).
 * @param {any} h storey @param {{ wall: any, a?: number, p: number, r: number }[]} list panels with their capacity (kN) @param {number} Fd kN
 * @param {(wall: any) => number} [above] the pull from the storey above (kN)
 */
export function holdDown(h, list, Fd, above = () => 0) {
  const { project, rules, loads } = h, R = list.reduce((a, x) => a + x.r, 0), H = h.H / 1000;
  const all = list.map(({ wall, a, p, r }) => {
    const roof = () => (loads.gRoof * tributary(wall, h.strips, project.building.roof, rules.framing.roof)) / 1000;
    const g = (h.lineLoads ? h.lineLoads(wall)?.G ?? 0 : roof()) + rules.structure.dead_loads.wall * H, b = p / 1000;
    return { wall: wall.id, a, p, T: (Fd * r / R) * H / b - 0.9 * g * b / 2 + above(wall) };
  });
  return { ...all.reduce((a, x) => (x.T > a.T ? x : a), { wall: '', p: 0, T: -Infinity }), all };
}

/** Hold-downs at the ends of the panels that are pulled up, on the shopping list and against their capacity. */
function holdDowns(h) {
  const { b } = h, A = h.rules.structure.anchors;
  for (const lv of h.levels ?? [h]) {
    const pulled = (lv.pulls ?? []).filter((x) => x.T > A.hold_down_from_kn);
    if (!pulled.length) continue;
    const per = (x) => Math.min(A.max_hold_downs, Math.ceil(x.T / A.hold_down)), n = pulled.reduce((a, x) => a + 2 * per(x), 0), w = pulled.reduce((a, x) => (x.T > a.T ? x : a));
    lv.holdDowns = pulled.map((x) => ({ wall: x.wall, u0: x.a, u1: x.a + x.p, T: x.T, n: per(x) }));     // for the drawing
    const at = (h.levels?.length ?? 1) > 1 ? (lv.onFloor ? ', upper storey' : ', ground storey') : '';
    b.item('hold_down', n, `at both ends of ${pulled.length} sheathed panels${at}: walls ${[...new Set(pulled.map((x) => x.wall))].join(', ')}`);
    result(b, 'anchor', `Hold-downs of the sheathed panels${at}`, `${n} hold-downs, the pull ${w.T.toFixed(1)} kN at the ends of a panel of ${Math.round(w.p)} mm in wall ${w.wall}`,
      [{ check: `pull at the end of a sheathed panel${per(w) > 1 ? `, ${per(w)} hold-downs` : ''}`, ref: 'EN 1995-1-1 9.2.4.2, product data', value: r2(w.T), limit: per(w) * A.hold_down, u: w.T / (per(w) * A.hold_down), unit: 'kN' }],
      'longer closed walls along the wind or a stronger hold-down – ask the engineer.', 'strength.holdDown');
  }
}

/** Racking per direction: wind on the building against the sheathed walls along it; sliding against the anchors. */
function racking(h, q, gd, zr, o = {}) {
  if (rackingOnce(h, q, gd, zr, { ...o, dry: true })) {
    h.nailClose = true;
    const { b, rules } = h, RK = rules.structure.racking, A = h.walls.filter((w) => rackingSheets(w.layers).some((l) => l.material === 'osb')).reduce((a, w) => a + (w.len * h.H) / 1e6, 0);
    b.item('osb_nail', Math.ceil((RK.fasteners_per_m2.osb_close - RK.fasteners_per_m2.osb) * A), 'edges of the OSB nailed closer, from the racking calculation');
    b.message('info', `Racking${o.label ?? ''}: the OSB on the studs is nailed c/c ${RK.sheets.osb.s_close} along all its edges instead of ${RK.sheets.osb.s} (EN 1995-1-1 9.2.4.2); the extra nails are on the shopping list.`, 'strength.racking');
  }
  rackingOnce(h, q, gd, zr, o);
}

/** The racking checks of a storey; with dry: only whether the OSB must be nailed closer (true), nothing reported. */
function rackingOnce(h, q, gd, zr, { face: Hf = h.H, zTop = h.H, label = '', dry = false } = {}) {
  const { b, rules } = h, S = rules.structure, W = S.wind, RK = S.racking, upper = !!h.onFloor;
  const kmod = S.timber.kmod[h.loads.serviceClass][W.duration];
  const perM = (mat) => { const x = RK.sheets[mat]; return x ? (kmod * x.F_f_Rk) / x.gamma_M / ((h.nailClose && x.s_close ? x.s_close : x.s) / 1000) : 0; };   // kN/m
  const xs = h.outline.map((p) => p[0]), ys = h.outline.map((p) => p[1]);
  const Lx = (Math.max(...xs) - Math.min(...xs)) / 1000, Ly = (Math.max(...ys) - Math.min(...ys)) / 1000;
  const ridgeX = (h.project.building.roof.ridge ?? 'x') === 'x', hr = zr - zTop / 1000;
  // the capacity of every sheathed piece, both directions: the walls across the wind hold the twist of the building
  const lines = h.walls.map((wall) => {
    const fs = rackingSheets(wall.layers).map((l) => perM(l.material)).sort((p, q2) => q2 - p), faces = (fs[0] ?? 0) + fs.slice(1).reduce((a, c) => a + RK.other_face * c, 0);
    const ps = panels(h, wall, RK.min_panel_mm), alongX = Math.abs(wall.u[0]) >= 0.5;
    return { wall, dir: alongX ? 'x' : 'y', at: (alongX ? wall.a[1] : wall.a[0]) / 1000, ps, braced: ps.map(({ a, p, eff }) => ({ wall, a, p, r: (eff / 1000) * faces })).filter((x) => x.r > 0) };
  }).map((l) => ({ ...l, r: l.braced.reduce((a, x) => a + x.r, 0) }));
  const middle = (d) => { const on = lines.filter((l) => l.dir === d), R = on.reduce((a, l) => a + l.r, 0); return R > 0 ? on.reduce((a, l) => a + l.r * l.at, 0) / R : 0; };
  const twist = lines.reduce((a, l) => a + l.r * (l.at - middle(l.dir)) ** 2, 0);
  for (const dir of ['x', 'y']) {
    // wind blowing along dir: the face across it is as wide as the plan across dir; walls along dir resist
    // walls: windward + leeward with the lack of correlation; the roof across the ridge its own net coefficient,
    // along the ridge the gable triangles like the walls
    const face = dir === 'x' ? Ly : Lx, across = (dir === 'x') !== ridgeX, wallArea = face * Hf / 1000;
    const roofArea = across ? face * hr : (face * hr) / 2;
    const cw = (W.cpe.D - W.cpe.E) * W.correlation, F = q.qp * (cw * wallArea + (across ? roofPush(W, h.project.building.roof.pitch) : cw) * roofArea);
    const Fd = gd * S.combination.q * F, roofFace = roofArea;
    // an extension: along an existing wall the house takes the wind through the connection (ceiling and wall plate)
    const along = (h.existing ?? []).find((w) => Math.abs(dir === 'x' ? w.u[0] : w.u[1]) > 0.5);
    if (along && dry) continue;
    if (along) { b.message('info', `Racking, wind along ${dir}: ${Fd.toFixed(1)} kN (design) goes into the existing building along wall ${along.id}; the connection (bolts or screws through the wall plate and the end studs into the existing frame) is designed by the structural engineer.`, 'strength.racking'); continue; }
    let bolts = 0, room = 0;
    const A = S.anchors, on = lines.filter((l) => l.dir === dir), braced = on.flatMap((l) => l.braced), R = on.reduce((a, l) => a + l.r, 0);
    // the walls along the wind are seldom placed around its middle (a garage with its doors on one side): the ceiling
    // and the roof as a stiff plate, the force on a wall F r / R + F e r d / Σ r d²
    const c0 = middle(dir), e = Math.abs((dir === 'x' ? Math.max(...ys) + Math.min(...ys) : Math.max(...xs) + Math.min(...xs)) / 2000 - c0);
    const uneven = (l) => 1 + (twist > 0 ? (R * e * Math.abs(l.at - c0)) / twist : 0), worst = on.filter((l) => l.r > 0).reduce((a, l) => (!a || uneven(l) > uneven(a) ? l : a), null), kE = worst ? uneven(worst) : 1;
    // OSB is nailed closer along its edges where the wind asks for it
    if (dry) { if (R > 0 && (Fd * kE) / R > 1 && on.some((l) => rackingSheets(l.wall.layers).some((x) => RK.sheets[x.material]?.s_close))) return true; continue; }
    for (const { wall, ps } of on) {
      // the ground storey slides on its anchor bolts, an upper storey on the screws through its bottom plates into the rim
      if (wall.exterior) bolts += upper ? Math.floor((wall.len - 250) / (h.onFloor.spacing ?? 600)) + 1 : Math.max(2, Math.ceil(wall.len / rules.framing.house.anchor_spacing_mm) + 1);
      room += Math.floor(ps.reduce((a, c) => a + c.p, 0) / 300);          // at most one bolt per 300 mm of closed wall
    }
    // the anchor bolts the racking needs: more than the 1200 c/c of practice when the wind asks for it
    const perBolt = upper ? A.floor_screw_shear : A.expansion_bolt_shear;
    const need = Math.ceil(Fd / perBolt);
    if (!upper && need > bolts && need <= room) {
      b.item('expansion_bolt', need - bolts, `extra anchor bolts in the bottom plates of the walls along ${dir} (also interior walls), from the racking calculation`);
      b.message('info', `Anchors: the wind along ${dir} needs ${need} anchor bolts in the walls along ${dir} instead of ${bolts} at ${rules.framing.house.anchor_spacing_mm} c/c; the extra ${need - bolts} are on the shopping list.`, 'strength.anchors');
      bolts = need;
    }
    result(b, 'racking', `Racking, wind along ${dir}${label}`, `wind ${Fd.toFixed(1)} kN (design) on ${(face * Hf / 1000 + roofFace).toFixed(1)} m²; sheathed walls along ${dir}`,
      [{ check: 'racking: sheathed wall panels', ref: 'EN 1995-1-1 9.2.4.2, Gyproc', value: r2(Fd), limit: r2(R), u: R > 0 ? Fd / R : 9, unit: 'kN' },
        ...(worst ? [{ check: `racking of wall ${worst.wall.id} with the twist (the bracing walls ${r2(e)} m out of the middle)`, ref: 'EN 1995-1-1 9.2.4.2, stiff ceiling', value: r2((Fd * kE * worst.r) / R), limit: r2(worst.r), u: (Fd * kE) / R, unit: 'kN' }] : []),
        { check: upper ? 'sliding: screws of the bottom plates into the rim joist' : 'sliding: anchor bolts of the bottom plates', ref: 'EN 1995-1-1 8, product data', value: r2(Fd), limit: r2(bolts * perBolt), u: Fd / (bolts * perBolt), unit: 'kN' }],
      `${h.project.heated && h.project.building.sheathing !== 'osb' ? 'choose OSB on the studs (Bracing of the exterior walls), ' : ''}more closed wall along that direction or more anchor bolts – ask the engineer.`, 'strength.racking');
    const over = h.levels?.[1] && !upper ? h.levels[1] : null;
    const pull = holdDown(h, braced, Fd * kE, (wall) => { const u = over && wallAbove(over, wall); return u ? Math.max(0, ...(over.pulls ?? []).filter((x) => x.wall === u.id).map((x) => x.T)) : 0; });
    h.pulls = [...(h.pulls ?? []), ...pull.all];
    if (braced.length && pull.T <= S.anchors.hold_down_from_kn) b.message('info', `Hold-down, wind along ${dir}${label}: the pull at the ends of the sheathed panels less the weight on them is at most ${Math.max(0, pull.T).toFixed(1)} kN (EN 1995-1-1 9.2.4.2 (method A)); the edge fasteners of the sheathing and the anchor bolts hold it (practice).`, 'strength.holdDown');
  }
}

/** Roof uplift on the truss/rafter anchors and on the anchor bolts of the eaves walls. */
function uplift(h, q, gd) {
  const { b, rules, project, loads } = h, S = rules.structure, W = S.wind, A = S.anchors;
  const up = q.qp * (Math.abs(W.cpe_roof_uplift) + W.cpi.pressure);
  const net = gd * S.combination.q * up - 0.9 * loads.gRoof;            // kN/m² of plan, upwards when positive
  // the overhang: the pressure of the wall under it as well, and no ceiling to hold it down
  const ceiling = project.heated ? S.dead_loads.ceiling.insulated : 0, netO = gd * S.combination.q * q.qp * (Math.abs(W.cpe_roof_uplift) + W.cpe_overhang) - 0.9 * (loads.gRoof - ceiling);
  const tie = !!h.tie, sp = (tie ? h.levels[0].floor.spacing : project.building.roof.structure === 'ridge_beam' ? rules.framing.roof.rafter_spacing_mm : trussSpacing(rules.framing.roof, project.building.roof)) / 1000;
  const D = Math.max(0, ...h.strips.map((s) => s.c1 - s.c0)) / 1000, ov = project.building.roof.overhang / 1000;
  const half = project.building.roof.structure === 'ridge_beam' ? Math.max(0, ...h.strips.flatMap((s) => s.eavesShare ?? [(s.c1 - s.c0) / 4])) / 1000 : D / 2;
  const F = Math.max(0, net * half + netO * ov) * sp, per = F > A.truss_anchor_uplift ? 2 : 1;                                 // per anchor
  const wallLine = Math.max(0, net * half + netO * ov - 0.9 * S.dead_loads.wall * h.H / 1000);
  const perBolt = wallLine * rules.framing.house.anchor_spacing_mm / 1000;
  if (per > 1) {
    for (const x of b.shapes.filter((y) => y.hardware?.id === 'truss_anchor')) {
      const pos = [0, 1, 2].map((k) => x.bottom.reduce((a, p) => a + p[k], 0) / x.bottom.length - 47 * x.n[k]);
      b.hardware({ id: 'truss_anchor', pos, n: x.n.map((v) => -v), axis: x.U, size: [170, 40, 2], label: x.hardware.label, note: 'the second anchor, on the other side of the bearing (wind uplift)' });
    }
    b.message('info', `Anchors against roof uplift: ${F.toFixed(1)} kN on a bearing is more than one anchor holds (${A.truss_anchor_uplift} kN): two at every bearing, one on each side.`, 'strength.anchor');
  }
  result(b, 'anchor', 'Anchors against roof uplift', `wind uplift ${up.toFixed(2)} kN/m², net ${net.toFixed(2)} kN/m² (design, 0.9 × dead load), ${netO.toFixed(2)} kN/m² on the overhang`,
    [{ check: per > 1 ? 'uplift on two truss/rafter anchors per bearing' : 'uplift on a truss/rafter anchor', ref: 'EN 1991-1-4 7.2.5, product data', value: r2(F), limit: per * A.truss_anchor_uplift, u: F / (per * A.truss_anchor_uplift), unit: 'kN' },
      { check: 'uplift on an anchor bolt of an eaves wall', ref: 'EN 1991-1-4, product data', value: r2(perBolt), limit: A.expansion_bolt_tension, u: perBolt / A.expansion_bolt_tension, unit: 'kN' }],
    `anchors rated for ${Math.ceil(F)} kN; for the walls closer anchor bolts.`, 'strength.anchor');
}
