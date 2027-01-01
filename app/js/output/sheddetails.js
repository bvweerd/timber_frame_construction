// The details of the garden shed (sheets D of a shed): foot, eaves, verge and corner. Crops of the generated model, which holds
// every board of it (provenance.md: the shed of Buildplans); the underlay is part of the covering. Pure.
import { cut, project, bbox } from './project2d.js';
import { ROLE, STUDS } from '../core/roles.js';
import { crop } from './detailkit.js';

const things = (model) => [...model.parts, ...model.shapes], span = (list, i) => { const v = list.flatMap((d) => [...d.bottom, ...d.top].map((p) => p[i])); return [Math.min(...v), Math.max(...v)]; };
/** Where no member of `roles` is cut within a box round the wall, from `from` on. */
function clearAt(model, F, from, box, block) {
  for (let c = from; c < from + 900; c += 10) if (!things(model).some((d) => { if (!block(d)) return false; const q = cut(d, F, c); if (!q.length) return false; const b = bbox([q]); return b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1]; })) return c;
  return from;
}

/** @param {any} model @param {(s: string) => string} [t] @returns {{ id: string, title: string, svg: string, structure: boolean, scales: number[], draw: (d?: number) => string }[]} */
export function shedDetails(model, t = (x) => x) {
  const L = model.layout, P = (r) => things(model).filter((d) => d.role === r); if (!L?.depth || !P(ROLE.rafter).length || !P(ROLE.pier).length) return [];
  const FY = { r: [0, 1, 0], up: [0, 0, 1], n: [1, 0, 0] }, FX = { r: [1, 0, 0], up: [0, 0, 1], n: [0, -1, 0] }, FZ = { r: [1, 0, 0], up: [0, 1, 0], n: [0, 0, 1] };
  const y0 = span(P(ROLE.topPlate), 1)[0], x0 = span(P(ROLE.topPlate), 0)[0], yR = span(P(ROLE.roofCovering), 1)[0], xR = span(P(ROLE.bargeBoard), 0)[0], pier = span(P(ROLE.pier), 2);
  const frame = (d) => STUDS.has(d.role) || [ROLE.rafter, ROLE.header, ROLE.tie, ROLE.joist, ROLE.sill].includes(d.role), xs = -L.length / 2 + 500;
  const D = [], cutOf = (r, F, c) => bbox(P(r).map((d) => cut(d, F, c)).filter((q) => q.length).sort((a, b) => bbox([a])[0] - bbox([b])[0]).slice(0, 1)), mid = (q) => [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2];
  const topOf = (F, c, x) => Math.max(...P(ROLE.roofCovering).map((d) => cut(d, F, c)).filter((q) => q.length).flatMap((q) => q.flatMap((a, i) => { const e = q[(i + 1) % q.length]; return (a[0] - x) * (e[0] - x) <= 0 && a[0] !== e[0] ? [a[1] + ((x - a[0]) / (e[0] - a[0])) * (e[1] - a[1])] : []; })));
  const eave = span(P(ROLE.dripEdge).filter((d) => span([d], 1)[1] < y0), 2).concat(0, 0); eave[3] = eave[1];
  const cE = clearAt(model, FY, xs, [y0 - 50, L.zTop - 400, y0 + 600, L.zTop + 500], frame);
  D.push(['shedEaves', { title: t('Eaves of the shed (takfot)'), F: FY, c: cE, box: [yR - 60, L.zTop - 330, y0 + 620, L.zTop + 420], beyond: (d) => [ROLE.rafter, ROLE.tie].includes(d.role) && project(d, FY).mid > cE && project(d, FY).mid < cE + 620, notes: [
      { at: [y0 + 200, topOf(FY, cE, y0 + 200) - 20], to: [y0 + 80, L.zTop + 370], text: t('shingles on underlay on råspont 20 × 95, nailed to every rafter; the underlay turned over the drip edge at the eaves') },
      { at: [yR + 12, eave[3] - 20], to: [yR + 40, L.zTop + 330], text: t('drip edge (droppkantsplåt) over the edge of the boarding and the fascia') },
      { at: mid(cutOf(ROLE.fascia, FY, cE)), to: [yR + 20, L.zTop - 200], text: t('fascia 22 × 145 screwed to the end of every rafter') },
      { at: mid(cutOf(ROLE.eavesBlocking, FY, cE)), to: [y0 + 330, L.zTop + 60], text: t('blocks between the rafters on the top plate close the eaves; the gap over them with insect mesh lets the air out') },
      { at: [y0 + 40, L.zTop - 22], to: [y0 + 260, L.zTop - 130], text: t('top plate; behind the cut (dashed) the rafter with its tie: a carriage bolt through both, an angle bracket on the plate') },
      { at: [y0 - 11, L.zTop - 200], to: [y0 - 170, L.zTop - 280], text: t('lying cladding 22 × 95 screwed to the studs, no cavity: an unheated shed dries through') },
    ] }]);
  const cF = clearAt(model, FY, xs, [y0 - 50, L.zF, y0 + 600, L.zF + 400], frame);
  const nearPier = P(ROLE.pier).filter((d) => project(d, FY).far > cF && span([d], 1)[0] < y0 + 50).sort((a, b) => project(a, FY).mid - project(b, FY).mid)[0];
  D.push(['shedFoot', { title: t('Foot of the wall and pier of the shed (plint)'), F: FY, c: cF, box: [y0 - 260, pier[0] - 60, y0 + 640, L.zF + 380], beyond: (d) => (d.role === ROLE.joist && project(d, FY).mid > cF && project(d, FY).mid < cF + 700) || d === nearPier, notes: [
      { at: [y0 + 40, L.zF + 22], to: [y0 + 300, L.zF + 200], text: t('bottom plate on the floor boards, screwed through them into the joists and the rim joist') },
      { at: [y0 + 420, L.zF - 14], to: [y0 + 520, L.zF + 110], text: t('floor boards 28 × 120 planed, tongue and groove, on the joists') },
      { at: mid(cutOf(ROLE.rimJoist, FY, cF)), to: [y0 + 330, pier[1] - 60], text: t('rim joist 45 × 145 of preservative-treated timber, the joists screwed to it (dashed behind the cut, like the pier)') },
      { at: [span(P(ROLE.pier), 1)[0] + 60, (pier[0] + pier[1]) / 2], to: [y0 - 200, pier[1] + 90], text: t('concrete pier ø200 (plint) on a drained, frost-free base, a strip of bitumen felt between concrete and wood') },
      { at: [y0 - 11, L.zF - 100], to: [y0 - 200, L.zF + 120], text: t('the cladding runs down over the rim joist and ends as a drip, clear of the ground; the air under the floor passes freely') },
    ] }]);
  const cV = clearAt(model, FX, 300, [x0 - 50, L.zTop - 100, x0 + 60, L.zTop + 700], (d) => STUDS.has(d.role));
  D.push(['shedVerge', { title: t('Gable and verge of the shed (gavel, vindskiva)'), F: FX, c: cV, box: [xR - 60, L.zTop - 200, x0 + 700, L.zRidge + 150], notes: [
      { at: [x0 + 350, topOf(FX, cV, x0 + 350) - 20], to: [x0 + 300, topOf(FX, cV, x0 + 350) + 90], text: t('shingles on underlay on råspont 20 × 95, out over the barge board with a drip edge') },
      { at: mid(cutOf(ROLE.bargeBoard, FX, cV)), to: [xR + 10, L.zTop + 60], text: t('barge board (vindskiva) 22 × 145 screwed through the filler into the end rafter') },
      { at: mid(cutOf(ROLE.rafter, FX, cV)), to: [x0 + 230, topOf(FX, cV, x0) - 170], text: t('end rafter over the gable studs; the cladding of the gable runs up behind the barge board') },
    ] }]);
  D.push(['shedCorner', { title: t('Corner of the shed, seen from above'), F: FZ, c: L.zF + 700, box: [x0 - 140, y0 - 140, x0 + 620, y0 + 620], notes: [
      { at: [x0 + 22, y0 + 45], to: [x0 + 230, y0 + 300], text: t('the end stud of the front wall and that of the side wall screwed together over their whole height') },
      { at: [x0 - 30, y0 - 30], to: [x0 + 160, y0 - 110], text: t('corner boards 22 × 95 over the ends of the cladding, screwed into the corner studs') },
      { at: [x0 + 400, y0 - 11], to: [x0 + 460, y0 + 200], text: t('lying cladding, two screws in every stud, the ends sawn square and painted before they go up') },
    ] }]);
  return D.map(([id, d]) => { const draw = (k = 10) => crop(model, { minW: 560, ...d }, 4 / k); return { id, title: d.title, structure: false, scales: [10, 20], svg: draw(), draw }; });
}
