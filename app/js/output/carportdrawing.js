// The drawings of a carport (generate/carport): the plan with the posts, beams, knee braces and pads under the rafters, the
// section across with the heights, and one row of posts from the side; and the node and the foot as details, crops of the model.
import { chainH, chainV } from './terracedrawing.js';
import { crop } from './detailkit.js';
import { ROLE } from '../core/roles.js';
import { esc, template, sec } from './svgkit.js';

const POST = '#e2c78a', BEAM = '#efdcb0', RAFTER = '#f7ecd2', PIER = '#cfcfcf';
/** An SVG page being drawn: rectangles and polygons from places in mm. */
function sheet(s, x0, y0) {
  const out = [], X = (u) => x0 + u * s, Y = (v) => y0 + v * s;
  const poly = (pts, fill, extra = '') => out.push(`<polygon points="${pts.map(([u, v]) => `${X(u).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}" fill="${fill}" stroke="#4a3b22" stroke-width="0.7"${extra}/>`);
  const rect = (u0, v0, u1, v1, fill, extra = '') => poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], fill, extra);
  const text = (x, y, str, extra = '') => out.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}"${extra}>${esc(str)}</text>`);
  return { out, X, Y, poly, rect, text, done: (w, h, cls) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" class="${cls}" data-s="${s}" font-family="sans-serif" font-size="10">${out.join('')}</svg>` };
}
const title = (p, str) => p.text(12, 18, str, ' font-size="14" font-weight="bold"');
const DASH = ' stroke-dasharray="4 3"';

/** From above: the posts under the edge of the roof (the plan for the municipality), with `framing` also the pads, beams, braces and rafters. @param {any} M the model @param {(s: string) => string} [t] @param {{ framing?: boolean, s?: number }} [o] */
export function carportPlan(M, t = (x) => x, { framing = true, s = 0.08 } = {}) {
  const L = M.layout, C = L.carport;
  if (!C) return '';
  const [ox0, oy0, ox1, oy1] = L.roofOutline, p = sheet(s, 90 - ox0 * s, 70 + oy1 * s), y = (v) => -v, R = (x0, y0, x1, y1, fill, extra) => p.rect(x0, y(y0), x1, y(y1), fill, extra);
  title(p, framing ? t('Framing plan of the carport') : t('Plan of the carport'));
  R(ox0, oy0, ox1, oy1, 'none', DASH);
  if (framing) for (const q of C.rafter.ys) R(-C.X - C.ov, q, C.X + C.ov, q + C.rafter.t, RAFTER);
  for (const r of C.rows) R(r.x0, C.yE[0], r.x1, C.yE[1], framing ? BEAM : 'none', framing ? ' fill-opacity="0.85"' : DASH);
  for (const r of C.rows) for (const v of C.ys) {
    if (framing) R(r.xc - C.pad.B / 2, v - C.pad.B / 2, r.xc + C.pad.B / 2, v + C.pad.B / 2, 'none', DASH);
    R(r.x0, v - C.d / 2, r.x1, v + C.d / 2, POST);
  }
  // the knee braces as thick lines, where they lie beside the post
  const line = (x0, y0, x1, y1) => p.out.push(`<line x1="${p.X(x0).toFixed(1)}" y1="${p.Y(-y0).toFixed(1)}" x2="${p.X(x1).toFixed(1)}" y2="${p.Y(-y1).toFixed(1)}" stroke="#a0522d" stroke-width="${(45 * s).toFixed(1)}" stroke-opacity="0.8"/>`);
  if (framing) for (const b of C.braces) {
    const last = b.y === C.ys.at(-1);
    for (const o of C.double ? [-1, 1] : [last ? 1 : -1]) line(b.x, b.y + o * (C.d / 2 + 22), b.x + b.sd * b.a, b.y + o * (C.d / 2 + 22));
    if (b.dir) line(b.x - b.sd * (C.w / 2 + 22), b.y, b.x - b.sd * (C.w / 2 + 22), b.y + b.dir * b.along);
  }
  const xl = 90 - 24, yb = p.Y(-oy0) + 28;
  chainV(p.out, [oy1, ...[...C.ys].reverse(), oy0].map((v) => oy1 - v), xl, p.Y(-oy1), s); chainV(p.out, [0, oy1 - oy0], xl - 22, p.Y(-oy1), s);
  chainH(p.out, [ox0, C.rows[0].xc, C.rows[1].xc, ox1].map((v) => v - ox0), p.X(ox0), yb, s); chainH(p.out, [0, ox1 - ox0], p.X(ox0), yb + 22, s);
  const xm = (p.X(ox0) + p.X(ox1)) / 2;
  p.text(xm, p.Y(-oy1) - 22, t('high side'), ` text-anchor="end" dx="${((ox1 - ox0) * s) / 2}"`); p.text(p.X(ox0), p.Y(-oy1) - 22, t('low side, with the gutter'));
  p.text(xm, p.Y(-oy1) - 8, `→ ${C.pitch}° ${t('up')}`, ' text-anchor="middle"');
  const lines = !framing ? [template(t, 'Posts {p}, open on all sides; dashed: the beams and the edge of the roof', { p: sec(C.post) }), `${t('Roof')}: ${((ox1 - ox0) * (oy1 - oy0) / 1e6).toFixed(1)} m²`] : [
    template(t, 'Posts {p} and beams {b} of glulam {g}, c/c {c}', { g: C.glulam, p: sec(C.post), b: sec(C.beam), c: Math.round(C.ys[1] - C.ys[0]) }), template(t, 'Rafters {r}, c/c at most {c}; over every post they carry the knee braces', { r: sec(C.rafter.section), c: C.rafter.spacing }),
    template(t, 'Knee braces {b} (brown), two bolts M{d} at each end', { b: sec(C.brace.section), d: C.brace.d }), template(t, 'Dashed: the pads {b} × {b} × {h} under the piers ø200, and the edge of the roof', { b: C.pad.B, h: C.pad.t })];
  lines.forEach((l, i) => p.text(12, yb + 46 + i * 14, l));
  return p.done(Math.max(p.X(ox1) + 30, 470), yb + 54 + lines.length * 14, 'carport-plan');
}

/** One brace seen from the side, from low to up at 45°. */
const strut = (x, z, dir, a, h) => { const k = (h / 2) * Math.SQRT2; return [[x, z - k], [x + dir * (a + k), z + a], [x + dir * (a - k), z + a], [x, z + k]]; };

/** The section across: posts, rafter, the braces beside it, the piers in the ground, the heights. */
export function carportSection(M, t = (x) => x) {
  const L = M.layout, C = L?.carport;
  if (!C) return '';
  const s = 0.08, hr = Number(C.rafter.section.split('x')[1]), tan = Math.tan((C.pitch * Math.PI) / 180), ca = Math.cos((C.pitch * Math.PI) / 180), zU = (x) => C.rows[0].zTop + (x + C.X) * tan, hb = Number(C.brace.section.split('x')[1]);
  const top = L.zRidge, x0 = -C.X - C.ov, x1 = C.X + C.ov, p = sheet(s, 110 - x0 * s, 50 + top * s), z = (v) => -v, foot = -C.pad.depth - C.pad.t, up = (pts) => pts.map(([a, b]) => [a, z(b)]);
  title(p, t('Section across the carport'));
  for (const r of C.rows) {
    p.rect(r.xc - C.pad.B / 2, z(foot + C.pad.t), r.xc + C.pad.B / 2, z(foot), PIER); p.rect(r.xc - 100, z(C.foot - 50), r.xc + 100, z(foot + C.pad.t), PIER);
    p.rect(r.xc - 10, z(C.foot), r.xc + 10, z(C.foot - 50), '#333');
    p.rect(r.x0, z(r.zPost), r.x1, z(C.foot), POST); p.rect(r.x0, z(r.zTop), r.x1, z(r.zPost), BEAM);
  }
  p.poly(up([[x0, zU(x0)], [x1, zU(x1)], [x1, zU(x1) + hr / ca], [x0, zU(x0) + hr / ca]]), RAFTER);
  p.poly(up([[x0 - 22, zU(x0) + hr / ca], [x1 + 22, zU(x1) + hr / ca], [x1 + 22, top], [x0 - 22, top - (x1 - x0) * tan]]), '#8a8f94');
  for (const [i, r] of C.rows.entries()) { const b = C.braces.find((q) => q.x === r.xc); if (b) p.poly(up(strut(r.xc, b.low, i ? -1 : 1, C.a, hb)), '#c98f5a', ' fill-opacity="0.75"'); }
  p.out.push(`<line x1="${p.X(x0 - 300).toFixed(1)}" y1="${p.Y(0).toFixed(1)}" x2="${p.X(x1 + 300).toFixed(1)}" y2="${p.Y(0).toFixed(1)}" stroke="#4c7a34" stroke-width="1.8"/>`);
  const D = (list) => list.map((v) => top - v), clear = C.rows[0].zPost;
  chainV(p.out, D([top - (x1 - x0) * tan, clear, 0, foot]), p.X(x0) - 34, p.Y(-top), s); chainV(p.out, D([top, C.rows[1].zPost, 0]), p.X(x1) + 40, p.Y(-top), s);
  const yb = p.Y(-foot) + 24; chainH(p.out, [x0, C.rows[0].x1, C.rows[1].x0, x1].map((v) => v - x0), p.X(x0), yb, s);
  p.text(12, yb + 26, t('Heights from the ground; between the posts the free width for the cars'));
  return p.done(Math.max(p.X(x1) + 110, 430), yb + 38, 'carport-section');
}

/** The low row from outside: posts, beam and the braces along it. */
export function carportRow(M, t = (x) => x) {
  const L = M.layout, C = L?.carport;
  if (!C) return '';
  const s = 0.08, r = C.rows[0], hb = Number(C.brace.section.split('x')[1]), p = sheet(s, 110 - C.yE[0] * s, 50 + r.zTop * s), foot = -C.pad.depth - C.pad.t, z = (v) => -v;
  title(p, t('A row of posts from the side'));
  for (const v of C.ys) { p.rect(v - C.pad.B / 2, z(foot + C.pad.t), v + C.pad.B / 2, z(foot), PIER); p.rect(v - 100, z(C.foot - 50), v + 100, z(foot + C.pad.t), PIER); p.rect(v - 10, z(C.foot), v + 10, z(C.foot - 50), '#333'); p.rect(v - C.d / 2, z(r.zPost), v + C.d / 2, z(C.foot), POST); }
  p.rect(C.yE[0], z(r.zTop), C.yE[1], z(r.zPost), BEAM);
  for (const b of C.braces.filter((q) => q.x === r.xc && q.dir)) p.poly(strut(b.y, b.lowAlong, b.dir, b.along, hb).map(([a, c]) => [a, z(Math.min(c, r.zTop - 10))]), '#c98f5a', ' fill-opacity="0.75"');
  for (const v of C.ys) {
    p.rect(v - 50, z(r.zPost + 150), v + 50, z(r.zPost - 150), '#9aa0a6', ' fill-opacity="0.6"');
    // the angle brackets from the side, drawn thicker than they are
    for (const o of [-1, 1]) { const y = v + (o * C.d) / 2; p.rect(Math.min(y, y + o * 8), z(r.zPost), Math.max(y, y + o * 8), z(r.zPost - C.bracket.post), '#333'); p.rect(Math.min(y, y + o * C.bracket.beam), z(r.zPost), Math.max(y, y + o * C.bracket.beam), z(r.zPost - 8), '#333'); }
  }
  p.out.push(`<line x1="${p.X(C.yE[0] - 300).toFixed(1)}" y1="${p.Y(0).toFixed(1)}" x2="${p.X(C.yE[1] + 300).toFixed(1)}" y2="${p.Y(0).toFixed(1)}" stroke="#4c7a34" stroke-width="1.8"/>`);
  chainV(p.out, [0, C.hb, r.zTop, r.zTop - foot], p.X(C.yE[0]) - 34, p.Y(-r.zTop), s);
  const yb = p.Y(-foot) + 24; chainH(p.out, [C.yE[0], ...C.ys, C.yE[1]].map((v) => v - C.yE[0]), p.X(C.yE[0]), yb, s);
  [t('Grey: a nailing plate on each face of every post; dark: the angle brackets under the beam'), t('The braces along the row stand on the outer face')].forEach((l, i) => p.text(12, yb + 26 + i * 14, l));
  return p.done(Math.max(p.X(C.yE[1]) + 40, 500), yb + 52, 'carport-row');
}

/** The node at the top of a post, and its foot. @returns {{ id: string, title: string, svg: string, structure: boolean, scales: number[], draw: (d?: number) => string }[]} */
export function carportDetails(M, t = (x) => x) {
  const L = M.layout, C = L.carport;
  if (!C) return [];
  const F = { r: [1, 0, 0], up: [0, 0, 1], n: [0, -1, 0] }, r = C.rows[0], hr = Number(C.rafter.section.split('x')[1]), y = C.ys[0], low = C.braces.find((b) => b.x === r.xc).low, zt = r.zTop + hr;
  // the section through the middle of the post; what is bolted beside it lies in front
  const node = { title: t('Post, beam, rafter and knee brace (snedsträva)'), F, c: -y, box: [-C.X - C.ov - 60, low - 200, r.xc + C.a + 260, r.zTop + hr + C.a * Math.tan((C.pitch * Math.PI) / 180) + 170], hard: () => true,
    beyond: (d) => (d.role === ROLE.kneeBrace || d.role === ROLE.rafter || /^angle_bracket/.test(d.hardware?.id ?? '')) && Math.abs(d.mid[1] - y) < C.d / 2 + 60, beyondFill: '#e9d3a6', notes: [
      { at: [r.xc, r.zPost - 60], to: [r.xc - 330, r.zPost - 230], text: t('nailing plate 100 × 300 on each face of post and beam, all the nails in, against the uplift; an angle bracket under the beam on the front and the back of the post, its long leg down, against the push across') },
      { at: [r.xc + C.a, zt + C.a * Math.tan((C.pitch * Math.PI) / 180) - hr / 2], to: [r.xc + C.a + 130, r.zPost - 40], text: template(t, 'two bolts M{d} through brace and rafter; the rafter over the post lies flush with the face of the post', { d: C.brace.d }) },
      { at: [r.xc, low], to: [r.xc + 330, low - 90], text: template(t, 'two bolts M{d} through brace and post, washers under the nuts, tightened again after a year', { d: C.brace.d }) },
      { at: [r.x1 - 10, r.zTop + 4], to: [r.x1 + 260, r.zTop - 190], text: t('bevelled seat block 45 mm wide on the beam under every rafter, with a rafter anchor on each side and screws from above') }] };
  const foot = { title: t('Foot of the post on its pier (stolpsko, plint)'), F, c: -y, box: [r.xc - 480, -C.pad.depth - C.pad.t - 60, r.xc + 480, C.foot + 420], hard: () => true,
    under: (g) => `<rect x="${g.X(g.box[0])}" y="${g.Z(0)}" width="${g.X(g.box[2]) - g.X(g.box[0])}" height="${g.Z(g.box[1]) - g.Z(0)}" fill="#e6ddcc"/>`, notes: [
    { at: [r.xc + C.w / 2 - 10, C.foot + 200], to: [r.xc + 330, C.foot + 300], text: template(t, 'post {p}, its end 50 mm clear of the concrete and sealed', { p: sec(C.post) }) },
    { at: [r.xc, C.foot - 30], to: [r.xc - 330, C.foot + 120], text: t('post base cast into the pier and bolted to the post: it takes the uplift and the push of the wind together, by its approval (ETA)') },
    { at: [r.xc + 60, -C.pad.depth / 2], to: [r.xc + 330, -C.pad.depth / 2 + 80], text: t('pier ø200 with four bars ø12, bent out into the pad') },
    { at: [r.xc - C.pad.B / 2 + 40, -C.pad.depth + 120], to: [r.xc - 380, -C.pad.depth / 2], text: t('the fill on the pad holds the carport down: put it back in layers and compact it') },
    { at: [r.xc + C.pad.B / 2 - 60, -C.pad.depth - C.pad.t / 2], to: [r.xc + 400, -C.pad.depth + 160], text: template(t, 'pad {b} × {b} × {h} of concrete C25/30 on drained ground', { b: C.pad.B, h: C.pad.t }) }] };
  return Object.entries({ carportNode: node, carportFoot: foot }).map(([id, d]) => { const draw = (k = 10) => crop(M, { minW: 560, ...d }, 3 / k); return { id, title: d.title, structure: true, scales: [10, 20], svg: draw(), draw }; });
}
