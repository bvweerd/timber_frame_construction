// The wind on a garden shed: the boards of its cladding hang on one screw per stud and hold nothing in their own plane, and it
// has no sheathing and no ceiling. Crosses of perforated steel strap in the walls, on the frame behind the cladding, and one
// layer on the top plates under the ties carry the wind to the rim joists; brackets, piers and, where the wind asks for it, a
// concrete pad under every pier hold it down. The statics are those of a house (structure/racking.js).
import { peakPressure } from '../structure/loads.js';
import { nailRk } from '../structure/nailplate.js';
import { wallShares } from '../structure/racking.js';
import { ROLE } from '../core/roles.js';
import { result } from './house/bracing.js';
import { roofPush } from './house/stability.js';
import { clsOf } from './common.js';

const r2 = (x) => Math.round(x * 100) / 100;

/** The own weight of the timber and the roofing, without the piers (kN, at the low density of the class: it holds the shed down). */
function weight(c) {
  const area = (p) => { let v = [0, 0, 0]; for (let i = 1; i + 1 < p.length; i++) { const a = [0, 1, 2].map((k) => p[i][k] - p[0][k]), d = [0, 1, 2].map((k) => p[i + 1][k] - p[0][k]); v = [v[0] + a[1] * d[2] - a[2] * d[1], v[1] + a[2] * d[0] - a[0] * d[2], v[2] + a[0] * d[1] - a[1] * d[0]]; } return Math.hypot(...v) / 2; };
  const timber = c.b.parts.reduce((a, d) => a + ((area(d.bottom) * d.t) / 1e9) * c.rules.structure.timber[c.b.cat.calcClass(d.section ?? '')].rho_k, 0), other = c.b.shapes.reduce((a, d) => a + (d.kg ?? 0), 0);
  return ((timber + other) * 9.81) / 1000;
}

/** The closed pieces of a wall from the bottom to the top plate, at least min long. */
function closed(c, id, min) {
  let list = [c.frames[id]];
  for (const o of c.openings[id]) list = list.flatMap(([p, q]) => (o.u0 - o.k < q && o.u1 + o.k > p ? [[p, o.u0 - o.k], [o.u1 + o.k, q]] : [[p, q]]));
  return list.filter(([p, q]) => q - p >= min);
}

/** The crosses of a wall with every closed piece in k parts, divided at a stud. */
function crosses(c, id, k) {
  const P = c.rules.structure.shed_bracing, H = c.zTop - c.zF, studs = c.members.get(id).filter((m) => m.role === 'stud').map((m) => (m.u0 + m.u1) / 2);
  return closed(c, id, P.min_width * H).flatMap(([p, q]) => {
    const at = [p, ...Array.from({ length: k - 1 }, (_, i) => studs.reduce((a, s) => (Math.abs(s - p - ((q - p) * (i + 1)) / k) < Math.abs(a - p - ((q - p) * (i + 1)) / k) ? s : a), studs[0])), q];
    const bays = at.slice(1).map((e, i) => [at[i], e]);
    return bays.every(([a, e]) => e - a >= P.min_width * H) ? bays : [];
  });
}

/** Wind (kN, characteristic) along dir on the shed above its floor, how high it acts above the piers (m), and what comes in at the top plates. */
function windOn(c, dir, q) {
  const { rules, L, D, zB0, zTop, zRidge } = c, W = rules.structure.wind, cw = (W.cpe.D - W.cpe.E) * W.correlation, m = 1000;
  const b = (dir === 'y' ? L : D) / m, H = (zTop - zB0) / m, hr = (zRidge - zTop) / m;
  const wall = q * cw * b * H, roof = dir === 'y' ? q * roofPush(W, c.project.building.roof.pitch) * b * hr : (q * cw * b * hr) / 2, zr = H + hr / (dir === 'y' ? 2 : 3);
  return { F: wall + roof, z: (wall * H / 2 + roof * zr) / (wall + roof), top: wall / 2 + roof };
}

/** Racking, the plate on the walls, sliding, overturning and uplift of the shed, with the straps and pads they ask for. @param {any} c layout context after the cladding */
export function shedWind(c) {
  const { b, project, rules, X, tP, yw, zF, hJ, zTop, zRidge } = c, S = rules.structure, P = S.shed_bracing, B = S.roof_bracing, A = S.anchors, W = S.wind;
  const site = project.site ?? {}, vb = site.windSpeed ?? W.default_vb, terrain = site.terrain ?? W.default_terrain, w = peakPressure(S, vb, terrain, zRidge / 1000);
  const k = S.safety.gamma_d[c.loads.safetyClass] * S.combination.q, km = S.timber.kmod[c.loads.serviceClass][W.duration], one = (nailRk(S, clsOf(c, c.ws, c.hJ)) * km) / S.connections.nail_gamma_M / 1000;
  c.loads.wind = w;
  b.infoLine('Wind', `vb ${vb} m/s, terrain ${terrain}, qp(${(zRidge / 1000).toFixed(1)} m) = ${w.qp.toFixed(2)} kN/m² (BFS 2024:6 4 kap. 38 §)`);
  const H = (zTop - zF + hJ / 2) / 1000, ids = ['front', 'back', 'left', 'right'], dirOf = (id) => /** @type {'x'|'y'} */ (id === 'front' || id === 'back' ? 'x' : 'y');
  let end = P.nails[0], strap = Math.min(end * one, B.strap_Rk / B.gamma_M2);
  const lineOf = (id, n) => { const list = crosses(c, id, n); return { id, dir: dirOf(id), at: (id === 'front' ? -yw : id === 'back' ? yw : id === 'left' ? -X + tP : X - tP) / 1000, bays: list, r: list.reduce((a, [p, q]) => a + (strap * (q - p)) / 1000 / Math.hypot((q - p) / 1000, H), 0) }; };
  const force = (/** @type {any[]} */ lines) => /** @type {const} */ (['x', 'y']).map((dir) => { const on = windOn(c, dir, w.qp); return { dir, ...on, F: k * on.F, top: k * on.top, ...wallShares(lines, { dir, F: k * on.F, centre: 0 }) }; });
  let lines = ids.map((id) => lineOf(id, 1)), winds = force(lines);
  const most = (l) => Math.max(...winds.map((x) => x.shares.find((s) => s.line === l)?.force ?? 0));
  // more, narrower crosses beside each other in a wall that needs them, then more nails with the strap folded over the top plate
  for (const nails of P.nails) {
    if (nails !== end) { if (!lines.some((l) => most(l) > l.r)) break; end = nails; strap = Math.min(end * one, B.strap_Rk / B.gamma_M2); lines = ids.map((id) => lineOf(id, 1)); winds = force(lines); }
    for (let n = 2; n <= P.max_beside; n++) {
      const next = lines.map((l) => { const m = l.r > 0 && most(l) > l.r ? lineOf(l.id, n) : l; return m.r > l.r ? m : l; });
      if (next.every((l, k) => l === lines[k])) break;
      lines = next; winds = force(lines);
    }
  }
  const help = 'more closed wall between the openings (a cross needs a piece without openings, from corner to opening), or let the structural engineer design the bracing.';
  for (const x of winds) {
    const on = lines.filter((l) => l.dir === x.dir), R = on.reduce((a, l) => a + l.r, 0), rows = [{ check: 'racking: crosses of steel strap in the walls along the wind', ref: 'EN 1995-1-1 8.2.3, statics', value: r2(x.F), limit: r2(R), u: R > 0 ? x.F / R : 9, unit: 'kN' }];
    for (const s of x.shares) if (s.line.r > 0 && s.force > 0.01) rows.push({ check: `strap crosses of the ${s.line.id} wall, with the twist of the building`, ref: 'EN 1995-1-1 8.2.3, statics', value: r2(s.force), limit: r2(s.line.r), u: s.force / s.line.r, unit: 'kN' });
    if (!x.stable) rows.push({ check: 'crosses in walls both ways, not all through one point: nothing holds the twist of the building', ref: 'EN 1995-1-1 9.2.4.1, statics', value: 0, limit: 1, u: 9, unit: '' });
    const n = 2 * pierCount(c), cap = n * A.angle_bracket_shear;
    rows.push({ check: 'sliding: brackets of the rim joists on the piers', ref: 'EN 1995-1-1 8.2.3', value: r2(x.F), limit: r2(cap), u: x.F / cap, unit: 'kN' });
    result(b, 'racking', `Racking of the shed, wind along ${x.dir}`, `wind ${x.F.toFixed(1)} kN (design), crosses in: ${on.filter((l) => l.r > 0).map((l) => `${l.id} (${l.bays.length})`).join(', ') || 'none'}`, rows, help, 'strength.racking');
  }
  const top = topPlate(c, winds, k * w.qp, one, km), hold = holdDown(c, winds, w.qp, k, lines);
  if (lines.some((l) => l.r > 0)) draw(c, lines, top, end);
  c.wind = { ...hold, nails: end, fold: end > P.nails[0] };
  b.message('info', 'Wind on the shed: the cladding boards, one screw in every stud, are not counted as bracing. The steel straps go on the frame before the cladding. The shingles, the boarding and the studs under wind are not calculated for a shed.', 'strength.racking');
}

/** The piers along one rim joist, as foundation.js sets them. */
const pierCount = (c) => Math.max(2, Math.ceil((c.L - 2 * c.tP) / c.rules.framing.floor.pier_spacing_max_mm) + 1);

/** The straps on the top plates under the ties, and the plates bent sideways between them. */
function topPlate(c, winds, q, one, km) {
  const { b, rules, L, tP, ws, yw, zTop, zRidge, zF } = c, S = rules.structure, P = S.shed_bracing, m = S.timber[clsOf(c, ws)], W = S.wind, l = (L - 2 * tP) / 1000, d = (2 * yw) / 1000;
  const v = Math.max(...winds.flatMap((x) => x.shares.map((s) => (s.force * x.top) / x.F / (s.line.dir === 'x' ? l : d)))), room = P.nails.at(-1);
  const fm = (km * Math.min(m.kh_max, (m.kh_ref / ws) ** m.kh_exp) * m.f_m_k) / m.gamma_M, Z = (45 * ws * ws) / 6, wy = (winds.find((x) => x.dir === 'y')?.top ?? 0) / l / 2, wx = q * (W.cpe.D + Math.abs(W.cpi.suction)) * (zTop - zF + zRidge - zTop) / 2000;
  let n = Math.max(1, Math.ceil(l / P.max_bay));
  while (n < 6 && (v * Math.hypot(l / n, d) > room * one || ((wy * (l / n) ** 2) / 8) * 1e6 / Z > fm)) n++;
  const p = l / n, T = v * Math.hypot(p, d), nails = Math.min(room, Math.max(3, Math.ceil(T / one - 1e-9)));
  const row = (check, ref, value, limit, unit) => ({ check, ref, value: r2(value), limit: r2(limit), u: value / limit, unit });
  result(b, 'diaphragm', 'Straps on the top plates of the shed', `${n} ${n > 1 ? 'crosses' : 'cross'} under the ties, bays of ${Math.round(p * 1000)} × ${Math.round(d * 1000)} mm, ${nails} anchor nails at each end`, [
    row('pull in a strap on its nails', 'EN 1995-1-1 8.2.3', T, nails * one, 'kN'),
    row('top plate of the front and back wall between the crosses, bent sideways', 'EN 1995-1-1 6.1.6', ((wy * p * p) / 8) * 1e6 / Z, fm, 'N/mm²'),
    row('top plate of a gable wall, bent sideways', 'EN 1995-1-1 6.1.6', ((wx * d * d) / 8) * 1e6 / Z, fm, 'N/mm²'),
  ], 'a smaller shed or lower walls – ask the engineer.', 'strength.diaphragm');
  return { n, nails };
}

/** The studs of a wall with a strap against the uplift: at most 600 from its ends and 1200 c/c, not where a cross ends if another one will do. */
function strapStuds(c, id, lines) {
  const [p, q] = c.frames[id], ends = lines.filter((l) => l.id === id).flatMap((l) => l.bays.flat()), out = [];
  const studs = c.members.get(id).filter((m) => /stud$/i.test(m.role) && m.role !== 'jackStud' && m.z1 - m.z0 > 0.8 * (c.zTop - c.zF)).map((m) => (m.u0 + m.u1) / 2).sort((a, e) => a - e);
  const free = studs.filter((u) => !ends.some((e) => Math.abs(e - u) < 50));
  for (let last = p - 600; q - last > 600;) {
    const u = [free, studs].map((s) => s.filter((x) => x > last + 1 && x <= last + 1200.5).at(-1)).find((x) => x != null) ?? studs.find((x) => x > last + 1);
    if (u == null) break;
    out.push(u); last = u;
  }
  return out;
}

/** Overturning and uplift: the pull on a corner pier, its bracket, and the pad under every pier where its own weight is too little. */
function holdDown(c, winds, qp, k, lines) {
  const { b, rules, L, D, tP, ts, yw, zB0, ov } = c, S = rules.structure, P = S.shed_bracing, A = S.anchors, W = S.wind, G = weight(c), nP = pierCount(c), g = 0.9;
  const up = k * qp * (Math.abs(W.cpe_roof_uplift) + W.cpi.pressure), l = (L - 2 * tP) / 1000, d = (2 * yw) / 1000, lift = up * (L / 1000) * (D / 1000) + k * qp * 2 * W.cpe_overhang * (ov / 1000) * (L / 1000);
  // a corner pier: its share of the weight and of the uplift, and the couple of the wall that braces along the wind
  const share = 1 / (4 * (nP - 1)), couple = Math.max(...winds.map((x) => { const f = Math.max(...x.shares.filter((s) => s.line.dir === x.dir).map((s) => s.force)); return (f * x.z) / (x.dir === 'x' ? l : d); }));
  const T = couple + (lift - g * G) * share, y = winds.find((x) => x.dir === 'y') ?? winds[0], M = y.F * y.z + (lift * d) / 2, own = g * P.pier_kn;
  const pad = (s) => own + g * ((s / 1000) ** 2 * (P.pad_mm / 1000) * 23 + ((s / 1000) ** 2 - Math.PI / 100) * ((P.tube_mm - zB0) / 1000) * P.soil_kn_m3);
  const size = T <= own ? 0 : P.pads_mm.find((s) => pad(s) >= T) ?? P.pads_mm.at(-1), holds = size ? pad(size) : own, brackets = T > A.angle_bracket_shear ? 2 : 1;
  const F = Math.max(0, up * (D / 2000) - g * S.dead_loads.roof[c.project.building.roof.covering] * (D / 2000) + k * qp * W.cpe_overhang * (ov / 1000)), per = (F * rules.framing.roof.rafter_spacing_mm) / 1000, straps = F > 0 ? ['front', 'back'].map((id) => ({ id, u: strapStuds(c, id, lines) })) : [];
  // the widest piece of wall on one strap (beside a wide door more than 1200)
  const wide = Math.max(1.2, ...straps.flatMap(({ id, u }) => { const [p, q] = c.frames[id], at = [2 * p - u[0], ...u, 2 * q - u.at(-1)]; return u.map((_, i) => (at[i + 2] - at[i]) / 2000); }));
  const row = (check, ref, value, limit, unit) => ({ check, ref, value: r2(value), limit: r2(limit), u: Math.max(0, value) / limit, unit });
  result(b, 'anchor', 'The shed held down against the wind', `own weight ${G.toFixed(1)} kN without the piers, wind uplift ${lift.toFixed(1)} kN (design)${size ? `, a concrete pad ${size} × ${size} × ${P.pad_mm} mm under each of the ${2 * nP} piers` : ''}`, [
    row('overturning across the shed, with its piers', 'EN 1990 6.4.3.2 (EQU)', M, ((g * G) / 2 + nP * holds) * d, 'kNm'),
    row(size ? 'pull on a corner pier: its weight, its pad and the soil on it' : 'pull on a corner pier: its weight', 'EN 1990 6.4.3.2 (EQU)', T, holds, 'kN'),
    row(`pull on the ${brackets > 1 ? '2 brackets' : 'bracket'} of a corner pier`, 'EN 1995-1-1 8.2.3', T, brackets * A.angle_bracket_shear, 'kN'),
    row(`pull on the ${brackets > 1 ? '2 expansion anchors' : 'expansion anchor'} in a corner pier`, 'product data', T, brackets * A.expansion_bolt_tension, 'kN'),
    row('uplift of a rafter pair on its two screws through the tie into the top plate', 'EN 1995-1-1 8.7.2', per, 2 * P.tie_screw_kn, 'kN'),
    row('uplift on a strap from the top plate over a stud to the rim joist, c/c 1200', 'EN 1995-1-1 8.2.3', F * wide, A.tension_strap, 'kN'),
  ], 'a lower or wider shed, or let the structural engineer design the foundation.', 'strength.anchor');
  // on the outside of the studs, flat over the straps of the crosses, down to the lower edge of the rim joist
  for (const { id, u } of straps) for (const x of u) b.hardware({ id: 'tension_strap', pos: c.axes[id].p(x, -3, (c.zTop + zB0) / 2), n: c.axes[id].d(0, -1, 0), axis: [0, 0, 1], size: [c.zTop - zB0 - 10, 40, 2], label: 'steel strap', note: 'front and back wall: from the top plate over a stud to the rim joist, at most 1200 c/c (wind uplift)' });
  if (size) {
    b.item('concrete_bag_25', 2 * nP * Math.ceil(((size / 1000) ** 2 * (P.pad_mm / 1000)) / P.bag_m3), `pads ${size} × ${size} × ${P.pad_mm} mm under the piers`);
    for (const s of [-1, 1]) for (let i = 0; i < nP; i++) {
      const x = -L / 2 + tP + 100 + (i * (L - 2 * tP - 200)) / (nP - 1), yc = s * (yw - ts / 2), h = size / 2, z = zB0 - P.tube_mm - P.pad_mm;
      b.shape({ name: 'Pad under a pier', role: ROLE.postPad, poly: [[x - h, yc - h, z], [x + h, yc - h, z], [x + h, yc + h, z], [x - h, yc + h, z]], n: [0, 0, 1], axis: [1, 0, 0], t: P.pad_mm, colour: '#8f8f8f', kg: 0 });
    }
  }
  // (the second one on the outside of the rim joist, at the corners)
  if (brackets > 1) {
    for (const s of [-1, 1]) for (const e of [-1, 1]) b.angleBracket({ c: [e * (L / 2 - tP - 100), s * yw, zB0], nA: [0, 0, 1], nB: [0, s, 0], note: 'the second bracket of a corner pier, on the outside of the rim joist (wind)' });
    b.item('expansion_bolt', 4, 'the second bracket of the corner piers');
  }
  return { pad: size, brackets, uplift: F > 0 };
}

/** The straps as thin shapes, on the list with their nails. */
function draw(c, lines, top, end) {
  const { b, rules, X, tP, ts, ws, yw, zTop, hJ, zB0, axes: A } = c, S = rules.structure, B = S.roof_bracing, [bw, t] = B.strap_mm;
  let mm = 0, nails = 0;
  const strap = (p, q, n, k, wall) => {
    const d = q.map((v, i) => v - p[i]), L = Math.hypot(...d), e = d.map((v) => v / L), o = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]].map((v) => (v * bw) / 2);
    b.shape({ name: 'Wind bracing strap', role: ROLE.windStrap, poly: [p.map((v, i) => v - o[i]), q.map((v, i) => v - o[i]), q.map((v, i) => v + o[i]), p.map((v, i) => v + o[i])], n, axis: e, t, colour: '#9aa3a8', kg: 0, ...(wall ? { element: `wall/${wall}/strap` } : {}) });
    mm += L + 300; nails += 2 * k;
  };
  for (const l of lines) for (const [p, q] of l.bays) {
    const zu = zTop - ts / 2, zl = zB0 + hJ / 2, u0 = p + ts / 2, u1 = q - ts / 2, f = A[l.id];
    for (const [a, e] of [[u0, u1], [u1, u0]]) strap(f.p(a, 0, zl), f.p(e, 0, zu), f.d(0, -1, 0), end, l.id);
  }
  const x0 = -X + tP + ws / 2, x1 = X - tP - ws / 2, y = yw - ws / 2;
  for (let i = 0; i < top.n; i++) for (const s of [-1, 1]) strap([x0 + ((x1 - x0) * i) / top.n, -s * y, zTop], [x0 + ((x1 - x0) * (i + 1)) / top.n, s * y, zTop], [0, 0, 1], top.nails);
  b.quantity(B.item, mm / 1000, 'crosses in the walls behind the cladding and on the top plates under the ties');
  b.item('anchor_nail_40', nails, 'in the straps of the wind bracing');
}
