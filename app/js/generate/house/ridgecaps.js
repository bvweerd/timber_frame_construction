// What closes the ridge outside: ridge tiles (*nockpannor*) one by one on a ridge batten (*nockläkt*), or a folded cap
// (*nockplåt*) in lengths on a sheet roof. The tiles and caps are bought by the metre of ridge (rooflayers.js).
import { ROLE } from '../../core/roles.js';

/**
 * @param {any} h @param {any} R roof context @param {{ a0: number, a1: number, c: number, z: number }} o the ridge line:
 *   its ends along the ridge, its place across, and the top of the framing there (z) @param {number} bt the boarding
 */
export function ridgeCaps(h, R, { a0, a1, c, z }, bt) {
  const { b, rules } = h, C = rules.framing.house_roof.ridge, kind = R.roof.covering, K = kind === 'concrete_tiles' ? C.tile : kind === 'sheet_metal' ? C.cap : null;
  if (!K || a1 - a0 < 1) return;
  const top = z + R.build / R.ca, w = K.width_mm / 2, foot = top - w * R.tan;
  // the section across the ridge: half round over the tiles, or folded along both slopes
  const half = kind === 'concrete_tiles' ? [[w, foot - 15], [w, foot + 12], [w * 0.82, top + K.over_mm * 0.35], [w * 0.45, top + K.over_mm * 0.87]] : [[w, foot - 2], [w, foot + 4]];
  const sec = [...half.map(([x, y]) => [c + x, y]), [c, top + (kind === 'concrete_tiles' ? K.over_mm : 6)], ...half.slice().reverse().map(([x, y]) => [c - x, y])];
  const n = Math.ceil((a1 - a0) / K.cover_mm - 1e-6), step = (a1 - a0) / n;
  for (let i = 0; i < n; i++) b.shape({ name: kind === 'concrete_tiles' ? 'Ridge tile (nockpanna)' : 'Ridge cap (nockplåt)', role: ROLE.ridgeCap, poly: sec.map(([x, y]) => R.A.p(a0 + i * step, x, y)), n: R.F.along, axis: R.F.across, t: step, colour: R.cov.colour, layer: 'roof', kg: ((K.kg_m ?? 0) * step) / 1000 });
  if (!C.batten || kind !== 'concrete_tiles') return;
  // the batten on edge in its holders, on the counter battens; bought by the metre like the tile battens
  const [bw, bh] = C.batten.split('x').map(Number), z0 = z + (bt + (R.cov.counter_batten ?? 0)) / R.ca;
  b.shape({ name: 'Ridge batten (nockläkt)', role: ROLE.ridgeBatten, poly: [[-bw / 2, z0], [bw / 2, z0], [bw / 2, z0 + bh], [-bw / 2, z0 + bh]].map(([x, y]) => R.A.p(a0, c + x, y)), n: R.F.along, axis: R.F.across, t: a1 - a0, colour: '#d9b36c', layer: 'roof' });
  b.quantity('ridge_batten_45x70', (a1 - a0) / 1000, 'on edge in the ridge batten holders, on the counter battens; the ridge tiles screwed to it');
}
