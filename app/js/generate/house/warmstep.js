// The end of an insulated storage attic (warmattic.js) at the step to the next roof strip, whose attic stays cold: an
// insulated partition from the floor up to the ceiling under the collars. Its studs, 45 × 95 on edge, lap on the inner
// faces of the end rafters and, in the middle, of their collar tie, and hang from them (two screws each); the foot stands
// free of the floor and is only held sideways by a batten on the end joist, so that the roof does not come down on that joist
// (practice). Inside the same cross battens as in a gable (warmframe.js), outside a wind barrier foil against the cold attic.
import { endClear, stripRoof, underside } from './roofplan.js';
import { partitionPlaces } from './warmframe.js';
import { result } from './bracing.js';
import { collarFrame } from './collar.js';
import { warmBuildUp } from './warmbuildup.js';
import { ROLE } from '../../core/roles.js';
import { clsOf } from '../common.js';

/** From the end of the strip to the inside of the studs of its gable (or of the partition at a step); 0 where the attic runs on into that beside it. */
export const studInside = (s, e) => (s.ends[e]?.bare ? 0 : (s.ends[e] ? endClear(s, e) + 45 : 0) + 95);

/** The strip next to s at end e and its roof. */
const beside = (h, R, s, e) => { const nb = h.allStrips.find((x) => x.id === s.ends[e].strip); return { nb, Rn: stripRoof(R, nb) }; };

/**
 * The doorway in the partition between two insulated attics (roof.js atticsJoin), as wide as the rule and as high as
 * the lower of the two ceilings leaves, under the ridge of the narrower strip: { c0, c1, z0, z1 } in the frame of the strip,
 * or null where it finds no room.
 */
export function doorway(h, R, s, e) {
  const { nb, Rn } = beside(h, R, s, e), two = [[s, R], [nb, Rn]], z0 = h.H + R.HR.loft.floor_mm, w = R.HR.warm_attic.doorway_mm;
  const zu = (x, Rx) => (c) => underside(x, h.H, R.tan)(c) + Rx.lift, z1 = Math.min(z0 + 2000, ...two.map(([x, Rx]) => zu(x, Rx)(x.c0) + Rx.collar.zu - 41 - 92));
  const need = z1 + 50 + (R.HR.warm_attic.cross_batten_depths.at(-1) + 13) / R.ca, side = two.map(([x, Rx]) => Math.max(0, need - zu(x, Rx)(x.c0)) / R.tan);
  const lo = Math.max(...two.map(([x], i) => x.c0 + side[i])) + 50, hi = Math.min(...two.map(([x], i) => x.c1 - side[i])) - 50;
  if (hi - lo < w || z1 - z0 < 1500) return null;
  const n = nb.c1 - nb.c0 < s.c1 - s.c0 ? nb : s, c = Math.min(hi - w / 2, Math.max(lo + w / 2, (n.c0 + n.c1) / 2));
  return { c0: c - w / 2, c1: c + w / 2, z0, z1, door: true, o: { id: 'doorway' } };
}

/** The part of the section of an insulated attic (from the joists up to the ceiling under the collars) that lies in that of the one beside it (m²). */
export function shared(h, R, s, e) {
  const { nb, Rn } = beside(h, R, s, e), top = (x, Rx) => {
    // (as the gables are counted in warmattic.js: along the slope up to where its lining meets the ceiling under the collars)
    const u = underside(x, h.H, R.tan)(x.c0) + Rx.lift, z = u + Rx.collar.zu - 41, run = Math.min((x.c1 - x.c0) / 2, (z + (warmBuildUp(h, Rx).D2 + 13) / R.ca - u) / R.tan);
    return (c) => u + (z - u) * Math.min(1, Math.min(c - x.c0, x.c1 - c) / run);
  };
  const [p, q] = [top(s, R), top(nb, Rn)], c0 = Math.max(s.c0, nb.c0), n = 400, dc = (Math.min(s.c1, nb.c1) - c0) / n;
  return Array.from({ length: n }, (_, i) => Math.min(p(c0 + (i + 0.5) * dc), q(c0 + (i + 0.5) * dc)) - h.H).reduce((t, z) => t + Math.max(0, z) * dc, 0) / 1e6;
}

/** The partitions of strip s. @param {any} h top storey, H the top of the joists @param {any} R roof of this strip @param {any} s @param {number} zc underside of the collar ceiling */
export function stepPartitions(h, R, s, zc) {
  for (const e of [0, 1]) if (s.ends[e]?.strip != null && !s.ends[e].bare) {
    const d = s.ends[e].through ? doorway(h, R, s, e) : null;
    if (s.ends[e].through && !d) h.b.message('error', `Storage attic: no room for a doorway of ${R.HR.warm_attic.doorway_mm} mm between the insulated attics of roof strips ${s.id + 1} and ${s.ends[e].strip + 1} – a steeper roof, or the insulated attic over one strip only.`, 'roof.loft');
    partition(h, R, s, e, zc, d);
  }
}

function partition(h, R, s, e, zc, door) {
  const { b } = h, A = R.A, C = R.collar, fl = R.tieInfo.fl, hr = R.tieInfo.rafter.depth, dir = e ? -1 : 1, x0 = endClear(s, e), at = (x) => (e ? s.a1 - x : s.a0 + x);
  const zU = (c) => underside(s, h.H, R.tan)(c) + R.lift, zb = zU(s.c0) + C.zu, zt = zb + C.depth, low = (c) => Math.min(zU(c - 22.5), zU(c + 22.5));
  const joist = fl.joists[e ? fl.joists.length - 1 : 0], z0 = h.H + (joist.loft ? R.HR.loft.floor_mm : 0), o = { groups: ['structural'], origin: 'rule:roof.warmStep' }, n = s.ends[e].strip + 1, through = s.ends[e].through;
  b.begin(`Partition of the storage attic at roof strip ${n}`, through ? 'studs 45 × 95 c/c 600 on the inner faces of the end rafters and their collar tie, a doorway to the insulated attic beside it; mineral wool and wind barrier foil above and beside that attic' : 'studs 45 × 95 c/c 600 on the inner faces of the end rafters and their collar tie, mineral wool between them, wind barrier foil towards the cold attic');
  // the batten that holds the feet, on the end joist under the end rafters
  const L = R.HR.ceiling_tie, from = Math.max(R.lift ? L.block_inside_mm + 10 : 0, (z0 + 55 - zU(s.c0)) / R.tan), c0 = s.c0 + from, c1 = s.c1 - from, max = b.cat.maxLengthOf('structural', '45x45') - 2 * b.cat.endTrim - b.cat.kerf;
  const feet = (door ? [[c0, door.c0], [door.c1, c1]] : [[c0, c1]]).flatMap(([p, q]) => { const k = Math.ceil((q - p) / max); return Array.from({ length: k }, (_, i) => [p + ((q - p) * i) / k, p + ((q - p) * (i + 1)) / k]); });
  for (const [i, [p, q]] of feet.entries()) {
    A.box('Foot batten of the attic partition', '45x45', [Math.min(at(x0), at(x0 + 45)), p, z0], [Math.max(at(x0), at(x0 + 45)), q, z0 + 45], { ...o, role: ROLE.batten, element: `attic/step/${s.id}/${e}/foot/${i}`, note: 'on the end joist, holds the feet of the studs sideways' });
    for (let c = p + 100; c < q; c += Math.min(600, q - p - 200)) A.screw([at(x0 + 22.5), c, z0 + 45], [0, 0, -1], { through: 45 + z0 - h.H, receive: fl.depth, penetration: 45, type: 'structural_screw_6', label: 'foot batten – end joist (through the floor)' });
  }
  const f = x0 + 45, made = [];
  // over the doorway a header between its trimmers, and a short stud on it up to the collar tie
  if (door) {
    A.box('Header of the doorway in the attic partition', '45x95', [Math.min(at(f), at(f + 95)), door.c0, door.z1], [Math.max(at(f), at(f + 95)), door.c1, door.z1 + 45], { ...o, role: ROLE.header, element: `attic/step/${s.id}/${e}/header`, note: 'flat between the trimmers of the doorway' });
    for (const [c, d] of [[door.c0 - 45, 1], [door.c1 + 45, -1]]) for (const x of [f + 25, f + 70]) A.screw([at(x), c, door.z1 + 22.5], [0, d, 0], { through: 45, receive: 200, penetration: 60, type: 'structural_screw_6', label: 'trimmer – header of the doorway' });
  }
  for (const c of [...partitionPlaces(s, door), ...(door ? [(door.c0 + door.c1) / 2] : [])]) {
    const over = door && c > door.c0 && c < door.c1;
    if (c < c0 + 25 || c > c1 - 25) continue;
    // on the rafter where the lap under the collar is long enough, else on the collar, notched round it
    const onRafter = zb - low(c) >= 110, foot = over ? door.z1 + 45 : z0 + 10, top = onRafter ? Math.min(zb - 5, low(c) + (hr - 60) / R.ca) : Math.min(zt, low(c) + hr / R.ca - 10);
    if (top - foot < (over ? 60 : 250)) continue;
    const pts = (x1, x2, z1, z2) => [[x1, z1], [x2, z1], [x2, z2], [x1, z2]].map(([x, z]) => [at(x), c - 22.5, z]), opt = { ...o, role: ROLE.gableStud, element: `attic/step/${s.id}/${e}/${Math.round(c)}`, length: top - foot };
    const whole = A.part('Stud of the attic partition', '45x95', pts(f, f + 95, foot, onRafter ? top : zb - 2), [0, 1, 0], [0, 0, 1], { ...opt, note: `hangs from the ${onRafter ? 'end rafter' : 'collar tie, notched 45 round it'}, ${over ? 'its foot on the header of the doorway' : 'its foot 10 mm clear of the floor'}` });
    // beside the collar the stud runs on, 50 deep: a piece of the same board
    if (!onRafter) A.part('Stud of the attic partition', '45x95', pts(f + 45, f + 95, zb - 2, top), [0, 1, 0], [0, 0, 1], { ...opt, of: whole, element: `${opt.element}/tongue` });
    const zs = onRafter ? [0.25, 0.75].map((x) => Math.max(zU(c) + 20, low(c)) + x * (top - low(c) - 20)) : [0.3, 0.7].map((x) => zb + x * (top - zb));
    for (const z of zs) A.screw([at(f - (onRafter ? 45 : 0)), c, z], [dir, 0, 0], { through: 45, receive: onRafter ? 95 : 50, penetration: onRafter ? 60 : 45, type: 'structural_screw_6', label: `${onRafter ? 'end rafter' : 'collar tie'} – stud of the attic partition` });
    if (over) A.screw([at(f + 70), c, door.z1], [0, 0, 1], { through: 45, receive: 95, penetration: 50, type: 'structural_screw_6', label: 'header of the doorway – stud (from below)' });
    else A.screw([at(x0), c, z0 + 25], [dir, 0, 0], { through: 45, receive: 95, penetration: 40, type: 'structural_screw_5', label: 'foot batten – stud of the attic partition' });
    made.push(top - foot);
  }
  b.end();
  const half = (s.c1 - s.c0) / 2, slope = Math.min(half, (zc - zU(s.c0)) / R.tan), area = (2 * half * (zU(s.c0) - h.H) + (2 * half - slope) * (zc - zU(s.c0))) / 1e6;
  const inner = through ? shared(h, R, s, e) : 0;
  b.quantity('wind_barrier_foil', Math.max(0, area - inner), `the partition of the storage attic towards the cold attic of roof strip ${n}`);
  b.quantity('mineral_wool_95', (2 * half * fl.depth) / 1e6, 'against the end joist under the partition of the storage attic, down to the ceiling of the rooms');
  if (through) {
    // beside the other insulated attic no wool and no foil: plasterboard on both faces and in the reveal of the doorway
    const D2 = warmBuildUp(h, R).D2, dA = door ? (door.c1 - door.c0) * (door.z1 - door.z0) / 1e6 : 0;
    b.quantity('gypsum_13', 2 * Math.max(0, inner - dA) + (door ? ((2 * (door.z1 - door.z0) + door.c1 - door.c0) * (140 + D2)) / 1e6 : 0), `the partition between the insulated attics of roof strips ${s.id + 1} and ${n}, both faces and the reveal of its doorway`);
    b.step('inside', `Partition between the insulated attics of roof strips ${s.id + 1} and ${n}: the studs hung from the end rafters and their collar tie, the foot 10 mm clear of the floor behind its batten, a header over the doorway; mineral wool and the wind barrier foil only above and beside the lower attic, the vapour barrier there taped to that of both slopes, plasterboard on both faces.`);
  } else b.step('inside', `Partition of the storage attic towards the cold attic of roof strip ${n}: the wind barrier foil on the outside, the studs hung from the end rafters and their collar tie, the foot 10 mm clear of the floor behind its batten; mineral wool between them and against the end joist, the vapour barrier taped to that of the slope.`);
  if (made.length) carried(h, R, s, e, Math.max(...made), made.length);
}

/**
 * By calculation: the end rafter pair with its collar as the plane frame of collar.js – about half a bay of roof and of the
 * ceiling under the collars, the partition hanging from the rafters and the collar, half of the gable above the lower roof.
 * The depths of the rafter and the joist, the collar with zu, and the tallest stud.
 */
function endFrame(h, R, s, e, { rafter, joist, collar: C }, tall) {
  const S = h.rules.structure, HC = R.HR.collar, w = R.HR.ceiling_tie.joist_spacing_mm / 2 + endClear(s, e), D = s.c1 - s.c0, bolt = C.boltD ?? HC.bolt_d;
  const above = Math.max(0, (D - (s.ends[e].c1 - s.ends[e].c0)) / 2) * R.tan, P = R.HR.warm_attic.partition_kn_m2, half = (P * tall) / 2 + (S.dead_loads.wall * above) / 2;   // N/m on the rafters: the studs from the eaves to the collar on average half as tall
  return collarFrame({ S, cat: h.b.cat, loads: { ...h.loads, gRoof: h.loads.gRoof + half / w }, windK: R.windK, D, tan: R.tan, ca: R.ca, sp: w, ov: R.ov, zu: C.zu, qCollar: S.dead_loads.ceiling.insulated + (P * tall) / w, rafterDepths: [rafter], collarDepths: [C.depth], joistDepth: joist, boltD: bolt, boltDs: [bolt], pair: !!C.pair, bolts: [C.bolts], minHalf: HC.min_length_mm / 2 });
}

/** The collar frame of a strip (tieroof.js), with a deeper collar where the partition at a step, which hangs from the end pair, needs one. @returns {any} */
export function collarWithPartition(h, R, s, cf, frame, { depths, joist, zu }) {
  const ends = [0, 1].filter((e) => s.ends[e]?.strip != null && !s.ends[e].bare);
  const ok = (x) => x?.ok && ends.every((e) => endFrame(h, R, s, e, { rafter: x.rafter.depth, joist, collar: { ...x.collar, zu } }, zu + R.lift + x.collar.depth)?.ok);
  return depths.filter((d) => d >= cf.collar.depth).map((d) => (d === cf.collar.depth ? cf : frame([d]))).find(ok) ?? cf;
}

function carried(h, R, s, e, tall, n) {
  const cf = endFrame(h, R, s, e, { rafter: R.tieInfo.rafter.depth, joist: R.tieInfo.fl.depth, collar: R.collar }, tall);
  if (cf) result(h.b, 'stud', `Partition of the storage attic, roof strip ${s.id + 1}`, `${n} studs 45 × 95 ${clsOf(h, 95)} c/c 600 hanging from the end rafters and their collar tie, the tallest ${Math.round(tall)} mm`,
    [...cf.rafter.checks, ...cf.collar.checks].map((c) => ({ ...c, value: Math.round(c.value * 100) / 100, limit: Math.round(c.limit * 100) / 100 })), 'a deeper collar tie or rafter (Roof), or the storage attic in the other strip.', 'strength.stud');
}
