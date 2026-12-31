// The loads and bearings in the order of bought trusses (*takstolar*): the same lines for a gable, hip, L-shaped,
// mono-pitch and attic-truss roof, so that no order leaves out what the truss maker needs. The geometry stands in the
// line of each roof (roof.js, hiproof.js, hipl.js, monoroof.js, attictruss.js).
import { solarLoad } from './solar.js';
import { refOf } from './plan.js';
import { chordClass, uls } from './chordbearing.js';
import { GIRDER, hipLandings } from './hiproof.js';
import { valleyField } from './valley.js';

const n2 = (x) => x.toFixed(2);

/** The lines, once per roof on bought trusses. @param {any} h the storey under the roof @param {any} R prepared roof */
export function trussOrderLoads(h, R) {
  if (R.siteBuilt || R.ridgeBeam || (R.tie && !R.attic)) return;
  const { b, rules, loads, project } = h, S = rules.structure, sn = loads.snow, site = project.site ?? {}, solar = solarLoad(rules, R.roof), I = S.imposed.floor;
  const f = valleyField(h), plain = sn.mu1 * sn.sk;
  b.infoLine('Truss order, snow', `sk ${sn.sk} kN/m²; on the whole roof s = ${n2(plain)} kN/m² of plan${sn.drift ? `; drifted against ${sn.drift.what}: ${n2(sn.drift.s)} at the step, falling evenly to ${n2(plain)} over ${sn.drift.ls.toFixed(1)} m (EN 1991-1-3 5.3.6)` : ''}${f ? `; in the valleys of the wings: ${n2(f.s)} on the line of the valley, falling evenly to ${n2(plain)} at the ridges beside it (EN 1991-1-3 5.3.4 by analogy, μ2 = ${n2(f.mu)})` : ''}`);
  b.infoLine('Truss order, dead load', `roof ${n2(S.dead_loads.roof[R.roof.covering] ?? S.dead_loads.roof.concrete_tiles)} kN/m² of roof${solar ? ` and solar panels ${n2(solar)} kN/m² of roof` : ''}; ceiling ${project.heated ? S.dead_loads.ceiling.insulated : 0} kN/m²${R.attic ? `; floor ${S.dead_loads.floor_intermediate} and imposed ${(I.q + I.partitions).toFixed(1)} kN/m²` : ''}`);
  b.infoLine('Truss order, wind and classes', `basic wind speed ${site.windSpeed ?? S.wind.default_vb} m/s, terrain category ${site.terrain ?? S.wind.default_terrain}; safety class ${loads.safetyClass}, service class ${loads.serviceClass}`);
  bearings(h, R);
}

/** How wide the timber under the trusses is and what the most loaded truss brings to it. */
function bearings(h, R) {
  const { b } = h, out = [];
  if (R.attic) { const w = (h.levels?.[0] ?? h).walls.find((x) => x.exterior); if (w) b.infoLine('Truss order, bearings', `on the top plates of the eaves walls, ${refOf(w).t} mm wide`); return; }
  let girder = null;
  for (const w of h.walls) {
    const t = refOf(w)?.t, on = (w.landings ?? []).filter((x) => /truss/.test(x.what)).map((x) => uls(h, x.G, x.Q));
    if (on.length) out.push({ w, t, N: Math.max(...on) });
    if ((R.hip || h.strips[0]?.hipL) && w.exterior) for (const x of hipLandings(h, R, w)) if (x.what === GIRDER) { const N = uls(h, x.G, x.Q); if (!girder || N > girder.N) girder = { N, t }; }
  }
  const top = out.reduce((a, x) => (!a || x.N / x.t > a.N / a.t ? x : a), null);
  if (top) b.infoLine('Truss order, bearings', `on the top plates, ${top.t} mm wide; the most loaded truss brings ${top.N.toFixed(1)} kN (ULS) to wall ${top.w.id}`);
  const K = h.leanLedger;
  if (K) b.infoLine('Truss order, bearing on the ledger', `${K.contact} mm of the bottom chord on the ledger at the existing wall, ${K.N.toFixed(1)} kN (ULS) per truss`);
  if (girder) b.infoLine('Truss order, bearing of the girders', `up to ${girder.N.toFixed(1)} kN (ULS) on a plate ${girder.t} mm wide: the girder at least ${Math.max(girderWidth(h, girder), 45 * Math.ceil((R.girderBearing?.mm ?? 0) / 45))} mm thick there (planks of 45 side by side; the top plate asks for ${R.girderBearing?.mm ?? 0} mm), or a steel bearing plate, by the truss maker`);
}

/** The thickness (mm, whole planks) a girder needs across the grain of its bottom chord (EN 1995-1-1 6.1.5). */
export function girderWidth(h, { N, t }) {
  const S = h.rules.structure, T = S.timber, m = T[chordClass(h)], f = (T.k_c_90.discrete.solid * T.kmod[h.loads.serviceClass][S.snow.duration] * m.f_c_90_k) / m.gamma_M;
  return 45 * Math.ceil((N * 1000) / (f * (t + T.bearing_extra_mm)) / 45 - 1e-9);
}
