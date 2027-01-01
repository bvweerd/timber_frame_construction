// The climate impact of the materials of a design (kg CO2e, modules A1–A3, fossil), from what is bought: the boards of the
// cutting plan and every line of the shopping list, times a factor of rules/carbon.yaml. A line without a factor is
// reported by name, with its mass where that is known, and never counted as 0 in silence (as an empty post in budget.js).
// The boards the user has in stock (stockM) were made too: they count.
import { TRUSS, ROLE } from '../core/roles.js';
import { volume } from '../core/geometry.js';

/** The timber of the trusses the truss maker delivers, as drawn (kg). @param {any} model @param {number} density */
function trussMass(model, density) {
  return model.shapes.filter((d) => d.role !== ROLE.gusset && (TRUSS.has(d.role) || d.role === ROLE.gableTrussStud)).reduce((s, d) => s + volume(d) * 1e-9 * density, 0);
}

/**
 * The mass of one line of the shopping list (kg), or null when it is not known.
 * @param {any} l line @param {any} d its entry in `products` @param {any} f its factor @param {import('../core/catalog.js').Catalog} cat
 */
function massOf(l, d, f, cat) {
  const wood = cat.timber.density_kg_m3 ?? 480, density = d.density ?? f?.density, id = String(l.id).split(':')[0];
  if (d.kg_each) return l.count * d.kg_each;
  if (d.section) return l.count * (d.length_m ?? 1) * d.section[0] * d.section[1] * 1e-6 * wood;
  if (d.kg_m2) { const [w, h] = String(l.id).split(':')[1]?.split('x').map(Number) ?? []; return w && h ? (l.count * w * h * 1e-6) * d.kg_m2 : null; }
  const amount = l.count * (cat.material(id)?.pack ?? 1);          // m², m³, m or pieces
  if (d.kg) return amount * d.kg;
  if (!density) return null;
  return d.m3 ? amount * density : d.mm ? (amount * d.mm * density) / 1000 : null;
}

/**
 * What one design counts and the other does not, of at least 1 % of the price: a difference between their totals then says
 * nothing about it (a roof covering without a factor would look like a gain). @param {any} a @param {any} b `carbon` of brief()
 * @returns {{ here: string[], there: string[] }} not counted in a, but not missing in b; and the other way round
 */
export function uncounted(a, b) {
  const only = (x, y) => x.missing.filter((r) => r.price >= 0.01 * x.price && !y.missing.some((q) => q.key === r.key)).map((r) => r.name);
  return { here: only(a, b), there: only(b, a) };
}

/**
 * @param {{ cutting: any, shopping: any[], model: any }} res
 * @param {any} R rules.carbon @param {import('../core/catalog.js').Catalog} cat @param {number} floor floor area (m²), floorArea() of brief.js
 */
export function carbon(res, R, cat, floor) {
  /** @type {Map<string, any>} */ const rows = new Map();
  const add = (key, name, group, factor, kg, price, standIn = '') => {
    const co2e = factor && kg != null ? kg * R.factors[factor].co2e : null, had = rows.get(key);
    if (!had) rows.set(key, { key, name, group, factor: factor ?? null, kg, co2e, price, standIn });
    else { had.price += price; had.kg = had.kg == null || kg == null ? had.kg ?? kg : had.kg + kg; if (co2e != null) had.co2e = (had.co2e ?? 0) + co2e; }
  };
  for (const s of res.cutting.sections) {
    const [t, w] = String(s.section).split('x').map(Number), kg = (s.boughtM + (s.stockM ?? 0)) * t * w * 1e-6 * cat.density(s.group);
    add(`timber:${s.group}`, cat.groupName(s.group), 'timber', R.timber[s.group], kg, s.price);
  }
  const together = (R.together ?? []).map((x) => ({ name: x.name, re: new RegExp(x.goods) }));
  let trusses = 0, drawn = false;
  for (const l of res.shopping) {
    if (!(l.count > 0)) continue;
    const id = String(l.id).split(':')[0], d = R.products[id];
    if (d?.model) { drawn = true; trusses += l.price; continue; }
    const f = d && R.factors[d.factor], lot = d ? null : together.find((x) => x.re.test(id));
    if (lot) add(`together:${lot.name}`, lot.name, null, null, null, l.price);
    // windows and doors of every size: one row
    else add(id, String(l.id).includes(':') ? cat.materials.units?.[id]?.name ?? l.name : l.name, d?.group ?? null, d?.factor, d ? massOf(l, d, f, cat) : null, l.price, d?.stand_in ?? '');
  }
  if (drawn) {
    const kg = trussMass(res.model, cat.timber.density_kg_m3 ?? 480), d = R.products.roof_truss;
    add('trusses', R.groups[d.group], d.group, d.factor, kg > 0 ? kg : null, trusses);
  }
  const all = [...rows.values()], done = all.filter((r) => r.co2e != null).sort((a, b) => b.co2e - a.co2e);
  const missing = all.filter((r) => r.co2e == null).sort((a, b) => (b.kg ?? -1) - (a.kg ?? -1));
  const sum = (list, k) => list.reduce((s, r) => s + (r[k] ?? 0), 0), total = sum(done, 'co2e'), kg = sum(done, 'kg'), kgMissing = sum(missing, 'kg');
  const groups = Object.entries(R.groups).map(([id, name]) => { const own = done.filter((r) => r.group === id); return { id, name, kg: sum(own, 'kg'), co2e: sum(own, 'co2e') }; }).filter((g) => g.co2e > 0).sort((a, b) => b.co2e - a.co2e);
  return {
    total, area: floor, perM2: floor > 0 ? total / floor : null, kg, kgMissing,
    /** share of the known mass that has a factor */ covered: kg + kgMissing > 0 ? kg / (kg + kgMissing) : 0,
    /** share of the price of the materials without a factor: shows what the mass hides (a heat pump has no mass here) */ priceMissing: sum(missing, 'price') / (sum(all, 'price') || 1),
    /** price of all materials */ price: sum(all, 'price'),
    /** lines whose mass is not known either */ unweighed: missing.filter((r) => r.kg == null).length,
    groups, rows: done, missing,
  };
}
