// An open canopy: a mono-pitch roof on posts without walls (a carport). The wind on it by net pressure coefficients (EN 1991-1-4
// 7.3: down, and up with nothing or a van under it), the horizontal force, and the frames with knee braces that carry it
// to the feet of the posts – the brace joints give way as bolts do (EN 1995-1-1 table 7.1). Pure functions; units
// N, mm in the frame, kN and kN/m² outside it. Rules: structure.yaml canopy.
import { solveFrame } from './frame.js';
import { between } from './loads.js';

/** The coefficients at a pitch, linear between the rows: down (the largest) and up (the lowest of φ = 0 and φ = 1). */
export function canopyCoefficients(S, pitch) {
  const row = (T) => [1, 2, 3, 4].map((k) => between(T.map((r) => [r[0], r[k]]), pitch));
  const M = S.canopy.mono, name = (/** @type {number[]} */ r) => ({ cf: r[0], A: r[1], B: r[2], C: r[3] }), a = row(M.up0), b = row(M.up1);
  return { down: name(row(M.down)), up: name(a.map((x, i) => Math.min(x, b[i]))) };
}

/**
 * Load on one rafter from the wind, kN/m² as the mean over its length: the part of its width in the edge strip takes
 * zone B, the rest zone A with zone C over the two ends. @param {any} S @param {{ A: number, B: number, C: number }} c
 * @param {{ y0: number, y1: number, depth: number }} o the width it carries, measured from the front edge of a roof `depth` deep (mm)
 */
export function rafterCoefficient(S, c, { y0, y1, depth }) {
  const e = S.canopy.edge_share * depth, k = S.canopy.edge_share, inB = Math.max(0, Math.min(y1, e) - y0) + Math.max(0, y1 - Math.max(y0, depth - e)), f = Math.min(1, inB / (y1 - y0));
  return f * c.B + (1 - f) * ((1 - 2 * k) * c.A + 2 * k * c.C);
}

/**
 * The characteristic horizontal force of the wind on the whole canopy (kN), across (along the slope) and along the beams.
 * @param {any} S @param {{ qp: number, pitch: number, c: any, length: number, depth: number, edge: number, beam: number, members: { across: number, along: number } }} o
 *   length × depth of the roof (mm, length on the slope) · edge: height of the roof edge · beam: depth of the beams · members: m²
 *   of post faces in the wind, each way
 */
export function canopyDrag(S, { qp, pitch, c, length, depth, edge, beam, members }) {
  const K = S.canopy, A = (length * depth) / 1e6, sin = Math.sin((pitch * Math.PI) / 180), rub = (/** @type {'across'|'along'} */ d) => (2 * K.friction[d] * A + K.cf_member * members[d]) * qp;
  const slope = Math.max(c.down.cf, -c.up.cf) * qp * A * sin;
  return {
    across: slope + (2 * K.cf_edge * edge + 2 * K.cf_member * beam) * depth * 1e-6 * qp + rub('across'),
    along: K.cf_member * edge * length * 1e-6 * qp + rub('along'),
  };
}

/** The larger share of the vertical wind on a row of posts: the resultant at d/4 from an edge. s1, s2: the rows from the low edge, d: the roof (mm). */
export const rowShare = (S, { s1, s2, d }) => { const x = S.canopy.pressure_centre * d; return Math.max((s2 - x) / (s2 - s1), (d - x - s1) / (s2 - s1)); };

/** The stiffness (N/mm) of n bolts d in one shear plane, ultimate limit state. */
export const boltSlip = (S, n, d) => (n * (2 / 3) * S.canopy.rho_mean ** 1.5 * d) / 23;

/**
 * A row of posts, hinged at the foot, under a beam or rafter that runs on over them, with knee braces at 45°.
 * @param {{ posts: { x: number, foot: number, joint: number, top: number }[], ends: number[], slope?: number,
 *   braces: { post: number, dir: 1 | -1 }[], a: number, beam: any, post: any, brace: { E: number, A: number, slip: number },
 *   q: number, H: number, P?: number[] }} o x along the row; foot, joint (the underside of the beam on the post) and top (the axis of
 *   the member the brace goes to) as heights at that post; ends: of the member; a: from the post to the top of the brace; q kN/m of plan
 *   down, H kN on the whole row, P kN down on each post from elsewhere
 * @returns {{ posts: { N: number, M: number, joint: number, V: number, foot: number, H: number, hold: number }[], braces: number[], beam: { M: number, V: number, N: number, w: number, R: number }, sway: number }}
 *   posts: N at the foot (compression positive), M the largest moment, joint the moment at the underside of the beam, V the shear over
 *   the brace, hold the force between post and beam (+ down); braces N (compression positive); beam: M kNm, V, N (kN, tension positive), w mm, R the largest reaction
 */
export function kneeFrame(o) {
  const nodes = [], elements = [], tan = o.slope ?? 0, x0 = o.posts[0].x, zAt = (x) => o.posts[0].top + (x - x0) * tan;
  const node = (x, z) => nodes.push([x, z]) - 1;
  const tops = o.posts.map((p) => node(p.x, zAt(p.x))), feet = o.posts.map((p) => node(p.x, p.foot));
  // where the braces meet the member on top and the posts
  const br = o.braces.map(({ post, dir }) => { const x = o.posts[post].x + dir * o.a, z = zAt(x); return { post, up: node(x, z), low: node(o.posts[post].x, z - o.a), L: o.a * Math.SQRT2 }; });
  const postEl = o.posts.map((p, i) => {
    const mids = br.filter((b) => b.post === i).map((b) => b.low).sort((a, b) => nodes[a][1] - nodes[b][1]), chain = [feet[i], ...mids, tops[i]];
    return chain.slice(1).map((n, k) => elements.push({ i: chain[k], j: n, ...o.post, hingeJ: n === tops[i] }) - 1);
  });
  const along = [node(o.ends[0], zAt(o.ends[0])), node(o.ends[1], zAt(o.ends[1])), ...tops, ...br.map((b) => b.up)].sort((a, b) => nodes[a][0] - nodes[b][0]).filter((n, i, l) => i === 0 || nodes[n][0] - nodes[l[i - 1]][0] > 1e-6);
  const beamEl = along.slice(1).map((n, k) => elements.push({ i: along[k], j: n, ...o.beam, qz: o.q }) - 1);
  const braceEl = br.map((b) => { const k = 1 / (b.L / (o.brace.E * o.brace.A) + 2 / o.brace.slip); return elements.push({ i: b.low, j: b.up, E: (k * b.L) / o.brace.A, A: o.brace.A, I: 1, hingeI: true, hingeJ: true }) - 1; });
  const n = o.posts.length, r = solveFrame({ nodes, elements, supports: feet.map((k) => ({ node: k, x: true, z: true })), loads: tops.map((k, i) => ({ node: k, fx: (o.H * 1000) / n, fz: -(o.P?.[i] ?? 0) * 1000 })) });
  const posts = o.posts.map((p, i) => {
    const els = postEl[i].map((k) => r.el[k]), last = els.at(-1);
    return { N: -els[0].N / 1000, M: Math.max(...els.flatMap((e) => [Math.abs(e.Mi), Math.abs(e.Mj)])) / 1e6, joint: (Math.abs(last.Vi) * (zAt(p.x) - p.joint)) / 1e6, V: Math.abs(last.Vi) / 1000, foot: r.R[i][1] / 1000, H: Math.abs(r.R[i][0]) / 1000, hold: -last.N / 1000 };
  });
  const els = beamEl.map((k) => r.el[k]), at = Array.from({ length: 21 }, (_, k) => k / 20);
  // the member against the line between its posts (between them), for the deflection
  const wOf = (e, k, s) => { const [i, j] = [along[k], along[k + 1]], f = s / e.L; return r.u[i][1] * (1 - f) + r.u[j][1] * f + e.w(s); };
  const beam = {
    M: Math.max(...els.flatMap((e) => at.map((f) => Math.abs(e.M(f * e.L))))) / 1e6, V: Math.max(...els.flatMap((e) => [Math.abs(e.Vi), Math.abs(e.Vj)])) / 1000, N: els.reduce((x, e) => (Math.abs(e.N) > Math.abs(x) ? e.N : x), 0) / 1000,
    w: Math.max(0, ...els.flatMap((e, k) => (nodes[along[k]][0] >= x0 - 1e-6 && nodes[along[k + 1]][0] <= o.posts.at(-1).x + 1e-6 ? at.map((f) => -wOf(e, k, f * e.L)) : []))), R: Math.max(...posts.map((p) => Math.abs(p.hold))),
  };
  return { posts, braces: braceEl.map((k) => -r.el[k].N / 1000), beam, sway: Math.max(...tops.map((k) => Math.abs(r.u[k][0]))) };
}
