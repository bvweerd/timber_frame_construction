// The groundwork a self-builder does around a slab or the footing of a crawl space: how deep and how wide to dig, the
// crushed stone on geotextile, the drain, the reinforcing bars with their laps and corners, and the frost insulation
// in the ground outside (markisolering). Amounts for the shopping list, the steps of the work, and the numbers the
// plans and details draw (layout.slab.ground). Rules: framing.yaml house.groundwork, structure.yaml foundation.frost.
import { grow, polygonArea } from '../../core/geometry.js';
import { municipalityOf } from '../common.js';
import { existingAt } from '../../core/ground.js';
import { earthworks, slopeGround } from './slope.js';

const up50 = (x) => Math.ceil(x / 50 - 1e-9) * 50;

/** Corners of an outline that point outwards and inwards. */
export function cornersOf(P) {
  const a2 = P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sg = Math.sign(a2);
  return P.map((m, i) => { const a = P[(i + P.length - 1) % P.length], c = P[(i + 1) % P.length], t = sg * ((m[0] - a[0]) * (c[1] - m[1]) - (m[1] - a[1]) * (c[0] - m[0])); return { p: m, out: t > 0, flat: Math.abs(t) < 1 }; }).filter((c) => !c.flat);
}

/** Which sides P[i] → P[i + 1] of the outline stand against an existing building. @param {any} h */
function againstExisting(h) {
  const P = h.outline, walls = (h.project.building.walls ?? []).filter((w) => w.existing).map((w) => h.walls.find((x) => x.id === w.id) ?? w);
  return P.map((p, i) => {
    const q = P[(i + 1) % P.length], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    return walls.some((w) => { const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), d = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], r = [m[0] - w.a[0], m[1] - w.a[1]], along = r[0] * d[0] + r[1] * d[1]; return Math.abs(d[0] * u[1] - d[1] * u[0]) < 0.02 && Math.abs(r[0] * d[1] - r[1] * d[0]) < 450 && along > 0 && along < L; });
  });
}
/** The outline with every side moved out by its own distance. */
export function growSides(P, ds) {
  const n = P.length, a2 = P.reduce((s, p, i) => { const q = P[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sg = Math.sign(a2);
  const lines = P.map((p, i) => { const q = P[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], v = [sg * u[1], -sg * u[0]]; return { p: [p[0] + v[0] * ds[i], p[1] + v[1] * ds[i]], u }; });
  return P.map((_, i) => { const a = lines[(i + n - 1) % n], b = lines[i], det = a.u[0] * b.u[1] - a.u[1] * b.u[0]; if (Math.abs(det) < 1e-9) return b.p; const t = ((b.p[0] - a.p[0]) * b.u[1] - (b.p[1] - a.p[1]) * b.u[0]) / det; return [a.p[0] + a.u[0] * t, a.p[1] + a.u[1] * t]; });
}

/** Straight line between the points of a table [[x, y], …], flat outside it. */
export function between(T, x) {
  if (x <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) if (x <= T[i][0]) return T[i - 1][1] + ((T[i][1] - T[i - 1][1]) * (x - T[i - 1][0])) / (T[i][0] - T[i - 1][0]);
  return T.at(-1)[1];
}

/**
 * The ground the user chose (building.foundation.ground): its design pressure (kPa), and whether frost lifts it. Not
 * known, or ground that carries no footing: the assumed value of the rules. @param {any} St rules.structure @param {any} F building.foundation
 */
export function groundOf(St, F) {
  const G = St.foundation.ground, K = G.kinds[F?.ground], half = K?.wet && F.groundwater ? K.wet : 1;
  return { kind: K ? F.ground : null, name: K?.name ?? null, kpa: (K?.kpa ?? G.sigma_Rd_kpa) * half, heaves: K?.heaves ?? null, wet: half < 1, soft: !!K && K.kpa == null };
}

/**
 * Pressure (kPa, design) on the ground under a footing of B mm (square: B × B) that brings `su`: through the crushed stone
 * it (S mm) it spreads 2 : 1, and the stone adds its weight.
 */
export function onGround(rules, su, B, square = false, S = rules.framing.house.groundwork.stone_mm) {
  const k = B / (B + S);
  return su * (square ? k * k : k) + (1.35 * rules.structure.foundation.ground.stone_kn_m3 * S) / 1000;
}

/** Says which ground the foundation is checked on. */
function groundMessage(h) {
  const { b, rules } = h, g = groundOf(rules.structure, h.project.building.foundation), survey = 'a geotechnical survey says what the ground really is';
  if (g.soft) b.message('error', `Ground: ${g.name} carries no footing or slab edge by a table value – a geotechnical engineer has to design the foundation (piles, other ground instead of it, or lighter fill). The checks here go on with the ${g.kpa} kPa of ground that is not known.`, 'foundation.ground');
  else if (!g.kind) b.message('info', `Ground: not known, ${g.kpa} kPa assumed (rules/structure.yaml foundation.ground); choose the kind of ground under Foundation when you know it – ${survey}.`, 'foundation.ground');
  else b.message('info', `Ground: ${g.name}, design pressure ${g.kpa} kPa${g.wet ? ', half the table value for the high groundwater' : ''} – table value for footings in geotechnical category 1 (former EKS, tabell I-2), for footings at least 0.4 m wide and founded at least 0.4 m deep; with several layers the weakest counts; ${survey}.${g.kind === 'rock' ? ' On rock: clean it, the crushed stone levels it, and the digging depth is what the soil on it gives.' : ''}`, 'foundation.ground');
}

/** Frost insulation outside a shallow foundation (rule of Grundboken p. 56–57). @param {any} R foundation.frost @param {number} fgeo */
export function frostInsulation(R, fgeo) {
  const H0 = between(R.H0_by_fgeo, fgeo), layers = Math.max(1, Math.ceil((R.R * H0 * R.lambda * 1000) / R.layer_mm - 1e-9));
  return { H0, side: up50(R.side * H0 * 1000), corner: up50(R.corner * H0 * 1000), cornerLength: up50(R.corner_length * H0 * 1000), t: layers * R.layer_mm, layers, edgeT: Math.ceil((R.R_edge * H0 * R.lambda * 1000) / 10) * 10 };
}

/** Bars in pieces of the stock length, lapped: metres to buy for a run of `L` mm (the ends lap onto the corner bars). */
export const lapped = (L, stock, lap) => { const n = L <= stock ? 1 : Math.ceil((L - lap) / (stock - lap)); return L + (n - 1) * lap; };

/**
 * What is common to both foundations. `bottom`: the underside of the insulation or footing (z, mm), `ground`: the
 * ground outside (z); `inner`: a trench that ends this far inside the outline (0: the whole area); `lower(p)`: on a slope
 * how much deeper the foundation lies at p; `sides`: the sides of a deep pit slope 1 : sides, and frost
 * does not reach under it; `also`: m³ dug beside it.
 * @param {any} h
 */
function dig(h, { bottom, ground, over, wide = 0, inner = 0, more = [], lower = undefined, sides = 0, also = 0 }) {
  const { b, outline, rules } = h, G = rules.framing.house.groundwork, FR = rules.structure.foundation.frost, B = h.project.building.foundation;
  const least = ground - G.least_depth_mm, stone = Math.max(G.stone_mm, up50(bottom - least)), zDig = bottom - stone;
  // nothing is dug, drained or insulated on the side of an existing building
  const old = againstExisting(h), n = outline.length, some = old.some(Boolean), out = (d) => (some ? growSides(outline, old.map((x) => (x ? 0 : d))) : grow(outline, d)), open = (Q) => Q.reduce((t, p, i) => (old[i] ? t : t + Math.hypot(Q[(i + 1) % n][0] - p[0], Q[(i + 1) % n][1] - p[1])), 0);
  const edge = out(wide + over), trench = inner ? grow(outline, -inner) : null, area = (Math.abs(polygonArea(edge)) - (trench ? Math.abs(polygonArea(trench)) : 0)) / 1e6 + more.reduce((s, q) => s + Math.abs(polygonArea(q)), 0) / 1e6, off = wide + Math.min(G.drain.from_edge_mm, over - 200), ring = out(off), first = old.indexOf(true), line = some ? ring.map((_, i) => ring[(first + 1 + i) % n]) : ring, loop = open(ring) / 1000;
  groundMessage(h);
  const gr = groundOf(rules.structure, B);
  const frost = sides || !(B.frostInsulation ?? gr.heaves !== false) ? null : frostInsulation(FR, municipalityOf(rules, h.project.site)?.fgeo ?? 1);
  if (frost) {
    const cs = cornersOf(outline).filter((c) => { const i = outline.indexOf(c.p); return !old[i] && !old[(i + n - 1) % n]; }), P = open(outline) / 1000, [s, c, l] = [frost.side, frost.corner, frost.cornerLength].map((x) => x / 1000);
    frost.area = P * s + cs.reduce((t, x) => t + (x.out ? c * c + 2 * l * (c - s) : -s * s), 0);
    Object.assign(frost, { ring: out(frost.side), corners: cs.filter((x) => x.out).map((x) => x.p) });
    b.quantity('ground_insulation_100', frost.area * frost.layers, `frost insulation around the foundation: ${frost.side} wide, ${frost.corner} at the corners`);
    b.message('info', `Frost: for ground that heaves (silt, clay, silty till) with frost to ${frost.H0.toFixed(1)} m, ${frost.t} mm insulation lies around the house, ${frost.side} mm wide and ${frost.corner} mm at the outward corners over ${frost.cornerLength} mm, falling away from it; checked against the rule in Grundboken (EPS-bygg, after SS-EN ISO 13793). ${gr.kind ? (gr.heaves ? `You chose ${gr.name}: ground that frost can lift.` : `You chose ${gr.name}: normally it needs no frost insulation.`) : 'On gravel, sand or rock it is not needed: the geotechnical survey says which ground you have.'}`, 'foundation.frost');
    if (!h.project.heated) b.message('info', `Frost: the rule for the frost insulation counts on at least 17 °C in the building; this one is not heated – on ground that heaves dig it out to ${frost.H0.toFixed(1)} m and fill with crushed stone, or let the engineer design insulation under and around it.`, 'foundation.frostCold');
  }
  if (some) b.message('info', `Groundwork beside the existing building: dig no deeper than the underside of its foundation, and never along its whole length at once – in short sections, filled again before the next (practice). Its foundation, its drain and its own frost insulation are not known here: uncover them first and let the engineer decide. No excavation, drain or frost insulation is drawn on that side.`, 'foundation.existing');
  // on a slope the drain starts where the existing ground is highest and leaves where it is lowest
  const T = h.terrain, key = T ? (p) => -existingAt(T, p) : (p) => p[0] - p[1];
  const [high, low] = [1, -1].map((k) => line.reduce((a, p) => (k * key(p) < k * key(a) ? p : a))), way = Math.abs([high, low].map((e) => line.slice(1, line.indexOf(e) + 1).reduce((t, p, i) => t + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0)).reduce((a, x) => a - x));
  // from the highest corner to the outlet: the longer way round
  // where the footing goes down in steps the drain goes down with it: always beside the lowest stone
  const down = T && lower ? lower(low) - lower(high) : 0, drop = Math.round(Math.max((some ? way : Math.max(way, loop * 1000 - way)) * G.drain.fall, down));
  b.quantity('crushed_stone', area * (stone / 1000) + loop * G.drain.stone_m3_m, `${stone} mm under the foundation and ${over} outside it, and around the drain`);
  b.quantity('geotextile', area, 'on the ground under the crushed stone');
  b.quantity('drain_pipe_110', loop, `around the house, ${off} outside it, fall at least ${G.drain.fall * 1000} mm per m`);
  b.item('inspection_well', 2, 'at the highest point of the drain and before its outlet');
  // the shallow ledge of the frost insulation outside the excavation, as the detail draws it
  const ledge = frost ? Math.max(0, frost.area - (Math.abs(polygonArea(edge)) - Math.abs(polygonArea(outline))) / 1e6) * (ground - Math.min(ground - 200, bottom + 250)) / 1000 : 0;
  const earth = T ? earthworks(h, { edge, trench, more, zDigAt: (p) => zDig - (lower?.(p) ?? 0) }) : null, deep = sides ? (T ? Math.max(0, T.mean - zDig) : ground - zDig) : 0, volume = (earth ? earth.dig : (area * (ground - zDig)) / 1000) + ledge + also + (open(edge) * deep * deep * sides) / 2e9;
  b.infoLine('Groundwork', earth ? `dig out ${area.toFixed(0)} m² to ${-zDig} mm below the finished floor and deeper where the foundation steps down: about ${volume.toFixed(0)} m³${ledge ? ` with the ledge of the frost insulation (${ledge.toFixed(0)} m³)` : ''}; crushed stone ${stone} mm, drain ${loop.toFixed(0)} m${frost ? `, frost insulation ${frost.area.toFixed(1)} m²` : ''}`
    : `dig out ${area.toFixed(0)} m² to ${ground - zDig} mm below the ground outside: about ${volume.toFixed(0)} m³${ledge ? ` with the ledge of the frost insulation (${ledge.toFixed(0)} m³)` : ''}; crushed stone ${stone} mm, drain ${loop.toFixed(0)} m${frost ? `, frost insulation ${frost.area.toFixed(1)} m²` : ''}`);
  return { stone, zDig, ground, bottom, over: wide + over, edge, trench, more, existing: old, drain: { line, high, low, open: some, off, length: loop, drop, down, fall: G.drain.fall }, frost, volume, area, ...(earth ? { earth } : {}) };
}

const steps = (h, g) => {
  const [x, y] = [0, 1].map((k) => Math.max(...h.outline.map((p) => p[k])) - Math.min(...h.outline.map((p) => p[k])));
  h.b.step('setting_out', `Setting out: mark the outside of the framing with batter boards (profiler) and strings clear of the excavation, ${Math.round(x)} × ${Math.round(y)} mm overall, the diagonals of that rectangle equal at ${Math.round(Math.hypot(x, y))} mm; a fixed level mark beside the site (finished floor = 0). The municipality may ask for an official setting out (utstakning).`);
  if (g.earth) h.b.step('excavation', `Excavation: strip all topsoil and dig ${g.trench ? 'a trench ' : ''}to ${Math.round(-g.zDig)} mm below the finished floor (where the ground is highest; on the low side as the excavation plan shows), ${g.over} mm outside the framing, onto undisturbed ground; ask the geotechnical engineer to look when it is clay, silt, peat or fill. Geotextile, then the drain (dräneringsrör) around the house with a fall of at least ${g.drain.fall * 1000} mm per m from its highest point to the outlet (${g.drain.drop} mm lower), then ${g.stone} mm washed crushed stone (makadam) in layers of at most 200, each compacted with a plate; level it within ± 10 mm.${g.heavy ? ` Under the edge at the heavy posts (excavation plan) dig ${g.heavy.more} mm deeper, ${g.heavy.wide} mm wide, for ${g.heavy.stone} mm of stone.` : ''}`);
  else h.b.step('excavation', `Excavation: strip all topsoil and dig ${g.trench ? 'a trench ' : ''}to ${Math.round(-g.zDig)} mm below the finished floor (${Math.round(g.ground - g.zDig)} mm below the ground outside), ${g.over} mm outside the framing, onto undisturbed ground; ask the geotechnical engineer to look when it is clay, silt, peat or fill. Geotextile, then the drain (dräneringsrör) around the house with a fall of at least ${g.drain.fall * 1000} mm per m from its highest point to the outlet (${g.drain.drop} mm lower), then ${g.stone} mm washed crushed stone (makadam) in layers of at most 200, each compacted with a plate; level it within ± 10 mm.${g.heavy ? ` Under the edge at the heavy posts (excavation plan) dig ${g.heavy.more} mm deeper, ${g.heavy.wide} mm wide, for ${g.heavy.stone} mm of stone.` : ''}`);
};

/** The leg (mm) of a bar at the top across the edge, bent down at the outside. */
const LEG = 200;

/**
 * Around a slab on ground: digging, stone, drain, bars, spacers, frost insulation, collars, and the steps.
 * @param {any} h @param {{ perimeter: number, area: number, edge: number[], strips: any[], runs: any[], pads: any[], high?: number, heavy?: any }} S
 */
export function slabGround(h, S) {
  const { b, rules } = h, Sl = rules.framing.house.slab, G = rules.framing.house.groundwork, R = G.bars, lap = R.bond * R.d;
  const g = /** @type {any} */ (dig(h, { bottom: -Sl.concrete_mm - Sl.eps_mm, ground: -rules.framing.house.floor_above_ground_mm, over: G.overdig_mm }));
  const across = (w) => Math.max(2, Math.ceil((w - 2 * R.cover_mm) / R.strip_cc_mm - 1e-9) + 1), low = across(S.edge[0]), high = S.high ?? 2, edge = low + high, cs = cornersOf(h.outline), rows = [];
  const sides = h.outline.map((p, i) => { const q = h.outline[(i + 1) % h.outline.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) - 2 * R.cover_mm; });
  rows.push({ mark: 'A', kind: 'edge', low, high, n: edge, length: null, total: (edge * sides.reduce((s, L) => s + lapped(L, R.stock_mm, lap), 0)) / 1000 });
  rows.push({ mark: 'B', kind: 'corner', n: edge * cs.length, length: 1500, item: 'starter_corner_12' });
  for (const s of S.strips) {
    const top = s.top ?? 2, n = across(s.width) + top, L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) - 2 * R.cover_mm;   // two or more of them at the top (slabbeams.js)
    rows.push({ mark: String.fromCharCode(65 + rows.length), kind: 'strip', wall: s.wall, n, low: n - top, top, length: Math.round(L), total: (n * lapped(L, R.stock_mm, lap)) / 1000 });
    if (s.bars) { const k = Math.ceil(L / R.strip_cc_mm) + 1, l = s.width - 2 * R.cover_mm; rows.push({ mark: String.fromCharCode(65 + rows.length), kind: 'strip_across', wall: s.wall, cc: R.strip_cc_mm, n: k, length: l, total: (k * l) / 1000 }); }
  }
  if (S.runs.length) { const s = S.runs[0], L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) + lap - R.cover_mm; rows.push({ mark: String.fromCharCode(65 + rows.length), kind: 'run', low, high, n: edge * S.runs.length, length: Math.round(L), total: (edge * S.runs.length * L) / 1000 }); }
  for (const s of S.pads) { const n = 2 * across(s.size), L = s.size - 2 * R.cover_mm; rows.push({ mark: String.fromCharCode(65 + rows.length), kind: 'pad', size: s.size, n, length: L, total: (n * L) / 1000 }); }
  if (S.heavy) {
    const X = S.heavy, more = X.stone - g.stone, len = (p) => Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), zones = X.at.filter((x) => x.bars), n = zones.reduce((s, x) => s + Math.ceil(len(x.bars) / X.cc) + 1, 0), L = X.length + LEG;
    if (n) rows.push({ mark: String.fromCharCode(65 + rows.length), kind: 'edge_top', cc: X.cc, leg: LEG, n, length: L, total: (n * L) / 1000 });
    // the stone laid deeper there: past the edge on both sides by half its depth, as the load spreads
    const area = X.at.reduce((s, x) => s + len([x.a, x.b]) * (S.edge[0] + X.stone), 0) / 1e6;
    if (more > 0) { g.heavy = { stone: X.stone, more, area, wide: S.edge[0] + X.stone, at: X.at.map((x) => [[x.a, -1], [x.b, -1], [x.b, 1], [x.a, 1]].map(([p, k]) => [0, 1].map((i) => p[i] + x.v[i] * (k < 0 ? -X.stone / 2 : S.edge[0] + X.stone / 2)))) }; b.quantity('crushed_stone', (area * more) / 1000, `${X.stone} mm deep under the edge at the heavy posts`); g.volume += (area * more) / 1000; }
  }
  const tops = [...new Set(S.strips.map((s) => s.top ?? 2))].sort((x, y) => x - y).join(' or ') || 2;
  b.quantity('rebar_12', rows.reduce((s, r) => s + (r.total ?? 0), 0), `edge ${edge} ø${R.d}, strips and pads c/c ${R.strip_cc_mm} at the bottom, ${tops} at the top of a strip, laps ${lap}; the engineer decides the reinforcement`);
  b.item('starter_corner_12', edge * cs.length, `corners of the slab edge, ${edge} each`);
  b.item('mesh_spacer', Math.ceil(S.area * G.spacers_per_m2) + Math.ceil(S.perimeter * 2), `${G.spacers_per_m2} per m² under the mesh, 2 per m under the edge bars`);
  const wet = (h.project.building.rooms ?? []).filter((r) => ['bathroom', 'bathroom_laundry', 'wc', 'laundry', 'kitchen', 'technical'].includes(r.type)).length;
  const pipes = h.project.heated ? wet + 2 : 0;
  if (pipes) b.item('cast_in_collar', pipes, `about one drain per wet room and kitchen (${wet}), the water and the electricity; the plumber gives the number and the places`);
  Object.assign(g, { bars: { ...R, lap, edge, low, tops, rows }, pipes });
  if (g.earth) slopeGround(h, g);
  steps(h, g);
  if (pipes) b.step('pipes_slab', `Pipes under the slab: drains with a fall of ${Math.round(rules.services.sewer.fall * 1000)} mm per m, water in a protective pipe, the electricity and any ground source pipes, at the places and levels of the plumber and the electrician, measured from the strings; bedded in sand, pressure-tested and photographed before they are covered.`);
  b.step('edge', `Edge and insulation: the edge elements (kantelement) along the strings, level and strutted, the corners first; the radon membrane on the levelled stone with laps of 200 taped, up between the edge element and the EPS, a collar taped around every pipe; the EPS in ${Sl.eps_mm / 100} layers with staggered joints, cut out under the edge${S.strips.length || S.pads.length ? ', the strips and the pads' : ''}.`);
  b.step('reinforcement', `Reinforcement: ${edge} ø${R.d} in the edge (${low} low, ${high} high) with ${R.cover_mm} mm cover, laps of ${lap} mm that do not lie beside each other, corner bars at every corner${S.heavy ? `; at the heavy posts ø${R.d} c/c ${S.heavy.cc} across the edge at the top, ${LEG} mm bent down at the outside and ${S.heavy.length} mm into the house, ${R.cover_mm} mm under the top of the slab` : ''}; mesh ø6 c/c 150 over the whole slab on spacers in the middle of the concrete, lapped at least 250 mm${S.strips.length ? `, ø${R.d} c/c ${R.strip_cc_mm} at the bottom of the strips and ${g.bars.tops} at their top` : ''}${S.strips.some((s) => s.bars) ? `, and ø${R.d} c/c ${R.strip_cc_mm} across the strip under wall ${S.strips.filter((s) => s.bars).map((s) => s.wall).join(', ')}, under the bars along it: it needs them` : ''}. Photograph it; the inspector (kontrollansvarig) sees it before the pour.`);
  if (h.project.building.floorHeating?.ground && h.project.heated) b.step('slab_heating', 'Floor heating in the slab: the pipes tied under the mesh to the floor heating plan, each loop in one piece, none under a wall; pressure-tested by the installer (SS-EN 1264-4) and kept under pressure during the pour. Heat it up no sooner than 21 days after the pour, first 3 days at 20–25 °C.');
  b.step('around_edge', `Around the edge: ${g.frost ? `frost insulation (markisolering) ${g.frost.t} mm, ${g.frost.side} wide and ${g.frost.corner} at the corners, on a level bed of sand or stone falling away from the house (a shallow ledge outside the excavation), ` : ''}stone over the drain to 300 below the ground with geotextile on it, then fill against the edge elements so the pour does not push them out; the last layer falls ${`1:${G.fall_ground[0]}`} over ${G.fall_ground[1] / 1000} m away from the house.`);
  b.step('pour', `Pour: first mark the places of the anchor bolts of the walls (foundation plan) on the edge elements and check that no pipe or cable lies under them – the bolts are drilled into the hardened concrete later; then order the concrete C25/30 in a consistency the pump takes, for all the concrete in one day; vibrate the edge${S.strips.length ? ' and the strips' : ''}, keep the mesh at its height, level to ± 5 mm and float. Not on frozen ground, and above +5 °C or with winter concrete. Cover with plastic or keep it wet for a week; walls after about a week, the expansion bolts at full strength (28 days), and a floor covering only when the slab is measured dry (RH 85 % for most wood floors and glues).`);
  return g;
}

/** Around the strip footing of a crawl space, and those of the walls in its middle. @param {any} h @param {{ zF: number, zG: number, inner?: any[], lower?: (p: number[]) => number }} C */
export function crawlGround(h, { zF, zG, inner = [], lower = undefined }) {
  const { b, rules } = h, C = rules.framing.house.crawl, G = rules.framing.house.groundwork, R = G.bars, lap = R.bond * R.d, wide = (C.footing[0] - C.block.width) / 2;
  // the trenches of the walls in the middle, between those around the house
  const o = G.footing_overdig_mm, more = inner.map((w) => { const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], k = w.width / 2 + o; return [[o, -k], [L - o, -k], [L - o, k], [o, k]].map(([a, v]) => [w.a[0] + u[0] * a - u[1] * v, w.a[1] + u[1] * a + u[0] * v]); });
  const across = (w) => Math.max(n, Math.ceil((w - 2 * R.cover_mm) / R.strip_cc_mm - 1e-9) + 1), n = G.bars.footing;
  const rows = inner.map((w, i) => { const m = across(w.width), L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); return { mark: String.fromCharCode(67 + i), kind: 'strip', wall: w.name, n: m, length: Math.round(L), total: (m * lapped(L, R.stock_mm, lap)) / 1000 }; }), extra = rows.reduce((s, x) => s + x.total, 0);
  const g = /** @type {any} */ (dig(h, { more, lower, bottom: zF - Math.max(C.footing[1], ...inner.map((w) => w.t)), ground: zG, over: G.footing_overdig_mm, wide, inner: C.block.width + wide + G.footing_overdig_mm })), cs = cornersOf(h.outline);
  const total = (n * h.outline.reduce((s, p, i) => { const q = h.outline[(i + 1) % h.outline.length]; return s + lapped(Math.hypot(q[0] - p[0], q[1] - p[1]) + 2 * wide - 2 * R.cover_mm, R.stock_mm, lap); }, 0)) / 1000;
  b.quantity('rebar_12', total + extra, `strip footing ${n} ø${R.d}, laps ${lap}; the engineer decides the reinforcement`);
  b.item('starter_corner_12', n * cs.length, `corners of the strip footing, ${n} each`);
  b.item('mesh_spacer', Math.ceil((total + extra) / n) * 2, 'under the bars of the footing');
  Object.assign(g, { bars: { ...R, lap, edge: n, low: n, rows: [{ mark: 'A', kind: 'footing', n, length: null, total }, { mark: 'B', kind: 'corner', n: n * cs.length, length: 1500, item: 'starter_corner_12' }, ...rows] } });
  if (g.earth) slopeGround(h, g);
  steps(h, g);
  b.step('footing', `Footing: form the strip footing ${C.footing[0]} × ${C.footing[1]}${inner.map((w) => `, ${w.width} × ${w.t} for ${w.name} in the middle`).join('')}, ${n} ø${R.d} at the bottom with ${R.cover_mm} mm cover, laps ${lap} mm, corner bars at the corners; cast it ${inner.length ? 'in one pour with that of the walls in the middle' : 'with the pads of the piers'} and cure it for a week. The block wall${inner.length ? 's' : ''} on it in mortar ${inner.length ? '(those in the middle bonded into the one around the house) ' : ''}with the foundation vents, rendered outside${g.frost ? `; frost insulation (markisolering) ${g.frost.t} mm outside it, ${g.frost.side} wide and ${g.frost.corner} at the corners, falling away from the house` : ''}; stone over the drain and fill on both sides at the same time, the ground falling ${`1:${G.fall_ground[0]}`} over ${G.fall_ground[1] / 1000} m away from the house.`);
  return g;
}

/**
 * Round a basement (basement.js): the pit under the whole house with sloping sides, the drain, the drained fill against the
 * walls and the steps of the work. @param {any} h @param {{ zF: number, zG: number, B: number, lower?: (p: number[]) => number, bars: any, eps: number, boards: number, face: number, clear: number, door: boolean, down: number, trench: number, behind: ((w: number) => number) | null }} C
 * eps: m² of stone under the floor; down, trench: the strip this much deeper than the pit (mm) and the earth of that (m³); behind: the stone when it fills the whole pit
 */
export function basementGround(h, { zF, zG, B, lower, bars, eps, boards, face, clear, door, down, trench, behind }) {
  const { b, rules } = h, K = rules.framing.house.basement, G = rules.framing.house.groundwork, bottom = zF - K.footing_mm;
  const g = /** @type {any} */ (dig(h, { bottom, ground: zG, over: G.overdig_mm, wide: K.heel_mm, lower, sides: K.side_slope, also: trench })), under = eps * ((K.footing_mm - K.eps_mm) / 1000), fill = behind ? behind(K.heel_mm + G.overdig_mm - K.wall_insulation_mm) : (boards * K.drain_fill_mm) / 1000, back = trench * (1 - K.wall_mm / (B + 2 * K.trench_side_mm));
  b.quantity('crushed_stone', under, 'under the EPS of the basement floor, up from the bottom of the footings');
  if (behind) b.quantity('crushed_stone', fill, 'the whole pit outside the basement walls: clay or silt does not go back against them');
  else b.quantity('crushed_stone', fill, `drained fill against the basement walls, ${K.drain_fill_mm} wide`);
  if (back > 0) b.quantity('crushed_stone', back, `on both sides of the wall in the trench of the strip footing, ${down} deep`);
  b.quantity('geotextile', boards * 1.2, 'between the drained fill and the soil');
  Object.assign(g, { bars, drained: fill, drainFill: K.drain_fill_mm, full: !!behind, side: K.side_slope, down });
  if (g.earth) slopeGround(h, g);
  steps(h, g);
  if (down) b.step('basement_trench', `Basement, trench: dig a trench ${B + 2 * K.trench_side_mm} mm wide and ${down} mm deeper than the pit under the walls all round, so that the footing lies under the frost; geotextile and stone on its bottom too. After the walls fill it with washed stone on both sides, in layers of at most 200 mm, compacted hard.`);
  b.step('basement_footing', `Basement, footing: the sides of the pit at most 1:${K.side_slope}, flatter in loose or wet soil, nobody under a steep side; form the strip footing ${B} × ${K.footing_mm}, bars ø${bars.d} across it c/c ${bars.rows[0].cc} at the bottom, the starters of the wall tied in at both faces, and cast it with the pads of the columns.`);
  b.step('basement_walls', `Basement, walls: form both sides (about ${Math.round(2 * face)} m² of form, rented), ø${bars.d} c/c ${bars.rows[0].cc} upright on the ground side and c/c ${bars.across_mm} inside, level bars c/c ${bars.across_mm} on both faces, cover ${bars.cover_mm} mm, corner bars at every corner, two bars round every opening; sleeves for the pipes and the vents; cast in layers of 500 and vibrate. Strip the form after about 3 days, not in frost. The inspector (kontrollansvarig) sees the bars before the pour.`);
  b.step('basement_floor', `Basement, floor: washed stone and ${K.eps_mm} mm EPS between the footings, level with their top, the radon membrane on it, over the top of the footings and taped up against the walls, collars at the columns and pipes, mesh ø6 c/c 150, ${K.slab_mm} mm concrete cast tight against the walls: it keeps their feet in place.`);
  const P = rules.structure.foundation.earth.compaction;
  if (behind) b.step('basement_outside', `Basement, outside: geotextile on the sides of the pit, drained insulation boards from the footing to the ground, then washed stone over the whole width of the pit in layers of at most 200 mm, all round at the same height, with a plate of at most ${P.weight_kg} kg and ${P.force_kn} kN, no nearer than ${P.from_boards_mm} mm to the boards – only when the walls and the floor have their strength (28 days). The clay or silt that was dug out is driven away. The last layer of ${K.fill_top_mm} mm is dense and falls 1:${G.fall_ground[0]} over ${G.fall_ground[1] / 1000} m away from the house.`);
  else b.step('basement_outside', `Basement, outside: drained insulation boards from the footing to the ground, geotextile, then washed stone ${K.drain_fill_mm} wide and soil behind it in layers of at most 200 mm, all round at the same height, with a plate of at most ${P.weight_kg} kg and ${P.force_kn} kN, no nearer than ${P.from_boards_mm} mm to the boards – only when the walls and the floor have their strength (28 days). The last layer is dense and falls 1:${G.fall_ground[0]} over ${G.fall_ground[1] / 1000} m away from the house.`);
  b.step('basement_house_floor', `Basement, floor of the house: the sill on sill seal with anchor bolts, rim joists, beams on the columns, joists, wind barrier board under them, mineral wool between, chipboard glued and screwed on top; ${clear} mm high under it${door ? '; the openings in the free side closed with boards until their door and windows come' : ''}. The vents open, a dehumidifier while the concrete dries.`);
  return g;
}
