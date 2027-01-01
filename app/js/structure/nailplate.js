// A perforated nailing plate (*spikningsplåt, hålplåt*) nailed by hand with anchor nails (*ankarspik*) over a joint of
// two members in one plane – not the toothed *spikplåt* that a truss factory presses in. The nails are placed on the
// holes of the plate where the member has wood enough around them (EN 1995-1-1 8.3.1.2, table 8.2 as in the product
// tables of anchor nails), so the count is the count that fits; the group carries the force and the moment of its own
// eccentricity (the force acts in the joint line, the nails beside it). Units: N, mm, results in kN.

/**
 * Characteristic lateral capacity (N) of one anchor nail steel – timber: EN 1995-1-1 (8.10) c–e, the formulas for a
 * thick plate, which the ETA of an anchor nail allows because its conical head is clamped in the hole; rope effect
 * F_ax / 4 (at most half of the Johansen part, 8.2.2(2)). @param {any} S rules.structure @param {string} cls the strength class of the wood, of two members the less dense
 * @param {'anchor_nail' | 'anchor_nail_60'} [nail] the 40 mm nail, or the longer one
 */
export function nailRk(S, cls, nail = 'anchor_nail') {
  if (!S.timber[cls]) throw new Error(`Timber class ${cls} is not in rules/structure.yaml`);
  const N = S.connections[nail], d = N.d, t1 = N.length - S.connections.plate_t, fh = 0.082 * S.timber[cls].rho_k * d ** -0.3;
  const a = fh * t1 * d, johansen = Math.min(a, a * (Math.sqrt(2 + (4 * N.M_y_Rk) / (fh * d * t1 * t1)) - 1), 2.3 * Math.sqrt(N.M_y_Rk * fh * d));
  return johansen + Math.min(johansen / 2, (N.f_ax_k * d * N.thread) / 4);
}

/**
 * One leg of an angle bracket loaded along its corner, design (kN): the nails carry the force and the moment of its distance to the
 * corner line (elastic). Only the nails count that have wood enough round them in this member, not pre-drilled (EN 1995-1-1 table 8.2,
 * d < 5): to an end (10 + 5·|cos α|) d, to an edge (5 + 2·|sin α|) d, α between the force of that nail and the grain – the push changes sides,
 * so every end and edge is a loaded one; to each other 10 d along the grain or 5 d across it, × 0.7 under steel (8.3.1.4). A nail that
 * drops out changes the force on the others, so it is asked again until all that are left pass.
 * @param {any} S rules.structure @param {number[][]} nails [from the corner, along the grain; from the middle, across it], mm
 * @param {{ cls: string, serviceClass: number, duration: string, end?: number, half?: number }} o end: from the corner to the end of the member
 *   behind it (0: the corner is the end, the top of a post; negative: the end lies that far ahead); half: half the width of the member
 * @returns {{ Rd: number, nails: number[][] }} nails: those that count
 */
export function cornerLeg(S, nails, { cls, serviceClass, duration, end = Infinity, half = Infinity }) {
  const d = S.connections.anchor_nail.d, room = (a) => (end >= 0 ? a + end : -end - a);
  let N = [];
  for (const p of nails) if (N.every((q) => Math.abs(p[0] - q[0]) >= 7 * d - 1e-6 || Math.abs(p[1] - q[1]) >= 3.5 * d - 1e-6)) N.push(p);
  while (N.length > 1) {
    const n = N.length, e = N.reduce((s, p) => s + p[0], 0) / n, Ip = N.reduce((s, p) => s + (p[0] - e) ** 2 + p[1] ** 2, 0);
    const f = N.map(([a, b]) => [(e * b) / Ip, 1 / n + (e * (a - e)) / Ip]), size = f.map((x) => Math.hypot(...x));
    const ok = N.filter(([a, b], i) => room(a) >= (10 + (5 * Math.abs(f[i][0])) / size[i]) * d - 1e-6 && half - Math.abs(b) >= (5 + (2 * Math.abs(f[i][1])) / size[i]) * d - 1e-6);
    if (ok.length === n) return { Rd: (S.timber.kmod[serviceClass][duration] * nailRk(S, cls)) / S.connections.nail_gamma_M / Math.max(...size) / 1000, nails: N };
    N = ok;
  }
  return { Rd: 0, nails: [] };
}

const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
/** Distance from p along the unit vector u to the outline of the polygon (Infinity when p is outside). */
function ray(poly, p, u) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], e = [b[0] - a[0], b[1] - a[1]], den = cross(u, e);
    if (Math.abs(den) < 1e-9) continue;
    const w = [a[0] - p[0], a[1] - p[1]], t = cross(w, e) / den, s = cross(w, u) / den;
    if (t > -1e-6 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.min(best, t);
  }
  return best;
}
const inside = (poly, p) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

/**
 * The nails of the plates on one face of a joint and what they carry.
 * @param {any} S rules.structure
 * @param {{ plates: { at: number[], axis: number[], size: number[] }[], members: { poly: number[][], grain: number[] }[],
 *   line: number[][], force: number[], faces: 1 | 2, serviceClass: number, duration: string, cls: string, slide?: number[], nail?: 'anchor_nail' | 'anchor_nail_60' }} o
 *   everything in the plane of the joint (mm): at = the middle of the plate, axis = its long side, size [l, w]; poly =
 *   the outline of a member, grain its direction; line = two points of the joint; force = the direction in which the
 *   plates push members[0] (a tie: towards the joint, its loaded end; the other member gets the opposite); faces 2 =
 *   plates on both faces of the same 45 member, whose nails overlap in the wood: the lines of holes are shared out, 1-3-5 on one face and 2-4 on the other; slide: [from, to] mm across
 *   the joint in which the line of the force may lie (0 when left out)
 * @returns {{ Rd: number, offset: number, nails: number, perMember: number[], rows: any[], drawing: any }} Rd (kN) of all faces together; nails: on
 *   all faces; perMember: nails of all faces in each member
 */
export function plateJoint(S, o) {
  const C = S.connections, H = C.hole, D = C.nail_distances, kmod = S.timber.kmod[o.serviceClass][o.duration], Fd = (kmod * nailRk(S, o.cls, o.nail)) / C.nail_gamma_M;
  const fl = Math.hypot(...o.force), f0 = o.force.map((x) => x / fl), mid = [(o.line[0][0] + o.line[1][0]) / 2, (o.line[0][1] + o.line[1][1]) / 2];
  const groups = o.members.map((m, i) => {
    const g = m.grain.map((x) => x / Math.hypot(...m.grain)), f = f0.map((x) => (i ? -x : x)), ca = Math.abs(f[0] * g[0] + f[1] * g[1]), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), across = [-g[1], g[0]];
    // wood along the grain towards the loaded end and the other one, across to the loaded edge and the other one
    const ok = (p) => {
      if (!inside(m.poly, p)) return false;
      for (const s of [1, -1]) {
        const along = f[0] * g[0] * s + f[1] * g[1] * s, over = (f[0] * across[0] + f[1] * across[1]) * s;
        if (ray(m.poly, p, g.map((x) => x * s)) < (along > 0.1 ? D.end_loaded : D.end) - 1e-6) return false;
        if (ray(m.poly, p, across.map((x) => x * s)) < (over > 0.1 ? D.edge + 8 * sa : D.edge) - 1e-6) return false;
      }
      return true;
    };
    // every second hole in a line along the grain (40 ≥ a1 = 28), counted on through plates side by side; of the two
    // ways to begin the one that takes the most nails; on a single face the lines are staggered
    const phase = (s) => o.plates.flatMap((pl, i) => {
      const [l, w] = pl.size, ax = pl.axis.map((x) => x / Math.hypot(...pl.axis)), ay = [-ax[1], ax[0]], nl = Math.floor((l - 2 * H.edge) / H.pitch) + 1, nw = Math.floor((w - 2 * H.edge) / H.pitch) + 1;
      // the lines of nails run along the plate or across it, whichever is nearer to the grain of the member
      const alongPlate = Math.abs(ax[0] * g[0] + ax[1] * g[1]) > Math.SQRT1_2, [nLine, nIn] = alongPlate ? [nw, nl] : [nl, nw], dir = alongPlate ? ax : ay, off = pl.at.map((x, q) => x - o.plates[0].at[q]);
      const base = Math.round((off[0] * dir[0] + off[1] * dir[1]) / H.pitch), out = [];
      for (let j = 0; j < nLine; j++) for (let k = 0; k < nIn; k++) {
        const [a, b] = alongPlate ? [k - (nl - 1) / 2, j - (nw - 1) / 2] : [j - (nl - 1) / 2, k - (nw - 1) / 2], p = [0, 1].map((q) => pl.at[q] + H.pitch * (a * ax[q] + b * ay[q]));
        if (Math.abs(k + base + (o.faces === 1 ? j : 0)) % 2 === s && ok(p)) out.push({ p, plate: i, line: j, row: Math.round((p[0] * dir[1] - p[1] * dir[0]) / H.pitch) });
      }
      return out;
    });
    const [p0, p1] = [phase(0), phase(1)], pts = p1.length > p0.length ? p1 : p0;
    // n_ef of the nails in a line along the grain (8.17, k_ef for a1 = 10 d: 0.85)
    const lines = new Map();
    for (const x of pts) lines.set(x.row, (lines.get(x.row) ?? 0) + 1);
    const n = pts.length, nef = [...lines.values()].reduce((t, x) => t + x ** C.k_ef, 0);
    if (!n) return { n: 0, nef: 0, lines };
    const c = [0, 1].map((q) => pts.reduce((t, x) => t + x.p[q], 0) / n), r = pts.map(({ p }) => [p[0] - c[0], p[1] - c[1]]);
    return { n, nef, lines, c, r, f, pts, Ip: r.reduce((t, x) => t + x[0] ** 2 + x[1] ** 2, 0) };
  });
  // the most loaded nail for F = 1: the force shared equally plus the moment F · e about the centroid (elastic)
  const top = (g, p) => {
    const e = cross([p[0] - g.c[0], p[1] - g.c[1]], g.f);
    return Math.max(...g.r.map((r) => Math.hypot(g.f[0] / g.n - (e * r[1]) / g.Ip, g.f[1] / g.n + (e * r[0]) / g.Ip)));
  };
  // The force acts in the joint line, or (slide) in the parallel line between the two groups that suits the nails best:
  // any line is in equilibrium (nails are ductile), its distance to the axis of the member bends that member
  // (a plate that is nailed to one member only passes nothing on: at least min_nails in each)
  const across = [-f0[1], f0[0]], both = groups.every((g) => o.plates.every((_, i) => (g.pts ?? []).filter((x) => x.plate === i).length >= C.min_nails));
  let R = 0, offset = 0;
  if (both) for (let y = o.slide?.[0] ?? 0; y <= (o.slide?.[1] ?? 0); y += 10) {
    const p = mid.map((x, q) => x + y * across[q]), Ry = Math.min(...groups.map((g) => (Fd * (g.nef / g.n)) / top(g, p)));
    if (Ry > R) { R = Ry; offset = y; }
  }
  return { Rd: R / 1000, offset, nails: groups.reduce((t, g) => t + g.n, 0), perMember: groups.map((g) => g.n), rows: groups.map((g) => [...g.lines.values()]),
    drawing: {   // for output/nailing.js: the face each nail goes in from (0 | 1)
      members: o.members.map((m) => m.poly),
      plates: o.plates.map((pl) => { const k = Math.hypot(...pl.axis), ax = pl.axis.map((x) => x / k), ay = [-ax[1], ax[0]]; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [0, 1].map((q) => pl.at[q] + (a * pl.size[0] * ax[q] + b * pl.size[1] * ay[q]) / 2)); }),
      nails: groups.flatMap((g) => (g.pts ?? []).map((x) => [...x.p, o.faces === 2 ? x.line % 2 : 0])),
    } };
}
