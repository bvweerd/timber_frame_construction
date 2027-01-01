// Wall drawing (*väggritning*) per wall: the members seen from outside (front wall), with stud positions
// dimensioned from the start of the wall and the openings with their rough size and sill. Returns SVG as a string.
import { saunaLegend, saunaOnWall } from './saunadrawing.js';
import { esc } from './svgkit.js';
import { jointLinesHeight, jointLinesText, wallJointLines, wallJointMarks } from './wallmarks.js';

const FILL = { plate: '#d9b77a', stud: '#e6c88f', kingStud: '#cfa865', jackStud: '#dcb978', header: '#b98d4c', headCloser: '#d9b77a', crippleStud: '#e6c88f', sill: '#d9b77a', sillCripple: '#e6c88f', gableStud: '#efd6a6' };

/**
 * @param {string} wall wall id
 * @param {any} model the builder after generation
 * @param {(s: string) => string} [t] translation
 */
export function wallDrawing(wall, model, t = (s) => s) {
  const members = model.members?.get(wall) ?? [];
  if (!members.length) return '';
  const { zF, frames, openings } = model.layout;
  const [f0, f1] = frames[wall];
  const zTop = Math.max(...members.map((m) => m.z1));
  // one scale for all walls of the building: the longest wall is 900 px wide
  const longest = Math.max(...Object.values(frames).map(([a, c]) => c - a));
  const W = f1 - f0, H = zTop - zF, pad = 45, s = 900 / longest;
  const X = (u) => pad + (u - f0) * s, Z = (z) => pad + (zTop - z) * s;
  const joints = wallJointLines(model.layout, wall, f0, t, Math.floor(Math.max(W * s, 560) / 5)), base = (model.layout.fittings?.some((x) => x.wall === wall) ? 162 : 135) + saunaLegend(model.layout, wall);
  const out = [];
  // data-*: the scale, so the framing mode of the UI can turn a click into a place on the wall
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.max(W * s, 560) + 2 * pad} ${H * s + 2 * pad + base + Math.max(0, jointLinesHeight(joints) - 12)}" style="max-width:${Math.max(W * s, 560) + 2 * pad}px" class="wall-drawing" font-family="sans-serif" font-size="11" data-wall="${esc(wall)}" data-f0="${f0}" data-ztop="${zTop}" data-s="${s}" data-pad="${pad}">`);
  out.push(`<text x="${pad}" y="20" font-size="14" font-weight="bold">${esc(t('Wall'))} ${esc(t(wall))} – ${Math.round(W)} × ${Math.round(H)} mm</text>`);
  // gable windows (1½) lie above the wall, in the gable framed with the roof
  // id, size and sill on one line when the opening is wide enough, else on lines of their own
  const openingLabel = (o, w) => {
    const parts = [o.id, `${Math.round(o.u1 - o.u0)} × ${Math.round(o.z1 - o.z0)}`, ...(o.kind === 'window' ? [`${t('sill')} ${Math.round(o.z0)}`] : [])], lines = [];
    for (const x of parts) if (lines.length && `${lines.at(-1)} · ${x}`.length * 6 < w - 6) lines[lines.length - 1] += ` · ${x}`; else lines.push(x);
    const size = Math.min(11, Math.max(6.5, (w - 4) / (Math.max(...lines.map((l) => l.length)) * 0.56))), y = Z(zF + (o.z0 + o.z1) / 2) - ((lines.length - 1) * size * 1.15) / 2 + size * 0.35;
    return lines.map((l, i) => `<text x="${X((o.u0 + o.u1) / 2)}" y="${(y + i * size * 1.15).toFixed(1)}" text-anchor="middle" font-size="${size.toFixed(1)}" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(l)}</text>`).join('');
  };
  for (const o of openings[wall].filter((x) => !x.gable)) out.push(`<rect x="${X(o.u0)}" y="${Z(zF + o.z1)}" width="${(o.u1 - o.u0) * s}" height="${(o.z1 - o.z0) * s}" fill="${o.kind === 'door' ? '#f3e6d8' : '#e3f0f7'}" stroke="#7a9bb0" stroke-dasharray="4 3"/>`
    + openingLabel(o, (o.u1 - o.u0) * s));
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
  const holds = (model.layout.holdDowns ?? []).filter((x) => x.wall === wall).flatMap((x) => (x.at ?? []).map((u, i) => ({ u, dir: i ? -1 : 1, n: x.n, strap: x.straps?.[i] }))).filter((x) => !x.strap);
  for (const x of holds) {
    out.push(`<path class="hold-down" d="M ${X(x.u).toFixed(1)} ${Z(zF + 390).toFixed(1)} V ${Z(zF + 48).toFixed(1)} h ${(x.dir * 9).toFixed(1)}" fill="none" stroke="#c0392b" stroke-width="2.4"><title>${esc(t('hold-down'))}${x.n > 1 ? ` × ${x.n}` : ''}</title></path>`);
    if (x.n > 1) out.push(`<text x="${(X(x.u) + x.dir * 7).toFixed(1)}" y="${Z(zF + 260).toFixed(1)}" font-size="9" fill="#c0392b" text-anchor="${x.dir > 0 ? 'start' : 'end'}">${x.n}×</text>`);
  }
  out.push(...wallJointMarks(model.layout, wall, members, { X, Z, s }));
  // stud positions from the start of the wall (left edge of each vertical member)
  const verticals = [...new Set(members.filter((m) => m.z1 - m.z0 > m.u1 - m.u0).map((m) => Math.round(m.u0 - f0)))].sort((a, b) => a - b);
  const yDim = Z(zF) + 22;
  out.push(`<line x1="${X(f0)}" y1="${yDim}" x2="${X(f1)}" y2="${yDim}" stroke="#333"/>`);
  // labels turned upright; a label too close to the one before steps down a level (three levels), so none overlap
  let prevX = -Infinity, level = 0;
  verticals.forEach((u) => {
    const x = X(f0 + u);
    level = x - prevX < 11 ? (level + 1) % 3 : 0;
    prevX = x;
    const y = yDim + 8 + level * 26;
    out.push(`<line x1="${x}" y1="${yDim - 4}" x2="${x}" y2="${y}" stroke="#333" stroke-width="${level ? 0.3 : 0.8}"/>`);
    out.push(`<text transform="translate(${(x + 3).toFixed(1)},${y + 2}) rotate(90)" font-size="9">${u}</text>`);
  });
  out.push(`<text x="${pad}" y="${yDim + 104}" font-size="10">${esc(t('Dimensions in mm from the left end of the wall frame (seen from outside for the front wall); left edge of each stud.'))}</text>`);
  if (wet.length) out.push(`<text x="${pad}" y="${yDim + 132}" font-size="10" fill="#3d6b33">${esc(t('Green: wet room board (våtrumsskiva) in place of the plasterboard on the side of the bathroom'))} – ${esc([...new Set(wet.map((x) => t(x.name)))].join(', '))}</text>`);
  const sauna = saunaOnWall(model.layout, wall, { X, Z, s, zF, f0, x: pad, y: yDim + (hung.length ? 173 : 146) }, t); out.push(...sauna.shapes, sauna.legend);
  if (hung.length) out.push(`<text x="${pad}" y="${yDim + 146}" font-size="10" fill="#6b4a8c">${esc(t('Purple: noggins 45 × 95 on the flat between the studs, flush with the side of the room, behind what hangs there'))}</text><text x="${pad}" y="${yDim + 159}" font-size="10" fill="#6b4a8c">${esc([...new Set(hung.map((x) => `${t(x.name)}: ${x.rows.join(' / ')} mm`))].join('; '))}</text>`);
  if (holds.length) out.push(`<text x="${pad}" y="35" font-size="10" fill="#c0392b">${esc(model.layout.wallAxes[wall]?.o[2] > 100 ? t('Red angle: hold-down (förankringsbeslag) on the end stud of a braced panel, on a rod through the floor; the structural engineer designs what holds it there.') : t('Red angle: hold-down (förankringsbeslag) on the end stud of a braced panel, with its own anchor; see the construction details.'))}</text>`);
  if (E?.boxes?.some((x) => x.wall === wall)) out.push(`<text x="${pad}" y="${yDim + 118}" font-size="10" fill="#c0392b">${esc(t('Red: electrical boxes from the electrical plan (filled: hits the framing; in an exterior wall in the service cavity, in front of this frame), holes ○ and notches ■ for the conduits from above.'))}</text>`);
  // under the last of the other lines
  const yJoints = Math.max(yDim + 128, ...[...out.join('').matchAll(/<text x="45" y="([\d.]+)"/g)].map((m) => Number(m[1]) + 16));
  out.push(jointLinesText(joints, pad, yJoints));
  out.push('</svg>');
  return out.join('');
}
