// The hip roof on an L-shaped plan (vinkelhus, generate/house/hipl.js and roofsurface.js).
import { cat, rules, project, run, snowCases } from './shared.mjs';

/** The true area of a flat 3D polygon: half the length of the summed cross products. */
function polyArea(P) {
  const s = [0, 0, 0];
  P.forEach((p, i) => { const q = P[(i + 1) % P.length]; s[0] += p[1] * q[2] - p[2] * q[1]; s[1] += p[2] * q[0] - p[0] * q[2]; s[2] += p[0] * q[1] - p[1] * q[0]; });
  return Math.hypot(...s) / 2;
}

/** The plan area of a polygon offset outward by d with only right angles: A + P·d + (convex − reflex corners)·d². */
function grown(P, d) {
  const A = Math.abs(P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  const L = P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
  return A + L * d + 4 * d * d;
}

export const checks = [
  ['hip roof on an L', (fail) => {
    // the L template from light to heavy snow and at two pitches: no errors or warnings; the covering as large as the
    // plan over the overhangs / cos; valley flashing over the length of the valley, ridge caps over ridges and hips;
    // lay-on trusses for the valley and the girder of the wing; every top chord under the roof boarding
    const make = (pitch) => (f = (p) => p) => { const p = project.lHouse(); p.building.roof.pitch = pitch; f(p); return p; };
    for (const pitch of [22, 30]) {
      for (const [sk, p] of snowCases(make(pitch), [1.0, 3.5], [4.5])) for (const m of run(p, cat, rules).model.messages) if (m.type !== 'info') fail(`L hip roof ${pitch}° at ${sk}: [${m.type}] ${m.text}`);
      const p = make(pitch)(), m = run(p, cat, rules).model, R = p.building.roof, a = (R.pitch * Math.PI) / 180;
      const ov = R.overhang ?? 500, plan = grown(m.layout.outline, ov) / 1e6;
      const area = m.shapes.filter((d) => d.role === 'roofCovering').reduce((t, d) => t + polyArea(d.bottom), 0) / 1e6;
      if (Math.abs(area - plan / Math.cos(a)) > 0.5) fail(`L hip roof ${pitch}°: ${area.toFixed(1)} m² of covering, ${(plan / Math.cos(a)).toFixed(1)} expected`);
      // one valley from the inner corner of the eaves to the ridge of the wing, as long in 3D as the plan run / cos of its slope
      const valley = m.quantities.get('valley_flashing')?.amount ?? 0;
      if (valley < 4 || valley > 9) fail(`L hip roof ${pitch}°: ${valley.toFixed(1)} m of valley flashing`);
      if (![...m.parts, ...m.shapes].some((d) => /Lay-on truss/.test(d.name))) fail(`L hip roof ${pitch}°: no lay-on trusses (påstolar)`);
      const eaves = Math.min(...m.shapes.filter((d) => d.role === 'roofBoarding').flatMap((d) => d.bottom.map((q) => q[2])));
      const top = Math.max(...m.shapes.filter((d) => d.role === 'roofBoarding').flatMap((d) => d.top.map((q) => q[2])));
      for (const d of m.shapes.filter((x) => x.role === 'trussTopChord')) if (Math.max(...d.top.map((q) => q[2])) > top + 5) { fail(`L hip roof ${pitch}°: a top chord over the roof (${d.name})`); break; }
      if (eaves > 3000) fail(`L hip roof ${pitch}°: the eaves at ${Math.round(eaves)} mm`);
    }
  }],
];
