// The measures of a carport (docs/carport.md): x across the rows of posts (the roof falls that way), y along them, the ground at
// z = 0, the middle of the building at x = y = 0. The low eaves are at the left (−x).

const RAD = Math.PI / 180;
/** What the knee braces are sawn from: the groups of the catalogue for the shopping list and for the class in the calculation. */
export const BRACE_GROUPS = ['structural'];

/** One check as the results list it: what is asked, what is there, their ratio. */
export const row = (check, ref, value, limit, unit = '') => ({ check, ref, value: Math.round(value * 1000) / 1000, limit: Math.round(limit * 1000) / 1000, u: limit > 0 ? value / limit : value > 0 ? Infinity : 0, unit });

/**
 * Where everything stands for a trial of the sizes. @param {any} c the context (sizing.js) @param {any} t the trial
 * @returns {any} posts: rows and heights; ys the middle of the posts along the row; zU the underside of the rafters at x
 */
export function geometry(c, t) {
  const B = c.project.building, K = c.rules.framing.carport, X = B.length / 2, Y = B.depth / 2, ov = B.roof.overhang, tan = Math.tan(B.roof.pitch * RAD), ca = Math.cos(B.roof.pitch * RAD);
  const { w, d, hb, n, a, brace } = t, tr = t.rafter.width, hr = t.rafter.depth, clear = B.clearHeight;
  const zBeam = clear + hb, zU = (x) => zBeam + (x + X) * tan;                      // the rafter meets the low beam on its outer edge
  const foot = K.pier_above_ground_mm + K.post_above_pier_mm;
  const rows = [{ x0: -X, x1: -X + w, sd: 1 }, { x0: X - w, x1: X, sd: -1 }].map((r) => ({ ...r, xc: (r.x0 + r.x1) / 2, zTop: zU(r.x0), zPost: zU(r.x0) - hb }));
  const axis = (x) => zU(x) + hr / ca / 2;                                           // the middle of the rafter
  const ys = Array.from({ length: n }, (_, i) => -Y + d / 2 + ((2 * Y - d) * i) / (n - 1));
  // the frame rafter lies over the post, flush with the face the brace is on: the outer face of the last post, the front face of the others
  const last = (i) => i === n - 1;
  // (a double frame: a second rafter and brace on the other face)
  const frames = ys.map((y, i) => { const out = last(i) ? 1 : -1, sides = (t.double ? [out, -out] : [out]).map((o) => ({ out: o, face: y + (o * d) / 2, y0: y + (o * d) / 2 - (o > 0 ? tr : 0) })); return { i, y, sides: sides.sort((p, q) => p.y0 - q.y0) }; });
  const yE = /** @type {[number, number]} */ ([-Y - ov, Y + ov]);
  // a brace runs this far past its bolts, measured level: the end distance of a brace that pulls
  const past = brace.end_mm * Math.SQRT1_2;
  return { X, Y, ov, tan, ca, pitch: B.roof.pitch, w, d, hb, tr, hr, n, a, brace, double: !!t.double, zBeam, zU, axis, foot, rows, ys, frames, yE, past, rafters: rafterPlaces(frames, yE, tr, t.spacing), roof: { length: (2 * X + 2 * ov) / ca, depth: yE[1] - yE[0] } };
}

/** The rafters along the beams: one at each end, one over every post (frame), the others between them at most c/c spacing. */
function rafterPlaces(frames, [y0, y1], tr, spacing) {
  const must = [{ y0 }, ...frames.flatMap((f) => f.sides.map((x) => ({ y0: x.y0, frame: f.i }))), { y0: y1 - tr }], out = [must[0]];
  for (let k = 1; k < must.length; k++) {
    const from = must[k - 1].y0, gap = must[k].y0 - from, m = Math.max(1, Math.ceil(gap / spacing - 1e-9));
    for (let j = 1; j < m; j++) out.push({ y0: from + (gap * j) / m });
    out.push(must[k]);
  }
  // the width of the roof that each carries, from the front edge
  const mid = out.map((r) => r.y0 + tr / 2 - y0), D = y1 - y0;
  return out.map((r, i) => ({ ...r, from: i ? (mid[i - 1] + mid[i]) / 2 : 0, to: i < out.length - 1 ? (mid[i] + mid[i + 1]) / 2 : D }));
}

/** The brace across at a row: its bolts on the post and on the rafter, and how far it stays clear of the beam. */
export function crossBrace(g, row) {
  const up = [row.xc + row.sd * g.a, g.axis(row.xc + row.sd * g.a)], low = [row.xc, up[1] - g.a];
  const clear = (row.zPost - (low[1] + g.w / 2)) * Math.SQRT1_2 - Number(g.brace.section.split('x')[1]) / 2;
  return { low, up, clear };
}

/** How far a brace runs past the middle of its bolts on the rafter or beam, measured level. */
export const pastTop = (g) => g.past + g.brace.pitch_mm / 2;

/**
 * The brace along a row at a post: dir the way it goes. Its bolts in the post lie at least 150 mm under those of the brace
 * across, or – where the posts stand too close for that – as far above them, and no longer than the bay leaves room for.
 */
export function longBrace(g, row, i) {
  const axis = row.zTop - g.hb / 2, dir = i === g.n - 1 ? -1 : 1, z = crossBrace(g, row).low[1], under = Math.max(g.a, axis - z + 150), bay = g.ys[1] - g.ys[0], a = under + roomFor(g) <= bay || g.n === 2 ? under : Math.min(g.a, axis - z - 150, bay - roomFor(g));
  return { low: [g.ys[i], axis - a], up: [g.ys[i] + dir * a, axis], dir, a };
}
/** Past the bolts of a brace along the row: its own end, and the nailing plate (100 wide) of the next post. */
const roomFor = (g) => pastTop(g) + 60;

/** The posts with a brace along the row: every bay takes one; the last leans back, so the one before it has none. */
export const longPosts = (g) => (g.n === 2 ? [0, 1] : Array.from({ length: g.n }, (_, i) => i).filter((i) => i !== g.n - 2));

/**
 * How far a brace across reaches into the room at a height z: from the inner face of its post to the underside of the brace (mm).
 * @param {any} g @param {any} row @param {number} z
 */
export const braceReach = (g, row, z) => Math.min(g.a + g.past, Math.max(0, z - crossBrace(g, row).low[1] + (Number(g.brace.section.split('x')[1]) / 2) * Math.SQRT2 - g.w / 2));

/** The width left for the cars at a height z above the ground, between the posts and their braces. */
export const clearWidth = (g, z) => g.rows[1].x0 - g.rows[0].x1 - g.rows.reduce((s, r) => s + braceReach(g, r, z), 0);

/** The braces fit: along a row in their bays, across between the rows and under the angle bracket in the middle of the post. */
export function bracesFit(g, { leg_mm, width_mm }) {
  const bay = g.ys[1] - g.ys[0], a = Math.max(...g.rows.map((q) => longBrace(g, q, 0).a)), low = Math.min(...g.rows.map((q) => longBrace(g, q, 0).a));
  return low > 500 && (g.n === 2 ? 2 * (a + pastTop(g)) + 10 <= bay : a + roomFor(g) <= bay + 1e-6) && 2 * (g.a + pastTop(g)) + 10 <= g.rows[1].xc - g.rows[0].xc && g.rows.every((r) => { const { clear } = crossBrace(g, r); return clear >= 10 && clear * Math.SQRT2 + (g.w - width_mm) / 2 >= leg_mm + 5; });
}
