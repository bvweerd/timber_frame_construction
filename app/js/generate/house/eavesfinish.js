// The outside of the eaves (rules house_roof.eaves_finish): the eaves flashing (*fotplåt*) that leads the water off the
// råspont into the gutter, and the underside of the overhang: open (the råspont and the rafter ends in sight, painted)
// or boxed in (*inklädd takfot*: boards under the rafter ends from the fascia to a ventilation gap at the cladding, the
// fascia as high as the rafter ends; level under joist ends that stick out past the wall). The choice is roof.eaves: 'open' (default) or 'boxed'.
import { ROLE } from '../../core/roles.js';
import { facadeOf } from './drainage.js';
import { verge } from './verge.js';

/** @param {any} h the ground storey @param {any} top the context the roof stands on @param {any} R @param {any} roof the result of buildRoof (eavesRuns); gets roof.eavesFinish */
export function eavesFinish(h, top, R, roof) {
  const { b } = h, E = R.HR.eaves_finish, boxed = R.roof.eaves === 'boxed', slope = Math.hypot(1, R.tan);
  if (!roof.eavesRuns.length) return;
  const flashed = R.cov.boarding && R.roof.covering !== 'shingles';       // shingles have their drip edge
  const lo = Math.max(0, ...h.walls.filter((w) => w.exterior).map((w) => -Math.min(...w.layers.map((l) => l.p))));
  b.begin('Outside of the eaves', boxed ? 'boxed in: boards under the rafter ends, a ventilation gap at the cladding' : 'open: råspont and rafter ends in sight, painted');
  // joists that stick out past the wall (the floor or the ceiling as tie): the boards lie level under their ends
  const tie = R.tie && R.tieInfo?.fl ? top.H - R.tieInfo.fl.depth : null;
  let m2 = 0, extra = 0, battens = 0, level = null;
  for (const r of roof.eavesRuns) {
    const Q = r.hip?.R ?? R, wall = facadeOf(r.hip ? r.hip.top : top, r) + r.sd * lo, w = Math.abs(r.c - wall), len = r.v - r.u, end = r.depth * slope;
    const put = (name, role, quad, n, t, colour, layer) => b.shape({ name, role, poly: quad.map(([a, c, z]) => Q.A.p(a, c, z)), n: Q.A.d(...n), axis: Q.F.along, t, colour, layer });
    if (flashed) {
      const c = r.c + r.sd * 22, z = r.z + 10;
      put('Eaves flashing (fotplåt)', ROLE.dripEdge, [[r.u, c, z - E.flashing_drop_mm], [r.v, c, z - E.flashing_drop_mm], [r.v, c, z], [r.u, c, z]], [0, r.sd, 0], 1.5, '#1f2022', 'roof');
    }
    const inner = r.corner ? w : 0;                                       // mitred at the corners of a hip roof
    const flat = boxed && tie != null && !r.hip ? Math.min(tie, r.z - end) : null;
    m2 += ((len - inner) * w * (flat == null ? slope : 1)) / 1e6;
    if (!boxed) continue;
    if (flat != null) level = flat;
    const zb = (c) => flat ?? r.z - end + Math.abs(c - r.c) * R.tan, ci = wall + r.sd * E.vent_gap_mm, k = inner * (1 - E.vent_gap_mm / w);
    put('Boarding under the eaves (takfotspanel)', ROLE.soffit, [[r.u, r.c, zb(r.c)], [r.v, r.c, zb(r.c)], [r.v - k, ci, zb(ci)], [r.u + k, ci, zb(ci)]], flat == null ? [0, (-r.sd * R.tan) / slope, -1 / slope] : [0, 0, -1], 22, '#f1ede4', 'cladding');
    const more = flat == null ? end + 22 * slope - 145 : r.z - 145 - flat + 22;
    // a frame for the level boards: along the wall and the fascia, and every 600 across and up behind the fascia
    if (flat != null) battens += (2 * len + (len / 600) * (w + more)) / 1000;
    if (more > 10) {
      put('Fascia, lower board', ROLE.fascia, [[r.u, r.c, r.z - 145 - more], [r.v, r.c, r.z - 145 - more], [r.v, r.c, r.z - 145], [r.u, r.c, r.z - 145]], [0, r.sd, 0], 22, '#f1ede4', 'cladding');
      extra += (Math.ceil(more / 145) * len) / 1000;
    }
  }
  if (flashed) b.quantity('eaves_flashing', roof.eaves + (R.dormerOut ?? []).reduce((x, d) => x + (d.eaves.length ?? d.eaves.v - d.eaves.u) / 1000, 0), 'on the råspont along the eaves under the edge of the underlay, down into the gutter');
  // an open eaves of an unheated building: the mesh strip between the trusses or rafters, as the detail draws it (a heated one
  // has it from the ventilation of its attic, rooflayers.js)
  if (!boxed && !h.project.heated && h.walls.length) b.quantity('eaves_vent', roof.eaves, 'closes the open eaves above the wall, birds and insects out');
  if (boxed) {
    b.quantity('cladding_panel_22x120', m2, 'boarding under the rafter ends of the eaves (takfotspanel), along the eaves');
    if (battens) b.quantity('verge_batten_45x70', battens, 'frame of the level boards under the eaves, from the rafter ends and the wall');
    if (extra) b.quantity('fascia_board', extra, 'lower boards of the fascia, over the full height of the rafter ends');
    if (!h.project.heated) b.quantity('eaves_vent', roof.eaves, 'mesh over the ventilation gap in the boarding under the eaves');
  }
  m2 += verge(top, R, roof, { lo, boxed, E, level });
  b.end();
  roof.eavesFinish = { boxed, level, m2, gap: E.vent_gap_mm, flashed: !!flashed, drop: E.flashing_drop_mm };
  b.infoLine('Outside of the eaves', `${boxed ? `boxed in: ${m2.toFixed(1)} m² of boards under the rafter ends and the verges, ${E.vent_gap_mm} mm ventilation gap with mesh at the cladding` : `open: ${m2.toFixed(1)} m² of råspont in sight, painted with the rafter ends`}${flashed ? ', eaves flashing (fotplåt) into the gutter' : ''}`);
}
