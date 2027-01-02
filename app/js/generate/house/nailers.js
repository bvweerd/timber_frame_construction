// The level nailing battens (*spikläkt*) behind standing boards: 28 × 70 c/c 600 across the studs, screwed through the wind
// barrier into every stud they cross, so every board has a batten behind it every 600 mm and near its ends; the cavity
// between them is the ventilated gap of at least 25 mm (Svenskt Trä, Lockläkt – monteringsanvisning, after AMA Hus HSD.16).
import { extent } from './plan.js';
import { splitAt, topMin } from './frame.js';
import { roofUnderAt } from './roofplan.js';
import { ROLE } from '../../core/roles.js';

/** @param {any} h @param {any} w wall @param {any} A wall axes @param {any} l the cavity layer @param {any[]} opens @param {any} frame the outermost frame layer @param {any[]} behind its members @param {number} [H] top @param {number} [z00] bottom */
export function nailers(h, w, A, l, opens, frame, behind, H = h.H, z00 = 0) {
  const { b } = h, F = h.rules.framing.facade, sec = l.battens, [t, wd] = sec.split('x').map(Number), half = wd / 2, T = h.rules.framing.opening_trim.casing_mm;
  const sheet = w.layers.find((x) => (x.kind === 'sheet' || x.wind) && x.q <= 0.01 && x.p < 0), through = t + (sheet ? sheet.t : 0);
  const [u0, u1] = extent(w, l), [g0, g1] = extent(w, frame), f0 = Math.max(g0, u0), f1 = Math.min(g1, u1), max = b.cat.maxLengthOf('battens', sec) - 20;
  // how high the wall goes at u: its raked top, the underside of the rafters or trusses
  const topOf = (u) => Math.min(H, w.top ? topMin(w, u, u) : H, w.roofUnder ? Math.min(...[l.p, l.q].map((v) => { const [x, y] = A.p(u, v, 0); return roofUnderAt(w.roofUnder, x, y); })) : H);
  const upright = behind.filter((m) => m.u1 - m.u0 <= 150 && m.z1 - m.z0 > m.u1 - m.u0), centres = upright.map((m) => (m.u0 + m.u1) / 2).sort((p, q) => p - q);
  const hi = Math.max(...Array.from({ length: 41 }, (_, i) => topOf(f0 + ((f1 - f0) * i) / 40))), first = z00 + F.end_mm, last = hi - F.end_mm;
  const n = Math.max(1, Math.ceil((last - first) / F.nailer_spacing_mm)), rows = last > first ? Array.from({ length: n + 1 }, (_, i) => ({ z: first + ((last - first) * i) / n, a: f0, e: f1 })) : [{ z: (z00 + hi) / 2, a: f0, e: f1 }];
  // the ends of the boards over and under a window or door
  for (const o of opens) for (const z of [o.z1 + T + half + 15, o.z0 - T - half - 15]) if (z > first && z < last && !rows.some((r) => r.a === f0 && Math.abs(r.z - z) < wd + 60)) rows.push({ z, a: Math.max(f0, o.u0 - 300), e: Math.min(f1, o.u1 + 300) });
  // the screws [u, z, depth of the timber] of a batten over [p, q] at z: two in every stud; without two studs in the plate,
  // header or sill it lies over, else in the rim joist of the floor
  const tip = l.p + through + 38, on = behind.filter((m) => m.v0 == null || (m.v0 <= tip && m.v1 >= tip));
  const fixings = (p, q, z) => {
    const out = [], span = (m, u) => { const [lo, up] = bandAt(m, u), y0 = Math.max(lo, z - half), y1 = Math.min(up, z + half); return y1 - y0 < 20 ? null : [y0, y1]; };
    let hits = 0;
    for (const m of on) {
      const top = m.poly ? m.z1 - Math.abs(m.poly[3][1] - m.poly[2][1]) : m.z1, x0 = Math.max(m.u0, p), x1 = Math.min(m.u1, q), y0 = Math.max(m.z0, z - half), y1 = Math.min(top, z + half);
      if (!upright.includes(m) || x1 - x0 < 20 || y1 - y0 < 20) continue;
      hits++;
      const dy = Math.min(17, (y1 - y0) / 2 - 10);
      for (const s of dy > 8 ? [-dy, dy] : [0]) out.push([(x0 + x1) / 2, (y0 + y1) / 2 + s, frame.t]);
    }
    if (hits > 1) return out;
    const along = (x0, x1, at, receive) => { const n = Math.max(2, Math.ceil((x1 - x0) / 600)), had = out.length; for (let i = 0; i < n; i++) { const u = x0 + ((i + 0.5) * (x1 - x0)) / n, y = at(u); if (y != null) out.push([u, y, receive]); } return out.length > had; };
    const flat = on.filter((m) => !upright.includes(m)).map((m) => ({ m, x0: Math.max(m.u0, p), x1: Math.min(m.u1, q) })).filter((r) => r.x1 - r.x0 > 60);
    if (!flat.some(({ m, x0, x1 }) => along(x0, x1, (u) => { const y = span(m, u); return y && (y[0] + y[1]) / 2; }, frame.t)) && (w.top ? z < 0 : z > h.H || z < 0)) along(p, q, () => z, 45);
    return out;
  };
  const done = [];
  for (const { z, a, e } of rows) {
    let pieces = [[a, e]];
    for (const o of opens) if (z + half > o.z0 && z - half < o.z1) pieces = pieces.flatMap(([p, q]) => (p < o.u1 && q > o.u0 ? [[p, o.u0], [o.u1, q]] : [[p, q]]));
    for (const d of done) if (Math.abs(d.z - z) < wd) pieces = pieces.flatMap(([p, q]) => (p < d.q && q > d.p ? [[p, d.p], [d.q, q]] : [[p, q]]));
    if (w.top || w.roofUnder) pieces = pieces.flatMap(([p, q]) => under(p, q, (u) => topOf(u) >= z + half));
    for (const [p, q] of pieces.filter(([x, y]) => y - x > 150).flatMap(([x, y]) => splitAt(x, y, max, centres))) {
      // a short end with no stud behind it moves up or down onto the plate; with nothing at all behind it, it is left out
      const tries = [z, z + 60, z - 60].map((y) => ({ y, at: y === z || topOf(p) >= y + half && topOf(q) >= y + half ? fixings(p, q, y) : [] })), use = tries.find((x) => x.at.length);
      if (!use) continue;
      done.push({ z: use.y, p, q });
      A.box('Cavity batten', sec, [p, l.p, use.y - half], [q, l.q, use.y + half], { groups: ['battens'], role: ROLE.cavityBatten, origin: 'rule:wall.cavityBatten', element: `wall/${w.id}/cavity/${Math.round(z)}/${Math.round(p)}` });
      for (const [u, y, receive] of use.at) A.screw([u, l.p, y], [0, 1, 0], { through, receive, penetration: 40, type: 'structural_screw_5', label: 'cavity batten – stud (through the wind barrier)' });
    }
  }
}

/** Bottom and top of a member of the frame at u: a sloping top plate is a band, not its bounding box. */
function bandAt(m, u) {
  if (!m.poly) return [m.z0, m.z1];
  const f = (u - m.poly[0][0]) / (m.poly[1][0] - m.poly[0][0]);
  return [m.poly[0][1] + (m.poly[1][1] - m.poly[0][1]) * f, m.poly[3][1] + (m.poly[2][1] - m.poly[3][1]) * f];
}

/** The parts of [p, q] where ok(u), in steps of 20 mm. @param {number} p @param {number} q @param {(u: number) => boolean} ok @returns {number[][]} */
function under(p, q, ok) {
  const out = []; let from = null;
  for (let u = p; ; u = Math.min(q, u + 20)) {
    const good = ok(u);
    if (good && from == null) from = u;
    if (from != null && (!good || u === q)) { out.push([from, good ? u : u - 20]); from = null; }
    if (u === q) return out;
  }
}
