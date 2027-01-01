// Wall drawing (*väggritning*) per wall: the members seen from outside (front wall), with stud positions
// dimensioned from the start of the wall and the openings with their rough size and sill. Returns SVG as a string.
import { saunaLegend, saunaOnWall } from './saunadrawing.js';
import { esc, sec, wrapText } from './svgkit.js';
import { spread } from './settingout.js';
import { wallJointLines, wallJointMarks } from './wallmarks.js';

const FILL = { plate: '#d9b77a', stud: '#e6c88f', kingStud: '#cfa865', jackStud: '#dcb978', header: '#b98d4c', headCloser: '#d9b77a', crippleStud: '#e6c88f', sill: '#d9b77a', sillCripple: '#e6c88f', gableStud: '#efd6a6' };

/**
 * @param {string} wall wall id
 * @param {any} model the builder after generation
 * @param {(s: string) => string} [t] translation
 * @param {{ s?: number }} [o] s: px per mm (a sheet, where the texts keep their size on paper); else the longest wall of
 * the building is 900 px wide, one scale for all its walls
 */
export function wallDrawing(wall, model, t = (s) => s, { s: fixed = 0 } = {}) {
  const members = model.members?.get(wall) ?? [];
  if (!members.length) return '';
  const { zF, frames, openings } = model.layout;
  const [f0, f1] = frames[wall];
  const zTop = Math.max(...members.map((m) => m.z1));
  const longest = Math.max(...Object.values(frames).map(([a, c]) => c - a));
  const W = f1 - f0, H = zTop - zF, pad = 45, s = fixed || 900 / longest, VW = Math.max(W * s, 560) + 2 * pad;
  const X = (u) => pad + (u - f0) * s, Z = (z) => pad + (zTop - z) * s;
  const out = [], notes = [...wallNotes(wall, model, t), ...wallJointLines(model.layout, wall, f0, t)].flatMap(([colour, text]) => wrapText(text, Math.floor((VW - 2 * pad) / 5.2)).map((l) => [colour, l]));
  const yDim = Z(zF) + 22, yNotes = yDim + 74, yEnd = yNotes + notes.length * 13;
  // data-*: the scale, so the framing mode of the UI can turn a click into a place on the wall
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VW} ${yEnd + 4 + saunaLegend(model.layout, wall)}" style="max-width:${VW}px" class="wall-drawing" font-family="sans-serif" font-size="11" data-wall="${esc(wall)}" data-f0="${f0}" data-ztop="${zTop}" data-s="${s}" data-pad="${pad}">`);
  out.push(`<text x="${pad}" y="20" font-size="14" font-weight="bold">${esc(t('Wall'))} ${esc(t(wall))} – ${Math.round(W)} × ${Math.round(H)} mm</text>`);
  // gable windows (1½) lie above the wall, in the gable framed with the roof
  const shown = openings[wall].filter((x) => !x.gable);
  for (const o of shown) out.push(`<rect x="${X(o.u0)}" y="${Z(zF + o.z1)}" width="${(o.u1 - o.u0) * s}" height="${(o.z1 - o.z0) * s}" fill="${o.kind === 'door' ? '#f3e6d8' : '#e3f0f7'}" stroke="#7a9bb0" stroke-dasharray="4 3"/>`);
  // the wet room board in place of the plasterboard on the side of a bathroom (generate/house/wetrooms.js)
  const wet = (model.layout.wetRooms ?? []).flatMap((r) => (r.boardOn ?? []).filter((x) => x.wall === wall).map((x) => ({ ...x, name: r.name })));
  for (const x of wet) out.push(`<rect class="wet-board" x="${X(x.u0).toFixed(1)}" y="${Z(zTop).toFixed(1)}" width="${((x.u1 - x.u0) * s).toFixed(1)}" height="${((zTop - zF) * s).toFixed(1)}" fill="#c9dcc6" fill-opacity="0.55" stroke="#5d8a52" stroke-width="0.6" stroke-dasharray="5 3"><title>${esc(t('wet room board (våtrumsskiva)'))} · ${esc(t(x.name))}</title></rect>`);
  for (const m of members) {
    const pinned = !!m.pinned;
    // a sloping member (a raked wall under the ceiling of a storey and a half) has its outline; the rest are rectangles
    const shape = m.poly ? `<polygon points="${m.poly.map(([u, z]) => `${X(u).toFixed(1)},${Z(z).toFixed(1)}`).join(' ')}"` : `<rect x="${X(m.u0)}" y="${Z(m.z1)}" width="${(m.u1 - m.u0) * s}" height="${(m.z1 - m.z0) * s}"`;
    out.push(`${shape} fill="${FILL[m.role] ?? '#e6c88f'}" stroke="${pinned ? '#c0392b' : '#5b4a2e'}" stroke-width="${pinned ? 1.6 : 0.7}" data-role="${m.role}" data-u0="${m.u0}"><title>${esc(t(m.name ?? m.role))} ${Math.round(m.u1 - m.u0)} × ${Math.round(m.z1 - m.z0)} · u ${Math.round(m.u0 - f0)}</title>${m.poly ? '</polygon>' : '</rect>'}`);
  }
  // the noggins behind what hangs on the wall (generate/house/fittings.js): between the studs, over the whole length
  const hung = (model.layout.fittings ?? []).filter((x) => x.wall === wall);
  const uprights = members.filter((m) => m.z1 - m.z0 > m.u1 - m.u0), at = (z) => uprights.filter((m) => m.z0 < zF + z && m.z1 > zF + z);
  // out to the stud at both ends
  const reach = (x, z) => [Math.max(f0, ...at(z).filter((m) => m.u0 <= x.u0 + 1).map((m) => m.u1)), Math.min(f1, ...at(z).filter((m) => m.u1 >= x.u1 - 1).map((m) => m.u0))];
  for (const x of hung) for (const z of x.rows) out.push(`<rect class="fitting" x="${X(reach(x, z)[0]).toFixed(1)}" y="${Z(zF + z + x.d / 2).toFixed(1)}" width="${(Math.max(0, reach(x, z)[1] - reach(x, z)[0]) * s).toFixed(1)}" height="${(x.d * s).toFixed(1)}" fill="#8e6bb0" fill-opacity="0.45" stroke="#6b4a8c" stroke-width="0.7" stroke-dasharray="4 2"><title>${esc(t('noggins'))} · ${esc(t(x.name))} · ${z} mm</title></rect>`);
  // electrical boxes (home_electrical_plans) and the holes and notches for their conduits (phase 10)
  const E = model.electrical;
  for (const x of (E?.boxes ?? []).filter((x) => x.wall === wall)) {
    const r = 34;
    out.push(`<rect x="${X(x.u - r)}" y="${Z(zF + x.z + r)}" width="${2 * r * s}" height="${2 * r * s}" fill="${x.ok ? '#fff' : '#e74c3c'}" stroke="#c0392b" stroke-width="0.9" data-box="${esc(x.id)}"><title>${esc(t('box'))} ${esc(x.id)} (${esc(t(x.type))}) · u ${Math.round(x.u - f0)} · ${Math.round(x.z)}${x.hit ? ` · ${esc(t('hits'))} ${esc(t(x.hit.toLowerCase()))}` : ''}</title></rect>`);
  }
  for (const x of (E?.holes ?? []).filter((x) => x.wall === wall)) {
    const cz = (x.z0 + x.z1) / 2, rr = Math.max(1.8, (x.d / 2) * s);
    out.push(x.kind === 'hole' ? `<circle cx="${X(x.u)}" cy="${Z(zF + cz)}" r="${rr}" fill="#fff" stroke="#c0392b" stroke-width="0.8"><title>${esc(t('hole'))} Ø ${x.d} ${esc(t('in the'))} ${esc(t(x.member.toLowerCase()))}</title></circle>`
      : `<rect x="${X(x.u) - rr}" y="${Z(zF + cz) - rr}" width="${2 * rr}" height="${2 * rr}" fill="#c0392b"><title>${esc(t('notch'))} ${x.d} ${esc(t('in the'))} ${esc(t(x.member.toLowerCase()))}</title></rect>`);
  }
  // the hold-downs at the ends of the braced panels (generate/house/holddowns.js)
  const holds = (model.layout.holdDowns ?? []).filter((x) => x.wall === wall).flatMap((x) => (x.at ?? []).map((u, i) => ({ u, dir: i ? -1 : 1, n: x.n, strap: x.straps?.[i]?.rod ? null : x.straps?.[i] }))).filter((x) => !x.strap);
  for (const x of holds) {
    out.push(`<path class="hold-down" d="M ${X(x.u).toFixed(1)} ${Z(zF + 390).toFixed(1)} V ${Z(zF + 48).toFixed(1)} h ${(x.dir * 9).toFixed(1)}" fill="none" stroke="#c0392b" stroke-width="2.4"><title>${esc(t('hold-down'))}${x.n > 1 ? ` × ${x.n}` : ''}</title></path>`);
    if (x.n > 1) out.push(`<text x="${(X(x.u) + x.dir * 7).toFixed(1)}" y="${Z(zF + 260).toFixed(1)}" font-size="9" fill="#c0392b" text-anchor="${x.dir > 0 ? 'start' : 'end'}">${x.n}×</text>`);
  }
  out.push(...wallJointMarks(model.layout, wall, members, { X, Z, s }));
  for (const o of shown) out.push(openingLabel(o, { x: X((o.u0 + o.u1) / 2), y: Z(zF + (o.z0 + o.z1) / 2), w: (o.u1 - o.u0) * s, h: (o.z1 - o.z0) * s }, t));
  // stud positions from the start of the wall (left edge of each vertical member), turned upright; labels that would
  // touch move apart, each with a line to its stud
  const verticals = [...new Set(members.filter((m) => m.z1 - m.z0 > m.u1 - m.u0).map((m) => Math.round(m.u0 - f0)))].sort((a, b) => a - b);
  out.push(`<line x1="${X(f0)}" y1="${yDim}" x2="${X(f1)}" y2="${yDim}" stroke="#333"/>`);
  const free = spread(verticals.map((u) => X(f0 + u))), place = free.map((x) => x + Math.max(0, 8 - (free[0] ?? 8)));   // within the sheet at the left
  verticals.forEach((u, i) => {
    const x = X(f0 + u), y = yDim + 12;
    out.push(`<path d="M ${x.toFixed(1)} ${yDim - 4} V ${yDim + 3} L ${place[i].toFixed(1)} ${y}" fill="none" stroke="#333" stroke-width="0.6"/>`);
    out.push(`<text transform="translate(${(place[i] - 3).toFixed(1)},${y + 2}) rotate(90)" font-size="10">${u}</text>`);
  });
  const sauna = saunaOnWall(model.layout, wall, { X, Z, s, zF, f0, x: pad, y: yEnd + 4 }, t); out.push(...sauna.shapes, sauna.legend);
  notes.forEach(([colour, l], i) => out.push(`<text x="${pad}" y="${yNotes + i * 13}" font-size="10"${colour ? ` fill="${colour}"` : ''}>${esc(l)}</text>`));
  out.push('</svg>');
  return out.join('');
}

/** Id, size, sill and header of an opening: on one line when it is wide enough, else on lines of their own, upright in a narrow one. */
function openingLabel(o, { x, y, w, h }, t) {
  const parts = [o.id, `${Math.round(o.u1 - o.u0)} × ${Math.round(o.z1 - o.z0)}`, ...(o.kind === 'window' ? [`${t('sill')} ${Math.round(o.z0)}`] : []), ...(o.header?.section ? [`${t('header')} ${o.header.plies > 1 ? `${o.header.plies} × ` : ''}${sec(o.header.section)}`] : [])], width = (l) => l.length * 5.6;
  const split = (room) => { const lines = []; for (const p of parts) if (lines.length && width(`${lines.at(-1)} · ${p}`) < room - 4) lines[lines.length - 1] += ` · ${p}`; else lines.push(p); return lines; };
  const fits = (lines, a, b) => lines.every((l) => width(l) <= a) && lines.length * 11.5 <= b, flat = split(w), turned = split(h), up = !fits(flat, w, h) && fits(turned, h, w), lines = up ? turned : flat;
  return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)})${up ? ' rotate(-90)' : ''}">${lines.map((l, i) => `<text x="0" y="${((i - (lines.length - 1) / 2) * 11.5 + 3.5).toFixed(1)}" text-anchor="middle" font-size="10" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(l)}</text>`).join('')}</g>`;
}

/** The notes under the drawing of a wall: [colour, text]. */
function wallNotes(wall, model, t) {
  const L = model.layout, mine = (list) => (list ?? []).filter((x) => x.wall === wall), wet = (L.wetRooms ?? []).filter((r) => mine(r.boardOn).length).map((r) => t(r.name)), hung = mine(L.fittings);
  return [
    ['', t('Dimensions in mm from the left end of the wall frame (seen from outside for the front wall); left edge of each stud.')],
    ...(mine(L.holdDowns).some((x) => (x.at ?? []).some((_, i) => !x.straps?.[i] || x.straps[i].rod)) ? [['#c0392b', L.wallAxes[wall]?.o[2] > 100 ? t('Red angle: hold-down (förankringsbeslag) on the end stud of a braced panel, on a rod through the floor and the block between the joists.') : t('Red angle: hold-down (förankringsbeslag) on the end stud of a braced panel, with its own anchor; see the construction details.')]] : []),
    ...(mine(model.electrical?.boxes).length ? [['#c0392b', t('Red: electrical boxes from the electrical plan (filled: hits the framing; in an exterior wall in the service cavity, in front of this frame), holes ○ and notches ■ for the conduits from above.')]] : []),
    ...(wet.length ? [['#3d6b33', `${t('Green: wet room board (våtrumsskiva) in place of the plasterboard on the side of the bathroom')} – ${[...new Set(wet)].join(', ')}`]] : []),
    ...(hung.length ? [['#6b4a8c', t('Purple: noggins 45 × 95 on the flat between the studs, flush with the side of the room, behind what hangs there')], ['#6b4a8c', [...new Set(hung.map((x) => `${t(x.name)}: ${x.rows.join(' / ')} mm`))].join('; ')]] : []),
  ];
}
