// The hip roof (valmat tak, generate/house/hiproof.js).
import { cat, rules, project, run, snowCases } from './shared.mjs';

const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;

export const checks = [
  ['hip roof', (fail) => {
    // over the reference house: no errors or warnings from light to heavy snow; no gables; the four roof planes together
    // as large as the plan over the overhangs / cos; ridge and hips counted; gutters on four sides with four corners;
    // the loads of the trusses, jacks and girders on the walls add up to the whole roof; two anchors at a girder
    const make = (f = (p) => p) => { const p = project.hipHouse(); f(p); return p; };
    for (const [sk, p] of snowCases(make, [1.0, 2.5, 3.5], [4.5])) { p.building.headers = 'auto'; for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info') fail(`hip roof at sk ${sk}: [${m.type}] ${m.text}`); }
    {
      const p = make(), m = run(p, cat, rules).model, R = p.building.roof, ov = R.overhang, ca = Math.cos((R.pitch * Math.PI) / 180);
      const [x0, y0, x1, y1] = m.layout.roofOutline, plan = ((x1 - x0) * (y1 - y0)) / 1e6, W = x1 - x0 - 2 * ov, D = y1 - y0 - 2 * ov;
      const area = m.shapes.filter((d) => d.role === 'roofCovering').reduce((a, d) => a + polyArea(d.bottom), 0) / 1e6;
      if (!near(area, plan / ca, 0.2)) fail(`hip roof: ${area.toFixed(1)} m² of covering, ${(plan / ca).toFixed(1)} expected`);
      if (m.parts.some((d) => /^gable/.test(d.role)) || m.items.some((x) => /gable_truss/.test(x.id))) fail('hip roof: a gable is left');
      const N = (id) => m.items.filter((x) => x.id.startsWith(id)).reduce((a, x) => a + x.count, 0);
      if (N('gutter_corner') !== 4 || N('gutter_end') || N('hip_rafter') !== 4 || N('hip_girder_truss') !== 2) fail(`hip roof: ${N('gutter_corner')} gutter corners, ${N('gutter_end')} end caps, ${N('hip_rafter')} hip rafters, ${N('hip_girder_truss')} girders`);
      if (m.layout.roofRects[0].hips?.length !== 4 || m.layout.drainage.runs.length !== 4) fail('hip roof: no four hips or gutters in the layout');
      // every truss and jack at or below the plane of the roof boarding
      const tan = Math.tan((R.pitch * Math.PI) / 180), eaves = Math.min(...m.shapes.filter((d) => d.role === 'roofBoarding').flatMap((d) => d.bottom.map((q) => q[2])));
      for (const d of m.shapes.filter((x) => ['trussTopChord', 'hipJack', 'hipRafter'].includes(x.role))) for (const q of [...d.bottom, ...d.top]) {
        const e = Math.min(q[0] - x0, x1 - q[0], q[1] - y0, y1 - q[1]), top = eaves + e * tan;
        if (q[2] > top + 30 * tan) { fail(`hip roof: ${d.name} ${Math.round(q[2] - top)} mm through the roof at ${q.map(Math.round)}`); break; }
      }
      if (W <= D) fail('hip roof: the template has no ridge');
    }
    for (const [name, f, want] of [
      ['ridge along the short side', (p) => { p.building.roof.ridge = 'y'; }, /turn the ridge/],
      ['ridge beam', (p) => { p.building.roof.structure = 'ridge_beam'; }, /factory trusses/],
      ['loft', (p) => { p.building.roof.loft = { hatch: [0, 0] }; }, /storage loft/],
      ['raised heel', (p) => { p.building.roof.heel = 200; }, /raised heel/],
      ['interior support', (p) => { p.building.roof.trussSupport = 'interior'; }, /interior support/],
    ]) { const m = run(make(f), cat, rules).model; if (m.exception || !m.messages.some((x) => x.type === 'error' && x.code === 'roof.hip' && want.test(x.text))) fail(`hip roof, ${name}: not refused with its reason`); }
    // two storeys, a garage and an L-shaped plan: built, or refused with the reason; never an exception
    const two = project.twoStorey(); two.building.roof.shape = 'hip'; two.building.roof.structure = 'trusses'; delete two.building.roof.loft;
    for (const m of run(two, cat, rules).model.messages) if (m.type !== 'info') fail(`hip roof on two storeys: [${m.type}] ${m.text}`);
    for (const k of ['extensionHouse', 'garageHouse', 'annexHouse', 'storeyAndHalf', 'storeyAndHalfTie']) { if (!project[k]) continue; const p = project[k](); p.building.roof.shape = 'hip'; const m = run(p, cat, rules).model; if (m.exception) fail(`hip roof on ${k}: ${m.exception.message}`); }
  }],
];

/** Area of a flat polygon in space. */
function polyArea(P) {
  let n = [0, 0, 0];
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; n = [n[0] + a[1] * b[2] - a[2] * b[1], n[1] + a[2] * b[0] - a[0] * b[2], n[2] + a[0] * b[1] - a[1] * b[0]]; }
  return Math.hypot(...n) / 2;
}
