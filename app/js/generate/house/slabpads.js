// The pads under a slab on ground: under the studs beside a wide opening, under a post on an inner wall, under a free-standing
// post. Each is sized on its own; two that would lie in each other become one under both loads (the EPS and the concrete are
// there once), with its middle under the middle of the loads, so that the pressure is even.
import { ROLE } from '../../core/roles.js';

/**
 * @typedef {{ name: string, post: string, wall: string | null, at: number[], t: number, load: (B: number) => { G: number, Q: number }, strip?: number, title: string, each?: Pad[] }} Pad
 *   load: what comes on a pad B mm wide (kN), t: the width of what stands on it, strip: the strip under the wall, counted already
 */

/**
 * Sizes, merges and draws them. @param {any} h @param {Pad[]} pads
 * @param {{ pick: Function, checks: Function, reinforced: Function, uls: (G: number, Q: number) => number, fctd: number, hF: number, depth: number, box: Function, out: any, say: any }} o of slab.js thickenings
 */
export function placePads(h, pads, { pick, checks, reinforced, uls, fctd, hF, depth, box, out, say }) {
  const sizes = h.rules.framing.house.slab.pad_sizes_mm;
  const size = (/** @type {Pad} */ p) => {
    // all the loads on it, and the concrete between them
    const at = (p.each ?? [p]).map((x) => x.at), reach = p.each ? 2 * Math.max(...at.flatMap((q) => [0, 1].map((k) => Math.abs(q[k] - p.at[k])))) + 100 : 0, span = Math.max(...at.flatMap((q) => at.map((r) => Math.hypot(q[0] - r[0], q[1] - r[1])))) / 1000;
    const fit = sizes.filter((B) => B >= reach), r = pick(fit.length ? fit : [Math.ceil(reach / 100) * 100], (B) => {
      const { G, Q } = p.load(B), a = (B - p.t) / 2, A = (B / 1000) ** 2, x = reinforced({ B, G, Q, checks: checks(G, Q, A, a, 'S100', B, true) }, a, A), m = ((uls(G, Q) / A) * span ** 2) / 8, mR = (fctd * hF ** 2) / 6000;
      return p.each ? { ...x, checks: [...x.checks, { check: 'concrete between the two loads, unreinforced at the top: bending', ref: 'SS-EN 1992-1-1 12.6.1', value: m, limit: mR, u: m / mR, unit: 'kNm/m' }] } : x;
    });
    return { p, r };
  };
  let list = pads.map(size);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [x, y] = [list[i], list[j]], room = (x.r.B + y.r.B) / 2 - 1; if ([0, 1].some((k) => Math.abs(x.p.at[k] - y.p.at[k]) >= room)) continue;
    list = [...list.filter((z) => z !== x && z !== y), size(together(x.p, y.p))]; i = -1; break;
  }
  for (const { p, r } of list) {
    const k = r.B / 2, c = p.at;
    box([p.title, ROLE.postPad], [[c[0] - k, c[1] - k], [c[0] + k, c[1] - k], [c[0] + k, c[1] + k], [c[0] - k, c[1] + k]]);
    out.volume += (r.B / 1000) * (Math.max(0, r.B - (p.strip ?? 0)) / 1000) * (depth / 1000);
    out.pads.push({ wall: p.wall, post: p.post, at: c, size: r.B, G: r.G, Q: r.Q, ok: r.ok, ...(p.each ? { both: p.each.map((x) => x.post) } : {}) });
    h.b.strengthResult('foundation', `Slab: ${p.each ? 'one pad' : 'pad'} under ${p.name}`, r, `${r.B} × ${r.B} × ${depth} mm under the slab${r.bars ? ' with its bars' : ''}, ${r.G.toFixed(1)} + ${r.Q.toFixed(1)} kN (G + Q)`, say);
  }
}

/** One pad for two, in the middle of their loads. @param {Pad} p @param {Pad} q @returns {Pad} */
function together(p, q) {
  const each = [...(p.each ?? [p]), ...(q.each ?? [q])], N = each.map((x) => { const { G, Q } = x.load(600); return G + Q; }), sum = N.reduce((a, b) => a + b, 0) || 1;
  return {
    name: each.map((x) => x.name).join(' and '), post: each.map((x) => x.post).join(' and '), title: p.title, t: Math.min(p.t, q.t), each, wall: p.wall ?? q.wall, strip: p.wall === q.wall ? Math.min(p.strip ?? 0, q.strip ?? 0) : 0,
    at: [0, 1].map((k) => each.reduce((a, x, i) => a + x.at[k] * N[i], 0) / sum),
    load: (B) => each.map((x) => x.load(B)).reduce((a, x) => ({ G: a.G + x.G, Q: a.Q + x.Q })),
  };
}
