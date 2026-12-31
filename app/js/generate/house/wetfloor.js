// The timber floor under a wet room or a tiled floor (generate/house/wetrooms.js): the joists under it as plan boxes with
// their section and length, checked against the joist table of GVK Säkra Våtrum 2026 5.1.1 under ceramics; and the
// levelling compound under tiles on a timber floor where no fall mortar is laid.
import { ROLE } from '../../core/roles.js';
import { finishOf } from '../../core/finishes.js';
import { clsOf } from '../common.js';

/**
 * The joists under a storey's floor (a timber floor: the intermediate floor or over a crawl space), or null on a slab.
 * @returns {{ box: number[], section: string, length: number }[] | null}
 */
export function joistPartsUnder(h, k) {
  const fl = h.floor, crawl = h.foundation?.kind === 'crawl';
  if (k ? !fl : !crawl) return null;
  const roles = new Set([ROLE.joist, ROLE.trimmerJoist, ROLE.tailJoist]), z0 = k ? fl.z0 - 10 : -2000, z1 = k ? fl.z0 + fl.depth + 10 : 60;
  return h.b.parts.filter((d) => roles.has(d.role)).map((d) => {
    const q = [...d.bottom, ...d.bottom.map((p) => p.map((x, i) => x + d.n[i] * d.t))], z = q.map((p) => p[2]);
    return { box: [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))], z0: Math.min(...z), z1: Math.max(...z), section: d.section ?? '', length: d.length };
  }).filter((x) => x.z1 > z0 && x.z0 < z1);
}

/**
 * The span of the joists of the floor between the storeys under a room: the longest bay between the supports
 * (storey.js sizeFloor, the span its strength check uses) that the room lies over. Null over a crawl space.
 */
function spanUnder(h, x) {
  const fl = h.floor; if (!x.storey || !fl?.groups || !fl.F) return null;
  const q = x.net.map((p) => fl.F.ac(p)), a0 = Math.min(...q.map((p) => p[0])), a1 = Math.max(...q.map((p) => p[0])), c0 = Math.min(...q.map((p) => p[1])), c1 = Math.max(...q.map((p) => p[1]));
  const bays = fl.groups.filter((g) => g.a0 < a1 - 50 && g.a1 > a0 + 50).flatMap((g) => g.sup.slice(1).map((c, i) => [g.sup[i], c])).filter(([s0, s1]) => s0 < c1 - 50 && s1 > c0 + 50);
  return bays.length ? Math.max(...bays.map(([s0, s1]) => s1 - s0)) : null;
}

const order = (c) => Number(String(c).replace(/\D/g, '')) || 0;

/** The table row for a joist depth (the deepest row not deeper) and the longest span it allows at a c/c and class. */
export function allowedSpan(T, depth, cc, cls) {
  const row = Object.keys(T).map(Number).sort((a, b) => a - b).filter((s) => s <= depth).at(-1);
  return row == null ? { row: null, max: 0 } : { row, max: Math.max(0, ...T[row].filter(([, c, k]) => cc <= c && order(k) <= order(cls)).map(([L]) => L)) };
}

/**
 * A builder lays the joists closer under a tiled wet room upstairs when the span is too long for GVK 5.1.1 at the
 * spacing of the floor: a joist between every two in the bay under the room (c/c 300 from 600, 200 from 400) where the
 * table then allows the span. Returns the extra positions for bay k of band g and records the c/c per room (fl.wetCc).
 * @param {any} h lower storey @param {any} fl the floor between the storeys @param {any} g band @param {number} k bay @param {number[]} pos the joist positions
 * @param {(a: number) => boolean} [noPlate] a joist there would lie on no plate (floorgeom.js offPlate)
 */
export function denseUnderWet(h, fl, g, k, pos, noPlate = (/** @type {number} */ _a) => false) {
  const W = h.rules.services?.wet_rooms, T = W?.joist_table; if (!T || fl.attic || !h.project.heated) return [];
  const span = g.sup[k + 1] - g.sup[k], cls = clsOf(h, fl.depth), cc = fl.spacing;
  if (span <= allowedSpan(T, fl.depth, cc, cls).max || span > allowedSpan(T, fl.depth, cc / 2, cls).max) return [];
  const rooms = tiledWet(W, h.project.building.storeys?.[0]?.rooms);
  const out = new Set();
  for (const r of rooms) {
    const q = r.poly.map((p) => fl.F.ac(p)), a0 = Math.min(...q.map((p) => p[0])), a1 = Math.max(...q.map((p) => p[0])), c0 = Math.min(...q.map((p) => p[1])), c1 = Math.max(...q.map((p) => p[1]));
    if (!(c0 < g.sup[k + 1] - 50 && c1 > g.sup[k] + 50 && a0 < g.a1 && a1 > g.a0)) continue;
    let n = 0;
    for (let i = 0; i + 1 < pos.length; i++) {
      const m = (pos[i] + pos[i + 1]) / 2; if (pos[i + 1] - pos[i] < 2 * 45 + 100 || m < a0 + 300 || m + 45 > a1 - 300) continue;     // under the room, clear of its walls (the plan polygon runs to their lines)
      if (noPlate(m)) continue;   // inside the thickness of the exterior wall, no plate under its ends
      // clear of the squash blocks under a post on a wall at the ends of the bay
      if ((fl.cuts ?? []).some((x) => x.a1 > m - 1 && x.a0 < m + 46 && x.c1 > g.sup[k] - 200 && x.c0 < g.sup[k + 1] + 200)) continue;
      out.add(Math.round(m)); n++;
    }
    if (n) (fl.wetCc ??= {})[r.id] = cc / 2;
  }
  return [...out];
}

/**
 * The joists under a room with ceramic tiles on a timber floor, held against GVK 5.1.1 tables 1 and 2 (45 × 195 and
 * 45 × 220): the longest joist piece under the room, its c/c and class. A warning names the rule where the span is
 * longer than the table allows or the section is not in it; an info says it was checked. @param {any} x the room
 */
export function joistTable(h, W, x) {
  const T = W.joist_table, J = joistPartsUnder(h, x.storey); if (!T || !J?.length) return;
  const xs = x.net.map((p) => p[0]), ys = x.net.map((p) => p[1]), B = [Math.min(...xs) + 50, Math.min(...ys) + 50, Math.max(...xs) - 50, Math.max(...ys) - 50];
  const under = J.filter((j) => j.box[0] < B[2] && j.box[2] > B[0] && j.box[1] < B[3] && j.box[3] > B[1] && /^45x\d+$/.test(j.section)); if (!under.length) return;
  const cc = x.storey ? h.floor.wetCc?.[x.id] ?? h.floor.spacing : h.rules.framing.house.crawl?.joist_spacing_mm ?? 600;
  const j = under.reduce((p, q) => (q.length > p.length ? q : p)), depth = Number(j.section.split('x')[1]), cls = clsOf(h, depth), span = Math.round(spanUnder(h, x) ?? j.length - (W.joist_bearing_mm ?? 45));
  const where = x.storey ? 'the floor between the storeys' : 'the floor over the crawl space', sizes = Object.keys(T).map(Number).sort((a, b) => a - b);
  const { row, max } = allowedSpan(T, depth, cc, cls), dense = x.storey && h.floor.wetCc?.[x.id] ? `, laid closer under the room: a joist between every two of c/c ${h.floor.spacing}` : '';
  if (row == null) { h.b.message('warning', `Room ${x.name}: tiles on joists 45 × ${depth} c/c ${cc} of ${where} – GVK Säkra Våtrum 2026 5.1.1 gives spans for 45 × ${sizes.join(' and 45 × ')} only; a load calculation by the engineer shows the floor is stiff enough under ceramics, or choose wet room vinyl (5.1: no reinforcement needed).`, 'wet.joists'); return; }
  const name = `${row === depth ? '' : `the row of 45 × ${row} (a deeper joist is stiffer) – `}`;
  if (span > max) h.b.message('warning', `Room ${x.name}: the joists of ${where} under the tiles span about ${(span / 1000).toFixed(2)} m (45 × ${depth} ${cls} c/c ${cc}); GVK Säkra Våtrum 2026 5.1.1 table ${row === 195 ? 1 : 2} allows ${max ? `${(max / 1000).toFixed(1)} m` : 'no span at this c/c'} – ${name}a support under the middle, joists c/c 300, or a load calculation by the engineer.`, 'wet.joists');
  else h.b.message('info', `Room ${x.name}: the joists under the tiles (45 × ${depth} ${cls} c/c ${cc}, span about ${(span / 1000).toFixed(2)} m) checked against GVK Säkra Våtrum 2026 5.1.1 table ${row === 195 ? 1 : 2}${dense}: up to ${(max / 1000).toFixed(1)} m – ${name}the engineer has the last word.`, 'wet.joists');
}

/**
 * Self-levelling compound under tiles on a timber floor where no fall mortar is laid (a tiled zone at the entrance, a
 * WC without a floor drain): 12 mm on the primed chipboard, the reinforcement GVK 5.1.3 asks under ceramics in a wet
 * room (practice in a dry room). @param {any[]} list the rooms of wetrooms.js
 */
export function levelling(h, W, list) {
  const V = W.levelling; if (!V) return;
  const rs = list.filter((x) => !x.slab && x.tilesFloor > 0.005 && !x.compound); if (!rs.length) return;
  const A = rs.reduce((s, x) => s + x.tilesFloor, 0);
  h.b.quantity(V.primer, A, 'undiluted on the floor chipboard under the levelling compound');
  h.b.quantity(V.compound, (A * V.mm) / 1000, `${V.mm} mm under the tiles on the timber floor of ${rs.map((x) => x.name).join(', ')} (stiffness and moisture movement, as GVK 5.1.3)`);
}

/** The tiled wet rooms of a storey's plan: their rooms (a membrane type with tiles on the floor). */
const tiledWet = (W, rooms) => (rooms ?? []).filter((r) => r.poly?.length >= 3 && [...(W.membrane_all ?? []), ...(W.membrane_floor ?? [])].includes(r.type) && finishOf(r, W).floor === 'tiles');

/**
 * The joist depth over a crawl space with a tiled wet room on it: the shallowest of the depths the crawl space may take
 * whose GVK 5.1.1 row allows the longest span of the floor at its c/c (0 without a tiled wet room or a row that does).
 * One depth for the whole floor, as the crawl space has. @param {any} C rules.framing.house.crawl @param {any[]} groups its bands
 */
export function wetDepth(h, C, groups) {
  const W = h.rules.services?.wet_rooms, T = W?.joist_table; if (!T || !h.project.heated || h.project.kind !== 'house' || !tiledWet(W, h.project.building.rooms).length) return 0;
  const L = Math.max(0, ...groups.map((g) => g.L ?? 0));
  const d = C.joist_depths.find((x) => allowedSpan(T, x, C.joist_spacing_mm, clsOf(h, x)).max >= L + (W.joist_bearing_mm ?? 45));
  if (d) h.b.message('info', `Crawl space: joists 45 × ${d} under the whole floor, for the tiled wet room – GVK Säkra Våtrum 2026 5.1.1 allows ${(allowedSpan(T, d, C.joist_spacing_mm, clsOf(h, d)).max / 1000).toFixed(1)} m at c/c ${C.joist_spacing_mm} for the span of ${(L / 1000).toFixed(2)} m.`, 'wet.crawlDepth');
  return d ?? 0;
}
