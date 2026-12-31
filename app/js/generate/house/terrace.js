// A timber terrace (*altan*) on the ground in front of an outer wall (wall.terrace: its depth, terraceFrom and terraceTo
// along the wall; rules house.terrace): decking on joists in hangers between beams on concrete piers. It stands free of
// the house, so nothing goes through the facade. And the canopy (*skärmtak*) over a door (opening.canopy), a bought unit
// held against the snow that drifts and slides from the roof above it.
import { screens } from './screens.js';
import { ROLE } from '../../core/roles.js';
import { axes } from '../../core/builder.js';
import { sizeMember } from '../../structure/members.js';
import { drift } from '../../structure/loads.js';
import { splitAt } from './frame.js';
import { sourceOf } from './fire.js';
import { pierPad, GROUND } from './piers.js';
import { groundNear, pierOnSlope } from './slope.js';

const TREATED = ['treated'], groundOf = (h) => h.foundation?.zGround ?? -h.rules.framing.house.floor_above_ground_mm;

/** The frame of a wall outside: u along it, d out from its facade, z from the ground floor. */
export function outside(h, w) {
  const face = Math.min(...w.layers.map((l) => l.p)), at = (u, d) => [0, 1].map((k) => w.a[k] + w.u[k] * u + w.v[k] * (face - d));
  return { face, at, A: axes(h.b, { o: [...at(0, 0), 0], u: [w.u[0], w.u[1], 0], v: [-w.v[0], -w.v[1], 0] }) };
}

/** From where to where along the wall: measured from its first point as drawn, which may be the other end here. */
function along(h, w) {
  const p = h.project.building.walls.find((x) => x.id === w.id), L = w.len, back = Math.hypot(p.a[0] - w.a[0], p.a[1] - w.a[1]) > L / 2;
  const a = Math.max(0, w.terraceFrom ?? 0), c = Math.min(L, w.terraceTo ?? L);
  const [u0, u1] = back ? [L - c, L - a] : [a, c];
  // in an inner corner of the plan: clear of the facade of the other wall
  const inner = (u) => { const e = [0, 1].map((k) => w.a[k] + w.u[k] * u), n = h.walls.find((x) => x.exterior && x !== w && [x.a, x.b].some((q) => Math.hypot(q[0] - e[0], q[1] - e[1]) < 5)); if (!n) return 0;
    const far = Math.hypot(n.a[0] - e[0], n.a[1] - e[1]) > 5 ? n.a : n.b, out = -((far[0] - e[0]) * w.v[0] + (far[1] - e[1]) * w.v[1]); return out > 100 ? h.rules.framing.house.terrace.from_wall_mm - Math.min(...n.layers.map((l) => l.p)) : 0; };
  return [Math.max(u0, inner(0)), Math.min(u1, L - inner(L))];
}

/** Treated timber is sold graded C24 from 145 up; what is thinner is not graded: taken as C14. */
const gradeOf = (d) => (d >= 145 ? 'C24' : 'C14');

/** Beams, joists and piers of the fewest piers, then the least timber, that pass. */
function sizeFrame(h, T, { len, first, last, room }) {
  const { rules, loads, b: { cat } } = h, S = rules.structure, sk = loads.snow.sk, q = Math.max(T.live_kn_m2, S.snow.mu1_held * sk);
  const common = { S, cat, snow: loads.snow, serviceClass: 3, safetyClass: loads.safetyClass, duration: S.imposed.floor.duration, psi2: S.imposed.floor.psi2, limit: S.deflection.joist, bearing: 45, held: T.joist_spacing_mm };
  const one = (d, plies) => ({ kind: 'solid', width: 45 * plies, depth: d, section: `45x${d}`, groups: TREATED, cls: gradeOf(d), ...(plies > 1 ? { plies } : {}) }), out = [];
  for (const d of T.depths_mm.filter((x) => x <= room)) for (let n = 1; n <= 6; n++) {
    const L = (last - first) / n, joist = sizeMember({ ...common, candidates: [one(d, 1)], L, load: { g: T.dead_kn_m2, q, width: T.joist_spacing_mm }, support: 'the hanger' });
    if (!joist.ok) continue;
    // the outer beams carry their half bay and what the decking stands out over them; the inner ones a whole bay
    const width = Math.max(n > 1 ? L : 0, L / 2 + first);
    for (const spMax of T.pier_spacings_mm) {
      const m = Math.max(1, Math.ceil((len - 300) / spMax)), sp = (len - 300) / m, beam = sizeMember({ ...common, candidates: [one(d, 2)], L: sp, load: { g: T.dead_kn_m2, q, width }, bearing: 90, support: 'the pier' });
      if (!beam.ok) continue;
      out.push({ d, n, L, m, sp, joist, beam, q, piers: (n + 1) * (m + 1) });
      break;
    }
    break;
  }
  return out.sort((a, b) => a.piers - b.piers || a.d - b.d)[0];
}

/** The highest and the lowest ground under a terrace. */
function groundUnder(h, w, us, depth) {
  if (!h.terrain) { const z = groundOf(h); return { min: z, max: z }; }
  const { at } = outside(h, w), z = Array.from({ length: 11 }, (_, i) => us[0] + ((us[1] - us[0]) * i) / 10).flatMap((u) => [100, depth / 2, depth].map((d) => Math.round(groundNear(h, at(u, d)))));
  return { min: Math.min(...z), max: Math.max(...z) };
}

/** Whether two rectangles in plan overlap (their walls square to each other or along each other). */
const box = (o) => [0, 1].map((k) => [Math.min(...o.map((p) => p[k])), Math.max(...o.map((p) => p[k]))]);
const meet = (p, q) => { const [a, c] = [box(p), box(q)]; return [0, 1].every((k) => a[k][0] < c[k][1] - 1 && a[k][1] > c[k][0] + 1); };

/** @param {any} h the ground storey, after its walls and foundation @param {any} w an outer wall with a terrace @param {any[]} others the terraces made before */
function terrace(h, w, others) {
  const { b, rules } = h, T = rules.framing.house.terrace, depth = w.terrace, name = `Terrace at wall ${w.id}`;
  const [u0, u1] = along(h, w), len = u1 - u0, zD = -T.below_floor_mm, zJ = zD - 28, under = groundUnder(h, w, [u0, u1], depth), zG = under.max, room = zJ - zG - T.air_mm;
  const no = (/** @type {string} */ text) => { b.message('error', text, 'terrace'); return null; };
  if (!(len >= 1000) || !(depth >= 1000) || depth > T.max_depth_mm) return no(`${name}: ${Math.round(len)} × ${depth} mm – make it at least 1000 × 1000 mm and at most ${T.max_depth_mm} mm deep.`);
  const first = T.first_beam_mm, last = depth - 45, F = room >= T.depths_mm[0] && sizeFrame(h, T, { len, first, last, room });
  if (!F) return no(`${name}: the floor is ${Math.round(-zG)} mm above the ground; the decking, joists of ${T.depths_mm[0]} mm and ${T.air_mm} mm of air under them need ${T.below_floor_mm + 28 + T.depths_mm[0] + T.air_mm} mm or more – a higher foundation, or paving on the ground.`);
  const { A, at } = outside(h, w), hit = others.find((o) => meet(o.outline, [at(u0, 0), at(u1, depth)]));
  if (hit) return no(`${name}: it lies over the terrace at wall ${hit.wall} – let one of them start past the other (from and to along the wall).`);
  const { d, n, L, sp, m } = F, zB = zJ - d, was = b.fastenerMaterial, timber = (o) => b.part({ groups: TREATED, ...o });
  b.fastenerMaterial = 'hot_dip_galvanised';
  b.begin(name, 'free of the house, on piers');
  // the beams along the wall, two planks screwed together, joined over the piers with the joints apart
  const beams = Array.from({ length: n + 1 }, (_, i) => first + i * L), piersAt = Array.from({ length: m + 1 }, (_, i) => u0 + 150 + i * sp), stock = (g, x) => b.cat.maxLengthOf(g, x) - 2 * b.cat.endTrim, maxL = stock('treated', `45x${d}`);
  // (every other pier for each plank, where the pieces then stay within the stock)
  const over = piersAt.slice(1, -1), pieces = [0, 1].map((k) => { const x = splitAt(u0, u1, maxL, over.filter((_, i) => i % 2 === k)); return x.every(([p, q]) => q - p <= maxL) ? x : splitAt(u0, u1, maxL, over); });
  for (const c of beams) for (const k of [0, 1]) for (const [p, q] of pieces[k]) {
    timber({ name: 'Terrace beam', role: ROLE.terraceBeam, section: `45x${d}`, poly: [A.p(p, c - 45 + 45 * k, zB), A.p(q, c - 45 + 45 * k, zB), A.p(q, c - 45 + 45 * k, zJ), A.p(p, c - 45 + 45 * k, zJ)], n: A.d(0, 1, 0), axis: A.d(1, 0, 0), origin: 'rule:terrace.beam' });
    if (k) for (let u = p + 100; u < q - 50; u += 600) for (const z of [zB + 35, zJ - 35]) b.screw({ pos: A.p(u, c + 45, z), dir: A.d(0, -1, 0), through: 45, receive: 45, penetration: 35, type: 'structural_screw_6', label: 'terrace beam – its second plank' });
  }
  // the joists between them in hangers; the first and the last at the ends of the beams
  const nj = Math.max(1, Math.ceil((len - 45) / T.joist_spacing_mm)), us = Array.from({ length: nj + 1 }, (_, i) => u0 + ((len - 45) * i) / nj);
  for (let i = 0; i < n; i++) for (const u of us) {
    const p = beams[i] + 45, q = beams[i + 1] - 45;
    timber({ name: 'Terrace joist', role: ROLE.terraceJoist, section: `45x${d}`, poly: [A.p(u, p, zB), A.p(u, q, zB), A.p(u, q, zJ), A.p(u, p, zJ)], n: A.d(1, 0, 0), axis: A.d(0, 1, 0), origin: 'rule:terrace.joist' });
    for (const [c, s] of [[p, 1], [q, -1]]) b.hardware({ id: 'joist_hanger_45', pos: A.p(u + 22.5, c + s * 1.5, zB + d / 2), n: A.d(0, s, 0), axis: A.d(0, 0, 1), size: [d - 20, 75, 3], label: 'joist hanger', note: 'joists of the terrace' });
  }
  // the decking along the wall, joined over the joists, two screws at every joist
  const step = 120 + T.gap_mm, rows = Math.floor((depth - T.from_wall_mm + T.gap_mm) / step), start = depth - rows * step + T.gap_mm, mids = us.slice(1, -1).map((u) => u + 22.5), maxB = stock('decking', '28x120');
  for (let r = 0; r < rows; r++) {
    const c = start + r * step;
    for (const [p, q] of splitAt(u0, u1, maxB, mids.filter((_, i) => i % 2 === r % 2 || mids.length < 4))) {
      timber({ name: 'Decking board', role: ROLE.terraceBoard, section: '28x120', groups: ['decking'], poly: [A.p(p, c, zJ), A.p(q, c, zJ), A.p(q, c + 120, zJ), A.p(p, c + 120, zJ)], n: [0, 0, 1], axis: A.d(1, 0, 0), origin: 'rule:terrace.board' });
      // into the joist, or into the beam where the board lies over one; at a joint into the half of the joist under this board
      for (const u of us.filter((x) => x + 22.5 >= p - 1 && x + 22.5 <= q + 1)) for (const x of [c + 25, c + 95]) {
        const beam = beams.find((y) => Math.abs(x - y) < 57), at = beam == null ? x : Math.max(beam - 33, Math.min(beam + 33, x));
        if (at < beams[0] - 33 || at > beams[n] + 33) continue;
        b.screw({ pos: A.p(Math.max(p + 12, Math.min(q - 12, u + 22.5)), at, zD), dir: [0, 0, -1], through: 28, receive: d, penetration: 42, type: 'deck_screw', label: 'decking – joist' });
      }
    }
  }
  // piers on pads under the beams
  const gd = rules.structure.safety.gamma_d[h.loads.safetyClass] ?? 1, width = Math.max(n > 1 ? L : 0, L / 2 + first), N = (gd * (1.2 * (T.dead_kn_m2 + 0.15) + 1.5 * F.q) * width * sp) / 1e6, below = rules.framing.house.crawl.footing_below_ground_mm, pad = pierPad({ ...h, cellar: null }, N, zB - (under.min - below));   // outside: no floor of a basement over it
  const zG0 = h.terrain ? -below : zG - below, sq = (u, c, k, z) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => A.p(u + x * k, c + y * k, z)), count = beams.length * piersAt.length;
  if (h.terrain) pierOnSlope(h, N, zB - (under.min - h.rules.framing.house.crawl.footing_below_ground_mm), `under the terrace at wall ${w.id}`);
  for (const c of beams) for (const u of piersAt) {
    const zP = zG0 + (h.terrain ? Math.round(groundNear(h, at(u, c))) : 0);
    b.shape({ name: 'Pad under a pier', role: ROLE.footing, poly: sq(u, c, pad.B / 2, zP - pad.t), n: [0, 0, 1], axis: A.d(1, 0, 0), t: pad.t, colour: '#bdbdbd', layer: 'floor' });
    b.shape({ name: 'Concrete pier', role: ROLE.pier, poly: sq(u, c, 100, zP), n: [0, 0, 1], axis: A.d(1, 0, 0), t: zB - zP, colour: '#a8a8a8', layer: 'floor' });
    b.hardware({ id: 'pier_bracket', pos: A.p(u, c, zB - 3), n: [0, 0, 1], axis: A.d(0, 1, 0), size: [100, 150, 3], label: 'pier bracket', note: 'beams of the terrace' });
  }
  b.item('concrete_pier', count, 'under the terrace');
  b.quantity('concrete_c25', count * (pad.B / 1000) ** 2 * (pad.t / 1000), `pads ${pad.B} × ${pad.B} × ${pad.t} under the terrace`);
  b.end(); b.fastenerMaterial = was;
  b.strengthResult('beam', `${name}: joists`, F.joist, `45 × ${d} ${gradeOf(d)} treated c/c ${Math.round((len - 45) / nj)}, span ${Math.round(L)} mm`, { code: 'strength.terrace' });
  b.strengthResult('beam', `${name}: beams`, F.beam, `2 × 45 × ${d} ${gradeOf(d)} treated, piers c/c ${Math.round(sp)} mm`, { code: 'strength.terrace' });
  b.strengthResult('foundation', `${name}: pads`, pad, `${pad.B} × ${pad.B} × ${pad.t} mm, ${pad.load.toFixed(1)} kN with the weight of the pier`, GROUND);
  const high = zD - under.min;
  b.step(`Terrace at wall ${w.id}: ${count} piers on pads, the beams, the joists in hangers, the decking with ${T.gap_mm} mm between the boards; it stands ${T.from_wall_mm} mm or more free of the facade.`);
  b.message('info', `${name}: ${(len / 1000).toFixed(1)} × ${(depth / 1000).toFixed(1)} m on ${count} piers, calculated with ${F.q.toFixed(1)} kN/m² (balconies of dwellings ${T.live_kn_m2}, BFS 2024:6 tabell 4:1, or the snow). The decking lies ${T.below_floor_mm} mm under the floor inside and ${Math.round(high)} mm above the ground${high > T.step_mm ? '; make a step down to the ground along it' : ''}. Ask the municipality whether it needs a permit.`, 'terrace');
  if (h.cellar) b.message('info', `${name}: its first piers stand beside the basement, in the fill of the pit. The fill settles there and their load presses on the wall, which is not in its calculation: let them stand on the ground that was not dug, on longer piers from the bottom of the pit, or let the engineer decide.`, 'terrace.basement');
  if (high > T.railing_mm) b.message('warning', `${name}: ${Math.round(high)} mm above the ground – protection against falls is needed where a fall can hurt (BFS 2024:9 10–11 §§; ${T.railing_mm} mm is the usual limit in practice). The railing is not generated: plan one of 1.1 m, openings of at most 100 mm.`, 'terrace.railing');
  return { wall: w.id, len, depth, joist: d, beams, us: us.map((u) => u - u0), piers: piersAt.map((u) => u - u0), pad: [pad.B, pad.t], deep: below + pad.t, start, boards: rows, below: T.below_floor_mm, outline: [at(u0, start), at(u1, start), at(u1, depth), at(u0, depth)], height: high };
}

/** The canopy over an outer door. @param {any} h @param {any} w its wall @param {any} o the opening */
function canopy(h, w, o) {
  const { b, rules } = h, C = rules.framing.house.canopy, S = rules.structure, { A } = outside(h, w), width = o.u1 - o.u0;
  const kit = C.kits.find((k) => k.width_mm >= width + C.beside_mm * 2) ?? C.kits.at(-1), mid = (o.u0 + o.u1) / 2, z = o.z1 + C.above_door_mm;
  if (kit.width_mm < width) b.message('warning', `Canopy over ${o.id}: the widest of the catalogue is ${kit.width_mm} mm, the door ${Math.round(width)} mm; it covers the middle.`, 'canopy');
  const slope = 0.12, n = [0, slope, 1].map((x) => x / Math.hypot(1, slope)), P = (u, d) => A.p(u, d, z + 120 - d * slope);
  b.shape({ name: 'Canopy (skärmtak)', role: ROLE.canopy, poly: [P(mid - kit.width_mm / 2, 0), P(mid + kit.width_mm / 2, 0), P(mid + kit.width_mm / 2, kit.depth_mm), P(mid - kit.width_mm / 2, kit.depth_mm)], n: A.d(...n), axis: A.d(1, 0, 0), t: 20, colour: '#5b6166', layer: 'cladding', kg: 25 });
  for (const s of [-1, 1]) {
    const u = mid + s * (kit.width_mm / 2 - 60) - 15;
    b.shape({ name: 'Canopy (skärmtak): bracket', role: ROLE.canopy, poly: [A.p(u, 0, z - 130), P(u, 0), P(u, kit.depth_mm - 80)], n: A.d(1, 0, 0), axis: A.d(0, 1, 0), t: 30, colour: '#5b6166', layer: 'cladding', kg: 3 });
  }
  b.item(kit.id, 1, `over the door ${o.id}`);
  // the snow on it: drifted against the facade, and slid from a roof that falls to this side
  const roofB = h.project.building.roof, falls = roofB.shape === 'hip' || Math.abs(w.v[(roofB.ridge ?? 'x') === 'x' ? 1 : 0]) > 0.7, top = h.levels.at(-1).z + h.levels.at(-1).H, step = Math.max(0, top - z) / 1000;
  const slides = falls && roofB.pitch > 15, dr = drift(S, { sk: h.loads.snow.sk, h: step, b1: Math.max(...h.strips.map((s) => s.c1 - s.c0)) / 1000, b2: kit.depth_mm / 1000, slides }), s = dr?.s ?? S.snow.mu1_held * h.loads.snow.sk;
  const ov = falls ? roofB.overhang ?? 0 : 0, under = h.levels.length === 1 && ov >= kit.depth_mm;
  if (under) b.message('info', `Canopy over ${o.id}: the eaves stand out ${ov} mm and cover the door already.`, 'canopy');
  else if (s > kit.snow_kn_m2) b.message('warning', `Canopy over ${o.id}: ${kit.width_mm} × ${kit.depth_mm} mm, made for ${kit.snow_kn_m2} kN/m² of snow; here up to ${s.toFixed(1)} kN/m² where it drifts against the facade and slides from the roof (EN 1991-1-3 5.3.6) – choose a stronger one, a snow guard on the roof above it, or clear the snow; ask the maker.`, 'canopy');
  else b.message('info', `Canopy over ${o.id}: ${kit.width_mm} × ${kit.depth_mm} mm, made for ${kit.snow_kn_m2} kN/m² of snow, with at most ${s.toFixed(1)} kN/m² here (EN 1991-1-3 5.3.6).`, 'canopy');
  b.message('info', `Canopy over ${o.id}: its brackets need timber behind them – put a noggin or a stud at ${Math.round(z)} mm above the floor on both sides of the door before the wind barrier goes on.`, 'canopy.fixing');
}

/** The terraces, canopies and external screens the user asked for. @param {any} h the ground storey */
export function outdoors(h) {
  const terraces = [];
  for (const w of h.walls.filter((x) => x.exterior && !x.existing)) {
    if (w.terrace > 0) { const t = terrace(h, w, terraces); if (t) terraces.push(t); }
    for (const o of h.levels[0].openings.get(w.id) ?? []) if (o.kind === 'door' && sourceOf(h.project, o.id)?.canopy) canopy(h, w, o);
  }
  h.screens = screens(h, outside);
  return terraces;
}
