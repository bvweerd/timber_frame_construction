// The sheets of a wall and the timber behind their edges. Each layer of sheets gets a plan: columns of a board width with
// the joints on the studs of the frame it is fixed to, a board that is long enough for the wall where one is sold, else a
// horizontal joint over a plate or a row of noggins. Then every edge that has too little timber behind it gets a stud, a
// short stud over or under an opening, or a noggin; an edge that keeps none (a stud the user took away) is reported.
// Rule: every edge of a sheet on timber, at least BEARING in on the sheet. Sources: Derome, product sheet OSB3 ContiZero
// (2022): "skivans alla kanter understödjas av regel, minst 20 mm in på skivan"; Gyproc Monteringshandbok: plasterboard
// 12.5 in one layer on battens c/c 600 only with a noggin behind the vertical joints (without: c/c 450); EN 1995-1-1
// 9.2.4.2: the panel is fixed along all its edges. Search results read 2026-12-31, verify against the boards bought.
import { finishOf } from '../../core/finishes.js';
import { insidePoly } from '../../core/furnishplan.js';
import { extent, materialId, refOf } from './plan.js';
import { rackingSheets, sheetWidths } from './bracing.js';

/** Timber wanted behind the edge of a sheet, from the edge inwards; it may start NEAR from the edge. */
const BEARING = 20, NEAR = 5;
/** A header a few millimetres back from the face of the wall still takes the screws of the sheet. */
const SHY = 6;
/** A free edge shorter than this lies between two edge fasteners (rules/structure.yaml racking). */
const FREE = 100;
/** Over and under an opening no panel braces: there an edge may hang free over the spacing of the field, held by the head and the plate. */
const FREE_OPENING = 320;
/** The narrowest column or strip of sheet the layout leaves by choice. */
const STRIP = 90, STRIP_H = 300;
/** The outer sheets run this far past the frame to cover the edge of the sheet round the corner: left out, the two meet at the corner. */
const COVER = 15;

/** The framed layer a sheet is fixed to, straight or through a membrane or another sheet; the load-bearing one where it lies between two. */
export function frameOf(layers, l) {
  const i = layers.indexOf(l), find = (d) => { for (let k = i + d; k >= 0 && k < layers.length; k += d) { if (layers[k].kind === 'frame') return layers[k]; if (!['sheet', 'membrane'].includes(layers[k].kind)) return null; } return null; };
  const F = [find(-1), find(1)].filter(Boolean);
  return F.find((f) => f.role === 'loadbearing' || f.role === 'partition') ?? F[0] ?? null;
}

/** How high and how low the layers of a wall run: over the floor zone, over the rim joist and the sill, behind a lean-to roof (index.js). */
export function reach(h, w) {
  const refP = refOf(w)?.p ?? 0, soffit = h.rules.framing.house.storey?.overhang?.soffit?.wind_barrier_t ?? 9;
  return {
    // the sheets end on timber: under an overhang against the board on its joists (over the top plate), above a crawl space and
    // an overhang at the underside of the sill or the rim joist; only the cladding hangs further down (w.drip)
    top: (l) => (w.top ? Math.max(...w.top.map(([, z]) => z)) : h.H) + (w.topExtra && l.q <= refP + 0.5 ? (l.kind === 'sheet' ? Math.max(-soffit, w.topExtra) : w.topExtra) : 0),
    low: (l) => (w.outerFrom && (l.kind === 'cladding' || l.kind === 'cavity') ? w.outerFrom : w.down && l.q <= refP + 0.5 ? -w.down + (l.kind === 'sheet' ? w.drip ?? 0 : 0) : 0),
  };
}

/** The boards of a material by length: its own and the longer ones it names (catalog/materials_se.yaml size_mm, longer). */
export function boardsOf(cat, id) {
  const out = [];
  for (let k = id; k && !out.some((x) => x.id === k); k = cat.material(k)?.longer) { const m = cat.material(k); if (!m?.size_mm) break; out.push({ id: k, w: m.size_mm[0], l: m.size_mm[1] }); }
  return out;
}

/** The vertical joints of a layer over [u0, u1]: on the studs of the grid, no column wider than a board and no sliver at the end. */
export function columns(u0, u1, W, spacing, offset = 0) {
  const out = [];
  for (let s = u0; u1 - s > W + 1;) {
    let j = Math.floor((s + W + 1e-6 - offset) / spacing) * spacing + offset;
    if (u1 - j < STRIP && j - spacing > s + STRIP) j -= spacing;
    if (j <= s + 1) j = s + W;                    // no stud of the grid within a board
    out.push(j); s = j;
  }
  return out;
}

/**
 * The stretches of a plasterboard layer with one kind of board: at a wall that joins between a bathroom and another room the
 * wet room board ends (services.yaml wet_rooms.board, 900 wide), on the backing stud behind that wall. [{ u0, u1, wet }]
 */
function stretches(h, w, l, f, u0, u1, ts) {
  const W = h.rules.services?.wet_rooms, rooms = (h.storey ? h.rooms : h.project.building.rooms) ?? [], side = l.p >= f.q - 0.5 ? 1 : -1;
  if (!W?.board || l.material !== 'gypsum' || !h.project.heated || (!w.exterior && !rooms.length)) return [{ u0, u1, wet: false }];
  const off = side * (Math.max(Math.abs(l.p), Math.abs(l.q)) + 100);
  const wet = (u) => { const p = [0, 1].map((i) => w.a[i] + w.u[i] * u + w.v[i] * off), r = rooms.find((x) => x.poly?.length > 2 && insidePoly(p, x.poly)); return !!r && (W.board_rooms ?? []).includes(r.type) && finishOf(r, W).wall !== 'vinyl'; };
  const out = [{ u0, u1 }];
  for (const j of [...w.backing].filter((x) => x.side === side).sort((a, b) => a.u - b.u)) {
    const u = j.u - j.half + ts / 2, last = out.at(-1);
    if (!wet(j.u - j.half - 100) && !wet(j.u + j.half + 100) || u < last.u0 + 50 || u > u1 - 50) continue;
    out.push({ u0: u, u1 }); last.u1 = u;
  }
  return out.map((x) => ({ ...x, wet: wet((x.u0 + x.u1) / 2) }));
}

/**
 * The plan of a layer of sheets on frame f with members: sheets { id, u0, u1, z0, z1, joints, rows }, and move() for a joint. A wall higher than the
 * longest board: first a joint in the middle of a plate (the strip over the floor zone or the sill apart), then rows of noggins.
 */
function plan(h, w, l, f, members, opens) {
  const { cat } = h.b, id = materialId(cat, l), boards = boardsOf(cat, id), [f0, f1] = extent(w, f), { top, low } = reach(h, w);
  let [u0, u1] = extent(w, l);
  if (u0 < f0 && f0 - u0 <= COVER) u0 = f0;
  if (u1 > f1 && u1 - f1 <= COVER) u1 = f1;
  const z0 = low(l), z1 = top(l), W = boards[0]?.w ?? h.rules.framing.house.sheet_width_mm, inWet = boardsOf(cat, h.rules.services?.wet_rooms?.board)[0];
  const vertical = f.direction !== 'horizontal', grid = vertical ? f : refOf(w), ts = Number(f.stud.split('x')[0]);
  const parts = stretches(h, w, l, f, u0, u1, ts), wet = inWet && parts.some((x) => x.wet), long = Math.min(boards.at(-1)?.l ?? Infinity, wet ? inWet.l : Infinity), rows = [];
  // the narrower wet room board on every half bay
  const lay = (x, from = x.u0) => columns(from, x.u1, x.wet && inWet ? inWet.w : W, x.wet && inWet ? grid.spacing / 2 : grid.spacing, grid.stagger ?? 0);
  const full = parts.flatMap((x, i) => [...(i ? [x.u0] : []), ...lay(x)]);
  // a layer that braces: the joints on the studs of the grid that leave the widest sheets beside the openings
  const laid = rackingSheets(w.layers).includes(l) && !wet && parts.length === 1 ? widest(h, w, opens, u0, u1, W, grid.spacing, grid.stagger ?? 0, full) : full;
  // the last joint not past the end stud: the outer sheet of a gable runs on under the eaves
  const joints = laid.map((u, i) => (i === laid.length - 1 && u > f1 - ts / 2 && u1 > f1 + COVER ? f1 - ts / 2 : u));
  // joint i moved to u, on a stud that stands in the way; the columns after it laid again
  const move = (list, i, u) => { const x = parts.find((q) => u > q.u0 && u < q.u1 && list[i] < q.u1 - 1); return x ? [...list.slice(0, i), u, ...lay(x, u), ...list.filter((v) => v > x.u1 - 1)] : null; };
  if (z1 - z0 > long + 1) {
    const under = z0 < -ts ? [ts / 2] : [], over = !w.top && z1 > h.H + ts ? [h.H - ts / 2] : [];
    const fits = (cuts) => [z0, ...cuts, z1].every((z, i, a) => !i || z - a[i - 1] <= long + 1);
    const cuts = [under, over].filter((x) => x.length).find(fits) ?? [...under, ...over];
    rows.push(...cuts);
    let s = under.length && cuts.includes(under[0]) ? under[0] : z0; const e = over.length && cuts.includes(over[0]) ? over[0] : z1;
    while (e - s > long + 1) { const z = rowAt(w, f, members, Math.min(s + long, e - STRIP_H), s + STRIP_H, vertical, ts); rows.push(z); s = z; }
    rows.sort((a, b) => a - b);
  }
  const tall = Math.max(...[...rows, z1].map((z, i) => z - (i ? rows[i - 1] : z0)));
  return { sheets: { id: boards.find((x) => x.l >= tall - 1)?.id ?? boards.at(-1)?.id ?? id, u0, u1, z0, z1, joints, rows }, move };
}

/** A board more is worth this much wider sheets in the racking calculation (mm of effective length). */
const BOARD = 150;

/**
 * The joints on the grid with which the full-height sheets between the openings count for the most in the racking calculation
 * (bracing.js panels), each further board at the price of BOARD; `full` where nothing is gained.
 */
function widest(h, w, opens, u0, u1, W, spacing, offset, full) {
  const at = opens.map((o) => [o.u0 - (o.k ?? 0), o.u1 + (o.k ?? 0)]).sort((a, b) => a[0] - b[0]), min = h.rules.structure?.racking?.min_panel_mm ?? 600;
  const panels = [u0, ...at.map((o) => o[1])].map((a, i) => [a, at[i]?.[0] ?? u1]).filter(([a, c]) => c - a >= min);
  const worth = (s, e) => panels.reduce((t, [a, c]) => { const x = Math.max(a, s), y = Math.min(c, e); return t + (y > x ? sheetWidths(h, w, x, y, []) : 0); }, 0) - BOARD;
  const us = [u0]; for (let u = Math.ceil((u0 - offset + STRIP) / spacing) * spacing + offset; u < u1 - STRIP; u += spacing) us.push(u); us.push(u1);
  const best = [{ v: 0, from: -1 }];
  for (let j = 1; j < us.length; j++) { best[j] = { v: -Infinity, from: -1 }; for (let i = j - 1; i >= 0 && us[j] - us[i] <= W + 1; i--) { const v = best[i].v + worth(us[i], us[j]); if (v > best[j].v + 0.5) best[j] = { v, from: i }; } }
  if (best.at(-1).v === -Infinity) return full;
  const cuts = [u0, ...full, u1], own = cuts.slice(1).reduce((t, x, i) => t + worth(cuts[i], x), 0), out = [];
  if (best.at(-1).v <= own + 1) return full;
  for (let j = best.at(-1).from; j > 0; j = best[j].from) out.unshift(us[j]);
  return out;
}

/** The height of a horizontal joint, at most z: on a batten of a horizontal layer; else a row that another sheet of the frame has, or one clear of the members of the openings. */
function rowAt(w, f, members, z, least, vertical, ts) {
  if (!vertical) return Math.max(least, ...members.filter((m) => m.role === 'batten' && !m.poly).map((m) => (m.z0 + m.z1) / 2).filter((x) => x <= z + 1));
  const shared = w.layers.filter((x) => x.sheets && frameOf(w.layers, x) === f).flatMap((x) => x.sheets.rows).filter((x) => x <= z + 1 && x > least).sort((a, b) => b - a)[0];
  if (shared != null) return shared;
  const flat = members.filter((m) => m.u1 - m.u0 > m.z1 - m.z0 && !m.poly), clear = (x) => flat.every((m) => m.z1 <= x - ts / 2 || m.z0 >= x + ts / 2);
  for (let x = z; x > Math.max(least, z - 600); x -= 5) if (clear(x)) return x;
  return z;
}

/** Where a member crosses the line at height z (k 1) or at u (k 0): [from, to], a piece under a slope by its outline; null where it does not. */
export function across(m, k, at) {
  if (!m.poly) { const [a, c, lo, hi] = k ? [m.z0, m.z1, m.u0, m.u1] : [m.u0, m.u1, m.z0, m.z1]; return at >= a && at <= c ? [lo, hi] : null; }
  const xs = m.poly.flatMap((p, i) => { const q = m.poly[(i + 1) % m.poly.length], [a, c] = [p[k], q[k]]; return (at - a) * (at - c) > 0 ? [] : a === c ? [p[1 - k], q[1 - k]] : [p[1 - k] + ((q[1 - k] - p[1 - k]) * (at - a)) / (c - a)]; });
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
}

/** Whether the members cover the strip [a, c] of the wall at height z, against the face of the frame the sheet lies on. */
function covered(ms, a, c, z) {
  const xs = ms.filter((m) => m.u1 > a && m.u0 < c).map((m) => across(m, 1, z)).filter((x) => x && x[1] > a && x[0] < c).sort((p, q) => p[0] - q[0]);
  let at = a;
  for (const x of xs) { if (x[0] > at + 0.5) return false; at = Math.max(at, x[1]); }
  return at >= c - 0.5;
}

/**
 * The parts of a vertical edge at u without timber: the strips of its sheets (side −1 left, 1 right) from z0 to z1, clear of the
 * openings; cut where another of the two strips is bare, left out where they hang free over less than FREE together.
 */
function gaps(ms, u, sides, z0, z1, opens) {
  const near = ms.filter((m) => m.u1 > u - BEARING && m.u0 < u + BEARING);
  const zs = near.flatMap((m) => (m.poly ? [u - BEARING, u, u + BEARING].flatMap((x) => across(m, 0, x) ?? []) : [m.z0, m.z1]));
  const cut = [...new Set([z0, z1, ...zs, ...opens.flatMap((o) => [o.z0, o.z1])].filter((z) => z >= z0 && z <= z1))].sort((a, b) => a - b), runs = [];
  for (let i = 0; i + 1 < cut.length; i++) {
    const [a, c] = [cut[i], cut[i + 1]], z = (a + c) / 2; if (c - a < 0.5) continue;
    const bare = sides.filter((d) => {
      let lo = d > 0 ? u + NEAR : u - BEARING + 1, hi = d > 0 ? u + BEARING - 1 : u - NEAR;
      for (const o of opens) if (z > o.z0 && z < o.z1) { if (d > 0 ? u >= o.u0 - 1 && u < o.u1 - 1 : u > o.u0 + 1 && u <= o.u1 + 1) return false; if (d > 0 && o.u0 > u) hi = Math.min(hi, o.u0); if (d < 0 && o.u1 < u) lo = Math.max(lo, o.u1); }
      return hi - lo > 1 && !covered(ms, lo, hi, z);
    }).join();
    if (!bare) continue;
    const run = runs.at(-1);
    if (!run || run.at(-1)[1] < a - 0.5) runs.push([[a, c, bare]]); else if (run.at(-1)[2] === bare) run.at(-1)[1] = c; else run.push([a, c, bare]);
  }
  return runs.filter((r) => r.at(-1)[1] - r[0][0] > FREE).flat();
}

/**
 * Plans the sheets of framed layer f (kept in l.sheets for layers.js and the racking calculation, bracing.js) and puts
 * timber behind the edges that have none. add(name, role, su, za, zc, below, above) places a member; below and above are
 * the members it ends on. @param {any} h @param {any} w @param {any} f
 * @param {{ members: any[], opens: any[], pins?: any[], applied?: (pin: any) => boolean, ts: number, topAt: (w: any, u: number) => number | null, add: (o: any) => void, noggin?: (a: any, b: any, z: number) => void, plateDepth?: (w: any, u: number, ts: number) => number, rake?: (a: any, b: any) => void }} c
 */
export function backSheets(h, w, f, c) {
  const { members, opens, pins = [], ts, topAt, add, noggin, plateDepth, rake } = c, sheets = w.layers.filter((l) => l.kind === 'sheet' && frameOf(w.layers, l) === f), left = new Map();
  for (const l of sheets) {
    const { sheets: p, move } = plan(h, w, l, f, members, opens), inner = l.p >= f.q - 0.5, corner = round(h, w, f, p), face = () => [...corner, ...members.filter((m) => m.v0 == null || (inner ? m.v1 >= f.q - SHY : m.v0 <= f.p + SHY))];
    l.sheets = p;
    /** Backs the edge at u: the parts for which that is not possible. @param {{ u: number, sides: number[], from?: number, to?: number }} e */
    const back = ({ u, sides, from = -Infinity, to }) => {
      const zTop = Math.min(p.z1, w.top ? (to ?? topAt(w, u)) - ts : h.H), zLow = Math.max(p.z0, 0, from), tried = new Set(), open = [];
      const over = opens.some((o) => u > o.u0 - (o.k ?? 2 * ts) - 1 && u < o.u1 + (o.k ?? 2 * ts) + 1);
      for (let again = true; again;) {
        again = false;
        for (const g of gaps(face(), u, sides, zLow, zTop, opens)) {
          const key = g.map((x) => (typeof x === 'number' ? Math.round(x) : x)).join(); if (tried.has(key)) continue; tried.add(key);
          const x = place(members, face(), f, w, { u, sides, g, ts, opens });
          const at = x && pins.find((q) => (q.kind === 'stud.remove' || q.kind === 'stud.move') && Math.abs(q.u - x.su) < ts && x.full), pin = at && c.applied?.(at) !== false ? at : null;
          if (!x || pin) { if (pin || !over || g[1] - g[0] > FREE_OPENING) open.push({ u, pin, len: g[1] - g[0] }); continue; }
          add(x); again = true; break;
        }
      }
      return open;
    };
    // an edge without timber over more than a hand or two: the sheets on both sides do not brace (bracing.js)
    p.bare = [];
    const keep = (open) => { for (const x of open) { left.set(Math.round(x.u), x); if (x.len > 300) p.bare.push(x.u); } };
    keep(back({ u: p.u0, sides: [1] }));
    for (let i = 0; i < p.joints.length; i++) {
      const u = p.joints[i], open = back({ u, sides: [-1, 1] });
      // two studs with a slit between them at the joint (backing studs of a wall that joins): the joint on the first of them
      const on = open.some((x) => !x.pin && x.len > h.H / 2) && members.filter((m) => m.z1 - m.z0 > h.H * 0.8 && m.u1 - m.u0 < 2 * ts && m.u1 < u && m.u1 > u - 2 * ts).sort((x, y) => y.u1 - x.u1)[0];
      const moved = on ? move(p.joints, i, (on.u0 + on.u1) / 2) : null;
      if (moved && moved[i] > (p.joints[i - 1] ?? p.u0) + STRIP) { p.joints = moved; keep(back({ u: moved[i], sides: [-1, 1] })); } else keep(open);
    }
    keep(back({ u: p.u1, sides: [-1] }));
    // beside a beam: the steps in the top of a raked wall
    (w.top ?? []).forEach(([u, z], i, T) => { const zp = T[i - 1]?.[1]; if (i && u > p.u0 + 1 && u < p.u1 - 1 && Math.abs(T[i - 1][0] - u) < 1 && Math.abs(zp - z) > FREE) keep(back({ u, sides: [zp > z ? -1 : 1], from: Math.min(z, zp), to: Math.max(z, zp) })); });
    // loose studs (a service layer across another) have no plates: a row at the floor and at the ceiling as well
    const loose = noggin && !members.some((m) => m.role === 'bottomPlate');
    if (loose && w.top && !members.some((m) => m.sloping)) {
      const up = members.filter((m) => m.poly && m.z1 - m.z0 > m.u1 - m.u0).sort((a, b) => a.u0 - b.u0);
      up.slice(1).forEach((m, i) => rake?.(up[i], m));
    }
    if (noggin) for (const z of [...p.rows, ...(loose ? [p.z0 + ts / 2, ...(w.top ? [] : [p.z1 - ts / 2])] : [])]) nogginRow(w, p, z, { members, face, opens, ts, topAt, noggin, plateDepth });
  }
  for (const { u, pin, len } of left.values()) {
    if (pin) h.b.message('warning', `Wall ${w.id}: a sheet joint at ${Math.round(u)} has no timber behind it over ${Math.round(len)} mm, because pin ${pin.id} took the stud away (rule: every edge of a sheet on timber, 20 mm in on the sheet – Derome OSB3, Gyproc).`, 'pin.sheetJoint');
    else h.b.message('warning', `Wall ${w.id}: the edge of a sheet at ${Math.round(u)} has no timber behind it over ${Math.round(len)} mm and there is no room for a stud; put a noggin or a batten behind it on site (rule: every edge of a sheet on timber, 20 mm in on the sheet – Derome OSB3, Gyproc).`, 'sheet.bearing');
  }
}

/** At a corner a wall ends on the inside of the through wall: its outer sheets run on over the end stud of that wall. As members of this one. */
function round(h, w, f, p) {
  const [f0, f1] = extent(w, f), at = (e, u0, u1) => (w.ends[e].type === 'corner' && u1 - u0 > COVER ? [{ role: 'endStud', u0, u1, z0: 0, z1: h.H, v0: f.p, v1: f.q }] : []);
  return [...at(0, p.u0, f0), ...at(1, f1, p.u1)];
}

/** Where a stud (or a short one) fits behind the bare part g of the edge at u: in the middle of the joint, else tight beside the member that is in the way. */
function place(members, face, f, w, { u, sides, g, ts, opens }) {
  const mid = (g[0] + g[1]) / 2, z = members.some((m) => Math.abs(m.z0 - mid) < 1 || Math.abs(m.z1 - mid) < 1) ? mid + 2 : mid;   // not in the plane between two members
  const [f0, f1] = extent(w, f), first = sides.length > 1 ? u - ts / 2 : sides[0] > 0 ? u : u - ts;
  // the height of each member at the place of the stud: a sloping plate lies there where its outline does
  const over = (su) => members.filter((m) => m.u0 < su + ts - 0.5 && m.u1 > su + 0.5).map((m) => { if (!m.poly) return m; const r = [su + 0.5, su + ts - 0.5].flatMap((x) => across(m, 0, x) ?? []); return { ...m, z0: Math.min(...r), z1: Math.max(...r) }; });
  const beside = members.filter((m) => m.u1 > first - ts && m.u0 < first + 2 * ts && m.z1 > g[0] + 1 && m.z0 < g[1] - 1).flatMap((m) => [m.u0 - ts, m.u1]);
  for (const su of [first, ...beside.sort((a, b) => Math.abs(a - first) - Math.abs(b - first))]) {
    if (su < f0 - 0.5 || su + ts > f1 + 0.5) continue;
    const ms = over(su);
    if (ms.some((m) => m.z0 < z && m.z1 > z)) continue;
    if (opens.some((o) => o.u0 < su + ts - 0.5 && o.u1 > su + 0.5 && o.z0 < z && o.z1 > z)) continue;
    const below = ms.filter((m) => m.z1 <= z).reduce((a, m) => (!a || m.z1 > a.z1 ? m : a), null), above = ms.filter((m) => m.z0 >= z).reduce((a, m) => (!a || m.z0 < a.z0 ? m : a), null);
    if (gaps([...face, { u0: su, u1: su + ts, z0: g[0], z1: g[1] }], u, sides, g[0], g[1], opens).length) continue;
    const full = (!below || below.role === 'bottomPlate') && (!above || above.role === 'topPlate');
    return { u, su, below, above, full, under: !!above && above.role !== 'topPlate' && !(below && below.role !== 'bottomPlate') };
  }
  return null;
}

/**
 * Noggins behind the horizontal edge at z, in every bay between two studs where no plate, head or header lies behind it. Under
 * the slope of a raked wall the noggin ends against the top plate: noggin(a, c, z) with a or c { u0, u1, slope: true }.
 */
function nogginRow(w, p, z, { members, face, opens, ts, topAt, noggin, plateDepth }) {
  const high = (u) => !w.top || topAt(w, u) - plateDepth(w, u, ts) >= z + ts / 2 + 0.5;
  // the studs that reach the row, and those that are shorter because the slope lies under it there
  const slope = (m) => w.top && m.z1 >= Math.min(...[m.u0, m.u1].map((u) => topAt(w, u) - plateDepth(w, u, ts))) - 5;
  const up = members.filter((m) => m.role !== 'topPlate' && m.z1 - m.z0 > m.u1 - m.u0 && m.z0 <= z - ts / 2 && (m.z1 >= z + ts / 2 || slope(m))).sort((a, b) => a.u0 - b.u0);
  for (let i = 0; i + 1 < up.length; i++) {
    let a = up[i], c = up[i + 1];
    if (c.u0 - a.u1 < 60) continue;
    if (w.top) {
      let lo = a.u1, hi = c.u0;
      while (lo < hi && !high(lo)) lo += 1;
      while (hi > lo && !high(hi)) hi -= 1;
      if (lo > a.u1 && hi < c.u0) continue;         // a bay under the ridge: no stud to hang the noggin on
      if (lo > a.u1) a = { u0: lo, u1: lo, slope: true };
      if (hi < c.u0) c = { u0: hi, u1: hi, slope: true };
      if (!a.slope && a.z1 < z + ts / 2 || !c.slope && c.z1 < z + ts / 2) continue;
    }
    const m = (a.u1 + c.u0) / 2;
    if (c.u0 - a.u1 < 60 || m < p.u0 || m > p.u1) continue;
    if (opens.some((o) => m > o.u0 && m < o.u1 && z > o.z0 - 1 && z < o.z1 + 1)) continue;
    if ([z - BEARING / 2, z + BEARING / 2].every((x) => covered(face(), a.u1 + 1, c.u0 - 1, x))) continue;
    if (members.some((x) => [z - ts / 2 + 1, z, z + ts / 2 - 1].some((t) => { const r = across(x, 1, t); return r && r[0] < c.u0 - 1 && r[1] > a.u1 + 1; }))) continue;
    noggin(a, c, z);
  }
}
