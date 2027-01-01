// The rooms of a storey of the layout with their free floor, and the furnishing proposal in them: what the permit plan
// draws, and where the floor heating keeps its pipes out from under the kitchen. Pure; mm.
import { areaOf, furnish, netRoom } from './furnish.js';

/** The walls of a storey with their faces: { id, o, u, v, len, lo, hi, exterior }. */
export function wallsOf(L, storey) {
  return Object.entries(L.wallAxes).filter(([k]) => (L.storeyOf?.[k] ?? 0) === storey).map(([id, A]) => {
    const [lo, hi] = L.spans?.[id] ?? [0, L.wallDepth ?? 95];
    return { id, o: A.o, u: A.u, v: A.v, len: L.lengths?.[id] ?? L.frames?.[id]?.[1] ?? 0, lo, hi, exterior: L.exterior?.[id] ?? true };
  });
}

/**
 * The rooms of a storey: the floor inside the finished walls (under a sloping roof up to the knee walls, with the bays
 * of the dormers), its area where one can stand (SS 21054: 1.9 m, plus 0.6 m of the lower floor), and the boxes with
 * that headroom (null: everywhere). @returns {{ room: any, net: number[][], m2: number, stand: number[][] | null }[]}
 */
export function roomAreas(L, storey) {
  const st = L.storeys?.[storey] ?? {}, walls = wallsOf(L, storey), rooms = (storey ? st.rooms : L.rooms) ?? [], B = st.band, k = B?.axis === 'y' ? 1 : 0;
  const half = (q, i, lim, sg) => q.flatMap((a, j) => { const b = q[(j + 1) % q.length], da = sg * (a[i] - lim), db = sg * (b[i] - lim), f = da / (da - db), x = da * db < 0 ? [[a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]] : []; return da >= 0 ? [a, ...x] : x; });
  const clip = (q, /** @type {number[]} */ [x0, y0, x1, y1]) => half(half(half(half(q, 0, x0, 1), 0, x1, -1), 1, y0, 1), 1, y1, -1), size = (q) => (q.length > 2 ? areaOf(q) : 0);
  // the inner faces of the walls along the eaves (the knee walls, else the exterior walls)
  const E = B ? walls.filter((w) => !/cheek|front/.test(w.id) && Math.abs(w.u[1 - k]) > 0.99) : [], eaves = E.length ? [Math.min(...E.map((w) => w.o[k])), Math.max(...E.map((w) => w.o[k]))] : null;
  const tk = eaves ? Math.max(0, ...E.filter((w) => eaves.includes(w.o[k])).map((w) => w.hi)) : 0;
  const strip = (lo, hi) => (k ? [-1e9, lo, 1e9, hi] : [lo, -1e9, hi, 1e9]);
  return rooms.filter((r) => r.poly?.length >= 3).map((r) => {
    let net = netRoom(r.poly, walls);
    if (!B || !eaves) return { room: r, net, m2: size(net) / 1e6, stand: null };
    const full = net, low = 600;
    net = clip(net, strip(eaves[0] + tk, eaves[1] - tk));
    let m = size(clip(net, strip(B.lo - low, B.hi + low)));
    const stand = [strip(B.lo, B.hi)];
    for (const d of st.dormers ?? []) {
      const c = [(d[0] + d[2]) / 2, (d[1] + d[3]) / 2]; if (!insidePoly(c, full)) continue;
      const hi = c[k] > (eaves[0] + eaves[1]) / 2, line = hi ? eaves[1] - tk : eaves[0] + tk, i = net.findIndex((a, j) => { const b = net[(j + 1) % net.length]; return Math.abs(a[k] - line) < 2 && Math.abs(b[k] - line) < 2 && Math.min(a[1 - k], b[1 - k]) < d[1 - k] && Math.max(a[1 - k], b[1 - k]) > d[3 - k]; });
      stand.push(d); if (i < 0) continue;
      const far = hi ? d[2 + k] : d[k], pt = (al, ac) => (k ? [al, ac] : [ac, al]), up = net[(i + 1) % net.length][1 - k] > net[i][1 - k], [p, q] = up ? [d[1 - k], d[3 - k]] : [d[3 - k], d[1 - k]];
      net = [...net.slice(0, i + 1), pt(p, line), pt(p, far), pt(q, far), pt(q, line), ...net.slice(i + 1)];
      m += Math.max(0, hi ? d[2 + k] - (B.hi + low) : B.lo - low - d[k]) * (d[3 - k] - d[1 - k]);
    }
    return { room: r, net, m2: m / 1e6, stand };
  });
}

/** A point inside a polygon. */
export const insidePoly = (p, poly) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if ((b > p[1]) !== (d > p[1]) && p[0] < ((c - a) * (p[1] - b)) / (d - b) + a) r = !r; } return r; };

/** The floor that furniture leaves free: before doors and passages (`keep`) and, for tall pieces, before windows (`low`). */
export function zones(L, storey) {
  const keep = [], low = [], at = (w, u, v) => [w.o[0] + u * w.u[0] + v * w.v[0], w.o[1] + u * w.u[1] + v * w.v[1]];
  const boxOf = (q) => [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))], box = (w, u0, u1, v0, v1) => boxOf([at(w, u0, v0), at(w, u1, v1)]);
  for (const w of wallsOf(L, storey)) for (const o of (L.openings[w.id] ?? []).filter((x) => !x.gable || L.storeys?.[storey]?.band)) {
    const leaf = Math.min(950, o.u1 - o.u0);   // the leaf is a little narrower than the opening
    if (o.kind === 'window') low.push(Object.assign(box(w, o.u0, o.u1, w.exterior ? 0 : w.lo - 700, w.hi + 700), { z0: o.z0 }));
    else if (o.product === 'passage') keep.push(box(w, o.u0, o.u1, w.lo - 900, w.hi + 900));
    else { if (o.product === 'garage_door') keep.push(box(w, o.u0, o.u1, w.hi, w.hi + 5000)); keep.push(Object.assign(box(w, o.u0 - 50, o.u1 + 50, w.lo - leaf, w.hi + leaf), { entry: box(w, o.u0 - 50, o.u1 + 50, w.lo - 700, w.hi + 700) })); }   // entry: enough inside a sauna, whose door opens outwards
  }
  const S = L.storeys?.[1]?.stairs, F = L.stairs;
  if (S && storey < 2) keep.push(boxOf([[S.x0, S.y0], [S.x1, S.y1], ...(F && !storey ? [...F.treads.flat(), ...(F.landing?.poly ?? [])] : [])]));
  if (L.loftHatch?.storey === storey) keep.push(boxOf([...L.loftHatch.hatch, ...L.loftHatch.ladder]));   // the loft ladder folded out
  if (L.stove?.storey === storey) keep.push(L.stove.box); else if (L.stove && storey) keep.push([-1, 1].flatMap((k) => L.stove.at.map((c) => c + k * L.stove.need)));   // the wood stove with its distances, its chimney upstairs
  for (const x of L.services?.shafts ?? []) if (x.storey === storey) keep.push(x.box);   // the pipe shafts
  return { keep, low };
}

/** The drain of a piece of furniture (generate/house/pipes.js fixturesOf names it so): the first of its kind in the room. */
const DRAIN = { wc: 'wc', basin: 'basin', shower: 'floor-drain', tub: 'bath', kitchen: 'sink', washer: 'washer' };

/**
 * A piece whose drain the user moved (services.points, own) moves with it, so the plan shows the fixture where the pipe
 * ends; the furnishing proposal is drawn, not checked again (a fixture moved onto another is the user's choice).
 */
function withDrain(L, room, q) {
  const k = DRAIN[q.kind], p = k && (L.services?.points ?? []).find((x) => x.own && x.proposed && x.id === `drain:${room.id}:${k}`);
  if (!p) return q;
  const d = [p.at[0] - p.proposed[0], p.at[1] - p.proposed[1]];
  return Math.hypot(...d) < 1 ? q : { ...q, box: [q.box[0] + d[0], q.box[1] + d[1], q.box[2] + d[0], q.box[3] + d[1]], moved: true };
}

/** The rooms of a storey with their pieces of furniture, and the floor kept free. @param {any} L model.layout @param {number} storey */
export function furnished(L, storey) {
  const C = L.services?.cooker, Z = zones(L, storey), rooms = roomAreas(L, storey), dining = rooms.some((r) => r.room.type === 'kitchen' && r.m2 > 12);       // the table stands in the kitchen when it is large enough, else in the living room
  return { ...Z, rooms: rooms.map((r) => ({ ...r, pieces: (L.saunas?.find((x) => x.id === r.room.id && x.storey === storey)?.pieces ?? furnish(r.room, r.net, { ...Z, stand: r.stand, dining, sauna: L.sauna })).filter((q) => !(storey && q.kind === 'coats')).map((q) => withDrain(L, r.room, q.kind === 'kitchen' && C?.storey === storey && C.room.id === r.room.id && C.part != null ? { ...q, hob: C.part } : q)) })) };
}
