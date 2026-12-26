// The fire separation (*brandavskiljning*) towards another building nearer than 8 m (BFS 2024:7 6 kap. 5, 7 and 10 §§,
// rules/building_types.yaml fire_distance): the walls that face it within 8 m, whether their build-up can be EI 30, the
// windows and doors in them without a fire class, the gable triangle of a cold attic and the eaves. The user says how
// near the building stands and on which side of the plan; it is taken as a wall along that whole side.
import { stripRoof } from './roofplan.js';

const SIDES = { left: [-1, 0], right: [1, 0], top: [0, 1], bottom: [0, -1] };
const dot = (p, q) => p[0] * q[0] + p[1] * q[1];
const m1 = (mm) => (mm / 1000).toFixed(1), m2 = (a) => a.toFixed(1);

/** Can the layers of a wall be EI 30 from both sides (rule ei30): stone wool between the studs, gypsum on both faces? */
export function canBeRated(layers, E) {
  const k = layers.findIndex((l) => l.kind === 'frame'), board = (list, t) => list.some((l) => l.kind === 'sheet' && /gypsum/.test(l.material) && l.t >= t);
  return layers.filter((l) => l.kind === 'frame' && l.insulation).reduce((a, l) => a + l.t, 0) >= E.wool_mm && board(layers.slice(0, k), E.outside_mm) && board(layers.slice(k), E.inside_mm);
}

/** The walls that face the other building within the free distance, each with that distance (mm). */
function facing(h, dir, d, free) {
  const edge = Math.max(...h.outline.map((p) => dot(p, dir)));
  return (h.levels ?? [h]).flatMap((lv) => lv.walls.filter((w) => w.exterior && -dot(w.v, dir) > 0.5).map((w) => ({ lv, w, d: d + edge - dot(w.a, dir) }))).filter((x) => x.d < free);
}

/** Checks the separation and puts what it needs in the lists and the build sequence. @param {any} h @param {any} R roof @param {number} area byggnadsarea (m²) @param {(w: any) => boolean} isEaves */
export function fireSeparation(h, R, area, isEaves) {
  const { b, project, rules } = h, N = project.site?.neighbour, F = rules.buildingTypes.fire_distance, dir = SIDES[N?.side];
  if (!dir || !fireAsked(project, F, area)) return;
  const list = facing(h, dir, Number(N.distance), F.free_mm), E = F.ei30, ids = (l) => l.map((x) => x.w.id).join(', ');
  if (!list.length) return;
  const weak = list.filter((x) => !canBeRated(x.w.layers, E));
  if (weak.length) b.message('warning', `Fire separation: walls ${ids(weak)} cannot be ${F.rating} as they are built up: ${E.wool_mm} mm stone wool between the studs, gypsum of at least ${E.outside_mm} mm outside and ${E.inside_mm} mm inside are needed (maker's approval). Choose another build-up or put the house further away.`, 'fire.distance');
  // windows and doors without a class, per band of distance: each band has its own allowance
  const open = list.flatMap(({ lv, w, d }) => [...(lv.openings.get(w.id) ?? []).map((o) => ({ id: o.id, d, A: (o.width * o.height) / 1e6 })), ...(lv.gableList ?? []).filter((o) => o.placed && o.wall === w.id).map((o) => ({ id: o.id, d, A: (o.width * (o.z1 - o.z0 || o.height || rules.framing.house_roof.gable_window.height_mm)) / 1e6 }))])
    .filter((o) => !sourceOf(project, o.id)?.fireRated);
  let used = 0;
  for (const [lo, hi, max] of [[0, F.unrated[0][0], 0], ...F.unrated]) {
    const on = open.filter((o) => o.d >= lo && o.d < hi), A = on.reduce((a, o) => a + o.A, 0);
    used += A;
    if (A > max + 1e-6) b.message('warning', `Fire separation: openings ${on.map((o) => o.id).join(', ')} are ${m2(A)} m² without a fire class at ${m1(lo)}–${m1(hi)} m from the other building, at most ${max} m² is allowed (BFS 2024:7 6 kap. 7 §). Make them smaller, move them to another wall, or mark some as fire-rated (${F.rating}, not to be opened).`, 'fire.distance');
  }
  // the triangle of a cold attic has no wool and no board inside; the eaves let the fire into the attic
  const warmGable = (w) => R.warm && h.strips.some((s) => stripRoof(R, s).warm && [s.a0, s.a1].some((a) => Math.abs(R.F.ac(w.a)[0] - a) < 1));   // of the insulated storage attic
  const cold = R.ok && !R.hip && !(R.warm && h.strips.every((s) => stripRoof(R, s).warm)) && (R.coldTie || !['ridge_beam', 'rafter_tie', 'attic_truss'].includes(R.roof.structure)), gable = list.filter((x) => !isEaves(x.w) && !warmGable(x.w)), eaves = list.filter((x) => isEaves(x.w));
  if (cold && gable.length) {
    const s = h.strips.reduce((a, x) => (x.c1 - x.c0 > a.c1 - a.c0 ? x : a)), A = ((s.c1 - s.c0) ** 2 / 4 * R.tan) / 1e6;
    b.quantity(`mineral_wool_${E.wool_mm}`, A, 'gable towards the other building, between the gable studs');
    b.quantity('gypsum_13', A, 'gable towards the other building, inside on the gable studs');
  }
  const rated = open.length < list.reduce((a, { lv, w }) => a + (lv.openings.get(w.id) ?? []).length, 0);
  if (!weak.length) b.message('info', `Fire separation: walls ${ids(list)} face the other building within ${F.free_mm / 1000} m and are built as ${F.rating}, ${m2(used)} m² of openings without a fire class in them. This counts only when the facing wall of the other building is at least ${F.rating} too; otherwise one wall alone has to be the whole separation, without such openings (BFS 2024:7 6 kap. 5 and 7 §§). Checked against the build-up, not against the approval of the products.${rated ? ' The fire-rated windows and doors are priced from the from-prices of one Swedish shop (verify): the maker\'s approval for the wall goes with the order.' : ''}`, 'fire.distance');
  b.step(`Fire separation towards the other building (walls ${ids(list)}, ${F.rating}): stone wool (stenull) between the studs, not glass wool, tight and full depth; the plasterboard and the wind barrier with every joint on a stud and screwed as the approval of the boards prescribes; seal pipes, cables and window frames with fire sealant (brandfog)${cold && gable.length ? `; the gable triangle above the ceiling as well: ${E.wool_mm} mm stone wool between the gable studs and 13 mm plasterboard inside` : ''}${eaves.length ? '; at the eaves run the separation up to the roof boarding: stone wool tight between the rafters or trusses over the wall, and a fire-tested eaves vent (brandklassad takfotsventil) instead of the open air gap' : ''}. Ask the inspector (kontrollansvarig) to check it before it is closed.`);
  // it is done with the insulation
  const at = b.steps.findIndex((x) => x.startsWith('Insulation and vapour barrier')), step = b.steps.pop();
  b.steps.splice(at < 0 ? b.steps.length : at, 0, step);
}

/** The opening of the project with this id (fireRated lives there). */
export const sourceOf = (project, id) => [project.building, ...(project.building.storeys ?? [])].flatMap((s) => s.openings ?? []).find((o) => o.id === id);

/** Does the fire rule ask anything of this house: a building nearer than the free distance, neither of the two a small outbuilding? */
export function fireAsked(project, F, area = Infinity) {
  const N = project.site?.neighbour, d = N?.distance;
  return d != null && d >= 0 && d < F.free_mm && !N.small && !(/^complement/.test(project.settings.buildingType ?? '') && area <= F.small_m2);
}
