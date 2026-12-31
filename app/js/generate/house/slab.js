// Slab on ground (*platta på mark*) under the exterior loop: concrete on EPS, with edge elements and a thickened
// edge, reinforcement mesh and a moisture/radon membrane; drawn as shapes, counted by volume, area and length. An
// orthogonal plan of any shape is split into rectangles (the shapes must be convex). docs/plan.md §7.

import { barsAcross, heavyEdge, heavySays } from './edgeacross.js';
import { tributary } from './roofplan.js';
import { valleyLine } from './hiproof.js';
import { ROLE } from '../../core/roles.js';
import { refOf } from './plan.js';
import { groundOf, onGround, slabGround } from './groundwork.js';
import { alongChecks, besideOpening, edgeBeams, heaviest, middle, onEps, postLoad, wallFoot, wallWeight } from './slabbeams.js';
import { percentOf } from '../../core/rounding.js';

/** Orthogonal polygon → non-overlapping rectangles [x0, y0, x1, y1] (cells of its own coordinates, merged per row). */
export function rectangles(poly) {
  const xs = [...new Set(poly.map((p) => p[0]))].sort((a, b) => a - b), ys = [...new Set(poly.map((p) => p[1]))].sort((a, b) => a - b);
  const inside = (x, y) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const out = [];
  for (let j = 0; j < ys.length - 1; j++) {
    let start = null;
    for (let i = 0; i < xs.length; i++) {
      const isIn = i < xs.length - 1 && inside((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);
      if (isIn && start == null) start = xs[i];
      if (!isIn && start != null) { out.push([start, ys[j], xs[i], ys[j + 1]]); start = null; }
    }
  }
  return out;
}

/** @param {any} h house context */
export function slab(h) {
  const { b, outline, rules } = h, S = rules.framing.house.slab;
  if (outline.length < 4) return;
  const rects = rectangles(outline);
  const A = rects.reduce((s, [x0, y0, x1, y1]) => s + (x1 - x0) * (y1 - y0), 0) / 1e6;
  const P = outline.reduce((s, p, i) => s + Math.hypot(...[0, 1].map((k) => outline[(i + 1) % outline.length][k] - p[k])), 0) / 1000;
  b.begin('Slab on ground', 'edge elements and EPS on compacted crushed stone, membrane, mesh, concrete');
  const concrete = b.cat.material('concrete_c25'), eps = b.cat.material('eps_s100_100');
  for (const [x0, y0, x1, y1] of rects) {
    for (const [z0, z1, m, name, role] of [[-S.concrete_mm, 0, concrete, 'Concrete slab', ROLE.slab], [-S.concrete_mm - S.eps_mm, -S.concrete_mm, eps, 'EPS under the slab', ROLE.groundInsulation]]) {
      b.shape({ name, role, poly: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], n: [0, 0, 1], axis: [1, 0, 0], t: z1 - z0, colour: m.colour, layer: 'floor', kg: role === ROLE.slab ? ((x1 - x0) * (y1 - y0) * (z1 - z0) * 2.4e-6) : 0 });
    }
  }
  const T = thickenings(h), [bw, bd] = T.edge;
  const extra = T.volume ? ` + ${T.strips.length ? `${T.strips.length} strip${T.strips.length > 1 ? 's' : ''} under load-bearing walls` : ''}${T.strips.length && T.pads.length ? ' and ' : ''}${T.pads.length ? `${T.pads.length} pad${T.pads.length > 1 ? 's' : ''} under posts` : ''} ${T.depth} mm deeper` : '';
  b.quantity('concrete_c25', A * (S.concrete_mm / 1000) + P * (bw / 1000) * ((bd - S.concrete_mm) / 1000) + T.volume, `slab ${S.concrete_mm} mm + thickened edge ${bw} × ${bd}${extra}`);
  const under = P * (bw / 1000), more = T.runs.reduce((s, x) => s + (Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) / 1000) * (x.width / 1000), 0), rest = T.edgeEps === 'S100' ? 0 : (under + more) * Math.max(0, S.eps_mm - (bd - S.concrete_mm)) / 100;   // EPS left under the edge
  if (rest) b.quantity(`eps_${T.edgeEps.toLowerCase()}_100`, rest, `under the thickened edge, ${bw} wide`);
  // the same under a strip that needs a stiffer grade
  let firm = 0;
  for (const s of T.strips.filter((x) => x.eps)) { const q = (Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) / 1000) * (s.width / 1000) * Math.max(0, S.eps_mm - T.depth) / 100; firm += q; b.quantity(`eps_${s.eps.toLowerCase()}_100`, q, `under the strip of wall ${s.wall}, ${s.width} wide`); }
  b.quantity('eps_s100_100', A * (S.eps_mm / 100) - rest - firm - (T.volume + under * ((bd - S.concrete_mm) / 1000)) / 0.1, `${S.eps_mm / 100} layers of 100 mm, joints staggered, cut out under the thickened edge${T.volume ? ', the strips and pads' : ''}`);
  b.quantity('edge_element', P, 'around the slab, corner elements at the corners');
  b.quantity('reinforcement_mesh', A, 'one layer in the slab');
  b.quantity('radon_membrane', A, 'under the EPS, laps taped');
  const ground = slabGround(h, { area: A, perimeter: P, edge: T.edge, high: T.edgeHigh, heavy: T.across, strips: T.strips, runs: T.runs, pads: T.pads });
  b.end();
  b.infoLine('Slab', `${A.toFixed(1)} m², perimeter ${P.toFixed(1)} m, ${S.concrete_mm} mm concrete on ${S.eps_mm} mm EPS`);
  // anchor bolts in the bottom plates of the exterior walls (counted with the walls, frame.js): ≤ the spacing c/c,
  // 300 from the ends, on the middle of the load-bearing frame – placed for the foundation plan
  const sp = h.rules.framing.house.anchor_spacing_mm, anchors = [];
  for (const w of h.walls.filter((x) => x.exterior)) {
    const f = w.layers.find((l) => l.kind === 'frame' && l.role === 'loadbearing') ?? w.layers.find((l) => l.kind === 'frame'), o = f ? (f.p + f.q) / 2 : 70;
    const n = Math.max(2, Math.ceil(w.len / sp) + 1), L0 = Math.min(300, w.len / 4);
    for (let i = 0; i < n; i++) { const u = L0 + ((w.len - 2 * L0) * i) / (n - 1); anchors.push([w.a[0] + w.u[0] * u + w.v[0] * o, w.a[1] + w.u[1] * u + w.v[1] * o]); }
  }
  return { area: A, perimeter: P, edge: T.edge, edgeEps: T.edgeEps, edgeHigh: T.edgeHigh, across: T.across, strips: T.strips, runs: T.runs, pads: T.pads, thickening: T.depth, anchors, ground };
}

/**
 * Thickenings of the slab: the edge under the exterior walls (on S200 or S300 where S100 would need more than the slab holds), a strip under every load-bearing interior wall of the ground storey and a square pad under
 * every post, each the narrowest of the rules that passes the EPS under it (long-term creep and the ultimate limit
 * state) and the concrete as an unreinforced footing (EN 1992-1-1 12.9.3). Drawn as shapes; returns their volume.
 * @param {any} h house context
 */
export function thickenings(h) {
  const { b, rules, loads } = h, S = rules.framing.house.slab, St = rules.structure, F = St.foundation;
  const C = F.concrete, fctd = (C.alpha_ct_pl * C.C25.f_ctk_005) / C.gamma_c;   // N/mm²
  const gd = St.safety.gamma_d[loads.safetyClass], psi2 = Math.max(St.imposed.floor.psi2, loads.snow.psi2 ?? 0);
  const depth = S.strip_depth_mm, hF = S.concrete_mm + depth, concrete = b.cat.material('concrete_c25');
  const uls = (G, Q) => gd * Math.max(1.35 * G, 1.2 * G + 1.5 * Q);
  const frameT = (w) => refOf(w)?.t ?? 95;
  // pressures (kPa) on the EPS and the footing check for a width B (mm) carrying G, Q (kN per m, or kN on a pad of B²)
  // (with the concrete's own weight and the floor load on the slab over it, kN/m²; not in the bending of the footing)
  const own = (F.concrete_kn_m3 * hF) / 1000, I = St.imposed.floor;
  const ground = groundOf(St, h.project.building.foundation), kpa = ground.kpa;
  const checks = (G, Q, area, a, grade = 'S100', B = area * 1000, square = false, stone = undefined) => {
    const E = F.eps[grade];
    const sq = (G + psi2 * Q) / area + own + I.psi2 * I.q, su = uls(G, Q) / area + uls(own, I.q), fcd = E.sigma10_kpa / E.gamma_M, sg = onGround(rules, su, B, square, stone);
    const need = Math.sqrt((3 * uls(G, Q) / area / 1000) / fctd), have = a > 0 ? (0.85 * hF) / a : Infinity;
    return [
      { check: `EPS ${grade} under the thickening: long-term pressure (G + ψ2·Q)`, ref: 'SS-EN 13163 (creep)', value: sq, limit: E.long_term_kpa, u: sq / E.long_term_kpa, unit: 'kPa' },
      { check: `EPS ${grade} under the thickening: pressure in the ultimate limit state`, ref: 'SS-EN 13163, σ10 / γM', value: su, limit: fcd, u: su / fcd, unit: 'kPa' },
      { check: 'the ground under the EPS: pressure in the ultimate limit state', ref: 'SS-EN 1997-1, table value of the ground (rules foundation.ground)', value: sg, limit: kpa, u: sg / kpa, unit: 'kPa' },
      { check: 'concrete as unreinforced footing: 0.85·hF/a ≥ √(3σgd/fctd)', ref: 'SS-EN 1992-1-1 12.9.3', value: have, limit: need, u: need / have, unit: '' },
    ];
  };
  const top = (r) => Math.max(...r.checks.map((c) => c.u));   // the first that passes, else the one that comes nearest
  const pick = (list, fn) => { let near = null; for (const x of list) { const r = fn(x); if (top(r) <= 1) return { ...r, ok: true }; if (!near || top(r) < top(near)) near = r; } return { ...near, ok: false, tried: Math.max(...list.map((x) => x.B ?? x)) }; };
  // a pad that cracks without bars counts the bars it gets anyway (groundwork.js: ø12 c/c 200 both ways at the bottom)
  const reinforced = (r, a, area, across = false) => {
    const c = r.checks.at(-1), R = F.reinforced, br = rules.framing.house.groundwork.bars;
    if (c.u <= 1 || a <= 0) return r;
    const d = hF - br.cover_mm - 1.5 * br.d, As = (Math.PI * br.d ** 2 / 4) * (1000 / br.strip_cc_mm), sg = uls(r.G, r.Q) / area, m = (sg * (a / 1000) ** 2) / 2, mR = (As * R.f_yd * 0.9 * d) / 1e6;
    const v = sg * Math.max(0, a - d) / 1000, k = Math.min(2, 1 + Math.sqrt(200 / d)), vR = 0.035 * k ** 1.5 * Math.sqrt(R.f_ck) * d;
    return { ...r, bars: true, checks: [...r.checks.slice(0, -1),
      { check: across ? `concrete with bars ø${br.d} c/c ${br.strip_cc_mm} across the strip at the bottom: bending` : `concrete with bars ø${br.d} c/c ${br.strip_cc_mm} both ways at the bottom: bending`, ref: 'SS-EN 1992-1-1 6.1, 9.8.2', value: m, limit: mR, u: m / mR, unit: 'kNm/m' },
      { check: across ? 'concrete with bars at the bottom: shear at d from the wall' : 'concrete with bars at the bottom: shear at d from the post', ref: 'SS-EN 1992-1-1 6.2.2', value: v, limit: vR, u: v / vR, unit: 'kN/m' }] };
  };
  const out = { edge: S.edge_beam, edgeEps: 'S100', strips: [], runs: [], pads: [], volume: 0, depth };
  const box = ([name, role], poly) => b.shape({ name, role, poly: poly.map(([x, y]) => [x, y, -S.concrete_mm - depth]), n: [0, 0, 1], axis: [1, 0, 0], t: depth, colour: concrete.colour, layer: 'floor', kg: 0 });
  // the edge under the exterior walls, a beam on the EPS around the house (slabbeams.js): the heaviest spot decides the width
  // and the EPS all round. The wall stands near its outside: the EPS pushes back over the width the mesh holds level there
  const M = F.mesh, mRd = (M.as_mm2_m * M.f_yd * M.lever_mm) / 1e6, bars = rules.framing.house.groundwork.bars;     // kNm/m
  const low = (B) => Math.max(2, Math.ceil((B - 2 * bars.cover_mm) / bars.strip_cc_mm - 1e-9) + 1), on = (beams, B, ring) => onEps(h, beams, B, { ring, psi2, uls }), worst = (list) => list.reduce((x, y) => (top(y) > top(x) ? y : x));
  const near = (beams, r) => { const x = heaviest(beams, r.spot); return x && x.G + x.Q >= 1 ? `, with ${x.G.toFixed(1)} + ${x.Q.toFixed(1)} kN ${x.post ? 'of a post' : /jack/.test(x.what) ? 'on a jack stud' : 'on a stud'} at the heaviest spot` : ''; };
  const edges = h.walls.filter((x) => x.exterior).map((w) => { const l = h.lineLoads?.(w) ?? roofLine(h, w); return { w, G: l.G + wallWeight(h), Q: l.Q }; });
  if (edges.length) {
    const { w, G, Q } = edges.reduce((x, y) => (uls(y.G, y.Q) > uls(x.G, x.Q) ? y : x)), reach = S.edge_reach_mm;
    // one spot of the edge with the mesh of the slab alone
    const edgeAt = (beams, s, B, e) => {
      const side = beams[s.i], f = refOf(side.walls[0] ?? w), at = middle(side.walls[0] ?? w), line = uls(s.G, s.Q), inside = s.u < side.j0 - 1 || s.u > side.j1 + 1, wide = inside ? B : Math.min(B, 2 * (at + (mRd / line) * 1000)), held = (line * (inside ? 0 : Math.max(0, wide / 2 - at))) / 1000;
      return { B, e, spot: s, ...(wide < B ? { level: Math.round(wide) } : {}), checks: [...checks(s.G, s.Q, wide / 1000, inside ? (wide - frameT(side.walls[0] ?? w)) / 2 : Math.max(0, wide - (f?.q ?? 95)), e), ...(held > mRd * 0.999 ? [] : [{ check: 'slab mesh: holds the edge level under the wall near its outside', ref: 'SS-EN 1992-1-1 6.1', value: held, limit: mRd, u: held / mRd, unit: 'kNm/m' }])] };
    };
    const size = (beams) => { const ms = new Map(), at1 = (B) => ms.get(B) ?? ms.set(B, on(beams, B, true)).get(B); return { beams, ...pick(['S100', 'S200', 'S300'].flatMap((e) => S.edge_widths_mm.filter((x) => x >= S.edge_beam[0]).map((B) => ({ B, e }))), ({ B, e }) => {
      const m = at1(B); return worst(m.spots.map((s) => { const x = edgeAt(beams, s, B, e); return { ...x, checks: [...x.checks, ...alongChecks(h, m, B, { low: low(B), high: 2 })] }; }));
    }) }; };
    // a post beside an inward corner stands on the ends of two edges: where that is too much, both run on into the slab
    let r = size(edgeBeams(h));
    if (!r.ok) { const x = size(edgeBeams(h, reach)); if (x.ok && x.beams.some((y) => y.runs.length)) r = x; }
    // still too much: bars at the top across the edge where the heavy posts stand, and deeper stone (edgeacross.js)
    if (!r.ok) for (const beams of [edgeBeams(h), edgeBeams(h, reach)]) {
      const x = heavyEdge(h, beams, { on: (y, B) => on(y, B, true), uls, tried: pick, alone: (s, B) => top(edgeAt(beams, s, B, 'S300')),
        checks: (G, Q, A, a, e, B, stone) => checks(G, Q, A, a, e, B, false, stone), side: (i) => { const y = beams[i].walls[0] ?? w; return { at: middle(y), t: frameT(y), q: refOf(y)?.q ?? 95 }; },
        along: (m, B) => { let list, high = 1; do list = alongChecks(h, m, B, { low: low(B), high: ++high }); while (high < low(B) && list[1].u > 1); return { high, list }; } });
      if (x.ok || top(x) < top(r)) r = { ...x, beams }; if (r.ok) break;
    }
    for (const [p, q] of r.beams.flatMap((x) => x.runs)) {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [((q[1] - p[1]) / l) * (r.B / 2), (-(q[0] - p[0]) / l) * (r.B / 2)];
      box(['Thickened edge run on into the slab', ROLE.thickenedStrip], [[p[0] - n[0], p[1] - n[1]], [q[0] - n[0], q[1] - n[1]], [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]]);
      out.volume += (l / 1000) * (r.B / 1000) * (depth / 1000); out.runs.push({ run: true, a: p, b: q, width: r.B });
    }
    if (r.across) out.across = barsAcross(r);
    out.edge = [r.B, S.edge_beam[1]]; out.edgeEps = r.e; out.edgeHigh = r.high ?? 2;
    b.strengthResult('foundation', 'Slab: thickened edge under the exterior walls', r, `${r.B} × ${S.edge_beam[1]} mm on EPS ${r.e} all round, wall ${w.id} ${G.toFixed(1)} + ${Q.toFixed(1)} kN/m (G + Q)${near(r.beams, r)}${out.runs.length ? `, run on ${reach} mm into the slab at the inward corner` : ''}${heavySays(rules, r)}`, FOOTING);
  }
  for (const w of h.walls.filter((x) => !x.exterior && x.loadBearing)) {
    const line = h.lineLoads?.(w) ?? roofLine(h, w), G = line.G + wallWeight(h), Q = line.Q, t = frameT(w);
    // the strip as a beam on the EPS; the studs beside a wide opening and the posts have a pad of their own (below)
    const wide = new Set((h.openings?.get(w.id) ?? []).filter((x) => x.width >= S.opening_pad_from_mm).map((x) => x.id)), f = wallFoot(h, w, false), beams = [{ L: w.len, segs: f.segs, points: f.points.filter((x) => !wide.has(x.opening)) }], m = on(beams, S.strip_widths_mm[0], false);
    const strips = (B, e, more) => { let r = null; for (let high = 2; high <= low(B); high++) { r = strip(B, e, more, high); if (r.checks.find((c) => / at the top$/.test(c.check)).u <= 1) break; } return r; };   // more bars at the top where the strip bends up
    const strip = (B, e, more, high) => worst(m.spots.map((s) => { const c = more({ B, e, G: s.G, Q: s.Q, checks: checks(s.G, s.Q, B / 1000, (B - t) / 2, e) }); return { ...c, spot: s, high, checks: [...c.checks, ...alongChecks(h, m, B, { low: low(B), high })] }; }));
    // as plain concrete on EPS S100; where no width passes, with bars across it at the bottom, then also on S200 or S300
    const plain = pick(S.strip_widths_mm, (B) => strips(B, 'S100', (x) => x));
    const r = plain.ok ? plain : pick(['S100', 'S200', 'S300'].flatMap((e) => S.strip_widths_mm.map((B) => ({ B, e }))), ({ B, e }) => strips(B, e, (x) => reinforced(x, (B - t) / 2, B / 1000, true)));
    const n = [-w.u[1], w.u[0]], o = (r.B / 2), p = (P, k) => [P[0] + n[0] * o * k, P[1] + n[1] * o * k];
    box(['Thickened strip under a load-bearing wall', ROLE.thickenedStrip], [p(w.a, -1), p(w.b, -1), p(w.b, 1), p(w.a, 1)]);
    out.volume += (w.len / 1000) * (r.B / 1000) * (depth / 1000);
    out.strips.push({ wall: w.id, a: w.a, b: w.b, width: r.B, G, Q, ok: r.ok, top: r.high, ...(r.bars ? { bars: true } : {}), ...(r.e === 'S100' ? {} : { eps: r.e }) });
    b.strengthResult('foundation', `Slab: thickened strip under wall ${w.id}`, r, `${r.B} × ${depth} mm under the slab${r.bars ? ' with bars across it' : ''}${r.e === 'S100' ? '' : `, on EPS ${r.e}`}, line load ${G.toFixed(1)} + ${Q.toFixed(1)} kN/m (G + Q)${near(beams, r)}`, FOOTING);
    // beside a wide opening the header brings its reaction down on one spot: a pad under the studs there, the opening's own
    // stretch of the strip counted as nothing (rules slab.opening_pad_from_mm)
    for (const o of (h.openings?.get(w.id) ?? []).filter((x) => x.width >= S.opening_pad_from_mm && x.header?.sums)) for (const [side, u, on1] of [['left', o.u0 - o.k / 2, 0], ['right', o.u1 + o.k / 2, 1]]) {
      const R = besideOpening(h, w, o)[on1];     // the stairs or a joist over one end: not half each
      const pad = pick(S.pad_sizes_mm, (B) => { const m = B / 2000, Gp = R.G + G * m, Qp = R.Q + Q * m, A = (B / 1000) ** 2; return reinforced({ B, G: Gp, Q: Qp, checks: checks(Gp, Qp, A, (B - t) / 2, 'S100', B, true) }, (B - t) / 2, A); });
      const c = [w.a[0] + w.u[0] * u, w.a[1] + w.u[1] * u], k = pad.B / 2;
      box(['Pad beside a wide opening', ROLE.postPad], [[c[0] - k, c[1] - k], [c[0] + k, c[1] - k], [c[0] + k, c[1] + k], [c[0] - k, c[1] + k]]);
      out.volume += (pad.B / 1000) * (Math.max(0, pad.B - r.B) / 1000) * (depth / 1000);
      out.pads.push({ wall: w.id, post: `opening ${o.id}, ${side} side`, at: c, size: pad.B, G: pad.G, Q: pad.Q, ok: pad.ok });
      b.strengthResult('foundation', `Slab: pad under the studs beside opening ${o.id}, ${side}`, pad, `${pad.B} × ${pad.B} × ${depth} mm under the slab${pad.bars ? ' with its bars' : ''}, ${pad.G.toFixed(1)} + ${pad.Q.toFixed(1)} kN (G + Q)`, FOOTING);
    }
  }
  // a post on a header carries down beside the opening (its jack entries): no pad under the post itself. A post in an exterior
  // wall stands on the edge, near the outside of the slab, where a pad cannot lie centred under it: it is a load on that beam
  for (const w of h.walls.filter((x) => !x.exterior)) for (const p of (w.posts ?? []).filter((x) => !x.header && !(x.jack && h.openings?.get(w.id)?.some((o) => o.id === x.jack && o.width >= S.opening_pad_from_mm && o.header?.sums)))) {   // (beside a wide opening: in its pad)
    // the roof beside a girder truss of a hip roof is in its reaction
    const on = h.lineLoads?.(w) ?? roofLine(h, w), own = /^girder/.test(p.wall) ? roofLine(h, w) : { G: 0, Q: 0 }, line = { G: Math.max(0, on.G - own.G), Q: Math.max(0, on.Q - own.Q) }, lg = line.G + wallWeight(h);
    const { G: G0, Q: Q0 } = postLoad(h, p), t = frameT(w);
    const r = pick(S.pad_sizes_mm, (B) => { const G = G0 + lg * B / 1000, Q = Q0 + line.Q * B / 1000; const a = (B - t) / 2, A = (B / 1000) ** 2; return reinforced({ B, G, Q, checks: checks(G, Q, A, a, 'S100', B, true) }, a, A); });
    const c = [w.a[0] + w.u[0] * p.u, w.a[1] + w.u[1] * p.u], k = r.B / 2;
    box(['Pad under a post', ROLE.postPad], [[c[0] - k, c[1] - k], [c[0] + k, c[1] - k], [c[0] + k, c[1] + k], [c[0] - k, c[1] + k]]);
    out.volume += (r.B / 1000) ** 2 * (depth / 1000);
    out.pads.push({ wall: w.id, post: p.wall, at: c, size: r.B, G: r.G, Q: r.Q, ok: r.ok });
    b.strengthResult('foundation', `Slab: pad under ${p.wall}`, r, `${r.B} × ${r.B} × ${depth} mm under the slab${r.bars ? ' with its bars' : ''}, ${r.G.toFixed(1)} + ${r.Q.toFixed(1)} kN (G + Q)`, FOOTING);
  }
  // a free-standing post of a ridge beam or purlin (freeposts.js): a pad of its own in the middle of the slab
  for (const p of h.freePosts ?? []) {
    const r = pick(S.pad_sizes_mm, (B) => { const A = (B / 1000) ** 2, a = (B - p.pw) / 2; return reinforced({ B, G: p.G, Q: p.Q, checks: checks(p.G, p.Q, A, a, 'S100', B, true) }, a, A); });
    const c = p.at, k = r.B / 2;
    box(['Pad under a post', ROLE.postPad], [[c[0] - k, c[1] - k], [c[0] + k, c[1] - k], [c[0] + k, c[1] + k], [c[0] - k, c[1] + k]]);
    out.volume += (r.B / 1000) ** 2 * (depth / 1000);
    out.pads.push({ wall: null, post: p.name, at: c, size: r.B, G: r.G, Q: r.Q, ok: r.ok });
    b.strengthResult('foundation', `Slab: pad under ${p.name}`, r, `${r.B} × ${r.B} × ${depth} mm under the slab${r.bars ? ' with its bars' : ''}, ${r.G.toFixed(1)} + ${r.Q.toFixed(1)} kN (G + Q)`, FOOTING);
  }
  return out;
}

/** Line load (kN/m) of the roof on a wall of a one-storey house: G and the snow over its tributary width. */
export function roofLine(h, w) {
  const m = tributary(w, h.strips ?? [], h.project.building.roof, h.rules.framing.roof) / 1000;
  return { G: h.loads.gRoof * m, Q: h.loads.snow.s * m + (w.exterior ? valleyLine(h, w) : 0) };
}

/** The texts of the strength result of a thickening of the slab. */
const FOOTING = {
  code: 'strength.foundation',
  info: (top, r, member, name) => `${member}: ${name}, utilisation ${percentOf(top.u)} %.`,
  error: (top, r, member) => `Strength: ${member} – no width up to ${r.tried ?? r.B} mm passes (at best ${percentOf(top.u)} % in ${top.check}, ${r.B} mm wide${r.level ? `; a wider one does not help: the mesh of the slab holds it level over ${r.level} mm only` : ''}); ask the engineer (a deeper, reinforced ground beam, or piles).`,
};
