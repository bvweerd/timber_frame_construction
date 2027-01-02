// The nails, screws and staples of everything that is counted by area, length or piece and not drawn screw by screw:
// boards, battens, sheets, membranes, tiles, brackets, windows and doors. One pass over the quantities at the end, by the
// table `fixings` in rules/framing.yaml, so a material cannot be on the list without its fasteners being thought of
// (tools/checks/fixings.mjs: every material and item of the catalogue has an entry).

/** The entry of an id: its own, else the longest pattern that fits (gutter_hook_* before gutter_*). @param {any} table @param {string} id */
export function entryOf(table, id) {
  if (table[id]) return table[id];
  const k = Object.keys(table).filter((x) => x.endsWith('*') && id.startsWith(x.slice(0, -1))).sort((a, b) => b.length - a.length)[0];
  return k ? table[k] : null;
}

/** Frame screws of a unit of w × h mm: both sides, and the head of a wide one. @param {any} U rules fixings.units @param {number} w @param {number} h */
export function frameScrews(U, w, h) {
  const along = (L) => Math.max(2, Math.ceil((L - 2 * U.from_corner_mm) / U.spacing_mm) + 1);
  return 2 * along(h) + (w > U.head_from_mm ? along(w) : 0);
}

/**
 * Adds the fasteners to the shopping list.
 * @param {any} b builder @param {any} rules rules.framing
 * @param {{ support?: number, eaves?: number, barge?: number, closed?: boolean }} [o] support: c/c of the rafters or trusses (mm); eaves,
 *   barge: m of eaves and verges of a tiled roof; closed: battens on screws (sheet metal, or a windy site)
 */
export function addFixings(b, rules, o = {}) {
  b.settle();   // every material is in: take the deductions off
  const F = rules.fixings, need = new Map();
  const add = (item, n, what, id) => { const x = need.get(item) ?? { n: 0, what: new Set(), ids: new Set() }; x.n += n; x.what.add(what); x.ids.add(id); need.set(item, x); };
  for (const q of b.quantities.values()) {
    const e = entryOf(F.materials, q.id), name = b.cat.material(q.id).name.split(/[,(]/)[0].trim();
    if (!e) { b.message('error', `Check: no fasteners known for ${q.id} (rules/framing.yaml, fixings).`, 'check.fixings'); continue; }
    if (e.item) add(o.closed && ['counter_batten_25', 'tile_batten_38'].includes(q.id) ? F.closed_covering.batten : e.item, q.amount * (e.per ?? (1000 * 1000 * e.per_support) / (e.cover_mm * (o.support ?? 600))), name, q.id);
  }
  for (const x of b.items) {
    if (x.unit) {
      const [id, size] = x.id.split(':'), [w, h] = size.split('x').map(Number);
      if (!F.units.none[id]) add(F.units.item, x.count * frameScrews(F.units, w, h), 'windows and doors', id);
      continue;
    }
    const e = F.items.fasteners.includes(x.id) ? null : entryOf(F.items, x.id);
    if (e?.item) add(e.item, x.count * e.per, x.name.split(/[,(]/)[0].trim(), x.id);
  }
  if (b.quantities.has('concrete_tile')) {
    const T = F.tiles, eaves = (o.eaves ?? 0) * 1000, barge = (o.barge ?? 0) * 1000;
    add(T.item, T.rows * ((2 * eaves) / T.cover_mm + barge / T.row_mm), 'the tiles of the outer rows at eaves, ridge and verges', 'concrete_tile');
  }
  for (const [item, x] of need) b.fastens.set(item, [...x.ids]);   // for the delivery stage: with the first goods they fix
  for (const [item, x] of need) b.item(item, Math.ceil(x.n * (1 + F.waste) - 1e-6), `for ${[...x.what].join('; ')}`);
}
