// Elevations (*fasadritning*) and a section (*sektionsritning*) of a house, from the model itself: every part and shape
// projected in a view frame and painted far to near; windows and doors from the layout (they are bought units, not
// parts); levels (±0 top of the slab, top of the wall, ridge) and the overall width. The section cuts the model with a
// vertical plane across the ridge, through as many openings as it can find, and shows what lies beyond it in grey.
// SVG strings with data-s (px per mm) so the sheets can place them at a true scale.
import { viewFrame, project, cut, bbox, seams } from './project2d.js';
import { ROLE } from '../core/roles.js';
import { colourOf } from '../core/model.js';
import { clipBox } from '../core/geometry.js';
import { groundAt } from '../core/ground.js';
import { esc, sec, template, leader } from './svgkit.js';

const NAMES = { N: 'north', E: 'east', S: 'south', W: 'west' };
const SKIP = (d) => d.hardware || d.layer === 'insulation' || d.role === ROLE.vapourBarrier;

/** Openings of the exterior walls that face the view, as 3D quads on the outside face of the cladding. */
export function openingQuads(model, F) {
  const L = model.layout, out = [];
  for (const [wall, A] of Object.entries(L.wallAxes ?? {})) {
    if (L.exterior && !L.exterior[wall]) continue;
    const outward = [-A.v[0], -A.v[1], 0];
    if (outward[0] * F.n[0] + outward[1] * F.n[1] < 0.7) continue;
    const off = -(L.spans?.[wall]?.[0] ?? 0) + 2;
    const at = (u, z) => [A.o[0] + A.u[0] * u + outward[0] * off, A.o[1] + A.u[1] * u + outward[1] * off, A.o[2] + z];
    for (const o of L.openings[wall] ?? []) out.push({ o, corners: [at(o.u0, o.z0), at(o.u1, o.z0), at(o.u1, o.z1), at(o.u0, o.z1)] });
  }
  return out;
}

/** SVG of one opening: frame, glass or door leaf. */
function openingSvg(q, F, P) {
  const v = q.corners.map((p) => [p[0] * F.r[0] + p[1] * F.r[1], p[2]]);
  const x0 = Math.min(...v.map((p) => p[0])), x1 = Math.max(...v.map((p) => p[0])), z0 = v[0][1], z1 = v[2][1];
  const rect = (a, b, c, d, fill, sw = 0.8) => `<polygon points="${[[a, b], [c, b], [c, d], [a, d]].map(P).join(' ')}" fill="${fill}" stroke="#333" stroke-width="${sw}"/>`;
  const fr = 70, out = [rect(x0, z0, x1, z1, '#fafafa', 1)];
  const wide = x1 - x0 >= 1500;
  if (q.o.product === 'garage_door') {
    // sectional door: horizontal panels of about 500 mm
    out.push(rect(x0 + fr / 2, z0, x1 - fr / 2, z1 - fr / 2, '#d7d9db', 0.5));
    const n = Math.max(3, Math.round((z1 - z0) / 500));
    for (let k = 1; k < n; k++) { const z = z0 + (k * (z1 - fr / 2 - z0)) / n; out.push(`<polyline points="${[[x0 + fr / 2, z], [x1 - fr / 2, z]].map(P).join(' ')}" stroke="#777" stroke-width="0.5" fill="none"/>`); }
  } else if (q.o.kind === 'window' || wide) {
    const leaves = wide ? 2 : 1, w = (x1 - x0) / leaves;
    for (let k = 0; k < leaves; k++) out.push(rect(x0 + k * w + fr, z0 + fr, x0 + (k + 1) * w - fr, z1 - fr, '#bcd6e6', 0.5));
  } else out.push(rect(x0 + fr, z0, x1 - fr, z1 - fr, '#8b6b4a', 0.5));
  return out.join('');
}

/** Level marks at the right of a drawing. */
function levels(out, marks, X, Z, xr) {
  let last = Infinity;
  for (const [z, label] of [...marks].sort((a, b) => a[0] - b[0])) {
    const y = Z(z), x = X(xr) + 14 + (last - y < 14 ? 100 : 0);
    last = y;
    out.push(`<line x1="${X(xr) + 4}" y1="${y}" x2="${x + 46}" y2="${y}" stroke="#333" stroke-width="0.5"/>`
      + `<polygon points="${x},${y} ${x - 5},${y - 7} ${x + 5},${y - 7}" fill="#333"/>`
      + `<text x="${x + 8}" y="${y - 3}" font-size="10">${label}</text>`);
  }
}
const lv = (z) => (Math.round(z) === 0 ? '±0' : `+${Math.round(z).toLocaleString('sv-SE')}`);
/** Level marks of the upper storeys: the top of each intermediate floor. */
const storeyMarks = (L, t) => (L.storeys ?? []).slice(1).map((st) => [L.zF + st.z, `${lv(st.z)} ${t('floor')}`]);

/** The finished ground of a sloping plot along a line in the view at depth n0: [x, z] points. */
const groundLine = (L, F, n0, x0, x1) => Array.from({ length: 49 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / 48; return [x, groundAt(L, [x * F.r[0] + n0 * F.n[0], x * F.r[1] + n0 * F.n[1]])]; });

/** The depth to sort a part by: what lies on a roof slope that faces the view comes in front of the whole slope. */
export const depthOf = (x, F) => x.near + ([ROLE.roofLadder, ROLE.snowGuard, ROLE.window].includes(x.d.role) && x.d.n[0] * F.n[0] + x.d.n[1] * F.n[1] > 0.05 ? 1e5 : 0)
  + (x.d.role === ROLE.screen && x.d.n[0] * F.n[0] + x.d.n[1] * F.n[1] > 0.05 ? 80 : 0)               // in front of its window
  + (x.d.slope && x.d.slope[0] * F.n[0] + x.d.slope[1] * F.n[1] > 0.05 ? 2e5 : 0);   // a hood or chimney on the slope that faces the view

/**
 * The rafters of a slope that faces the view run from its eaves to the ridge, so their nearest point lies in front of
 * the whole roof: they go behind it, and only their tails under the edge of the covering stay in front.
 */
function behindRoof(items, F) {
  const facing = items.filter((x) => x.d.role === ROLE.roofCovering && x.d.n[0] * F.n[0] + x.d.n[1] * F.n[1] > 0.05);
  if (!facing.length) return items;
  const eaves = Math.min(...facing.flatMap((x) => x.poly.map((p) => p[1])));
  return items.flatMap((x) => (x.d.role !== ROLE.rafter || x.near - x.far < 500 ? [x]
    : [{ ...x, near: x.far }, { ...x, poly: clipBox(x.poly, [-Infinity, -Infinity, Infinity, eaves]) }].filter((y) => y.poly.length)));
}

/**
 * @param {any} model @param {string} dir N, E, S or W: the side the building is seen from
 * @param {(s: string) => string} [t] @param {{ s?: number, north?: number }} [o] s: px per mm
 */
export function elevationDrawing(model, dir, t = (x) => x, { s = 0.06, north = 0 } = {}) {
  const L = model.layout;
  if (!L?.wallAxes) return '';
  const F = viewFrame(dir, north);
  const items = behindRoof([...model.parts, ...(model.shapes ?? []).filter((d) => !SKIP(d) && !(L.ground && d.role === ROLE.groundInsulation))].map((d) => ({ d, ...project(d, F) })).filter((x) => x.poly.length), F);
  const opens = openingQuads(model, F).map((q) => ({ q, mid: Math.max(...q.corners.map((p) => p[0] * F.n[0] + p[1] * F.n[1])) + 40 }));
  if (!items.length) return '';
  const [x0, , x1, z1] = bbox(items.map((x) => x.poly));
  const slope = L.ground ? groundLine(L, F, Math.max(...L.outline.map((p) => p[0] * F.n[0] + p[1] * F.n[1])) + 150, x0 - 500, x1 + 500) : null;
  const pad = 70, zg = slope ? Math.min(...slope.map((p) => p[1])) : L.groundZ, W = (x1 - x0) * s + 2 * pad + 90, Hh = (z1 - zg) * s + 2 * pad + 40;
  const X = (x) => pad + (x - x0) * s, Z = (z) => pad + 20 + (z1 - z) * s, P = (p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${Hh.toFixed(0)}" class="elevation" data-s="${s}" font-family="sans-serif" font-size="11">`];
  out.push(`<text x="12" y="18" font-size="14" font-weight="bold">${esc(t('Elevation'))} ${esc(t(NAMES[dir]))}</text>`);
  const all = [...items.map((x) => ({ mid: depthOf(x, F), svg: `<polygon points="${x.poly.map(P).join(' ')}" fill="${colourOf(model, x.d)}" stroke="#4d4d4d" stroke-width="${x.d.role === ROLE.coverBatten ? 0.15 : 0.35}"${x.d.opacity ? ` fill-opacity="${x.d.opacity}"` : ''}/>` })),
    ...opens.map((x) => ({ mid: x.mid, svg: openingSvg(x.q, F, P) }))].sort((a, b) => a.mid - b.mid);
  for (const a of all) out.push(a.svg);
  // ground: what lies under it is not seen
  if (slope) out.push(`<polygon points="0,${Z(slope[0][1])} ${slope.map(P).join(' ')} ${W},${Z(slope.at(-1)[1])} ${W},${Hh} 0,${Hh}" fill="#fff"/><polyline points="${slope.map(P).join(' ')}" fill="none" stroke="#222" stroke-width="2"/>`);
  else out.push(`<rect x="0" y="${Z(zg)}" width="${W}" height="${Math.max(0, Hh - Z(zg))}" fill="#fff"/>`);
  if (!slope) out.push(`<line x1="${X(x0) - 30}" y1="${Z(zg)}" x2="${X(x1) + 30}" y2="${Z(zg)}" stroke="#222" stroke-width="2"/>`);
  levels(out, [[L.zF, lv(0)], ...storeyMarks(L, t), [L.zTop, lv(L.zTop - L.zF)], ...(L.zRidge > L.zTop ? [[L.zRidge, lv(L.zRidge - L.zF)]] : [])], X, Z, x1);
  // overall width under the ground line
  const yd = Z(zg) + 22, own = items.filter((x) => x.d.layer !== 'existing' && ![ROLE.gutter, ROLE.downpipe, ROLE.roofLadder, ROLE.snowGuard].includes(x.d.role)), [w0, , w1] = own.length ? bbox(own.map((x) => x.poly)) : [x0, 0, x1];
  out.push(`<line x1="${X(w0)}" y1="${yd}" x2="${X(w1)}" y2="${yd}" stroke="#333" stroke-width="0.6"/>${[w0, w1].map((x) => `<line x1="${X(x)}" y1="${yd - 5}" x2="${X(x)}" y2="${yd + 5}" stroke="#333"/>`).join('')}<text x="${X((w0 + w1) / 2)}" y="${yd - 4}" text-anchor="middle" font-size="10">${Math.round(w1 - w0)}</text>`);
  out.push('</svg>');
  return out.join('');
}

/** Where to cut: across the ridge, through as many openings as possible, clear of walls running across. */
function cutPlace(model, F) {
  const L = model.layout, ranges = [], across = [];
  for (const [wall, A] of Object.entries(L.wallAxes)) {
    const along = Math.abs(A.u[0] * F.n[0] + A.u[1] * F.n[1]);
    const c0 = A.o[0] * F.n[0] + A.o[1] * F.n[1];
    if (along > 0.7) for (const o of L.openings[wall] ?? []) ranges.push([o.kind === 'window' ? 10 : -5, ...[c0 + Math.min(o.u0, o.u1) * (A.u[0] * F.n[0] + A.u[1] * F.n[1]), c0 + Math.max(o.u0, o.u1) * (A.u[0] * F.n[0] + A.u[1] * F.n[1])].sort((a, b) => a - b)]);
    else across.push(c0);
  }
  const ds = model.parts.map((d) => d.mid[0] * F.n[0] + d.mid[1] * F.n[1]);
  // under a hip roof through the ridge, not through a hip
  const rg = (L.roofRects ?? []).filter((r) => r.hips).flatMap((r) => r.ridge.map((p) => p[0] * F.n[0] + p[1] * F.n[1]));
  const lo = rg.length ? Math.min(...rg) + 100 : Math.min(...ds) + 800, hi = rg.length ? Math.max(...rg) - 100 : Math.max(...ds) - 800;
  let best = (lo + hi) / 2, score = -Infinity;
  for (let c = lo; c <= hi; c += 50) {
    const sc = ranges.filter(([, a, b]) => c > a - 100 && c < b + 100).reduce((x, [w, a, b]) => x + (c > a + 100 && c < b - 100 ? w : -20), 0) - (across.some((x) => Math.abs(x - c) < 250) ? 100 : 0) - Math.abs(c - (lo + hi) / 2) / 1e4;
    if (sc > score) { score = sc; best = c; }
  }
  return best;
}

/** Where section A–A goes and its view frame. Under a roof with the floor as tie it goes through a rafter pair (with its collar), not between two. */
export function sectionPlace(model, ridge = 'x') {
  const F = viewFrame(ridge === 'x' ? 'E' : 'N'), tie = (model.layout.roofFrame ?? []).find((f) => f.kind === 'rafter_tie');
  // attic trusses: through one of them, not between two
  const attic = (model.layout.roofFrame ?? []).some((f) => f.attic), at = attic ? cutPlace(model, F) : 0;
  const truss = attic ? model.shapes.filter((d) => d.role === ROLE.trussBottomChord).map((d) => d.mid[0] * F.n[0] + d.mid[1] * F.n[1]) : [];
  if (truss.length) return { F, tie, c: truss.reduce((a, x) => (Math.abs(x - at) < Math.abs(a - at) ? x : a)) };
  return { F, tie, c: tie ? pairPlace(model, F, cutPlace(model, F)) : cutPlace(model, F) };
}

/**
 * Section across the ridge. @param {any} model @param {(s: string) => string} [t] @param {{ s?: number, ridge?: string, notes?: string[] }} [o]
 */
/**
 * Names of the roof members in the section (a ridge-beam roof): the ridge beam, a rafter and the studs that carry the
 * beam, each with a leader; sizes from layout.roofFrame (as on the roof framing plan).
 */
function roofLabels(out, L, items, X, Z, t) {
  const f = (L.roofFrame ?? []).find((x) => x.kind === 'ridge_beam' && x.beam);
  if (!f) return;
  const tv = (k, v) => template(t, k, v);
  const box = (x) => bbox([x.poly]);
  const label = (px, pz, tx, tz, text, anchor) => leader(out, px, pz, tx, tz, text, anchor);
  const beam = items.find((x) => x.d.role === ROLE.ridgeBeam);
  // (above the level of the ridge, which stands at the right)
  if (beam) { const [, b, c, d] = box(beam); label(X(c), Z((b + d) / 2), X(c) + 60, Math.min(Z(d) - 24, Z(L.zRidge) - 18), tv('Ridge beam limträ {sec} {cls}', { sec: sec(f.beam.section), cls: f.beam.cls }), 'start'); }
  // a rafter of the left slope: from its middle up and out over the roof
  const rafters = items.filter((x) => x.d.role === ROLE.rafter).map((x) => ({ x, b: box(x) })).sort((p, q) => p.b[0] - q.b[0]);
  const r = rafters[0];
  if (r) { const mx = (r.b[0] + r.b[2]) / 2, mz = (r.b[1] + r.b[3]) / 2; label(X(mx), Z(mz), X(mx) - 40, Z(r.b[3]) - 18, tv('Rafters {sec} {cls} c/c {s}', { sec: sec(f.rafter), cls: f.cls, s: f.spacing }), 'end'); }
  // a purlin of the left slope: its name to the left (when the purlins share one section)
  const pq = (f.purlins ?? []).every((q) => q.section === f.purlins[0].section) ? f.purlins?.[0] : null, purlin = items.filter((x) => x.d.role === ROLE.purlin).map((x) => ({ x, b: box(x) })).sort((p, q) => p.b[0] - q.b[0])[0];
  if (pq && purlin) label(X(purlin.b[0]), Z((purlin.b[1] + purlin.b[3]) / 2), X(purlin.b[0]) - 30, Z(purlin.b[1]) + 60, pq.plies ? tv('Purlin {n} × {sec} {cls}, planks screwed together', { n: pq.plies, sec: sec(pq.section), cls: pq.cls }) : tv('Purlin limträ {sec} {cls}', { sec: sec(pq.section), cls: pq.cls }), 'end');
  // the studs or post under the beam
  const post = items.filter((x) => x.d.role === ROLE.postStud || x.d.role === ROLE.ridgePost).map((x) => ({ x, b: box(x) })).sort((p, q) => q.b[3] - p.b[3])[0];
  if (post) { const mz = post.b[1] + (post.b[3] - post.b[1]) * 0.2; label(X(post.b[2]), Z(mz), X(post.b[2]) + 40, Z(mz) + 4, t('Studs under the ridge beam (K-01)'), 'start'); }
}

export function sectionDrawing(model, t = (x) => x, { s = 0.06, ridge = 'x', notes = [], detail = false } = {}) {
  const L = model.layout;
  if (!L?.wallAxes) return '';
  const { F, c, tie } = sectionPlace(model, ridge);
  if (detail && !tie) return '';
  // the detail of a rafter pair: the upper storey and the roof only, from just under the floor
  const zFrom = detail ? zFromOf(L, tie) : -Infinity;
  const keep = (x) => x.poly.length && Math.max(...x.poly.map((p) => p[1])) > zFrom;
  // the detail: the walls of the storey below cut off at zFrom (a break line), the collar beside the pair projected
  const clip = (x) => (detail ? { ...x, poly: clipBox(x.poly, [-Infinity, zFrom, Infinity, Infinity]) } : x);
  const things = [...model.parts, ...(model.shapes ?? []).filter((d) => !d.hardware || detail)];
  const cuts = things.filter((d) => !d.hardware).map((d) => clip({ d, poly: cut(d, F, c) })).filter(keep);
  // the detail: the nail plates and hangers on the faces of the members in the cut (within 60 mm of it)
  if (detail) for (const d of things.filter((x) => x.hardware || x.role === ROLE.collar)) { const q = project(d, F); if (q.poly.length && Math.abs(q.mid - c) < (d.hardware ? 60 : 120) && keep(q)) cuts.push({ d, poly: q.poly }); }
  const beyond = things.filter((d) => !SKIP(d) && !detail).map((d) => ({ d, ...project(d, F) })).filter((x) => keep(x) && x.near < c).sort((a, b) => a.mid - b.mid);
  if (!cuts.length) return '';
  const [x0, z0, x1, zTop] = bbox([...cuts, ...beyond].map((x) => x.poly)), z1 = Math.max(zTop, L.zRidge ?? zTop);      // the level of the ridge, also over a lower part
  // below the drawing: the ground or the lowest part (a footing under the ground), then the notes
  const pad = 70, zg = L.groundZ, zb = detail ? z0 : Math.min(zg, z0), noteW = 0;
  const padL = tie ? pad + 170 : pad;              // a rafter pair: its labels left of the eaves
  const W = (x1 - x0) * s + pad + padL + 90 + noteW, Hh = (z1 - zb) * s + 2 * pad + 40 + notes.length * 14 + (detail ? 40 : 0);
  const X = (x) => padL + (x - x0) * s, Z = (z) => pad + 20 + (z1 - z) * s, P = (p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${Hh.toFixed(0)}" class="section" data-s="${s}" font-family="sans-serif" font-size="11">`];
  out.push('<defs><pattern id="ground" patternUnits="userSpaceOnUse" width="8" height="8"><line x1="0" y1="8" x2="8" y2="0" stroke="#555" stroke-width="0.6"/></pattern></defs>');
  out.push(`<text x="12" y="18" font-size="14" font-weight="bold">${esc(detail ? t(tie.cold ? 'Rafter pair with the ceiling joists as tie (sparrpar)' : 'Rafter pair with the floor as tie (sparrpar)') : t('Section A–A'))} (${esc(t(ridge === 'x' ? 'seen from the east' : 'seen from the north'))})</text>`);
  for (const x of beyond) out.push(`<polygon points="${x.poly.map(P).join(' ')}" fill="#f1f1f1" stroke="#b5b5b5" stroke-width="0.3"/>`);
  for (const x of cuts) {
    const ins = x.d.layer === 'insulation', hw = x.d.hardware;
    out.push(`<polygon points="${x.poly.map(P).join(' ')}" fill="${hw ? '#9aa3ad' : colourOf(model, x.d)}" fill-opacity="${ins ? 0.55 : 1}" stroke="#222" stroke-width="${ins || hw ? 0.3 : 0.7}"/>`);
  }
  out.push(seams(cuts, P, (d) => colourOf(model, d)));
  if (detail) {
    boltsAt(out, model, F, c, X, Z);
    out.push(`<line x1="${X(x0) - 20}" y1="${Z(zFrom)}" x2="${X(x1) + 20}" y2="${Z(zFrom)}" stroke="#222" stroke-width="0.6" stroke-dasharray="10 3 2 3"/>`);
  }
  if (!detail && L.ground) {
    const v = L.outline.map((p) => p[0] * F.r[0] + p[1] * F.r[1]), a = Math.min(...v), b = Math.max(...v);
    for (const q of [groundLine(L, F, c, x0 - 500, a), groundLine(L, F, c, b, x1 + 500)]) out.push(`<polygon points="${[...q, ...q.map(([x, z]) => [x, z - 8 / s]).reverse()].map(P).join(' ')}" fill="url(#ground)"/><polyline points="${q.map(P).join(' ')}" fill="none" stroke="#222" stroke-width="2"/>`);
  } else if (!detail) {
    out.push(`<line x1="${X(x0) - 30}" y1="${Z(zg)}" x2="${X(x1) + 30}" y2="${Z(zg)}" stroke="#222" stroke-width="2"/>`);
    out.push(`<rect x="${X(x0) - 30}" y="${Z(zg)}" width="${(x1 - x0) * s + 60}" height="8" fill="url(#ground)"/>`);
  }
  const ceiling = L.zTop - 41;
  levels(out, detail ? [...storeyMarks(L, t), ...(L.zRidge > L.zTop ? [[L.zRidge, lv(L.zRidge - L.zF)]] : [])] : [[L.zF, lv(0)], ...storeyMarks(L, t), ...(L.storeys?.at(-1)?.knee ? [] : [[ceiling, `${lv(ceiling - L.zF)} ${t('ceiling')}`]]), [L.zTop, lv(L.zTop - L.zF)], ...(L.zRidge > L.zTop ? [[L.zRidge, lv(L.zRidge - L.zF)]] : [])], X, Z, x1);
  roofLabels(out, L, [...cuts, ...beyond], X, Z, t);
  if (tie) tieLabels(out, L, tie, cuts, X, Z, t, detail, W);
  notes.forEach((n, i) => out.push(`<text x="12" y="${Z(zb) + 30 + i * 14}" font-size="10">${esc(n)}</text>`));
  out.push(`<text x="12" y="${Hh - 8}" font-size="10">${esc(t('Cut'))} ${Math.round(c)} mm ${esc(t('along the ridge'))}${tie ? `, ${esc(t('through a rafter pair'))}` : ''}; ${esc(t(detail ? 'parts in the cut only; nailing plates grey, bolts as circles. Levels in mm above the top of the floor.' : 'beyond the cut in grey. Levels in mm above the top of the floor.'))}</text>`);
  out.push('</svg>');
  return out.join('');
}

/** The level the detail of a rafter pair starts at: 400 mm under the floor of the upper storey (one storey: under the ceiling joists). */
const zFromOf = (L, tie) => (tie?.cold ? tie.cold.z - Number(tie.cold.joist.split('x')[1]) - 400 : (L.floor?.z ?? 0) - 400);

/** The middle of the regular rafter (one with a collar, not a trimmer or a dormer rafter) nearest to c. */
function pairPlace(model, F, c) {
  const collars = model.parts.filter((d) => d.role === ROLE.collar).map((d) => d.mid[0] * F.n[0] + d.mid[1] * F.n[1]);
  const rafters = model.parts.filter((d) => d.role === ROLE.rafter).map((d) => d.mid[0] * F.n[0] + d.mid[1] * F.n[1]);
  const single = rafters.filter((r) => !rafters.some((q) => q !== r && Math.abs(q - r) < 60) && (!collars.length || collars.some((k) => Math.abs(k - r) < 60)));
  const list = single.length ? single : rafters;
  return list.length ? list.reduce((a, r) => (Math.abs(r - c) < Math.abs(a - c) ? r : a)) : c;
}

/** Bolts that cross the plane of the cut: a circle at the point where they pass it (the collar bolts). */
function boltsAt(out, model, F, c, X, Z) {
  for (const f of model.fixings ?? []) {
    if (f.kind !== 'bolt' || !f.pos || !f.dir) continue;
    const dn = f.dir[0] * F.n[0] + f.dir[1] * F.n[1], p0 = f.pos[0] * F.n[0] + f.pos[1] * F.n[1];
    if (Math.abs(dn) < 0.5) continue;
    const k = (c - p0) / dn, L = f.L ?? 200;
    if (k < -10 || k > L + 10) continue;
    const q = [f.pos[0] + f.dir[0] * k, f.pos[1] + f.dir[1] * k, f.pos[2] + f.dir[2] * k];
    const x = q[0] * F.r[0] + q[1] * F.r[1];
    out.push(`<circle cx="${X(x).toFixed(1)}" cy="${Z(q[2]).toFixed(1)}" r="2.6" fill="#fff" stroke="#222" stroke-width="0.8"/>`);
  }
}

/**
 * Names of the members of a rafter pair with the floor as tie: the rafter, the collar with its bolts, the floor
 * joist as the tie and the nail plates at the heel; with the detail also the span, the pitch and the collar height.
 */
function tieLabels(out, L, f, cuts, X, Z, t, detail, W) {
  const tv = (k, v) => template(t, k, v);
  const box = (x) => bbox([x.poly]);
  const label = (px, pz, tx, tz, text, anchor) => leader(out, px, pz, tx, tz, text, anchor);
  const of = (...roles) => cuts.filter((x) => roles.includes(x.d.role)).map((x) => ({ x, b: box(x) }));
  const rafters = of(ROLE.rafter).sort((p, q) => p.b[0] - q.b[0]);
  const r = rafters[0], r2 = rafters.at(-1);
  if (r) { const mx = r.b[0] + (r.b[2] - r.b[0]) * 0.35, mz = r.b[1] + (r.b[3] - r.b[1]) * 0.35; label(X(mx), Z(mz), X(mx) - 40, Z(mz) - 40, tv('Rafters {sec} {cls} c/c {s}', { sec: sec(f.rafter), cls: f.cls, s: f.spacing }), 'end'); }
  const col = of(ROLE.collar)[0];
  if (col && f.collar) { const mx = (col.b[0] + col.b[2]) / 2 + (col.b[2] - col.b[0]) * 0.25; label(X(mx), Z(col.b[1]), X(mx) - 60, Z(col.b[1]) + 30, f.collar.pair ? tv('Collar ties (hanbjälkar) 2 × {sec}, one on each face, {n} bolts M{d} to each rafter', { sec: sec(f.collar.section), n: f.collar.bolts, d: f.collar.d ?? 12 }) : tv('Collar tie (hanbjälke) {sec}, {n} bolts M{d} to each rafter', { sec: sec(f.collar.section), n: f.collar.bolts, d: f.collar.d ?? 12 }), 'start'); }
  const joist = of(ROLE.joist, ROLE.ceilingJoist).sort((p, q) => (q.b[2] - q.b[0]) - (p.b[2] - p.b[0]))[0];
  if (joist) {
    // the name to the right of its line; to the left where it would run further out of the sheet there (a strip that stands to
    // the right), on a line of its own under the name of the nailing plates
    const mx = joist.b[0] + (joist.b[2] - joist.b[0]) * 0.72, text = f.cold ? tv('Ceiling joist {sec} = the tie of the rafter pair (takes the thrust)', { sec: sec(f.cold.joist) }) : t('Floor joist = the tie of the rafter pair (takes the thrust)');
    const len = text.length * 4.7, left = Math.max(0, X(mx) + 42 + len - W) > Math.max(0, 42 + len - X(mx));
    label(X(mx), Z((joist.b[1] + joist.b[3]) / 2), X(mx) + (left ? -40 : 40), Z(joist.b[1]) + (detail ? (left ? 90 : 70) : 34), text, left ? 'end' : 'start');
  }
  const heel = of(ROLE.heelBlock).sort((p, q) => p.b[0] - q.b[0])[0];
  if (heel && detail && f.cold) label(X((heel.b[0] + heel.b[2]) / 2), Z((heel.b[1] + heel.b[3]) / 2), X(heel.b[0]) - 40, Z(heel.b[1]) + 38, f.cold.post ? tv('Stub post (kortling) {sec}, gussets: foot +{h}', { sec: sec(f.cold.post.section), h: f.cold.foot }) : tv('Heel block (fotklack) 45 × {h}: raised foot', { h: f.cold.foot }), 'end');
  const plate = cuts.filter((x) => x.d.hardware?.id === 'nail_plate_300').map((x) => ({ x, b: box(x) })).sort((p, q) => p.b[0] - q.b[0])[0];
  if (plate && detail && !f.cold?.post) label(X(plate.b[0]), Z(plate.b[1]), X(plate.b[0]) - 20, Z(plate.b[1]) + 70, t('Nailing plates on both faces at the heel'), 'end');
  if (!detail || !r || !r2) return;
  // the span between the rafter feet and the height of the ridge above the floor, the pitch
  const zf = L.floor ? L.floor.z + L.floor.depth : r.b[1], ya = Z(zFromOf(L, f)) + 26;
  out.push(`<line x1="${X(r.b[0]).toFixed(1)}" y1="${ya}" x2="${X(r2.b[2]).toFixed(1)}" y2="${ya}" stroke="#333" stroke-width="0.6"/><line x1="${X(r.b[0]).toFixed(1)}" y1="${ya - 4}" x2="${X(r.b[0]).toFixed(1)}" y2="${ya + 4}" stroke="#333"/><line x1="${X(r2.b[2]).toFixed(1)}" y1="${ya - 4}" x2="${X(r2.b[2]).toFixed(1)}" y2="${ya + 4}" stroke="#333"/>`);
  out.push(`<text x="${((X(r.b[0]) + X(r2.b[2])) / 2).toFixed(1)}" y="${ya - 3}" text-anchor="middle" font-size="10">${Math.round(r2.b[2] - r.b[0])}</text>`);
  // the pitch from the longest edge of the rafter in the cut
  const edges = r.x.poly.map((p, i) => [p, r.x.poly[(i + 1) % r.x.poly.length]]).sort(([a, b], [c, d]) => Math.hypot(d[0] - c[0], d[1] - c[1]) - Math.hypot(b[0] - a[0], b[1] - a[1]))[0];
  const pitch = Math.round((Math.atan2(Math.abs(edges[1][1] - edges[0][1]), Math.abs(edges[1][0] - edges[0][0])) * 180) / Math.PI);
  out.push(`<text x="${(X(r.b[0]) + 70).toFixed(1)}" y="${(Z(r.b[1]) - 30).toFixed(1)}" font-size="10">${esc(tv('pitch {p}°', { p: pitch }))}</text>`);
  if (f.collar && f.collar.ceil) out.push(`<text x="${X((r.b[0] + r2.b[2]) / 2).toFixed(1)}" y="${(Z(zf + f.collar.ceil) + 14).toFixed(1)}" text-anchor="middle" font-size="10">${esc(tv('ceiling {c} mm above the floor', { c: f.collar.ceil }))}</text>`);
  else if (f.collar && f.cold) out.push(`<text x="${X((r.b[0] + r2.b[2]) / 2).toFixed(1)}" y="${(Z(f.cold.z + f.collar.above) - 22).toFixed(1)}" text-anchor="middle" font-size="10">${esc(tv('collar ties {c} mm above the ceiling joists', { c: f.collar.above }))}</text>`);
}
