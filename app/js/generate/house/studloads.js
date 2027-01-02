// What a stud of a wall carries: the wind on it and the combinations with snow, floor and dead load (EN 1990 6.10a/b), shared by
// the studs of a wall (stability.js) and those at the ends of the braced panels (endstuds.js).

/** Net wind pressure on a stud near a corner (kN/m²): zone A outside, the internal pressure with it. */
export const studWind = (S, q) => q.qp * (Math.abs(S.wind.cpe.A) + S.wind.cpi.pressure);

/**
 * Where the user removed or moved studs (pins) the others carry more than their spacing: the widest strip of wall on one stud (mm,
 * half the way to the next full one on both sides) and the heaviest load of what lands on the top plate beside it, shared by the two studs
 * it stands between. Null without such a pin: the grid and its extra studs (frame.js) keep to the spacing.
 * @param {any} h @param {any} w wall @param {any[]} ref the members of its load-bearing layer
 */
export function pinnedBay(h, w, ref) {
  if (!(h.project.pins ?? []).some((/** @type {any} */ p) => p.wall === w.id && (p.kind === 'stud.remove' || p.kind === 'stud.move'))) return null;
  const all = ref.filter((m) => /[sS]tud$|trimmer/.test(m.role) && m.role !== 'jackStud' && m.u1 - m.u0 < 100 && m.z1 - m.z0 > 1000).map((m) => ({ u: (m.u0 + m.u1) / 2, king: m.role === 'kingStud' || m.role === 'trimmer' })).sort((a, b) => a.u - b.u);
  let width = 0, G = 0, Q = 0;
  for (let i = 1; i + 1 < all.length; i++) {
    if (all[i].king) continue;   // beside an opening: sideStuds
    const a = all[i - 1].u, u = all[i].u, c = all[i + 1].u; width = Math.max(width, (c - a) / 2);
    const on = (w.landings ?? []).filter((/** @type {any} */ x) => x.u > a && x.u < c).map((/** @type {any} */ x) => ({ f: x.u < u ? (x.u - a) / (u - a) : (c - x.u) / (c - u), x }));
    const g = on.reduce((/** @type {number} */ s, /** @type {any} */ y) => s + y.f * y.x.G, 0), q = on.reduce((/** @type {number} */ s, /** @type {any} */ y) => s + y.f * y.x.Q, 0);
    if (g + q > G + Q) { G = g; Q = q; }
  }
  // the strip beside the king studs of an opening reaches to the next stud
  const beside = (/** @type {number} */ u, /** @type {number} */ dir) => { const next = all.filter((x) => !x.king && (x.u - u) * dir > 1).map((x) => Math.abs(x.u - u)); return next.length ? Math.min(...next) : 0; };
  return { width, G, Q, beside };
}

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
