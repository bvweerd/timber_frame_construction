// Joints and members checked after the walls are framed: the screws between the planks of a header, the wind on a window
// passed to its header, the ends of the studs, and the tops of the interior walls (docs/structural-review.md).
import { refOf } from './plan.js';
import { wallAbove } from './floorgeom.js';
import { plateAnchors } from './connections.js';
import { rackingSheets, result } from './bracing.js';
import { plyScrews, screw, worst } from './planks.js';
import { sheetNail } from '../../structure/screws.js';

const r2 = (x) => Math.round(x * 100) / 100;
/** Suction on a stud or a window near a corner, design (kN/m²). */
const suction = (h) => { const S = h.rules.structure, W = S.wind; return S.safety.gamma_d[h.loads.safetyClass] * S.combination.q * h.loads.wind.qp * (Math.abs(W.cpe.A) + W.cpi.pressure); };

/** The planks of a header made on site work together through their screws; a header takes the wind on its window. */
export function headerJoints(h) {
  const { b, rules } = h, S = rules.structure, T = S.timber, plies = [], wind = [];
  for (const w of h.walls) for (const o of h.openings.get(w.id) ?? []) {
    const H = o.header, frame = refOf(w), ts = Number(frame.stud.split('x')[0]);
    if (!H.result || !H.load) continue;
    const name = `opening ${o.id}, wall ${w.id}`, L = o.width + (H.jacks ?? 1) * ts, p = plyScrews(h, H, o.width, ts);
    if (p) plies.push({ check: `screws ø6 between the planks, ${p.rows === 3 ? 'three' : 'two'} every ${p.step} (${name})`, ref: 'EN 1995-1-1 8.2.2, 8.7.1', value: r2(p.F), limit: r2(p.R), u: p.F / p.R, unit: 'kN' });
    if (!w.exterior || !h.loads.wind) continue;
    // the wind on the upper half of the unit and on the header: across the header and the top plate over it, which bend
    // together (both nailed under the trusses or joists); each takes its share by its stiffness
    const qw = (suction(h) * ((o.z1 - o.z0) / 2 + H.depth)) / 1000, M = (qw * (L / 1000) ** 2) / 8, t = H.kind === 'solid' ? ts : H.width, k = H.kind === 'solid' ? H.plies ?? 2 : 1, d = Number(frame.stud.split('x')[1]);
    const Ih = (k * H.depth * t ** 3) / 12, Ip = (ts * d ** 3) / 12, I = Ih + Ip, m = T[H.cls], kmod = T.kmod[h.loads.serviceClass][S.wind.duration];
    const fh = (kmod * m.f_m_k) / m.gamma_M, mp = T[b.cat.calcClass(frame.stud)], fp = (kmod * mp.f_m_k) / mp.gamma_M, sh = (M * 1e6 * (t / 2)) / I, sp = (M * 1e6 * (d / 2)) / I;
    const up = Math.max(0, ...H.result.checks.filter((c) => /^bending/.test(c.check) && !/permanent/.test(c.check)).map((c) => c.u)) * (H.result.kmod / kmod);
    const u = Math.max(up + (S.timber.k_m * W0(S) * sh) / fh, (T.k_m * up) + sh / fh, sp / fp);
    wind.push({ check: `header and top plate with the wind on the window (${name})`, ref: 'EN 1995-1-1 6.1.6 (6.11), (6.12)', value: r2(u), limit: 1, u, unit: '' });
  }
  const rows = [worst(plies), worst(wind)].filter(Boolean);
  if (rows.length) result(b, 'joint', `Headers${at(h)}: screws and wind`, 'the hardest header of the storey', rows, 'a header of glulam, a deeper one or a narrower opening.', 'strength.header');
}

/** The wind beside full snow counts with its ψ0. */
const W0 = (S) => S.wind.psi0;
const at = (h) => ((h.levels?.length ?? 1) > 1 ? (h.onFloor ? ', upper storey' : ', ground storey') : '');

/** The ends of the studs of the outer walls: two screws through each plate against the wind, with the sheathing where they are not enough. */
export function studEnds(h) {
  const { b, rules } = h, S = rules.structure, dur = S.wind.duration, rows = [];
  for (const w of h.walls.filter((x) => x.exterior)) {
    const l = refOf(w), ts = Number(l.stud.split('x')[0]), cls = b.cat.calcClass(l.stud), L = w.top ? Math.max(...w.top.map(([, z]) => z)) : h.H;
    const F = (suction(h) * (l.spacing / 1000) * (L / 1000)) / 2, R = 2 * screw(S, 'structural_screw_5', cls, ts, 55, h, dur, true);
    // the sheets on the frame are nailed to the plate and to the stud: the fasteners in the plate over one stud bay
    const X = S.racking.sheets, k = S.timber.kmod[h.loads.serviceClass][dur], sheets = Math.max(0, ...rackingSheets(w.layers).map((y) => X[y.material]).filter(Boolean).map((x) => ((k * x.F_f_Rk * sheetNail(S, cls, x.nail)) / x.gamma_M) * Math.floor(l.spacing / x.s)));
    const own = F <= R, cap = own ? R : R + sheets * Math.sqrt(1 - Math.min(0.99, h.rackU?.[Math.abs(w.u[0]) >= 0.5 ? 'x' : 'y'] ?? 0) ** 2);
    rows.push({ check: `end of a stud under the wind on two screws ø5${own ? '' : ' and the edge fasteners of the sheathing'} (wall ${w.id})`, ref: 'EN 1995-1-1 8.3.1.2 (4), 8.7.1', value: r2(F), limit: r2(cap), u: F / cap, unit: 'kN' });
  }
  if (rows.length) result(b, 'joint', `Stud ends${at(h)}`, 'the screws through the top and bottom plates', [worst(rows)], 'angle brackets at the ends of the studs.', 'strength.stud');
}

/**
 * The top of an interior wall under trusses, joists or noggins between them: screws at the spacing of practice, and in a
 * wall that braces the house as many as its share of the wind needs (h.feet, stability.js).
 */
export function interiorTops(h) {
  const { b, rules } = h, sp = rules.framing.fixings.interior_top, each = rules.structure.anchors.floor_screw_shear, rows = [], over = h.levels?.[1] && !h.onFloor ? h.levels[1] : null;
  for (const w of h.walls.filter((x) => !x.exterior && !x.cheek)) {
    const F = Math.max(0, ...(h.feet ?? []).filter((x) => x.wall === w).map((x) => x.F)), braces = plateAnchors(h, w).each > 0 && F > 0;
    const n = Math.max(Math.ceil(w.len / (braces || w.loadBearing ? sp.bracing_mm : sp.spacing_mm)) + 1, Math.ceil(F / each));
    b.item('top_screw', n, `top plate of interior wall ${w.id} into the ${over ? 'joists' : 'trusses, joists or rafters'} or noggins between them${over && wallAbove(over, w) ? ' (under a wall of the upper storey)' : ''}${w.loadBearing || braces ? '' : '; a wall that carries nothing with some play, the trusses move under snow'}`);
    if (braces) rows.push({ check: `wind into the top of wall ${w.id} on ${n} screws`, ref: 'EN 1995-1-1 8.7.1', value: r2(F), limit: r2(n * each), u: F / (n * each), unit: 'kN' });
  }
  if (rows.length) result(b, 'joint', `Tops of the bracing interior walls${at(h)}`, 'screws into the trusses, joists or noggins above', [worst(rows)], 'more screws, or noggins closer together.', 'strength.racking');
}
