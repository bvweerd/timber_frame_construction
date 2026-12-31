// What closes the joint round a window or door in an exterior wall, as the detail "Window: head and sill" draws it:
// casings (*foder*) and flashings outside, strip insulation (*drevremsa*), backing strip and sealant in the joint, and
// inside the linings, the window board and the casings. Amounts for the shopping list. Rules: framing.yaml opening_trim.

/** Amounts (m, pieces) for one unit in an opening of w × h mm. @param {any} T rules opening_trim @param {{ kind: string, product?: string }} o @param {boolean} heated */
export function trimOf(T, o, w, h, heated) {
  const window = o.kind === 'window', garage = o.product === 'garage_door', W = w / 1000, H = h / 1000, C = T.casing_mm / 1000;
  const joint = 2 * H + (window ? 2 : 1) * W, up = 2 * H + W;
  return {
    casing_outside: 2 * H + (window ? 2 : 1) * (W + 2 * C), head_flashing: W + 2 * C + T.flashing_past_mm / 500,
    ...(window ? { sill_flashing: W + T.flashing_past_mm / 500 } : {}),
    ...(garage ? {} : { joint_wool: joint, backing_strip: joint, joint_sealant: joint }),
    ...(heated && !garage ? { lining_board: up, casing_inside: up + 2 * T.casing_inside_mm / 1000, ...(window ? { window_board: W + T.board_past_mm / 500 } : {}) } : {}),
    ...(!window && !garage ? { door_sill_strip: W + T.sill_strip_up_mm / 500, door_sill_flashing: W + T.flashing_past_mm / 500 } : {}),
  };
}

/** @param {any} b builder @param {any} rules rules.framing @param {any} o the opening @param {number} w @param {number} h rough opening, mm @param {boolean} heated @param {Set<string>} [only] of the list only these */
export function openingTrim(b, rules, o, w, h, heated, only) {
  const T = rules.opening_trim, note = { casing_outside: 'round windows and doors, on a batten over the joint', head_flashing: 'over the casings, up behind the wind barrier', sill_flashing: 'under the windows', joint_wool: 'in the middle of the joint round windows and doors', backing_strip: 'inside in the joint, behind the sealant', joint_sealant: 'inside round windows and doors, the airtight line', lining_board: 'round windows and doors inside', casing_inside: 'round windows and doors in exterior walls; interior doors come with theirs', window_board: 'inside under the windows' };
  const pieces = b.trimPieces ??= new Map();
  for (const [id, m] of Object.entries(trimOf(T, o, w, h, heated))) {
    if (only && !only.has(id)) continue;
    // a window board and the flashing of a sill have no joint: pieces for wholePieces(), not metres
    if (WHOLE.has(id)) pieces.set(id, [...(pieces.get(id) ?? []), m]); else b.quantity(id, m, note[id]);
  }
}

/** What lies in one piece from side to side: bought by the lengths it is cut from. */
const WHOLE = new Map([['window_board', 'one piece under every window, 50 past the hole at both sides'], ['door_sill_flashing', 'under the sill of every outside door (tröskelplåt)']]);

/**
 * How many stock lengths the pieces are cut from, the longest first; a piece longer than a stock length has a joint.
 * @param {number[]} pieces m @param {number} stock m
 */
export function stockLengths(pieces, stock) {
  /** @type {number[]} */ const left = [];
  for (const p of pieces.flatMap((x) => [...Array(Math.max(0, Math.ceil(x / stock - 1e-9) - 1)).fill(stock), x - stock * Math.max(0, Math.ceil(x / stock - 1e-9) - 1)]).sort((a, b) => b - a)) {
    const i = left.findIndex((r) => r >= p - 1e-9);
    if (i < 0) left.push(stock - p); else left[i] -= p;
  }
  return left.length;
}

/** The pieces of all windows and doors together on the shopping list, as whole stock lengths. @param {any} b builder */
export function wholePieces(b) {
  for (const [id, pieces] of b.trimPieces ?? []) { const L = b.cat.material(id).pack; b.quantity(id, stockLengths(pieces, L) * L, WHOLE.get(id)); }
  delete b.trimPieces;
}

/**
 * The insect mesh across the ventilated cavity of the cladding, m: at the foot of the walls (also of an upper wall over a
 * lean-to roof), not under a door, and over the windows and doors. @param {any[]} levels the storeys (h)
 */
export function cavityMesh(levels) {
  let m = 0;
  for (const [k, lv] of levels.entries()) for (const w of lv.walls) {
    if (!w.exterior || !w.layers.some((l) => l.kind === 'cavity')) continue;
    const list = (lv.openings.get(w.id) ?? []).filter((o) => !o.gable), wide = (test) => list.filter(test).reduce((s, o) => s + o.width, 0);
    m += wide(() => true) + (!k || w.outerFrom ? w.len - wide((o) => o.kind === 'door') : 0);
  }
  return m / 1000;
}
