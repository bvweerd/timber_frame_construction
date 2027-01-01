// Openings of a house: per wall in local coordinates (u along the wall, z from the top of the slab), door height
// and window sill by the rules, the header and its jack studs by calculation (structure/members.js) on the load
// the wall carries: the eaves walls the half truss span + overhang of roof, snow and ceiling, the gable walls a
// half truss spacing, interior walls only their own weight (the trusses span the whole house). An opening that does
// not fit is reported and not framed – never moved. The load widths follow the roof strips (roofplan.js).
import { drift, snow } from '../../structure/loads.js';
import { HEADER_KINDS, sizeHeader } from '../../structure/members.js';
import { reportHeader, windowHeight } from '../common.js';
import { extent, refOf } from './plan.js';
import { plyScrews } from './planks.js';
import { parseSize } from '../../core/catalog.js';
import { topMin } from './frame.js';
import { tributary as roofTributary, underside } from './roofplan.js';
import { sideStuds } from './stability.js';
import { kingsCramped } from './studends.js';
import { solarLoad } from './solar.js';
import { restOver } from './loadpath.js';

/** Loads on the roof and the classes of the calculation. @param {any} h house context (index.js) */
export function houseLoads(h) {
  const { project, rules } = h, B = project.building, S = rules.structure;
  const sk = project.site?.snowLoad ?? S.snow.default_sk, held = (project.heated && B.roof.snowGuard !== false) || B.storeys?.some((s) => s.dormers?.length),
    sn = snow(S, sk, B.roof.pitch, !!held);
  roofDrift(h, sn);
  const ca = Math.cos((B.roof.pitch * Math.PI) / 180);
  const gSolar = solarLoad(rules, B.roof) / ca;       // not counted where the dead load holds the roof down (stability.js)
  const gRoof = (S.dead_loads.roof[B.roof.covering] ?? S.dead_loads.roof.concrete_tiles) / ca + gSolar + (project.heated ? S.dead_loads.ceiling.insulated : 0);
  const serviceClass = project.heated ? 1 : 2, safetyClass = project.settings.safetyClass ?? S.safety.default_class;
  // span of the trusses: the depth of each roof strip across the ridge (roofplan.js)
  const span = Math.max(0, ...h.strips.map((s) => s.c1 - s.c0));
  return { sk, snow: sn, gRoof, gSolar, serviceClass, safetyClass, span };
}

/** The product of an opening: a window that tilts and turns (opens 'tilt_turn') is a unit of its own, unless it is fire-rated and fixed. @param {any} o */
const productOf = (o) => (o.kind === 'window' && o.opens === 'tilt_turn' && !o.fireRated ? 'window_tilt_turn' : o.product);

/**
 * Snow drifted against a higher roof strip or an existing building: raises the snow load sn.s (kN/m² of plan). It lies in
 * a zone along the step; the app counts it on the whole roof, on the safe side, and says so.
 */
function roofDrift(h, sn) {
  const { b, project, rules } = h, S = rules.structure, roof = project.building.roof, tan = Math.tan((roof.pitch * Math.PI) / 180), all = [];
  // a lean-to roof: the existing building stands over its high side, the roof falls away from it
  const lean = h.strips[0]?.lean;
  if (lean && roof.existingAbove == null) b.message('info', `Snow: the lean-to roof is high against the existing building (wall ${lean.wall}); when that is higher, snow drifts against it and slides off its roof (EN 1991-1-3 5.3.6). Enter how much higher it is (Roof) and the app counts it.`, 'roof.drift');
  else if (lean) all.push({ d: drift(S, { sk: sn.sk, h: roof.existingAbove / 1000, b1: S.snow.drift.existing_width_m, b2: (h.strips[0].c1 - h.strips[0].c0) / 1000, slides: true }), what: `the existing building, ${roof.existingAbove} mm higher` });
  for (const s of h.strips) for (const e of s.ends) {
    if (e?.existing) {
      if (roof.existingAbove == null) { b.message('info', `Snow: the roof ends against the existing building (wall ${e.existing}); when that is higher, snow drifts against it (EN 1991-1-3 5.3.6). Enter how much higher it is (Roof) and the app counts it.`, 'roof.drift'); continue; }
      all.push({ d: drift(S, { sk: sn.sk, h: roof.existingAbove / 1000, b1: S.snow.drift.existing_width_m, b2: (s.a1 - s.a0) / 1000, slides: true }), what: `the existing building, ${roof.existingAbove} mm higher` });
    } else if (e) {
      const t = h.strips[e.strip], top = (x, c) => underside(x, 0, tan)(c), step = Array.from({ length: 21 }, (_, i) => e.c0 + ((e.c1 - e.c0) * i) / 20).reduce((a, c) => a + Math.max(0, top(t, c) - top(s, c)), 0) / 21;
      all.push({ d: drift(S, { sk: sn.sk, h: step / 1000, b1: (t.a1 - t.a0) / 1000, b2: (s.a1 - s.a0) / 1000 }), what: `roof strip ${t.id + 1}, on average ${Math.round(step)} mm higher` });
    }
  }
  const w = all.filter((x) => x.d && x.d.s > sn.s).sort((x, y) => y.d.s - x.d.s)[0];
  if (!w) return;
  b.message('info', `Snow drifts against ${w.what}: μ2 = ${w.d.mu.toFixed(2)}, ${w.d.s.toFixed(2)} kN/m² instead of ${sn.s.toFixed(2)} at the step, less over ${w.d.ls.toFixed(1)} m (EN 1991-1-3 5.3.6); counted on the whole roof, on the safe side.`, 'roof.drift');
  sn.s = w.d.s; sn.drift = { ...w.d, what: w.what };
}

/**
 * A post that stands over a door or window of its wall (or over a window in the gable above it): practice is a header
 * that carries the point load (*avväxling med punktlast*). The post keeps its entry, marked header (and gable for a
 * gable window); its load goes down beside the opening, at the jack and king studs of each side (u0 − 45, u1 + 45),
 * as two entries with the reactions of a simply supported header. Beside a door or window in the wall those are its
 * jack studs (jack); under a gable window they are studs of their own in the wall below. Returns the entries.
 * @param {any} w wall @param {any} p post entry (u, half, wall, N, G, Q) @param {any[]} list openings of the storey
 * @param {(N: number) => number} studs how many studs side by side carry N (kN) in this wall (roof.js postStuds)
 * @param {number} [reach] how far from the post a gable window still counts (half its glulam post)
 */
export function postOverOpening(w, p, list, studs, reach = 0) {
  const { t: ts } = parseSize((w.layers && refOf(w)?.stud) ?? '45x95');   // the studs of the wall's frame
  const o = list.find((x) => x.wall === w.id && Math.abs(w.len / 2 + x.centre - p.u) < x.width / 2 + (x.gable ? Math.max(p.half, reach) + ts + 10 : p.half + 3 * ts));
  if (!o) return [p];
  // each side a king stud and jack studs (n studs in all, at least 2), the header between the centres of the groups
  const u0 = w.len / 2 + o.centre - o.width / 2, u1 = u0 + o.width;
  const split = (n0, n1) => { const ua = u0 - (n0 * ts) / 2, ub = u1 + (n1 * ts) / 2, L = ub - ua, f = (ub - Math.max(ua, Math.min(ub, p.u))) / L; return { ua, ub, f }; };
  // more studs move the centres of the groups out and the shares with them: grow until both groups carry their share
  let n = [2, 2], x = split(2, 2);
  for (let i = 0; i < 6; i++) {
    const m = [Math.max(n[0], studs((p.N ?? 0) * x.f)), Math.max(n[1], studs((p.N ?? 0) * (1 - x.f)))];
    if (m[0] === n[0] && m[1] === n[1]) break;
    n = m; x = split(...n);
  }
  const part = (f, u, k) => ({ u, half: (k * ts) / 2, wall: `${p.wall} (beside ${o.gable ? 'gable window' : 'opening'} ${o.id}, ${u < u0 ? 'start' : 'end'} side)`, N: (p.N ?? 0) * f, G: (p.G ?? 0) * f, Q: (p.Q ?? 0) * f, ...(o.gable ? {} : { jack: o.id }), ...(p.L ? { L: p.L } : {}), ...(p.fromAbove && o.gable ? { fromAbove: p.fromAbove } : {}) });
  // (a post past the middle of the studs of a side stands on studs of its own against the king stud, frame.js: its load goes down there)
  const at = (u, d) => (!o.gable && (p.u - u) * d > 0 ? p.u : u);
  return [{ ...p, header: o.id, ...(o.gable ? { gable: true } : {}) }, part(x.f, at(x.ua, -1), n[0]), part(1 - x.f, at(x.ub, 1), n[1])];
}

/** The posts whose studs stand beside an opening, named without the storey they come from. */
const postsBeside = (w, o) => [...new Set((w.posts ?? []).filter((p) => p.jack === o.id).map((p) => p.wall.replace(/ \((?:from|beside) .*$/, '').replace(/ on wall \S+/, '')))];

/**
 * Has opening o room in its wall with a king stud and n jack studs on each side? tight: against the ends of the wall, clash:
 * the opening beside it, tee: a joining wall or a post there.
 */
function clearOf(w, o, n, list) {
  const frame = refOf(w), ts = Number(frame.stud.split('x')[0]), [f0, f1] = extent(w, frame), mid = w.len / 2;
  const u0 = mid + o.centre - o.width / 2, u1 = mid + o.centre + o.width / 2, k = (1 + n) * ts;
  // clear of the end studs of every framed layer (inner layers end earlier at a corner)
  const tight = u0 - k < f0 + ts + 5 || u1 + k > f1 - ts - 5 || w.layers.filter((l) => l.kind === 'frame').some((l) => {
    const [g0, g1] = extent(w, l), tl = Number(l.stud.split('x')[0]), kl = l === frame ? k : tl;
    return u0 - kl < g0 + tl + 5 || u1 + kl > g1 - tl - 5;
  });
  const clash = list.find((q) => u0 - k < q.u1 + q.k && u1 + k > q.u0 - q.k);
  // a backing stud may stand against the king stud (it then backs the joining wall too); a post keeps a stud between
  const tee = [...w.backing.map((j) => ({ ...j, gap: 0 })), ...(w.posts ?? []).filter((j) => j.header !== o.id && j.jack !== o.id && !j.gable).map((j) => ({ ...j, gap: ts }))].find((j) => j.u + j.half + j.gap > u0 - k + 1 && j.u - j.half - j.gap < u1 + k - 1);
  return { u0, u1, k, tight, clash, tee, ok: !tight && !clash && !tee };
}

/** @param {any} h house context (index.js) */
export function resolveOpenings(h) {
  const { project, rules, b, walls, H } = h, B = project.building, R = rules.framing.opening, S = rules.structure;
  const { snow: sn, gRoof, serviceClass, safetyClass } = h.loads;
  // under an upper storey the roof, the floor and the walls above come as line loads (storey.js lineLoads)
  const tributary = (w) => w.tributary ?? (h.lineLoads || (!w.exterior && !w.loadBearing) ? 0 : roofTributary(w, h.strips, B.roof, rules.framing.roof));
  const doorHeights = R.door_heights_mm;
  const out = new Map(walls.map((w) => [w.id, []]));
  for (const o0 of h.openingList ?? B.openings) {
    // building.headers: the header of every opening left on auto (solid = made on site of plies of 45, no glulam)
    const o = B.headers && B.headers !== 'auto' && (o0.header ?? 'auto') === 'auto' ? { ...o0, header: B.headers } : o0;
    const w = walls.find((x) => x.id === o.wall);
    if (!w && h.existing?.some((x) => x.id === o.wall)) continue;   // reported by index.js
    if (!w && h.beams?.some((x) => x.id === o.wall)) { b.message('error', `Opening ${o.id} is in ${o.wall}, which is a beam under the joists and no wall: delete the opening, or make it a wall again.`, 'storey.beam'); continue; }
    if (!w && h.otherWalls?.has(o.wall)) { b.message('error', `Opening ${o.id} is on wall ${o.wall} of the other storey; an opening belongs to the storey of its wall.`, 'opening.wall'); continue; }
    if (!w) { b.message('error', `Opening ${o.id} is on an unknown wall "${o.wall}".`, 'opening.wall'); continue; }
    // a window in the gable above the knee wall of a storey and a half is framed with the roof (roof.js)
    if (o.gable) { if (h.gableList && w.exterior && o.kind === 'window') h.gableList.push({ ...o, product: productOf(o), ...(h.ceilingTie ? { height: o.height ?? rules.framing.house_roof.gable_window.height_mm } : {}) }); else b.message('error', `Opening ${o.id}: only a window in an exterior wall can sit in the gable: of the upper storey, or on one storey under rafter pairs with the ceiling joists as tie.`, 'opening.gable'); continue; }
    const frame = refOf(w);
    const ts = Number(frame.stud.split('x')[0]), depth = frame.t;
    const lb = w.exterior || w.loadBearing;
    const line = h.lineLoads?.(w) ?? { G: 0, Q: 0, floor: false }, I = S.imposed.floor;
    // posts that stand on this header (postOverOpening): point loads from the left edge of the opening
    const uL = w.len / 2 + o.centre - o.width / 2, points = (w.posts ?? []).filter((p) => p.header === o.id && !p.gable).map((p) => ({ u: p.u - uL, G: p.G ?? 0, Q: p.Q ?? 0 }));
    // beside it: a king stud and as many jack studs as the posts need (postOverOpening)
    const minJacks = Math.max(1, ...(w.posts ?? []).filter((p) => p.jack === o.id).map((p) => Math.round((2 * p.half) / ts) - 1));
    // the trusses, rafters and joists over the opening stand on the header one by one (landings.js)
    const lands = (w.landings ?? []).filter((x) => x.u > uL - ts && x.u < uL + o.width + ts).map((x) => ({ u: x.u - uL, G: x.G, Q: x.Q }));
    const rest = restOver(w, uL, uL + o.width);
    const load = w.landings ? { g: 0, q: 0, width: 0, gLine: rest.G, qLine: rest.Q } : { g: gRoof, q: sn.s, width: tributary(w), gLine: line.G, qLine: line.Q };
    const P = o.product === 'passage' && !w.exterior ? S.header.passage : null, maxJacks = P?.max_jacks ?? S.header.max_jacks;
    const size = (jacks, max = maxJacks) => {
      const all = [...points, ...lands], x = sizeHeader({ S, cat: b.cat, ...(P ? { wide: P.wide_mm } : {}), maxJacks: max, choice: o.header ?? 'auto', opening: o.width, wallDepth: depth, ts, minJacks: jacks, held: w.landings?.length ? Math.max(...w.landings.slice(1).map((x, i) => x.u - w.landings[i].u), 600) : rules.framing.roof.rafter_spacing_mm, insulated: !!project.heated && w.exterior && !!frame.insulation, plate: o.kind === 'door' ? undefined : { b: depth, cls: b.cat.calcClass(frame.stud) }, load, snow: sn, serviceClass, safetyClass, points: all, ...(line.floor ? { duration: I.duration, psi2: Math.max(I.psi2, sn.psi2) } : {}) });
      const m = (x.L ?? 0) / 1000, t = (k) => (x.load?.[k] ?? 0) * m + all.reduce((a, y) => a + y[k], 0);
      Object.assign(x, { sums: { G: t('G'), Q: t('Q') } });   // everything on the header (kN), for the studs beside it
      return Object.assign(x, { screws: plyScrews(h, x, o.width, ts) });
    };
    // more jack studs where the king and jack studs do not carry the header and the wind on the opening; in an inner wall
    // (45 × 70 is C14) as many as beside an open passage: a built-up post
    const enough = (x) => !x.result || w.top || sideStuds(h, w, o, x, H - 2 * ts).ok;
    const sized = (n) => { let x = size(n); for (let j = x.jacks + 1, to = w.exterior ? maxJacks : Math.max(maxJacks, S.header.passage.max_jacks); x.ok && j <= to && !enough(x); j++) x = size(j); return x; };
    // where its jack studs do not fit beside a wall, a post or another opening: a heavier header on fewer of them
    const fitting = (x) => { for (let j = x.jacks - 1; lb && j >= minJacks && !clearOf(w, o, x.jacks, out.get(w.id)).ok; j--) { const y = size(j, j); if (y.ok && enough(y)) x = y; } return x; };
    // a stud of the grid close beside a king stud that needs a bracket against the wind: a jack stud more takes its place
    const spaced = (x) => { if (!w.exterior || !x.ok || !kingsCramped(h, w, o, x.jacks, H)) return x; for (let j = x.jacks + 1; j <= maxJacks; j++) { const y = size(j); if (y.ok && enough(y) && !kingsCramped(h, w, o, y.jacks, H) && clearOf(w, o, y.jacks, out.get(w.id)).ok) return y; } return x; };
    const header = lb
      ? spaced(fitting(sized(minJacks)))
      : { kind: 'flat', depth: ts, width: depth, section: `${ts}x${depth}`, groups: ['structural'], jacks: 0, ok: true };
    if (!header.depth && !HEADER_KINDS.includes(o.header ?? 'auto')) { b.message('error', `Opening ${o.id}: the chosen header ${o.header} is not a solid or glulam section that fits in a ${depth} mm wall (catalogue).`, 'opening.header'); continue; }
    if (!header.depth) { b.message('error', `Opening ${o.id}: no glulam (limträ) beam in the catalogue fits in a ${depth} mm wall.`, 'material.glulam'); continue; }
    // a raked wall (under a sloping ceiling): the lowest top over the opening and its studs, under the sloping plate
    const ua = w.len / 2 + o.centre - o.width / 2 - (1 + header.jacks) * ts, ub = w.len / 2 + o.centre + o.width / 2 + (1 + header.jacks) * ts;
    const top = (w.top ? topMin(w, ua, ub) - 1.6 * ts : H - ts) - header.depth;
    let z0, z1;
    if (o.kind === 'door') {
      z0 = 0; z1 = o.height ?? doorHeights.find((x) => x <= top) ?? doorHeights[doorHeights.length - 1];
      if (z1 > top) { b.message('error', `Door ${o.id}: ${z1} mm high does not fit under the header (max ${Math.round(top)} mm).`, 'opening.height'); continue; }
    } else {
      const hgt = windowHeight(o, rules);
      const sill = o.sill ?? Math.max(R.min_sill_mm, Math.min(R.max_sill_mm, Math.min(h.doorHead, top) - hgt));
      z0 = sill; z1 = sill + hgt;
      if (z1 > top + 0.5) { b.message('error', `Window ${o.id}: head at ${Math.round(z1)} mm is above the header (max ${Math.round(top)} mm).`, 'opening.height'); continue; }
    }
    const { u0, u1, k, tight, clash, tee } = clearOf(w, o, header.jacks, out.get(w.id));
    if (tight) { b.message('error', `Opening ${o.id} does not fit in wall ${w.id}: it needs ${o.width + 2 * k} mm with its studs, clear of the ends.`, 'opening.fit'); continue; }
    if (clash) { b.message('error', `Openings ${clash.id} and ${o.id} overlap in wall ${w.id} (including their studs).`, 'opening.overlap'); continue; }
    const beside = postsBeside(w, o);
    if (tee) { b.message('error', /passes over/.test(tee.wall) ? `Opening ${o.id} is under ${tee.wall.replace(/ \(passes over\)/, '')}, which passes over wall ${w.id} here; move the opening clear of it.` : /\bpost\b/.test(tee.wall) ? `Opening ${o.id} is where the ${tee.wall.replace(/ on wall \S+/, '')} stands on wall ${w.id}; move the opening clear of the post.` : u0 - 2 * ts < tee.u + tee.half && u1 + 2 * ts > tee.u - tee.half ? `Opening ${o.id} is where wall ${tee.wall} joins wall ${w.id}.` : `Opening ${o.id} is clear of wall ${tee.wall}, but its studs are not: ${1 + header.jacks} studs side by side (${k} mm) stand on each side of it, for its header${beside.length ? ` and the load of ${beside.join(', ')}` : ''}, and reach the place where wall ${tee.wall} joins wall ${w.id}. Move the opening away from that wall.`, 'opening.junction'); continue; }
    if (lb) reportHeader(b, o, header, points.length ? `, with ${points.length > 1 ? `${points.length} posts` : 'a post'} on it (${(w.posts ?? []).filter((p) => p.header === o.id && !p.gable).map((p) => p.wall.replace(/ on wall \S+/, '')).join(', ')})` : '');
    if (lb && header.width > depth && header.kind === 'glulam') {
      // it stands out of one face: away from the stairs when they run along this wall (their stringer is fixed to it)
      const st = h.floor?.stairs?.rect, c = st && [(st[0] + st[2]) / 2, (st[1] + st[3]) / 2];
      /** @type {any} */ (header).flip = !!c && (c[0] - w.a[0]) * w.v[0] + (c[1] - w.a[1]) * w.v[1] < 0;
      // a beam wider than the wall: out of both faces, boxed in with plasterboard on its sides and underside
      const out = Math.round((header.width - depth) / 2), len = (o.width + 2 * header.jacks * ts) / 1000;
      b.message('info', `Opening ${o.id}: the glulam beam ${header.section} is wider than the ${depth} mm wall and stands ${2 * out} mm out of one face of the studs${h.floor?.stairs ? ' (away from the stairs)' : ''}; boxed in with plasterboard (sides and underside), the wall boards end against it (practice).`, 'opening.wideBeam');
      b.quantity('gypsum_13', len * (2 * header.depth + header.width) / 1000, `boxing in the beam over opening ${o.id}`);
    }
    out.get(w.id).push({ id: o.id, kind: o.kind, product: productOf(o), u0, u1, z0, z1, hinge: o.hinge, opens: o.opens, header, k, exterior: w.exterior, width: o.width, height: z1 - z0 });
  }
  for (const list of out.values()) list.sort((p, q) => p.u0 - q.u0);
  // an opening that is refused leaves the wall closed: a post over it stands on studs of its own again, not on a header that is not there
  for (const w of walls.filter((x) => x.posts)) {
    const built = new Set((out.get(w.id) ?? []).map((o) => o.id));
    w.posts = w.posts.filter((p) => !p.jack || built.has(p.jack)).map((p) => { if (!p.header || p.gable || built.has(p.header)) return p; const { header: _header, ...rest } = p; return rest; });
  }
  return { openings: out };
}
