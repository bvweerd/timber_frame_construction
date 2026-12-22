// Wind, studs, racking and anchors of a house (docs/plan.md §8, phase 6): after the walls and the roof, with the
// loads of the site (snow sk, wind vb and terrain). Every result goes to b.strength with its checks (value, limit,
// utilisation, clause), so the Structure tab and the calculation report can write it out; a check that fails is an
// error that says what would help. Planning values: the structural engineer decides.
import { peakPressure } from '../../structure/loads.js';
import { stud } from '../../structure/timber.js';
import { tributary, trussSpacing } from './roofplan.js';
import { extent, refOf } from './plan.js';

/** Net horizontal coefficient of the roof across the ridge by its pitch (rules/structure.yaml). */
const roofPush = (W, pitch) => { const [[p0, c0], [p1, c1]] = W.cpe_roof_horizontal; return c0 + (c1 - c0) * Math.min(1, Math.max(0, (pitch - p0) / (p1 - p0))); };

const r2 = (x) => Math.round(x * 100) / 100;

/** @param {any} h house context @param {any} roof result of buildRoof @param {Map<string, any>} members per wall */
export function stability(h, roof, members) {
  const { b, project, rules, loads } = h, S = rules.structure, W = S.wind;
  const levels = h.levels ?? [h], top = levels.at(-1), zTop = (top.z ?? 0) + top.H;
  const vb = project.site?.windSpeed ?? W.default_vb, terrain = project.site?.terrain ?? W.default_terrain;
  const zr = Math.max(zTop, roof.ridgeHeight ?? zTop) / 1000;
  const q = peakPressure(S, vb, terrain, zr);
  loads.wind = q;
  const gd = S.safety.gamma_d[loads.safetyClass];
  for (const [i, lv] of levels.entries()) {
    studs(lv, q, gd, members);
    // under a tie roof the upper storey has walls only across the ridge (the gables): the wind along the ridge goes
    // through the roof boarding and the gables into the floor – a diaphragm the engineer designs
    if (lv.tie) { b.message('info', 'Racking of the upper storey under the tie roof: the wind on it goes through the roof boarding (råspont, a diaphragm) and the gable walls into the floor; the structural engineer designs the bracing (wind braces in the roof plane, the nailing of the boarding). The ground storey is checked with the whole wind.', 'strength.racking'); continue; }
    // wind on the walls from the base of this storey up, and on the roof
    racking(lv, q, gd, zr, { face: zTop - (lv.z ?? 0), zTop, label: levels.length > 1 ? (i ? ', upper storey' : ', ground storey') : '' });
  }
  uplift(top, q, gd);
  b.infoLine('Wind', `vb ${vb} m/s, terrain ${terrain}, qp(${zr.toFixed(1)} m) = ${q.qp.toFixed(2)} kN/m² (BFS 2024:6 4 kap. 38 §)`);
}

/** Push a result and report it. */
function result(b, kind, member, section, checks, help, code) {
  const worst = checks.reduce((a, c) => (c.u > a.u ? c : a), checks[0]);
  const ok = worst.u <= 1;
  b.strength.push({ kind, member, section, ok, utilisation: worst.u, governs: worst.check, checks });
  if (ok) b.message('info', `${member}: ${section}, utilisation ${Math.round(worst.u * 100)} % (${worst.check}).`, code);
  else b.message('error', `Strength: ${member} – ${section} reaches ${Math.round(worst.u * 100)} % in ${worst.check}; ${help}`, code);
  return ok;
}

/** The worst stud of every load-bearing wall: roof and snow from above, wind across the wall. */
function studs(h, q, gd, members) {
  const { b, project, rules, loads } = h, S = rules.structure, W = S.wind, C = S.combination;
  const w = q.qp * (Math.abs(W.cpe.A) + W.cpi.pressure);          // net pressure on a stud near a corner, kN/m²
  for (const wall of h.walls.filter((x) => x.exterior || x.loadBearing)) {
    const m = members.get(wall.id), l = m.refLayer, [ts, depth] = l.stud.split('x').map(Number);
    // under an upper storey the roof, the floor and the walls above come as line loads (storey.js)
    const trib = h.lineLoads ? 0 : tributary(wall, h.strips, project.building.roof, rules.framing.roof) / 1000;
    const line = h.lineLoads?.(wall) ?? { G: 0, Q: 0 };
    const s = l.spacing / 1000, G = (loads.gRoof * trib + line.G) * s, Q = (loads.snow.s * trib + line.Q) * s;
    // a raked wall (up to a sloping ceiling or the rafters): its longest stud
    const qw = wall.exterior ? w * s : 0, L = (wall.top ? Math.max(...wall.top.map(([, z]) => z)) : h.H) - 2 * ts;
    const combos = [
      { name: 'snow leading, wind', N: gd * (C.g_610b * G + C.q * Q), q: gd * C.q * W.psi0 * qw, duration: W.duration },
      { name: 'wind leading, snow', N: gd * (C.g_610b * G + C.q * loads.snow.psi0 * Q), q: gd * C.q * qw, duration: W.duration },
      { name: line.floor ? 'snow and floor' : 'snow', N: gd * Math.max(C.g_610a * G, C.g_610b * G + C.q * Q), q: 0, duration: line.floor ? S.imposed.floor.duration : S.snow.duration },
      { name: 'permanent', N: gd * C.g_610a * G, q: 0, duration: 'permanent' },
    ];
    const cls = b.cat.findSection(l.stud, ['structural'])?.item?.class ?? 'C24';
    const r = stud(S, { cls, b: ts, h: depth, L, serviceClass: loads.serviceClass, combos, plate: { cls } });
    result(b, 'stud', `Studs, wall ${wall.id}`, `${l.stud.replace('x', ' × ')} ${cls} c/c ${l.spacing}, ${Math.round(L)} mm between the plates${line.G ? ', with the storey above' : ''}`, r.checks.map((c) => ({ ...c, value: r2(c.value), limit: r2(c.limit) })), `a deeper stud or a closer spacing is needed (build-up of the wall).`, 'strength.stud');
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

/** Full-height sheathed pieces of a wall: between the openings (with their studs), at least min_panel long. */
function panels(h, wall, min) {
  const ref = refOf(wall);
  const [u0, u1] = extent(wall, ref);
  let pieces = [[u0, u1]];
  for (const o of h.openings.get(wall.id) ?? []) pieces = pieces.flatMap(([a, c]) => (a < o.u1 + o.k && c > o.u0 - o.k ? [[a, o.u0 - o.k], [o.u1 + o.k, c]] : [[a, c]]));
  return pieces.filter(([a, c]) => c - a >= min).map(([a, c]) => c - a);
}

/**
 * The pull at the ends of the sheathed panels of one direction (EN 1995-1-1 9.2.4.2 (method A): F = Fv · h / b), the wind
 * shared over the panels by their capacity, less the weight that stands on the panel (0.9 × permanent, half at each end).
 * @param {any} h storey @param {{ wall: any, p: number, r: number }[]} list panels with their capacity (kN) @param {number} Fd kN
 */
export function holdDown(h, list, Fd) {
  const { project, rules, loads } = h, R = list.reduce((a, x) => a + x.r, 0), H = h.H / 1000;
  return list.map(({ wall, p, r }) => {
    const roof = () => (loads.gRoof * tributary(wall, h.strips, project.building.roof, rules.framing.roof)) / 1000;
    const g = (h.lineLoads ? h.lineLoads(wall)?.G ?? 0 : roof()) + rules.structure.dead_loads.wall * H, b = p / 1000;
    return { wall: wall.id, p, T: (Fd * r / R) * H / b - 0.9 * g * b / 2 };
  }).reduce((a, x) => (x.T > a.T ? x : a), { wall: '', p: 0, T: -Infinity });
}

/** Racking per direction: wind on the building against the sheathed walls along it; sliding against the anchors. */
function racking(h, q, gd, zr, { face: Hf = h.H, zTop = h.H, label = '' } = {}) {
  const { b, rules, H } = h, S = rules.structure, W = S.wind, RK = S.racking, upper = !!h.onFloor;
  const kmod = S.timber.kmod[h.loads.serviceClass][W.duration];
  const perM = (mat) => { const x = RK.sheets[mat]; return x ? (kmod * x.F_f_Rk) / x.gamma_M / (x.s / 1000) : 0; };   // kN/m
  const xs = h.outline.map((p) => p[0]), ys = h.outline.map((p) => p[1]);
  const Lx = (Math.max(...xs) - Math.min(...xs)) / 1000, Ly = (Math.max(...ys) - Math.min(...ys)) / 1000;
  const ridgeX = (h.project.building.roof.ridge ?? 'x') === 'x', hr = zr - zTop / 1000;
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
    if (along) { b.message('info', `Racking, wind along ${dir}: ${Fd.toFixed(1)} kN (design) goes into the existing building along wall ${along.id}; the connection (bolts or screws through the wall plate and the end studs into the existing frame) is designed by the structural engineer.`, 'strength.racking'); continue; }
    let R = 0, bolts = 0, room = 0;
    /** @type {{ wall: any, p: number, r: number }[]} */ const braced = [];
    const b0 = H / 2, A = S.anchors;
    for (const wall of h.walls) {
      if (Math.abs(dir === 'x' ? wall.u[0] : wall.u[1]) < 0.5) continue;
      const fs = rackingSheets(wall.layers).map((l) => perM(l.material)).sort((p, q2) => q2 - p);
      const faces = (fs[0] ?? 0) + fs.slice(1).reduce((a, c) => a + RK.other_face * c, 0);
      const ps = panels(h, wall, S.racking.min_panel_mm);
      for (const p of ps) { const r = (p / 1000) * Math.min(1, p / b0) * faces; R += r; if (r > 0) braced.push({ wall, p, r }); }
      // the ground storey slides on its anchor bolts, an upper storey on the screws through its bottom plates into the rim
      if (wall.exterior) bolts += upper ? Math.floor((wall.len - 250) / (h.onFloor.spacing ?? 600)) + 1 : Math.max(2, Math.ceil(wall.len / rules.framing.house.anchor_spacing_mm) + 1);
      room += Math.floor(ps.reduce((a, c) => a + c, 0) / 300);          // at most one bolt per 300 mm of closed wall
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
        { check: upper ? 'sliding: screws of the bottom plates into the rim joist' : 'sliding: anchor bolts of the bottom plates', ref: 'EN 1995-1-1 8, product data', value: r2(Fd), limit: r2(bolts * perBolt), u: Fd / (bolts * perBolt), unit: 'kN' }],
      `${h.project.heated && h.project.building.sheathing !== 'osb' ? 'choose OSB on the studs (Bracing of the exterior walls), ' : ''}more closed wall along that direction or more anchor bolts – ask the engineer.`, 'strength.racking');
    const pull = holdDown(h, braced, Fd), place = `wind along ${dir}${label}`;
    if (pull.T > 0) b.message('info', `Hold-down, ${place}: the ends of the sheathed panels are pulled up with at most ${pull.T.toFixed(1)} kN (wall ${pull.wall}, a panel of ${Math.round(pull.p)} mm; EN 1995-1-1 9.2.4.2 (method A), the weight on it taken off${label.includes('ground') ? '; the pull of the storey above comes on top' : ''}). Hold-down straps or anchors at the panel ends carry it: they are not on the shopping list, the structural engineer chooses them.`, 'strength.holdDown');
    else if (braced.length) b.message('info', `Hold-down, ${place}: the weight on the sheathed panels is more than the pull at their ends (EN 1995-1-1 9.2.4.2 (method A)${label.includes('ground') ? ', without the pull of the storey above' : ''}).`, 'strength.holdDown');
  }
}

/** Roof uplift on the truss/rafter anchors and on the anchor bolts of the eaves walls. */
function uplift(h, q, gd) {
  const { b, rules, project, loads } = h, S = rules.structure, W = S.wind, A = S.anchors;
  const up = q.qp * (Math.abs(W.cpe_roof_uplift) + W.cpi.pressure);
  const net = gd * S.combination.q * up - 0.9 * loads.gRoof;            // kN/m² of plan, upwards when positive
  const tie = !!h.tie, sp = (tie ? h.levels[0].floor.spacing : project.building.roof.structure === 'ridge_beam' ? rules.framing.roof.rafter_spacing_mm : trussSpacing(rules.framing.roof, project.building.roof)) / 1000;
  const D = Math.max(0, ...h.strips.map((s) => s.c1 - s.c0)) / 1000, ov = project.building.roof.overhang / 1000;
  const half = project.building.roof.structure === 'ridge_beam' ? Math.max(0, ...h.strips.flatMap((s) => s.eavesShare ?? [(s.c1 - s.c0) / 4])) / 1000 + ov : D / 2 + ov;
  const F = Math.max(0, net) * sp * half;                                 // per anchor
  const wallLine = Math.max(0, net * half - 0.9 * S.dead_loads.wall * h.H / 1000);
  const perBolt = wallLine * rules.framing.house.anchor_spacing_mm / 1000;
  result(b, 'anchor', 'Anchors against roof uplift', `wind uplift ${up.toFixed(2)} kN/m², net ${net.toFixed(2)} kN/m² (design, 0.9 × dead load)`,
    [{ check: 'uplift on a truss/rafter anchor', ref: 'EN 1991-1-4 7.2.5, product data', value: r2(F), limit: A.truss_anchor_uplift, u: F / A.truss_anchor_uplift, unit: 'kN' },
      { check: 'uplift on an anchor bolt of an eaves wall', ref: 'EN 1991-1-4, product data', value: r2(perBolt), limit: A.expansion_bolt_tension, u: perBolt / A.expansion_bolt_tension, unit: 'kN' }],
    `a second anchor per bearing or anchors rated for ${Math.ceil(F)} kN; for the walls closer anchor bolts.`, 'strength.anchor');
}
