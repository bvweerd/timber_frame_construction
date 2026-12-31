// Truss drawing (*takstolsritning*) of a site-built W truss: the members in the truss plane with their sections and
// cut lengths, the plywood gussets (dashed) with the number of nails per member end and face, the node positions
// dimensioned from the outside of the framing, and the cut list of one truss. For the jig on site and for the
// structural engineer who checks the truss. SVG string with data-s (px per mm) for the sheets.
import { ROLE } from '../core/roles.js';
import { esc, sec, template } from './svgkit.js';

/**
 * @param {any} T one entry of model.layout.trusses (sitetruss.js)
 * @param {(s: string) => string} [t]
 * @param {{ s?: number }} [o]
 */
export function trussDrawing(T, t = (x) => x, { s = 0.1 } = {}) {
  if (!T?.members?.length) return '';
  const tv = (k, v) => template(t, k, v);
  const pts = [...T.members, ...T.gussets].flatMap((m) => m.poly);
  const c0 = Math.min(...pts.map((p) => p[0])), c1 = Math.max(...pts.map((p) => p[0])), z0 = Math.min(...pts.map((p) => p[1])), z1 = Math.max(...pts.map((p) => p[1]));
  const pad = 40, top = 50;
  // cut list of one truss: equal members together
  const rows = [];
  for (const m of T.members) {
    const r = rows.find((x) => x.name === m.name && x.section === m.section && Math.abs(x.length - m.length) <= 2);
    if (r) r.n++; else rows.push({ name: m.name, section: m.section, cls: m.cls, length: m.length, n: 1 });
  }
  const W = (c1 - c0) * s + 2 * pad, Hd = (z1 - z0) * s, tableY = top + Hd + 70, H = tableY + 16 + rows.length * 14 + 100;
  const X = (c) => pad + (c - c0) * s, Y = (z) => top + (z1 - z) * s, P = (p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="truss-drawing" data-s="${s}" font-family="sans-serif" font-size="10">`];
  out.push(`<text x="12" y="16" font-size="13" font-weight="bold">${esc(tv(T.type === 'WW' ? 'Site-built double W truss, roof strip {n}: span {D} mm, {p}°, rise {r} mm to the underside of the top chord, c/c {sp}, {k} pieces' : 'Site-built W truss, roof strip {n}: span {D} mm, {p}°, rise {r} mm to the underside of the top chord, c/c {sp}, {k} pieces', { n: T.strip, D: Math.round(T.D), p: T.pitch, r: Math.round((T.D / 2) * Math.tan((T.pitch * Math.PI) / 180)), sp: T.spacing, k: T.count }))}</text>`);
  for (const m of T.members) out.push(`<polygon points="${m.poly.map(P).join(' ')}" fill="#e6c88f" stroke="#5b4a2e" stroke-width="0.6"><title>${esc(t(m.name))} ${sec(m.section)} L ${m.length}</title></polygon>`);
  for (const g of T.gussets) out.push(`<polygon points="${g.poly.map(P).join(' ')}" fill="#d9b87a" fill-opacity="0.35" stroke="#7a5a20" stroke-width="0.8" stroke-dasharray="4 2"/>`);
  for (const g of T.gussets) for (const n of g.nails) out.push(`<text x="${X(n.at[0]).toFixed(1)}" y="${(Y(n.at[1]) + 3).toFixed(1)}" text-anchor="middle" font-size="9" fill="#8a2b0c" paint-order="stroke" stroke="#fff" stroke-width="2">${n.n}</text>`);
  for (const [c, z] of T.braces ?? []) out.push(`<path d="M${(X(c) - 5).toFixed(1)} ${(Y(z) - 5).toFixed(1)}l10 10m0 -10l-10 10" stroke="#8a2b0c" stroke-width="1.4" fill="none"/>`);
  // member labels: section and cut length along the member
  T.members.forEach((m) => {
    const cx = m.poly.reduce((a, p) => a + p[0], 0) / m.poly.length, cz = m.poly.reduce((a, p) => a + p[1], 0) / m.poly.length;
    const far = m.poly.flatMap((p) => m.poly.map((q) => [p, q])).reduce((a, pq) => (Math.hypot(pq[0][0] - pq[1][0], pq[0][1] - pq[1][1]) > Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) ? pq : a));
    let ang = (Math.atan2(-(far[1][1] - far[0][1]), far[1][0] - far[0][0]) * 180) / Math.PI;
    if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    out.push(`<text transform="translate(${X(cx).toFixed(1)},${Y(cz).toFixed(1)}) rotate(${ang.toFixed(1)})" y="${m.role === ROLE.trussBottomChord ? 16 : -6}" text-anchor="middle" font-size="10" paint-order="stroke" stroke="#fff" stroke-width="2.5">${sec(m.section)} · ${m.length}</text>`);
  });
  // node positions from the outside of the framing at the left eaves: bottom chord (third points), top (quarter points, ridge)
  const dims = (y, cs, below) => {
    out.push(`<line x1="${X(cs[0])}" y1="${y}" x2="${X(cs.at(-1))}" y2="${y}" stroke="#333" stroke-width="0.5"/>`);
    cs.forEach((c, i) => {
      out.push(`<line x1="${X(c)}" y1="${y - 4}" x2="${X(c)}" y2="${y + 4}" stroke="#333" stroke-width="0.7"/>`);
      if (i) out.push(`<text x="${((X(c) + X(cs[i - 1])) / 2).toFixed(1)}" y="${below ? y + 11 : y - 3}" text-anchor="middle" font-size="9">${Math.round(c - cs[i - 1])}</text>`);
    });
  };
  const D = T.D;
  dims(Y(z0) + 14, [0, ...T.panels.bottom, D], true);
  dims(Y(z0) + 34, [0, D], true);
  dims(top - 6, [-T.ov, 0, ...T.panels.top, D / 2, D, D + T.ov].sort((p, q) => p - q), false);
  // a raised heel: its height from the top plate to the underside of the top chord at the outside of the framing
  if (T.heel > 0) {
    const x = X(0) - 10;
    out.push(`<line x1="${x}" y1="${Y(0)}" x2="${x}" y2="${Y(T.heel)}" stroke="#333" stroke-width="0.5"/>`);
    for (const z of [0, T.heel]) out.push(`<line x1="${x - 4}" y1="${Y(z)}" x2="${x + 4}" y2="${Y(z)}" stroke="#333" stroke-width="0.7"/>`);
    out.push(`<text transform="translate(${x - 3},${((Y(0) + Y(T.heel)) / 2).toFixed(1)}) rotate(-90)" text-anchor="middle" font-size="9">${T.heel}</text>`);
  }
  // an interior support: a triangle under the bottom chord at the wall, with its reaction
  if (T.support != null) {
    const x = X(T.support), y = Y(0);
    out.push(`<path d="M${x.toFixed(1)} ${y.toFixed(1)}l-6 10h12z" fill="none" stroke="#333" stroke-width="0.9"/>`);
    out.push(`<text x="${(x + 9).toFixed(1)}" y="${(y + 27).toFixed(1)}" font-size="9">${esc(tv('interior support, {r} kN', { r: T.supportR }))}</text>`);
  }
  // the cut list of one truss and the notes
  out.push(`<text x="${pad}" y="${tableY}" font-size="11" font-weight="bold">${esc(t('Cut list per truss'))}</text>`);
  rows.forEach((r, i) => out.push(`<text x="${pad}" y="${tableY + 16 + i * 14}" font-size="10">${r.n} × ${esc(t(r.name))} ${sec(r.section)} ${r.cls}, ${r.length} mm</text>`));
  const ny = tableY + 16 + rows.length * 14 + 8;
  const notes = [
    tv('Gussets: plywood {t} mm (konstruktionsplywood P30) on both faces, glued and nailed; the numbers are ring-shank nails 2.8 × 50 per member end and face, {a} in all per truss, staggered from the two faces.', { t: T.gusset, a: T.nailsPerTruss }),
    t('Build every truss in one jig on a flat floor; the joints on the system lines as drawn. The gable trusses stand on the gable walls and have studs instead of webs.'),
    ...(T.heel > 0 ? [tv('Raised heel: the underside of the top chord {e} mm above the top plate at the outside of the framing. The heel post stands on the end of the bottom chord over the wall plate; the heel diagonal from the top of the post to the bottom chord makes the heel a triangle. One gusset on each face covers the post, the diagonal and the chord ends.', { e: T.heel })] : []),
    ...(T.support != null ? [tv(T.king ? 'Interior support {c} mm from the eaves: the bottom chord bears on the wall; the king post over it carries the wall\'s share of the roof up to the ridge, its webs and chords checked for both signs of force.' : 'Interior support {c} mm from the eaves: a node of the bottom chord stands on the wall, its webs and chords checked for both signs of force.', { c: Math.round(T.support) })] : []),
    ...(T.braces?.length ? [t('× A web brace 45 × 95 along the house at the middle of the compression webs, flat on their edge, two screws per truss, with a diagonal at each end of the row.')] : []),
    t('Planning basis: a structural engineer (konstruktör) designs or checks the trusses before they are built.'),
  ];
  const per = Math.max(60, Math.floor((W - 2 * pad) / 4.8)), lines = notes.flatMap((n) => n.split(' ').reduce((ls, w) => { const l = ls[ls.length - 1]; if ((l + ' ' + w).length > per) ls.push(w); else ls[ls.length - 1] = l ? `${l} ${w}` : w; return ls; }, ['']));
  lines.forEach((n, i) => out.push(`<text x="${pad}" y="${ny + i * 12}" font-size="9">${esc(n)}</text>`));
  out.push('</svg>');
  return out.join('');
}
