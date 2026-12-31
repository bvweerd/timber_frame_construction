// The bearing of bought trusses: the whole reaction of a truss lands on 45 mm of the top plate, across the grain of the
// chord and of the plate (EN 1995-1-1 6.1.5). The spacing follows from that reaction, with the snow that drifts against
// a higher building or into a valley: c/c 1200, or closer where one truss brings too much. Every wall with trusses on it
// gets the result as a row; so does the ledger of a lean-to roof (leanledger.js).
import { frameOf, loftStrip } from './roofplan.js';
import { asksRoom } from './roomtruss.js';
import { refOf } from './plan.js';
import { chordBearing, chordClass, uls } from './chordbearing.js';
import { result } from './bracing.js';
import { GIRDER, hipLandings } from './hiproof.js';
import { LEAN_GAP, ledgerRoom } from './leanledger.js';

const T = 45;

/** A roof on bought trusses: not on rafters, attic trusses (their spacing is that of the floor) or trusses made on site. */
const bought = (h) => (h.project.building.roof.structure ?? 'trusses') === 'trusses';

/** About how wide the floor of a storage loft stands on the trusses of strip s (mm; 0: none): between the web feet, or the knee posts of a room. */
function loftWidth(h, s) {
  const roof = h.project.building.roof, L = h.rules.framing.house_roof.loft, D = s.c1 - s.c0, dim = (x) => Number(x.split('x')[1]);
  if (!roof.loft || !h.project.heated || h.loftHere === false || s.lean || roof.shape === 'mono' || loftStrip(h).id !== s.id) return 0;
  if (!asksRoom(roof)) return D / 3;
  const up = dim(L.room.bottom_chord) + Math.min(...L.riser_depths) + dim(L.joist) + L.floor_mm + L.room.wall_mm;
  return Math.max(D / 3, Math.min(5400, D - (2 * up) / Math.tan((roof.pitch * Math.PI) / 180)));
}

/**
 * The rules with closer trusses where one c/c 1200 brings more than the timber under it takes; the same rules where it
 * does not. Before the walls are framed, once the loads are known (index.js).
 * @param {any} h the storey the roof stands on
 */
export function closerTrusses(h) {
  const { rules } = h, roof = h.project.building.roof, F = rules.framing.roof, C = F.truss_spacing_close, s0 = h.strips[0];
  if (!C || F.trussesClose || !bought(h) || !s0) return rules;
  const all = [], tOf = (w) => refOf(w)?.t ?? C.frame_mm, FR = frameOf(roof.ridge ?? 'x');
  const add = (N, contact, past, what, plate) => all.push({ N, u: chordBearing(h, N, contact, past, chordClass(h, plate)).u, what });
  if (s0.hipL || (s0.hip && h.strips.length === 1)) {
    for (const w of h.walls.filter((x) => x.exterior)) for (const x of hipLandings(h, { F: FR, ov: roof.overhang, roof }, w)) if (x.what !== GIRDER) add(uls(h, x.G, x.Q), tOf(w), 1, `wall ${w.id}`, refOf(w)?.stud);
  } else for (const s of h.strips) {
    // the trusses stand evenly between the ends of the strip, at most the spacing apart
    const L = s.a1 - s.a0 - T, sp = L / Math.max(1, Math.ceil(L / F.truss_spacing_mm - 1e-9)) / 1e6, D = s.c1 - s.c0, loft = loftWidth(h, s) / 2, I = rules.structure.imposed.loft;
    const one = (width, on = 0) => uls(h, (h.loads.gRoof * width + I.g * on) * sp, (h.loads.snow.s * width + I.q * on) * sp);
    for (const w of h.walls.filter((x) => x.exterior)) {
      const [a, c] = FR.ac(w.a), [a2, c2] = FR.ac(w.b);
      if (Math.abs(c - c2) < 1 && [s.c0, s.c1].some((x) => Math.abs(x - c) < 1) && Math.min(a, a2) < s.a1 && Math.max(a, a2) > s.a0) add(one(D / 2 + roof.overhang, loft), tOf(w), 1, `wall ${w.id}`, refOf(w)?.stud);
    }
    if (s.lean && (roof.leanSupport ?? 'ledger') === 'ledger') add(one(D / 2), ledgerRoom(rules, 0) - LEAN_GAP, 1, 'the ledger on the existing wall');
    else if (s.lean) add(one(D / 2), rules.framing.house_roof.lean_to.beam_width_mm, 1, 'its support beside the existing wall');
  }
  const worst = all.reduce((a, x) => (!a || x.u > a.u ? x : a), null);
  if (!worst || worst.u <= 1) return rules;
  return { ...rules, framing: { ...rules.framing, roof: { ...F, truss_spacing_mm: C.mm, truss_spacing_wide_mm: F.truss_spacing_mm, trussesClose: worst } } };
}

/** A row for every wall the trusses stand on: the most loaded truss on its top plate. @param {any} h the storey under the roof */
export function trussOnPlate(h) {
  if (!bought(h)) return;
  for (const w of h.walls) {
    const on = (w.landings ?? []).filter((x) => /truss/.test(x.what));
    const top = on.map((x) => ({ x, N: uls(h, x.G, x.Q) })).reduce((a, y) => (!a || y.N > a.N ? y : a), null);
    // a wall under the opening of a wing (hipl.js): the ends of the trusses hang on the girder over it
    if (!top || (!w.exterior && h.strips[0]?.hipL)) continue;
    const L = refOf(w), t = L.t;
    result(h.b, 'bearing', `Truss on the top plate, wall ${w.id}`, `45 × ${t} mm, ${top.N.toFixed(1)} kN (ULS)`, [chordBearing(h, top.N, t, w.exterior ? 1 : 2, chordClass(h, L.stud))],
      'a wall with a wider frame, a smaller span or a roof without the drifted snow is needed.', 'strength.trussBearing');
  }
}
