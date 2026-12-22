// Construction details at 1:10 (sheets D-02 and D-03): the eaves, the gable at the roof, the foot of the wall on the
// slab and the window. Each is a crop of the generated model, cut between two studs and two trusses, so it shows what is
// built; the membranes, tapes and seals that the model holds as quantities only are drawn on it as lines, and numbered
// balloons with a list under the detail name every part. Practice where the rules name no source (docs/variants.md,
// Details); the engineer and the makers' instructions decide. Pure; SVG strings with data-s for the sheets.
import { cut, project, bbox } from './project2d.js';
import { esc } from './svgkit.js';
import { ROLE, STUDS, TRUSS } from '../core/roles.js';
import { colourOf } from '../core/model.js';

const WOOD = '#e6c88f', WARM = '#f8e6b0', BLUE = '#1f5fbf', RED = '#b3261e', GREEN = '#2e7d32';
const WOOL = (d) => d.layer === 'insulation' && d.role !== ROLE.windDeflector;
/** What a detail avoids: it cuts where the wall shows its whole insulation. */
const FRAMING = new Set([...STUDS, ...TRUSS, ROLE.rafter, ROLE.header, ROLE.loftJoist, ROLE.loftRiser, ROLE.loftHatch, ROLE.hatchNoggin, ROLE.hatchTrimmer, ROLE.hatchWell, ROLE.cornerBoard]);
/** Convex polygon cut to box [x0, z0, x1, z1]. */
function inBox(p, /** @type {number[]} */ [x0, z0, x1, z1]) {
  for (const [k, lim, sg] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]]) {
    const q = []; const d = (a) => sg * (a[k] - lim);
    p.forEach((a, i) => { const b = p[(i + 1) % p.length], da = d(a), db = d(b); if (da >= 0) q.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const f = da / (da - db); q.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]); } });
    p = q;
  }
  return p;
}
/** Segment cut to the box, or null. */
function segIn(a, b, [x0, z0, x1, z1]) {
  let f0 = 0, f1 = 1; const dx = b[0] - a[0], dz = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dz, a[1] - z0], [dz, z1 - a[1]]]) {
    if (p === 0) { if (q < 0) return null; } else { const f = q / p; if (p < 0) f0 = Math.max(f0, f); else f1 = Math.min(f1, f); }
  }
  return f0 < f1 ? [[a[0] + f0 * dx, a[1] + f0 * dz], [a[0] + f1 * dx, a[1] + f1 * dz]] : null;
}
const mapped = (t) => (k, v = {}) => t(k).replace(/\{(\w+)\}/g, (m, n) => (v[n] ?? m));
const dot = (p, v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2];

/**
 * Crop of the model (geometry cut to the box) in a view frame F at depth c, to box [x0, z0, x1, z1]; marks (extra lines) and numbered notes.
 * @param {any} model @param {{ title: string, F: any, c: number, box: number[], beyond?: (d: any) => boolean, beyondFill?: string, under?: (g: any) => string,
 *   hide?: (d: any) => boolean, marks?: (g: any) => string, notes: { at: number[], to: number[], text: string }[] }} D
 */
function crop(model, D, s) {
  const [x0, z0, x1, z1] = D.box, pad = 34, top = 44, W = (x1 - x0) * s + 2 * pad, Hd = (z1 - z0) * s;
  const lines = D.notes.flatMap((n, i) => wrap(`${n.text}`, Math.floor((W - 2 * pad - 20) / 5)).map((l, k) => [k ? '' : String(i + 1), l]));
  const H = top + Hd + 34 + lines.length * 13;
  const X = (x) => pad + (x - x0) * s, Z = (z) => top + (z1 - z) * s, P = (p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="detail" data-s="${s}" font-family="sans-serif" font-size="10">`];
  out.push(`<text x="12" y="18" font-size="13" font-weight="bold">${esc(D.title)}</text>`);
  // the usual sign for mineral wool: a wavy line
  out.push('<defs><pattern id="wool" width="16" height="22" patternUnits="userSpaceOnUse"><path d="M 0 5 C 5 5 5 16 8 16 C 11 16 11 5 16 5" fill="none" stroke="#b08d2e" stroke-width="0.6"/></pattern></defs>');
  if (D.under) out.push(D.under({ X, Z, P, box: D.box }));
  const things = [...model.parts, ...model.shapes].filter((d) => !d.hardware && !D.hide?.(d));
  // the insulation first, the timber and the sheets over it
  const cuts = things.map((d) => ({ d, poly: cut(d, D.F, D.c) })).filter((q) => q.poly.length);
  for (const q of cuts.filter((x) => WOOL(x.d))) out.push(poly({ d: q.d, poly: inBox(q.poly, D.box) }, P, model));
  if (D.beyond) for (const d of things.filter(D.beyond)) { const q = project(d, D.F); out.push(`<polygon points="${inBox(q.poly, D.box).map(P).join(' ')}" fill="${D.beyondFill ?? '#fff'}" fill-opacity="${D.beyondFill ? 0.9 : 0.35}" stroke="#777" stroke-width="0.6" stroke-dasharray="5 3"/>`); }
  for (const q of cuts.filter((x) => !WOOL(x.d))) out.push(poly({ d: q.d, poly: inBox(q.poly, D.box) }, P, model));
  if (D.marks) out.push(D.marks({ X, Z, P, box: D.box }));
  out.push(`<rect x="${X(x0)}" y="${Z(z1)}" width="${(x1 - x0) * s}" height="${Hd}" fill="none" stroke="#999" stroke-width="0.4" stroke-dasharray="8 4"/>`);
  D.notes.forEach((n, i) => out.push(`<line x1="${X(n.at[0]).toFixed(1)}" y1="${Z(n.at[1]).toFixed(1)}" x2="${X(n.to[0]).toFixed(1)}" y2="${Z(n.to[1]).toFixed(1)}" stroke="#222" stroke-width="0.6"/><circle cx="${X(n.at[0]).toFixed(1)}" cy="${Z(n.at[1]).toFixed(1)}" r="1.8" fill="#222"/><circle cx="${X(n.to[0]).toFixed(1)}" cy="${Z(n.to[1]).toFixed(1)}" r="8" fill="#fff" stroke="#222" stroke-width="0.8"/><text x="${X(n.to[0]).toFixed(1)}" y="${(Z(n.to[1]) + 3.5).toFixed(1)}" text-anchor="middle" font-size="10">${i + 1}</text>`));
  lines.forEach(([n, l], i) => out.push(`<text x="${pad}" y="${top + Hd + 24 + i * 13}" font-weight="bold">${n}</text><text x="${pad + 18}" y="${top + Hd + 24 + i * 13}">${esc(l)}</text>`));
  out.push('</svg>');
  return out.join('');
}

function poly({ d, poly: p }, P, model) {
  const ins = d.layer === 'insulation', w = ins && WOOL(d);
  if (p.length < 3) return '';
  const pts = p.map(P).join(' ');
  return `<polygon points="${pts}" fill="${colourOf(model, d)}" fill-opacity="${w ? 0.55 : 1}" stroke="#222" stroke-width="${ins ? 0.4 : 0.8}"/>${w ? `<polygon points="${pts}" fill="url(#wool)"/>` : ''}`;
}

function wrap(text, n) {
  const out = ['']; for (const w of text.split(' ')) { if (out.at(-1).length + w.length + 1 > n && out.at(-1)) out.push(''); out[out.length - 1] += (out.at(-1) ? ' ' : '') + w; } return out;
}
const pl = (g, pts, colour, w = 1.6, dash = '') => pts.slice(1).map((q, i) => segIn(pts[i], q, g.box)).filter(Boolean)
  .map((q) => `<polyline points="${q.map(g.P).join(' ')}" fill="none" stroke="${colour}" stroke-width="${w}"${dash ? '' : ' stroke-linecap="square"'}${dash ? ` stroke-dasharray="${dash}"` : ''}/>`).join('');
const area = (g, p, fill, stroke = '#222', w = 0.8) => { const q = inBox(p, g.box); return q.length < 3 ? '' : `<polygon points="${q.map(g.P).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`; };
const rect = (g, x0, z0, x1, z1, fill, stroke = '#222') => area(g, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], fill, stroke);

/** The frame of a wall seen in section: the right hand from outside to inside, the depth along the wall. */
const frameAcross = (A) => ({ r: A.v, up: [0, 0, 1], n: A.u });

/** A place along wall w where the cut meets its whole insulation and no stud, header or truss, nearest to `want`. */
function clearCut(model, w, F, want) {
  const L = model.layout, A = L.wallAxes[w], o = dot(A.o, F.n), out = dot(A.o, F.r), opens = L.openings[w] ?? [], len = L.lengths?.[w] ?? L.spans?.[w]?.[1] ?? 0;
  let best = null;
  const near = [...model.parts, ...model.shapes].filter((d) => FRAMING.has(d.role));
  for (let u = 500; u < len - 500; u += 25) {
    if (opens.some((x) => u > x.u0 - 250 && u < x.u1 + 250)) continue;
    if (best != null && Math.abs(u - want) >= Math.abs(best - want)) continue;
    if (near.some((d) => { const q = cut(d, F, o + u); return q.length && q.some((p) => p[0] > out - 200 && p[0] < out + 900); })) continue;
    best = u;
  }
  return best == null ? null : o + best;
}

/** Position [outer, inner] of a layer of the wall whose framing starts at `at`, from the model in the cut at level z. */
function layerAt(model, F, c, z, role, at) {
  const b = [...model.parts, ...model.shapes].filter((d) => d.role === role).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])).filter((q) => q[1] <= z && q[3] >= z && q[2] > at - 250 && q[0] < at + 700);
  return b.length ? [Math.min(...b.map((q) => q[0])), Math.max(...b.map((q) => q[2]))] : null;
}

/** The exterior wall of the top storey on the line `at` of direction `r`. */
function wallOn(L, r, at) {
  return Object.entries(L.wallAxes).filter(([w, A]) => L.exterior[w] && !/-(front|cheek\d*)$/.test(w) && Math.abs(dot(A.u, r)) < 0.01 && dot(A.v, r) > 0.9 && Math.abs(dot(A.o, r) - at) < 60).sort(([, a], [, b]) => b.o[2] - a.o[2])[0]?.[0];
}

/** Eaves (takfot) of a cold attic over trusses. */
function eaves(model, t) {
  const L = model.layout, E = L.eavesDetail, tv = mapped(t);
  if (E?.sloping) return slopingEaves(model, t);
  const w = E && wallOn(L, E.across, E.c0); if (!w) return null;
  const F = frameAcross(L.wallAxes[w]), c = clearCut(model, w, F, 2400); if (c == null) return null;
  const { H, c0, hi, tan, ca, lift, hT, gap } = E, zU = (x) => H + lift + (x - c0) * tan, zT = (x) => zU(x) + hT / ca, zI = (x) => zT(x) - gap / ca;
  const vb = layerAt(model, F, c, H - 200, ROLE.vapourBarrier, c0)?.[0] ?? c0 + hi, cl = layerAt(model, F, c, H - 200, ROLE.cladding, c0)?.[0] ?? c0 - 59;
  const tie = !!E.tie, ROOF = tie ? new Set([ROLE.rafter, ROLE.ceilingJoist, ROLE.heelBlock, ROLE.collar]) : TRUSS;      // rafter pairs on ceiling joists, or trusses
  const truss = [...model.shapes, ...model.parts].filter((d) => ROOF.has(d.role)).map((d) => ({ d, m: project(d, F).mid })).filter((x) => x.m > c).sort((a, b) => a.m - b.m), near = truss[0]?.m;
  const x1 = c0 + (lift > 200 ? 620 : 1050), zTop = Math.max(zT(x1) + 160, H + E.ins + 120), zc = H + lift;
  const cx = Math.min(c0 + 620, x1 - 420);
  return { title: `${t('Eaves (takfot)')}`, F, c, box: [c0 - E.ov - 90, H - 330, x1, zTop], beyond: (d) => ROOF.has(d.role) && near != null && Math.abs(project(d, F).mid - near) < (tie ? 130 : 60),
    marks: (g) => [
      lift > 0 ? rect(g, c0 - 37, H, c0 - 9, zc, '#fff') + rect(g, c0 - 9, H, c0, zc, '#e9e4da') : '',
      pl(g, [[vb, H - 600], [vb, H], [x1 + 10, H]], BLUE, 2.2), pl(g, [[vb + 6, H - 206], [vb + 6, H - 7], [vb + 206, H - 7]], BLUE, 1.2, '4 2'),
      pl(g, [[c0 - E.ov - 20, zT(c0 - E.ov - 20) + 30], [x1 + 10, zT(x1 + 10) + 30]], GREEN, 1.4),
      pl(g, [[cl, zc], [cl, zT(cl)]], RED, 2, '2 2'),
      `<line x1="${g.X(cl - 90)}" y1="${g.Z(zT(cl - 90) - 40)}" x2="${g.X(c0 + 520)}" y2="${g.Z(zT(c0 + 520) - 26)}" stroke="${RED}" stroke-width="1" stroke-dasharray="6 3"/><path d="M ${g.P([c0 + 520, zT(c0 + 520) - 26])} l -8 0 l 5 7 z" fill="${RED}"/>`,
      // the depth of the loose-fill over the inside of the wall
      `<line x1="${g.X(c0 + hi)}" y1="${g.Z(H)}" x2="${g.X(c0 + hi)}" y2="${g.Z(Math.min(H + E.ins, zI(c0 + hi)))}" stroke="#222" stroke-width="0.7"/><text x="${g.X(c0 + hi) + 4}" y="${g.Z(H + 60)}" paint-order="stroke" stroke="#fff" stroke-width="3">${Math.round(Math.min(E.ins, zI(c0 + hi) - H))}</text>`,
      `<line x1="${g.X(cx + 330)}" y1="${g.Z(H)}" x2="${g.X(cx + 330)}" y2="${g.Z(Math.min(H + E.ins, zI(cx + 330)))}" stroke="#222" stroke-width="0.7"/><text x="${g.X(cx + 330) + 4}" y="${g.Z(H + 60)}" paint-order="stroke" stroke="#fff" stroke-width="3">${Math.round(Math.min(E.ins, zI(cx + 330) - H))}</text>`,
    ].join(''),
    notes: [
      { at: [c0 + 400, zT(c0 + 400) + 80], to: [c0 + 330, zT(c0 + 330) + 250], text: tv('roof covering on battens and counter battens, underlay (green) on råspont 23') },
      { at: [c0 + 140, zI(c0 + 140)], to: [c0 + 30, zT(c0 + 30) + 270], text: tie ? tv('wind deflector (vindavledare) between the rafters, {gap} mm ventilation gap to the råspont, to {a} mm over the loose-fill', { gap, a: E.above }) : tv('wind deflector (vindavledare) between the trusses, {gap} mm ventilation gap to the råspont, to {a} mm over the loose-fill', { gap, a: E.above }) },
      { at: [c0 - 2, H + lift + 40], to: [c0 - 230, zT(c0 - 230) + 220], text: lift > 0 && tie ? t('wind barrier and cladding carried up over the blocking between the ceiling joists and the heel blocks; the deflector folded down to it and taped – no air into the wool') : lift > 0 ? t('wind barrier and cladding carried up over the heel posts; the deflector folded down to it and taped – no air into the wool') : t('the deflector folded down to the wind barrier of the wall and taped to it – no air into the wool') },
      { at: [cl, (zc + zT(cl)) / 2], to: [cl - 190, H - 40], text: tie ? t('eaves ventilation strip with insect mesh between the rafters (red: the air into the attic)') : t('eaves ventilation strip with insect mesh between the trusses (red: the air into the attic)') },
      { at: [Math.min(c0 + hi + 330, x1 - 190), H + 110], to: [Math.min(c0 + hi + 420, x1 - 100), H + 230], text: tv('loose-fill mineral wool {ins} mm, out over the wall plate to the deflector', { ins: E.ins }) },
      { at: [vb + 120, H], to: [Math.min(vb + 330, x1 - 170), H - 130], text: t('vapour barrier (ångspärr, blue) of the wall lapped at least 200 mm with that of the ceiling and taped, unbroken behind the service cavity') },
      { at: [Math.min(c0 + hi + 480, x1 - 60), H - 35], to: [Math.min(c0 + hi + 480, x1 - 60), H - 200], text: t('ceiling battens 28 × 70 c/c 300, plasterboard 13') },
      { at: [c0 + 60, H - 22], to: [c0 - 190, H - 220], text: tie ? t('top plate; an anchor at every ceiling joist (dashed: the joist, the heel block and the rafter behind the cut)') : t('top plate; a truss anchor at every truss (dashed: the truss behind the cut)') },
    ] };
}

/** What the eaves detail of a sloping ceiling is not cut through. */
const SLOPE_FRAMING = new Set([...STUDS, ROLE.rafter, ROLE.dormerRafter, ROLE.dormerCovering, ROLE.purlin, ROLE.purlinPost, ROLE.collar, ROLE.collarBrace, ROLE.trimmer, ROLE.trimmerJoist, ROLE.header, ROLE.headerJoist, ROLE.joist, ROLE.tailJoist]);

/** Eaves of a roof insulated between the rafters (a ridge beam or the floor as tie), cut between two rafters. */
function slopingEaves(model, t) {
  const L = model.layout, E = L.eavesDetail, tv = mapped(t), { H, c0, hi, tan, ca, lift, hT, sloping: th, gap } = E;
  const w = wallOn(L, E.across, c0) ?? wallOn(L, E.across, c0 + hi); if (!w) return null;
  const F = frameAcross(L.wallAxes[w]), o = dot(L.wallAxes[w].o, F.n);
  const busy = [...model.parts, ...model.shapes].filter((d) => SLOPE_FRAMING.has(d.role));
  const faces = [...model.shapes].filter((d) => d.layer === 'cladding');      // the front of a dormer: not through it
  let c = null;
  for (let u = 900; u < (L.lengths?.[w] ?? 0) - 900 && c == null; u += 25) if (!busy.some((d) => cut(d, F, o + u).some((p) => p[0] > c0 - 200 && p[0] < c0 + 700 && p[1] > H - 330)) && !faces.some((d) => cut(d, F, o + u).some((p) => p[1] > H + 700))) c = o + u;
  if (c == null) return null;
  // the top of the wall: under the floor when that is the tie of the rafters
  const Hw = Math.max(...model.parts.filter((d) => d.role === ROLE.topPlate).map((d) => cut(d, F, c)).filter((p) => p.length).map((p) => bbox([p])).filter((b) => b[0] > c0 - 100 && b[0] < c0 + 100 && b[3] < H + 5).map((b) => b[3]), H - 600);
  const zU = (x) => H + lift + (x - c0) * tan, zT = (x) => zU(x) + hT / ca, x1 = c0 + 900, vb = layerAt(model, F, c, Hw - 100, ROLE.vapourBarrier, c0)?.[0] ?? c0 + hi, inn = layerAt(model, F, c, Hw - 100, ROLE.plasterboard, c0)?.[1] ?? c0 + hi, cl = layerAt(model, F, c, Hw - 100, ROLE.cladding, c0)?.[0] ?? c0 - 59;
  const sl = (d, a, b) => [[a, zU(a) - d / ca], [b, zU(b) - d / ca]];
  const rafter = model.parts.filter((d) => d.role === ROLE.rafter).map((d) => ({ d, m: project(d, F).mid })).filter((x) => x.m > c).sort((a, b) => a.m - b.m)[0]?.m;
  const wrapVb = [[vb, Hw - 600], [vb, zU(vb)], [x1 + 10, zU(x1 + 10)]];
  return { title: t('Eaves of the insulated roof (takfot)'), F, c, box: [c0 - E.ov - 90, Hw - 330, x1, zT(x1) + 130], beyond: (d) => d.role === ROLE.rafter && rafter != null && Math.abs(project(d, F).mid - rafter) < 30,
    marks: (g) => [
      E.tie ? rect(g, c0 + 45, Hw, vb, H, WARM) + area(g, [[c0, H], [vb, H], [vb, zU(vb)]], WARM, '#222', 0.4) : area(g, [...sl(28, inn, x1 + 10), ...sl(41, inn, x1 + 10).reverse()], '#f2f2ee'),
      pl(g, wrapVb, BLUE, 2.2),
      pl(g, [[c0 - 4, Hw - 60], [c0 - 4, zU(c0) + (th + 2) / ca]], GREEN, 3), pl(g, [[c0 - 4, zU(c0) + (th + 2) / ca], [x1 + 10, zU(x1 + 10) + (th + 2) / ca]], GREEN, 1.6),
      pl(g, [[cl, E.tie ? Hw : H + lift], [cl, zT(cl)]], RED, 2, '2 2'),
      `<line x1="${g.X(cl - 90)}" y1="${g.Z(zT(cl - 90) - 22)}" x2="${g.X(c0 + 520)}" y2="${g.Z(zT(c0 + 520) - 22)}" stroke="${RED}" stroke-width="1" stroke-dasharray="6 3"/><path d="M ${g.P([c0 + 520, zT(c0 + 520) - 22])} l -8 0 l 5 7 z" fill="${RED}"/>`,
    ].join(''),
    notes: [
      { at: [c0 + 330, zT(c0 + 330) + 80], to: [c0 + 230, zT(c0 + 230) + 280], text: t('roof covering on battens and counter battens, underlay on råspont 23') },
      { at: [c0 + 420, zU(c0 + 420) + (th + 2) / ca], to: [c0 + 40, zT(c0 + 40) + 260], text: tv('wind-tight board or deflector (vindavledare, green) between the rafters over the wool, {gap} mm ventilation gap to the råspont, folded down to the wind barrier of the wall and taped', { gap }) },
      { at: [c0 + 560, zU(c0 + 560) + th / 2 / ca], to: [c0 + 690, zU(c0 + 690) - 170], text: tv('mineral wool {th} mm between the rafters, over the wall plate to the wind barrier', { th }) },
      { at: [vb + 130, zU(vb + 130)], to: [vb + 210, Hw - 170], text: E.tie ? t('vapour barrier (ångspärr, blue) under the rafters, strips between the joists at the end of the floor, inside the insulation there, taped to the joists, the wall and the roof') : t('vapour barrier (ångspärr, blue) of the wall lapped at least 200 mm with that of the sloping ceiling and taped, unbroken behind the service cavity') },
      { at: [cl, (Hw + zT(cl)) / 2], to: [cl - 190, Hw - 60], text: t('eaves ventilation strip with insect mesh between the rafters (red: the air to the ridge)') },
      ...(E.tie ? [] : [{ at: [x1 - 130, zU(x1 - 130) - 35 / ca], to: [x1 - 90, zU(x1 - 90) - 190], text: t('ceiling battens 28 × 70 c/c 300, plasterboard 13') }]),
      { at: [c0 + 60, Hw - 22], to: [c0 - 190, Hw - 230], text: t('top plate; a rafter anchor at every rafter (dashed: the rafter behind the cut)') },
    ] };
}

/** Gable wall and verge at the roof over a cold attic. */
function gable(model, t) {
  const L = model.layout, E = L.eavesDetail, tv = mapped(t);
  if (!E?.open || E.sloping) return null;
  const w = wallOn(L, E.along, E.a0); if (!w) return null;
  const A = L.wallAxes[w], F = frameAcross(A), o = dot(A.o, F.n), sgn = 1;
  // about 1.5 m in from the eaves: the roof is still low enough for the detail
  const len = L.lengths?.[w] ?? 0, up = (c) => { const p = Math.min(Math.abs(c - o), Math.abs(o + len - c)); return p * E.tan; };
  let c = null;
  for (let u = 900; u < Math.min(len / 2, 2600); u += 25) {
    if ((L.openings[w] ?? []).some((x) => u > x.u0 - 200 && u < x.u1 + 200)) continue;
    if (model.parts.concat(model.shapes).some((d) => (STUDS.has(d.role) || [ROLE.trussWeb, ROLE.trussHeelPost, ROLE.trussHeelDiagonal].includes(d.role)) && cut(d, F, o + sgn * u).some((p) => p[0] < E.a0 + 700 && p[0] > E.a0 - 100))) continue;
    c = o + u; break;
  }
  if (c == null) return null;
  const { H, hi, ins, lift, hT, ca } = E, x0 = E.a0, zR = H + lift + up(c), vb = layerAt(model, F, c, H - 200, ROLE.vapourBarrier, x0)?.[0] ?? x0 + hi, cl = layerAt(model, F, c, H - 200, ROLE.cladding, x0)?.[0] ?? x0 - 59;
  const top = Math.max(zR + hT / ca + 170, H + ins + 120), zv = zR + hT / ca, verge = Math.min(...[...model.shapes].filter((d) => d.role === ROLE.roofBoarding).map((d) => cut(d, F, c)).filter((q) => q.length).map((q) => bbox([q])[0]));
  return { title: t('Gable wall and verge (gavel, vindskiva)'), F, c, box: [x0 - 480, H - 330, x0 + 1050, top], hide: (d) => d.role === ROLE.windDeflector,
    marks: (g) => [rect(g, x0 - 37, H, x0 - 9, zv, '#fff'), rect(g, x0 - 9, H, x0, zv, '#e9e4da'), rect(g, verge - 22, zv - 120, verge, zv + 25, WOOD), pl(g, [[verge + 20, zv + 30], [verge - 30, zv + 30], [verge - 30, zv - 10]], RED, 2), rect(g, verge, zv - 45, cl, zv, WOOD), pl(g, [[vb, H - 600], [vb, H], [x0 + 1100, H]], BLUE, 2.2), pl(g, [[vb + 6, H - 206], [vb + 6, H - 7], [vb + 206, H - 7]], BLUE, 1.2, '4 2')].join(''),
    notes: [
      { at: [x0 + 500, zR + hT / ca + 60], to: [x0 + 500, zR + hT / ca + 190 > top ? top - 40 : zR + hT / ca + 130], text: t('roof covering on battens and counter battens, underlay on råspont 23, out over the gable as the verge') },
      { at: [x0 + 22, H + 300], to: [x0 + 330, H + ins + 60], text: t('gable truss with studs c/c 600 on the top plate') },
      { at: [cl + 11, H + 200], to: [x0 - 300, H + 260], text: t('gable cladding and wind barrier (vindskydd) past the joint, over the edge of the wall below') },
      { at: [x0 + 160, H + 90], to: [x0 + 520, H + 200], text: tv('loose-fill {ins} mm out over the top plate to the wind barrier of the gable', { ins }) },
      { at: [vb + 120, H], to: [vb + 330, H - 130], text: t('vapour barrier (ångspärr, blue) of the wall lapped at least 200 mm with that of the ceiling and taped, unbroken behind the service cavity') },
      { at: [verge - 11, zv - 100], to: [verge - 60, zv - 220], text: t('barge board (vindskiva) 22 × 145 with the drip edge over it, on noggings between the gable truss and the verge') },
      { at: [x0 + 80, H - 22], to: [x0 - 260, H - 180], text: t('top plate and wall as drawn on D-01') },
    ] };
}

/** Foot of the exterior wall on the slab. */
function foot(model, t) {
  const L = model.layout, S = L.slab;
  if (!S?.edge || !model.shapes.some((d) => d.role === ROLE.slab)) return null;
  // the first exterior wall with a place clear of openings and studs
  const cuts = Object.keys(L.wallAxes).filter((k) => L.exterior[k] && L.wallAxes[k].o[2] === 0).map((k) => ({ k, c: clearCut(model, k, frameAcross(L.wallAxes[k]), 2400) })).filter((x) => x.c != null);
  if (!cuts.length) return null;
  const { k: w, c } = cuts[0], A = L.wallAxes[w], F = frameAcross(A), o = dot(A.o, F.r);
  const tv = mapped(t), [ew, ed] = S.edge, zg = L.groundZ, eps = model.shapes.filter((d) => d.role === ROLE.groundInsulation).map((d) => bbox([cut(d, F, c).length ? cut(d, F, c) : [[0, 0]]])).sort((a, b) => a[1] - b[1])[0], zb = eps?.[1] ?? -400;
  const vb = layerAt(model, F, c, 300, ROLE.vapourBarrier, o)?.[0] ?? o + 195, inn = layerAt(model, F, c, 300, ROLE.plasterboard, o)?.[1] ?? o + 278, edge = 100;
  return { title: t('Foot of the wall on the slab (sockel)'), F, c, box: [o - 480, zb - 260, o + 1050, 480],
    under: (g) => rect(g, o - 500, zb - 270, o + 1060, zg, '#e7dfd0', 'none') + rect(g, o - edge - 120, zb - 150, o + 1060, zb, '#d8d0c4') + rect(g, o - edge, zb, o, -5, '#dfe9f7') ,
    marks: (g) => [
      rect(g, o, -ed, o + ew, 0, '#c9c9c9'), pl(g, [[o + ew, -100], [o + ew, -1]], '#c9c9c9', 2),
      ...[[o + 50, -ed + 50], [o + ew - 50, -ed + 50], [o + 50, -50], [o + ew - 50, -50]].map((p) => `<circle cx="${g.X(p[0])}" cy="${g.Z(p[1])}" r="2.4" fill="#222"/>`),
      pl(g, [[o + ew + 20, -50], [o + 1060, -50]], '#222', 1, '7 3'),
      pl(g, [[o, 3], [o + 195, 3]], GREEN, 3), pl(g, [[vb, 500], [vb, 4], [vb + 60, 4]], BLUE, 2.2),
      pl(g, [[o - 500, zg], [o - edge, zg]], '#222', 2),
      pl(g, [[o + 97, 60], [o + 97, -90]], '#222', 2.4),
      rect(g, inn, 0, o + 1060, 15, '#fff'),
    ].join(''),
    notes: [
      { at: [o - 45, 120], to: [o - 250, 330], text: t('cladding on battens 28 × 70, open at the bottom behind an insect mesh: the ventilated cavity') },
      { at: [o - 5, 60], to: [o - 330, 200], text: t('wind barrier down over the edge of the bottom plate') },
      { at: [o + 150, 3], to: [o + 430, 330], text: t('sill seal (syllisolering, green) under the bottom plate') },
      { at: [o + 97, 50], to: [o + 480, 210], text: tv('expansion bolt through the bottom plate, at most {s} c/c (K sheets)', { s: 1200 }) },
      { at: [vb, 260], to: [vb + 250, 430], text: t('vapour barrier (ångspärr, blue) folded in and sealed to the slab') },
      { at: [o - edge / 2, -200], to: [o - 330, -260 < zg - 60 ? -260 : zg - 90], text: tv('edge element of EPS (kantelement) {e} mm with a rendered face, the slab edge {w} × {d} in it (product; the engineer decides the reinforcement)', { e: edge, w: ew, d: ed }) },
      { at: [o + 650, -55], to: [o + 800, 120], text: t('concrete slab 100 with mesh, floor finish on it') },
      { at: [o + 700, (zb - 100) / 2], to: [o + 900, (zb - 100) / 2 - 60], text: tv('EPS under the slab {n} mm in staggered layers', { n: Math.round(-100 - zb) }) },
      { at: [o + 500, zb - 75], to: [o + 760, zb - 190], text: t('capillary-breaking crushed stone (makadam) 150 on geotextile, drain beside it') },
      { at: [o - 380, zg], to: [o - 400, zg + 110], text: tv('ground {z} mm under the floor, falling away from the house at least 1:20 over 3 m', { z: Math.round(-zg) }) },
    ] };
}

/**
 * Window: sill and head in one vertical section, the glass between them broken out. The joint in the order of the
 * Swedish installation guides (Fönster & Dörrar Montage Underhåll, SP Fönster/branch, 2 stegstätning; Nordiska
 * Fönster monteringsanvisning): outside drained and ventilated, strip insulation, inside airtight; flashings over
 * whatever is under them and behind the wind barrier.
 */
function windowDetail(model, t) {
  const L = model.layout;
  let w = null, o = null;
  for (const k of Object.keys(L.wallAxes)) if (!o && L.exterior[k]) { o = (L.openings[k] ?? []).find((x) => x.kind === 'window' && !x.gable && x.z1 - x.z0 > 500); if (o) w = k; }
  if (!o) return null;
  const A = L.wallAxes[w], F = frameAcross(A), out = dot(A.o, F.r), base = A.o[2], mid = (o.u0 + o.u1) / 2;
  // just before a short stud over or under the window, so that it shows behind the cut
  const cu = (model.members?.get(w) ?? []).filter((m) => [ROLE.crippleStud, ROLE.sillCripple].includes(m.role) && m.u0 > o.u0 + 100 && m.u1 < o.u1).map((m) => m.u0 - 40).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0];
  const c = dot(A.o, F.n) + (cu ?? mid + 40);
  const z0 = base + o.z0, z1 = base + o.z1, cl = layerAt(model, F, c, z0 - 60, ROLE.cladding, out)?.[0] ?? out - 59, inn = layerAt(model, F, c, z0 - 60, ROLE.plasterboard, out)?.[1] ?? out + 278, vb = layerAt(model, F, c, z0 - 60, ROLE.vapourBarrier, out)?.[0] ?? out + 195;
  // the head moved down by `gone` (the glass broken out): the model is cut twice
  const gap = 520, gone = Math.max(0, z1 - z0 - gap), k0 = out - 10, k1 = k0 + 115, zm = z0 + gap / 2;
  // just behind the section: the short studs over and under the window and the battens of the cavity – what holds the
  // members on the flat and the cladding, which would seem to float in a cut between two studs
  const BEHIND = new Set([ROLE.crippleStud, ROLE.sillCripple, ROLE.cavityBatten]), behind = (d) => { if (!BEHIND.has(d.role) || cut(d, F, c).length) return false; const q = project(d, F), x = q.mid - c; const zs = [...d.bottom, ...d.top].map((v) => v[2]); return x > 0 && x < 620 && !(Math.min(...zs) < z0 - 1 && Math.max(...zs) > z1 + 1) && q.poly.every(([u]) => u > cl - 5 && u < inn + 5); };
  const shifted = { ...model, parts: split(model.parts), shapes: split(model.shapes) };
  function split(list) {
    return list.filter((d) => !d.hardware && (cut(d, F, c).length || behind(d))).map((d) => {
      const move = (p) => (p[2] > (z0 + z1) / 2 ? [p[0], p[1], p[2] - gone] : p);
      return { ...d, bottom: d.bottom.map(move), top: d.top.map(move) };
    });
  }
  // under a cold attic the vapour barrier of the wall joins that of the ceiling; under an upper floor it goes on up
  const zh = z1 - gone, cap = inn + 12, flat = (L.storeys?.length ?? 1) < 2 && !['ridge_beam', 'rafter_tie'].includes(L.roofFrame?.[0]?.kind), top = base + (L.storeys?.[0]?.H ?? 2500) - gone;
  // the cladding (cl … cb), the ventilated cavity (cb … cw) and the drained channel of the joint outside the strip
  // insulation (k0 … kd); cladding and battens end above the head flashing, a casing board closes the joint under it
  const cb = cl + 22, cw = out - 9, kd = k0 + 28, zc = zh + 104;
  const sw = o.header?.sandwich, inner = sw ? 45 * (o.header.plies ?? 2) + sw.core - 22 : 150;
  return { model: shifted, title: t('Window: head and sill'), F, c, beyond: behind, beyondFill: '#f1dfbb', box: [cl - 260, z0 - 200, out + 780, Math.max(zh + 420, top + 60)],
    marks: (g) => [
      rect(g, cl - 3, zh - 40, cw, zc, '#fff', 'none'),
      rect(g, k0, z0 + 10, k1, z0 + 60, WOOD), rect(g, k0, zh - 60, k1, zh - 10, WOOD), rect(g, k0 + 12, z0 + 60, k0 + 72, z0 + 125, WOOD), rect(g, k0 + 12, zh - 125, k0 + 72, zh - 60, WOOD),
      ...[0, 16, 32].map((x) => rect(g, k0 + 22 + x, z0 + 115, k0 + 26 + x, zh - 115, '#cfe6f5')),
      `<path d="M ${g.P([k0 - 30, zm + 12])} L ${g.P([k0 + 30, zm + 30])} L ${g.P([k0 + 50, zm - 30])} L ${g.P([k1 + 30, zm - 8])}" fill="none" stroke="#222" stroke-width="0.9"/>`,
      // head: the casing board on its batten over the joint, the flashing over both, up behind the wind barrier
      rect(g, cl, zh - 22, cb, zh + 66, WOOD), rect(g, cb, zh + 2, cw, zh + 66, WOOD),
      pl(g, [[cw + 2, zh + 170], [cw + 2, zh + 92], [cl - 22, zh + 72], [cl - 22, zh + 54]], RED, 2.2),
      pl(g, [[cb, zc + 3], [cw, zc + 3]], '#222', 1.6, '2 2'),
      pl(g, [[cw - 3, zh + 260], [cw - 3, zh + 98]], GREEN, 1.8), pl(g, [[cw + 5, zh + 85], [cw + 5, zh - 2], [kd - 3, zh - 2], [kd - 3, zh - 10]], GREEN, 1.8),
      // sill: the flashing from the groove in the front of the frame, over the cladding with a gap under it
      pl(g, [[k0 + 9, z0 + 38], [k0 - 2, z0 + 38], [cl - 35, z0 + 38 - 0.27 * (k0 - cl + 33)], [cl - 35, z0 - 2 - 0.27 * (k0 - cl + 33)]], RED, 2.2),
      pl(g, [[cw, z0 - 60], [cw, z0 + 2], [kd - 3, z0 + 2], [kd - 3, z0 + 10]], GREEN, 1.8),
      // the joint: outside open and drained, strip insulation in the middle, backing strip and sealant inside
      rect(g, kd, zh - 9, k1 - 16, zh - 1, '#f3d36b', 'none'), rect(g, kd, z0 + 1, k1 - 16, z0 + 9, '#f3d36b', 'none'), rect(g, k1, zh - 11, inn - 14, zh - 5, '#f3d36b', 'none'),
      rect(g, k1 - 14, zh - 9, k1 - 4, zh, '#8a5fb0', 'none'), rect(g, k1 - 14, z0, k1 - 4, z0 + 9, '#8a5fb0', 'none'),
      rect(g, k1, z0 + 14, cap + 30, z0 + 36, WOOD), rect(g, k1, zh - 26, cap, zh - 12, WOOD), rect(g, inn, zh - 40, inn + 14, zh + 60, WOOD),
      pl(g, [[vb, z0 - 400], [vb, z0 + 3], [k1 - 2, z0 + 3], [k1 - 2, z0 + 10]], BLUE, 2.2), pl(g, [...(flat ? [[out + 800, top - 3], [vb, top - 3]] : [[vb, zh + 500]]), [vb, zh - 3], [k1 - 2, zh - 3], [k1 - 2, zh - 10]], BLUE, 2.2),
    ].join(''),
    notes: [
      { at: [out + inner, (o.z1 < L.storeys?.[0]?.H ? top - 45 - (o.header?.depth ?? 95) / 2 : zh + 80)], to: [out + 420, zh + 330], text: `${t(sw ? 'header by calculation, a sandwich tight under the top plate' : 'header by calculation, tight under the top plate')}: ${o.header ? `${o.header.kind === 'solid' ? `${o.header.plies ?? 2} × ` : 'limträ '}${String(o.header.section).replace('x', ' × ')}` : ''}` },
      ...(o.header?.kind !== 'flat' && o.header?.depth ? [{ at: [out + (sw ? 45 + sw.core / 2 : 50), top - 45 - o.header.depth * 0.75], to: [cl - 150, Math.max(zh + 420, top + 60) - 40], text: t(sw ? 'yellow, wavy line: mineral wool, put in from the inside. Between the planks of the header it goes in with the header, while the wall lies flat on the slab: press it in without a gap' : 'yellow, wavy line: mineral wool, put in from the inside. Outside the header: before the wind barrier (the wall still flat on the slab), or pushed up behind it from the inside through the gap under it – no space left open') }] : []),
      { at: [out + 60, zh + 22], to: [out + 430, zh + 250], text: t('head on the flat between the jack studs: carries no load, takes the frame, the wind barrier and the linings') },
      { at: [cl + 8, zc + 60], to: [cl - 150, zh + 330], text: t('cladding and battens end at least 10 mm above the flashing, insect mesh across the cavity: it dries and drains out here') },
      { at: [cw + 2, zh + 130], to: [cl - 150, zh + 225], text: t('wind barrier (green) laps over the upstand of the flashing') },
      { at: [cl - 10, zh + 75], to: [cl - 150, zh + 130], text: t('head flashing (droppbleck, red) over the casing, sloping out, with a drip') },
      { at: [cl + 8, zh + 20], to: [cl - 150, zh + 10], text: t('casing (foder) on a batten over the joint') },
      { at: [k0 + 12, zh - 5], to: [cl - 150, zh - 75], text: t('outer part of the joint left open, at least 15 mm deep all round: drained and ventilated, no sealant outside') },
      { at: [k0 + 60, zh - 35], to: [out + 440, zh + 150], text: t('window frame (karm) 20 mm smaller than the opening, on packers, wedged at the hinges and the lock, frame screws; strip insulation (drevremsa) in the middle of the joint; the instructions of the window maker decide') },
      { at: [k1 - 8, zh - 5], to: [out + 430, zh - 60], text: t('inside airtight: sealant (purple) on a backing strip (bottningslist), the vapour barrier (blue) unbroken up to the frame') },
      { at: [k0 + 45, zm + 60], to: [cl - 150, zm + 60], text: t('triple glazing, low point drained outwards (the maker decides)') },
      { at: [cap, z0 + 25], to: [out + 540, z0 + 120], text: t('window board and lining') },
      { at: [cl - 25, z0 + 18], to: [cl - 150, z0 + 60], text: t('sill flashing (fönsterbleck, red) from the groove in the front of the frame, at least 14° out, 30–40 mm past the cladding, turned up at the ends') },
      { at: [cw, z0 - 20], to: [cl - 150, z0 - 130], text: t('wind barrier tape (green) from the wall round the edge to the frame: a second drained layer under the flashing') },
      { at: [out + 90, z0 - 22], to: [out + 430, z0 - 140], text: t('sill plate on cripple studs') },
      { at: [out + 60, zh + 90], to: [out + 430, zh + 330 - 45], text: t('dashed: the short studs and the battens just behind the section, which the members on the flat and the cladding are fixed to') },
    ] };
}

/**
 * The details of a house. @param {any} model @param {(s: string) => string} [t] @param {{ s?: number }} [o]
 * @returns {{ id: string, title: string, svg: string }[]}
 */
export function detailDrawings(model, t = (x) => x, { s = 0.4 } = {}) {
  if (!model.layout?.wallAxes) return [];
  return [['eaves', eaves], ['foot', foot], ['gable', gable], ['window', windowDetail]].flatMap(([id, f]) => {
    const D = /** @type {any} */ (f)(model, t);
    return D ? [{ id: /** @type {string} */ (id), title: D.title, svg: crop(D.model ?? model, D, s) }] : [];
  });
}
