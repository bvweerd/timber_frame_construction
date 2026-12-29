// The external screens (zipscreen, vertikalmarkis) the user asked for on a window or a glazed door (opening.screen): a
// bought unit with a cassette over the opening and a guide on both sides, on the casings. What it does against the heat
// of summer is in windowrules.js. Sizes: rules framing.house.windows.screen.
import { ROLE } from '../../core/roles.js';
import { sourceOf } from './fire.js';

/** @param {any} h the ground storey @param {(h: any, w: any) => any} outside the frame of a wall outside (terrace.js) */
export function screens(h, outside) {
  const { b, rules } = h, S = rules.framing.house.windows.screen, out = [], blocked = [], casing = rules.framing.facade.casing_t_mm;
  for (const [k, lv] of h.levels.entries()) for (const w of lv.walls.filter((x) => x.exterior && !x.existing)) for (const o of lv.openings.get(w.id) ?? []) {
    if (!sourceOf(h.project, o.id)?.screen || o.product === 'passage' || o.product === 'garage_door') continue;
    if (o.kind === 'door' && o.width < rules.framing.house.windows.glazed_door_min_mm) { b.message('warning', `Screen at ${o.id}: this door has no glass to shade; no screen is counted.`, 'windows.screen'); continue; }
    const width = Math.round(o.u1 - o.u0) + 2 * S.guide_mm, high = width > S.wide_from_mm ? S.wide_cassette_mm : S.cassette_mm, height = Math.round(o.z1 - o.z0) + high;
    if (width < S.min_width_mm || width > S.max_width_mm) b.message('warning', `Screen at ${o.id}: ${width} mm wide with its guides – this product is made from ${S.min_width_mm} to ${S.max_width_mm} mm; ask another maker, or change the window.`, 'windows.screen');
    const { A } = outside(h, w), z = lv.z ?? 0, P = (u, y) => A.p(u, casing, z + y), box = (name, u0, u1, z0, z1, t, kg) => b.shape({ name, role: ROLE.screen, poly: [P(u0, z0), P(u1, z0), P(u1, z1), P(u0, z1)], n: A.d(0, 1, 0), axis: A.d(1, 0, 0), t, colour: '#3f4548', layer: 'cladding', kg });
    box('External screen: cassette', o.u0 - S.guide_mm, o.u1 + S.guide_mm, o.z1, o.z1 + high, high, 6);
    for (const u of [o.u0 - S.guide_mm, o.u1]) box('External screen: side guide', u, u + S.guide_mm, o.z0, o.z1, 45, 2);
    b.unit('window_screen', width, height, `${o.id} in wall ${w.id}`);
    out.push({ id: o.id, wall: w.id, storey: k, width, height });
    if (o.product !== 'window_tilt_turn' && !sourceOf(h.project, o.id)?.fireRated) blocked.push(o.id);
  }
  if (!out.length) return;
  b.message('info', `External screens at ${out.map((x) => x.id).join(', ')}: screw the side guides through the casing and its batten into the stud beside the opening. Each motor needs a power supply: let the electrician lay a conduit to the top corner of the window before the cladding goes on, and seal it in the wind barrier and the vapour barrier.`, 'windows.screen');
  if (blocked.length) b.message('warning', `Screens at ${blocked.join(', ')}: these windows or doors open outwards, so they can only be opened while the screen is up. Choose a window that tilts and turns inwards to air behind the screen, or keep it a window you open only without sun.`, 'windows.screenOpens');
  return out;
}
