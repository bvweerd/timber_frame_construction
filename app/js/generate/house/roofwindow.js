// Roof windows (*takfönster*) in the sloping ceiling of a roof with the floor as tie (tieroof.js): a centre-pivot window
// 550 wide between two rafters c/c 600, so no rafter is cut and every rafter pair stays a tied frame. A header of the
// rafter section between the two rafters above and below the frame (plumb, screwed through the rafters into its end
// grain) carries the battens, the roofing and the snow over the window and holds the lining; the window with its
// flashing and vapour barrier collar is bought as one unit. Checked: the headers in bending and their screws in shear
// (EN 1995-1-1 6.1.6, 8.7 in end grain); the place against the knee wall, the collar ties and the ridge. Practice:
// roof window makers' installation guides (Velux, Fakro), Svenskt Trä Träguiden (växling för takfönster).
import { lineLoad } from '../../structure/loads.js';
import { screw } from './planks.js';
import { result } from './bracing.js';
import { dormerOver } from './dormer.js';
import { ROLE } from '../../core/roles.js';
import { clsOf } from '../common.js';

/** A roof window entry of the dormer list of a storey (`type: 'roofWindow'`). */
export const isRoofWindow = (d) => d?.type === 'roofWindow';

/**
 * The roof windows of the upper storey under a tie roof, resolved on their eaves wall: side sd (−1 at c0), the centre
 * along the ridge and a point in the room under it (for the daylight of the rooms). Errors for one not on an eaves wall.
 * @param {any} h @param {any[]} list @param {{ S: any, F: any, at: (c: number, a: number) => any, inset: number, k: number }} g at: the roof strip of an eaves line at a place along the ridge; inset, k: the place and height of the knee walls
 */
export function resolveRoofWindows(h, list, { S, F, at, inset, k }) {
  const { b, rules } = h, RW = rules.framing.house_roof.roof_window, out = [];
  for (const d of list) {
    const w = S.walls.find((x) => x.id === d.wall && x.exterior && Math.abs(F.ac(x.a)[1] - F.ac(x.b)[1]) < 1);
    if (!w) { b.message('error', `Roof window ${d.id}: wall ${d.wall} is not an eaves wall of the upper storey (a roof window sits in the slope above an eaves wall).`, 'roof.roofWindow'); continue; }
    const A = F.ac(w.a), C = F.ac(w.b), dir = Math.sign(C[0] - A[0]) || 1, a = (A[0] + C[0]) / 2 + dir * Number(d.centre ?? 0);
    const s = at(A[1], a), sd = Math.abs(A[1] - s.c0) < 1 ? -1 : 1, knee = sd < 0 ? s.c0 + inset : s.c1 - inset;
    const size = RW.sizes[d.size] ? d.size : RW.default_size;
    if (d.size && !RW.sizes[d.size]) b.message('warning', `Roof window ${d.id}: size ${d.size} is not one that fits between rafters c/c 600 (${Object.keys(RW.sizes).join(', ')}); ${size} is used (Roof window: size).`, 'roof.roofWindow');
    const half = RW.sizes[size][0] / 2 + RW.bay_clear_mm;
    out.push({ id: d.id, wall: w.id, sd, a, size, bay: [a - half, a + half], sill: d.sill == null ? null : Number(d.sill), knee: k, P: F.xy(a, knee - sd * 400), out: F.xy(0, sd).map((x, i) => x - F.xy(0, 0)[i]) });
  }
  return out;
}

/**
 * Build the roof windows of the roof context h (h.roofWindows): pick the bay between two rafters (xs, all rafter
 * positions along the ridge, sorted) that holds the centre, place the frame from its lower edge up the slope, headers
 * above and below, screws, the window unit. Fills R.roofWindowOut ({ id, A m², out }) for the energy balance.
 */
export function buildRoofWindows(h, R, geo, xs, hr) {
  const { b, rules, loads } = h, RW = rules.framing.house_roof.roof_window, S = rules.structure, { s, zU, cm } = geo, A = R.A;
  const board = rules.framing.house.storey.floor_board, T = S.timber, cls = clsOf(h, hr), m = T[cls], kmod = T.kmod[loads.serviceClass][S.snow.duration];
  const all = [...xs].sort((p, q) => p - q), sa = Math.sin(Math.atan(R.tan));
  R.roofWindowOut = [];
  for (const w of h.roofWindows ?? []) {
    const [W, L] = RW.sizes[w.size];
    // the bay: between two rafters that are not gable rafters, clear of a dormer opening and its trimmers
    const i = all.findIndex((x, k) => k + 1 < all.length && w.a >= x + 45 && w.a <= all[k + 1]);
    const x0 = i >= 0 ? all[i] + 45 : null, x1 = i >= 0 ? all[i + 1] : null;
    if (x0 == null || i === 0 || i === all.length - 2) { b.message('error', `Roof window ${w.id}: its centre is not between two rafters of the roof clear of the gables; move it along the wall.`, 'roof.roofWindow'); continue; }
    if (x1 - x0 < W) { b.message('error', `Roof window ${w.id}: ${Math.round(x1 - x0)} mm between the rafters there – a window ${W} wide needs a bay of its own, which cannot be made this close to the trimmers of a dormer or the stairs opening; move it along the wall.`, 'roof.roofWindow'); continue; }
    if ((h.dormers ?? []).some((d) => d.calc && d.sd === w.sd && x1 + 90 > d.aL && x0 - 90 < d.aR)) { b.message('error', `Roof window ${w.id}: it lies in the opening or beside the trimmers of a dormer; move it along the wall.`, 'roof.roofWindow'); continue; }
    if (dormerOver(h, all[i], w.sd)) continue;
    const mid = (x0 + x1) / 2;
    if (Math.abs(mid - w.a) > 1) b.message('warning', `Roof window ${w.id}: placed in the middle of the bay between the rafters, ${Math.round(Math.abs(mid - w.a))} mm from its centre as drawn (a roof window sits between two rafters; the rafters are not cut).`, 'roof.roofWindow');
    // its lower edge: the sill as given, or just above the knee wall; along the slope up from there (left side terms)
    const knee = w.knee ?? 0, sill = w.sill ?? knee + RW.lining_mm;
    if (sill < knee) { b.message('error', `Roof window ${w.id}: its lower edge at ${sill} mm is below the top of the knee wall (${knee} mm); raise it.`, 'roof.roofWindow'); continue; }
    const cIn = s.c0 + (h.H + board + sill + 41 - zU(s.c0)) / R.tan, cTop = cIn + L * Math.cos(Math.atan(R.tan));
    const hLo = [cIn - RW.gap_mm - 45, cIn - RW.gap_mm], hHi = [cTop + RW.gap_mm, cTop + RW.gap_mm + 45];
    if (hHi[1] > cm - 100) { b.message('error', `Roof window ${w.id}: it runs up to the ridge; a shorter size or a lower sill.`, 'roof.roofWindow'); continue; }
    const zCollar = R.collar ? zU(s.c0) + R.collar.zu : Infinity;
    if (zU(hHi[0]) + hr > zCollar - 20) { b.message('error', `Roof window ${w.id}: its upper header reaches the collar ties; a shorter size or a lower sill.`, 'roof.roofWindow'); continue; }
    const cc = (c) => (w.sd < 0 ? c : s.c0 + s.c1 - c);
    for (const [k, [c0, c1]] of [hLo, hHi].entries()) {
      const z0 = zU(c1);
      A.box('Roof window header (växel)', `45x${hr}`, [x0, cc(c0), z0], [x1, cc(c1), z0 + hr], { groups: ['structural'], role: ROLE.upperHeader, origin: 'rule:roof.roofWindow', element: `roof/roofwindow/${w.id}/${k ? 'upper' : 'lower'}`, note: `between the rafters ${k ? 'above' : 'below'} roof window ${w.id}, plumb, ${RW.gap_mm} mm from its frame; screwed through the rafters` });
      for (const [x, dx] of [[x0, -1], [x1, 1]]) for (let j = 0; j < RW.screws_per_end; j++) A.screw([x - dx * -45, cc((c0 + c1) / 2), z0 + (hr * (j + 1)) / (RW.screws_per_end + 1)], [-dx, 0, 0], { through: 45, receive: x1 - x0, penetration: 100, type: 'structural_screw_8', label: 'rafter – roof window header (into its end grain)' });
    }
    // the window in the plane of the roofing (it stands that high above the rafters with its flashing), centred in the bay;
    // its frame stands square to the slope over the opening between the headers, so its face lies that much lower down it
    const lift = (R.build ?? 0) + 10 * Math.cos(Math.atan(R.tan)), top = (c) => zU(c) + hr / Math.cos(Math.atan(R.tan)) + lift * Math.cos(Math.atan(R.tan)), dn = lift * sa, wa = mid - W / 2, wb = mid + W / 2;
    b.shape({ name: `Roof window ${w.id} (${w.size})`, role: ROLE.window, poly: [[wa, cc(cIn - dn), top(cIn)], [wb, cc(cIn - dn), top(cIn)], [wb, cc(cTop - dn), top(cTop)], [wa, cc(cTop - dn), top(cTop)]].map((p) => A.p(...p)), n: A.d(0, w.sd * sa, Math.cos(Math.atan(R.tan))), axis: A.d(1, 0, 0), t: 20, colour: '#9fc4d8', opacity: 0.8, layer: 'roof' });
    b.unit('roof_window', W, L, `${w.id} between the rafters, lower edge ${Math.round(sill)} mm above the floor`, `${w.size} (${W / 10} × ${L / 10} cm)`);
    // the headers: the roof (boarding, roofing, snow) over half the window and the gap each, as a beam between the rafters
    const span = x1 - x0, q = lineLoad(S, { g: loads.gRoof, q: loads.snow.s, width: L / 2 + RW.gap_mm, safetyClass: loads.safetyClass });
    const M = (q.uls * span ** 2) / 8, kh = Math.min(m.kh_max, Math.max(1, (m.kh_ref / hr) ** m.kh_exp)), fm = (kmod * kh * m.f_m_k) / m.gamma_M, sig = M / ((45 * hr * hr) / 6);
    const V = (q.uls * span) / 2 / 1000, Rd = RW.screws_per_end * screw(S, 'structural_screw_8', cls, 45, 100, h, S.snow.duration, true);
    result(b, 'beam', `Roof window ${w.id}: headers between the rafters`, `45 × ${hr} ${cls}, ${Math.round(span)} mm, ${RW.screws_per_end} screws ø8 each end`, [
      { check: 'header: bending (roof and snow over half the window)', ref: 'EN 1995-1-1 6.1.6', value: sig, limit: fm, u: sig / fm, unit: 'N/mm²' },
      { check: `screws ø8 through the rafter into the end grain of the header (${V.toFixed(2)} kN per end)`, ref: 'EN 1995-1-1 8.7 (end grain)', value: V, limit: Rd, u: V / Rd, unit: 'kN' },
    ], 'screw the header with joist hangers', 'roof.roofWindow');
    widerBay(h, w, all, i, R.tieInfo?.fl?.spacing ?? R.tieInfo?.spacing ?? 600);
    R.roofWindowOut.push({ id: w.id, size: w.size, A: ((W - 20) * (L - 20)) / 1e6, l: (2 * (W + L)) / 1000, out: w.out, sill, poly: [[wa, cIn], [wb, cIn], [wb, cTop], [wa, cTop]].map(([a, c]) => A.p(a, cc(c), 0).slice(0, 2)) });
    b.message('info', `Roof window ${w.id}: ${w.size} (${W} × ${L} mm) between the rafters, lower edge ${Math.round(sill)} mm above the floor, headers 45 × ${hr} above and below; the rafters are not cut, so every rafter pair stays tied.`, 'roof.roofWindow');
  }
}

/**
 * The bay of a roof window is wider than the joist spacing (positions in floorgeom.js): the floor joists beside it carry
 * a wider strip of floor than they were sized for (the roof members are sized for it, fl.trib). Their strength checks
 * are linear in the load: each utilisation scaled by the widest strip over the spacing (not the vibration checks, under
 * a point load). all: the rafter positions along the ridge (one on every joist), i: the rafter left of the window.
 */
function widerBay(h, w, all, i, sp) {
  const { b } = h, trib = (k) => (all[k + 1] - all[k - 1]) / 2;
  const t = Math.max(...[i - 1, i, i + 1, i + 2].filter((k) => k > 0 && k < all.length - 1).map(trib));
  if (!(t > sp + 1)) return;
  const f = t / sp, checks = b.strength.filter((x) => /^Floor joists of the upper storey/.test(x.member)).flatMap((x) => x.checks.filter((c) => !/vibration|frequency/.test(c.check)).map((c) => ({ ...c, check: `${x.member}: ${c.check}`, value: c.value * f, u: c.u * f })));
  if (!checks.length) return;
  result(b, 'beam', `Roof window ${w.id}: the floor joists beside it`, `a strip of ${Math.round(t)} mm on the widest instead of ${Math.round(sp)} (the bay of the window); every check scaled by ${f.toFixed(2)}`, checks, 'move the window or choose deeper joists', 'roof.roofWindow');
}

/**
 * The widest strip of roof a rafter pair carries beside the bay of a roof window (the bay c/c and one spacing, halved):
 * the rafters, the joists as ties, their nailing plates and the collars of the tie roof are sized for it (fl.trib).
 */
export function roofWindowStrip(fl) {
  for (const w of fl.roofWindows ?? []) fl.trib = Math.max(fl.trib ?? fl.spacing, (w.bay[1] - w.bay[0] + 45 + fl.spacing) / 2);
}
