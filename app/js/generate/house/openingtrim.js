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
  };
}

/** @param {any} b builder @param {any} rules rules.framing @param {any} o the opening @param {number} w @param {number} h rough opening, mm @param {boolean} heated */
export function openingTrim(b, rules, o, w, h, heated) {
  const T = rules.opening_trim, note = { casing_outside: 'round windows and doors, on a batten over the joint', head_flashing: 'over the casings, up behind the wind barrier', sill_flashing: 'under the windows', joint_wool: 'in the middle of the joint round windows and doors', backing_strip: 'inside in the joint, behind the sealant', joint_sealant: 'inside round windows and doors, the airtight line', lining_board: 'round windows and doors inside', casing_inside: 'round windows and doors in exterior walls; interior doors come with theirs', window_board: 'inside under the windows' };
  for (const [id, m] of Object.entries(trimOf(T, o, w, h, heated))) b.quantity(id, m, note[id]);
}
