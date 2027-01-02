// The shopping list per stage of the building (rules/deliveries.yaml): what has to be on the site when, and the weight
// of every wall frame, for the hands or the crane that raise it. A board of the cutting plan, or a box of screws, that
// is used in more than one stage comes with the first of them; so do hangers and brackets (by the assembly they stand in), nails (by what
// they fix) and the goods of `early`.

/** The role of a part whose frame is raised without it: it goes on the standing wall. */
const LATER = new Set(['batten', 'lining', 'cavityBatten']);

/** The timber of a wall frame as it is raised. @param {any} m the model @param {any} a its assembly @returns {any[]} */
export const frameParts = (m, a) => m.parts.filter((p) => !p.of && !LATER.has(p.role) && p.assembly?.includes(a.id));

/**
 * @param {any} res the result of run() @param {any} R rules.deliveries @param {import('../core/catalog.js').Catalog} cat
 * @returns {{ stages: { id: string, name: string, note: string, price: number, timber: any[], goods: any[] }[], walls: { name: string, kg: number, people: number }[] }}
 */
export function deliveries(res, R, cat) {
  const m = res.model, defs = R.stages.map((s) => ({ ...s, roles: s.roles && new RegExp(s.roles), assemblies: s.assemblies && new RegExp(s.assemblies), goods: s.goods && new RegExp(s.goods) }));
  const asm = new Map(m.assemblies.map((a) => [a.id, a.name])), rank = (id) => R.order.indexOf(id);
  const outer = (x) => asm.get(x.assembly?.[0]) ?? '', byAssembly = (x) => defs.find((s) => s.assemblies?.test(outer(x)))?.id ?? 'frame';
  const ofPart = (p) => defs.find((s) => s.roles?.test(p.role))?.id ?? byAssembly(p), first = (list) => list.reduce((a, b) => (rank(b) < rank(a) ? b : a));
  const stages = R.order.map((id) => { const s = defs.find((x) => x.id === id); return { id, name: s.name, note: s.note, price: 0, timber: /** @type {any[]} */ ([]), goods: /** @type {any[]} */ ([]) }; });
  const at = (id) => stages[rank(id)];

  // timber: a board goes with the earliest of its pieces
  const pos = new Map();
  for (const r of res.parts) pos.set(r.pos, first(r.parts.map(ofPart)));
  for (const sec of res.cutting.sections) for (const b of sec.boards) {
    if (b.stock) continue;   // the user has it already
    const s = at(first(b.pieces.map((p) => pos.get(p.pos)))), key = `${sec.group}|${sec.section}|${b.length}`;
    let row = s.timber.find((x) => x.key === key);
    if (!row) s.timber.push(row = { key, section: sec.section, group: sec.group, length: b.length, count: 0, price: 0 });
    const price = (b.length / 1000) * b.pricePerM;
    row.count++; row.price += price; s.price += price;
  }
  // fixings: a box comes with the first use of its screws
  const use = new Map();
  for (const f of m.fixings) { const k = fixingKey(f), s = byAssembly(f), was = use.get(k); if (!was || rank(s) < rank(was)) use.set(k, s); }
  const early = (R.early ?? []).map((e) => ({ ...e, goods: new RegExp(e.goods), note: e.note && new RegExp(e.note) })), placed = new Map();
  for (const s of m.shapes) if (s.hardware && outer(s)) placed.set(s.hardware.id, first([byAssembly(s), ...(placed.has(s.hardware.id) ? [placed.get(s.hardware.id)] : [])]));
  /** The stage of a material, an item or a unit: by its kind, or sooner where a part of it is used sooner. @param {string} id @returns {string | undefined} */
  const ofGoods = (id) => {
    const own = defs.find((s) => s.goods?.test(id))?.id; if (!own) return undefined;
    const notes = [...(m.quantities?.get(id)?.notes ?? [])], soon = early.filter((e) => e.goods.test(id) && (!e.note || notes.some((n) => e.note.test(n))) && (!e.step || m.stepIds?.includes(e.step))).map((e) => e.stage);
    return first([own, ...soon, ...(placed.has(id) ? [placed.get(id)] : []), ...(m.fastens?.get(id) ?? []).map((x) => ofGoods(x)).filter(Boolean)]);
  };
  for (const l of res.shopping) {
    const id = l.kind === 'fixing' ? use.get(l.id) : ofGoods(l.id);
    const s = at(id ?? 'frame');
    s.goods.push({ ...l, unplaced: id == null }); s.price += l.price;
  }
  for (const s of stages) s.timber.sort((a, b) => a.group.localeCompare(b.group) || b.section.localeCompare(a.section, 'en', { numeric: true }) || b.length - a.length);

  const walls = m.assemblies.filter((a) => /^Wall /.test(a.name)).map((a) => {
    const kg = frameParts(m, a).reduce((s, p) => s + p.t * p.w * p.length * 1e-9 * cat.density(p.group), 0);
    return { name: a.name, kg: Math.round(kg), people: Math.max(1, Math.ceil(kg / 2 / R.lift.kg_per_person)) };
  }).filter((w) => w.kg > 0);
  return { stages: stages.filter((s) => s.timber.length || s.goods.length), walls };
}

/** The key of a fixing in the shopping list: screws of a type and length, bolts of a size. */
export const fixingKey = (f) => (f.kind === 'bolt' ? `bolt|${f.d}|${f.L}|${f.mat}` : `screw|${f.type}|${f.L}|${f.mat}`);
