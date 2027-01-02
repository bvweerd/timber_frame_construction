// A linear plane frame by the direct stiffness method: beam elements (axial, shear-rigid bending) between nodes,
// each end rigid or hinged (a hinged end gets its own rotation, so no moment passes), supports on any degree of
// freedom, nodal loads and a vertical load per horizontal length on an element (snow and dead load of a roof, which
// act per m² of plan). Used for a rafter pair with a collar tie (hanbjälke) on a floor as tie: statically
// indeterminate, so the three-hinged formulas no longer hold. Units: N, mm.

/**
 * @param {{ nodes: number[][], elements: { i: number, j: number, E: number, A: number, I: number, hingeI?: boolean,
 *   hingeJ?: boolean, qz?: number }[], supports: { node: number, x?: boolean, z?: boolean, r?: boolean }[],
 *   loads?: { node: number, fx?: number, fz?: number }[] }} o
 *   nodes [x, z] (z up) · qz: load per mm of horizontal projection, downwards positive (N/mm)
 * @returns {{ u: number[][], el: { N: number, Vi: number, Vj: number, Mi: number, Mj: number, L: number, M: (s: number) => number,
 *   w: (s: number) => number, Fi: number[], Fj: number[] }[], R: number[][] }}
 *   el: per element the axial force N (tension positive), the end moments (sagging positive) and M(s), w(s) along it
 *   (s from i, w across the element relative to its chord, positive to the left of i → j), Fi, Fj the forces of the
 *   nodes on its ends in global x, z; R the support reactions
 */
export const solveFrame = (o) => frameSolver(o)(o);

/**
 * The same frame under several loads: the stiffness is worked out once. The function it returns takes the nodal loads, and `qz` per element
 * where that differs from the element's own. @param {Omit<Parameters<typeof solveFrame>[0], 'loads'>} o
 * @returns {(l: { loads?: { node: number, fx?: number, fz?: number }[], qz?: (number | undefined)[] }) => ReturnType<typeof solveFrame>}
 */
export function frameSolver(o) {
  const nN = o.nodes.length;
  let nd = 3 * nN;
  // rotation DOF of each element end: the node's own, or a fresh one for a hinge
  const ends = o.elements.map((e) => [e.hingeI ? nd++ : 3 * e.i + 2, e.hingeJ ? nd++ : 3 * e.j + 2]);
  const K = Array.from({ length: nd }, () => new Float64Array(nd));
  const geo = o.elements.map((e, k) => {
    const [xi, zi] = o.nodes[e.i], [xj, zj] = o.nodes[e.j], L = Math.hypot(xj - xi, zj - zi), c = (xj - xi) / L, s = (zj - zi) / L;
    const dofs = [3 * e.i, 3 * e.i + 1, ends[k][0], 3 * e.j, 3 * e.j + 1, ends[k][1]];
    // local stiffness [u1 v1 θ1 u2 v2 θ2]
    const a = (e.E * e.A) / L, b = (12 * e.E * e.I) / L ** 3, d = (6 * e.E * e.I) / L ** 2, f = (4 * e.E * e.I) / L, g = (2 * e.E * e.I) / L;
    const kl = [[a, 0, 0, -a, 0, 0], [0, b, d, 0, -b, d], [0, d, f, 0, -d, g], [-a, 0, 0, a, 0, 0], [0, -b, -d, 0, b, -d], [0, d, g, 0, -d, f]];
    const T = [[c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1]];
    // Tᵀ · kl · T, written out
    const Tt = tr(T), x = a * c * c + b * s * s, y = (a - b) * c * s, z = a * s * s + b * c * c, m = d * s, n = d * c;
    const kg = [[x, y, -m, -x, -y, -m], [y, z, n, -y, -z, n], [-m, n, f, m, -n, g], [-x, -y, m, x, y, m], [-y, -z, -n, y, z, -n], [-m, n, g, m, -n, f]];
    for (let p = 0; p < 6; p++) for (let r = 0; r < 6; r++) K[dofs[p]][dofs[r]] += kg[p][r];
    return { L, c, s, dofs, kl, T, Tt, E: e.E, I: e.I };
  });
  const fixed = new Set();
  for (const sp of o.supports) { if (sp.x) fixed.add(3 * sp.node); if (sp.z) fixed.add(3 * sp.node + 1); if (sp.r) fixed.add(3 * sp.node + 2); }
  // a node rotation no rigid end uses (all its ends hinged) has no stiffness: hold it
  const used = new Set(ends.flat());
  for (let n = 0; n < nN; n++) if (!used.has(3 * n + 2)) fixed.add(3 * n + 2);
  const free = [...Array(nd).keys()].filter((x) => !fixed.has(x));
  const lu = factor(free.map((p) => { const from = K[p], to = new Float64Array(free.length); for (let i = 0; i < to.length; i++) to[i] = from[free[i]]; return to; }));
  return ({ loads, qz }) => {
    const F = new Float64Array(nd), under = geo.map((g, k) => {
      // the vertical load per horizontal length: per element length qz |c|, across (local v) −qz |c| c, along −qz |c| s
      const { L, c, s } = g, q = qz?.[k] ?? o.elements[k].qz ?? 0, qv = -q * Math.abs(c) * c, qa = -q * Math.abs(c) * s;
      const fef = [qa * L / 2, qv * L / 2, qv * L * L / 12, qa * L / 2, qv * L / 2, -qv * L * L / 12];   // equivalent nodal loads (local)
      mulv(g.Tt, fef).forEach((x, p) => { F[g.dofs[p]] += x; });
      return { fef, qv };
    });
    for (const l of loads ?? []) { F[3 * l.node] += l.fx ?? 0; F[3 * l.node + 1] += l.fz ?? 0; }
    const U = new Float64Array(nd), sol = back(lu, free.map((p) => F[p]));
    free.forEach((p, k) => { U[p] = sol[k]; });
    const R = o.supports.map((sp) => {
      const row = (p) => K[p].reduce((t, kpr, r) => t + kpr * U[r], 0) - F[p];
      return [sp.x ? row(3 * sp.node) : 0, sp.z ? row(3 * sp.node + 1) : 0];
    });
    const el = geo.map((g, k) => {
      const { fef, qv } = under[k];
      const ul = mulv(g.T, g.dofs.map((p) => U[p]));
      const f = g.kl.map((row, p) => row.reduce((t, x, r) => t + x * ul[r], 0) - fef[p]);
      // end forces on the element: f[0], f[3] axial; f[1], f[4] shear; f[2], f[5] moments (anticlockwise positive)
      const N = f[3], Vi = f[1], Mi = -f[2];   // sagging positive: M(s) = Mi + Vi s + qv s² / 2
      const M = (s) => Mi + Vi * s + (qv * s * s) / 2;
      // across the chord: the Hermite shape of the end rotations relative to the chord, plus the load between the ends
      const th1 = ul[2] - (ul[4] - ul[1]) / g.L, th2 = ul[5] - (ul[4] - ul[1]) / g.L;
      const w = (s) => { const x = s / g.L; return g.L * (th1 * x * (1 - x) ** 2 - th2 * x * x * (1 - x)) + (qv * s * s * (g.L - s) ** 2) / (24 * g.E * g.I); };
      const fg = mulv(g.Tt, f);
      return { N, Vi, Vj: Vi + qv * g.L, Mi, Mj: M(g.L), L: g.L, M, w, Fi: [fg[0], fg[1]], Fj: [fg[3], fg[4]] };
    });
    const u = o.nodes.map((_, n) => [U[3 * n], U[3 * n + 1], U[3 * n + 2]]);
    return { u, el, R };
  };
}

const tr = (A) => A[0].map((_, j) => A.map((r) => r[j]));
const mulv = (A, v) => A.map((r) => { let t = 0; for (let k = 0; k < r.length; k++) t += r[k] * v[k]; return t; });

/** Gaussian elimination with partial pivoting: the matrix once (in place), then any number of right-hand sides. @param {Float64Array[]} M */
function factor(M) {
  const n = M.length, swaps = new Array(n);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
    [M[k], M[p]] = [M[p], M[k]]; swaps[k] = p;
    const K = M[k];
    if (Math.abs(K[k]) < 1e-12) throw new Error('solveFrame: the frame is a mechanism');
    // the factors stay in the column they cleared (whole rows are swapped, so they move along)
    for (let i = k + 1; i < n; i++) { const I = M[i], f = I[k] / K[k]; if (f) for (let j = k + 1; j < n; j++) I[j] -= f * K[j]; I[k] = f; }
  }
  return { M, swaps };
}
function back({ M, swaps }, b) {
  const n = b.length, x = b.slice();
  for (let k = 0; k < n; k++) { const p = swaps[k]; [x[k], x[p]] = [x[p], x[k]]; }
  for (let k = 0; k < n; k++) for (let i = k + 1; i < n; i++) x[i] -= M[i][k] * x[k];
  for (let i = n - 1; i >= 0; i--) { let t = 0; for (let j = i + 1; j < n; j++) t += M[i][j] * x[j]; x[i] = (x[i] - t) / M[i][i]; }
  return x;
}
