// Attic trusses (*vindsstolar*, *ramverkstakstolar*) over a storey and a half: one factory truss is floor joist, knee
// post, collar and rafter together, so the ground storey needs no load-bearing wall under it. Designed and delivered by
// the truss maker: the app gives the order (span, pitch, room, loads) and draws the members, and claims no strength for
// them. The geometry is that of the rafters with the floor as tie (tieroof.js): the heel on the eaves wall, knee
// walls inside, a flat ceiling under the collar. The stairs opening lies between two trusses, parallel to them, both
// doubled; the header and the tail joists between them are timber (floorparts.js). Practice: Uppsala Trä and Folkhus,
// ramverkstakstol (search summary 2026-12-23).
import { inside } from '../../core/geometry.js';
import { rafterScrew } from './toescrews.js';
import { ORDER_END } from './trusstexts.js';
import { trussShapes } from './trussshape.js';
import { atticMembers } from './floorgeom.js';
import { carryUp, outsideDepth } from './eavescladding.js';
import { buildRoofWindows } from './roofwindow.js';
import { ROLE } from '../../core/roles.js';

export const ATTIC = 'attic_truss';
/** Roof structures of a storey and a half whose roof stands on the ends of the floor. */
export const onFloor = (structure) => structure === 'rafter_tie' || structure === ATTIC;

/** The room in the truss and the order; fills R.tieInfo and R.collar as prepareTie does. @param {any} h roof context @param {any} R @param {any} fl floor */
export function prepareAttic(h, R, fl) {
  const { b, rules } = h, T = R.HR.attic_truss, s = h.strips[0], roof = R.roof;
  if (!s || !fl) { R.ok = false; return; }
  if (fl.F.alongY !== ((roof.ridge ?? 'x') === 'x')) { b.message('error', 'Attic trusses: they span the short side of the plan here; turn the ridge.', 'roof.attic'); R.ok = false; return; }
  const D = s.c1 - s.c0, e = fl.tie?.e ?? fl.depth / R.tan, depth = Number(T.top_chord.split('x')[1]);
  if (R.pitch < T.min_pitch || R.pitch > T.max_pitch) b.message('error', `Attic trusses: made for pitches of ${T.min_pitch}–${T.max_pitch}° (truss makers); this roof has ${R.pitch}°.`, 'roof.attic');
  if (R.ov < e + 50) b.message('error', `Attic trusses: the heel runs ${Math.round(e)} mm past the wall; make the eaves overhang at least ${Math.ceil((e + 50) / 10) * 10} mm.`, 'roof.attic');
  const HC = R.HR.collar, ceil = roof.collarCeiling ?? HC.ceiling_mm, zu = rules.framing.house.storey.floor_board + ceil + 41;
  const half = D / 2 - zu / R.tan;                                // half the width of the flat ceiling
  if (half < HC.min_length_mm / 2) { b.message('error', `Attic trusses: no room for a ceiling at ${ceil} mm under a ${R.pitch}° roof over ${Math.round(D)} mm – a steeper roof or a lower ceiling.`, 'roof.attic'); R.ok = false; return; }
  if (ceil < HC.ceiling_mm) b.message('warning', `Attic trusses: the ceiling at ${ceil} mm is lower than the room height of ${HC.ceiling_mm} mm in dwellings (practice, former BBR 3:311; BFS 2024:8 5 kap. asks a sufficient height).`, 'roof.attic');
  R.collar = { depth: Number(T.collar.split('x')[1]), zu, ceil };
  const group = fl.groups[0], xs = atticMembers(fl, group);
  R.atticBay = Math.max(...xs.slice(1).map((a, i) => a - xs[i]));
  R.tieInfo = { e, rafter: { depth }, spacing: fl.spacing, group, fl, xs };
}

/** The trusses, the loose gable rafters on the gable walls, anchors, the flat ceiling and the order. */
export function atticTrusses(h, R, geo) {
  const { b } = h, { s, zU, cm } = geo, A = R.A, { rafter: { depth: hr }, fl, e, xs } = R.tieInfo, T = R.HR.attic_truss;
  const { shape, bar } = trussShapes(h, R), hb = fl.depth, H = h.H, D = s.c1 - s.c0, C = R.collar, web = Number(T.web.split('x')[1]);
  const span = Math.round(D), over = R.hip ? 0 : R.ov, zb = zU(s.c0) + C.zu, cUnder = (z) => s.c0 + (z - zU(s.c0)) / R.tan;
  // the knee posts stand behind the knee walls
  const here = (w) => { const p = R.F.ac(w.a)[0], q = R.F.ac(w.b)[0]; return Math.min(Math.max(p, q), s.a1) - Math.max(Math.min(p, q), s.a0) > 1; };   // (on a plan of more than one roof strip: those of this strip)
  const kw = h.walls.filter((w) => (w.knee || (!w.exterior && Math.abs(R.F.ac(w.a)[1] - R.F.ac(w.b)[1]) < 1)) && here(w)).map((w) => R.F.ac(w.a)[1]), tk = Math.max(50, ...h.walls.filter((w) => !w.exterior).flatMap((w) => w.layers.map((l) => l.q)));
  const post = Math.max(e, Math.min(...kw.map((c) => c - s.c0), D / 4) - tk - web - 5);
  const supports = R.tieInfo.group.sup.slice(1, -1), order = `span ${span} mm (outside of the framing), pitch ${R.pitch}°, eaves overhang ${R.ov} mm, bottom chord 45 × ${hb}, ceiling ${C.ceil} mm above the floor, knee posts ${Math.round(post)} mm in from the eaves`;
  const top = (a, sd, what) => { const ce = sd < 0 ? s.c0 - over : s.c1 + over; shape(what, a, [[ce, zU(ce)], [cm, zU(cm)], [cm, zU(cm) + hr / R.ca], [ce, zU(ce) + hr / R.ca]]); };
  for (const a of xs) {
    shape(['Truss bottom chord', ROLE.trussBottomChord], a, [[s.c0 - e, H - hb], [s.c1 + e, H - hb], [s.c1, H], [s.c0, H]]);
    for (const sd of [-1, 1]) {
      top(a, sd, ['Truss top chord', ROLE.trussTopChord]);
      const p0 = post, p1 = post + web, m = (c) => (sd < 0 ? s.c0 + c : s.c1 - c);
      shape(['Truss knee post', ROLE.trussWeb], a, [[m(p0), H], [m(p1), H], [m(p1), zU(m(p1))], [m(p0), zU(m(p0))]]);
    }
    const c0 = cUnder(zb), c1 = cUnder(zb + C.depth), r = (c) => s.c0 + s.c1 - c;
    shape(['Truss collar', ROLE.trussWeb], a, [[c0, zb], [r(c0), zb], [r(c1), zb + C.depth], [c1, zb + C.depth]]);
    if (zU(cm) - zb - C.depth > 300) bar(['Truss web', ROLE.trussWeb], a, [cm, zb + C.depth], [cm, zU(cm)]);
    for (const c of [s.c0 + 60, s.c1 - 60, ...supports]) b.hardware({ id: 'truss_anchor', pos: A.p(xs.includes(a + 45) ? a - 1 : a + 46, c, H - hb + 40), n: R.F.along, axis: [0, 0, 1], size: [170, 40, 2], label: 'truss anchor', note: 'each truss to the top plate, every bearing' });
    b.unit(ATTIC, span, 1000, `roof strip ${s.id + 1}: ${order}`, `span ${span} mm, ${R.pitch}°`);
  }
  // the gable walls run up to the roof: loose top chords on their sloping top plates
  for (const a of [s.ends[0] ? null : s.a0, s.ends[1] ? null : s.a1 - 45].filter((x) => x != null)) {
    for (const sd of [-1, 1]) {
      top(a, sd, ['Gable rafter', ROLE.trussTopChord]);
      for (let c = s.c0 + 300; c < cm - 100; c += 600) {
        // where the plate lies against the rafter: at the eaves it lies level, under the bottom chord, and a little lower beside that
        const n = A.d(0, sd * R.tan * R.ca, R.ca), on = (x) => [3, 30].every((k) => { const q = A.p(a + 22.5, x, zU(x)).map((v, i) => v - k * n[i]); return b.parts.some((d) => d.role === ROLE.topPlate && inside(d, q, 0.5)); });
        const cc = [0, 50, 100, 150, 200].map((k) => (sd < 0 ? c + k : s.c0 + s.c1 - c - k)).find(on);
        if (cc == null) continue;
        const foot = A.p(a + 22.5, cc, zU(cc));
        rafterScrew(b, { foot, top: A.p(a + 22.5, cc, zU(cc) + hr / R.ca), receive: 45 / R.ca, penetration: 40, type: 'structural_screw_8', label: 'gable rafter – top plate of the gable wall' }, { side: A.d(1, 0, 0), n, along: A.d(0, R.ca, -sd * R.tan * R.ca), sides: [a < (s.a0 + s.a1) / 2 ? 1 : -1] });
      }
    }
    b.unit('attic_gable_rafters', span, 1000, `roof strip ${s.id + 1}: a pair of loose top chords 45 × ${hr} on the gable wall, delivered with the trusses`, `span ${span} mm, ${R.pitch}°`);
  }
  const bay = h.roofWindows?.[0]?.bay, bayW = bay ? Math.round(bay[1] - bay[0] + 45) : 0;
  if (h.roofWindows?.length) {
    buildRoofWindows(h, R, geo, [s.a0, s.a1 - 45, ...xs], hr);
    if (R.roofWindowOut?.length) b.message('info', `Attic trusses: roof windows between the trusses (${R.roofWindowOut.map((w) => w.id).join(', ')}) – give the truss maker the bays of ${bayW} mm c/c and the headers screwed to the top chords beside them; no truss is cut.`, 'roof.attic');
  }
  carryUp(h, R, s, { name: 'Cladding over the floor zone (eaves)', z0: H - hb, z1: zU(s.c0) - outsideDepth(h) * R.tan, note: 'over the floor zone along the eaves, fitted round the truss heels', skip: [] });
  flat(h, R, geo, cUnder(zb) + 1, zb - 41);
  b.infoLine(`Truss order, roof strip ${s.id + 1}`, `${xs.length} attic trusses (vindsstolar), ${order}, c/c ${fl.spacing}${R.roofWindowOut?.length ? `, ${bayW} at a roof window` : ''}${supports.length ? `, on an interior support ${supports.map((c) => Math.round(c - s.c0)).join(' and ')} mm from the eaves` : ', free span (no wall under them)'}; ${ORDER_END}`);
  b.message('info', `Attic trusses: ${xs.length} trusses c/c ${fl.spacing} over ${span} mm${supports.length ? ' on an interior support' : ' without a wall under them'}; the truss maker designs them for the snow, the wind and the floor load, and gives the reactions at the bearings. The chord sizes here are a proposal: the heights of the floor and the roof follow the truss maker's drawing. No member may be cut or drilled later.`, 'roof.attic');
  if (s.ends.some((x) => x?.strip != null)) b.message('info', 'Attic trusses at a step between two roof strips: the last truss of each stands 120 mm from the other, and studs screwed to their top chords carry the gable above the lower roof (half a bay of roof each, and that wall); tell the truss maker.', 'roof.attic');
  if (fl.stairs) b.message('info', `Attic trusses: the stairs opening lies between two doubled trusses, ${Math.round(fl.stairs.sa1 - fl.stairs.sa0)} mm apart; tell the truss maker, and that the header of the opening hangs on them.`, 'roof.attic');
}

/** The flat ceiling under the collars between the gable walls. */
function flat(h, R, { s }, c0, z) {
  const tw = Math.max(0, ...h.walls.filter((w) => w.exterior).flatMap((w) => w.layers.map((l) => l.q)));
  const a0 = s.a0 + (s.ends[0] ? 0 : tw), a1 = s.a1 - (s.ends[1] ? 0 : tw), c1 = s.c0 + s.c1 - c0;
  h.b.shape({ name: 'Ceiling under the collar ties: plasterboard on battens', role: ROLE.ceiling, poly: [[a0, c0], [a1, c0], [a1, c1], [a0, c1]].map(([a, c]) => R.A.p(a, c, z)), n: [0, 0, 1], axis: R.F.along, t: 13, colour: '#f2f2ee', layer: 'sheets' });
  R.collar.flat = { width: c1 - c0, length: a1 - a0, z };
}
