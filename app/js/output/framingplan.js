// The roof framing plan seen from above. SVG string with data-s (px per mm) for the sheets.
import { viewFrame, project, bbox } from './project2d.js';
import { ROLE, POSTS } from '../core/roles.js';
import { colourOf } from '../core/model.js';
import { esc, sec, template } from './svgkit.js';

/** What the roof framing plan shows: trusses, rafters, beams, posts (and their pads), collars, the dormer framing. */
const ROOF_PLAN = new Set([ROLE.rafter, ROLE.tie, ROLE.collar, ROLE.ridgeBeam, ROLE.purlin, ROLE.ridgePost, ROLE.purlinPost,
  ROLE.postStud, ROLE.postPad, ROLE.trussTopChord, ROLE.trussBottomChord, ROLE.trussWeb, ROLE.trussWebBrace, ROLE.trussHeelPost,
  ROLE.trussHeelDiagonal, ROLE.gableTrussStud, ROLE.gusset, ROLE.dormerRafter, ROLE.shortRafter, ROLE.upperHeader,
  ROLE.cheekStud, ROLE.dormerFloorHeader, ROLE.hipJack, ROLE.hipRafter, ROLE.plateNoggin, ROLE.hatchNoggin, ROLE.hatchTrimmer, ROLE.chimneyNoggin]);


/** An end rafter of a roof strip: on a gable wall beside the first one on the joists, or against that of the next strip – not a trimmer. */
function atEnd(L, d) {
  const m = /^roof\/(\d+)\/rafter\/(-?\d+)/.exec(d.element ?? ''), r = m && L.roofRects?.[Number(m[1])];
  if (!r?.frame) return false;
  const k = Math.abs(r.ridge[1][0] - r.ridge[0][0]) > 1 ? 0 : 1, a = Number(m[2]);
  return a - r.frame[0][k] < 40 || r.frame[1][k] - a < 85;
}

/**
 * The members whose spacing the plan gives, a row for each direction (axis: 0 spread along x, 1 along y). The jack trusses
 * of a hip roof have rows of their own on the other side of the plan: they do not count with the trusses.
 * @returns {{ axis: number, jacks: boolean, pos: number[] }[]} at least two places in a row
 */
function spacingRows(items, floor, attic) {
  const roles = floor ? [ROLE.joist, ...(attic ? [ROLE.trussBottomChord] : [])] : [ROLE.trussBottomChord, ROLE.rafter, ROLE.hipJack];
  // a member runs along its longer side; its places are counted across it
  const list = items.filter((x) => roles.includes(x.d.role) && !String(x.d.element ?? '').startsWith('lean/')).map((x) => { const [a, b, c, d] = bbox([x.poly]), axis = c - a > d - b ? 1 : 0; return { axis, jacks: x.d.role === ROLE.hipJack, at: Math.round(axis ? (b + d) / 2 : (a + c) / 2) }; });
  return [false, true].flatMap((jacks) => [0, 1].map((axis) => ({ axis, jacks, pos: [...new Set(list.filter((x) => x.axis === axis && x.jacks === jacks).map((x) => x.at))].sort((a, b) => a - b) }))).filter((r) => r.pos.length > 1);
}

/** One row of spacings beside the plan; a figure that would touch the one before steps a level away from the row. */
function spacingRow({ axis, jacks, pos }, { X, Y, at }) {
  const px = pos.map((p) => (axis ? Y(p) : X(p))), out = [], ends = [-1e9, -1e9, -1e9];
  const ln = (a, b, c, d, w) => { const q = axis ? [b, a, d, c] : [a, b, c, d]; out.push(`<line x1="${q[0].toFixed(1)}" y1="${q[1].toFixed(1)}" x2="${q[2].toFixed(1)}" y2="${q[3].toFixed(1)}" stroke="#333" stroke-width="${w}"/>`); };
  ln(px[0], at, px[px.length - 1], at, 0.6);
  px.forEach((p, i) => {
    ln(p, at - 4, p, at + 4, 1);
    if (!i) return;
    const label = String(pos[i] - pos[i - 1]), mid = Math.abs((p + px[i - 1]) / 2 - px[0]), half = axis ? 5 : label.length * 2.6 + 1.5, k = Math.max(0, ends.findIndex((e) => mid - half >= e)), m = (p + px[i - 1]) / 2;
    ends[k] = mid + half;
    out.push(axis ? `<text x="${(jacks ? at - 6 - 22 * k : at + 6 + 22 * k).toFixed(1)}" y="${(m + 3).toFixed(1)}" font-size="9"${jacks ? ' text-anchor="end"' : ''}>${label}</text>` : `<text x="${m.toFixed(1)}" y="${(at - 5 - 9 * k).toFixed(1)}" text-anchor="middle" font-size="9">${label}</text>`);
  });
  return out;
}

/**
 * Roof framing plan: the trusses or rafters, ridge beam and posts seen from above over the outline of the walls.
 * @param {any} model @param {(s: string) => string} [t] @param {{ s?: number, floor?: boolean | string }} [o]
 */
export function roofFramingPlan(model, t = (x) => x, { s = 0.05, floor = false } = {}) {
  const L = model.layout, F = viewFrame('top');
  const attic = (L.roofFrame ?? []).some((f) => f.attic);         // attic trusses: their bottom chords are the joists
  // floor: true the crawl space, 'storey' the intermediate floor under an upper storey
  const roofish = floor === 'storey' ? (d) => !d.hardware && !String(d.element ?? '').startsWith('lean/') && (String(d.origin ?? '').startsWith('rule:storey') || (attic && d.role === ROLE.trussBottomChord)) : floor ? (d) => !d.hardware && (String(d.origin ?? '').startsWith('rule:crawl') || d.role === ROLE.pier || d.role === ROLE.foundationWall) : (d) => ((ROOF_PLAN.has(d.role) && !(d.role === ROLE.plateNoggin && d.origin !== 'rule:wall.topNoggin') && (d.role !== ROLE.postPad || d.name === 'Pad under a post')) || /^lean\/(ledger|plate)\//.test(d.element ?? '')) && !d.hardware;
  const items = [...model.parts, ...(model.shapes ?? [])].filter(roofish).map((d) => ({ d, ...project(d, F) })).filter((x) => x.poly.length).sort((a, b) => a.mid - b.mid);
  if (!items.length || !L?.outline) return '';
  const [x0, y0, x1, y1] = bbox([...items.map((x) => x.poly), L.outline]);
  // the roof: what the members are (labels; the posts as a legend right of the plan)
  const frame = floor ? [] : (L.roofFrame ?? []);
  const tv = (k, v) => template(t, k, v);
  const loft = !floor && L.loftHatch ? [...(L.loftFloor?.length ? [t('Blue dashed: the floor of the storage loft')] : []), t('Red with a cross: the loft hatch with its ladder'), ...(L.loftHatch.rails?.length ? [t('Green: the railing beside the hatch, open where one steps off the ladder')] : [])] : [];
  const legend = frame.flatMap((f) => (f.posts ?? []).map((p) => p.free ? tv('{no} · free-standing on the slab · limträ {post} on a post base', { no: p.no, post: sec(p.post) }) : tv('{no} · wall {wall} · {what}', { no: p.no, wall: p.wall, what: p.post ? tv('limträ {post} on {n} × {stud}', { post: sec(p.post), n: p.studs, stud: sec(p.stud) }) : tv('{n} × {stud} under the beam', { n: p.studs, stud: sec(p.stud) }) })));
  // position numbers: per kind of member, a rafter doubled beside an opening is a trimmer
  const near = (x) => !atEnd(L, x.d) && items.some((y) => y !== x && y.d.role === x.d.role && !atEnd(L, y.d) && Math.hypot(y.d.mid[0] - x.d.mid[0], y.d.mid[1] - x.d.mid[1]) < 80 && Math.abs(y.d.mid[2] - x.d.mid[2]) < 80);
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
  // a row of spacings down the right side (rafters with their ridge along y): the legend right of it
  const rows = spacingRows(items, floor, attic), sideDims = !floor && rows.some((r) => r.axis === 1 && !r.jacks), lgx = sideDims ? 100 : 40;
  const leans = floor ? [] : L.leans ?? [], lean = leans[0], leanRows = (k) => leans.filter((x) => x.axis === k).length, pad = 50, W = (x1 - x0) * s + 2 * pad + lw + (legend.length || posLines.length ? lgx - 40 : sideDims ? 30 : 0) + 24 * leanRows(1), wrapAt = Math.floor((W - 24) / 5.4);
  const noteText = `${noteOf(t, frame, floor, attic, L)}${lean ? ` ${t('Lean-to roof: its rafters from the wall plate (hammarband) on the rim of the floor to the ledger (bärlina) on the upper wall; their spacing in the outer row.')}` : ''}`;
  const note = [...loft, ...noteText.split(' ').reduce((ls, w) => { const l = ls[ls.length - 1]; if ((l + ' ' + w).length > wrapAt) ls.push(w); else ls[ls.length - 1] = l ? `${l} ${w}` : w; return ls; }, [''])];
  const H = (y1 - y0) * s + 2 * pad + 30 + (note.length - 1) * 13 + 22 * leanRows(0);
  const X = (x) => pad + (x - x0) * s, Y = (y) => pad + 20 + (y1 - y) * s, P = (p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="roof-plan" data-s="${s}" font-family="sans-serif" font-size="11">`];
  out.push(`<text x="12" y="18" font-size="14" font-weight="bold">${esc(t(floor === 'storey' ? 'Floor framing plan (upper storey)' : floor && L.slab?.basement ? 'Floor framing plan (over the basement)' : floor ? 'Floor framing plan (crawl space)' : 'Roof framing plan'))}</text>`);
  out.push(`<polygon points="${L.outline.map(P).join(' ')}" fill="#f3f3f3" stroke="#555" stroke-width="1.5"/>`);
  for (const x of items) out.push(`<polygon points="${x.poly.map(P).join(' ')}" fill="${colourOf(model, x.d)}" stroke="#5b4a2e" stroke-width="0.4"/>`);
  // the storage loft: its floor over the joists or bottom chords, and the hatch with the ladder
  if (!floor) {
    for (const p of L.loftFloor ?? []) out.push(`<polygon class="loft-floor" points="${p.map(P).join(' ')}" fill="#2e6da4" fill-opacity="0.13" stroke="#2e6da4" stroke-width="0.9" stroke-dasharray="6 3"/>`);
    if (L.stove) out.push(`<circle class="chimney" cx="${X(L.stove.at[0]).toFixed(1)}" cy="${Y(L.stove.at[1]).toFixed(1)}" r="${(L.stove.r * s).toFixed(1)}" fill="#fff" stroke="#8a4b2a" stroke-width="1.6"><title>${esc(t('chimney'))}</title></circle>`);
    const q = L.loftHatch?.hatch;
    if (q) out.push(`<polygon class="loft-hatch" points="${q.map(P).join(' ')}" fill="#fff" stroke="#c0392b" stroke-width="1.4"/><path d="M ${P(q[0])} L ${P(q[2])} M ${P(q[1])} L ${P(q[3])}" stroke="#c0392b" stroke-width="0.6"/>`, ...(L.loftHatch.rails ?? []).map(([a, b]) => `<path class="loft-railing" d="M ${P(a)} L ${P(b)}" stroke="#2e7d32" stroke-width="2.4"/>`));
  }
  // roof windows (roofwindow.js): the frame in the roof, dashed, with its name
  if (!floor) for (const w of L.roofWindows ?? []) {
    const c = w.poly.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
    out.push(`<polygon class="roof-window" points="${w.poly.map(P).join(' ')}" fill="#9fc4d8" fill-opacity="0.35" stroke="#2e6da4" stroke-width="1" stroke-dasharray="5 3"/>`, `<text x="${X(c[0]).toFixed(1)}" y="${(Y(c[1]) + 3).toFixed(1)}" text-anchor="middle" font-size="9" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(template(t, 'Roof window {id} {size}', { id: w.id, size: w.size }))}</text>`);
  }
  for (const r of rows) out.push(...spacingRow(r, { X, Y, at: [r.jacks ? Y(y1) - 24 : Y(y0) + 26, r.jacks ? X(x0) - 18 : X(x1) + 26][r.axis] }));
  const tag = (x, y, text, anchor = 'middle') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" font-size="10" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(text)}</text>`;
  for (const f of frame) {
    const rect = L.roofRects?.[f.strip - 1], members = f.site ? tv('Site-built trusses c/c {s}, chords {sec}, webs {web}', { s: `≤ ${f.spacing}`, sec: sec(f.chord), web: sec(f.web) }) : f.attic ? tv('Attic trusses (vindsstolar) c/c {s}', { s: `≤ ${f.spacing}` }) : f.kind === 'trusses' ? tv('Trusses (takstolar) c/c {s}', { s: `≤ ${f.spacing}` }) : tv('Rafters {sec} {cls} c/c {s}', { sec: sec(f.rafter), cls: f.cls, s: `≤ ${f.spacing}` });
    // the rafters: their name between the ridge and the eaves (with purlins between the ridge and the purlin)
    if (rect) {
      const [[ax, ay], [bx, by]] = rect.ridge, along = Math.abs(bx - ax) > Math.abs(by - ay), k = f.purlins ? 3 / 8 : 1 / 4;
      // towards the eaves: up the sheet from a ridge in the middle, into the roof from a ridge on its edge (a mono-pitch roof's high side)
      const dy = Y((rect.y0 + rect.y1) / 2) - Y((ay + by) / 2), up = Math.abs(dy) > 1 ? Math.sign(dy) : -1;
      // a ridge up the sheet: to the right of one in the middle, into the roof from one on its edge, clear of the spans of the purlins it then crosses
      const dx = X((rect.x0 + rect.x1) / 2) - X((ax + bx) / 2), side = Math.abs(dx) > 1 ? Math.sign(dx) : 1, edge = Math.abs(dx) > 1;
      out.push(tag(X((ax + bx) / 2) + (along ? 0 : f.purlins || edge ? side * (rect.x1 - rect.x0) * k * s : -14), Y((ay + by) / 2) + (along ? up * Math.abs(rect.y1 - rect.y0) * k * s : edge && f.purlins ? 16 : 0), members));
    }
    for (const l of f.hip ?? []) out.push(tag(X(l.at[0]), Y(l.at[1]), t(l.text)));
    if (f.knee?.section) out.push(...kneeLine(f, X, Y, tag, tv));
    if (!f.beam && !f.purlins) continue;
    // the ridge beam and the purlins: name, spans along the beam, ticks at the supports (joints over the inner posts)
    const off = 12;
    for (const [bm, label] of [...(f.beam ? [[f.beam, tv('Ridge beam limträ {sec} {cls}', { sec: sec(f.beam.section), cls: f.beam.cls })]] : []), ...(f.purlins ?? []).map((q) => [q, q.plies ? tv('Purlin {letter} {n} × {sec} {cls}, planks screwed together', { letter: q.letter, n: q.plies, sec: sec(q.section), cls: q.cls }) : tv('Purlin {letter} limträ {sec} {cls}', { letter: q.letter, sec: sec(q.section), cls: q.cls })])]) {
      const [[ax, ay], [bx, by]] = bm.line, along = Math.abs(bx - ax) > Math.abs(by - ay);
      // a beam that runs up the drawing: its name along it, left of the line (clear of the beams beside it)
      if (along) out.push(tag(X((ax + bx) / 2), Y((ay + by) / 2) - 9, label));
      else {
        // beside the first span with room for it, clear of the marks of the posts; else whole beside the beam
        const half = label.length * 2.6, spans = bm.sup.slice(1).map(([, y], i) => [Y(bm.sup[i][1]), Y(y)]), [y0, y1] = spans.find(([a, b]) => Math.abs(b - a) > 2 * half) ?? spans[0];
        const mid = (y0 + y1) / 2, lo = Math.min(Y(ay), Y(by)) + half, hi = Math.max(Y(ay), Y(by)) - half;
        const tx = X((ax + bx) / 2) - 6, ty = lo < hi ? Math.min(hi, Math.max(lo, mid)) : (lo + hi) / 2;
        out.push(`<g transform="rotate(-90 ${tx.toFixed(1)} ${ty.toFixed(1)})">${tag(tx, ty, label)}</g>`);
      }
      bm.sup.forEach(([x, y], i) => {
        out.push(along ? `<line x1="${X(x)}" y1="${Y(y) + off - 3}" x2="${X(x)}" y2="${Y(y) + off + 3}" stroke="#333"/>` : `<line x1="${X(x) + off - 3}" y1="${Y(y)}" x2="${X(x) + off + 3}" y2="${Y(y)}" stroke="#333"/>`);
        if (i) { const [px, py] = bm.sup[i - 1]; out.push(tag(along ? (X(x) + X(px)) / 2 : X(x) + off + 4, along ? Y(y) + off + 11 : (Y(y) + Y(py)) / 2 + 3, `${bm.spans[i - 1]}`, along ? 'middle' : 'start')); }
      });
      out.push(along ? `<line x1="${X(bm.sup[0][0])}" y1="${Y(bm.sup[0][1]) + off}" x2="${X(bm.sup.at(-1)[0])}" y2="${Y(bm.sup.at(-1)[1]) + off}" stroke="#333" stroke-width="0.6"/>` : `<line x1="${X(bm.sup[0][0]) + off}" y1="${Y(bm.sup[0][1])}" x2="${X(bm.sup.at(-1)[0]) + off}" y2="${Y(bm.sup.at(-1)[1])}" stroke="#333" stroke-width="0.6"/>`);
    }
    const [[ax, ay], [bx, by]] = (f.beam ?? f.purlins[0]).line, along = Math.abs(bx - ax) > Math.abs(by - ay);
    for (const p of f.posts) {
      const cx = X(p.at[0]) + (along ? 0 : -16), cy = Y(p.at[1]) + (along ? -22 : 0);
      out.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7" fill="#fff" stroke="#333"/><text x="${cx.toFixed(1)}" y="${(cy + 3.5).toFixed(1)}" text-anchor="middle" font-size="9">${esc(p.no)}</text>`);
    }
  }
  // each lean-to its own row of rafter spacings outside the plan (one per side: below for those along x, right for those along y)
  for (const x of leans) { const i = leans.filter((y) => y.axis === x.axis).indexOf(x); out.push(...leanStrip(x, X, Y, tag, tv, x.axis === 0 ? Y(y0) + 48 + 22 * i : X(x1) + 50 + 24 * i)); }
  // the position numbers: a circle on one member of each kind (the one nearest the middle of its kind), the legend
  for (const q of positions) {
    const c = (x) => [x.poly.reduce((a, p) => a + p[0], 0) / x.poly.length, x.poly.reduce((a, p) => a + p[1], 0) / x.poly.length];
    const m = q.of.map(c).reduce((a, p) => [a[0] + p[0] / q.of.length, a[1] + p[1] / q.of.length], [0, 0]);
    // many alike (rafters, collars): the one a third along, clear of the name in the middle; else the middle one
    const at = q.of.length > 4 ? q.of.map(c).sort((a, b) => a[0] - b[0] || a[1] - b[1])[Math.floor(q.of.length / 3)] : q.of.map(c).sort((a, b) => Math.hypot(a[0] - m[0], a[1] - m[1]) - Math.hypot(b[0] - m[0], b[1] - m[1]))[0];
    // off the railing beside the loft hatch
    for (const [p, r] of L.loftHatch?.rails ?? []) { const d = [at[0] - (p[0] + r[0]) / 2, at[1] - (p[1] + r[1]) / 2], l = Math.hypot(...d); if (l > 1 && l < 400) { at[0] += (d[0] / l) * 330; at[1] += (d[1] / l) * 330; } }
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
    out.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="10" font-weight="bold">${esc(frame.some((f) => f.mono) ? t('Posts of the purlins') : frame.some((f) => f.purlins) ? t('Posts of the ridge beam and the purlins') : t('Posts of the ridge beam'))}</text>`);
    legend.forEach((l, i) => out.push(`<text x="${lx.toFixed(1)}" y="${(ly + 13 * (i + 1)).toFixed(1)}" font-size="10">${esc(l)}</text>`));
  }
  note.forEach((l, i) => out.push(`<text x="12" y="${H - 8 - 13 * (note.length - 1 - i)}" font-size="10">${esc(l)}</text>`));
  out.push('</svg>');
  return out.join('');
}

/**
 * The lean-to roof in front of a set-back upper storey (layout.leans, leanto.js) as a strip of its own: its outline dashed,
 * the wall plate and the ledger named along their lines, the rafters named in the middle and their spacing in a row of
 * its own outside the plan (at `row`: a y in px when the rafters stand along x, else an x).
 */
function leanStrip(lean, X, Y, tag, tv, row) {
  const P = (p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`, mid = ([a, b], off = 0) => [0, 1].map((k) => (a[k] + b[k]) / 2 + lean.down[k] * off);
  const k = lean.axis, vertical = k === 1, out = [`<polygon class="lean-strip" points="${lean.poly.map(P).join(' ')}" fill="none" stroke="#7a4b1e" stroke-width="1.2" stroke-dasharray="8 4"/>`];
  const say = (at, text) => { const [x, y] = [X(at[0]), Y(at[1])]; out.push(vertical ? `<g transform="rotate(-90 ${x.toFixed(1)} ${y.toFixed(1)})">${tag(x, y + 3, text)}</g>` : tag(x, y + 3, text)); };
  const centre = [0, 1].map((j) => lean.poly.reduce((a, p) => a + p[j], 0) / 4);
  say(centre, tv('Lean-to roof: rafters {sec} {cls} c/c {s}, {p}°', { sec: sec(lean.rafter), cls: lean.cls, s: lean.spacing, p: lean.pitch }));
  say(mid(lean.ledger, 260), tv('Ledger (bärlina) {sec} on wall {wall}', { sec: sec(lean.ledgerSection), wall: lean.wall }));
  say(mid(lean.plate, -300), tv('Wall plate (hammarband) {sec} on wall {wall}', { sec: sec(lean.plateSection), wall: lean.eavesWall }));
  const pos = lean.rafters.map((a) => (k === 0 ? X(a) : Y(a))), ln = (a, b, c, d, w = 1) => `<line x1="${a.toFixed(1)}" y1="${b.toFixed(1)}" x2="${c.toFixed(1)}" y2="${d.toFixed(1)}" stroke="#7a4b1e" stroke-width="${w}"/>`;
  pos.forEach((p, i) => {
    out.push(vertical ? ln(row - 4, p, row + 4, p) : ln(p, row - 4, p, row + 4));
    if (i) { const v = String(Math.round(Math.abs(lean.rafters[i] - lean.rafters[i - 1]))); out.push(vertical ? `<text x="${(row + 6).toFixed(1)}" y="${((p + pos[i - 1]) / 2 + 3).toFixed(1)}" font-size="9" fill="#7a4b1e">${v}</text>` : `<text x="${((p + pos[i - 1]) / 2).toFixed(1)}" y="${(row - 4).toFixed(1)}" text-anchor="middle" font-size="9" fill="#7a4b1e">${v}</text>`); }
  });
  out.push(vertical ? ln(row, pos[0], row, pos.at(-1), 0.6) : ln(pos[0], row, pos.at(-1), row, 0.6));
  return out;
}

/** The knee wall of a mono-pitch roof on rafters: a dashed line along the high wall, its studs and its height. */
function kneeLine(f, X, Y, tag, tv) {
  const [[kx, ky], [lx, ly]] = f.knee.line, vertical = Math.abs(lx - kx) < Math.abs(ly - ky);
  const tx = (X(kx) + X(lx)) / 2 + (vertical ? -10 : 0), ty = (Y(ky) + Y(ly)) / 2 + (vertical ? 0 : 14), text = tv('Knee wall {sec} c/c {s}, {h} mm high', { sec: sec(f.knee.section), s: f.spacing, h: f.knee.height });
  return [`<line x1="${X(kx)}" y1="${Y(ky)}" x2="${X(lx)}" y2="${Y(ly)}" stroke="#7a4b1e" stroke-width="2" stroke-dasharray="6 3"/>`, vertical ? `<g transform="rotate(-90 ${tx.toFixed(1)} ${ty.toFixed(1)})">${tag(tx, ty, text)}</g>` : tag(tx, ty, text)];
}

/** The note under the roof framing plan: how to read it, by the kind of roof or floor. */
function noteOf(t, frame, floor, attic, L) {
  const ridgeBeam = frame.some((f) => f.kind === 'ridge_beam'), tie = frame.some((f) => f.kind === 'rafter_tie');
  return !floor && frame.some((f) => f.hip) ? t('Seen from above; spacing in mm between the trusses. Hip roof: girder truss, jack trusses and hip rafters are a proposal; the truss maker designs and delivers them.') : !floor && tie && frame.some((f) => f.collar) ? t('Seen from above; spacing in mm between the rafters. Each rafter pair stands on a floor joist (its tie); a collar tie (hanbjälke) beside each pair under the ridge.') : !floor && frame.some((f) => f.mono) ? t('Seen from above; spacing in mm between the rafters; spans of the purlins in mm, joints over the posts. Mono-pitch roof: the rafters rest on the low wall, the purlins and a knee wall on the high wall. Sized by calculation (Structure tab).') : !floor && ridgeBeam && frame.some((f) => f.purlins) ? t('Seen from above; spacing in mm between the rafters; spans of the ridge beam and the purlins in mm, joints over the posts. Sized by calculation (Structure tab).') : t(floor === 'storey' && attic ? 'Seen from above, without the boards; spacing in mm between the attic trusses, whose bottom chords are the floor joists (by the truss maker). Stairs opening: växlar in joist hangers.' : floor === 'storey' ? 'Seen from above, without the boards; spacing in mm between the joists. Stairs opening: växlar in joist hangers.' : floor && L.slab?.inner?.length ? 'Seen from above, without the floor boards; spacing in mm between the joists. Foundation walls of blocks under the joints of the joists, a sill on all of them.' : floor && L.slab?.basement ? 'Seen from above, without the floor boards; spacing in mm between the joists. Glulam beams on cast columns, sill on the concrete walls of the basement.' : floor ? 'Seen from above, without the floor boards; spacing in mm between the joists. Glulam beams on concrete piers, sill on the foundation wall.' : tie ? 'Seen from above; spacing in mm between the rafters. Each rafter pair stands on a floor joist (its tie).' : frame.some((f) => f.site) ? 'Seen from above; spacing in mm between the trusses. Site-built trusses: members, gussets and nails on the truss drawing.' : ridgeBeam ? 'Seen from above; spacing in mm between the rafters; spans of the ridge beam in mm, joints over the posts. Sized by calculation (Structure tab).' : 'Seen from above; spacing in mm between the trusses. Trusses are designed and delivered by the truss maker.');
}
