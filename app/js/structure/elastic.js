// A beam on an elastic bed (Winkler: the pressure under it follows its settlement) and on single springs, by finite
// elements (cubic beam elements, a node under every load): a thickened strip or edge of a slab on EPS under the posts,
// jack studs and trusses that stand on it, and a floor beam on its piers. Checked against the closed solutions of
// Hetényi, Beams on Elastic Foundation (1946), in tools/calc-check.mjs. Units: N and mm.

/**
 * @typedef {{ u: number, G: number, Q: number }} Point a point load (kN, characteristic) at u (mm)
 * @typedef {{ u0: number, u1: number, G: number, Q: number }} Stretch a line load (kN/m) from u0 to u1
 * @typedef {{ L: number, points: Point[], segs: Stretch[], springs?: { u: number, k: number }[], j0?: number, j1?: number, thin?: { u0: number, u1: number, f: number }[], bend?: { u0: number, u1: number, f: number }[] }} Loaded a beam with its loads;
 *   thin: stretches where it has only a share f of the bed (two strips over each other at a corner);
 *   bend: stretches where it is only a share f as stiff in bending (a slab beside its thicker edge)
 *   j0, j1: where the one before and the one after it in a closed line meet it (its ends)
 */

/** Solve K x = f for several right-hand sides, K symmetric with half bandwidth 3 (stored K[i][j − i]); destroys K and F. */
function solve(K, F) {
  const n = K.length, m = 4;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < Math.min(n, i + m); j++) {
    const r = K[i][j - i] / K[i][0]; if (!r) continue;
    for (let k = j; k < Math.min(n, i + m); k++) K[j][k - j] -= r * K[i][k - i];
    for (const f of F) f[j] -= r * f[i];
  }
  for (const f of F) for (let i = n - 1; i >= 0; i--) { let s = f[i]; for (let j = i + 1; j < Math.min(n, i + m); j++) s -= K[i][j - i] * f[j]; f[i] = s / K[i][0]; }
  return F;
}

/**
 * One free beam: its settlement, moment and shear at the nodes for its G, its Q and a unit force (1 kN, down) at each joint.
 * @param {Loaded} o @param {number} EI N·mm² @param {number} k the bed under the beam, N/mm per mm (0: only springs) @param {number} [step]
 */
function respond(o, EI, k, step = 250) {
  const { L } = o, j0 = o.j0 ?? 0, j1 = o.j1 ?? L, inside = (x) => Math.max(0, Math.min(L, x)), must = [0, L, j0, j1, ...o.points.map((p) => inside(p.u)), ...[...o.segs, ...(o.thin ?? []), ...(o.bend ?? [])].flatMap((s) => [inside(s.u0), inside(s.u1)]), ...(o.springs ?? []).map((s) => inside(s.u))].sort((p, q) => p - q);
  const us = [0]; for (const x of must) { const from = us[us.length - 1]; if (x - from < 1) continue; const n = Math.ceil((x - from) / step); for (let i = 1; i <= n; i++) us.push(from + ((x - from) * i) / n); }
  const n = us.length, K = Array.from({ length: 2 * n }, () => [0, 0, 0, 0]), F = Array.from({ length: 4 }, () => new Float64Array(2 * n)), els = [];
  const node = (x) => us.reduce((b, y, i) => (Math.abs(y - inside(x)) < Math.abs(us[b] - inside(x)) ? i : b), 0);
  for (let e = 0; e + 1 < n; e++) {
    const l = us[e + 1] - us[e], mid = (us[e] + us[e + 1]) / 2, share = (list) => list?.find((s) => mid > s.u0 && mid < s.u1)?.f ?? 1, c = (EI * share(o.bend)) / l ** 3, w = (k * l * share(o.thin)) / 420;
    const ke = [[12 * c + 156 * w, (6 * c + 22 * w) * l, -12 * c + 54 * w, (6 * c - 13 * w) * l], [0, (4 * c + 4 * w) * l * l, (-6 * c + 13 * w) * l, (2 * c - 3 * w) * l * l], [0, 0, 12 * c + 156 * w, (-6 * c - 22 * w) * l], [0, 0, 0, (4 * c + 4 * w) * l * l]];
    for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) K[2 * e + i][j - i] += ke[i][j];
    const q = ['G', 'Q'].map((x) => o.segs.reduce((s, y) => s + (mid > y.u0 && mid < y.u1 ? y[x] : 0), 0));   // kN/m = N/mm
    const f = q.map((x) => [(x * l) / 2, (x * l * l) / 12, (x * l) / 2, (-x * l * l) / 12]);
    f.forEach((y, r) => y.forEach((v, i) => { F[r][2 * e + i] += v; }));
    els.push({ ke, f, l });
  }
  for (const p of o.points) { const i = 2 * node(p.u); F[0][i] += p.G * 1000; F[1][i] += p.Q * 1000; }
  const s0 = node(j0), s1 = node(j1); F[2][2 * s0] = 1000; F[3][2 * s1] = 1000;
  for (const s of o.springs ?? []) K[2 * node(s.u)][0] += s.k;
  solve(K, F);
  // the moment (sagging +) and the shear at both ends of every element, from its end forces
  const inner = F.map((d, r) => els.map(({ ke, f }, e) => { const x = [0, 1, 2, 3].map((i) => d[2 * e + i]), S = [0, 1, 2, 3].map((i) => x.reduce((s, y, j) => s + (i <= j ? ke[i][j] : ke[j][i]) * y, 0) - (f[r]?.[i] ?? 0)); return { M0: S[1], M1: -S[3], V0: S[0], V1: -S[2] }; }));
  return { us, s0, s1, w: F.map((d) => us.map((_, i) => d[2 * i])), inner };
}

/** The dense system of the corners of a closed line of beams. */
function gauss(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
  }
  for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c]; b[i] /= A[i][i]; }
  return b;
}

/**
 * Beams on an elastic bed. ring: the beams follow each other around a closed line (the edge of a slab): at each corner
 * they settle together, and bending does not go round the corner (it would be torsion there).
 * @param {Loaded[]} beams @param {{ EI: number, k: number, ring?: boolean, step?: number }} o
 * @returns {{ us: number[], pG: number[], pQ: number[], MG: number[], MQ: number[], VG: number[], VQ: number[], wG: number[], wQ: number[] }[]}
 *   per beam at its nodes: the reaction of the bed (kN/m), the moment (kNm, sagging +, two values a node: before and after
 *   it), the shear (kN, idem) and the settlement (mm) under G and under Q
 */
export function onBed(beams, { EI, k, ring = false, step }) {
  const R = beams.map((o) => respond(o, EI, k, step)), n = beams.length, X = [0, 1].map(() => new Array(n).fill(0));
  if (ring && n > 2) for (const c of [0, 1]) {
    // X[i]: the force the end of beam i gives to the start of the next one; both settle the same there
    const A = Array.from({ length: n }, () => new Array(n).fill(0)), b = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, P = R[i], N = R[j], e = P.s1, s = N.s0;
      A[i][i] += P.w[3][e] + N.w[2][s]; A[i][(i + n - 1) % n] -= P.w[2][e]; A[i][j] -= N.w[3][s];
      b[i] = P.w[c][e] - N.w[c][s];
    }
    X[c] = gauss(A, b);
  }
  return R.map((r, i) => {
    const mix = (f, c) => f(c) + (ring && n > 2 ? X[c][(i + n - 1) % n] * f(2) - X[c][i] * f(3) : 0), w = [0, 1].map((c) => r.us.map((_, j) => mix((q) => r.w[q][j], c)));
    const ends = (key, scale) => [0, 1].map((c) => r.inner[0].flatMap((_, e) => [0, 1].map((s) => mix((q) => r.inner[q][e][`${key}${s}`], c) / scale)));
    const [MG, MQ] = ends('M', 1e6), [VG, VQ] = ends('V', 1000);
    return { us: r.us, wG: w[0], wQ: w[1], pG: w[0].map((x) => x * k), pQ: w[1].map((x) => x * k), MG, MQ, VG, VQ };
  });
}

/**
 * A beam that runs over supports that do not give (piers): the largest moment, shear and the reaction of every support,
 * for a line load and point loads given as design values (kN/m, kN).
 * @param {{ L: number, at: number[], points: { u: number, P: number }[], segs: { u0: number, u1: number, q: number }[] }} o at: the supports
 * @returns {{ M: number, V: number, R: number[] }} kNm, kN
 */
export function overSupports({ L, at, points, segs }) {
  const EI = 1e12, stiff = 1e9;   // the stiffness of the beam does not change M and V on fixed supports
  const [r] = onBed([{ L, points: points.map((p) => ({ u: p.u, G: p.P, Q: 0 })), segs: segs.map((s) => ({ u0: s.u0, u1: s.u1, G: s.q, Q: 0 })), springs: at.map((u) => ({ u, k: stiff })) }], { EI, k: 0 });
  return { M: Math.max(...r.MG.map(Math.abs)), V: Math.max(...r.VG.map(Math.abs)), R: at.map((u) => (r.wG[r.us.reduce((b, y, i) => (Math.abs(y - u) < Math.abs(r.us[b] - u) ? i : b), 0)] * stiff) / 1000) };
}
