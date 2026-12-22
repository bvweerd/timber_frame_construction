// Site plan (*situationsplan*), the roof framing plan seen from above, and the build-up details (layers with their
// thicknesses). SVG strings with data-s (px per mm) for the sheets.
import { viewFrame, project, bbox, esc } from './project2d.js';
import { resolveLayers } from '../core/buildups.js';
import { ROLE, POSTS } from '../core/roles.js';

/** What the roof framing plan shows: trusses, rafters, beams, posts (and their pads), collars, the dormer framing. */
const ROOF_PLAN = new Set([ROLE.rafter, ROLE.tie, ROLE.collar, ROLE.ridgeBeam, ROLE.purlin, ROLE.ridgePost, ROLE.purlinPost,
  ROLE.postStud, ROLE.postPad, ROLE.trussTopChord, ROLE.trussBottomChord, ROLE.trussWeb, ROLE.trussHeelPost,
  ROLE.trussHeelDiagonal, ROLE.gableTrussStud, ROLE.gusset, ROLE.dormerRafter, ROLE.shortRafter, ROLE.upperHeader,
  ROLE.cheekStud, ROLE.dormerFloorHeader]);

const DEFAULT_PLOT = { width: 25000, depth: 32000, x: 0, y: 0 };

/** A dimension line between two plan points with its length, offset to the left of a→b. */
function dim(out, a, b, P, label) {
  const [x1, y1] = P(a), [x2, y2] = P(b), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI, up = ang > 90 || ang < -90 ? ang + 180 : ang;
  out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#333" stroke-width="0.6"/>${[[x1, y1], [x2, y2]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8" fill="#333"/>`).join('')}`
    + `<text transform="translate(${mx.toFixed(1)},${my.toFixed(1)}) rotate(${up.toFixed(1)})" y="-3" text-anchor="middle" font-size="10">${label}</text>`);
}

/**
 * Site plan: the plot (from project.site.plot, else an assumed one), the house outline, the roof dashed, the distances
 * from the walls to the boundaries and a north arrow. @param {any} model @param {any} project
 * @param {(s: string) => string} [t] @param {{ s?: number }} [o]
 */
export function sitePlan(model, project, t = (x) => x, { s = 0.02 } = {}) {
  const L = model.layout;
  if (!L?.outline?.length) return '';
  const plot = { ...DEFAULT_PLOT, ...(project.site?.plot ?? {}) }, assumed = !project.site?.plot;
  const [hx0, hy0, hx1, hy1] = bbox([L.outline]);
  const cx = (hx0 + hx1) / 2 + plot.x, cy = (hy0 + hy1) / 2 + plot.y;
  const px0 = cx - plot.width / 2, px1 = cx + plot.width / 2, py0 = cy - plot.depth / 2, py1 = cy + plot.depth / 2;
  const pad = 90, W = plot.width * s + 2 * pad + 60, H = plot.depth * s + 2 * pad + 40;
  const X = (x) => pad + (x - px0) * s, Y = (y) => pad + 20 + (py1 - y) * s, P = (p) => [Number(X(p[0]).toFixed(1)), Number(Y(p[1]).toFixed(1))];
  const pts = (poly) => poly.map((p) => P(p).join(',')).join(' ');
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="site-plan" data-s="${s}" font-family="sans-serif" font-size="11">`];
  out.push(`<text x="12" y="18" font-size="14" font-weight="bold">${esc(t('Site plan'))}</text>`);
  out.push(`<polygon points="${pts([[px0, py0], [px1, py0], [px1, py1], [px0, py1]])}" fill="#f4f8ef" stroke="#2e6b2e" stroke-width="1.6" stroke-dasharray="16 4 3 4"/>`);
  for (const r of L.roofRects ?? []) out.push(`<polygon points="${pts([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]])}" fill="none" stroke="#777" stroke-dasharray="6 4"/>`);
  out.push(`<polygon points="${pts(L.outline)}" fill="#bdbdbd" stroke="#222" stroke-width="1.2"/>`);
  for (const r of L.roofRects ?? []) out.push(`<line x1="${P(r.ridge[0])[0]}" y1="${P(r.ridge[0])[1]}" x2="${P(r.ridge[1])[0]}" y2="${P(r.ridge[1])[1]}" stroke="#555" stroke-dasharray="10 3 2 3"/>`);
  // distances from the outside of the walls to the boundary, in the middle of each side
  const mx = (hx0 + hx1) / 2, my = (hy0 + hy1) / 2, m = (x) => `${(x / 1000).toFixed(1)} m`;
  dim(out, [mx, hy0], [mx, py0], P, m(hy0 - py0)); dim(out, [mx, py1], [mx, hy1], P, m(py1 - hy1));
  const yd = my - (hy1 - hy0) / 4;
  dim(out, [px0, yd], [hx0, yd], P, m(hx0 - px0)); dim(out, [hx1, yd], [px1, yd], P, m(px1 - hx1));
  dim(out, [px0, py0 - 1500], [px1, py0 - 1500], P, m(plot.width)); dim(out, [px1 + 1500, py0], [px1 + 1500, py1], P, m(plot.depth));
  // north arrow
  const a = ((project.site?.north ?? 0) * Math.PI) / 180, nx = W - 50, ny = 60;
  out.push(`<g transform="translate(${nx},${ny}) rotate(${(a * 180) / Math.PI})"><circle r="18" fill="none" stroke="#333"/><polygon points="0,-16 6,8 0,3 -6,8" fill="#333"/><text y="-22" text-anchor="middle" font-size="11" font-weight="bold">N</text></g>`);
  const note = assumed ? t('Plot boundary assumed (25 × 32 m around the house) – enter the real plot before applying for a permit.') : t('Plot boundary from the site settings.');
  out.push(`<text x="12" y="${H - 22}" font-size="10">${esc(note)}</text><text x="12" y="${H - 8}" font-size="10">${esc(t('Distances from the outside of the wall frames to the boundary. 4.5 m is common in a detailed plan (detaljplan) – check the plan for the plot.'))}</text>`);
  out.push('</svg>');
  return out.join('');
}

/**
 * Roof framing plan: the trusses or rafters, ridge beam and posts seen from above over the outline of the walls.
 * @param {any} model @param {(s: string) => string} [t] @param {{ s?: number }} [o]
 */
export function roofFramingPlan(model, t = (x) => x, { s = 0.05, floor = false } = {}) {
  const L = model.layout, F = viewFrame('top');
  // floor: true the crawl space, 'storey' the intermediate floor under an upper storey
  const roofish = floor === 'storey' ? (d) => !d.hardware && String(d.origin ?? '').startsWith('rule:storey') : floor ? (d) => !d.hardware && (String(d.origin ?? '').startsWith('rule:crawl') || d.role === ROLE.pier || d.role === ROLE.foundationWall) : (d) => ROOF_PLAN.has(d.role) && !d.hardware;
  const items = [...model.parts, ...(model.shapes ?? [])].filter(roofish).map((d) => ({ d, ...project(d, F) })).filter((x) => x.poly.length).sort((a, b) => a.mid - b.mid);
  if (!items.length || !L?.outline) return '';
  const [x0, y0, x1, y1] = bbox([...items.map((x) => x.poly), L.outline]);
  // the roof: what the members are (labels; the posts as a legend right of the plan)
  const frame = floor ? [] : (L.roofFrame ?? []);
  const sec = (x) => String(x).replace('x', ' × '), tv = (k, v) => t(k, v).replace(/\{(\w+)\}/g, (m, n) => (v[n] ?? m));
  const legend = frame.flatMap((f) => (f.posts ?? []).map((p) => tv('{no} · wall {wall} · {what}', { no: p.no, wall: p.wall, what: p.post ? tv('limträ {post} on {n} × {stud}', { post: sec(p.post), n: p.studs, stud: sec(p.stud) }) : tv('{n} × {stud} under the beam', { n: p.studs, stud: sec(p.stud) }) })));
  // position numbers: one per kind of member (name and section), a rafter doubled beside an opening is a trimmer
  const near = (x) => items.some((y) => y !== x && y.d.role === x.d.role && Math.hypot(y.d.mid[0] - x.d.mid[0], y.d.mid[1] - x.d.mid[1]) < 80 && Math.abs(y.d.mid[2] - x.d.mid[2]) < 80);
  const kindOf = (x) => (x.d.role === ROLE.rafter && near(x) ? t('Trimmer (doubled rafter)') : t(x.d.name));
  const positions = [];
  if (!floor && (L.roofFrame ?? []).some((f) => ['ridge_beam', 'rafter_tie'].includes(f.kind))) for (const x of items.filter((y) => !POSTS.has(y.d.role))) {
    const key = `${kindOf(x)}|${x.d.section ?? ''}`;
    let q = positions.find((y) => y.key === key);
    if (!q) positions.push((q = { key, name: kindOf(x), section: x.d.section, of: [] }));
    q.of.push(x);
  }
  positions.forEach((q, i) => { q.no = i + 1; });
  const posLines = positions.map((q) => `${q.no}  ${q.name}${q.section ? ` ${sec(q.section)}` : ''} (${q.of.length})`);
  const lw = legend.length || posLines.length ? Math.max(...[...legend, ...posLines].map((l) => l.length)) * 5.2 + 30 : 0;
  // the rafter spacing runs down the right side when the ridge runs along y: the legend right of it
  const sideDims = !floor && !!L.roofRects?.[0] && Math.abs(L.roofRects[0].ridge[1][0] - L.roofRects[0].ridge[0][0]) <= 1, lgx = sideDims ? 75 : 40;
  const pad = 50, W = (x1 - x0) * s + 2 * pad + lw + (legend.length || posLines.length ? lgx - 40 : 0), wrapAt = Math.floor((W - 24) / 5.4);
  const ridgeBeam = frame.some((f) => f.kind === 'ridge_beam'), tie = frame.some((f) => f.kind === 'rafter_tie');
  const noteText = !floor && tie && frame.some((f) => f.collar) ? t('Seen from above; spacing in mm between the rafters. Each rafter pair stands on a floor joist (its tie); a collar tie (hanbjälke) beside each pair under the ridge.') : !floor && ridgeBeam && frame.some((f) => f.purlins) ? t('Seen from above; spacing in mm between the rafters; spans of the ridge beam and the purlins in mm, joints over the posts. Sized by calculation (Structure tab).') : t(floor === 'storey' ? 'Seen from above, without the boards; spacing in mm between the joists. Stairs opening: växlar in joist hangers.' : floor ? 'Seen from above, without the floor boards; spacing in mm between the joists. Glulam beams on concrete piers, sill on the foundation wall.' : tie ? 'Seen from above; spacing in mm between the rafters. Each rafter pair stands on a floor joist (its tie).' : frame.some((f) => f.site) ? 'Seen from above; spacing in mm between the trusses. Site-built trusses: members, gussets and nails on the truss drawing.' : ridgeBeam ? 'Seen from above; spacing in mm between the rafters; spans of the ridge beam in mm, joints over the posts. Sized by calculation (Structure tab).' : 'Seen from above; spacing in mm between the trusses. Trusses are designed and delivered by the truss maker.');
  const note = noteText.split(' ').reduce((ls, w) => { const l = ls[ls.length - 1]; if ((l + ' ' + w).length > wrapAt) ls.push(w); else ls[ls.length - 1] = l ? `${l} ${w}` : w; return ls; }, ['']);
  const H = (y1 - y0) * s + 2 * pad + 30 + (note.length - 1) * 13;
  const X = (x) => pad + (x - x0) * s, Y = (y) => pad + 20 + (y1 - y) * s, P = (p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="roof-plan" data-s="${s}" font-family="sans-serif" font-size="11">`];
  out.push(`<text x="12" y="18" font-size="14" font-weight="bold">${esc(t(floor === 'storey' ? 'Floor framing plan (upper storey)' : floor ? 'Floor framing plan (crawl space)' : 'Roof framing plan'))}</text>`);
  out.push(`<polygon points="${L.outline.map(P).join(' ')}" fill="#f3f3f3" stroke="#555" stroke-width="1.5"/>`);
  for (const x of items) out.push(`<polygon points="${x.poly.map(P).join(' ')}" fill="${x.d.colour ?? model.cat.colour(x.d.group)}" stroke="#5b4a2e" stroke-width="0.4"/>`);
  // spacing: positions of the bottom chords / rafters along the ridge from the first one
  const chords = items.filter((x) => (floor ? [ROLE.joist] : [ROLE.trussBottomChord, ROLE.rafter]).includes(x.d.role));
  const span = (x) => { const [a, b, c, d] = bbox([x.poly]); return c - a > d - b ? 1 : 0; };   // the joists run along their longer side
  const along = floor === 'storey' ? (chords.length ? span(chords[0]) : 0) : floor ? (L.slab?.frame === 'y' ? 0 : 1) : (L.roofRects?.[0] && Math.abs(L.roofRects[0].ridge[1][0] - L.roofRects[0].ridge[0][0]) > 1) ? 0 : 1;
  const pos = [...new Set(chords.map((x) => Math.round(x.poly.reduce((a, p) => a + p[along], 0) / x.poly.length)))].sort((a, b) => a - b);
  if (pos.length > 1) {
    const yy = along === 0 ? Y(y0) + 26 : null, xx = along === 1 ? X(x1) + 26 : null;
    pos.forEach((p, i) => {
      const label = i ? p - pos[i - 1] : '';
      if (along === 0) out.push(`<line x1="${X(p)}" y1="${yy - 4}" x2="${X(p)}" y2="${yy + 4}" stroke="#333"/>${label ? `<text x="${(X(p) + X(pos[i - 1])) / 2}" y="${yy - 4}" text-anchor="middle" font-size="9">${label}</text>` : ''}`);
      else out.push(`<line x1="${xx - 4}" y1="${Y(p)}" x2="${xx + 4}" y2="${Y(p)}" stroke="#333"/>${label ? `<text x="${xx + 6}" y="${(Y(p) + Y(pos[i - 1])) / 2 + 3}" font-size="9">${label}</text>` : ''}`);
    });
    if (along === 0) out.push(`<line x1="${X(pos[0])}" y1="${yy}" x2="${X(pos[pos.length - 1])}" y2="${yy}" stroke="#333" stroke-width="0.6"/>`);
    else out.push(`<line x1="${xx}" y1="${Y(pos[0])}" x2="${xx}" y2="${Y(pos[pos.length - 1])}" stroke="#333" stroke-width="0.6"/>`);
  }
  const tag = (x, y, text, anchor = 'middle') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" font-size="10" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(text)}</text>`;
  for (const f of frame) {
    const rect = L.roofRects?.[f.strip - 1], members = f.site ? tv('Site-built trusses c/c {s}, chords {sec}, webs {web}', { s: f.spacing, sec: sec(f.chord), web: sec(f.web) }) : f.kind === 'trusses' ? tv('Trusses (takstolar) c/c {s}', { s: f.spacing }) : tv('Rafters {sec} {cls} c/c {s}', { sec: sec(f.rafter), cls: f.cls ?? 'C24', s: f.spacing });
    // the rafters: their name between the ridge and the eaves (with purlins between the ridge and the purlin)
    if (rect) {
      const [[ax, ay], [bx, by]] = rect.ridge, along = Math.abs(bx - ax) > Math.abs(by - ay), k = f.purlins ? 3 / 8 : 1 / 4;
      out.push(tag(X((ax + bx) / 2) + (along ? 0 : f.purlins ? (rect.x1 - rect.x0) * k * s : -14), Y((ay + by) / 2) + (along ? -(rect.y1 - rect.y0) * k * s : 0), members));
    }
    if (!f.beam) continue;
    // the ridge beam and the purlins: name, spans along the beam, ticks at the supports (joints over the inner posts)
    const off = 12;
    for (const [bm, label] of [[f.beam, tv('Ridge beam limträ {sec} {cls}', { sec: sec(f.beam.section), cls: f.beam.cls })], ...(f.purlins ?? []).map((q) => [q, tv('Purlin {letter} limträ {sec} {cls}', { letter: q.letter, sec: sec(q.section), cls: q.cls })])]) {
      const [[ax, ay], [bx, by]] = bm.line, along = Math.abs(bx - ax) > Math.abs(by - ay);
      // a beam that runs up the drawing: its name along it, left of the line (clear of the beams beside it)
      if (along) out.push(tag(X((ax + bx) / 2), Y((ay + by) / 2) - 9, label));
      else { const tx = X((ax + bx) / 2) - 6, ty = (Y(bm.sup[0][1]) + Y(bm.sup[1][1])) / 2; out.push(`<g transform="rotate(-90 ${tx.toFixed(1)} ${ty.toFixed(1)})">${tag(tx, ty, label)}</g>`); }
      bm.sup.forEach(([x, y], i) => {
        out.push(along ? `<line x1="${X(x)}" y1="${Y(y) + off - 3}" x2="${X(x)}" y2="${Y(y) + off + 3}" stroke="#333"/>` : `<line x1="${X(x) + off - 3}" y1="${Y(y)}" x2="${X(x) + off + 3}" y2="${Y(y)}" stroke="#333"/>`);
        if (i) { const [px, py] = bm.sup[i - 1]; out.push(tag(along ? (X(x) + X(px)) / 2 : X(x) + off + 4, along ? Y(y) + off + 11 : (Y(y) + Y(py)) / 2 + 3, `${bm.spans[i - 1]}`, along ? 'middle' : 'start')); }
      });
      out.push(along ? `<line x1="${X(bm.sup[0][0])}" y1="${Y(bm.sup[0][1]) + off}" x2="${X(bm.sup.at(-1)[0])}" y2="${Y(bm.sup.at(-1)[1]) + off}" stroke="#333" stroke-width="0.6"/>` : `<line x1="${X(bm.sup[0][0]) + off}" y1="${Y(bm.sup[0][1])}" x2="${X(bm.sup.at(-1)[0]) + off}" y2="${Y(bm.sup.at(-1)[1])}" stroke="#333" stroke-width="0.6"/>`);
    }
    const [[ax, ay], [bx, by]] = f.beam.line, along = Math.abs(bx - ax) > Math.abs(by - ay);
    for (const p of f.posts) {
      const cx = X(p.at[0]) + (along ? 0 : -16), cy = Y(p.at[1]) + (along ? -22 : 0);
      out.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7" fill="#fff" stroke="#333"/><text x="${cx.toFixed(1)}" y="${(cy + 3.5).toFixed(1)}" text-anchor="middle" font-size="9">${esc(p.no)}</text>`);
    }
  }
  // the position numbers: a circle on one member of each kind (the one nearest the middle of its kind), the legend
  for (const q of positions) {
    const c = (x) => [x.poly.reduce((a, p) => a + p[0], 0) / x.poly.length, x.poly.reduce((a, p) => a + p[1], 0) / x.poly.length];
    const m = q.of.map(c).reduce((a, p) => [a[0] + p[0] / q.of.length, a[1] + p[1] / q.of.length], [0, 0]);
    // many alike (rafters, collars): the one a third along, clear of the name in the middle; else the middle one
    const at = q.of.length > 4 ? q.of.map(c).sort((a, b) => a[0] - b[0] || a[1] - b[1])[Math.floor(q.of.length / 3)] : q.of.map(c).sort((a, b) => Math.hypot(a[0] - m[0], a[1] - m[1]) - Math.hypot(b[0] - m[0], b[1] - m[1]))[0];
    out.push(`<circle cx="${X(at[0]).toFixed(1)}" cy="${Y(at[1]).toFixed(1)}" r="6.5" fill="#fff" stroke="#c0392b" stroke-width="0.9"/><text x="${X(at[0]).toFixed(1)}" y="${(Y(at[1]) + 3.3).toFixed(1)}" text-anchor="middle" font-size="9" fill="#c0392b">${q.no}</text>`);
  }
  let ly0 = Y(y1) + 10;
  if (posLines.length) {
    const lx = X(x1) + lgx;
    out.push(`<text x="${lx.toFixed(1)}" y="${ly0.toFixed(1)}" font-size="10" font-weight="bold">${esc(t('Positions (number of pieces)'))}</text>`);
    posLines.forEach((l, i) => out.push(`<text x="${lx.toFixed(1)}" y="${(ly0 + 13 * (i + 1)).toFixed(1)}" font-size="10">${esc(l)}</text>`));
    ly0 += 13 * (posLines.length + 2);
  }
  if (legend.length) {
    const lx = X(x1) + lgx, ly = ly0;
    out.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="10" font-weight="bold">${esc(frame.some((f) => f.purlins) ? t('Posts of the ridge beam and the purlins') : t('Posts of the ridge beam'))}</text>`);
    legend.forEach((l, i) => out.push(`<text x="${lx.toFixed(1)}" y="${(ly + 13 * (i + 1)).toFixed(1)}" font-size="10">${esc(l)}</text>`));
  }
  note.forEach((l, i) => out.push(`<text x="12" y="${H - 8 - 13 * (note.length - 1 - i)}" font-size="10">${esc(l)}</text>`));
  out.push('</svg>');
  return out.join('');
}

/**
 * Foundation plan of a slab on ground: the outline with the thickened edge in its edge elements, the thickened strips
 * under load-bearing interior walls and the pads under posts (sized by calculation), the anchor bolts and the main
 * dimensions. @param {any} model @param {(s: string) => string} [t] @param {{ s?: number }} [o]
 */
export function slabPlan(model, t = (x) => x, { s = 0.05 } = {}) {
  const L = model.layout, F = L?.slab;
  if (!L?.outline?.length || !F || F.kind === 'crawl' || !F.edge) return '';
  const tv = (k, v) => t(k, v).replace(/\{(\w+)\}/g, (m, n) => (v[n] ?? m));
  const [x0, y0, x1, y1] = bbox([L.outline]), strips = F.strips ?? [], pads = F.pads ?? [];
  const legend = [
    tv('Thickened edge {w} × {d} in the edge elements', { w: F.edge[0], d: F.edge[1] }),
    tv('Strips and pads {d} deeper than the slab:', { d: F.thickening }),
    ...strips.map((x) => tv('strip under wall {wall}, {w} wide', { wall: x.wall, w: x.width })),
    ...pads.map((x, i) => tv('{no}: pad {w} × {w}, {post}', { no: `P${i + 1}`, w: x.size, post: x.post.replace(/ \(from the upper storey\)/, '') })),
    tv('Anchor bolts: {n}, ≤ 1200 c/c, 300 from the plate ends', { n: F.anchors?.length ?? 0 }),
  ];
  const lw = Math.max(...legend.map((l) => l.length)) * 5.4 + 20;
  const pad = 40, W = (x1 - x0) * s + 2 * pad + 50 + lw, H = Math.max((y1 - y0) * s, 13 * (legend.length + 1)) + 2 * pad + 60;
  const X = (x) => pad + (x - x0) * s, Y = (y) => pad + 20 + (y1 - y) * s, P = (p) => [Number(X(p[0]).toFixed(1)), Number(Y(p[1]).toFixed(1))];
  const pts = (poly) => poly.map((p) => P(p).join(',')).join(' ');
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="slab-plan" data-s="${s}" font-family="sans-serif" font-size="11">`];
  out.push(`<text x="12" y="18" font-size="14" font-weight="bold">${esc(t('Foundation plan (slab on ground)'))}</text>`);
  out.push(`<defs><clipPath id="slab-in"><polygon points="${pts(L.outline)}"/></clipPath><pattern id="slab-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#666" stroke-width="0.8"/></pattern></defs>`);
  out.push(`<polygon points="${pts(L.outline)}" fill="#e6e6e3" stroke="none"/>`);
  // the thickened edge: the outline stroked twice its width, clipped to the inside
  out.push(`<polygon points="${pts(L.outline)}" fill="none" stroke="#b9b9b4" stroke-width="${(2 * F.edge[0] * s).toFixed(1)}" clip-path="url(#slab-in)"/>`);
  for (const x of strips) {
    const u = [x.b[0] - x.a[0], x.b[1] - x.a[1]], l = Math.hypot(...u), n = [-u[1] / l * x.width / 2, u[0] / l * x.width / 2];
    out.push(`<polygon points="${pts([[x.a[0] - n[0], x.a[1] - n[1]], [x.b[0] - n[0], x.b[1] - n[1]], [x.b[0] + n[0], x.b[1] + n[1]], [x.a[0] + n[0], x.a[1] + n[1]]])}" fill="url(#slab-hatch)" stroke="#444" stroke-width="0.8" stroke-dasharray="5 3"/>`);
    const m = P([(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2]);
    out.push(`<text x="${m[0]}" y="${m[1] - x.width * s / 2 - 4}" text-anchor="middle" font-size="10" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(x.wall)}: ${x.width}</text>`);
  }
  pads.forEach((x, i) => {
    const k = x.size / 2, c = x.at;
    out.push(`<polygon points="${pts([[c[0] - k, c[1] - k], [c[0] + k, c[1] - k], [c[0] + k, c[1] + k], [c[0] - k, c[1] + k]])}" fill="url(#slab-hatch)" stroke="#444" stroke-width="0.8" stroke-dasharray="5 3"/>`);
    const [cx, cy] = P(c);
    out.push(`<circle cx="${cx}" cy="${cy}" r="8" fill="#fff" stroke="#333"/><text x="${cx}" y="${cy + 3.5}" text-anchor="middle" font-size="9">P${i + 1}</text>`);
  });
  for (const a of F.anchors ?? []) { const [ax, ay] = P(a); out.push(`<circle cx="${ax}" cy="${ay}" r="2.2" fill="#222"/>`); }
  out.push(`<polygon points="${pts(L.outline)}" fill="none" stroke="#222" stroke-width="1.4"/>`);
  dim(out, [x0, y0 - 800], [x1, y0 - 800], P, `${Math.round(x1 - x0)}`);
  dim(out, [x1 + 800, y0], [x1 + 800, y1], P, `${Math.round(y1 - y0)}`);
  const lx = X(x1) + 90, ly = Y(y1) + 10;
  out.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="10" font-weight="bold">${esc(t('Foundation'))}</text>`);
  legend.forEach((l, i) => out.push(`<text x="${lx.toFixed(1)}" y="${(ly + 13 * (i + 1)).toFixed(1)}" font-size="10">${esc(l)}</text>`));
  out.push(`<text x="12" y="${H - 8}" font-size="10">${esc(t('Seen from above; outside of the wall frames. Strips and pads sized by calculation (Structure tab); the engineer decides the reinforcement.'))}</text>`);
  out.push('</svg>');
  return out.join('');
}

const LAYER_FILL = { cladding: '#c8b48c', cavity: '#ffffff', sheet: '#e9e4da', frame: '#f3d36b', membrane: '#3a6fb0', insulation: '#f3d36b', concrete: '#c9c9c9', eps: '#eef3fa', stone: '#d8d0c4', loose: '#f3d36b' };

/** Name of a build-up layer as a builder says it. */
function layerName(l) {
  if (l.kind === 'cladding') return `cladding ${l.board.replace('x', ' × ')}`;
  if (l.kind === 'cavity') return `battens ${l.battens.replace('x', ' × ')}${l.ventilated ? ', ventilated cavity' : ''}`;
  if (l.kind === 'frame') return `studs ${l.stud.replace('x', ' × ')} c/c ${l.spacing}${l.insulation ? ` + ${l.insulation.replace(/_/g, ' ')}` : ''} (${l.role})`;
  if (l.kind === 'membrane') return `${l.material.replace(/_/g, ' ')} (ångspärr)`;
  return `${(l.material ?? l.kind).replace(/_/g, ' ')}`;
}

/**
 * Layers of the ceiling and the floor to the ground (a slab, or a timber floor over a crawl space), as lists
 * [{ name, t, fill }] from the rules. @param {any} rules @param {any} [foundation] layout.slab of the model
 */
export function horizontalBuildUps(rules, foundation, frame) {
  const C = rules.framing.house_roof.ceiling, S = rules.framing.house.slab, site = frame?.find((f) => f.site);
  const ch = site?.chord ?? rules.framing.house_roof.truss.bottom_chord, sp = site?.spacing ?? rules.framing.roof.truss_spacing_mm;
  return {
    ceiling: [
      { name: `loose-fill mineral wool (${site ? 'site-built trusses' : 'trusses'} ${ch.replace('x', ' × ')} c/c ${sp})`, t: C.insulation_mm, fill: LAYER_FILL.loose },
      { name: 'vapour barrier PE (ångspärr)', t: 0.2, fill: LAYER_FILL.membrane },
      { name: `ceiling battens ${C.batten.replace('x', ' × ')} c/c ${C.batten_spacing_mm} (glespanel)`, t: Number(C.batten.split('x')[0]), fill: LAYER_FILL.cavity },
      { name: 'plasterboard', t: 13, fill: LAYER_FILL.sheet },
    ],
    slab: foundation?.kind === 'crawl' ? crawlFloor(rules.framing.house.crawl, foundation) : [
      { name: 'floor finish (by the owner)', t: 15, fill: '#ffffff' },
      { name: 'concrete, reinforced', t: S.concrete_mm, fill: LAYER_FILL.concrete },
      { name: 'EPS S100', t: S.eps_mm, fill: LAYER_FILL.eps },
      { name: 'crushed stone (makadam), compacted', t: 150, fill: LAYER_FILL.stone },
    ],
  };
}

/** Floor over a crawl space, top down to the ground. */
function crawlFloor(C, f) {
  const clear = C.floor_above_ground_mm - C.floor_board - f.joistDepth - C.wind_barrier - C.ground_eps_mm;
  return [
    { name: 'floor finish (by the owner)', t: 15, fill: '#ffffff' },
    { name: 'floor chipboard, glued and screwed', t: C.floor_board, fill: LAYER_FILL.sheet },
    { name: `joists 45 × ${f.joistDepth} c/c ${C.joist_spacing_mm} + mineral wool`, t: f.joistDepth, fill: LAYER_FILL.insulation },
    { name: 'wind barrier board (asfaboard)', t: C.wind_barrier, fill: '#8a7356' },
    { name: 'ventilated crawl space', t: Math.round(clear), fill: LAYER_FILL.cavity },
    { name: 'EPS on a moisture barrier, on the ground', t: C.ground_eps_mm, fill: LAYER_FILL.eps },
  ];
}

/**
 * A build-up detail: the layers drawn to scale with their thickness and name. Walls are drawn as a horizontal section
 * (outside left), ceilings and floors as a vertical one (top first). @param {string} title
 * @param {{ name: string, t: number, fill: string }[] | any} layers a list, or a build-up from rules/buildups.yaml
 * @param {{ s?: number, vertical?: boolean }} [o]
 */
export function buildUpDrawing(title, layers, { vertical = false } = {}) {
  // 1 px = 0.2 mm on paper at the intended scale (walls 1:5, ceilings and floors 1:10): 11 px text is 2.2 mm high
  const s = vertical ? 0.5 : 1;
  const list = Array.isArray(layers) ? layers : resolveLayers(layers).map((l) => ({ name: layerName(l), t: l.t, fill: LAYER_FILL[l.kind] ?? '#eee' }));
  const T = list.reduce((a, l) => a + Math.max(l.t, 0), 0), lineH = 16, pad = 20;
  const label = (l) => `${l.t < 1 ? l.t : Math.round(l.t)} ${l.name}`;
  const textW = Math.max(...list.map((l) => label(l).length)) * 6.2;
  const out = [];
  if (!vertical) {
    const band = 160, strip = T * s, xt = pad + strip + 14;
    const W = xt + textW + pad, H = 46 + band + list.length * lineH + 20;
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H}" class="buildup" data-s="${s}" font-family="sans-serif" font-size="11">`);
    out.push(`<text x="4" y="16" font-size="13" font-weight="bold">${esc(title)}</text><text x="4" y="32">outside ← → inside · ${Math.round(T)} mm</text>`);
    let x = pad;
    // leaders: the outermost layer gets the lowest row, so no leader crosses another
    list.forEach((l, i) => {
      const w = Math.max(l.t * s, 1), cx = x + w / 2, ly = 46 + band + 14 + (list.length - 1 - i) * lineH;
      out.push(`<rect x="${x}" y="46" width="${w}" height="${band}" fill="${l.fill}" stroke="#333" stroke-width="0.5"/>`
        + `<polyline points="${cx},${46 + band} ${cx},${ly - 4} ${xt - 4},${ly - 4}" fill="none" stroke="#777" stroke-width="0.5"/><text x="${xt}" y="${ly}">${esc(label(l))}</text>`);
      x += w;
    });
    out.push('</svg>');
    return out.join('');
  }
  const W = pad + 160 + 14 + textW + pad, H = Math.max(T * s, list.length * lineH) + 2 * pad + 40;
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="buildup" data-s="${s}" font-family="sans-serif" font-size="11">`);
  out.push(`<text x="4" y="16" font-size="13" font-weight="bold">${esc(title)}</text>`);
  let y = 36, last = 0;
  for (const l of list) {
    const h = Math.max(l.t * s, 1), ly = Math.max(last + lineH, y + h / 2 + 4);
    last = ly;
    out.push(`<rect x="${pad}" y="${y}" width="160" height="${h}" fill="${l.fill}" stroke="#333" stroke-width="0.5"/><polyline points="${pad + 160},${y + h / 2} ${pad + 168},${ly - 4} ${pad + 172},${ly - 4}" fill="none" stroke="#777" stroke-width="0.5"/><text x="${pad + 174}" y="${ly}">${esc(label(l))}</text>`);
    y += h;
  }
  out.push('</svg>');
  return out.join('');
}
