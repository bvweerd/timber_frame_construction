// Stair drawing (*trappritning*) of the stair built on site (generate/house/stairs.js): a side view along the flight
// with the stringer (housed or cut, on its stud wall), the treads and child-safety strips, both floors and the floor edge, the rises and goings
// dimensioned and the headroom under the floor edge; a section across the stair at a tread; and the cut list of the
// stair with the notes for the joiner. SVG strings with data-s (px per mm) for the sheets.
import { esc, sec, template } from './svgkit.js';

const f0 = (x) => String(Math.round(x));

/** Side view along the flight. @param {any} S model.layout.stairs @param {any} floor model.layout.floor */
export function stairSide(S, floor, t = (x) => x, { s = 0.2 } = {}) {
  if (!S) return '';
  const tv = (k, v) => template(t, k, v);
  const nos = S.nosing, run = S.run, H = S.Htot, Ld = S.landing, nUp = S.nUp ?? S.n, z0f = S.z0 ?? 0, a0 = Ld ? Ld.a0 - 300 : -nos - 500, a1 = Math.max(run, S.lower?.run ?? 0) + 700, zBot = -150, zTop = H + 250;
  const pad = 60, top = 60, W = (a1 - a0) * s + 2 * pad + 60, Hd = (zTop - zBot) * s + top + 110 + (Ld ? 14 : 0);
  const X = (a) => pad + 60 + (a - a0) * s, Y = (z) => top + (zTop - z) * s, P = ([a, z]) => `${X(a).toFixed(1)},${Y(z).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${Hd.toFixed(0)}" class="stair-drawing" data-s="${s}" font-family="sans-serif" font-size="10">`];
  out.push(`<text x="12" y="18" font-size="13" font-weight="bold">${esc(tv('Stair, side view: {n} risers of {h} mm, going {d} mm, {a}°', { n: S.n, h: S.rise.toFixed(1), d: S.going, a: S.angle.toFixed(1) }))}</text>`);
  // the floors: the lower floor, the upper floor (joists, board) from the opening edge on, and under the flight
  out.push(`<rect x="${X(a0)}" y="${Y(0)}" width="${((a1 - a0) * s).toFixed(1)}" height="${(120 * s).toFixed(1)}" fill="#ddd" stroke="#555" stroke-width="0.6"/>`);
  const fz0 = floor?.z ?? H - 242;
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
  for (let i = 1; i < nUp; i++) {
    const zt = z0f + i * S.rise, b0 = (i - 1) * S.going;
    out.push(`<rect x="${X(b0 - nos).toFixed(1)}" y="${Y(zt).toFixed(1)}" width="${(S.tread.depth * s).toFixed(1)}" height="${(ts * s).toFixed(1)}" fill="#e8c98e" stroke="#5b4a2e" stroke-width="0.6"/>`);
    if (S.riser) { const z1 = zt - ts, h = S.riser.at || i > 1 ? S.riser.h : S.rise - ts; out.push(`<rect x="${X(b0 + S.riser.at).toFixed(1)}" y="${Y(z1).toFixed(1)}" width="${(S.riser.t * s).toFixed(1)}" height="${(h * s).toFixed(1)}" fill="#f0dcb4" stroke="#5b4a2e" stroke-width="0.5"/>`); }
    if (S.strip) out.push(`<rect x="${X(b0).toFixed(1)}" y="${Y(zt - ts).toFixed(1)}" width="${(45 * s).toFixed(1)}" height="${(S.strip.h * s).toFixed(1)}" fill="#e6c88f" stroke="#5b4a2e" stroke-width="0.5"/>`);
  }
  // goings along the top, rises on the right
  const yG = Y(H) - 30;
  const marks = Array.from({ length: nUp }, (_, i) => i * S.going);
  out.push(`<line x1="${X(0)}" y1="${yG}" x2="${X(run)}" y2="${yG}" stroke="#333" stroke-width="0.5"/>`);
  marks.forEach((a, i) => {
    out.push(`<line x1="${X(a)}" y1="${yG - 4}" x2="${X(a)}" y2="${yG + 4}" stroke="#333" stroke-width="0.7"/>`);
    if (i) out.push(`<text x="${((X(a) + X(marks[i - 1])) / 2).toFixed(1)}" y="${yG - 4}" text-anchor="middle" font-size="8">${S.going}</text>`);
  });
  out.push(`<text x="${((X(0) + X(run)) / 2).toFixed(1)}" y="${yG - 16}" text-anchor="middle" font-size="10">${esc(tv('run {r} mm ({k} × {d})', { r: f0(run), k: nUp - 1, d: S.going }))}</text>`);
  const xR = X(run) + 40;
  out.push(`<line x1="${xR}" y1="${Y(0)}" x2="${xR}" y2="${Y(H)}" stroke="#333" stroke-width="0.5"/>`);
  for (let i = 0; i <= S.n; i++) out.push(`<line x1="${xR - 4}" y1="${Y(i * S.rise).toFixed(1)}" x2="${xR + 4}" y2="${Y(i * S.rise).toFixed(1)}" stroke="#333" stroke-width="0.6"/>`);
  out.push(`<text transform="translate(${xR + 14},${((Y(0) + Y(H)) / 2).toFixed(1)}) rotate(-90)" text-anchor="middle" font-size="10">${esc(tv('{n} × {h} = {H} mm floor to floor', { n: S.n, h: S.rise.toFixed(1), H: f0(H) }))}</text>`);
  // headroom under the floor edge
  // the quarter landing: rims, deck and posts in section; the lower flight beyond it, its treads seen end on
  if (Ld) {
    const tt = S.tread.t, zt = S.zL - tt;
    out.push(`<rect x="${X(Ld.a0).toFixed(1)}" y="${Y(zt).toFixed(1)}" width="${((Ld.a1 - Ld.a0) * s).toFixed(1)}" height="${(Ld.dF * s).toFixed(1)}" fill="#e6c88f" stroke="#5b4a2e" stroke-width="0.6"/>`);
    out.push(`<rect x="${X(Ld.a0).toFixed(1)}" y="${Y(S.zL).toFixed(1)}" width="${((Ld.a1 - Ld.a0) * s).toFixed(1)}" height="${(tt * s).toFixed(1)}" fill="#e8c98e" stroke="#5b4a2e" stroke-width="0.6"/>`);
    // the winding treads: the boxes on it, each rise a deck and a rim
    for (const w of (S.winders ?? []).slice(1)) for (const [z, d, fill] of [[w.z - tt, S.rise - tt, '#e6c88f'], [w.z, tt, '#e8c98e']]) out.push(`<rect x="${X(Ld.a0).toFixed(1)}" y="${Y(z).toFixed(1)}" width="${((Ld.a1 - Ld.a0) * s).toFixed(1)}" height="${(d * s).toFixed(1)}" fill="${fill}" stroke="#5b4a2e" stroke-width="0.6"/>`);
    if (Ld.posts) for (const pa of [Ld.a0 + 45, Ld.a1 - 45 - 145]) out.push(`<rect x="${X(pa).toFixed(1)}" y="${Y(zt).toFixed(1)}" width="${(145 * s).toFixed(1)}" height="${(zt * s).toFixed(1)}" fill="#c9a26a" stroke="#5b4a2e" stroke-width="0.6"/>`);
    // a half landing: the lower flight beyond, running back from the landing (dashed); a quarter landing: its treads end on
    if (S.shape === 'half' || S.shape === 'halfwinder') for (let j = 1; j < (S.n1 ?? 1); j++) out.push(`<rect x="${X(S.lower.run - nos - j * S.going).toFixed(1)}" y="${Y(j * S.rise).toFixed(1)}" width="${(S.tread.depth * s).toFixed(1)}" height="${(tt * s).toFixed(1)}" fill="none" stroke="#5b4a2e" stroke-width="0.6" stroke-dasharray="4 2"/>`);
    else for (let j = 1; j < (S.n1 ?? 1); j++) out.push(`<rect x="${X(Ld.a0).toFixed(1)}" y="${Y(j * S.rise).toFixed(1)}" width="${((Ld.a1 - Ld.a0) * s).toFixed(1)}" height="${(tt * s).toFixed(1)}" fill="none" stroke="#5b4a2e" stroke-width="0.6" stroke-dasharray="4 2"/>`);
    out.push(`<text x="${((X(Ld.a0) + X(Ld.a1)) / 2).toFixed(1)}" y="${(Y(S.zS ?? S.zL) - 6).toFixed(1)}" text-anchor="middle" font-size="9">${esc(S.winders ? t('winding treads (vridna steg)') : t('landing (vilplan)'))}</text>`);
  }
  if (!Ld && Number.isFinite(S.headroom)) {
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
    solid && Ld
      ? tv('Cut stringer (sågat vangstycke) konstruktionsvirke {sec} {c}, {L} mm long: seats and risers sawn out, throat {th} mm; plumb cut at the foot against the landing rim and at the top {p} mm against the header; angle {a}°.', { sec: sec(S.stringer.section), c: S.stringer.cls, L: S.stringer.length, th: f0(S.stringer.throat), p: f0(plumb), a: S.angle.toFixed(1) })
      : solid
      ? tv('Cut stringer (sågat vangstycke) konstruktionsvirke {sec} {c}, {L} mm long: seats and risers sawn out, throat {th} mm; level cut on the bottom plate {f} mm, plumb cut at the top {p} mm against the header; angle {a}°.', { sec: sec(S.stringer.section), c: S.stringer.cls, L: S.stringer.length, th: f0(S.stringer.throat), f: f0(foot), p: f0(plumb), a: S.angle.toFixed(1) })
      : Ld
      ? tv('Stringer (vangstycke) limträ {sec}, {L} mm long: plumb cut at the foot against the landing rim and at the top {p} mm against the header; angle {a}°.', { sec: sec(S.stringer.section), L: S.stringer.length, p: f0(plumb), a: S.angle.toFixed(1) })
      : tv('Stringer (vangstycke) limträ {sec}, {L} mm long: level cut on the floor {f} mm, plumb cut at the top {p} mm against the header, front plumb cut at the first nosing; angle {a}°.', { sec: sec(S.stringer.section), L: S.stringer.length, f: f0(foot), p: f0(plumb), a: S.angle.toFixed(1) }),
    solid
      ? tv('Treads {t} mm at {r} mm rise: nosing {n} mm, on the seats of the stringers; each stringer on a stud wall (trappvägg) {w} c/c 600 with a sloping top plate; child-safety strips under the nosings leave {g} mm open.', { t: ts, r: S.rise.toFixed(1), n: nos, w: sec(S.wallSection ?? '45x95'), g: S.strip ? f0(S.rise - ts - S.strip.h) : f0(S.rise - ts) })
      : tv('Treads {t} mm at {r} mm rise: nosing {n} mm; housed {h} mm into each stringer (routed with a template), glued; child-safety strips under the nosings leave {g} mm open.', { t: ts, r: S.rise.toFixed(1), n: nos, h: S.housing, g: S.strip ? f0(S.rise - ts - S.strip.h) : f0(S.rise - ts) }),
  ];
  if (S.riser) notes[1] = solid
    ? tv('Treads {t} mm at {r} mm rise: nosing {n} mm, on the seats of the stringers; each stringer on a stud wall (trappvägg) {w} c/c 600 with a sloping top plate; a riser (sättsteg) of {h} mm limfog in front of every tooth: a closed stair.', { t: ts, r: S.rise.toFixed(1), n: nos, w: sec(S.wallSection ?? '45x95'), h: S.riser.t })
    : tv('Treads {t} mm at {r} mm rise: nosing {n} mm; housed {h} mm into each stringer (routed with a template), glued; a riser (sättsteg) of {g} mm limfog behind every tread: a closed stair.', { t: ts, r: S.rise.toFixed(1), n: nos, h: S.housing, g: S.riser.t });
  if (S.shape === 'halfwinder') notes.push(tv('{m} winding treads (vridna steg) in a half turn, {k} in each corner of {w} mm, after {n} risers, turning {t}: the first corner on a landing frame {j} at {z} mm, the trappöga and the second corner on a frame of their own at {u} mm, each with boxes one rise high on it, their risers on lines of {a}° through the inner corners; headroom {h} mm.', { m: S.winders.length - 1, k: (S.winders.length - 1) / 2, w: f0(Ld.size), z: f0(S.zL), u: f0(Ld.zU), n: S.n1, t: t(S.turn), j: sec(Ld.joist), a: f0(180 / (S.winders.length - 1)), h: Number.isFinite(S.headroom) ? f0(S.headroom) : '–' }));
  else if (S.winders) notes.push(tv('{m} winding treads (vridna steg) in a square of {w} mm from {z} mm up, after {n} risers, turning {t}: the landing frame {j} and on it boxes one rise high, their risers on lines of {a}° through the inner corner; headroom {h} mm.', { m: S.winders.length, w: f0(Ld.size), z: f0(S.zL), n: S.n1, t: t(S.turn), j: sec(Ld.joist), a: f0(90 / S.winders.length), h: Number.isFinite(S.headroom) ? f0(S.headroom) : '–' }));
  else if (Ld && S.shape === 'half') notes.push(tv('Half landing (vilplan) {w} × {l} at {z} mm after {n} risers, turning {t}: the flights side by side; rims and joists {j}, {p}, deck limfog; headroom {h} mm.', { w: f0(Ld.size), l: f0(Ld.length), z: f0(S.zL), n: S.n1, t: t(S.turn), j: sec(Ld.joist), p: Ld.posts ? tv('posts {s}', { s: sec(Ld.post) }) : t('on the floor'), h: Number.isFinite(S.headroom) ? f0(S.headroom) : '–' }));
  else if (Ld) notes.push(tv('Quarter landing (vilplan) {w} × {w} at {z} mm after {n} risers, turning {t}: rims and joist {j}, {p}, deck limfog; headroom {h} mm.', { w: f0(Ld.size), z: f0(S.zL), n: S.n1, t: t(S.turn), j: sec(Ld.joist), p: Ld.posts ? tv('posts {s}', { s: sec(Ld.post) }) : t('on the floor'), h: Number.isFinite(S.headroom) ? f0(S.headroom) : '–' }));
  if (!solid && S.lower) notes.push(tv('Lower flight (dashed, beyond the landing): {n} risers of {h} mm, stringers {L} mm long from the floor to the landing rim, an angle bracket at both ends.', { n: S.n1, h: S.rise.toFixed(1), L: S.lower.length }));
  if (solid && S.lower) notes.push(S.lower.wall
    ? tv('Lower flight: cut stringers {L} mm long on their own stud walls, level cut on the bottom plate, plumb cut against the landing rim.', { L: S.lower.length })
    : tv('Lower flight: cut stringers {L} mm long standing on the floor (too low for a stud wall), plumb cut against the landing rim, an angle bracket to the floor each.', { L: S.lower.length }));
  const lines = wrap(notes, Math.floor((W - pad - 10) / 4.5));
  lines.forEach((n, i) => out.push(`<text x="${pad}" y="${yN + i * 13}" font-size="9">${esc(n)}</text>`));
  // as high as its notes need
  out[0] = out[0].replace(/viewBox="0 0 (\S+) (\S+)"/, (m, w, h) => `viewBox="0 0 ${w} ${Math.max(Number(h), yN + lines.length * 13).toFixed(0)}"`);
  out.push('</svg>');
  return out.join('');
}

/** The texts broken into lines of at most `per` characters, every text on a new line. @param {string[]} texts @param {number} per */
const wrap = (texts, per) => texts.flatMap((n) => n.split(' ').reduce((ls, w) => { const l = ls[ls.length - 1]; if ((l + ' ' + w).length > per) ls.push(w); else ls[ls.length - 1] = l ? `${l} ${w}` : w; return ls; }, ['']));

/** Section across the stair at a tread, the cut list and the notes. */
export function stairSection(S, t = (x) => x, { s = 0.2 } = {}) {
  if (!S) return '';
  const tv = (k, v) => template(t, k, v);
  const W = S.width, ts = S.stringer.width ?? 56, tt = S.tread.t, solid = S.stringer.kind === 'solid', C = S.cut;
  const pad = 50, top = 50;
  const zT = 400, z0 = zT + (C.wall ? C.wall[0] - 120 : C.stringer[0]);
  const zM = zT + Math.max(80, C.stringer[1] + 50), X = (c) => pad + c * s, Y = (z) => top + (zM - z) * s;
  const rows = [
    [2, t('Stair stringer (vangstycke)'), `${solid ? t('cut') : 'limträ'} ${sec(S.stringer.section)} ${S.stringer.cls ?? ''}`.trim(), S.stringer.length],
    ...(S.lower ? [[2, t('Stair stringer (vangstycke)'), `${t('lower flight')}, ${solid ? t('cut') : 'limträ'} ${sec(S.stringer.section)} ${S.stringer.cls ?? ''}`.trim(), S.lower.length]] : []),
    [S.treads.length, t('Stair tread (plansteg)'), tv('limfog {b}, ripped to {d}', { b: sec(S.tread.board), d: f0(S.tread.depth) }), Math.round(S.tread.length)],
    ...(S.riser ? [[S.treads.length, t('Stair riser (sättsteg)'), tv('limfog {b}, ripped to {d}', { b: sec(S.riser.section), d: f0(S.riser.h) }), Math.round(solid ? S.width : S.inner)]] : []),
    ...(S.strip ? [[S.treads.length, t('Stair child-safety strip'), tv('{s} {c}, ripped to {h}', { s: sec(S.strip.section), c: S.strip.cls, h: S.strip.h }), Math.round(solid ? S.inner - 2 * ts : S.inner)]] : []),
    // (winding treads in a half turn stand on two frames, the second one higher)
    ...(S.landing?.frames ?? []).flatMap((f) => [[4, t('Stair landing rim'), `${sec(S.landing.joist)} ${S.landing.joistCls}${f.dF < 220 ? `, ${tv('ripped to {h}', { h: f0(f.dF) })}` : ''}`, `${f0(f.length)} / ${S.landing.joistLength}`], [f.joists, t('Stair landing joist'), `${sec(S.landing.joist)} ${S.landing.joistCls}`, S.landing.joistLength],
      ...(f.postCount ? [[f.postCount, t('Stair landing post'), `${sec(S.landing.post)} ${S.landing.postCls}`, Math.round(f.post)]] : []), [f.strips, t('Stair landing deck (vilplan)'), tv('limfog {b}, ripped to {d}', { b: sec(S.tread.board), d: f0(f.stripWidth) }), f0(S.landing.size)]]),
    // the stud walls under the cut stringers: of the (upper) flight, and of the lower flight of a stair with a landing
    ...[S.wall, S.lower?.wall].filter(Boolean).flatMap((w, i) => {
      const fl = i ? `${t('lower flight')}, ` : '';
      return [[2, t('Stair wall bottom plate'), `${fl}${sec(S.wallSection)} ${S.wallCls}`, Math.round(w.plates[1][0] - w.plates[0][0])], [2, t('Stair wall top plate'), fl + tv('{s} {c}, sloping', { s: sec(S.wallSection), c: S.wallCls }), Math.round(w.topLength)], [2 * w.count, t('Stair wall stud'), fl + tv('{s} {c}, {a} to {b} mm', { s: sec(S.wallSection), c: S.wallCls, a: Math.min(...w.studLengths), b: Math.max(...w.studLengths) }), '']];
    }),
  ];
  const texts = rows.map(([n, name, what, L]) => `${n} × ${name}, ${what}${L === '' ? '' : `, ${L} mm`}`);   // as wide as its longest line
  const tableY = top + (zM - z0 + 40) * s + 40, Wd = Math.max(W * s + 2 * pad, 330, pad + 10 + Math.max(...texts.map((x) => x.length)) * 4.5), Hd = tableY + 20 + rows.length * 13 + 140;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Wd.toFixed(0)} ${Hd.toFixed(0)}" class="stair-section" data-s="${s}" font-family="sans-serif" font-size="10">`];
  out.push(`<text x="8" y="16" font-size="12" font-weight="bold">${esc(t('Section across the stair at a tread'))}</text>`);
  const r = (c0, c1, z0r, z1r, fill, dash = '') => out.push(`<rect x="${X(c0).toFixed(1)}" y="${Y(z1r).toFixed(1)}" width="${((c1 - c0) * s).toFixed(1)}" height="${((z1r - z0r) * s).toFixed(1)}" fill="${fill}" stroke="#5b4a2e" stroke-width="0.6"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`);
  r(0, ts, zT + C.stringer[0], zT + C.stringer[1], '#d9b779');
  r(W - ts, W, zT + C.stringer[0], zT + C.stringer[1], '#d9b779');
  r(C.tread[0], C.tread[1], zT - tt, zT, '#e8c98e');
  if (C.wall) for (const c0 of [0, W - C.ww]) { r(c0, c0 + C.ww, zT + C.wall[0], zT + C.wall[1], '#c9a26a'); r(c0 + (C.ww - 45) / 2, c0 + (C.ww + 45) / 2, z0, zT + C.wall[0], 'none', '3 2'); }
  if (S.strip) r(ts, W - ts, zT - tt - S.strip.h, zT - tt, 'none', '3 2');
  const dim = (c0, c1, y, label) => {
    out.push(`<line x1="${X(c0)}" y1="${y}" x2="${X(c1)}" y2="${y}" stroke="#333" stroke-width="0.5"/><line x1="${X(c0)}" y1="${y - 4}" x2="${X(c0)}" y2="${y + 4}" stroke="#333"/><line x1="${X(c1)}" y1="${y - 4}" x2="${X(c1)}" y2="${y + 4}" stroke="#333"/>`);
    out.push(`<text x="${((X(c0) + X(c1)) / 2).toFixed(1)}" y="${y - 3}" text-anchor="middle" font-size="9">${esc(label)}</text>`);
  };
  dim(solid ? 0 : ts, solid ? W : W - ts, Y(zT + Math.max(0, C.stringer[1])) - 8, tv('free width {w}', { w: f0(S.inner) }));
  dim(0, W, Y(z0) + 16, tv('{w} overall', { w: f0(W) }));
  out.push(`<text x="${pad}" y="${tableY}" font-size="11" font-weight="bold">${esc(t('Cut list of the stair'))}</text>`);
  texts.forEach((x, i) => out.push(`<text x="${pad}" y="${tableY + 15 + i * 13}" font-size="9">${esc(x)}</text>`));
  const ny = tableY + 15 + rows.length * 13 + 8;
  const notes = [
    solid ? t('Mark the seats and risers with a framing square, saw them out and copy the first stringer; treads glued and screwed from above into the seats (holes plugged), strips from below.') : t('Route the housings with a template (plunge router); treads glued in and screwed through the stringers into their ends (holes plugged); strips from below.'),
    solid ? t('Each stringer on its stud wall, screwed up through the top plate; bottom plates anchored to the floor; an angle bracket to the header; railing along the open sides. The walls can be clad as a closet.') : t('Treads and child-safety strips tie the stringers together: glued, screwed through the stringers into their ends; angle brackets to the header and the floor; railing along the open sides.'),
    t('Planning basis: the joiner checks the rise on site from the finished floors (flooring adds to both).'),
  ];
  const per = Math.max(40, Math.floor((Wd - 2 * pad) / 4.6)), lines = wrap(notes, per);
  lines.forEach((n, i) => out.push(`<text x="${pad}" y="${ny + i * 11}" font-size="8.5">${esc(n)}</text>`));
  out.push('</svg>');
  return out.join('');
}
