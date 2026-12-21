// Stair drawing (*trappritning*) of the stair built on site (generate/house/stairs.js): a side view along the flight
// with the stringer, the treads, their blocks or cleats and child-safety strips, both floors and the floor edge, the rises and goings
// dimensioned and the headroom under the floor edge; a section across the stair at a tread; and the cut list of the
// stair with the notes for the joiner. SVG strings with data-s (px per mm) for the sheets.
import { esc } from './project2d.js';

const f0 = (x) => String(Math.round(x));
const sec = (x) => String(x).replace('x', ' × ');

/** Side view along the flight. @param {any} S model.layout.stairs @param {any} floor model.layout.floor */
export function stairSide(S, floor, t = (x) => x, { s = 0.2 } = {}) {
  if (!S) return '';
  const tv = (k, v) => t(k).replace(/\{(\w+)\}/g, (m, n) => (v[n] ?? m));
  const nos = S.nosing, run = S.run, H = S.Htot, a0 = -nos - 500, a1 = run + 700, zBot = -150, zTop = H + 250;
  const pad = 60, top = 60, W = (a1 - a0) * s + 2 * pad + 60, Hd = (zTop - zBot) * s + top + 110;
  const X = (a) => pad + 60 + (a - a0) * s, Y = (z) => top + (zTop - z) * s, P = ([a, z]) => `${X(a).toFixed(1)},${Y(z).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${Hd.toFixed(0)}" class="stair-drawing" data-s="${s}" font-family="sans-serif" font-size="10">`];
  out.push(`<text x="12" y="18" font-size="13" font-weight="bold">${esc(tv('Stair, side view: {n} risers of {h} mm, going {d} mm, {a}°', { n: S.n, h: S.rise.toFixed(1), d: S.going, a: S.angle.toFixed(1) }))}</text>`);
  // the floors: the lower floor, the upper floor (joists, board) from the opening edge on, and under the flight
  out.push(`<rect x="${X(a0)}" y="${Y(0)}" width="${((a1 - a0) * s).toFixed(1)}" height="${(120 * s).toFixed(1)}" fill="#ddd" stroke="#555" stroke-width="0.6"/>`);
  const fz0 = floor?.z ?? H - 242, fdep = floor?.depth ?? 220;
  out.push(`<rect x="${X(run)}" y="${Y(H)}" width="${((a1 - run) * s).toFixed(1)}" height="${((H - fz0) * s).toFixed(1)}" fill="#e6c88f" stroke="#5b4a2e" stroke-width="0.6"><title>${esc(t('header or trimmer of the opening'))}</title></rect>`);
  if (S.aEdge > -nos) out.push(`<rect x="${X(a0)}" y="${Y(H)}" width="${((S.aEdge - a0) * s).toFixed(1)}" height="${((H - S.zUnder) * s).toFixed(1)}" fill="#f1e3c3" stroke="#5b4a2e" stroke-width="0.6" stroke-dasharray="4 2"><title>${esc(t('floor beyond the opening'))}</title></rect>`);
  // the stud wall under a cut stringer (trappvägg), the stringer (the near one), treads, cleats and strips
  if (S.wall) {
    const [[pa0, pz0], [pa1, pz1]] = S.wall.plates;
    out.push(`<rect x="${X(pa0).toFixed(1)}" y="${Y(pz1).toFixed(1)}" width="${((pa1 - pa0) * s).toFixed(1)}" height="${((pz1 - pz0) * s).toFixed(1)}" fill="#c9a26a" stroke="#5b4a2e" stroke-width="0.6"/>`);
    for (const q of [S.wall.top, ...S.wall.studs]) out.push(`<polygon points="${q.map(P).join(' ')}" fill="#c9a26a" stroke="#5b4a2e" stroke-width="0.6"/>`);
  }
  out.push(`<polygon points="${S.stringer.poly.map(P).join(' ')}" fill="#d9b779" fill-opacity="0.55" stroke="#5b4a2e" stroke-width="0.8"/>`);
  const ts = S.tread.t, solid = S.stringer.kind === 'solid';
  for (let i = 1; i < S.n; i++) {
    const zt = i * S.rise, b0 = (i - 1) * S.going;
    out.push(`<rect x="${X(b0 - nos).toFixed(1)}" y="${Y(zt).toFixed(1)}" width="${(S.tread.depth * s).toFixed(1)}" height="${(ts * s).toFixed(1)}" fill="#e8c98e" stroke="#5b4a2e" stroke-width="0.6"/>`);
    // the cleat on the inside of the stringer (beyond it in this view: dashed)
    if (S.supports[i - 1]) out.push(`<polygon points="${S.supports[i - 1].map(P).join(' ')}" fill="none" stroke="#5b4a2e" stroke-width="0.5" stroke-dasharray="3 2"/>`);
    if (S.strip) out.push(`<rect x="${X(b0).toFixed(1)}" y="${Y(zt - ts).toFixed(1)}" width="${(45 * s).toFixed(1)}" height="${(S.strip.h * s).toFixed(1)}" fill="#e6c88f" stroke="#5b4a2e" stroke-width="0.5"/>`);
  }
  // goings along the top, rises on the right
  const yG = Y(H) - 30;
  const marks = Array.from({ length: S.n }, (_, i) => i * S.going);
  out.push(`<line x1="${X(0)}" y1="${yG}" x2="${X(run)}" y2="${yG}" stroke="#333" stroke-width="0.5"/>`);
  marks.forEach((a, i) => {
    out.push(`<line x1="${X(a)}" y1="${yG - 4}" x2="${X(a)}" y2="${yG + 4}" stroke="#333" stroke-width="0.7"/>`);
    if (i) out.push(`<text x="${((X(a) + X(marks[i - 1])) / 2).toFixed(1)}" y="${yG - 4}" text-anchor="middle" font-size="8">${S.going}</text>`);
  });
  out.push(`<text x="${((X(0) + X(run)) / 2).toFixed(1)}" y="${yG - 16}" text-anchor="middle" font-size="10">${esc(tv('run {r} mm ({k} × {d})', { r: f0(run), k: S.n - 1, d: S.going }))}</text>`);
  const xR = X(run) + 40;
  out.push(`<line x1="${xR}" y1="${Y(0)}" x2="${xR}" y2="${Y(H)}" stroke="#333" stroke-width="0.5"/>`);
  for (let i = 0; i <= S.n; i++) out.push(`<line x1="${xR - 4}" y1="${Y(i * S.rise).toFixed(1)}" x2="${xR + 4}" y2="${Y(i * S.rise).toFixed(1)}" stroke="#333" stroke-width="0.6"/>`);
  out.push(`<text transform="translate(${xR + 14},${((Y(0) + Y(H)) / 2).toFixed(1)}) rotate(-90)" text-anchor="middle" font-size="10">${esc(tv('{n} × {h} = {H} mm floor to floor', { n: S.n, h: S.rise.toFixed(1), H: f0(H) }))}</text>`);
  // headroom under the floor edge
  if (Number.isFinite(S.headroom)) {
    const zN = S.rise + (S.aEdge + nos) * (S.rise / S.going);
    out.push(`<line x1="${X(S.aEdge)}" y1="${Y(zN)}" x2="${X(S.aEdge)}" y2="${Y(S.zUnder)}" stroke="#8a2b0c" stroke-width="0.8" stroke-dasharray="5 3"/>`);
    out.push(`<text x="${X(S.aEdge) - 4}" y="${((Y(zN) + Y(S.zUnder)) / 2).toFixed(1)}" text-anchor="end" font-size="10" fill="#8a2b0c">${esc(tv('headroom {h}', { h: f0(S.headroom) }))}</text>`);
  }
  // the stringer: length, cuts
  const zMin = Math.min(...S.stringer.poly.map((p) => p[1])), bottom = S.stringer.poly.filter((p) => Math.abs(p[1] - zMin) < 0.5).map((p) => p[0]);
  const foot = bottom.length ? Math.max(...bottom) - Math.min(...bottom) : 0;
  const topCut = S.stringer.poly.filter((p) => Math.abs(p[0] - run) < 0.5).map((p) => p[1]);
  const plumb = topCut.length ? Math.max(...topCut) - Math.min(...topCut) : 0;
  const yN = Y(zBot) + 18;
  const notes = [
    solid
      ? tv('Cut stringer (sågat vangstycke) konstruktionsvirke {sec} {c}, {L} mm long: seats and risers sawn out, throat {th} mm; level cut on the bottom plate {f} mm, plumb cut at the top {p} mm against the header; angle {a}°.', { sec: sec(S.stringer.section), c: S.stringer.cls, L: S.stringer.length, th: f0(S.stringer.throat), f: f0(foot), p: f0(plumb), a: S.angle.toFixed(1) })
      : tv('Stringer (vangstycke) limträ {sec}, {L} mm long: level cut on the floor {f} mm, plumb cut at the top {p} mm against the header, front plumb cut at the first nosing; angle {a}°.', { sec: sec(S.stringer.section), L: S.stringer.length, f: f0(foot), p: f0(plumb), a: S.angle.toFixed(1) }),
    solid
      ? tv('Treads {t} mm at {r} mm rise: nosing {n} mm, on the seats of the stringers; each stringer on a stud wall (trappvägg) {w} c/c 600 with a sloping top plate; child-safety strips under the nosings leave {g} mm open.', { t: ts, r: S.rise.toFixed(1), n: nos, w: sec(S.wallSection ?? '45x95'), g: S.strip ? f0(S.rise - ts - S.strip.h) : f0(S.rise - ts) })
      : tv('Treads {t} mm at {r} mm rise: nosing {n} mm; cleats {c} glued and screwed to the stringers; child-safety strips under the nosings leave {g} mm open.', { t: ts, r: S.rise.toFixed(1), n: nos, c: sec(S.cleat), g: S.strip ? f0(S.rise - ts - S.strip.h) : f0(S.rise - ts) }),
  ];
  notes.forEach((n, i) => out.push(`<text x="${pad}" y="${yN + i * 13}" font-size="9">${esc(n)}</text>`));
  out.push('</svg>');
  return out.join('');
}

/** Section across the stair at a tread, the cut list and the notes. */
export function stairSection(S, t = (x) => x, { s = 0.2 } = {}) {
  if (!S) return '';
  const tv = (k, v) => t(k).replace(/\{(\w+)\}/g, (m, n) => (v[n] ?? m));
  const W = S.width, ts = S.stringer.width ?? 56, tt = S.tread.t, solid = S.stringer.kind === 'solid', C = S.cut;
  const pad = 50, top = 50;
  const zT = 400, z0 = zT + (C.wall ? C.wall[0] - 120 : C.stringer[0]);
  const X = (c) => pad + c * s, Y = (z) => top + (zT + 80 - z) * s;
  const rows = [
    [2, t('Stair stringer (vangstycke)'), `${solid ? t('cut') : 'limträ'} ${sec(S.stringer.section)} ${S.stringer.cls ?? ''}`.trim(), S.stringer.length],
    [S.n - 1, t('Stair tread (plansteg)'), tv('limfog {b}, ripped to {d}', { b: sec(S.tread.board), d: f0(S.tread.depth) }), Math.round(S.tread.length)],
    ...(solid ? [] : [[2 * (S.n - 1), t('Stair cleat'), `${sec(S.cleat)} C14`, Math.round(S.cleatLength)]]),
    ...(S.strip ? [[S.n - 1, t('Stair child-safety strip'), tv('{s} C14, ripped to {h}', { s: sec(S.strip.section), h: S.strip.h }), Math.round(S.inner - (solid ? 2 * ts : 0))]] : []),
    ...(S.wall ? [[2, t('Stair wall bottom plate'), `${sec(S.wallSection)} C24`, Math.round(S.run)], [2, t('Stair wall top plate'), tv('{s} C24, sloping', { s: sec(S.wallSection) }), S.wall.topLength], [2 * S.wall.count, t('Stair wall stud'), tv('{s} C24, {a} to {b} mm', { s: sec(S.wallSection), a: Math.min(...S.wall.studLengths), b: Math.max(...S.wall.studLengths) }), '']] : []),
  ];
  const tableY = top + (zT + 80 - z0 + 40) * s + 40, Wd = Math.max(W * s + 2 * pad, 330), Hd = tableY + 20 + rows.length * 13 + (solid ? 140 : 90);
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Wd.toFixed(0)} ${Hd.toFixed(0)}" class="stair-section" data-s="${s}" font-family="sans-serif" font-size="10">`];
  out.push(`<text x="8" y="16" font-size="12" font-weight="bold">${esc(t('Section across the stair at a tread'))}</text>`);
  const r = (c0, c1, z0r, z1r, fill, dash = '') => out.push(`<rect x="${X(c0).toFixed(1)}" y="${Y(z1r).toFixed(1)}" width="${((c1 - c0) * s).toFixed(1)}" height="${((z1r - z0r) * s).toFixed(1)}" fill="${fill}" stroke="#5b4a2e" stroke-width="0.6"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`);
  r(0, ts, zT + C.stringer[0], zT + C.stringer[1], '#d9b779');
  r(W - ts, W, zT + C.stringer[0], zT + C.stringer[1], '#d9b779');
  r(C.tread[0], C.tread[1], zT - tt, zT, '#e8c98e');
  if (C.support) for (const c0 of [ts, W - ts - C.sw]) r(c0, c0 + C.sw, zT + C.support[0], zT + C.support[1], '#e6c88f');
  if (C.wall) for (const c0 of [0, W - C.ww]) { r(c0, c0 + C.ww, zT + C.wall[0], zT + C.wall[1], '#c9a26a'); r(c0 + (C.ww - 45) / 2, c0 + (C.ww + 45) / 2, z0, zT + C.wall[0], 'none', '3 2'); }
  if (S.strip) r(ts + (C.sw ?? 0), W - ts - (C.sw ?? 0), zT - tt - S.strip.h, zT - tt, 'none', '3 2');
  const dim = (c0, c1, y, label) => {
    out.push(`<line x1="${X(c0)}" y1="${y}" x2="${X(c1)}" y2="${y}" stroke="#333" stroke-width="0.5"/><line x1="${X(c0)}" y1="${y - 4}" x2="${X(c0)}" y2="${y + 4}" stroke="#333"/><line x1="${X(c1)}" y1="${y - 4}" x2="${X(c1)}" y2="${y + 4}" stroke="#333"/>`);
    out.push(`<text x="${((X(c0) + X(c1)) / 2).toFixed(1)}" y="${y - 3}" text-anchor="middle" font-size="9">${esc(label)}</text>`);
  };
  dim(solid ? 0 : ts, solid ? W : W - ts, Y(zT + Math.max(0, C.stringer[1])) - 8, tv('free width {w}', { w: f0(S.inner) }));
  dim(0, W, Y(z0) + 16, tv('{w} overall', { w: f0(W) }));
  out.push(`<text x="${pad}" y="${tableY}" font-size="11" font-weight="bold">${esc(t('Cut list of the stair'))}</text>`);
  rows.forEach(([n, name, what, L], i) => out.push(`<text x="${pad}" y="${tableY + 15 + i * 13}" font-size="9">${n} × ${esc(name)}, ${esc(what)}${L === '' ? '' : `, ${L} mm`}</text>`));
  const ny = tableY + 15 + rows.length * 13 + 8;
  const notes = [
    solid ? t('Mark the seats and risers with a framing square, saw them out and copy the first stringer; treads glued and screwed from above into the seats (holes plugged), strips from below.') : t('Screws from below only: treads and strips into the cleats and nosings, cleats into the stringers; everything glued (PU, D4).'),
    solid ? t('Each stringer on its stud wall, screwed up through the top plate; bottom plates anchored to the floor; an angle bracket to the header; railing along the open sides. The walls can be clad as a closet.') : t('Fix each stringer with angle brackets to the header of the opening and to the floor; railing along the open sides.'),
    t('Planning basis: the joiner checks the rise on site from the finished floors (flooring adds to both).'),
  ];
  const per = Math.max(40, Math.floor((Wd - 2 * pad) / 4.6)), lines = notes.flatMap((n) => n.split(' ').reduce((ls, w) => { const l = ls[ls.length - 1]; if ((l + ' ' + w).length > per) ls.push(w); else ls[ls.length - 1] = l ? `${l} ${w}` : w; return ls; }, ['']));
  lines.forEach((n, i) => out.push(`<text x="${pad}" y="${ny + i * 11}" font-size="8.5">${esc(n)}</text>`));
  out.push('</svg>');
  return out.join('');
}
