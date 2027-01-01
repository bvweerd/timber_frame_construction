// The railing along the open sides of a flight and a landing as drawn (stairs.js, stairquarter.js): posts 45 × 95 on the
// outside of the stringer or rim, the handrail over them, a bottom rail and balusters between them, raking with the
// flight. The list and the check of the posts are in railing.js; these shapes are for 3D and the drawings. Where the side
// of the opening comes down beside the flight the railing ends at the ceiling: from there on the floor guards the side.
import { ROLE } from '../../core/roles.js';
import { TIMBER, railOf, postSpacing } from './railing.js';

/**
 * @param {any} h @param {{ p: number[], q: number[], n: number[], zp: number, zq: number, over?: number, cls: string, depth: number, hold?: number, deck?: number, sheet?: any, narrow?: boolean }[]} sides
 *   p–q the outer face of the stringer or rim (x, y), n square to it, outwards; zp, zq the line of the nosings (or the
 *   deck) at both ends; over: the top of the stringer above that line; narrow: a handrail as wide as the post, between two flights; depth: what the posts are bolted to, from its top down; cls: its strength class
 * @param {{ rect: number[], zUnder: number }} o the opening in the floor, the ceiling below the floor
 * @returns {{ part: number, posts: number }[]} per side what is drawn, for the list: the part of its length up to the ceiling, and the posts
 */
export function drawRails(h, sides, { rect, zUnder }) {
  const { b } = h, P = h.rules.framing.railing, height = railOf(h).height, [t, w] = P.post.split('x').map(Number), I = P.infill, inRect = (x, y) => x > rect[0] && x < rect[2] && y > rect[1] && y < rect[3];
  return sides.map((s) => {
    const l = Math.hypot(s.q[0] - s.p[0], s.q[1] - s.p[1]); if (l < 150) return { part: 0, posts: 0 };
    const e = [(s.q[0] - s.p[0]) / l, (s.q[1] - s.p[1]) / l], k = (s.zq - s.zp) / l, z = (u) => s.zp + k * u, over = s.over ?? 0, cos = 1 / Math.hypot(1, k), v45 = 45 / cos;
    const at = (u, d) => [s.p[0] + e[0] * u + s.n[0] * d, s.p[1] + e[1] * u + s.n[1] * d], top = (u) => (inRect(...at(u, t)) ? Infinity : zUnder);
    // a raking or plumb piece: from u0 to u1, its underside and top as heights over the line, d0–d1 across
    const piece = (what, u0, u1, lo, hi, d0, d1) => {
      const c = Math.min(top(u0 + 2), top(Math.max(u0 + 2, u1 - 12))), poly = [[u0, Math.min(lo(u0), c)], [u1, Math.min(lo(u1), c)], [u1, Math.min(hi(u1), c)], [u0, Math.min(hi(u0), c)]];
      if (poly[3][1] - poly[0][1] < 5 && poly[2][1] - poly[1][1] < 5) return;
      b.shape({ name: `Railing: ${what}`, role: ROLE.railing, poly: poly.map(([u, y]) => [...at(u, d0), y]), n: [s.n[0], s.n[1], 0], axis: what === 'post' || what === 'baluster' ? [0, 0, 1] : [e[0] * cos, e[1] * cos, k * cos], t: d1 - d0, colour: TIMBER, layer: 'other' });
    };
    // where the rails run into the ceiling beside the opening
    const end = (y) => { for (let u = 0; u <= l; u += 10) if (y(u) > top(u)) return u; return l; };
    const under = (u) => z(u) + height - v45, foot = (u) => z(u) + over + I.under_mm, stop = end((u) => z(u) + height), last = end((u) => foot(u) + v45);
    if (stop > 50) piece('handrail', 0, stop, under, (u) => z(u) + height, t / 2 - (s.narrow ? 22 : 35), t / 2 + (s.narrow ? 22 : 35));
    const m = Math.max(1, Math.ceil(l / cos / postSpacing(h, s))), posts = Array.from({ length: m + 1 }, (_, i) => w / 2 + (i * (l - w)) / m).filter((u) => u < last);
    for (const u of posts) piece('post', u - w / 2, u + w / 2, () => Math.max(0, z(u) + over - s.depth / cos), (x) => under(x), 0, t);
    for (const [i, u1] of [...posts.map((u) => u - w / 2), last].entries()) {
      const u0 = i ? posts[i - 1] + w / 2 : 0, G = u1 - u0; if (G < 20) continue;
      piece('bottom rail', u0, u1, foot, (u) => foot(u) + v45, t / 2 - 22, t / 2 + 22);
      const c = Math.max(0, Math.ceil((G - I.gap_mm) / (45 + I.gap_mm))), gap = (G - 45 * c) / (c + 1);
      for (let x = 0; x < c; x++) { const u = u0 + gap + x * (45 + gap); piece('baluster', u, u + 45, (y) => foot(y) + v45, under, t / 2 - 22, t / 2 + 22); }
    }
    return { part: Math.max(stop > 50 ? stop : 0, last) / l, posts: posts.length };
  });
}

/** The line a railing follows over steps (winding treads): from the first to the last, raised to clear every step. @param {(f: number) => number} step height at the fraction f */
export function overSteps(step) {
  const f = Array.from({ length: 19 }, (_, i) => (i + 1) / 20), a = step(f[0]), c = step(f[18]), up = Math.max(0, ...f.map((x) => step(x) - (a + (c - a) * x)));
  return [a + up, c + up];
}
