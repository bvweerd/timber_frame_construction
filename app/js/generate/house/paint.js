// The paint outside on the shopping list: the cladding and the trim (casings, corner boards, fascia, barge boards).
// The boards are bought primed and painted, or (building.paint 'falu') unprimed and rough sawn for falu red (*slamfärg*);
// the trim stays primed and painted. Litres from the areas that are already on the list. Rules: framing.yaml paint.
import { ROLE } from '../../core/roles.js';

const PRIMED = 'cladding_panel_', SAWN = 'cladding_sawn_';

/** @param {any} b builder, with the cladding and the trim on its list @param {any} rules rules.framing @param {any} finish roof.eavesFinish @param {string} [kind] building.paint @param {number} [relief] painted surface per m² of wall (the sides of cover battens) */
export function paint(b, rules, finish, kind, relief = 1) {
  const P = rules.paint, sum = (test) => [...b.quantities.values()].filter((q) => test(q.id)).reduce((a, q) => a + q.amount, 0);
  if (kind && !['primed', 'falu'].includes(kind)) b.message('error', `Paint: ${kind} is not known; choose primed or falu.`, 'paint.kind');
  const falu = kind === 'falu', open = finish && !finish.boxed ? finish.m2 : 0, soffit = finish?.boxed ? finish.m2 : 0;
  if (falu) sawn(b, soffit);
  const boards = sum((id) => id.startsWith(falu ? SAWN : PRIMED)), facade = (boards - (falu ? 0 : soffit)) * relief + (falu ? 0 : soffit), face = (mm) => (mm + P.edge_mm) / 1000;
  const trim = sum((id) => id === 'casing_outside') * face(rules.opening_trim.casing_mm) + sum((id) => id === 'fascia_board') * face(P.fascia_mm) + sum((id) => id === 'corner_board') * face(rules.corner_boards.width) + open + (falu ? soffit : 0);
  const litres = (m2, F = P) => (m2 * F.coats) / F.m2_per_l;
  if (falu) b.quantity('falu_red', litres(facade, P.falu), 'cladding: two coats on the sawn side of unprimed boards, the first thinned with water');
  else b.quantity('facade_paint', litres(facade), 'cladding: two coats on the primed boards');
  b.quantity('trim_paint', litres(trim), open ? 'casings, corner boards, fascia and barge boards, the råspont in sight under the eaves: two coats' : 'casings, corner boards, fascia and barge boards: two coats');
}

/** The cladding as unprimed sawn boards; the boards under boxed eaves (m²) stay primed. */
function sawn(b, soffit) {
  for (const q of [...b.quantities.values()].filter((x) => x.id.startsWith(PRIMED))) {
    const keep = q.id === `${PRIMED}22x120` ? Math.min(soffit, q.amount) : 0;
    b.quantity(q.id.replace(PRIMED, SAWN), q.amount - keep, 'cladding of the walls, sawn side out');
    if (keep) q.amount = keep; else b.quantities.delete(q.id);
  }
  for (const s of b.shapes) if (s.role === ROLE.cladding) s.colour = '#8a3324';
}
