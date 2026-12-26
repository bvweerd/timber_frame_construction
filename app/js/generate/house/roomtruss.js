// Trusses with a storage room (*takstolar med förrådsrum*, `roof.loft.kind: 'room'`, docs/variants.md, Storage loft): the
// factory trusses of a cold attic with two knee posts and a collar instead of the W webs, so the storage floor (loft.js)
// is as wide as the room between the posts instead of the triangle between the webs. Cold storage over one storey or a
// full upper storey: the insulation stays on the ceiling. Designed and delivered by the truss maker; the app gives the
// order and draws the members, and claims no strength for them (as for the attic trusses, attictruss.js).
import { loftStrip, underside } from './roofplan.js';
import { ROLE } from '../../core/roles.js';

/** Is a storage room in the trusses asked for? @param {any} roof */
export const asksRoom = (roof) => typeof roof.loft === 'object' && roof.loft?.kind === 'room';

/** Do the trusses of this strip have the room? @param {any} h @param {any} R @param {any} s */
export const hasRoom = (h, R, s) => asksRoom(R.roof) && !R.ridgeBeam && !R.tie && !R.siteBuilt && !R.hip && !R.mono && !!h.project.heated && h.loftHere !== false && loftStrip(h).id === s.id;

/** The bottom chord of the factory trusses of a strip: deeper under a room. */
export const chordOf = (h, R, s) => (hasRoom(h, R, s) ? R.HR.loft.room.bottom_chord : R.HR.truss.bottom_chord);

/**
 * The room in the truss: the risers and the storage floor as loft.js builds them (the lowest riser where the deepest that
 * keeps the floor within the loose-fill does not fit), the knee posts where the top chord is wall_mm above the floor, the
 * collar at ceiling_mm where the ridge leaves room for it.
 * @param {any} h @param {any} R @param {any} s strip
 */
export function roomSection(h, R, s) {
  const { H } = h, L = R.HR.loft, Q = L.room, dim = (x) => Number(x.split('x')[1]), hb = dim(Q.bottom_chord), jd = dim(L.joist), post = dim(Q.post), collar = dim(Q.collar);
  const ins = R.HR.ceiling.insulation_mm, cm = (s.c0 + s.c1) / 2, zU0 = underside(s, H, R.tan), zU = (c) => zU0(c) + R.lift;
  const riser = [...L.riser_depths].reverse().find((r) => hb + r + jd <= ins) ?? L.riser_depths[0];
  const zR = H + hb + riser, zJ = zR + jd, zF = zJ + L.floor_mm;
  // (no wider than a riser in one stock length)
  const max = Math.floor((h.b.cat.maxLengthOf('structural', `45x${riser}`) - 2 * h.b.cat.endTrim - h.b.cat.kerf) / 10) * 10;
  const lo = Math.min(cm, Math.max(cm - max / 2, s.c0 + post, s.c0 + (zF + Q.wall_mm - zU(s.c0)) / R.tan)), hi = s.c0 + s.c1 - lo;
  const zC = zF + Q.ceiling_mm, tie = zU(cm) - zC - collar > 100 ? { z: zC, d: collar, c: s.c0 + (zC - zU(s.c0)) / R.tan } : null;
  return { riser, zR, zJ, zF, lo, hi, rLo: lo, rHi: hi, hb, post, collar: tie, free: (tie ? zC : zU(cm)) - zF };
}

/** What the truss maker's product allows, before anything is built. @returns {boolean} */
export function roomAllowed(h, R, s) {
  const { b } = h, T = R.HR.attic_truss, D = s.c1 - s.c0, X = roomSection(h, R, s), Q = R.HR.loft.room;
  if (R.pitch < T.min_pitch || R.pitch > T.max_pitch) { b.message('error', `Trusses with a storage room: made for pitches of ${T.min_pitch}–${T.max_pitch}° (truss makers); this roof has ${R.pitch}°. The storage loft between the webs of W trusses fits under a lower roof.`, 'roof.loft'); return false; }
  if (D > T.max_span_mm && s.mid == null) b.message('error', `Trusses with a storage room: ${Math.round(D)} mm between the eaves walls is more than the ${T.max_span_mm} mm truss makers recommend; carry the trusses on an interior wall too (Truss support), or choose the loft between the webs of W trusses.`, 'roof.loft');
  if (X.free < Q.standing_mm) b.message('warning', `Trusses with a storage room: ${Math.round(X.free)} mm free height under the ridge, less than the ${Q.standing_mm} mm one can stand in (practice) – a steeper roof or a wider house.`, 'roof.loft');
  return true;
}

/** The knee posts, the collar and the king post above it, in place of the W webs of one truss. */
export function roomWebs(h, R, { s, zU, cm }, { shape, bar }, a) {
  const X = roomSection(h, R, s), z0 = h.H + X.hb;
  for (const [p, q] of [[X.lo - X.post, X.lo], [X.hi, X.hi + X.post]]) shape(['Truss knee post', ROLE.trussWeb], a, [[p, z0], [q, z0], [q, zU(q)], [p, zU(p)]]);
  const C = X.collar;
  if (!C) return;
  const c1 = C.c + C.d / R.tan, r = (c) => s.c0 + s.c1 - c;
  shape(['Truss collar', ROLE.trussWeb], a, [[C.c, C.z], [r(C.c), C.z], [r(c1), C.z + C.d], [c1, C.z + C.d]]);
  if (zU(cm) - C.z - C.d > 300) bar(['Truss web', ROLE.trussWeb], a, [cm, C.z + C.d], [cm, zU(cm)]);
}
