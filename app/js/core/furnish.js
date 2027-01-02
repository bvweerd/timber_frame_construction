// A furnishing proposal for the permit plan (*möbleringsförslag*): beds, wardrobes, the bathroom, the laundry, the
// kitchen, a table and a sofa against the walls of each room, clear of doors, windows (tall pieces) and each other. It
// only shows that the rooms work; it is not part of the model and buys nothing. Sizes are the usual ones of the
// Swedish furnishing practice (SS 91 42 21 names them; the values here are practice, not copied from it). Pure; mm.

import { corners } from './geometry.js';
import { hungWc, showerOf } from './finishes.js';
import { saunaPlan } from './saunaplan.js';

/** @type {Record<string, { n: string, w: number, d: number, tall?: boolean, mark?: string, front?: number, sides?: number }>} w along the wall, d from it, front and sides: free floor before and beside it */
const PIECE = {
  bed2: { n: 'bed', w: 1800, d: 2100, mark: 'bed2', sides: 600, front: 700 }, bed1: { n: 'bed', w: 900, d: 2100, mark: 'bed1' },
  wardrobe: { n: 'wardrobe', w: 1200, d: 600, tall: true, mark: 'G' }, wc: { n: 'wc', w: 400, d: 700, mark: 'wc', front: 700 },
  basin: { n: 'basin', w: 600, d: 450, mark: 'basin', front: 600 }, shower: { n: 'shower', w: 900, d: 900, mark: 'shower' }, tub: { n: 'bathtub', w: 1600, d: 700, mark: 'tub', front: 700 },
  washer: { n: 'washing machine', w: 600, d: 650, mark: 'TM', front: 700 }, dryer: { n: 'tumble dryer', w: 600, d: 650, mark: 'TT', front: 700 },
  pump: { n: 'heat pump', w: 600, d: 650, tall: true, mark: 'VP', front: 600 }, desk: { n: 'desk', w: 1400, d: 700, front: 600 },
  sofa: { n: 'sofa', w: 2200, d: 900, mark: 'sofa' }, kitchen: { n: 'kitchen', w: 3600, d: 600, mark: 'kitchen', front: 1100 }, fridge: { n: 'fridge and freezer', w: 1200, d: 600, tall: true, mark: 'K/F', front: 900 },
  coats: { n: 'coats', w: 1000, d: 600, front: 900, tall: true, mark: 'KPR' }, shelf: { n: 'shelves', w: 1500, d: 400, tall: true },
  panel: { n: 'consumer unit', w: 500, d: 150, tall: true, mark: 'EL', front: 100 },
};
const SETS = {
  bedroom: (a) => [a >= 8e6 ? 'bed2' : 'bed1', 'wardrobe'], bathroom: () => ['shower', 'wc', 'basin'], bathroom_laundry: () => ['shower', 'wc', 'basin', 'washer', 'dryer', 'pump'],
  laundry: () => ['washer', 'dryer', 'pump'], wc: () => ['wc', 'basin'], kitchen: () => ['kitchen', 'fridge'], living: (a, r) => (/kitchen|kök|keuken/i.test(r.name ?? '') ? ['kitchen', 'fridge', 'sofa'] : /dining|mat(sal|rum|plats)|eet/i.test(r.name ?? '') ? [] : ['sofa']),
  hall: () => ['coats'], entrance: () => ['coats'], office: () => ['desk'], storage: () => ['shelf'], meter: () => ['panel'],
};

/** A piece that stands higher than a worktop; the kitchen for its wall cupboards. @param {string} kind */
export const isTall = (kind) => kind === 'kitchen' || !!PIECE[kind]?.tall;
/** Rooms with a place to wash: a shower, or the bathtub the user chose (room.bath). @param {any} room */
export const hasBath = (room) => /^bathroom/.test(room.type ?? '');
/** Rooms whose furnishing holds a kitchen. @param {any} room */
export const hasKitchen = (room) => (SETS[room.type]?.(2e7, room) ?? []).includes('kitchen');
/** The wall of the plan an edge of a room lies on, by the direction into the room. @param {number[]} d */
const sideOf = ([x, y]) => (Math.abs(x) > Math.abs(y) ? (x > 0 ? 'left' : 'right') : y > 0 ? 'front' : 'back');

export const areaOf = (poly) => Math.abs(poly.reduce((t, p, i) => { const q = poly[(i + 1) % poly.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
const inside = (p, poly) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if ((b > p[1]) !== (d > p[1]) && p[0] < ((c - a) * (p[1] - b)) / (d - b) + a) r = !r; } return r; };
const hits = (a, b) => a[0] < b[2] - 1 && a[2] > b[0] + 1 && a[1] < b[3] - 1 && a[3] > b[1] + 1;
/** A box lies in an orthogonal polygon: its corners and middles (moved in a little) do, and no corner of the polygon lies in it. */
function fits(b, poly) {
  const xs = [b[0] + 2, (b[0] + b[2]) / 2, b[2] - 2], ys = [b[1] + 2, (b[1] + b[3]) / 2, b[3] - 2];
  return xs.every((x) => ys.every((y) => inside([x, y], poly))) && !poly.some((p) => p[0] > b[0] + 2 && p[0] < b[2] - 2 && p[1] > b[1] + 2 && p[1] < b[3] - 2);
}

/** The free floor of a room: every edge of its polygon moved in to the face of the wall on it. @param {number[][]} poly @param {any[]} walls { o, u, v, len, lo, hi } */
export function netRoom(poly, walls) {
  const ccw = poly.reduce((t, p, i) => { const q = poly[(i + 1) % poly.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) > 0;
  const P = ccw ? poly : [...poly].reverse(), n = P.length;
  const E = P.map((a, i) => {
    const b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], inn = [-u[1], u[0]];
    let t = 0;
    for (const w of walls) {
      if (Math.abs(w.u[0] * u[1] - w.u[1] * u[0]) > 0.01) continue;
      const off = (a[0] - w.o[0]) * w.v[0] + (a[1] - w.o[1]) * w.v[1]; if (Math.abs(off) > 60) continue;
      const s0 = (a[0] - w.o[0]) * w.u[0] + (a[1] - w.o[1]) * w.u[1], s1 = (b[0] - w.o[0]) * w.u[0] + (b[1] - w.o[1]) * w.u[1];
      if (Math.min(Math.max(s0, s1), w.len) - Math.max(Math.min(s0, s1), 0) < 200) continue;
      t = Math.max(t, inn[0] * w.v[0] + inn[1] * w.v[1] > 0 ? w.hi : -w.lo);
    }
    return { p: [a[0] + inn[0] * t, a[1] + inn[1] * t], u };
  });
  return corners(E);
}

/**
 * Pieces for one room. @param {any} room { type, name } @param {number[][]} poly its free floor (orthogonal)
 * @param {{ keep: number[][], low: number[][], stand?: number[][] | null, dining?: boolean, sauna?: any }} zones boxes kept free: doors for everything, windows for tall pieces; stand: the boxes with headroom under a sloping ceiling
 * @returns {{ kind: string, name: string, mark?: string, box: number[], dir: number[], circle?: any, drain?: string, screen?: string }[]} dir: from the wall into the room; a shower: its drain and screen (core/finishes.js)
 */
export function furnish(room, poly, zones) {
  if (room.type === 'sauna') return zones.sauna ? saunaPlan(room, poly, zones, zones.sauna).pieces : [];
  const list = (SETS[room.type]?.(areaOf(poly), room) ?? []).flatMap((k) => (k !== 'shower' ? [k] : room.bath === 'tub' ? ['tub'] : room.bath === 'both' ? ['tub', 'shower'] : [k])), all = /^bathroom/.test(room.type) ? bathroom(list, poly, zones, room) : place(list, poly, zones, room);
  // a double bed that leaves no place for a wardrobe: a single bed and a wardrobe instead
  if (!list.includes('bed2') || all.some((x) => x.kind === 'wardrobe')) return all;
  const single = place(list.map((k) => (k === 'bed2' ? 'bed1' : k)), poly, zones, room);
  return single.some((x) => x.kind === 'wardrobe') ? single : all;
}

/** A bathroom is small: the order of shower (and bathtub), WC and basin that places the most, then one with the turning circle. */
function bathroom(list, poly, zones, room) {
  let best = null;
  const k = list.indexOf('basin') + 1 || Math.min(3, list.length), perms = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])));
  const orders = k === 3 ? [[0, 1, 2], [0, 2, 1], [2, 0, 1], [1, 0, 2], [1, 2, 0], [2, 1, 0]].map((o) => o.map((i) => list[i])) : perms(list.slice(0, k));
  for (const order of orders) {
    const out = place([...order, ...list.slice(k)], poly, zones, room);
    if (!best || out.length > best.length) best = out;
    if (out.length > list.length) break;      // all of it and the circle
  }
  return best;
}

/** The pieces of a list, one after the other. A wardrobe that is not tall is a low one built in under the slope. */
function place(list, poly, zones, room) {
  const out = [], free = [];
  const n = poly.length, edges = poly.map((a, i) => { const b = poly[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, L, u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] }; }).filter((e) => e.L > 300);
  const boxAt = (e, s, w, d, from = 0) => {
    const inn = [-e.u[1], e.u[0]], p = [e.a[0] + e.u[0] * s + inn[0] * from, e.a[1] + e.u[1] * s + inn[1] * from], q = [p[0] + e.u[0] * w + inn[0] * d, p[1] + e.u[1] * w + inn[1] * d];
    return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
  };
  // where one stands: the shower, the basin, the kitchen and tall pieces whole, the WC with the floor before it
  const within = (b, tol) => !zones.stand || zones.stand.some((z) => b[0] >= z[0] - tol && b[1] >= z[1] - tol && b[2] <= z[2] + tol && b[3] <= z[3] + tol);
  for (const kind of list) {
    let best = null;
    // the kitchen and the shower on the wall the user chose (room.kitchen, room.shower.wall: front, back, left or right in
    // the plan); a shower that does not fit there is placed elsewhere and marked (wetrooms.js warns)
    const side = kind === 'kitchen' ? room.kitchen : kind === 'shower' ? showerOf(room).wall : null;
    for (const only of side && kind === 'shower' ? [true, false] : [!!side]) {
    for (const P of [...(kind === 'wc' && hungWc(room) ? [{ ...PIECE.wc, w: 600, mark: 'wch' }] : []), PIECE[kind], ...(kind === 'bed2' ? [PIECE.bed1] : kind === 'kitchen' ? [{ ...PIECE.kitchen, w: 2400 }] : kind === 'shower' ? [{ ...PIECE.shower, w: 800 }, { ...PIECE.shower, d: 800 }] : kind === 'tub' ? [{ ...PIECE.tub, w: 1500 }] : kind === 'sofa' ? [{ ...PIECE.sofa, w: 1600 }] : kind === 'coats' ? [{ ...PIECE.coats, front: 300 }] : kind === 'wardrobe' ? [{ ...PIECE.wardrobe, w: 600 }, { ...PIECE.wardrobe, w: 1000, tall: false }, { ...PIECE.wardrobe, w: 600, tall: false }] : [])]) {
      const E = only ? edges.filter((e) => sideOf([-e.u[1], e.u[0]]) === side) : edges;
      for (const e of E) for (let s = 0; s + P.w <= e.L + 1; s += 50) {
        const b = boxAt(e, s, P.w, P.d), g = P.sides ?? 0, f = boxAt(e, s - g, P.w + 2 * g, P.front ?? 300, P.d);
        // room to walk on both sides of a double bed
        const sides = g ? [boxAt(e, s - g, g, P.d), boxAt(e, s + P.w, g, P.d)] : [];
        if (g && (s < g || s + P.w + g > e.L + 1 || sides.some((q) => !fits(q, poly) || out.some((o) => hits(o.box, q))))) continue;
        if (!fits(b, poly) || !fits(f, poly) || out.some((o) => hits(o.box, b) || hits(o.box, f)) || free.some((x) => hits(x, b)) || (kind !== 'panel' && zones.keep.some((z) => hits(z, b))) || ((P.tall || kind === 'shower') && zones.low.some((z) => hits(z, b)))) continue;
        if (((P.tall || /shower|tub|basin|kitchen|desk/.test(kind)) && !within(b, 200)) || (kind === 'wc' && !within(f, 200))) continue;
        // in a corner first; a bed or a kitchen rather on a long wall; near what was placed before (kitchen and fridge, washer and dryer)
        const corner = Math.min(s, e.L - s - P.w), last = out.at(-1)?.box, near = last ? Math.hypot((last[0] + last[2] - b[0] - b[2]) / 2, (last[1] + last[3] - b[1] - b[3]) / 2) : 0;
        // the consumer unit hangs opposite the door of its cupboard, whose floor is all in front of that door
        const door = kind === 'panel' ? Math.min(...zones.keep.filter((z) => hits(z, b)).map((z) => { const c = [0, 1].map((k) => (b[k] + b[k + 2] - z[k] - z[k + 2]) / 2), i = Math.abs(e.u[0]) > 0.5 ? 1 : 0; return 4 * Math.abs(c[i]) - 2 * Math.abs(c[1 - i]); }), 20000) : 0;
        const wet = /fridge|dryer|pump|basin/.test(kind) ? near : -door, away = kind === 'sofa' ? -near / 2 : 0;
        const score = Math.min(corner, 800) + wet + away - (/bed|kitchen|sofa/.test(kind) ? Math.min(e.L, 6000) / 10 : 0);
        if (!best || score < best.score) best = { score, P, b, f, sides, dir: [-e.u[1], e.u[0]], off: !!side && !only };
      }
      if (best) break;
    }
    if (best) break;
    }
    if (best) { out.push({ kind, name: best.P.n, mark: best.P.mark, box: best.b, dir: best.dir, ...(kind === 'shower' ? { drain: showerOf(room).drain, screen: showerOf(room).screen, ...(best.off ? { offWall: side } : {}) } : {}) }); free.push(best.f, ...best.sides); }
  }
  // a table with chairs in the free floor of a kitchen, the largest circle for turning in an accessible bathroom
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const table = (w, d) => {
    let best = null;
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 100) for (let y = Math.min(...ys); y < Math.max(...ys); y += 100) {
      const b = [x, y, x + w, y + d], g = [x - 700, y - 700, x + w + 700, y + d + 700];
      if (!fits(g, poly) || [...out.map((o) => o.box)].some((o) => hits(o, g)) || zones.keep.some((z) => hits(z, b))) continue;
      const k = out.find((o) => o.kind === 'kitchen')?.box, score = k ? Math.hypot((k[0] + k[2]) / 2 - x - w / 2, (k[1] + k[3]) / 2 - y - d / 2) : 0;
      if (!best || score < best.score) best = { score, b };
    }
    return best?.b;
  };
  if (list.includes('kitchen') ? areaOf(poly) > 12e6 : room.type === 'living' && areaOf(poly) > (list.length ? 14e6 : 7e6) && (!zones.dining || !list.length)) { const b = table(1800, 900) ?? table(900, 1800) ?? table(1200, 800); if (b) out.push({ kind: 'table', name: 'table', mark: 'table', box: b, dir: [0, 1] }); }
  if (/^bathroom/.test(room.type)) {
    const r = 650;
    let c = null;
    for (let x = Math.min(...xs) + r; x <= Math.max(...xs) - r && !c; x += 50) for (let y = Math.min(...ys) + r; y <= Math.max(...ys) - r && !c; y += 50) {
      if (!fits([x - r, y - r, x + r, y + r], poly)) continue;
      // a shower without a threshold may lie under the circle, unless a fixed screen closes it
      if (out.every((o) => (o.kind === 'shower' && o.screen !== 'fixed') || Math.hypot(x - Math.max(o.box[0], Math.min(x, o.box[2])), y - Math.max(o.box[1], Math.min(y, o.box[3]))) >= r)) c = [x, y];
    }
    if (c) out.push({ kind: 'turn', name: 'turning circle 1300', box: [c[0] - r, c[1] - r, c[0] + r, c[1] + r], dir: [0, 1] });
  }
  return out;
}
