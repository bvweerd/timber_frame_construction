// The framing of a gable above its wall (roofgable.js, tieroof.js): seen from outside without the cladding, the studs
// numbered with their place from the end of the wall and their length to the long point, the windows with their rough
// size and the height of the sill; for an insulated storage attic the cross battens seen from inside. Pure; SVG.
import { viewFrame, project, bbox } from './project2d.js';
import { ROLE } from '../core/roles.js';
import { colourOf } from '../core/model.js';
import { esc, sec } from './svgkit.js';

const UPRIGHT = new Set([ROLE.gableStud, ROLE.gableTrimmer, ROLE.gableJack, ROLE.gableCripple]), OWN = new Set([...UPRIGHT, ROLE.gableHeader]);
const BATTENS = /^(Cross batten of the gable|Batten round a gable window)$/;
/** Members that share the plane of the gable, drawn for the context. */
const NEAR = new Set([ROLE.rafter, ROLE.edgeJoist, ROLE.ridgeBeam, ROLE.purlin]);

const STEP = /^roof\/(\d+)\/step\/([01])\//;
/** Where a gable at the low or high end (sd) of a ridge along x (k 0) or y looks out to, and in to. */
const sides = (k, sd) => ({ dir: k ? (sd < 0 ? 'S' : 'N') : (sd < 0 ? 'W' : 'E'), inward: k ? (sd < 0 ? 'N' : 'S') : (sd < 0 ? 'E' : 'W') });

/** The gables that are framed with studs: the side they look out to, their plane, their members. @param {any} model */
export function gablesOf(model) {
  const R = model.layout?.roofRects?.[0];
  if (!R) return [];
  const k = Math.abs(R.ridge[1][0] - R.ridge[0][0]) > 1 ? 0 : 1, own = model.parts.filter((d) => OWN.has(d.role) && !STEP.test(d.element ?? '')), mid = (R.ridge[0][k] + R.ridge[1][k]) / 2;
  const ends = [-1, 1].map((sd) => {
    const parts = own.filter((d) => Math.sign(d.mid[k] - mid) === sd), out = Math.max(...parts.flatMap((d) => [...d.bottom, ...d.top]).map((p) => p[k] * sd));
    // several roof strips: the gable furthest out
    return { ...sides(k, sd), k, sd, out, parts: parts.filter((d) => d.mid[k] * sd > out - 120) };
  }).filter((g) => g.parts.length);
  // the gables at a step between two roof strips (stepgable.js), above the lower roof
  const steps = new Map();
  for (const d of model.parts) { const m = STEP.exec(d.element ?? ''); if (m) steps.set(m[0], [...(steps.get(m[0]) ?? []), d]); }
  return [...ends, ...[...steps].map(([key, parts]) => {
    const [, strip, e] = STEP.exec(key).map(Number), sd = e ? 1 : -1;
    return { ...sides(k, sd), k, sd, out: Math.max(...parts.flatMap((d) => [...d.bottom, ...d.top]).map((p) => p[k] * sd)), parts, step: { strip, rect: model.layout.roofRects[strip] } };
  })];
}

/**
 * One gable: its framing from outside, or (battens) the cross battens of the storage attic from inside.
 * @param {any} model @param {any} G one of gablesOf(model) @param {(s: string) => string} [t] @param {{ s?: number, battens?: boolean }} [o]
 */
export function gableDrawing(model, G, t = (x) => x, { s = 0.08, battens = false } = {}) {
  const F = viewFrame(battens ? G.inward : G.dir), L = model.layout;
  const at = (d) => d.mid[G.k] * G.sd > G.out - 260, inn = battens ? model.parts.filter((d) => BATTENS.test(d.name) && at(d)) : [];
  if (battens && !inn.length) return '';
  // (at a step the end rafters of both strips)
  const near = G.step ? model.parts.filter((d) => d.role === ROLE.rafter && Math.abs(d.mid[G.k] * G.sd - G.out + 60) < 110) : model.parts.filter((d) => NEAR.has(d.role) && Math.max(...[...d.bottom, ...d.top].map((p) => p[G.k] * G.sd)) > G.out - 10 && [ROLE.rafter, ROLE.edgeJoist].includes(d.role));
  const view = (list) => list.map((d) => ({ d, ...project(d, F) })).filter((x) => x.poly.length).sort((a, b) => a.near - b.near);
  const own = view(G.parts), ctx = view(near), main = battens ? view(inn) : own;
  // measured from the outside of the framing at the left end of the drawing
  const walls = Object.keys(L.wallAxes).filter((w) => L.exterior[w] && Math.abs((L.wallAxes[w].v[G.k] ?? 0) * G.sd + 1) < 0.01 && Math.abs(L.wallAxes[w].o[G.k] * G.sd - G.out) < 5);
  const ends = G.step ? G.step.rect.frame.map((p) => p[0] * F.r[0] + p[1] * F.r[1]) : walls.flatMap((w) => L.frames[w].map((u) => (L.wallAxes[w].o[0] + L.wallAxes[w].u[0] * u) * F.r[0] + (L.wallAxes[w].o[1] + L.wallAxes[w].u[1] * u) * F.r[1]));
  const [x0, z0, x1, z1] = bbox([...own, ...ctx].map((x) => x.poly)), from = ends.length ? Math.min(...ends) : x0;
  const pad = 40, W = Math.max((x1 - x0) * s + 2 * pad, 520), H = (z1 - z0) * s + 2 * pad + 70;
  const X = (x) => pad + (x - x0) * s, Z = (z) => pad + 6 + (z1 - z) * s, P = (p) => `${X(p[0]).toFixed(1)},${Z(p[1]).toFixed(1)}`;
  const names = { N: 'north', E: 'east', S: 'south', W: 'west' }, title = battens ? 'Gable: cross battens of the storage attic' : G.step ? 'Gable at the step between two roof strips: framing seen from outside' : 'Gable: framing seen from outside';
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" class="gable" data-s="${s}" font-family="sans-serif" font-size="10">`,
    `<text x="12" y="18" font-size="14" font-weight="bold">${esc(t(title))} (${esc(t(`seen from the ${names[battens ? G.inward : G.dir]}`))})</text>`];
  const draw = (x, fill, stroke, w) => out.push(`<polygon points="${x.poly.map(P).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"><title>${esc(t(x.d.name))} ${sec(x.d.section)}</title></polygon>`);
  for (const x of ctx) draw(x, '#f4f4f4', '#999', 0.4);
  if (battens) for (const x of own) draw(x, '#f1f1f1', '#b5b5b5', 0.3);
  for (const x of main) draw(x, colourOf(model, x.d), '#4d4d4d', 0.5);
  // the windows: rough size, and the sill above the top of the wall or the joists the studs stand on
  const foot = Math.min(...own.filter((x) => UPRIGHT.has(x.d.role)).map((x) => bbox([x.poly])[1]));
  for (const w of walls) for (const o of (L.openings[w] ?? []).filter((q) => q.gable)) {
    const A = L.wallAxes[w], v = [o.u0, o.u1].map((u) => (A.o[0] + A.u[0] * u) * F.r[0] + (A.o[1] + A.u[1] * u) * F.r[1]).sort((a, b) => a - b), zs = A.o[2] + o.z0, zh = A.o[2] + o.z1;
    out.push(`<rect x="${X(v[0]).toFixed(1)}" y="${Z(zh).toFixed(1)}" width="${((v[1] - v[0]) * s).toFixed(1)}" height="${((zh - zs) * s).toFixed(1)}" fill="#e3f0f7" stroke="#7a9bb0" stroke-dasharray="4 3"/>`);
    [o.id, `${Math.round(o.width)} × ${Math.round(o.z1 - o.z0)}`, `${t('sill')} +${Math.round(zs - foot)}`].forEach((l, i) => out.push(`<text x="${X((v[0] + v[1]) / 2).toFixed(1)}" y="${(Z((zs + zh) / 2) + (i - 0.6) * 11).toFixed(1)}" text-anchor="middle" font-size="9">${esc(l)}</text>`));
  }
  if (!battens) {
    // the uprights that stand on the wall: the place of the left edge, and the length to the long point along each
    const seen = new Set();
    for (const x of own.filter((q) => UPRIGHT.has(q.d.role)).sort((a, b) => a.poly[0][0] - b.poly[0][0])) {
      const [a, b, c, d] = bbox([x.poly]), xm = X((a + c) / 2), len = Math.round(d - b);
      if (len * s > 34) out.push(`<text transform="translate(${(xm - 6).toFixed(1)} ${Z((b + d) / 2).toFixed(1)}) rotate(-90)" text-anchor="middle" font-size="8" paint-order="stroke" stroke="#fff" stroke-width="2">${len}</text>`);
      if ((b > foot + 1 && !G.step) || seen.has(Math.round(a))) continue;
      seen.add(Math.round(a));
      out.push(`<text transform="translate(${(xm + 3).toFixed(1)} ${(Z(z0) + 8).toFixed(1)}) rotate(-90)" text-anchor="end" font-size="8">${Math.round(a - from)}</text>`);
    }
  }
  const kinds = [...new Set(main.map((x) => `${t(x.d.name)} ${sec(x.d.section)}`))];
  out.push(`<text x="${pad}" y="${(Z(z0) + 50).toFixed(1)}" font-size="9">${esc(battens ? `${kinds.join(' · ')} · c/c 600` : t('Under the studs: the left edge from the outside of the framing; along them: the length to the long point (mm).'))}</text>`);
  if (!battens) out.push(`<text x="${pad}" y="${(Z(z0) + 62).toFixed(1)}" font-size="9">${esc(kinds.join(' · '))}</text>`);
  out.push('</svg>');
  return out.join('');
}
