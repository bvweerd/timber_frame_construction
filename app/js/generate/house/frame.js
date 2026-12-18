// The framed layers of a house wall (docs/plan.md §6, §7): a vertical layer with plates, studs at the spacing of the
// build-up counted from the start of the wall (so sheet joints fall on studs), joints in the plates over a stud,
// backing studs where another wall joins, and the openings – in the reference layer (load-bearing or partition) king
// and jack studs with the calculated header, in the other layers a trimmer and a flat head; a horizontal layer
// (service cavity, crossed insulation frame) as rows of battens with a lining around each opening. Every member is
// screwed: studs through the plates, battens and linings into the layer behind where they cross.
import { extent } from './plan.js';

/** Pieces of [a0, a1], joined over the centre of a stud from `centres` where a piece would exceed maxL. */
export function splitAt(a0, a1, maxL, centres) {
  const out = [];
  let s = a0;
  while (a1 - s > maxL) {
    const c = centres.filter((x) => x > s + 300 && x - s <= maxL && x < a1 - 300).pop();   // no stub at either end
    if (c == null) break;                      // no stud to join on: the caller reports the length
    out.push([s, c]); s = c;
  }
  out.push([s, a1]);
  return out;
}

/** Centres of a grid with spacing sp and offset from the start of the wall (u = 0), inside [u0, u1]. */
export function gridCentres(u0, u1, sp, offset = 0) {
  const out = [];
  for (let c = Math.ceil((u0 - offset) / sp) * sp + offset; c <= u1 + 1e-6; c += sp) out.push(c);
  return out;
}

/**
 * A vertical framed layer. ref: the layer that carries the openings' headers (load-bearing or partition);
 * plates: false for a service layer of loose studs; backing: studs for the walls that join here; posts: studs under a
 * post that stands on the wall (ridge beam).
 * @returns {any[]} members { role, name, u0, u1, z0, z1 }
 */
export function frameVertical(h, w, A, l, opens, { ref, plates = true, backing = [], posts = [] }) {
  const { b, H } = h, [ts, depth] = l.stud.split('x').map(Number), p = l.p, q = l.q, vm = (p + q) / 2, sec = l.stud;
  const [u0, u1] = extent(w, l), members = [], groups = ['structural'];
  const box = (name, role, s, a, c, z0, z1, section = sec, extra = {}) => {
    A.box(name, section, [a, s[0], z0], [c, s[1], z1], { groups, origin: `rule:wall.${role}`, element: `wall/${w.id}/${l.role}/${role}/${Math.round(a)}/${Math.round(z0)}`, ...extra });
    members.push({ role, name, u0: a, u1: c, z0, z1, v0: s[0], v1: s[1] });
  };
  const V = [p, q], zs0 = plates ? ts : 0, zs1 = plates ? H - ts : H;
  const centres = gridCentres(u0, u1, l.spacing, l.stagger ?? 0);
  const maxL = b.cat.maxLengthOf('structural', sec) - 20;
  const jacks = (o) => (ref ? o.header.jacks : 0), kk = (o) => (1 + jacks(o)) * ts;
  // plates: the bottom plate stops at the king studs of a door; both join over a stud
  const joints = { bottom: [], top: [] };
  if (plates) {
    let pieces = [[u0, u1]];
    for (const d of opens.filter((o) => o.kind === 'door')) pieces = pieces.flatMap(([s0, s1]) => (s0 < d.u0 && s1 > d.u1 ? [[s0, d.u0 - kk(d)], [d.u1 + kk(d), s1]] : [[s0, s1]]));
    for (const [s0, s1] of pieces) for (const [a, c] of splitAt(s0, s1, maxL, centres)) {
      box('Bottom plate', 'bottomPlate', V, a, c, 0, ts);
      joints.bottom.push(a, c);
      if (ref && w.exterior) { b.item('expansion_bolt', Math.max(2, Math.ceil((c - a) / h.rules.framing.house.anchor_spacing_mm) + 1), 'bottom plate to slab, at most 1200 c/c and 300 from the ends'); b.quantity('sill_seal', (c - a) / 1000, 'under the bottom plates of the exterior walls'); }
    }
    for (const [a, c] of splitAt(u0, u1, maxL, centres)) { box('Top plate', 'topPlate', V, a, c, H - ts, H); joints.top.push(a, c); }
  }
  // a stud over a plate joint is screwed into both plate ends
  const at = (list, su) => (list.some((x) => Math.abs(x - (su + ts / 2)) < 1) ? [su + ts / 4, su + (3 * ts) / 4] : [su + ts / 2]);
  const screwPlates = (su, za, zc, name, below = true, above = true) => {
    if (plates && below && za === zs0) for (const x of at(joints.bottom, su)) A.screw([x, vm, 0], [0, 0, 1], { through: ts, receive: zc - za, penetration: 60, type: 'structural_screw_5', label: `${name.toLowerCase()} – bottom plate (from below)`, pair: true });
    if (plates && above && zc === zs1) for (const x of at(joints.top, su)) A.screw([x, vm, H], [0, 0, -1], { through: ts, receive: zc - za, penetration: 60, type: 'structural_screw_5', label: `top plate – ${name.toLowerCase()}`, pair: true });
  };
  const stud = (name, role, su, za, zc, o = {}) => { box(name, role, V, su, su + ts, za, zc); screwPlates(su, za, zc, name, o.below, o.above); };
  // what is taken: openings with their studs, backing studs
  const taken = [...opens.map((o) => [o.u0 - kk(o), o.u1 + kk(o)]), ...[...backing, ...posts].map((j) => [j.u - j.half, j.u + j.half])];
  const free = (a) => a >= u0 + ts + 40 && a + ts <= u1 - ts - 40 && taken.every(([s, e]) => a + ts <= s - 5 || a >= e + 5);
  stud('End stud', 'endStud', u0, zs0, zs1);
  stud('End stud', 'endStud', u1 - ts, zs0, zs1);
  for (const c of centres) if (free(c - ts / 2)) stud('Stud', 'stud', c - ts / 2, zs0, zs1);
  for (const j of backing) for (const a of [j.u - j.half, j.u + j.half - ts]) stud('Backing stud', 'backingStud', a, zs0, zs1);
  // studs side by side under a post (ridge beam): as many as cover the post
  for (const j of posts) for (let a = j.u - j.half; a < j.u + j.half - 1; a += ts) stud('Post stud', 'postStud', a, zs0, zs1);
  for (const o of opens) openingInLayer(h, A, o, { ref, ts, depth, p, q, vm, V, zs0, zs1, centres, box, stud, jacks: jacks(o), k: kk(o), sec });
  return members;
}

/** King and jack studs, header, cripples, sill of one opening in a vertical layer. */
function openingInLayer(h, A, o, c) {
  const { ts, depth, p, q, vm, V, zs0, zs1, centres, box, stud, jacks: j, k, sec } = c;
  const door = o.kind === 'door', za = door ? 0 : zs0;
  const Hd = c.ref ? o.header : { kind: 'flat', depth: ts, section: sec };
  const zo0 = o.z0, zo1 = o.z1, zh1 = zo1 + Hd.depth, e0 = o.u0 - j * ts, e1 = o.u1 + j * ts;
  for (const [side, ko] of [[-1, o.u0 - k], [1, o.u1 + j * ts]]) {
    stud(j ? 'King stud' : 'Trimmer', j ? 'kingStud' : 'trimmer', ko, za, zs1, { below: !door });
    for (let i = 0; i < j; i++) {
      const sk = side < 0 ? o.u0 - (i + 1) * ts : o.u1 + i * ts;
      stud('Jack stud', 'jackStud', sk, za, zo1, { above: false, below: !door });
      const outer = side < 0 ? sk - ts : sk + ts;
      for (const dz of [-400, 0, 400]) A.screw([side < 0 ? outer : outer + ts, vm, (za + zo1) / 2 + dz], [-side, 0, 0], { through: ts, receive: ts, penetration: 35, type: 'structural_screw_5', label: i === j - 1 ? 'king stud – jack stud' : 'jack stud – jack stud', pair: true });
    }
  }
  if (Hd.kind === 'glulam') {
    const v0 = vm - Hd.width / 2;
    box('Header (limträ)', 'header', [v0, v0 + Hd.width], e0, e1, zo1, zh1, Hd.section, { groups: Hd.groups });
  } else if (Hd.kind === 'solid') {
    // 2 × 45 on edge, flush with the inner face of the layer: the inner layers are fixed to it, insulation outside
    for (const v0 of [q - 2 * ts, q - ts]) box('Header', 'header', [v0, v0 + ts], e0, e1, zo1, zh1, Hd.section);
  } else box('Head', 'head', V, e0, e1, zo1, zh1);
  const hv = Hd.kind === 'solid' ? [q - 1.5 * ts, q - 0.5 * ts] : [vm];
  for (const [ue, d] of [[o.u0 - k, 1], [o.u1 + k, -1]]) for (const v of hv) for (const dz of [-Hd.depth / 4, Hd.depth / 4]) A.screw([ue, v, zo1 + Hd.depth / 2 + dz], [d, 0, 0], { through: ts, receive: o.u1 - o.u0, penetration: 70, type: 'structural_screw_6', label: 'king stud – header', pair: Hd.kind === 'flat' });
  for (const cu of centres) if (cu - ts / 2 > e0 + 5 && cu + ts / 2 < e1 - 5 && zs1 - zh1 > 60) {
    stud('Cripple stud', 'crippleStud', cu - ts / 2, zh1, zs1, { below: false });
    A.screw([cu, hv[hv.length - 1], zh1 - Hd.depth], [0, 0, 1], { through: Hd.depth, receive: zs1 - zh1, penetration: 60, type: Hd.depth > 100 ? 'structural_screw_8' : 'structural_screw_6', label: 'header – cripple stud (from below)', pair: true });
  }
  if (!door) {
    box('Sill', 'sill', V, o.u0, o.u1, zo0 - ts, zo0);
    for (const [ue, d] of [[o.u0 - ts, 1], [o.u1 + ts, -1]]) A.screw([ue, vm, zo0 - ts / 2], [d, 0, 0], { through: ts, receive: o.u1 - o.u0, penetration: 70, type: 'structural_screw_6', label: 'jack stud – sill', pair: true });
    for (const cu of centres) if (cu - ts / 2 > o.u0 + 5 && cu + ts / 2 < o.u1 - 5 && zo0 - ts - zs0 > 60) stud('Sill cripple', 'sillCripple', cu - ts / 2, zs0, zo0 - ts, { above: false });
    for (const cu of centres) if (cu - ts / 2 > o.u0 + 5 && cu + ts / 2 < o.u1 - 5 && zo0 - ts - zs0 > 60) A.screw([cu, vm, zo0], [0, 0, -1], { through: ts, receive: zo0 - ts - zs0, penetration: 60, type: 'structural_screw_5', label: 'sill – sill cripple', pair: true });
  }
}

/**
 * A horizontal framed layer: rows of battens at the spacing from the slab, interrupted by openings, which get a
 * lining (head, sill and sides) of the same section; rows join over a stud of the layer behind.
 * @returns {any[]} members
 */
export function frameHorizontal(h, w, A, l, opens, centresBehind) {
  const { b, H } = h, [ts] = l.stud.split('x').map(Number), sec = l.stud, V = [l.p, l.q];
  const [u0, u1] = extent(w, l), members = [], groups = ['structural'];
  const box = (name, role, a, c, z0, z1) => {
    A.box(name, sec, [a, V[0], z0], [c, V[1], z1], { groups, origin: `rule:wall.${role}`, element: `wall/${w.id}/${l.role}/${role}/${Math.round(a)}/${Math.round(z0)}` });
    members.push({ role, name, u0: a, u1: c, z0, z1, v0: V[0], v1: V[1] });
  };
  const lin = opens.map((o) => ({ o, a: o.u0 - ts, c: o.u1 + ts, z0: o.kind === 'door' ? 0 : o.z0 - ts, z1: o.z1 + ts }));
  const rows = [[0, ts]];
  for (let c = l.spacing; c < H - ts - ts / 2; c += l.spacing) rows.push([c - ts / 2, c + ts / 2]);
  rows.push([H - ts, H]);
  const maxL = b.cat.maxLengthOf('structural', sec) - 20;
  for (const [z0, z1] of rows) {
    let pieces = [[u0, u1]];
    for (const x of lin) if (z0 < x.z1 && z1 > x.z0) pieces = pieces.flatMap(([s, e]) => (s < x.c && e > x.a ? [[s, x.a], [x.c, e]] : [[s, e]]));
    for (const [s, e] of pieces) if (e - s > 50) for (const [a, c] of splitAt(s, e, maxL, centresBehind)) box('Batten', 'batten', a, c, z0, z1);
  }
  for (const x of lin) {
    if (x.o.kind !== 'door') box('Lining', 'lining', x.a, x.c, x.z0, x.o.z0);
    box('Lining', 'lining', x.a, x.c, x.o.z1, x.z1);
    for (const [a, c] of [[x.a, x.o.u0], [x.o.u1, x.c]]) box('Lining', 'lining', a, c, x.o.kind === 'door' ? 0 : x.o.z0, x.o.z1);
  }
  return members;
}

/** Screws from every member of a layer into the members of the layer it lies against, where they overlap. */
export function screwCrossings(A, inner, innerLayer, outer, label) {
  const t = innerLayer.q - innerLayer.p, pen = Math.min(40, t), tipV = innerLayer.q - t - pen + 2;
  for (const m of inner) for (const n of outer) {
    if (n.v0 != null && (tipV < n.v0 + 1 || tipV > n.v1 - 1)) continue;   // the member behind does not reach the tip
    const a = Math.max(m.u0, n.u0), c = Math.min(m.u1, n.u1), z0 = Math.max(m.z0, n.z0), z1 = Math.min(m.z1, n.z1);
    if (c - a < 20 || z1 - z0 < 20) continue;                                // half a stud under a joint still takes a screw
    // long overlaps (a lining over a jack stud): a screw every 600
    const nU = Math.max(1, Math.round((c - a) / 600)), nZ = Math.max(1, Math.round((z1 - z0) / 600));
    for (let i = 0; i < nU; i++) for (let k = 0; k < nZ; k++) {
      const u = a + ((i + 0.5) * (c - a)) / nU, z = z0 + ((k + 0.5) * (z1 - z0)) / nZ;
      A.screw([u, innerLayer.q, z], [0, -1, 0], { through: t, receive: 45, penetration: pen, type: 'structural_screw_5', label });
    }
  }
}
