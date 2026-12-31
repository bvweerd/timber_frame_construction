// What the user knows better than the catalogue (project.purchase): the price of a supplier and the timber that lies ready.
//   prices: { [key of a line]: { price, note } }   kr per pack, piece or (timber) metre; note: supplier, date of the quote
//   stock:  [{ id, group, section, length, count }]   boards the user has; the cutting plan fills them first
// A price stands with what is bought, not with a line number, so it stays when the design changes; a price or a board that
// fits nothing any more is kept and shown (`unused`), never dropped in silence. Pure data, also from a file of somebody else.

const amount = (v) => (v === null || v === '' || v === undefined || typeof v === 'boolean' || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Number(v));
/** The key of the timber of a section. @param {string} group @param {string} section */
export const timberKey = (group, section) => `timber|${group}|${section}`;

/** @param {any} [p] project.purchase @returns {{ price: (key: string) => number | null, stock: { id: string, group: string, section: string, length: number, count: number }[] }} */
export function purchaseOf(p) {
  const prices = p?.prices && typeof p.prices === 'object' ? p.prices : {};
  return {
    price: (key) => (Object.hasOwn(prices, key) ? amount(prices[key]?.price) : null),
    stock: (Array.isArray(p?.stock) ? p.stock : []).map((s) => ({ id: String(s?.id ?? ''), group: String(s?.group ?? ''), section: String(s?.section ?? ''), length: amount(s?.length) ?? 0, count: Math.min(9999, Math.floor(amount(s?.count) ?? 0)) }))
      .filter((s) => s.length > 0 && s.count > 0),
  };
}

/**
 * How much of the total is a price of the user, a checked price of the catalogue or an indicative one, and what of
 * project.purchase is not used. @param {any} res result of run()
 */
export function purchaseState(res) {
  const p = res.project.purchase ?? {}, lines = [...res.cutting.sections.map((s) => ({ key: s.key, price: s.price, own: s.own, verify: s.verify })), ...res.shopping];
  const sum = (f) => Math.round(lines.filter(f).reduce((a, l) => a + l.price, 0)), keys = new Set(lines.map((l) => l.key));
  const used = new Map();
  for (const s of res.cutting.sections) for (const b of s.boards) if (b.stock) used.set(b.stock, (used.get(b.stock) ?? 0) + 1);
  return {
    own: sum((l) => l.own), indicative: sum((l) => !l.own && l.verify), total: res.costs.total,
    unused: Object.keys(p.prices ?? {}).filter((k) => !keys.has(k) && amount(p.prices[k]?.price) !== null),
    stock: purchaseOf(p).stock.map((s) => ({ ...s, used: used.get(s.id) ?? 0 })),
  };
}
