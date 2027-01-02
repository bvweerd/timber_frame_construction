// The parts list, the cutting plan and the shopping list as CSV, for a spreadsheet or a request for a quote. In Swedish and
// Dutch a spreadsheet expects a semicolon and a decimal comma, in English a comma and a point.
const BOM = String.fromCharCode(0xfeff);   // so that Excel reads å and ² as UTF-8

/** @param {any[][]} rows @param {string} lang */
export function csv(rows, lang) {
  const local = lang === 'sv' || lang === 'nl', sep = local ? ';' : ',';
  const cell = (v) => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') { const s = Number.isFinite(v) ? String(Math.round(v * 100) / 100) : ''; return local ? s.replace('.', ',') : s; }
    let s = String(v).replace(/\r\n?/g, '\n');
    if (/^[=+\-@\t]/.test(s)) s = `'${s}`;   // a text of somebody else must not become a formula
    return /[";,\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return `${BOM}${rows.map((r) => r.map(cell).join(sep)).join('\r\n')}\r\n`;
}

const size = (s) => s.replace('x', ' × ');

/** What to buy: the timber per section and length, then every line of the shopping list. @param {any} res @param {(s: string) => string} t @param {(s: string) => string} tm */
export function shoppingRows(res, t, tm) {
  const notes = res.project.purchase?.prices ?? {}, state = (l) => (l.own ? t('own price') : l.verify ? t('indicative') : t('catalogue')), per = { pack: t('pack'), pc: t('pc') };
  const head = [t('Item'), t('Swedish name'), t('Material'), t('Length (mm)'), t('Number'), t('Unit'), t('Price per unit (kr)'), t('Price (kr)'), t('Price from'), t('Supplier'), t('Buy')];
  const timber = res.cutting.sections.flatMap((s) => s.buy.map((b) => { const name = tm(res.model.groups[s.group]?.name ?? s.group), each = (b.length / 1000) * b.pricePerM;
    return [`${name} ${size(s.section)}`, '', name, b.length, b.count, per.pc, each, each * b.count, state(s), notes[s.key]?.note ?? '', `${b.count} × ${b.length} mm`]; }));
  const goods = res.shopping.map((l) => [tm(l.name), l.nameSv, tm(l.mat), null, l.n, per[l.per], l.n ? l.price / l.n : null, l.price, state(l), notes[l.key]?.note ?? '', tm(l.buy)]);
  return [head, ...timber, ...goods, [t('Total (indicative)'), '', '', null, null, '', null, res.costs.total, '', '', '']];
}

/** @param {any} res @param {(s: string) => string} t @param {(s: string) => string} tm */
export function partsRows(res, t, tm) {
  return [[t('Pos.'), t('Part'), t('Number'), t('Section'), t('Timber'), t('Length (mm)'), t('Angle A (°)'), t('Angle B (°)'), t('Note')],
    ...res.parts.map((r) => [r.pos, tm(r.name), r.count, size(r.section), tm(res.model.groups[r.group]?.name ?? r.group), r.length, r.angleA, r.angleB, tm(r.note ?? '')])];
}

/** One line per piece to saw, board by board. @param {any} res @param {(s: string) => string} t @param {(s: string) => string} tm */
export function cuttingRows(res, t, tm) {
  let n = 0;
  return [[t('Board'), t('Timber'), t('Section'), t('Board length (mm)'), t('From'), t('Pos.'), t('Part'), t('Length (mm)'), t('Angle A (°)'), t('Angle B (°)'), t('Rest (mm)')],
    ...res.cutting.sections.flatMap((s) => s.boards.flatMap((b) => { n++;
      return b.pieces.map((p) => [n, tm(res.model.groups[s.group]?.name ?? s.group), size(s.section), b.length, b.stock ? t('own stock') : t('to buy'), p.pos, tm(p.name), p.length, p.angleA, p.angleB, Math.round(b.rest)]); }))];
}
