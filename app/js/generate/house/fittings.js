// What hangs on a light wall: wall cupboards in the kitchen (room.wallCupboards), a toilet on a frame (room.wc 'wall') and
// a rain shower (room.shower.head 'rain'). Each needs noggins (kortlingar) between the studs before the boards go on:
// their wall, their heights and their length go to the wall drawing, the shopping list and the build sequence. The units
// themselves: the frame of the toilet and the shower set are on the list, the cupboards belong to the post of the kitchen.
// Rules: framing.house.fittings.
import { wallsOf } from '../../core/furnishplan.js';
import { hasKitchen } from '../../core/furnish.js';
import { hungWc, showerOf } from '../../core/finishes.js';

/** The wall behind a piece and its range along it, or null for a piece that stands free. */
function behind(L, storey, { box, dir }) {
  const c = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], deep = Math.abs(dir[0]) > 0.5 ? box[2] - box[0] : box[3] - box[1], back = c.map((x, i) => x - (dir[i] * deep) / 2);
  for (const w of wallsOf(L, storey)) {
    if (Math.abs(w.u[0] * dir[0] + w.u[1] * dir[1]) > 0.01) continue;
    const at = (p) => [(p[0] - w.o[0]) * w.u[0] + (p[1] - w.o[1]) * w.u[1], (p[0] - w.o[0]) * w.v[0] + (p[1] - w.o[1]) * w.v[1]], [m, v] = at(back);
    if (v < w.lo - 80 || v > w.hi + 80 || m < 0 || m > w.len) continue;
    const us = [at([box[0], box[1]])[0], at([box[2], box[3]])[0]];
    return { wall: w, u0: Math.min(...us), u1: Math.max(...us), u: (p) => at(p)[0] };
  }
  return null;
}

/** The parts of [a, c] outside the ranges in `cut`, each at least `min` long. */
export function clearOf(a, c, cut, min) {
  let out = [[a, c]];
  for (const [p, q] of cut) out = out.flatMap(([x, y]) => (q <= x || p >= y ? [[x, y]] : [[x, Math.min(y, p)], [Math.max(x, q), y]]));
  return out.filter(([x, y]) => y - x >= min);
}

/** The wall cupboards over the worktop: beside the windows and the cooker hood. */
function cupboards(h, L, F, storey, r, out) {
  const C = F.wall_cupboards, name = r.room.name ?? r.room.id, piece = r.pieces.find((p) => p.kind === 'kitchen'), at = piece && behind(L, storey, piece);
  if (!at) { h.b.message('warning', `Room ${name}: wall cupboards are asked for, but the plan has no kitchen against a wall there – choose another wall for the kitchen, or make room for it.`, 'room.cupboards'); return; }
  const top = C.bottom_mm + C.height_mm, hood = L.services?.cooker, half = (h.rules.services?.cooker?.hood?.width_mm ?? 600) / 2, u = hood?.room?.id === r.room.id ? at.u(hood.at) : null;
  const cut = [...(L.openings[at.wall.id] ?? []).filter((o) => o.z1 > C.bottom_mm && o.z0 < top).map((o) => [o.u0 - 100, o.u1 + 100]), ...(u == null ? [] : [[u - half, u + half]])];
  const parts = clearOf(at.u0, at.u1, cut, C.min_mm), H = h.levels[storey].H;
  if (!parts.length) { h.b.message('warning', `Room ${name}: no place for wall cupboards – the windows and the cooker hood take the whole wall over the worktop. Put the kitchen on another wall, or leave them out.`, 'room.cupboards'); return; }
  if (top > H - 20) { h.b.message('warning', `Room ${name}: wall cupboards up to ${top} mm do not fit under a ceiling of ${Math.round(H)} mm.`, 'room.cupboards'); return; }
  for (const [u0, u1] of parts) out.push({ kind: 'cupboards', room: r.room.id, name, storey, wall: at.wall.id, u0, u1, rows: [C.bottom_mm + C.row_in_mm, top - C.row_in_mm], box: strip(at, u0, u1, piece.dir, C.depth_mm) });
  const m = parts.reduce((a, [x, y]) => a + y - x, 0) / 1000;
  h.b.message('info', `Room ${name}: ${m.toFixed(1)} m of wall cupboards, ${C.bottom_mm}–${top} mm above the floor (500 mm over a worktop at 900), with noggins 45 × 95 on the flat between the studs behind their top and bottom. Without them a filled cupboard hangs on the plasterboard alone. The sheet of the kitchen gives the exact heights: check them before the boards go on.`, 'room.cupboards');
}

/** A strip of the floor along the wall, from its face into the room. */
function strip(at, u0, u1, dir, depth) {
  const w = at.wall, side = dir[0] * w.v[0] + dir[1] * w.v[1] > 0 ? 1 : -1, face = side > 0 ? w.hi : w.lo, P = (u, v) => [w.o[0] + w.u[0] * u + w.v[0] * v, w.o[1] + w.u[1] * u + w.v[1] * v], p = P(u0, face), q = P(u1, face + side * depth);
  return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])].map(Math.round);
}

/** A toilet on a frame: the frame on the list, the box round it, the noggin its top is screwed to. */
function toilet(h, L, F, storey, r, out) {
  const { b } = h, W = F.wc_frame, name = r.room.name ?? r.room.id, piece = r.pieces.find((p) => p.kind === 'wc'), at = piece?.mark === 'wch' && behind(L, storey, piece);
  if (!at) { b.message('warning', `Room ${name}: no place for a wall-hung toilet – its frame takes ${W.width_mm} mm along the wall, clear of the doors and the other pieces${piece ? '; the plan keeps one that stands on the floor' : ''}. Make the room larger or move a door.`, 'room.wc'); return; }
  out.push({ kind: 'wc', room: r.room.id, name, storey, wall: at.wall.id, u0: at.u0, u1: at.u1, rows: [W.row_mm], box: strip(at, at.u0, at.u1, piece.dir, W.depth_mm) });
  b.item('wc_frame', 1, `the wall-hung toilet of ${name}`); b.item('wc_flush_plate', 1, `the wall-hung toilet of ${name}`);
  b.quantity('stud_45x45_shaft', (4 * W.height_mm + 2 * W.width_mm) / 1000, 'the box round the frame of a wall-hung toilet');
  b.message('info', `Room ${name}: a wall-hung toilet on a frame ${W.height_mm} mm high in a box ${W.depth_mm} mm deep in front of the wall, so no pipe goes into the wall behind it. Screw the feet of the frame to the floor and its top to the noggin at ${W.row_mm} mm; the box gets the same boards${/^bathroom/.test(r.room.type) ? ' and membrane' : ''} as the wall. Water that leaks from the cistern has to show in the room (Säker Vatten): the plumber follows the sheet of the frame. The toilet itself is in the post of the plumber.`, 'room.wc');
}

/** A rain shower: the set on the list, noggins behind the mixer and the holder of the pipe. */
function rainShower(h, L, F, storey, r, out) {
  const { b } = h, S = F.rain_shower, name = r.room.name ?? r.room.id, piece = r.pieces.find((p) => p.kind === 'shower'), at = piece && behind(L, storey, piece), lv = h.levels[storey];
  if (!at) { b.message('warning', `Room ${name}: a rain shower is asked for, but the plan has no shower against a wall there.`, 'room.rainShower'); return; }
  const c = (at.u0 + at.u1) / 2;
  out.push({ kind: 'rainShower', room: r.room.id, name, storey, wall: at.wall.id, u0: c - S.width_mm / 2, u1: c + S.width_mm / 2, rows: S.rows_mm, box: null });
  b.item('shower_rain_set', 1, `the shower of ${name}`);
  b.message(lv.H < S.free_mm || lv.knee ? 'warning' : 'info', `Room ${name}: a rain shower with noggins behind its mixer (${S.rows_mm[0]} mm) and the holder of its pipe (${S.rows_mm[1]} mm)${lv.H < S.free_mm || lv.knee ? `. It needs about ${S.free_mm / 1000} m of height over the shower: check that under this ceiling` : ''}. It uses about ${h.rules.services.water.rain_l_s} l/s, ${Math.round(h.rules.services.water.rain_l_s * 600)} litres in ten minutes: choose the hot water tank for it. Seal every screw hole through the membrane.`, 'room.rainShower');
}

/** @param {any} h house context @param {any} L layout @param {any[][]} furniture furnished(...).rooms per storey */
export function fittings(h, L, furniture) {
  const { b } = h, F = h.rules.framing.house.fittings, out = [];
  if (!F) return;
  for (const [k, rooms] of furniture.entries()) for (const r of rooms) {
    if (r.room.wallCupboards && hasKitchen(r.room)) cupboards(h, L, F, k, r, out);
    if (hungWc(r.room)) toilet(h, L, F, k, r, out);
    if (/^bathroom/.test(r.room.type ?? '') && r.room.bath !== 'tub' && showerOf(r.room).head === 'rain') rainShower(h, L, F, k, r, out);
  }
  if (!out.length) return;
  const [t, d] = F.noggin.split('x').map(Number), m = out.reduce((a, x) => a + x.rows.length * (x.u1 - x.u0 + 600), 0) / 1000;      // out to the next stud at both ends
  b.quantity('noggin_45x95', m, 'behind wall cupboards, a wall-hung toilet or a rain shower');
  h.fittings = out.map((x) => ({ ...x, u0: Math.round(x.u0), u1: Math.round(x.u1), t, d }));
  h.fittingsStep = `Noggins 45 × 95 on the flat between the studs, flush with the side the boards go on, before the electrical rough-in and the boards: ${out.map((x) => `${x.kind === 'cupboards' ? 'wall cupboards' : x.kind === 'wc' ? 'the frame of the toilet' : 'the rain shower'} in ${x.name} at ${x.rows.join(' and ')} mm (wall ${x.wall})`).join('; ')}. The wall drawings show them.`;
}
