// The paint outside on the shopping list: the cladding and the trim (casings, fascia, barge boards), which are bought
// primed. Litres from the areas that are already on the list. Rules: framing.yaml paint.

/** @param {any} b builder, with the cladding and the trim on its list @param {any} rules rules.framing */
export function paint(b, rules) {
  const P = rules.paint, sum = (test) => [...b.quantities.values()].filter((q) => test(q.id)).reduce((a, q) => a + q.amount, 0);
  const facade = sum((id) => id.startsWith('cladding_panel_')), face = (mm) => (mm + P.edge_mm) / 1000;
  const trim = sum((id) => id === 'casing_outside') * face(rules.opening_trim.casing_mm) + sum((id) => id === 'fascia_board') * face(P.fascia_mm);
  const litres = (m2) => (m2 * P.coats) / P.m2_per_l;
  b.quantity('facade_paint', litres(facade), 'cladding: two coats on the primed boards; for falu red (slamfärg) buy unprimed sawn boards instead');
  b.quantity('trim_paint', litres(trim), 'casings, fascia and barge boards: two coats');
}
