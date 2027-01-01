// The fasteners of a wall on its drawing (layout.wallJoints, layout.holdDowns): the bolts, plugs or screws of the bottom
// plate, the screws and noggins over the top plate, and the steel straps, with a line of text for each kind under it.
import { esc, template } from './svgkit.js';

const BLUE = '#1f5fa8', RED = '#c0392b', LINE = 13;

/** The positions as a list from the start of the wall frame, wrapped. @param {number[]} us @param {number} f0 */
const places = (us, f0) => [...us].sort((a, b) => a - b).map((u) => Math.round(u - f0)).join(', ');
const apart = (us) => { const s = [...us].sort((a, b) => a - b); return Math.round(Math.max(0, ...s.slice(1).map((u, i) => u - s[i]))); };

/** The straps past the floor that start or end on this wall. */
const straps = (L, wall) => (L.wallJoints?.[wall]?.floorStraps ?? []);

/** The lines of text for one wall: [colour, text]. @param {any} L model.layout @param {string} wall @param {number} f0 @param {(k: string, v?: any) => string} t */
export function wallJointLines(L, wall, f0, t, wrap = 150) {
  const J = L.wallJoints?.[wall], tv = (k, v) => template(t, k, v), out = [];
  if (!J) return out;
  const add = (text, colour = BLUE) => { let l = ''; for (const w of text.split(' ')) { if (l && `${l} ${w}`.length > wrap) { out.push([colour, l]); l = `   ${w}`; } else l = l ? `${l} ${w}` : w; } out.push([colour, l]); };
  const n = J.foot?.u.length ?? 0;
  if (n && J.foot.kind === 'bolt') add(tv('● {n} anchor bolts in the bottom plate at {at}', { n, at: places(J.foot.u, f0) }));
  if (n && J.foot.kind === 'plug') add(tv('○ {n} hammer-in plugs in the bottom plate at {at}', { n, at: places(J.foot.u, f0) }));
  if (n && J.foot.kind === 'screw') add(tv('▼ {n} screws ø6 through the bottom plate and the floor into the timber under it, at most {s} apart', { n, s: apart(J.foot.u) }));
  if (J.sill) add(tv('● {n} anchors in the sill under this wall at {at}; the rim joist on the sill with {m} toe screws, at most {s} apart', { n: J.sill.length, at: places(J.sill, f0), m: J.rim.length, s: apart(J.rim) }));
  if (J.footNoggins) add(tv('Under the floor: {n} noggins 45 × 95 on the flat under the bottom plate, in the middle at {at}, an angle bracket at each end', { n: J.footNoggins.length, at: places(J.footNoggins, f0) }));
  if (J.top?.u.length) add(tv(J.top.rim ? '▲ {n} toe screws from the rim joist and the joists into the top plate, at most {s} apart' : '▲ {n} screws between the top plate and the timber over it, at most {s} apart', { n: J.top.u.length, s: apart(J.top.u) }));
  if (J.topNoggins) add(tv('Over the top plate: {n} noggins 45 × 95 on the flat, in the middle at {at}, an angle bracket at each end', { n: J.topNoggins.length, at: places(J.topNoggins, f0) }));
  if (J.straps) add(tv('Blue line: {n} steel straps 40 × 2 over a stud from the top plate to the bottom plate, at {at}', { n: J.straps.length, at: places(J.straps, f0) }));
  const S = straps(L, wall);
  if (S.length) add(tv(S[0].up ? 'Red line: {n} steel straps 40 × 2 from the stud here past the floor onto the stud below, at {at}, {nails} anchor nails 4.0 × 40 in each end' : 'Red line: {n} steel straps 40 × 2 from the storey above come down on the stud at {at}, {nails} anchor nails 4.0 × 40 in each end', { n: S.length, at: places(S.map((x) => x.u), f0), nails: [...new Set(S.map((x) => x.n))].sort((a, b) => a - b).join(' / ') }), RED);
  return out;
}

/** The marks on the wall: small signs on the plates, the noggins as boxes, the straps as lines. @returns {string[]} */
export function wallJointMarks(L, wall, members, { X, Z, s }) {
  const J = L.wallJoints?.[wall], out = [];
  if (!J) return out;
  const plates = (r) => members.filter((m) => m.role === r), foot = Math.min(...members.map((m) => m.z0)), over = (u) => { const m = plates('topPlate').find((x) => u >= x.u0 - 1 && u <= x.u1 + 1); if (!m) return Math.max(...members.map((x) => x.z1)); if (!m.poly) return m.z1; const [, , b, a] = m.poly; return a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0] || 1); };
  const y0 = Z(foot + 22), tri = (x, y, d) => `<path class="joint-screw" d="M ${(x - 2.4).toFixed(1)} ${(y - 2 * d).toFixed(1)} h 4.8 l -2.4 ${(4 * d).toFixed(1)} z" fill="${BLUE}"/>`;
  const box = (u, z, up) => `<rect class="joint-noggin" x="${X(u - 47.5).toFixed(1)}" y="${(Z(z) - (up ? 45 * s + 0.5 : -0.5)).toFixed(1)}" width="${(95 * s).toFixed(1)}" height="${(45 * s).toFixed(1)}" fill="#fff" stroke="${BLUE}" stroke-width="0.9"/>`;
  for (const u of J.foot?.u ?? []) out.push(J.foot.kind === 'screw' ? tri(X(u), y0, 1) : `<circle class="anchor-${J.foot.kind}" cx="${X(u).toFixed(1)}" cy="${y0.toFixed(1)}" r="2.6" fill="${J.foot.kind === 'bolt' ? BLUE : '#fff'}" stroke="${BLUE}" stroke-width="0.9"/>`);
  for (const u of J.sill ?? []) out.push(`<circle class="anchor-sill" cx="${X(u).toFixed(1)}" cy="${(Z(foot) + 6).toFixed(1)}" r="2.6" fill="${BLUE}"/>`);
  for (const u of J.top?.u ?? []) out.push(tri(X(u), Z(over(u) - 22), -1));
  for (const u of J.topNoggins ?? []) out.push(box(u, over(u), true));
  for (const u of J.footNoggins ?? []) out.push(box(u, foot, false));
  for (const u of J.straps ?? []) out.push(`<path class="steel-strap" d="M ${X(u).toFixed(1)} ${Z(over(u)).toFixed(1)} V ${Z(foot).toFixed(1)}" stroke="${BLUE}" stroke-width="1.6"/>`);
  for (const x of straps(L, wall)) out.push(`<path class="floor-strap" d="M ${X(x.u).toFixed(1)} ${(x.up ? Z(foot + x.reach) : Z(over(x.u) - x.reach)).toFixed(1)} V ${(x.up ? Z(foot) + 7 : Z(over(x.u)) - 7).toFixed(1)}" stroke="${RED}" stroke-width="2.6"/>`);
  return out;
}

/** The height the lines take on the drawing (px). */
export const jointLinesHeight = (lines) => (lines.length ? 6 + LINE * lines.length : 0);
/** The lines as SVG text from (x, y) down. */
export const jointLinesText = (lines, x, y) => lines.map(([c, l], i) => `<text x="${x}" y="${(y + LINE * i).toFixed(1)}" font-size="10" fill="${c}" xml:space="preserve">${esc(l)}</text>`).join('');
