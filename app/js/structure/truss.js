// A plane pin-jointed truss by the direct stiffness method: the axial forces of the members and the displacements of
// the nodes under node loads. Each member is an axial spring: k = 1 / (L / EA + slip), slip the sum of the joint
// slips at its two ends (mm/N, nailed gussets: 1 / (n · Kser) per end, EN 1995-1-1 7.1). Units: N, mm.

/**
 * @param {{ nodes: number[][], members: { i: number, j: number, EA: number, slip?: number }[],
 *   supports: { node: number, x: boolean, z: boolean }[], loads: number[][] }} o
 *   nodes [x, z] · loads [node, Fx, Fz] (z up)
 * @returns {{ N: number[], u: number[][] }} N tension positive; u [ux, uz] per node
 */
export function solveTruss({ nodes, members, supports, loads }) {
  const n = nodes.length * 2, K = Array.from({ length: n }, () => new Float64Array(n)), F = new Float64Array(n);
  const geo = members.map((m) => {
    const [x0, z0] = nodes[m.i], [x1, z1] = nodes[m.j], L = Math.hypot(x1 - x0, z1 - z0);
    return { L, c: (x1 - x0) / L, s: (z1 - z0) / L, k: 1 / (L / m.EA + (m.slip ?? 0)) };
  });
  members.forEach((m, e) => {
    const { c, s, k } = geo[e], d = [2 * m.i, 2 * m.i + 1, 2 * m.j, 2 * m.j + 1], v = [-c, -s, c, s];
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) K[d[a]][d[b]] += k * v[a] * v[b];
  });
  for (const [node, fx, fz] of loads) { F[2 * node] += fx; F[2 * node + 1] += fz; }
  const fixed = new Set(supports.flatMap((s) => [...(s.x ? [2 * s.node] : []), ...(s.z ? [2 * s.node + 1] : [])]));
  const free = [...Array(n).keys()].filter((i) => !fixed.has(i));
  const u = new Float64Array(n), x = gauss(free.map((i) => free.map((j) => K[i][j])), free.map((i) => F[i]));
  free.forEach((i, k) => { u[i] = x[k]; });
  const N = members.map((m, e) => {
    const { c, s, k } = geo[e];
    return k * (c * (u[2 * m.j] - u[2 * m.i]) + s * (u[2 * m.j + 1] - u[2 * m.i + 1]));
  });
  return { N, u: nodes.map((_, i) => [u[2 * i], u[2 * i + 1]]) };
}

/** Solve A x = b by Gaussian elimination with partial pivoting. @param {number[][]} A @param {number[]} b */
function gauss(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) throw new Error('Truss: the members do not make a stable truss (singular stiffness).');
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}
