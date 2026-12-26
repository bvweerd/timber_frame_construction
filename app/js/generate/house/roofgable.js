// The gables of a roof: the windows above the gable walls, the exposed part of a gable (over a lower roof or an existing
// building) and the cladding up to the roof.
import { warmGable } from './gablewarm.js';
import { cladShape, windBarrier } from './facade.js';
import { underside } from './roofplan.js';
import { reportHeader, windowHeight } from '../common.js';
import { sizeHeader } from '../../structure/members.js';
import { clipBox } from '../../core/geometry.js';
import { ROLE } from '../../core/roles.js';
import { chordDepth } from './rooflayers.js';
import { studFrom } from './gableframe.js';

/**
 * The attic over a one-storey tie roof (R.gableAttic, tieroof.js): how high the sill of window o stands above the top
 * of the ceiling joists, and the height its frame must stay under at c in an insulated attic (the sloping
 * plasterboard, the collar ceiling).
 */
function inAttic(R, g, o) {
  const T = R.gableAttic;
  if (!T) return { up: 0, roof: () => Infinity };
  return { up: T.floor + (o.sill ?? R.HR.gable_window.sill_mm), roof: (c) => (T.warm ? Math.min(T.zc, g.zU(c) - T.lining / R.ca) : Infinity) };
}

/**
 * Windows in the gable of a storey and a half (`gable: true` on an opening of a gable wall of the top storey): above
 * the top plate of the wall, under the sloping ceiling; or in the gable of the attic over a one-storey
 * tie roof, on their sill above the attic floor. In the frame of the strip: { o, c0, c1, z0, z1 }.
 */
export function gableWindows(h, R, g, e) {
  const { b, H } = h, { s, zU } = g, a = e === 0 ? s.a0 : s.a1, out = [];
  for (const o of h.gableList ?? []) {
    const w = h.walls.find((x) => x.id === o.wall);
    if (!w) continue;
    const P = [w.a[0] + w.u[0] * (w.len / 2 + o.centre), w.a[1] + w.u[1] * (w.len / 2 + o.centre)], [aw, c] = R.F.ac(P);
    if (Math.abs(aw - a) > 1) continue;
    o.placed = true;
    const c0 = c - o.width / 2, c1 = c + o.width / 2, at = inAttic(R, g, o), z0 = H + at.up, z1 = z0 + windowHeight(o, h.rules);
    // for the lists, the drawings and the energy: the sill above the wall plate; a window of a cold attic
    Object.assign(o, { up: R.coldTie ? at.up + R.tieInfo.fl.depth : 0, cold: !!R.coldTie && !R.warm, attic: !!R.coldTie });
    const posts = (R.strip?.get(s.id)?.lines ?? []).map((l) => ({ c: l.c, p: l.posts[e === 0 ? 0 : l.posts.length - 1], ridge: l.kind === 'ridge', title: l.title, under: Math.min(zU(l.c - l.beam.width / 2), zU(l.c + l.beam.width / 2)) - l.beam.depth }));
    // a post over the window (linePosts → openings.js postOverOpening) stands on a header that carries it, with a
    // king (trimmer) stud and jack studs each side, as many as the studs under them in the wall below
    const on = posts.filter(({ p }) => p.gable === o.id), S = h.rules.structure;
    // the header runs under the whole post: jack studs out to its faces
    const minJacks = Math.max(1, ...(w.posts ?? []).filter((x) => x.wall.includes(`(beside gable window ${o.id},`)).map((x) => Math.round((2 * x.half) / 45) - 1),
      ...on.map(({ c: pc, p }) => Math.ceil(Math.max(c0 - (pc - p.pd / 2), pc + p.pd / 2 - c1, 0) / 45)));
    const hd = on.length ? sizeHeader({ S, cat: b.cat ?? h.b.cat, choice: 'auto', opening: o.width, wallDepth: 95, ts: 45, minJacks, load: { g: 0, q: 0, width: 0 }, snow: h.loads.snow, serviceClass: h.loads.serviceClass, safetyClass: h.loads.safetyClass, points: on.map(({ c: pc, p }) => ({ u: pc - c0, G: p.G ?? 0, Q: p.Q ?? 0 })) }) : null;
    const j = hd ? hd.jacks : 0, depth = hd?.depth || 95;
    const room = Math.min(at.roof(c0), at.roof(c1)) - 45;
    if (z1 > room) { b.message('error', `Gable window ${o.id}: its head stands ${Math.round(z1 - room)} mm too high for the ceiling of the storage attic; make it lower, lower its sill or move it to the middle of the gable.`, 'opening.gable'); continue; }
    if (Math.min(zU(c0 - 45 * (j + 1)), zU(c1 + 45 * (j + 1))) < z1 + depth + 50) { b.message('error', `Gable window ${o.id}: its head at ${Math.round(z1 - H)} mm above the wall plate does not fit under the sloping roof there${hd ? ` with the header that carries the ${on.map((x) => x.title.replace(/^./, (ch) => ch.toLowerCase())).join(' and the ')}` : ''}; make it lower or move it to the middle of the gable.`, 'opening.gable'); continue; }
    const low = on.find((x) => x.under - (z1 + depth) < 100);
    if (low) { b.message('error', `Gable window ${o.id}: the ${low.title.replace(/^./, (ch) => ch.toLowerCase())} ends over it, and its head with a header ${hd.section} under the post does not fit below the ${low.ridge ? 'ridge beam' : 'purlin'} (${Math.round(low.under - z1)} mm from the head to its underside); make the window lower or move it clear of the post.`, 'opening.gable'); continue; }
    const hit = posts.find(({ c: pc, p }) => p.gable !== o.id && c1 + 45 * (j + 1) > pc - p.pd / 2 - 10 && c0 - 45 * (j + 1) < pc + p.pd / 2 + 10);
    if (hit) { b.message('error', hit.ridge ? `Gable window ${o.id} is where the post of the ridge beam stands; move it to one side of the middle.` : `Gable window ${o.id} is where the post of a purlin stands; move it clear of the post.`, 'opening.gable'); continue; }
    if (c0 - 45 * (j + 1) < s.c0 + 200 || c1 + 45 * (j + 1) > s.c1 - 200) { b.message('error', `Gable window ${o.id} does not fit in the gable of wall ${o.wall}.`, 'opening.gable'); continue; }
    for (const { p } of on) p.zFoot = z1 + depth;
    out.push({ o, w, c0, c1, z0, z1, header: hd, jacks: j, on });
  }
  return out;
}

/**
 * A window in the gable framing: trimmer studs to the end rafter, a header, cripple studs above it. Under a post (a
 * purlin over the window): a header sized for its point load on jack studs, the post on the header.
 */
export function gableWindow(h, R, g, a, win, hr, e) {
  const { s, zU } = g, A = R.A, { c0: w0, c1: w1, z0, z1, jacks: j, header: hd } = win, aS = studFrom(a, e), foot = R.coldTie ? 'edge joist' : 'top plate', H = h.H, STRUCT = { groups: ['structural'] };
  const c0 = w0 - 45 * j, c1 = w1 + 45 * j;                 // the header runs over the jack studs
  const stud = (name, role, x0, x1, za, zb, key) => A.part(name, '45x95', [[aS, x0, za], [aS, x1, za], [aS, x1, zb(x1)], [aS, x0, zb(x0)]], [1, 0, 0], [0, 0, 1], { ...STRUCT, across: true, role, origin: `rule:roof.${role}`, element: `roof/${s.id}/gable/${win.o.id}/${key}`, length: Math.max(zb(x0), zb(x1)) - za, note: role === 'gableTrimmer' ? 'top cut sloping under the rafter' : undefined });
  if (hd) {
    reportHeader(h.b, { id: win.o.id, wall: win.o.wall, width: win.o.width, header: 'auto' }, hd, `, with the ${win.on.map((x) => x.title.replace(/^./, (ch) => ch.toLowerCase())).join(' and the ')} on it`);
    for (let i = 0; i < j; i++) for (const [x0, d] of [[w0 - 45 * (i + 1), -1], [w1 + 45 * i, 1]]) {
      stud('Gable jack stud', 'gableJack', x0, x0 + 45, H, () => z1, `jack${d}${i}`);
      A.screw([a + 22.5, x0 + 22.5, H + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_6', label: `gable stud – ${foot} (toe screws)` });
      // through the stud outside it (the next jack or the trimmer) into the jack
      for (const dz of [-300, 0, 300]) A.screw([a + 22.5, d < 0 ? x0 - 45 : x0 + 90, (H + z1) / 2 + dz], [0, -d, 0], { through: 45, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'gable stud – jack stud', pair: true });
    }
    // 2 × 45 on edge or limträ, in the depth of the gable framing (inward from the end rafter)
    const plies = hd.kind === 'solid' ? 2 : 1, t = hd.kind === 'solid' ? 45 : hd.width;
    for (let k = 0; k < plies; k++) {
      const a0 = e === 0 ? a + k * t : a + 45 - (k + 1) * t;
      if (k) for (let x = c0 + 150; x < c1 - 100; x += 300) for (const dz of [-hd.depth / 4, hd.depth / 4]) A.screw([e === 0 ? a0 + t : a0, x, z1 + hd.depth / 2 + dz], [e === 0 ? -1 : 1, 0, 0], { through: 45, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'gable window header – ply (nailed together)' });
      A.part(hd.kind === 'solid' ? 'Gable window header' : 'Gable window header (limträ)', hd.section, [[a0, c0, z1], [a0, c1, z1], [a0, c1, z1 + hd.depth], [a0, c0, z1 + hd.depth]], [1, 0, 0], [0, 1, 0], { groups: hd.groups, role: ROLE.gableHeader, origin: 'rule:roof.gableHeader', element: `roof/${s.id}/gable/${win.o.id}/header/${k}`, note: `carries the ${win.on.map((x) => x.title.replace(/^./, (ch) => ch.toLowerCase())).join(' and the ')} (point load)` });
    }
  }
  // a trimmer under the end of a purlin (or the ridge beam) stops under it, flat
  const beams = (R.strip?.get(s.id)?.lines ?? []).map((l) => ({ lo: l.c - l.beam.width / 2, hi: l.c + l.beam.width / 2, z: Math.min(zU(l.c - l.beam.width / 2), zU(l.c + l.beam.width / 2)) - l.beam.depth }));
  for (const [i, x0] of [[0, c0 - 45], [1, c1]]) {
    const under = beams.find((m) => x0 + 45 > m.lo - 1 && x0 < m.hi + 1);
    stud('Gable trimmer stud', 'gableTrimmer', x0, x0 + 45, H, under ? () => under.z : zU, `trimmer${i}`);
    A.screw([a + 22.5, x0 + 22.5, H + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_6', label: `gable stud – ${foot} (toe screws)` });
    if (under) A.screw([a + 22.5, x0 + 22.5, under.z - 40], [0, 0, 1], { through: 40, receive: 90, penetration: 40, type: 'structural_screw_6', label: 'gable stud – beam (toe screws)' });
    else A.screw([a + 22.5, x0 + 22.5, zU(x0 + 22.5) + hr / R.ca], [0, 0, -1], { through: hr / R.ca, receive: 200, penetration: 60, type: 'structural_screw_8', label: 'rafter – gable stud (from above)' });
  }
  // the end rafter spans over the window: the header only closes the frame for the window and the cladding
  if (!hd) A.part('Gable window header', '45x95', [[a, c0, z1], [a, c1, z1], [a, c1, z1 + 95], [a, c0, z1 + 95]], [1, 0, 0], [0, 1, 0], { ...STRUCT, role: ROLE.gableHeader, origin: 'rule:roof.gableHeader', element: `roof/${s.id}/gable/${win.o.id}/header`, note: 'not load-bearing: the end rafter spans over the window' });
  const zh = z1 + (hd?.depth || 95);
  // a window above the plate stands on a sill between the trimmers, on cripple studs
  if (z0 > H + 50) {
    A.part('Gable window sill', '45x95', [[aS, c0, z0 - 45], [aS, c1, z0 - 45], [aS, c1, z0], [aS, c0, z0]], [1, 0, 0], [0, 1, 0], { ...STRUCT, across: true, role: ROLE.gableHeader, origin: 'rule:roof.gableHeader', element: `roof/${s.id}/gable/${win.o.id}/sill`, note: 'flat, under the window' });
    for (const [x, d] of [[c0 - 45, 1], [c1 + 45, -1]]) A.screw([a + 22.5, x, z0 - 22.5], [0, d, 0], { through: 45, receive: c1 - c0, penetration: 45, type: 'structural_screw_5', label: 'gable trimmer – window sill', pair: true });
    const n = Math.max(1, Math.ceil((c1 - c0) / 600) - 1);
    for (let i = 1; i <= n; i++) {
      const c = c0 + (i * (c1 - c0)) / (n + 1);
      stud('Gable cripple stud', 'gableCripple', c - 22.5, c + 22.5, H, () => z0 - 45, `under${i}`);
      A.screw([a + 22.5, c, H + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_6', label: `gable stud – ${foot} (toe screws)` });
      A.screw([a + 22.5, c, z0], [0, 0, -1], { through: 45, receive: 95, penetration: 45, type: 'structural_screw_5', label: 'window sill – cripple stud', pair: true });
    }
  }
  for (const [x, d] of [[c0 - 45, 1], [c1 + 45, -1]]) for (const dz of hd ? [-hd.depth / 4, hd.depth / 4] : [0]) A.screw([a + 22.5, x, (z1 + zh) / 2 + dz], [0, d, 0], { through: 45, receive: hd ? c1 - c0 : 95, penetration: 50, type: hd ? 'structural_screw_6' : 'structural_screw_5', label: 'gable trimmer – header', pair: !hd });
  // cripple studs above the header, clear of the posts that stand on it
  const feet = (win.on ?? []).map(({ c: pc, p }) => [pc - p.pd / 2 - 5, pc + p.pd / 2 + 5]);
  for (let c = c0 + 300; c < c1 - 100; c += 600) {
    if (zU(c - 22.5) - zh < 150 || feet.some(([x0, x1]) => c + 22.5 > x0 && c - 22.5 < x1)) continue;
    stud('Gable cripple stud', 'gableCripple', c - 22.5, c + 22.5, zh, zU, `cripple${Math.round(c)}`);
    A.screw([a + 22.5, c, zh + 40], [0, 0, -1], { through: 40, receive: 45, penetration: 35, type: 'structural_screw_5', label: 'cripple stud – header (toe screws)' });
  }
}

/** Exposed part of a strip's gable at end e as convex pieces [c, z][] (z from the top plate to under the roof). */
export function exposure(h, R, g, e) {
  if (g.s.ends[e]?.existing) return [];            // against the existing building: no gable of its own
  const { H } = h, { s } = g, zU = (c) => g.zU(c) + (R.ridgeBeam ? 0 : chordDepth(R, s) / R.ca), nb = s.ends[e] ? h.strips[s.ends[e].strip] : null;
  const hN = nb && R.ridgeBeam ? R.strip.get(nb.id)?.rafter.depth ?? R.hT : nb && R.tie ? chordDepth(R, nb) : R.hT;
  const zN = nb ? (c) => underside(nb, H, R.tan)(c) + R.lift + (hN + R.build) / R.ca : null;
  const lowAt = (c, mid) => (nb && mid > s.ends[e].c0 && mid < s.ends[e].c1 ? Math.max(H, zN(c)) : H);
  // over a storey and a half with the floor as tie the gable walls run up to the rafters: only the part over the lower roof
  const [cLo, cHi] = R.tie && !R.coldTie && nb ? [Math.max(s.c0, s.ends[e].c0), Math.min(s.c1, s.ends[e].c1)] : [s.c0, s.c1];
  const cut = [cLo, cHi, (s.c0 + s.c1) / 2, ...(nb ? [s.ends[e].c0, s.ends[e].c1, (nb.c0 + nb.c1) / 2] : [])].filter((c) => c >= cLo && c <= cHi);
  const pts = [...new Set(cut.map((c) => Math.round(c)))].sort((p, q) => p - q), out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    let u = pts[i], v = pts[i + 1];
    const mid = (u + v) / 2, d = (c) => zU(c) - lowAt(c, mid);
    if (d(u) <= 1 && d(v) <= 1) { if (d(mid) <= 1) continue; }
    if (d(u) < 0 !== d(v) < 0) { const r = u + ((v - u) * d(u)) / (d(u) - d(v)); if (d(u) < 0) u = r; else v = r; }
    const q = [[u, lowAt(u, mid)], [v, lowAt(v, mid)], [v, zU(v)], [u, zU(u)]].filter((p, k, arr) => k === 0 || Math.abs(p[1] - arr[k - 1][1]) > 0.5 || Math.abs(p[0] - arr[k - 1][0]) > 0.5);
    if ((v - u) * (d(u) + d(v)) / 2 > 2e4) out.push(q);
  }
  return out;
}

/** The exposed gables: cladding as shapes, counted with the wind barrier (and gable studs for gable trusses). */
export function gables(h, R, g, out) {
  const { b } = h, { s } = g, A = R.A, ext = h.walls.find((w) => w.exterior);
  const lo = ext ? -Math.min(...ext.layers.map((l) => l.p)) : 0;
  for (const e of [0, 1]) {
    const a = e === 0 ? s.a0 : s.a1, dir = e === 0 ? -1 : 1;
    let m2 = 0;
    const polys = [];
    // (at a framed step the studs stand out over the lower roof: the cladding on them)
    const N = s.ends[e], out0 = (q) => { const m = (Math.min(...q.map((p) => p[0])) + Math.max(...q.map((p) => p[0]))) / 2; return g.stepOut?.[e] && m > N.c0 && m < N.c1 ? g.stepOut[e] : 0; };
    const wins = R.coldTie ? R.gableWins?.[e] ?? [] : R.ridgeBeam ? gableWindows({ ...h, b: { message() {}, cat: h.b.cat } }, R, g, e) : [];
    for (const q0 of exposure(h, R, g, e)) {
      // around the gable windows: strips beside them and the pieces above and under each
      const cs = [...new Set([Math.min(...q0.map((p) => p[0])), ...wins.flatMap((x) => [x.c0, x.c1]), Math.max(...q0.map((p) => p[0]))])].sort((x, y) => x - y);
      const pieces = cs.slice(1).flatMap((c1, i) => {
        const mid = (cs[i] + c1) / 2, win = wins.find((x) => mid > x.c0 && mid < x.c1);
        return [clipBox(q0, [cs[i], win ? win.z1 : -Infinity, c1, Infinity]), ...(win && win.z0 > h.H + 1 ? [clipBox(q0, [cs[i], -Infinity, c1, win.z0])] : [])];
      }).filter((q) => q.length && Math.max(...q.map((p) => p[0])) - Math.min(...q.map((p) => p[0])) > 1);
      polys.push(...pieces);
      for (const q of pieces) {
        cladShape(b, { name: 'Gable cladding', role: ROLE.cladding, poly: q.map(([c, z]) => A.p(a + (dir < 0 ? -lo : 0) + dir * out0(q), c, z)), n: R.F.along, axis: [0, 0, 1], t: Math.max(1, lo), colour: '#c8b48c', layer: 'cladding' }, A.d(dir, 0, 0));
        for (let i = 0; i < q.length; i++) { const p = q[i], r = q[(i + 1) % q.length]; m2 += (p[0] * r[1] - r[0] * p[1]) / 2; }
      }
    }
    m2 = Math.abs(m2) / 1e6;
    if (m2 < 0.05) continue;
    out.gable += m2;
    if (R.ridgeBeam && h.project.heated) warmGable(h, R, g, e, polys, m2, wins, out);
    const clad = ext?.layers.find((l) => l.kind === 'cladding');
    if (clad) b.quantity(`cladding_panel_${clad.board}`, m2, 'gables above the top plate');
    b.quantity(windBarrier(h.project).id, m2, 'gables above the top plate');
    b.quantity('batten_28x70', (m2 / 0.6) * 1.1, 'nailing battens of the cladding on the gables c/c 600');
    if ((R.ridgeBeam || R.tie) && s.ends[e] && !g.stepFramed?.[e]) b.quantity('gable_framing', m2, `stepped gable of roof strip ${s.id + 1} above the lower roof`);
  }
}
