// The details of the chimney of a wood stove: through the ceiling and through the roof (sheets D, "Construction details").
import { cut, bbox } from './project2d.js';
import { ROLE } from '../core/roles.js';
import { mapped, dim, pl, rect, area, RED, GREEN } from './detailkit.js';
import { sec } from './svgkit.js';
import { percentOf } from '../core/rounding.js';

/** The trimmed bay in the floor between the storeys, from above: headers, trimmers, tail joists, the clearance ring. */
export function chimneyBay(model, t) {
  const L = model.layout, K = L.stove, tv = mapped(t); if (!K) return null;
  const mine = (re) => model.parts.filter((d) => re.test(d.element ?? '')), heads = mine(/^stove\/header\//), trims = mine(/^stove\/trimmer\//), tails = mine(/^stove\/tail\//);
  if (!heads.length || !trims.length) return null;
  const F = { r: [1, 0, 0], up: [0, 1, 0], n: [0, 0, 1] }, zs = heads[0].bottom.concat(heads[0].top).map((p) => p[2]), c = (Math.min(...zs) + Math.max(...zs)) / 2;
  const q = (d) => bbox([[...d.bottom, ...d.top].map((p) => [p[0], p[1]])]), hb = bbox(heads.concat(trims).map((d) => { const b = q(d); return [[b[0], b[1]], [b[2], b[3]]]; }));
  const [mx, my] = K.at, ring = (g, r, colour, w, dash) => pl(g, Array.from({ length: 49 }, (_, i) => [mx + r * Math.cos((i * Math.PI) / 24), my + r * Math.sin((i * Math.PI) / 24)]), colour, w, dash);
  const T = model.strength.find((x) => x.member === 'Chimney bay: trimmers'), H = model.strength.find((x) => x.member.startsWith('Chimney bay: headers'));
  const pct = (r) => (r ? tv(' – {u} % of its capacity ({ref}, planning basis)', { u: percentOf(r.utilisation), ref: r.checks?.find((x) => x.u === r.utilisation)?.ref ?? 'EN 1995-1-1' }) : '');
  const hq = q(heads[0]), tq = q(trims[0]), lq = tails.length ? q(tails[0]) : null, mid = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  // along the joists only the bay and a little either side; across them the trimmers and one joist beyond
  const k = Math.abs(trims[0].U[0]) > 0.5 ? 0 : 1, reach = K.need + 600, box = k ? [hb[0] - 380, my - reach, hb[2] + 380, my + reach] : [mx - reach, hb[1] - 380, mx + reach, hb[3] + 380];
  return { structure: true, s: 0.4, scales: [10, 20], title: t('Chimney through the floor between the storeys: the trimmed bay, from above'), F, c, box,
    hide: (d) => d.role === ROLE.floorSheet || d.layer === 'insulation' || /^stairs\//.test(d.element ?? ''),
    hard: (d) => d.hardware?.label === 'joist hanger' && Math.abs(d.bottom[0][2] - c) < 200,
    marks: (g) => `${area(g, Array.from({ length: 48 }, (_, i) => [mx + K.r * Math.cos((i * Math.PI) / 24), my + K.r * Math.sin((i * Math.PI) / 24)]), '#333')}${ring(g, K.need, RED, 1.4, '6 4')}${dim(g, [mx + K.r, my], [mx + K.need, my])}`,
    notes: [
      { at: [mx, my], to: [box[0] + 120, box[3] - 120], text: tv('insulated chimney Ø{d} through a fire-rated floor passage by the maker of the chimney', { d: Math.round(2 * K.r) }) },
      { at: [mx + K.need * 0.7, my - K.need * 0.7], to: [box[2] - 100, box[3] - 80], text: tv('red: at least {n} mm to timber all round (the sheet of the chimney decides); stone wool that does not burn in the gap, no floor sheet in it', { n: Math.round(K.need - K.r) }) },
      { at: mid(hq), to: [box[0] + 90, mid(hq)[1]], text: `${tv('header (växel) {s} across the bay, in joist hangers on the trimmers', { s: H?.section.split(',')[0] ?? sec(heads[0].section) })}${pct(H)}` },
      { at: k ? [mid(tq)[0], my - K.need - 250] : [mx - K.need - 250, mid(tq)[1]], to: [box[0] + 90, box[1] + 90], text: `${tv('trimmer: the joist beside the bay doubled over its whole length, screwed c/c 300 – {s}', { s: T?.section.split(',')[0] ?? '' })}${pct(T)}` },
      ...(lq ? [{ at: k ? [mid(lq)[0], Math.min(lq[3], my + reach - 60) - 80] : [Math.min(lq[2], mx + reach - 60) - 80, mid(lq)[1]], to: [box[2] - 90, box[1] + 90], text: t('the cut joist: a tail joist in a joist hanger on the header') }] : []),
    ] };
}

/** Through the ceiling, seen along the joists: the clear space to the timber, the insulation round the pipe, the vapour barrier. */
export function chimneyCeiling(model, t) {
  const L = model.layout, K = L.stove, tv = mapped(t); if (!K) return null;
  const nog = model.parts.filter((d) => d.role === ROLE.chimneyNoggin && Math.abs(d.V?.[2] ?? 0) > 0.99).sort((a, b) => a.mid[2] - b.mid[2])[0]; if (!nog) return null;
  const k = Math.abs(nog.U[0]) > 0.5 ? 0 : 1, F = k ? { r: [0, 1, 0], up: [0, 0, 1], n: [-1, 0, 0] } : { r: [1, 0, 0], up: [0, 0, 1], n: [0, 1, 0] }, c = K.at[1 - k] * F.n[1 - k], m = K.at[k], H = Math.min(...nog.bottom.map((p) => p[2]));
  const wood = model.parts.concat(model.shapes.filter((d) => d.role === ROLE.trussBottomChord)).filter((d) => [ROLE.ceilingJoist, ROLE.joist, ROLE.trussBottomChord].includes(d.role)).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[1] < H + 60 && q[3] > H);
  const l = wood.filter((q) => q[2] < m).sort((a, b) => b[2] - a[2])[0], r = wood.filter((q) => q[0] > m).sort((a, b) => a[0] - b[0])[0]; if (!l || !r) return null;
  const x0 = m - K.r, x1 = m + K.r, top = l[3];
  return { structure: true, s: 0.35, scales: [10, 20], title: t('Chimney through the ceiling'), F, c, box: [Math.min(l[0], m - 480) - 60, H - 330, Math.max(r[2], m + 480) + 60, Math.max(top, H + 200) + 160],
    marks: (g) => `${rect(g, l[2], H, x0 - 1, top, '#f3d9a0')}${rect(g, x1 + 1, H, r[0], top, '#f3d9a0')}${pl(g, [[l[2] - 60, H - 4], [x0 - 2, H - 4], [x0 - 2, H + 45]], GREEN, 2.4)}${pl(g, [[r[0] + 60, H - 4], [x1 + 2, H - 4], [x1 + 2, H + 45]], GREEN, 2.4)}${dim(g, [l[2], top + 70], [x0, top + 70])}${dim(g, [x0, top + 70], [x1, top + 70])}${dim(g, [x1, top + 70], [r[0], top + 70])}`,
    notes: [
      { at: [l[2] - 10, H + 60], to: [l[2] - 170, H + 190], text: t('the joists or bottom chords are not cut: the chimney goes up in the bay') },
      { at: [(x1 + r[0]) / 2, H + 80], to: [r[0] + 150, H + 230], text: tv('mineral wool that does not burn, round the pipe; at least {n} mm to timber (the sheet of the chimney decides)', { n: Math.round(K.need - K.r) }) },
      { at: [x1 + 2, H + 20], to: [r[0] + 160, H - 90], text: t('vapour barrier (green) taped to the collar that comes with the chimney: airtight') },
      { at: [m + 90, H - 200], to: [r[0] + 130, H - 230], text: t('half insulated pipe only in the room of the stove; from the ceiling up fully insulated') },
      { at: [l[2] + 20, H + 40], to: [l[2] - 190, H - 120], text: tv('a noggin {s} on both sides (behind the cut) carries the ceiling battens that stop beside the pipe', { s: nog.section.replace('x', ' × ') }) },
    ] };
}

/** Through the roof, seen along the ridge: the height of the mouth square to the covering, the collar, the noggins. */
export function chimneyRoof(model, t) {
  const L = model.layout, K = L.stove, tv = mapped(t); if (!K || !L.roofRects?.length) return null;
  const E = L.roofRects[0].ridge, k = Math.abs(E[1][0] - E[0][0]) > 1 ? 1 : 0, F = k ? { r: [0, 1, 0], up: [0, 0, 1], n: [-1, 0, 0] } : { r: [1, 0, 0], up: [0, 0, 1], n: [0, 1, 0] }, c = K.at[1 - k] * F.n[1 - k], m = K.at[k];
  const cov = model.shapes.filter((d) => d.role === ROLE.roofCovering).map((d) => ({ q: cut(d, F, c), up: d.n, t: d.t })).find((x) => x.q.length && Math.min(...x.q.map((p) => p[0])) < m && Math.max(...x.q.map((p) => p[0])) > m); if (!cov) return null;
  const g0 = -Math.sign(cov.up[k] * (cov.up[2] < 0 ? -1 : 1)) || 1, tan = K.tan, z = (x) => K.zRoof + (x - m) * tan * g0, xu = m + g0 * K.r, ca = 1 / Math.hypot(1, tan), sa = tan * ca;
  const foot = [xu + g0 * (K.mouth - z(xu)) * ca * sa, 0]; foot[1] = z(foot[0]);
  const deep = cov.t / ca, gap = (g, sd) => area(g, [[m + sd * (K.r + 1), 0], [m + sd * K.need, 0], [m + sd * K.need, -26 / ca], [m + sd * (K.r + 1), -26 / ca]].map(([x, d]) => [x, z(x) - deep - 1 + d]), '#fff', '#fff');
  const x0 = m - 750, x1 = m + 750, right = m + 420, left = m - 420;
  return { structure: true, s: 0.2, scales: [20], title: t('Chimney through the roof'), F, c, box: [x0, K.zRoof - 800, x1, K.mouth + 130],
    marks: (g) => `${gap(g, 1)}${gap(g, -1)}${pl(g, [[xu, z(xu)], [foot[0] - 30 * -g0, z(foot[0] - 30 * -g0)]], '#222', 0.9, '5 4')}${dim(g, [xu, K.mouth], foot)}${pl(g, [[m - K.r, z(m - K.r) + 60], [m - K.r - 90, z(m - K.r - 90) + 6]], RED, 2.6)}${pl(g, [[m + K.r, z(m + K.r) + 60], [m + K.r + 90, z(m + K.r + 90) + 6]], RED, 2.6)}${area(g, [[m - 1, K.mouth - 1], [m + 1, K.mouth - 1], [m, K.mouth]], '#222')}`,
    notes: [
      { at: [m, K.mouth - 60], to: [g0 > 0 ? left : right, K.mouth - 40], text: tv('the mouth at least 1.0 m above the covering (BFS 2024:7 4 kap. 16 §), here measured square to the roof; {h} m straight up', { h: ((K.mouth - K.zRoof) / 1000).toFixed(2) }) },
      { at: [m + K.r + 60, z(m + K.r + 60) + 25], to: [right, z(m) + 420 * tan * g0 + (g0 > 0 ? -380 : 260)], text: t('roof collar for this pitch and covering (red), worked into the roofing and the underlay, its upper edge under the tiles above it; rubber collar under it') },
      { at: [m - K.r - 25, z(m - K.r) - 160], to: [left, z(m) - 420 * tan * g0 - (g0 > 0 ? 300 : 460)], text: tv('at least {n} mm to timber; the boarding (råspont) is sawn that far away and rests on a noggin on both sides', { n: Math.round(K.need - K.r) }) },
    ] };
}

/** A pipe or duct through the ceiling and the roof, seen along the ridge: the exhaust hood, else the vent of the sewage. */
export function hoodRoof(model, t) {
  const L = model.layout, V = L.services, tv = mapped(t), air = V?.air?.hood, at = air ?? V?.stack?.at; if (!at || !L.roofRects?.length) return null;
  const E = L.roofRects[0].ridge, k = Math.abs(E[1][0] - E[0][0]) > 1 ? 1 : 0, F = k ? { r: [0, 1, 0], up: [0, 0, 1], n: [-1, 0, 0] } : { r: [1, 0, 0], up: [0, 0, 1], n: [0, 1, 0] }, c = at[1 - k] * F.n[1 - k], m = at[k], r = air ? 80 : 55, ins = r + 50;
  const hit = model.shapes.filter((d) => d.role === ROLE.roofCovering).map((d) => cut(d, F, c)).find((q) => q.length && Math.min(...q.map((p) => p[0])) < m && Math.max(...q.map((p) => p[0])) > m); if (!hit) return null;
  const topAt = (x) => Math.max(...hit.flatMap((p, i) => { const q = hit[(i + 1) % hit.length]; return Math.abs(p[0] - q[0]) > 1 && (p[0] - x) * (q[0] - x) <= 0 ? [p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0])] : []; })), z = topAt(m), g = (topAt(m + 100) - topAt(m - 100)) / 200, deep = z - Math.min(...hit.flatMap((p, i) => { const q = hit[(i + 1) % hit.length]; return Math.abs(p[0] - q[0]) > 1 && (p[0] - m) * (q[0] - m) <= 0 ? [p[1] + ((q[1] - p[1]) * (m - p[0])) / (q[0] - p[0])] : []; }));
  const low = z - 700;
  return { structure: true, s: 0.25, scales: [20], title: t(air ? 'Exhaust duct through the roof' : 'Sewage vent through the roof'), F, c, box: [m - 620, low, m + 620, z + 640],
    marks: (G) => `${rect(G, m - ins, low, m - r, z - 40, '#f3d9a0')}${rect(G, m + r, low, m + ins, z - 40, '#f3d9a0')}${rect(G, m - r, low, m + r, z + 10, '#fff')}${pl(G, [[m - ins - 90, z - deep - 8 - (ins + 90) * g], [m - ins, z - deep - 8 - ins * g], [m - ins, z - deep + 50 - ins * g]], GREEN, 2.4)}${pl(G, [[m + ins + 90, z - deep - 8 + (ins + 90) * g], [m + ins, z - deep - 8 + ins * g], [m + ins, z - deep + 50 + ins * g]], GREEN, 2.4)}${pl(G, [[m - 140, z + 70], [m - 300, z - 300 * g + 6]], RED, 2.6)}${pl(G, [[m + 140, z + 70], [m + 300, z + 300 * g + 6]], RED, 2.6)}${dim(G, [m - r, low + 60], [m + r, low + 60])}`,
    notes: [
      { at: [m + 100, z + 330], to: [m + 400, z + 420], text: t(air ? 'exhaust hood (avluftshuv), insulated, above the snow that stays on the roof' : 'vent hood (avloppsluftare), above the snow that stays on the roof; no valve in it') },
      { at: [m + 220, z + 40 + 220 * g], to: [m + 480, z + 200 + 200 * Math.max(0, g)], text: t('roof passage made for this covering (red), its upper edge under the covering above it') },
      { at: [m - ins - 40, z - deep - 8 - (ins + 40) * g], to: [m - 480, z - deep - 160 - 480 * Math.max(0, g) + 480 * Math.max(0, -g)], text: t('collar on the underlay (green), taped to the pipe: the second layer against water') },
      { at: [m + r + 25, low + 230], to: [m + 430, low + 160], text: tv('pipe Ø{d} with 50 mm insulation all the way through the cold attic: no condensation runs back', { d: 2 * r }) },
      { at: [m - r, low + 20], to: [m - 430, low + 90], text: t('at the ceiling: a collar on the vapour barrier, airtight; the pipe goes up in the bay, no member is cut') },
    ] };
}
