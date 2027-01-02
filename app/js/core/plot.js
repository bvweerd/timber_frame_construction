// The plot (tomt) round a house, in plan coordinates: the site settings, else an assumed 25 × 32 m centred on the
// house – 60 × 70 m (4 200 m²) where it has its own sewage or well: a plot in the country, where the municipalities
// usually ask 30-50 m between the well and the bed and often 2 000 m² or more (practice, verify).
// Shared by the site plan (output/permitsite.js) and the own sewage and well (generate/house/ownsupply.js).

export const DEFAULT_PLOT = { width: 25000, depth: 32000, x: 0, y: 0 }, RURAL_PLOT = { width: 60000, depth: 70000 };

/**
 * The boundary points as typed (site.plot.points: a line per point, east north and, where known, the level, in m as on the
 * municipality's map). The Swedish order north east (SWEREF 99: 6–7 million north) is seen and turned round.
 * @param {any} text @returns {number[][]} [east, north, level?] in m
 */
export function mapPoints(text) {
  return String(text ?? '').split(/\n/).map((l) => (l.replace(/(\d),(\d)/g, '$1.$2').match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)).filter((q) => q.length > 1)
    .map(([a, b, z]) => { const p = a > 3e6 && b < 2e6 ? [b, a] : [a, b]; return z == null ? p : [...p, z]; });
}

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
/** Do two sides of a closed polygon cross? */
const tangled = (P) => P.some((a, i) => P.some((c, j) => {
  const n = P.length; if (j <= i || (j + 1) % n === i || (i + 1) % n === j) return false;
  const b = P[(i + 1) % n], d = P[(j + 1) % n];
  return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
}));
const signed = (P) => P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** The plane through the levels of the points by least squares: (p) => level, or null with fewer than three levels or all in line. */
function plane(P) {
  const L = P.filter((p) => p[2] != null), n = L.length; if (n < 3) return null;
  const m = [0, 1, 2].map((k) => L.reduce((t, p) => t + p[k], 0) / n), S = (i, j) => L.reduce((t, p) => t + (p[i] - m[i]) * (p[j] - m[j]), 0);
  const xx = S(0, 0), yy = S(1, 1), xy = S(0, 1), det = xx * yy - xy * xy; if (!(det > 1e-6 * xx * yy)) return null;
  const a = (S(0, 2) * yy - S(1, 2) * xy) / det, b = (S(1, 2) * xx - S(0, 2) * xy) / det;
  return ([x, y]) => m[2] + a * (x - m[0]) + b * (y - m[1]);
}

/**
 * The plot in plan coordinates: its bounding box, its boundary points when they are entered (poly, counterclockwise, turned by
 * the direction of north, the middle of the house at site.plot.house or in the middle of the plot) and the levels at the
 * corners of the box (from the points: the plane that fits them best).
 * @param {number[][]} outline the house @param {any} prj
 * @returns {{ x0: number, y0: number, x1: number, y1: number, assumed: boolean, poly: number[][] | null, levels: any, problem?: string }}
 */
export function plotOf(outline, prj) {
  const S = prj.building?.services ?? {}, own = S.sewage === 'own' || S.water === 'well', site = prj.site?.plot ?? {};
  const usual = { ...DEFAULT_PLOT, ...(own ? RURAL_PLOT : {}) }, p = { ...usual, ...site }, xs = outline.map((q) => q[0]), ys = outline.map((q) => q[1]);
  // what is not a number (a damaged link) counts as not given
  for (const k of ['width', 'depth', 'x', 'y']) p[k] = Number.isFinite(Number(p[k])) && (k === 'x' || k === 'y' || Number(p[k]) > 0) ? Number(p[k]) : usual[k] ?? 0;
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2, cx = mx + p.x, cy = my + p.y;
  const M = mapPoints(site.points), typed = String(site.points ?? '').trim() !== '', problem = !typed ? undefined : M.length < 3 ? 'few' : tangled(M) || Math.abs(signed(M)) < 1 ? 'tangled' : undefined;
  if (typed && !problem) {
    const at = mapPoints(site.house)[0] ?? centroid(M), a = ((prj.site?.north ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    // east is (cos, −sin) and north (sin, cos) of the plan where north lies `a` clockwise from up
    const turned = M.map(([e, n, z]) => { const de = (e - at[0]) * 1000, dn = (n - at[1]) * 1000, q = [mx + de * c + dn * s, my - de * s + dn * c]; return z == null ? q : [...q, z]; });
    const P = signed(turned) < 0 ? turned.reverse() : turned, X = P.map((q) => q[0]), Y = P.map((q) => q[1]), box = { x0: Math.min(...X), y0: Math.min(...Y), x1: Math.max(...X), y1: Math.max(...Y) }, f = plane(P);
    return { ...box, assumed: false, poly: P, levels: f && { sw: f([box.x0, box.y0]), se: f([box.x1, box.y0]), ne: f([box.x1, box.y1]), nw: f([box.x0, box.y1]) } };
  }
  const g = site.levels, all = g && ['sw', 'se', 'ne', 'nw'].every((k) => g[k] != null);
  return { x0: cx - p.width / 2, x1: cx + p.width / 2, y0: cy - p.depth / 2, y1: cy + p.depth / 2, assumed: !(site.width && site.depth), poly: null, levels: all ? g : null, ...(problem ? { problem } : {}) };
}

function centroid(P) {
  const A = signed(P), k = P.map((p, i) => { const q = P[(i + 1) % P.length], w = p[0] * q[1] - q[0] * p[1]; return [(p[0] + q[0]) * w, (p[1] + q[1]) * w]; });
  // relative to the first point: map coordinates are millions of metres, their products lose the decimals
  if (Math.abs(P[0][0]) + Math.abs(P[0][1]) > 1e-9) { const c = centroid(P.map((p) => [p[0] - P[0][0], p[1] - P[0][1]])); return [c[0] + P[0][0], c[1] + P[0][1]]; }
  return [k.reduce((t, x) => t + x[0], 0) / (6 * A), k.reduce((t, x) => t + x[1], 0) / (6 * A)];
}

/** The corners of the plot, counterclockwise from the south-west one. */
export const plotCorners = (Q) => Q.poly ?? [[Q.x0, Q.y0], [Q.x1, Q.y0], [Q.x1, Q.y1], [Q.x0, Q.y1]];

/** Does a point of the plan lie on the plot? */
export function inPlot(Q, p) {
  const [x, y] = p;
  if (!Q.poly) return x >= Q.x0 && x <= Q.x1 && y >= Q.y0 && y <= Q.y1;
  return Q.poly.reduce((on, a, i) => { const b = Q.poly[(i + 1) % Q.poly.length]; return (a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !on : on; }, false);
}

/** How far from p to the boundary in the direction n (mm; along a box negative past it, as measured to that side). */
export function toBoundary(Q, p, n) {
  if (!Q.poly) return n[0] ? (n[0] > 0 ? Q.x1 - p[0] : p[0] - Q.x0) : n[1] > 0 ? Q.y1 - p[1] : p[1] - Q.y0;
  const hits = Q.poly.flatMap((a, i) => {
    const b = Q.poly[(i + 1) % Q.poly.length], u = [b[0] - a[0], b[1] - a[1]], den = n[0] * u[1] - n[1] * u[0]; if (Math.abs(den) < 1e-9) return [];
    const w = [a[0] - p[0], a[1] - p[1]], t = (w[0] * u[1] - w[1] * u[0]) / den, k = (w[0] * n[1] - w[1] * n[0]) / den;
    return t > 0 && k >= 0 && k <= 1 ? [t] : [];
  });
  return hits.length ? Math.min(...hits) : 0;
}

/** The side of the plot towards the road (left, right, top, bottom): of a plot by its points the longest that faces that way. @returns {number[][]} its two ends */
export function roadSide(Q, road) {
  const C = plotCorners(Q), n = { left: [-1, 0], right: [1, 0], bottom: [0, -1], top: [0, 1] }[road] ?? [0, -1];
  const sides = C.map((a, i) => { const b = C[(i + 1) % C.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { ends: [a.slice(0, 2), b.slice(0, 2)], L, dot: ((b[1] - a[1]) * n[0] - (b[0] - a[0]) * n[1]) / L }; });
  const facing = sides.filter((x) => x.dot > 0.7), list = facing.length ? facing : sides;
  return list.reduce((x, y) => (facing.length ? y.L > x.L : y.dot > x.dot) ? y : x).ends;
}

/** The shortest distance from the points F to a side a–b: { d, from, to }, to the foot of the square on it (or its nearer end). */
export function toSide(F, side) {
  const [a, b] = side, u = [b[0] - a[0], b[1] - a[1]], L2 = u[0] * u[0] + u[1] * u[1] || 1;
  return F.map((p) => { const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / L2)), to = [a[0] + k * u[0], a[1] + k * u[1]]; return { d: Math.hypot(p[0] - to[0], p[1] - to[1]), from: p, to, square: k > 0 && k < 1 }; })
    .reduce((x, y) => (y.d < x.d - 0.5 ? y : x));
}

/** What the project still lacks about the plot: { size, levels } true when known. @param {any} prj */
export function plotKnown(prj) {
  const Q = plotOf([[0, 0], [1, 1]], prj);
  return { size: !Q.assumed, levels: !!Q.levels };
}

/**
 * The soakaway (*stenkista*) of the stormwater: 4.5 m in from the corner of the plot where the existing ground is lowest
 * (site.plot.levels, or the levels of the points), else from the south-west corner – a proposal. @param {number[][]} outline @param {any} prj
 * @returns {number[]}
 */
export function soakawayOf(outline, prj) {
  const Q = plotOf(outline, prj), g = Q.levels, keys = ['sw', 'se', 'ne', 'nw'];
  if (Q.poly) {
    const at = (p) => (g ? g.sw + ((g.se - g.sw) * (p[0] - Q.x0)) / (Q.x1 - Q.x0) + ((g.nw - g.sw) * (p[1] - Q.y0)) / (Q.y1 - Q.y0) : p[0] + p[1]);
    return inset(Q, Q.poly.reduce((a, p) => (at(p) < at(a) ? p : a)), 4500);
  }
  const low = g ? keys.reduce((a, k) => (g[k] < g[a] ? k : a)) : 'sw';
  return [low[1] === 'w' ? Q.x0 + 4500 : Q.x1 - 4500, low[0] === 's' ? Q.y0 + 4500 : Q.y1 - 4500];
}

/** A place d (mm) from both sides at a corner of a plot by its points, on the bisector (towards the middle where that leaves the plot). */
export function inset(Q, corner, d) {
  const P = Q.poly, i = P.findIndex((p) => p[0] === corner[0] && p[1] === corner[1]), n = P.length, dir = (q) => { const u = [q[0] - corner[0], q[1] - corner[1]], L = Math.hypot(...u) || 1; return [u[0] / L, u[1] / L]; };
  const a = dir(P[(i + 1) % n]), b = dir(P[(i + n - 1) % n]), sin = Math.abs(a[0] * b[1] - a[1] * b[0]), at = sin > 0.2 ? [corner[0] + ((a[0] + b[0]) * d) / sin, corner[1] + ((a[1] + b[1]) * d) / sin] : null;
  if (at && inPlot(Q, at)) return at;
  const c = centroid(P), u = dir(c); return [corner[0] + u[0] * d * 1.5, corner[1] + u[1] * d * 1.5];
}

/** The rooms of every storey, and the people the bedrooms sleep (one more than the bedrooms, at least two). @param {any} prj */
export function peopleOf(prj) {
  const B = prj.building, rooms = [...(B.rooms ?? []), ...(B.storeys ?? []).flatMap((s) => s.rooms ?? [])];
  return { rooms, people: Math.max(2, rooms.filter((r) => /^bedroom/.test(r.type ?? '')).length + 1) };
}
