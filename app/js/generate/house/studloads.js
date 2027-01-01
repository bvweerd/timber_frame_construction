// What a stud of a wall carries: the wind on it and the combinations with snow, floor and dead load (EN 1990 6.10a/b), shared by
// the studs of a wall (stability.js) and those at the ends of the braced panels (endstuds.js).

/** Net wind pressure on a stud near a corner (kN/m²): zone A outside, the internal pressure with it. */
export const studWind = (S, q) => q.qp * (Math.abs(S.wind.cpe.A) + S.wind.cpi.pressure);

/** The combinations of a stud: N of G and Q (kN), wind q (kN/m) across it, the duration of the imposed load. */
export function studCombos(h, G, Q, qw, line) {
  const S = h.rules.structure, C = S.combination, W = S.wind, gd = S.safety.gamma_d[h.loads.safetyClass];
  const psi0 = line.floor ? Math.max(h.loads.snow.psi0, S.imposed.floor.psi0) : h.loads.snow.psi0;
  return [
    { name: 'snow leading, wind', N: gd * (C.g_610b * G + C.q * Q), q: gd * C.q * W.psi0 * qw, duration: W.duration },
    { name: 'wind leading, snow', N: gd * (C.g_610b * G + C.q * psi0 * Q), q: gd * C.q * qw, duration: W.duration },
    { name: line.floor ? 'snow and floor' : 'snow', N: gd * Math.max(C.g_610a * G, C.g_610b * G + C.q * Q), q: 0, duration: line.floor ? S.imposed.floor.duration : S.snow.duration },
    { name: 'permanent', N: gd * C.g_610a * G, q: 0, duration: 'permanent' },
  ];
}
