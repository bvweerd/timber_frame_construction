// Building physics of a heated house (phase 7, docs/plan.md §8): U-values of the exterior walls (timber fraction from
// the generated framing), the ceiling and the slab; thermal bridges; the average Um and the primary energy number
// the primary energy number of BFS 2026:9 or BBR 9:2 by the monthly method; moisture checks of every build-up (vapour barrier in the warm third, a
// vapour-open outside, Glaser in January, a ventilated cavity behind the cladding). Results: b.physics, messages
// energy.* and moisture.*.
import { peopleOf } from '../../core/plot.js';
import { digitsOver } from '../../core/rounding.js';
import { showerHeat } from './showerheat.js';
import { uValue, uSlab, uBasement, uCrawl, glaser, warmSide } from '../../physics/thermal.js';
import { topAt } from './frame.js';
import { heatingNeed, primaryEnergy, epLimit } from '../../physics/energy.js';
import { windowHeight, municipalityOf, designTemperature } from '../common.js';
import { extraLoss, outputPerK } from '../../physics/heating.js';
import { heatedFloors } from './heatedfloors.js';
import { overhangArea } from './overhang.js';
import { lookoutArea } from './lookout.js';
import { exhaustPump, pumpMessages } from './exhaustpump.js';

const RHO_C = 1.2;   // W·s/(l·K): heat capacity of air per litre

/** The layers of a build-up for the calculation, from the inside of a ventilated cavity (or the outside) inwards. */
export function calcLayers(PH, layers, fracOf = (l) => Number(String(l.stud).split('x')[0]) / l.spacing) {
  const M = PH.materials, k = layers.findIndex((l) => l.kind === 'cavity' && l.ventilated);
  const out = [];
  for (const l of layers.slice(k + 1)) {
    if (l.kind === 'cladding' || l.kind === 'cavity') continue;
    if (l.kind === 'frame') {
      const ins = M[l.insulation];
      const [w, d] = String(l.stud).split('x').map(Number);
      const air = { lambda: (d / 1000) / Math.min(M.air_unventilated.R_max, d * M.air_unventilated.R_per_mm), mu: 1 };
      out.push({ name: `${l.role} frame ${w} × ${d}${ins ? ` + ${l.insulation.replace(/_/g, ' ')}` : ''}`, d, lambda: (ins ?? air).lambda, mu: (ins ?? air).mu, frac: Math.min(0.6, fracOf(l)), lambdaFrame: M.timber.lambda, role: l.role });
    } else {
      const m = M[l.material];
      if (!m) throw new Error(`No thermal properties for ${l.material} in rules/physics.yaml`);
      out.push({ name: l.material.replace(/_/g, ' '), d: l.t, lambda: m.lambda, mu: m.mu, sd: m.sd, membrane: l.kind === 'membrane' && !l.wind, ...(l.kind === 'insulation' ? { insulation: true } : {}) });
    }
  }
  return { layers: out, ventilated: k >= 0 };
}

/** The face of a member of a wall frame (mm²): its polygon where it is cut to a slope, else its box. */
const face = (m) => (m.poly ? Math.abs(m.poly.reduce((s, [u, z], i) => { const [x, y] = m.poly[(i + 1) % m.poly.length]; return s + u * y - x * z; }, 0)) / 2 : (m.u1 - m.u0) * (m.z1 - m.z0));

/**
 * Timber fraction of a framed layer of a wall from its generated members (volume share of the layer); the studs of a raked
 * wall (a gable up to the ceiling) stand in the area under its top.
 */
function fraction(w, l, members, openArea, H) {
  const net = (w.top ? under(w, 0, w.len) : w.len * H) - openArea;
  if (!members || net <= 0) return null;
  const v = members.reduce((s, m) => s + face(m) * Math.min(1, (m.v1 - m.v0) / (l.q - l.p)), 0);
  return v / net;
}

/** Inside length of each exterior wall and the convex/concave corners of the outline (orthogonal plan). */
function insideGeometry(h, hi) {
  const O = h.outline, n = O.length, sgn = h.ccw ? 1 : -1;
  const convexAt = O.map((p, i) => {
    const a = O[(i + n - 1) % n], c = O[(i + 1) % n];
    return sgn * ((p[0] - a[0]) * (c[1] - p[1]) - (p[1] - a[1]) * (c[0] - p[0])) > 0;
  });
  const near = (p, q) => Math.abs(p[0] - q[0]) < 1 && Math.abs(p[1] - q[1]) < 1;
  const len = new Map();
  for (const w of h.walls.filter((x) => x.exterior)) {
    let L = w.len;
    for (const e of [w.a, w.b]) { const i = O.findIndex((p) => near(p, e)); if (i >= 0) L += convexAt[i] ? -hi : hi; }
    len.set(w.id, L);
  }
  return { len, convex: convexAt.filter(Boolean).length, concave: convexAt.filter((x) => !x).length };
}

/** The area under the top of a raked wall between u0 and u1 (mm²). */
function under(w, u0, u1) {
  const xs = [u0, ...w.top.map(([u]) => u).filter((u) => u > u0 && u < u1), u1];
  return xs.slice(1).reduce((s, u, i) => s + ((u - xs[i]) * (Math.max(0, topAt(w, u - 0.01)) + Math.max(0, topAt(w, xs[i] + 0.01)))) / 2, 0);
}

/**
 * The heat source against the heat loss at DVUT (rules/physics.yaml heating.systems): a heat pump is sized for most of the
 * energy, not for the coldest day; a boiler should not be much larger than the house needs.
 */
function sourcePower(b, id, sys, design, Te) {
  const dK = Math.max(sys.max_kw ? digitsOver(design, sys.max_kw, 1) : 1, sys.min_kw ? digitsOver(sys.min_kw, design, 1) : 1), kw = design.toFixed(dK), at = `at ${Te} °C the house needs ${kw} kW`;
  if (sys.max_kw && design > sys.max_kw) b.message('info', `Energy: ${sys.name} gives at most ${sys.max_kw} kW (${sys.max_source}); ${at}, the last ${(design - sys.max_kw).toFixed(dK)} kW and the hot water on such days from its electric heater. Usual for the few coldest days; the energy number counts the seasonal factor as a whole.`, 'energy.power');
  else if (sys.max_kw) b.message('info', `Energy: ${sys.name} gives at most ${sys.max_kw} kW (${sys.max_source}); ${at} – within what the compressor gives; the installer checks it against the maker's curve.`, 'energy.power');
  else if (sys.min_kw && design < sys.min_kw) b.message('info', `Energy: ${sys.name} gives at least about ${sys.min_kw} kW (${sys.max_source}); ${at}: it would start and stop often – an accumulator tank (ackumulatortank) that it loads, or a smaller heat source.`, 'energy.power');
  else if (sys.min_kw) b.message('info', `Energy: ${sys.name} gives from about ${sys.min_kw} kW (${sys.max_source}); ${at} – it fits.`, 'energy.power');
  else b.message('info', `Energy: ${sys.name} has no fixed size: ${id === 'district_heating' ? `the utility sizes the substation for ${kw} kW at ${Te} °C and the hot water` : `the heaters are sized room by room, ${kw} kW in all at ${Te} °C`}.`, 'energy.power');
}

/** The psi around an opening: a passive product is fitted in the insulation layer (rules/physics.yaml thermal_bridges.passive). */
const openingPsi = (PH, id) => (/_passive$/.test(id) ? PH.thermal_bridges.passive.opening : PH.thermal_bridges.opening);

/** Compass direction of the outward normal of a wall (site.north: degrees from +y to north, clockwise). */
function compass(w, north) {
  const out = [-w.v[0], -w.v[1]], a = (Math.atan2(out[0], out[1]) * 180) / Math.PI - north;
  return ['N', 'E', 'S', 'W'][Math.round((((a % 360) + 360) % 360) / 90) % 4];
}

/** @param {any} h @param {any} roof the result of buildRoof @param {Map<string, any>} members per wall */
export function physics(h, roof, members) {
  const { b, project, rules } = h, PH = rules.physics;
  if (!project.heated || !PH) return;
  const site = project.site ?? {}, S = PH.surface;
  const ext = h.walls.filter((w) => w.exterior);
  const hi = Math.max(0, ...ext.flatMap((w) => w.layers.map((l) => l.q)));
  const lo = Math.min(0, ...ext.flatMap((w) => w.layers.map((l) => l.p)));
  const G = insideGeometry(h, hi);
  const perimIn = [...G.len.values()].reduce((s, x) => s + x, 0), perim = ext.reduce((s, w) => s + w.len, 0);
  // every storey has the same outline: Atemp per storey times the storeys (stairs openings count, BFS 2026:9 1 kap. 5 §)
  const levels = h.levels ?? [h], Afloor = (h.area - perim * hi + (G.convex - G.concave) * hi * hi) / 1e6;
  // an insulated storage attic kept above 10 °C (roof.loft.heated) is a vindsplan inside the envelope: its floor counts, bounded by
  // the sloping ceiling that runs down to the wall plate – taken as the inside area of the storey below (BFS 2026:9 1 kap. 5 §)
  // an upper storey that overhangs (overhang.js) has the floor over the outside air more (inside the wall lines)
  const Aover = overhangArea(h.floor) + lookoutArea(h.floor);
  // a smaller upper storey (setback.js) has its own, smaller inside area; the strip in front lies under the lean-to roof
  const U1 = h.leans?.length && levels[1] ? levels[1] : null, GU = U1 ? insideGeometry(U1, hi) : null;
  const AfloorU = U1 ? (U1.area - U1.walls.filter((w) => w.exterior).reduce((s, w) => s + w.len, 0) * hi + (GU.convex - GU.concave) * hi * hi) / 1e6 : Afloor;
  const attic = roof?.warm && h.project.building.roof?.loft?.heated ? roof.warm.room : 0, Atemp = Afloor + AfloorU * (levels.length - 1) + attic + Aover;
  if (attic) b.message('info', `Energy: the insulated storage attic is kept above 10 °C, so its floor counts in Atemp: ${attic.toFixed(1)} m² (the inside area of the storey below, the sloping ceiling reaching down to the wall plate), Atemp ${Atemp.toFixed(1)} m² (BFS 2026:9 1 kap. 5 §). It stays storage: no room checks.`, 'energy.warmAttic');
  const elements = [], bridges = [], buildUps = new Map(), windows = [];
  // exterior walls of every storey: per wall its U with the timber fraction of its own framing, minus the openings;
  // the inside height of a lower storey runs to the floor above (the rim joist is in the wall line)
  const walls = levels.flatMap((lv, i) => lv.walls.filter((w) => w.exterior).map((w) => ({ w, lv, Hin: i < levels.length - 1 ? levels[i + 1].z - (lv.z ?? 0) : lv.H - 28 - 13, len: insideGeometry(lv, hi).len.get(w.id) })));
  for (const { w, lv, Hin, len } of walls) {
    const H = lv.H, opens = (lv.openings.get(w.id) ?? []);
    const openArea = opens.reduce((s, o) => s + o.width * o.height, 0);
    const framed = members.get(w.id)?.framed;
    const fr = (l) => { const m = framed && [...framed].find(([x]) => x.p === l.p && x.q === l.q)?.[1]; return fraction(w, l, m, openArea, H) ?? Number(String(l.stud).split('x')[0]) / l.spacing; };
    const { layers } = calcLayers(PH, w.layers, fr);
    const u = uValue(layers, { Rsi: S.Rsi.wall, Rse: S.Rsi.wall });
    // a raked wall (a gable up to the rafters under a tie roof): the area under its top over the inside length
    const A = Math.max(0, ((w.top && w.exterior ? under(w, (w.len - len) / 2, (w.len + len) / 2) : len * Hin) - openArea) / 1e6), dir = compass(w, site.north ?? 0);
    elements.push({ name: `Wall ${w.id} (${dir})`, kind: 'wall', A, U: u.U, detail: `${w.bu.name}; timber ${layers.filter((l) => l.frac).map((l) => `${Math.round(l.frac * 100)} %`).join(' + ')}` });
    if (!buildUps.has(w.buId)) buildUps.set(w.buId, { name: w.bu.name, wall: w.id, element: 'wall', layers: calcLayers(PH, w.layers).layers, u, ventilated: w.layers.some((l) => l.kind === 'cavity' && l.ventilated), cladding: w.layers.some((l) => l.kind === 'cladding') });
    for (const o of opens) {
      const id = PH.openings[o.product] ? o.product : o.kind === 'window' ? 'window_house' : o.width >= 1500 ? 'patio_door' : 'door_house', P = PH.openings[id];   // a chosen product with its own values (window_passive …)
      const A0 = ((o.width - 20) * (o.height - 20)) / 1e6;
      windows.push({ id: o.id, dir, A: A0, glass: A0 * (1 - P.frame), g: P.g });
      elements.push({ name: `${o.kind === 'window' ? 'Window' : 'Door'} ${o.id} (${dir})`, kind: 'opening', opening: o.kind === 'window' ? 'window' : 'door', A: A0, U: P.U, detail: id.replace(/_/g, ' ') });
      bridges.push({ name: `Around ${o.id}`, l: (2 * (o.width + o.height)) / 1000, psi: openingPsi(PH, id) });
    }
  }
  // windows in the gables of a storey and a half (framed with the roof)
  for (const lv of levels) for (const o of (lv.gableList ?? []).filter((x) => x.placed && !x.cold)) {
    const w = lv.walls.find((x) => x.id === o.wall), dir = compass(w, site.north ?? 0), id = PH.openings[o.product] ? o.product : 'window_house', P = PH.openings[id];
    const warm = !!roof?.warm;                 // of the storage attic: not in the comparison with the cold one
    const A0 = ((o.width - 20) * (windowHeight(o, h.rules) - 20)) / 1e6;
    windows.push({ id: o.id, dir, A: A0, glass: A0 * (1 - P.frame), g: P.g, gable: true, warm });
    elements.push({ name: `Window ${o.id} (${dir}, gable)`, kind: 'opening', opening: 'window', warm, A: A0, U: P.U, detail: id.replace(/_/g, ' ') });
    bridges.push({ name: `Around ${o.id}`, warm, l: (2 * (o.width + windowHeight(o, h.rules))) / 1000, psi: openingPsi(PH, id) });
  }
  // roof windows in the sloping ceiling (roofwindow.js): their own U, out of the sloping ceiling's area
  for (const o of roof?.roofWindows ?? []) {
    const P = PH.openings.roof_window, dir = compass({ v: o.out.map((x) => -x) }, site.north ?? 0);
    windows.push({ id: o.id, dir, A: o.A, glass: o.A * (1 - P.frame), g: P.g });
    elements.push({ name: `Roof window ${o.id} (${dir})`, kind: 'opening', opening: 'window', A: o.A, U: P.U, detail: 'roof window' });
    bridges.push({ name: `Around ${o.id}`, l: o.l, psi: PH.thermal_bridges.opening });
  }
  if (Aover) elements.push(overhangFloor(h, PH, Aover, buildUps));
  if (U1) for (const L of h.leans) { if (L.ceilingM2) elements.push(leanCeiling(h, PH, buildUps, L)); if (L.warm) elements.push(...leanWarmElements(L, buildUps)); }
  ceilingAndSlab(h, roof, PH, { Atemp: Afloor, perim, hi, lo, elements, buildUps });
  const T = PH.thermal_bridges, Hall = levels.reduce((s, lv, i) => s + (i < levels.length - 1 ? levels[i + 1].z - (lv.z ?? 0) : lv.H - 28 - 13), 0);
  bridges.unshift(
    h.foundation?.kind === 'crawl' ? { name: h.foundation.basement ? 'Floor edge on the basement wall' : 'Floor edge on the crawl space wall', l: perimIn / 1000, psi: T.crawl_edge } : { name: 'Slab edge', l: perimIn / 1000, psi: h.rules.framing.house.slab.eps_mm >= T.passive.eps_mm ? T.passive.slab_edge : T.slab_edge },
    { name: 'Outer corners', l: (G.convex * Hall) / 1000, psi: T.outer_corner },
    ...levels.slice(1).map((lv, i) => ({ name: `Intermediate floor${levels.length > 2 ? ` ${i + 1}` : ''} (rim joist)`, l: perimIn / 1000, psi: T.intermediate_floor })),
    { name: 'Wall – ceiling', l: perimIn / 1000, psi: T.wall_ceiling },
  );
  h.sun = windows;                           // for the heat of the sun per room (windowrules.js)
  const result = energy(h, PH, { Atemp, elements, bridges, windows, site });
  // an insulated storage attic: the same house with the cold storage loft, for the difference (warmattic.js)
  if (roof?.warm && h.coldAlt) {
    const quiet = { ...h, b: { infoLine() {}, message() {} } }, alt = energy(quiet, PH, { Atemp: Atemp - attic, elements: [...elements.filter((e) => !e.warm), ...h.coldAlt], bridges: bridges.filter((x) => !x.warm), windows: windows.filter((x) => !x.warm), site });
    const W = roof.warm, d = result.need.total - alt.need.total;
    b.message('info', `Energy: the insulated storage attic puts ${(W.slope + W.collar + W.gable).toFixed(1)} m² of envelope (slope, ceiling under the collars, gables) in place of ${h.coldAlt[0].A.toFixed(1)} m² of ceiling under a cold attic: heating need ${Math.round(result.need.total)} kWh/year against ${Math.round(alt.need.total)} with the cold storage loft (${d >= 0 ? '+' : ''}${Math.round(d)}), EP ${result.EP.toFixed(1)} against ${alt.EP.toFixed(1)} kWh/m² Atemp, Um ${result.Um.toFixed(3)} against ${alt.Um.toFixed(3)}. The attic is not heated and not in Atemp (BFS 2026:9 1 kap. 5 §: a space not meant to be heated above 10 °C).`, 'energy.warmAttic');
    b.infoLine('Storage attic, energy', `heating need ${Math.round(result.need.total)} kWh/year (cold storage loft: ${Math.round(alt.need.total)}), EP ${result.EP.toFixed(1)} (${alt.EP.toFixed(1)}) kWh/m² Atemp`);
  }
  moisture(h, PH, buildUps);
  b.physics = { ...result, elements, bridges, buildUps: [...buildUps.values()] };
}

/**
 * The envelope over an insulated storage attic (warmattic.js): the sloping ceiling, the ceiling under the collar ties
 * and the gables up to it; no ceiling to a cold attic and no loft hatch in the envelope. h.coldAlt: the ceiling and the
 * hatch of the same house with the cold storage loft, for the comparison in physics().
 */
function warmElements(h, roof, PH, { Atemp, perim, hi, lo, elements, buildUps }) {
  const S = PH.surface, M = PH.materials, F = h.rules.framing, C = F.house_roof.ceiling, W = roof.warm, B = W.bu;
  for (const P of W.parts) {
    const at = W.parts.length > 1 ? `, roof strip ${P.strip + 1}` : '', Q = P.bu;
    elements.push({ name: `Sloping ceiling of the storage attic${at}`, kind: 'roof', warm: true, A: P.slope, U: Q.U, detail: `mineral wool ${Q.th} between the rafters + ${Q.D2} between cross battens, ventilated above` });
    elements.push({ name: `Ceiling under the collar ties${at}`, kind: 'roof', warm: true, A: P.collar, U: Q.Uc, detail: `${Q.fill} mm loose-fill, a cold ventilated space above` });
    elements.push({ name: `Gables of the storage attic${at}`, kind: 'wall', warm: true, A: P.gable, U: Q.Ug, detail: `gable studs 45 × 95 + cross battens 45 × ${Q.D2}, mineral wool` });
  }
  buildUps.set('ceiling', { name: 'Sloping ceiling of the storage attic', element: 'roof', layers: B.layers, u: { U: B.U }, ventilated: true, cladding: false, up: true });
  buildUps.set('collar', { name: 'Ceiling under the collar ties', element: 'roof', layers: B.collar, u: { U: B.Uc }, ventilated: true, cladding: false, up: true });
  // the cold alternative: loose-fill over the ceiling joists over the whole ceiling, the airtight loft hatch in it
  const d = roof.chord ?? 220, L = F.house_roof.loft;
  const layers = [{ name: 'loose-fill above the ceiling joists', d: C.insulation_mm - d, lambda: M.loose_fill_wool.lambda, mu: 1 }, { name: `ceiling joists 45x${d} + loose-fill`, d, lambda: M.loose_fill_wool.lambda, mu: 1, frac: 45 / (roof.trussSpacing ?? 600), lambdaFrame: M.timber.lambda }, B.collar[1], B.collar[2], B.collar[3]];
  const A = W.room, Uc = uValue(layers, { Rsi: S.Rsi.up, Rse: S.Rsi.up }), Ah = (L.hatch.width_mm * L.hatch.length_mm) / 1e6;
  h.coldAlt = [{ name: 'Ceiling under the cold attic', kind: 'roof', A: A - Ah, U: Uc.U }, { name: 'Loft hatch', kind: 'roof', A: Ah, U: L.hatch.U }];
  // the roof strips beside it keep a cold attic
  if (W.cold) {
    elements.push({ name: 'Ceiling under the cold attic beside the storage attic', kind: 'roof', A: W.cold, U: Uc.U, detail: `${C.insulation_mm} mm loose-fill` });
    buildUps.set('ceilingCold', { name: 'Ceiling under the cold attic beside the storage attic', element: 'roof', layers, u: Uc, ventilated: true, cladding: false, up: true });
  }
  elements.push(groundFloor(h, PH, { Atemp, perim, hi, lo, buildUps }));
}

/** The floor to the ground: a slab on ground or a timber floor over a ventilated crawl space (EN ISO 13370). */
function groundFloor(h, PH, { Atemp, perim, hi, lo, buildUps }) {
  const { rules } = h, S = PH.surface, M = PH.materials, F = rules.framing;
  if (h.foundation?.kind !== 'crawl') {
    const Sl = F.house.slab, Rf = Sl.eps_mm / 1000 / M.eps_s100.lambda + Sl.concrete_mm / 1000 / M.concrete.lambda;
    const s = uSlab({ A: Atemp, P: perim / 1000, w: (hi - lo) / 1000, Rf, lambda: PH.ground.lambda, Rsi: S.Rsi.down, Rse: S.Rse });
    return { name: 'Slab on ground', kind: 'floor', A: Atemp, U: s.U, detail: `${Sl.eps_mm} mm EPS, B′ ${s.B.toFixed(1)} m (EN ISO 13370)` };
  }
  const C = F.house.crawl, f = h.foundation, hj = f.joistDepth, G = PH.ground.crawl;
  const layers = [
    { name: 'wind barrier board 12', d: C.wind_barrier, lambda: M.wood_fibre_board.lambda, mu: M.wood_fibre_board.mu },
    { name: `joists 45 × ${hj} + mineral wool`, d: hj, lambda: M.mineral_wool.lambda, mu: 1, frac: 45 / C.joist_spacing_mm, lambdaFrame: M.timber.lambda },
    // the glued chipboard is the vapour-retarding layer of a crawl-space floor (practice: no PE in the floor)
    { name: 'floor chipboard 22, glued joints (vapour retarder)', d: C.floor_board, lambda: M.chipboard.lambda, mu: M.chipboard.mu, membrane: true },
  ];
  const uf = uValue(layers, { Rsi: S.Rsi.down, Rse: S.Rsi.down });
  if (f.basement) {
    const c = basementLoss(h, PH, { A: Atemp, P: perim / 1000, Uf: uf.U });
    buildUps.set('floor', { name: 'Floor over the basement', element: 'floor', layers, u: uf, ventilated: true, cladding: false, down: true });
    return { name: 'Floor over the basement', kind: 'floor', A: Atemp, U: c.U, detail: `Uf ${uf.U.toFixed(3)}, basement floor Ubf ${c.Ubf.toFixed(3)}, walls Ubw ${c.Ubw.toFixed(3)}, unheated (EN ISO 13370 9.4)` };
  }
  const Uw = 1 / (S.Rsi.wall + C.block.width / 1000 / M.lightweight_block.lambda + S.Rse);
  const c = uCrawl({ A: Atemp, P: perim / 1000, w: C.block.width / 1000, Uf: uf.U, Rg: C.ground_eps_mm / 1000 / M.eps_s100.lambda, lambda: PH.ground.lambda, Rsi: S.Rsi.down, Rse: S.Rse, h: C.floor_above_ground_mm / 1000, Uw, eps: G.vent_area_m2 / (C.vent_spacing_mm / 1000), v: G.v, fw: G.fw });
  buildUps.set('floor', { name: 'Floor over the crawl space', element: 'floor', layers, u: uf, ventilated: true, cladding: false, down: true });
  return { name: 'Floor over the crawl space', kind: 'floor', A: Atemp, U: c.U, detail: `Uf ${uf.U.toFixed(3)}, ground Ug ${c.Ug.toFixed(3)} + Ux ${c.Ux.toFixed(3)} (EN ISO 13370 9.3)` };
}

/** What an unheated basement (basement.js) adds between the timber floor and the outside: its floor and walls against the ground. */
function basementLoss(h, PH, { A, P, Uf }) {
  const S = PH.surface, M = PH.materials, K = h.foundation.basement, G = PH.ground, m = (x) => x / 1000, ground = h.terrain ? h.terrain.mean : h.foundation.zGround, H = m(h.foundation.zSill - K.zFloor), z = Math.min(H, Math.max(0, m(ground - K.zFloor)));
  const Rboards = m(K.boards) / M.eps_s100.lambda, Rwall = m(K.t) / M.concrete.lambda;
  return uBasement({ A, P, w: m(K.t + K.boards), Uf, Rf: m(K.eps) / M.eps_s100.lambda + m(K.slab) / M.concrete.lambda, Rw: Rwall + Rboards, lambda: G.lambda, Rsi: S.Rsi.down, RsiW: S.Rsi.wall, Rse: S.Rse, z, h: H - z, Uw: 1 / (S.Rsi.wall + Rwall + S.Rse), n: G.basement.air_changes, V: K.volume, bare: { share: 1 - K.epsArea / K.area, Rf: m(K.slab + K.footing) / M.concrete.lambda } });
}

/**
 * The floor of an overhang over the outside air (overhang.js): chipboard, the vapour barrier, the joists with mineral wool
 * over their depth, the wind barrier board; a ventilated soffit under it (its surface resistance taken as inside, as
 * under a crawl-space floor).
 */
function overhangFloor(h, PH, A, buildUps) {
  const S = PH.surface, M = PH.materials, fl = h.floor, K = h.rules.framing.house.storey.overhang.soffit;
  const t = h.b.cat.batts().find((x) => x <= fl.depth) ?? fl.depth;
  const layers = [
    { name: `wind barrier board ${K.wind_barrier_t}`, d: K.wind_barrier_t, lambda: M.wood_fibre_board.lambda, mu: M.wood_fibre_board.mu },
    { name: `joists 45 × ${fl.depth} + mineral wool ${t}`, d: t, lambda: M.mineral_wool.lambda, mu: 1, frac: 45 / fl.spacing, lambdaFrame: M.timber.lambda, insulation: true },
    { name: 'vapour barrier pe', d: 0.2, lambda: M.vapour_barrier_pe.lambda, sd: M.vapour_barrier_pe.sd, membrane: true },
    { name: `floor chipboard ${fl.board}`, d: fl.board, lambda: M.chipboard.lambda, mu: M.chipboard.mu },
  ];
  const u = uValue(layers, { Rsi: S.Rsi.down, Rse: S.Rsi.down });
  buildUps.set('overhang', { name: 'Floor of the overhang', element: 'floor', layers, u, ventilated: true, cladding: false, down: true });
  return { name: 'Floor of the overhang (over the outside air)', kind: 'floor', A, U: u.U, detail: `mineral wool ${t} between the joists 45 × ${fl.depth}, ventilated soffit` };
}

/** An extension: every element against its U-value of the energy rules (the house keeps its own energy balance). */
function extensionCheck(h, X, elements) {
  const { b } = h;
  const kindOf = (e) => (e.kind === 'opening' ? e.opening : e.kind);
  let worst = 0;
  // a part of an element (the eaves strip of the ceiling) counts in the area-weighted U of its element, as the rules do
  const parts = (e) => elements.filter((x) => x.of === e.name), Uof = (e) => { const all = [e, ...parts(e)], A = all.reduce((a, x) => a + x.A, 0); return A > 0 ? all.reduce((a, x) => a + x.A * x.U, 0) / A : e.U; };
  for (const e of elements) {
    const lim = X[kindOf(e)];
    if (lim == null || e.of) continue;
    const U = Uof(e);
    e.limit = lim; worst = Math.max(worst, U / lim);
    if (U > lim + 1e-9) b.message('warning', `Energy: ${e.name} has U ${U.toFixed(digitsOver(U, lim, 2))} W/m²K${parts(e).length ? ' (with its eaves strip)' : ''}, above ${lim} for an extension (${X.ref}) – a thicker build-up or a better product.`, 'energy.element');
  }
  const share = (worst * 100).toFixed(worst > 1 + 1e-9 ? digitsOver(worst * 100, 100, 0) : 0);
  b.message('info', `Energy: an extension is checked by its elements (${X.ref}): roof ≤ ${X.roof}, wall ≤ ${X.wall}, floor ≤ ${X.floor}, windows and doors ≤ ${X.window} W/m²K; the existing wall is not envelope. Highest: ${share} % of the limit.`, 'energy.ep');
  b.infoLine('Energy', `extension: element U-values against ${X.ref}, highest ${share} % of the limit`);
  return { ref: X.ref, extension: true, umMax: null };
}

/**
 * The ceiling of the strip under the lean-to roof of a set-back upper storey (leanto.js): the loose-fill on the joists, as
 * deep as the rafters leave room for (thinner towards the eaves) – the mean U over the depth of the strip.
 */
function leanCeiling(h, PH, buildUps, L) {
  const S = PH.surface, M = PH.materials, F = h.rules.framing, C = F.house_roof.ceiling, fl = h.floor, hj = fl.depth, batten = Number(C.batten.split('x')[0]);
  const layersOf = (t) => [
    { name: 'loose-fill above the ceiling joists', d: Math.max(0, t - hj), lambda: M.loose_fill_wool.lambda, mu: 1, insulation: true },
    { name: `ceiling joists 45x${hj} + loose-fill`, d: Math.min(hj, t), lambda: M.loose_fill_wool.lambda, mu: 1, frac: 45 / fl.spacing, lambdaFrame: M.timber.lambda },
    { name: 'vapour barrier pe', d: 0.2, lambda: M.vapour_barrier_pe.lambda, sd: M.vapour_barrier_pe.sd, membrane: true },
    { name: `ceiling battens ${C.batten} (air)`, d: batten, R: Math.min(M.air_unventilated.R_max, batten * M.air_unventilated.R_per_mm), lambda: M.timber.lambda, mu: 1 },
    { name: 'gypsum', d: 13, lambda: M.gypsum.lambda, mu: M.gypsum.mu },
  ];
  const us = L.fill.map((t) => uValue(layersOf(Math.max(hj, t)), { Rsi: S.Rsi.up, Rse: S.Rsi.up }).U), U = us.reduce((a, x) => a + x, 0) / us.length;
  buildUps.set('lean', { name: 'Ceiling under the lean-to roof', element: 'roof', layers: layersOf(L.fillMean), u: uValue(layersOf(L.fillMean), { Rsi: S.Rsi.up, Rse: S.Rsi.up }), ventilated: true, cladding: false, up: true });
  return { name: 'Ceiling under the lean-to roof', kind: 'roof', A: L.ceilingM2, U, detail: `${Math.round(Math.min(...L.fill))}–${Math.round(Math.max(...L.fill))} mm loose-fill on the joists 45 × ${hj} (cold lean-to attic)` };
}

/** The envelope of a warm lean-to (leanwarm.js): its sloping ceiling and the triangles over the gable walls. */
function leanWarmElements(L, buildUps) {
  const W = L.warm, B = W.bu;
  buildUps.set('lean', { name: 'Sloping ceiling of the warm lean-to', element: 'roof', layers: B.layers, u: { U: B.U }, ventilated: true, cladding: false, up: true });
  return [
    { name: 'Sloping ceiling of the warm lean-to', kind: 'roof', A: W.slope, U: B.U, detail: `mineral wool ${B.th} between the rafters + ${B.D2} between cross battens, ventilated above` },
    { name: 'Triangles of the warm lean-to', kind: 'wall', A: W.gable, U: B.Ug, detail: `turned studs 45 × ${B.gst}, mineral wool` },
  ];
}

/** The ceiling under the cold attic (or the sloping ceiling under the rafters) and the slab on ground. */
function ceilingAndSlab(h, roof, PH, { Atemp, perim, hi, lo, elements, buildUps }) {
  const { rules } = h, S = PH.surface, M = PH.materials, F = rules.framing, C = F.house_roof.ceiling;
  if (roof?.warm) { warmElements(h, roof, PH, { Atemp, perim, hi, lo, elements, buildUps }); return; }
  const vaulted = !!roof?.vaulted;
  const batten = Number(C.batten.split('x')[0]);
  const base = [
    { name: `loose-fill above the bottom chords`, d: 0, lambda: M.loose_fill_wool.lambda, mu: 1, insulation: true },
    { name: 'vapour barrier pe', d: 0.2, lambda: M.vapour_barrier_pe.lambda, sd: M.vapour_barrier_pe.sd, membrane: true },
    { name: `ceiling battens ${C.batten} (air)`, d: batten, R: Math.min(M.air_unventilated.R_max, batten * M.air_unventilated.R_per_mm), lambda: M.timber.lambda, mu: 1 },
    { name: 'gypsum', d: 13, lambda: M.gypsum.lambda, mu: M.gypsum.mu },
  ];
  let layers, area;
  if (!vaulted) {
    const chord = roof.chord ?? Number(F.house_roof.truss.bottom_chord.split('x')[1]);
    const cn = roof.chordName ?? 'bottom chords';   // the ceiling joists of a one-storey tie roof (ceilingtie.js)
    layers = [{ ...base[0], name: `loose-fill above the ${cn}`, d: C.insulation_mm - chord }, { name: `${cn} 45x${chord} + loose-fill`, d: chord, lambda: M.loose_fill_wool.lambda, mu: 1, frac: 45 / (roof.trussSpacing ?? F.roof.truss_spacing_mm), lambdaFrame: M.timber.lambda }, ...base.slice(1)];
    area = roof.ceiling ?? Atemp;
  } else {
    const depth = Math.min(...[...roof.rafterDepths ?? [195]]) - 50;
    const th = h.b.cat.batts().filter((t) => t >= 70).find((t) => t <= depth) ?? 70;   // as roof.js: 70 at least between rafters
    layers = [{ name: `rafters + mineral wool ${th}`, d: th, lambda: M.mineral_wool.lambda, mu: 1, frac: 45 / F.roof.rafter_spacing_mm, lambdaFrame: M.timber.lambda }, ...base.slice(1)];
    area = Math.max(0, roof.vaulted - (roof.roofWindows ?? []).reduce((x, o) => x + o.A, 0));
    // the gables above the wall plate are heated envelope too (outside area, on the safe side), as the walls
    const walls = elements.filter((e) => e.kind === 'wall'), Aw = walls.reduce((x, e) => x + e.A, 0);
    // (the wall at a step of a storey and a half has a build-up of its own: stepwall.js)
    const steps = roof.steps ?? [], gable = roof.gable - steps.reduce((x, e) => x + e.A, 0);
    elements.push(...steps.map((e) => ({ name: e.name, kind: 'wall', A: e.A, U: e.U, detail: e.detail })));
    if (gable > 0.05 && Aw > 0) elements.push({ name: steps.some((e) => e.name === 'Gables above the wall plate') ? 'Knee wall above the wall plate' : 'Gables above the wall plate', kind: 'wall', A: gable, U: walls.reduce((x, e) => x + e.A * e.U, 0) / Aw, detail: 'heated under the sloping ceiling; U of the walls' });
  }
  const u = uValue(layers, { Rsi: S.Rsi.up, Rse: S.Rsi.up });
  // a storage loft (loft.js): the hatch is an element of its own, under the floor the loose-fill is a little thinner
  const L = !vaulted && roof.loft;
  if (L) {
    const uL = uValue([{ ...layers[0], d: L.insulation - layers[1].d }, ...layers.slice(1)], { Rsi: S.Rsi.up, Rse: S.Rsi.up });
    elements.push({ name: 'Ceiling under the storage loft floor', kind: 'roof', A: L.floor, U: uL.U, detail: `${Math.round(L.insulation)} mm loose-fill under the loft floor` });
    elements.push({ name: 'Loft hatch', kind: 'roof', A: L.hatch.A, U: L.hatch.U, detail: 'insulated airtight loft ladder hatch (product data)' });
    area = Math.max(0, area - L.floor - L.hatch.A);
  }
  // the eaves (roof.js eavesStrip): the loose-fill thins from full depth to d0 over the inside face of the eaves walls
  // under the top chords – the mean U over that strip (a lesson of the bungalow: a raised heel keeps it full)
  const E = !vaulted && roof.eavesStrip;
  if (E && E.A > 0) {
    const n = 8, us = Array.from({ length: n }, (_, i) => E.d0 + ((C.insulation_mm - E.d0) * (i + 0.5)) / n).map((d) => uValue([{ ...layers[0], d: Math.max(0, d - layers[1].d) }, ...layers.slice(1)], { Rsi: S.Rsi.up, Rse: S.Rsi.up }).U);
    elements.push({ name: 'Ceiling at the eaves (thinner loose-fill)', kind: 'roof', of: 'Ceiling under the cold attic', A: E.A, U: us.reduce((a, x) => a + x, 0) / n, detail: `${E.d0}–${C.insulation_mm} mm loose-fill over ${E.w} mm inside the eaves walls, under the ${roof.chordName === 'ceiling joists' ? 'rafters' : 'top chords'}` });
    area = Math.max(0, area - E.A);
  }
  elements.push({ name: vaulted ? 'Sloping ceiling' : 'Ceiling under the cold attic', kind: 'roof', A: area, U: u.U, detail: vaulted ? 'insulation between the rafters, ventilated above' : `${C.insulation_mm} mm loose-fill, ventilated attic` });
  buildUps.set('ceiling', { name: vaulted ? 'Sloping ceiling' : 'Ceiling under the cold attic', element: 'roof', layers, u, ventilated: true, cladding: false, up: true });
  elements.push(groundFloor(h, PH, { Atemp, perim, hi, lo, buildUps }));
}

/** Um, the monthly heating need in the reference climate and the primary energy number against the chosen energy rules. */
function energy(h, PH, { Atemp, elements, bridges, windows, site }) {
  const { b } = h, U = PH.usage, V = PH.ventilation, Cl = PH.climate, ruleId = PH.energy_rules[site.energyRules] ? site.energyRules : PH.energy_rules.default, Bb = PH.energy_rules[ruleId];
  const Aom = elements.reduce((s, e) => s + e.A, 0);
  const HT = elements.reduce((s, e) => s + e.A * e.U, 0) + bridges.reduce((s, x) => s + x.l * x.psi, 0);
  const Um = HT / Aom;
  const heatId = site.heating ?? PH.heating.default, hs = PH.heating.systems[heatId] ?? PH.heating.systems[PH.heating.default];
  const ventId = site.ventilation ?? hs.ventilation ?? 'exhaust', vs = V.systems[ventId] ?? V.systems.exhaust;
  if (hs.ventilation && hs.ventilation !== ventId) b.message('warning', `Energy: ${hs.name} works on the exhaust air; with ${vs.name.toLowerCase()} it has no heat source – choose another heating system or exhaust ventilation.`, 'energy.system');
  const q = V.min_flow * Atemp, q50 = site.q50 ?? PH.airtightness.q50_default, qInf = q50 * Aom * PH.airtightness.shield;
  const HV = RHO_C * (q * (1 - vs.recovery) + qInf);
  const internal = Bb.internal != null ? Bb.internal * Atemp : (U.household_electricity * U.household_heat_share * Atemp * 1000) / 8760 + U.persons_per_m2 * Atemp * U.person_W * (U.presence_h / 24);
  const solar = Cl.days.map((_, m) => windows.reduce((s, w) => s + w.glass * w.g * PH.openings.shading * Cl.solar[w.dir][m], 0));
  // a heated floor is warmer than the room: it loses more to the ground (physics/heating.js); not part of Um
  const under = elements.find((e) => e.kind === 'floor'), kind = heatedFloors(h)[0], FH = PH.floor_heating;
  const HF = under && kind && FH ? extraLoss(under.U, ((HT - under.A * under.U + HV) * under.A) / Atemp, outputPerK(FH, kind, 200, h.project.building.floorHeating.covering ?? 'wood')) : 0;
  if (HF) b.infoLine('Floor heating, energy', `the warm floor loses ${HF.toFixed(1)} W/K more downwards, ${((100 * HF) / (HT + HV)).toFixed(1)} % of the heat loss; counted in the energy number`);
  const balance = { H: HT + HV + HF, Ti: U.indoor_temperature, Te: Cl.temperature, days: Cl.days, internal, solar, C: U.heat_capacity * 1000 * Atemp }, need = heatingNeed(balance);
  const muni = municipalityOf(h.rules, site), fgeo = muni?.fgeo ?? 1;
  const dhw = showerHeat(h, U.hot_water * Atemp, hs.scop), fan = (vs.sfp * (q / 1000) * 8760);
  // the exhaust air limits its heat pump: the electric heater does the rest, at the temperatures of the site (exhaustpump.js)
  const pump = exhaustPump(h, hs, { q, exhaust: ventId === hs.ventilation, fgeo, dhw, balance }), scop = pump?.scop ?? hs.scop;
  // BFS 2026:9 looks at the energy at the site, BBR at the reference climate (rules/physics.yaml energy_rules)
  const local = ruleId !== 'bbr', pe = primaryEnergy({ heat: need.total * (local ? fgeo : 1), dhw, fan, scop, carrier: hs.carrier, weights: Bb.weights, Atemp });
  const Te = designTemperature(h.rules, site), design = ((HT + HV + HF) * (U.indoor_temperature - Te)) / 1000;
  const hsId = PH.heating.systems[heatId] ? heatId : PH.heating.default;
  if (!h.existing?.length && typeof b.item === 'function') {   // not in a trial run of the physics alone
    b.item(`heat_source_${hsId}`, 1, `${hs.name}: about ${design.toFixed(1)} kW at ${Te} °C (DVUT) for the house, plus hot water – the installer sizes it`);
    hotWaterTank(h, hsId);
    const Z = PH.heating.sizing;
    // the heat pumps sold in sizes get the size (energy.size), the others are held against what they give (energy.power)
    if (Z?.systems.includes(hsId)) { const kw = Z.sizes_kw.find((x) => x >= Z.share * design) ?? Z.sizes_kw.at(-1); b.message('info', `Energy: ${hs.name} of about ${kw} kW: ${Math.round(Z.share * 100)} % of the ${design.toFixed(1)} kW at ${Te} °C is ${(Z.share * design).toFixed(1)} kW, the next size the makers sell; it gives about ${Z.energy} of the heat of a year, the coldest days the rest from its electric heater (a rule of thumb of the municipal energy advisers). The installer sizes it with the hot water and the borehole or the outdoor unit.`, 'energy.size'); }
    else if (pump) pumpMessages(h, hs, pump, design, Te);
    else sourcePower(b, hsId, PH.heating.systems[hsId], design, Te);
    b.message('info', `Energy: the heat loss at the design winter temperature ${Te} °C (DVUT${Number.isFinite(site.dvut) ? ' of the plot, as entered' : muni ? ` of ${muni.name}; a plot higher up or in a hollow is colder: enter its own under Energy` : ', Stockholm: no municipality chosen'}) is about ${design.toFixed(1)} kW (${Math.round((1000 * design) / Atemp)} W/m² Atemp), without the wood stove and without hot water; ${hs.name} is priced in the budget. Its size is the installer's choice.`, 'energy.design');
  }
  const out = { Atemp, Aom, HT, HV, Um, q, q50, internal, solar, need, heatLocal: need.total * fgeo, fgeo, dhw, fan, ...pe, rules: ruleId, design, heating: hs.name, ventilation: vs.name, scop, carrier: hs.carrier, ...(pump ? { pump } : {}) };
  if (h.existing?.length && Bb.extension) return { ...out, ...extensionCheck(h, Bb.extension, elements), limit: null };
  const exempt = Bb.exempt_below != null && Atemp < Bb.exempt_below, small = Bb.small && Atemp <= Bb.small.max_atemp;
  if (exempt) {
    b.infoLine('Energy', `EP ${pe.EP.toFixed(0)} kWh/m² Atemp, Um ${Um.toFixed(3)} W/m²K; no requirement below ${Bb.exempt_below} m² Atemp (${Bb.ref}); ${hs.name}, ${vs.name}`);
    b.message('info', `Energy: ${Bb.ref} does not apply below ${Bb.exempt_below} m² Atemp (1 kap. 3 §): Um ${Um.toFixed(3)} W/m²K and ${pe.EP.toFixed(0)} kWh/m² per year are for your own information.`, 'energy.ep');
    return { ...out, limit: null, umMax: null, ref: `${Bb.ref} 1 kap. 3 §` };
  }
  const limit = small ? null : epLimit(Bb.ep_limits, Atemp, fgeo), umMax = small ? Bb.small.um_max : Bb.um_max[(h.levels ?? [h]).length > 1 ? 'more' : 'one'];
  const ref = small ? Bb.small.ref : Bb.ref;
  // (more decimals only where a value just over its limit would read as equal to it)
  const dE = limit == null ? 0 : digitsOver(pe.EP, limit, 0), lim = limit == null ? '' : limit.toFixed(dE), EP = pe.EP.toFixed(dE), UmT = Um.toFixed(digitsOver(Um, umMax, 3));
  b.infoLine('Energy', `EP ${EP} kWh/m² Atemp (${limit == null ? `no limit, Atemp ≤ ${Bb.small.max_atemp} m²` : `≤ ${lim}, ${Bb.ref}`}), Um ${UmT} W/m²K (≤ ${umMax}); ${hs.name}, ${vs.name}`);
  if (Um > umMax) b.message('warning', `Energy: Um ${UmT} W/m²K is above ${umMax} (${ref}) – more insulation, better windows or fewer thermal bridges.`, 'energy.um');
  else b.message('info', `Energy: Um ${Um.toFixed(3)} W/m²K, checked against ≤ ${umMax} (${ref}).`, 'energy.um');
  const where = local ? `at the site (Fgeo ${fgeo}${muni ? '' : ', no municipality chosen'})` : `in the reference climate (${Cl.name})`;
  if (limit == null) b.message('info', `Energy: primary energy number ${pe.EP.toFixed(0)} kWh/m² Atemp per year; a dwelling of at most ${Bb.small.max_atemp} m² Atemp has no EP requirement, only Um (${ref}).`, 'energy.ep');
  else if (pe.EP > limit) b.message('warning', `Energy: primary energy number ${EP} kWh/m² Atemp per year is above ${lim} (${ref}, Atemp ${Atemp.toFixed(0)} m²) – ${(pe.EP - limit).toFixed(dE)} too much; ${pump ? 'a ground source heat pump' : 'a heat pump'}, FTX or a better envelope.`, 'energy.ep');
  else b.message('info', `Energy: primary energy number ${pe.EP.toFixed(0)} kWh/m² Atemp per year, checked against ≤ ${lim} (${ref}, Atemp ${Atemp.toFixed(0)} m²), monthly method ${where}.`, 'energy.ep');
  const W = Bb.power, power = W ? W.base + W.geo * fgeo * Math.max(1, W.atemp / Atemp) : null;
  if (power != null) b.message('info', `Energy: not checked here – the electric power for heating and hot water at the design winter temperature, at most ${power.toFixed(1)} W/m² Atemp (${(power * Atemp / 1000).toFixed(1)} kW; ${ref} tabell 5). The energy calculation for the permit shows it with the data of the heat pump.`, 'energy.power');
  return { ...out, umMax, ref, limit, power };
}

/** Moisture checks of every exterior build-up and the ceiling. */
function moisture(h, PH, buildUps) {
  const { b } = h, Mo = PH.moisture, Cl = PH.climate, U = PH.usage, S = PH.surface;
  const Te = Cl.temperature[Cl.design_month];
  b.message('info', `Moisture: the app looks for condensation in the walls, floors and ceilings in January, and at where the vapour barrier lies. It does not check mould over the year: a material without a documented limit may not get damper than ${Mo.rh_limit} % relative humidity (BFS 2024:8 7 kap. 1 §). A moisture safety design (fuktsäkerhetsprojektering) belongs to the project; ask who makes it.`, 'moisture.scope');
  if (buildUps.has('ceilingCold') || (buildUps.has('ceiling') && buildUps.get('ceiling').name === 'Ceiling under the cold attic')) b.message('info', 'Moisture: a cold attic over thick insulation is cold and damp in winter, and mould can grow under the roof boarding when warm air leaks in from below. Test the airtightness before the loose-fill goes in, take an airtight loft hatch, keep the eaves vents open and the house at a slight underpressure, and look in the attic after the first winter (practice).', 'moisture.attic');
  if (h.foundation?.kind === 'crawl' && !h.foundation.basement) b.message('info', 'Moisture: a ventilated crawl space is dampest in summer, when warm outdoor air cools down in it; the check in January does not show that. Plan a dehumidifier with a drain and an alarm, keep wood and rubbish out, and look in it every year (practice).', 'moisture.crawl');
  for (const bu of buildUps.values()) {
    const L = bu.layers, k = L.findIndex((l) => l.membrane);
    const Rsi = bu.up ? S.Rsi.up : bu.down ? S.Rsi.down : S.Rsi.wall;
    if (bu.element === 'wall' && bu.cladding && !bu.ventilated) b.message('warning', `Moisture: ${bu.name} has cladding without a ventilated cavity behind it (Svenskt Trä, AMA Hus) – add battens.`, 'moisture.cavity');
    if (k < 0) { b.message('warning', `Moisture: ${bu.name} has no vapour barrier on the warm side (BFS 2024:8 7 kap.).`, 'moisture.barrier'); continue; }
    const warm = warmSide(L, k);
    bu.warm = warm;
    if (warm > Mo.warm_third) b.message('warning', `Moisture: in ${bu.name} ${(warm * 100).toFixed(digitsOver(warm * 100, Mo.warm_third * 100, 0))} % of the thermal resistance lies on the warm side of the vapour barrier; at most a third (Svenskt Trä, ByggaF).`, 'moisture.barrier');
    // the outside of the insulation must be far more vapour open than the inside
    const ins = L.findIndex((l) => l.frac > 0 || l.insulation);
    const sdOf = (xs) => xs.reduce((s, l) => s + (l.sd ?? ((l.mu ?? 1) * l.d) / 1000), 0);
    const sdOut = sdOf(L.slice(0, Math.max(0, ins))), sdIn = sdOf(L.slice(k));
    bu.sd = { out: sdOut, in: sdIn };
    if (sdOut > 0 && sdIn < Mo.outside_open * sdOut) b.message('warning', `Moisture: in ${bu.name} the outside (sd ${sdOut.toFixed(2)} m) is not open enough against the inside (sd ${sdIn.toFixed(1)} m): at least ${Mo.outside_open} × (practice, Svenskt Trä).`, 'moisture.outside');
    const g = glaser(L, { Ti: U.indoor_temperature, Te, RHe: Cl.outdoor_rh, supplement: U.moisture_supplement, Rsi, Rse: Rsi });
    bu.glaser = g;
    if (g.condensation) b.message('warning', `Moisture: in ${bu.name} vapour condenses at the ${g.worst.at} in January (Glaser, SS-EN ISO 13788; ${U.moisture_supplement} g/m³ moisture supplement).`, 'moisture.condensation');
  }
}

/** The hot water tank: its size by the people the bedrooms sleep and a bathtub, against what the heat source holds. @param {any} h @param {string} hsId */
function hotWaterTank(h, hsId) {
  const T = h.rules.physics.heating.hot_water_tank; if (!T) return;
  const { rooms, people } = peopleOf(h.project), tub = rooms.some((r) => /tub|both/.test(r.bath ?? '')), need = people * T.per_person_l + (tub ? T.tub_l : 0), has = T.built_in_l[hsId];
  if (has == null) { h.b.infoLine('Hot water', `${people} people${tub ? ' and a bathtub' : ''}; the substation heats the water as it runs, no tank`); return; }
  h.b.infoLine('Hot water', `a peak of about ${need} l at 60 °C for ${people} people${tub ? ' and a bathtub' : ''}; the ${hsId === 'direct_electric' ? 'water heater' : 'heat source'} holds ${has} l; it stands in the room with the heat source, beside its floor drain (Säker Vatten)`);
  if (need > has) h.b.message('info', `Hot water: ${people} people${tub ? ' and a bathtub' : ''} draw about ${need} l at 60 °C at a peak, more than the ${has} l the tank of the heat source usually holds – a model with a larger tank or an extra water heater (ask the installer).`, 'energy.hotWater');
}
