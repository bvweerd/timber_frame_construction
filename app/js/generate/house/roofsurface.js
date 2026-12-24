// The surface of a hip roof over a plan made of overlapping rectangles (an L: the main part and its wing), all in one
// frame (a, c) and at one pitch: each rectangle has its own hip roof, out to its eaves (the rectangle with the
// overhang), and the roof is the highest of them at every point. Where two of them meet at the same height in one plane
// (the outer walls in line) the lower index owns the plane. Out: the faces as convex pieces in plan with the edge they
// fall to, and the lines of the roof – ridges, hips and valleys – where its surface folds. Heights as distances
// (mm above the eaves, times the tangent of the pitch).

const EPS = 0.5;

/** The four sides of a rectangle as half-planes: the distance in from the side d(p) = n·p + k. */
function sides(r) {
  return [
    { n: [0, 1], k: -r.c0, fall: [0, -1], key: 'c0' },
    { n: [0, -1], k: r.c1, fall: [0, 1], key: 'c1' },
    { n: [1, 0], k: -r.a0, fall: [-1, 0], key: 'a0' },
    { n: [-1, 0], k: r.a1, fall: [1, 0], key: 'a1' },
  ];
}
const val = (s, p) => s.n[0] * p[0] + s.n[1] * p[1] + s.k;
const inRect = (r, p) => p[0] > r.a0 - EPS && p[0] < r.a1 + EPS && p[1] > r.c0 - EPS && p[1] < r.c1 + EPS;

/** The part of a convex polygon where f(p) ≥ 0 (f affine). */
export function clipHalf(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out.filter((p, i, a) => Math.hypot(p[0] - a[(i + 1) % a.length][0], p[1] - a[(i + 1) % a.length][1]) > 0.1);
}
export const area = (q) => Math.abs(q.reduce((s, p, i) => { const r = q[(i + 1) % q.length]; return s + p[0] * r[1] - r[0] * p[1]; }, 0)) / 2;

/**
 * @param {{ a0: number, a1: number, c0: number, c1: number }[]} plan the rectangles (outside of the framing)
 * @param {number} ov the overhang
 */
export function roofSurface(plan, ov) {
  const rects = plan.map((r) => ({ a0: r.a0 - ov, a1: r.a1 + ov, c0: r.c0 - ov, c1: r.c1 + ov }));
  const S = rects.map(sides);
  /** The height of rectangle i's own roof at p (−∞ outside it). */
  const own = (i, p) => (inRect(rects[i], p) ? Math.min(...S[i].map((s) => val(s, p))) : -Infinity);
  const height = (p) => Math.max(...rects.map((_, i) => own(i, p)));
  /** Which plane of which rectangle the roof is at p: the highest, the lower index on a tie. */
  const owner = (p) => {
    let best = null;
    rects.forEach((r, i) => { if (!inRect(r, p)) return; const k = S[i].map((s) => val(s, p)), m = Math.min(...k); if (!best || m > best.h + EPS) { const t = S[i][k.indexOf(m)]; best = { i, side: k.indexOf(m), h: m, s: t, plane: `${t.n}|${Math.round(t.k)}` }; } });
    return best;
  };
  // faces: the plan of each plane of each rectangle's own hip roof, less where another rectangle stands higher or
  // takes the same plane first (a convex region: inside it and above this plane on all its four sides)
  const faces = [];
  rects.forEach((r, i) => S[i].forEach((s, k) => {
    let face = [[r.a0, r.c0], [r.a1, r.c0], [r.a1, r.c1], [r.a0, r.c1]];
    for (const t of S[i]) if (t !== s) face = clipHalf(face, (p) => val(t, p) - val(s, p));
    let pieces = face.length > 2 ? [face] : [];
    rects.forEach((q, j) => {
      if (j === i) return;
      // the hidden part: inside q and q's roof over this plane (≥ on a tie when q comes first)
      const tie = j < i ? EPS : -EPS, cut = [(p) => val(sides(q)[0], p), (p) => val(sides(q)[1], p), (p) => val(sides(q)[2], p), (p) => val(sides(q)[3], p)].map((f) => (p) => f(p) - val(s, p) + tie);
      const bounds = [(p) => p[0] - q.a0, (p) => q.a1 - p[0], (p) => p[1] - q.c0, (p) => q.c1 - p[1]];
      const hidden = [...bounds, ...cut];
      // pieces minus the convex hidden region: for each of its half-planes the part outside it and inside the earlier ones
      pieces = pieces.flatMap((P) => hidden.map((f, m) => {
        let x = clipHalf(P, (p) => -f(p));
        for (let l = 0; l < m && x.length > 2; l++) x = clipHalf(x, hidden[l]);
        return x;
      })).filter((x) => x.length > 2 && area(x) > 100);
    });
    for (const poly of merged(pieces.filter((x) => area(x) > 100)).filter((x) => area(x) > 2e4)) faces.push({ rect: i, side: s.key, fall: s.fall, edge: s, poly });
  }));
  return { rects, faces, height, owner, lines: () => lines(rects, owner, height) };
}

/** The convex hull of points (monotone chain). */
function hull(pts) {
  const P = [...pts].sort((p, q) => p[0] - q[0] || p[1] - q[1]), x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && x(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(P), ...half([...P].reverse())];
}

/** Pieces of one plane joined again wherever two of them make one convex polygon. */
function merged(pieces) {
  const out = [...pieces];
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < out.length && !again; i++) for (let j = i + 1; j < out.length && !again; j++) {
      const H = hull([...out[i], ...out[j]]);
      if (Math.abs(area(H) - area(out[i]) - area(out[j])) < 2e4) { out[i] = H; out.splice(j, 1); again = true; }
    }
  }
  return out;
}

/** Where the surface folds along a candidate segment: the runs of it where the planes on its two sides differ. */
/** @param {any} owner @param {number[][]} seg @param {string} kind @param {number} [n] */
function creases(owner, seg, kind, n = 240) {
  const [p, q] = seg;
  const at = (s, m) => s.n[0] * m[0] + s.n[1] * m[1] + s.k;
  const d = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(...d), u = [d[0] / L, d[1] / L], side = [-u[1] * 30, u[0] * 30], out = [];
  let from = null;
  for (let i = 0; i <= n; i++) {
    const t = Math.min(L - 1, Math.max(1, (L * i) / n)), m = [p[0] + u[0] * t, p[1] + u[1] * t];
    const A = owner([m[0] + side[0], m[1] + side[1]]), B = owner([m[0] - side[0], m[1] - side[1]]);
    const pb = [m[0] - side[0], m[1] - side[1]];
    // a ridge or hip: the surface is the lower of the two planes there; a valley: the higher
    const fold = !!A && !!B && A.plane !== B.plane && (at(A.s, pb) > B.h + 1) === (kind !== 'valley');
    if (fold && from == null) from = t;
    if ((!fold || i === n) && from != null) { const to = fold ? L : (L * (i - 1)) / n; if (to - from > 60) out.push({ kind, line: [[p[0] + u[0] * from, p[1] + u[1] * from], [p[0] + u[0] * to, p[1] + u[1] * to]] }); from = null; }
  }
  return out;
}

/** Ridges, hips and valleys of the surface: candidates from each rectangle and each inner corner, kept where they fold. */
function lines(rects, owner, height) {
  const out = [];
  for (const r of rects) {
    const W = r.c1 - r.c0, L = r.a1 - r.a0, along = L >= W, h = Math.min(W, L) / 2;
    const ridge = along ? [[r.a0 + h, (r.c0 + r.c1) / 2], [r.a1 - h, (r.c0 + r.c1) / 2]] : [[(r.a0 + r.a1) / 2, r.c0 + h], [(r.a0 + r.a1) / 2, r.c1 - h]];
    if (Math.hypot(ridge[1][0] - ridge[0][0], ridge[1][1] - ridge[0][1]) > 1) out.push(...creases(owner, ridge, 'ridge'));
    for (const c of [[r.a0, r.c0], [r.a0, r.c1], [r.a1, r.c1], [r.a1, r.c0]]) out.push(...creases(owner, [c, along ? (c[0] === r.a0 ? ridge[0] : ridge[1]) : (c[1] === r.c0 ? ridge[0] : ridge[1])], 'hip'));
  }
  // valleys: from each inner corner of the eaves, at 45° into both rectangles
  for (let i = 0; i < rects.length; i++) for (let j = 0; j < rects.length; j++) {
    if (i === j) continue;
    const r = rects[i], q = rects[j];
    for (const a of [r.a0, r.a1]) for (const c of [q.c0, q.c1]) {
      // an inner corner: r's end line meets q's side line inside the other rectangle's span
      if (!(c > r.c0 + 1 && c < r.c1 - 1 && a > q.a0 + 1 && a < q.a1 - 1)) continue;
      const da = a === r.a0 ? 1 : -1, dc = c === q.c0 ? 1 : -1, reach = Math.min(r.a1 - r.a0, q.c1 - q.c0);
      const v = creases(owner, [[a, c], [a + da * reach, c + dc * reach]], 'valley').filter((x) => Math.hypot(x.line[0][0] - a, x.line[0][1] - c) < 100);
      if (v.length) out.push(v[0]);
    }
  }
  // the same line from two rectangles (their outer walls in line) once
  const same = (x, y) => x.kind === y.kind && [0, 1].every((k) => Math.hypot(x.line[k][0] - y.line[k][0], x.line[k][1] - y.line[k][1]) < 60);
  // and a piece of a line that lies on a longer one (the hip of the wing's end inside the main roof's hip)
  const on = (x, p) => { const [a, b] = x.line, L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L; return t > -60 && t < L + 60 && Math.abs(((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / L) < 30; };
  const within = (x, y) => x !== y && x.kind === y.kind && on(x, y.line[0]) && on(x, y.line[1]);
  return out.filter((x, i) => !out.slice(0, i).some((y) => same(x, y)) && !out.some((y) => within(y, x) && !same(x, y))).map((x) => ({ ...x, z: x.line.map(height) }));
}
