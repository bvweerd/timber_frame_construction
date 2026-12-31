// Lists: parts list, cutting plan (first-fit-decreasing over stock lengths), fixings and items with packs, costs.
// Ported from Buildplans analyse/lijsten.js (docs/provenance.md). The user's own prices and boards: purchase.js.

import { fixingKey } from './deliveries.js';
import { purchaseOf, timberKey } from './purchase.js';

const r1 = (x) => Math.round(x * 10) / 10;
const rnd = (x) => Math.round(x);

/** Parts grouped by name, group, section, length and angles; every part gets its position number. @param {any[]} parts */
export function partsList(parts) {
  const map = new Map();
  for (const d of parts) {
    if (d.of) continue;                 // a tooth of a cut stringer: part of its board
    const ang = [Math.abs(d.angleA), Math.abs(d.angleB)].map((h) => h.toFixed(1)).sort().join('/');
    const key = `${d.group}|${d.section}|${rnd(d.length)}|${ang}|${d.name}|${d.rip ? rnd(d.rip) : ''}`;
    if (!map.has(key)) map.set(key, { key, name: d.name, group: d.group, section: d.section, t: d.t, w: d.w, length: d.length, angleA: d.angleA, angleB: d.angleB, rip: d.rip, note: d.rip ? [`rip to ${rnd(d.rip)} mm`, d.note].filter(Boolean).join(' · ') : d.note, parts: [] });
    map.get(key).parts.push(d);
  }
  const list = [...map.values()].sort((a, b) => a.group.localeCompare(b.group) || b.t * b.w - a.t * a.w || b.length - a.length || a.name.localeCompare(b.name));
  list.forEach((r, i) => { r.pos = i + 1; r.count = r.parts.length; for (const d of r.parts) d.pos = r.pos; });
  return list;
}

/**
 * Cutting plan per section: try every stock length as the board size, fill boards first-fit-decreasing, then buy
 * per board the cheapest length that holds its pieces; the cheapest plan wins. Mitred pieces with the same angle
 * nest on one board. Boards the user has (purchase.stock) are filled first and cost nothing.
 * @param {any[]} list @param {import('../core/catalog.js').Catalog} cat @param {any} [purchase] project.purchase
 */
export function cuttingPlan(list, cat, purchase) {
  const mine = purchaseOf(purchase);
  const kerf = cat.kerf, trim = cat.endTrim, minRest = cat.usableOffcut, rad = (g) => (g * Math.PI) / 180;
  const perSection = new Map();
  for (const r of list) {
    const k = `${r.group}|${r.section}`;
    if (!perSection.has(k)) perSection.set(k, { group: r.group, section: r.section, w: r.w, pieces: [] });
    const par = Math.abs(r.angleA) > 0.05 && Math.abs(Math.abs(r.angleA) - Math.abs(r.angleB)) < 0.05;
    for (let i = 0; i < r.count; i++) perSection.get(k).pieces.push({ pos: r.pos, length: r.length, name: r.name, angle: par ? Math.abs(r.angleA) : 0, angleA: Math.abs(r.angleA), angleB: Math.abs(r.angleB), w: r.w });
  }
  const need = (prev, s) => {
    if (prev && s.angle > 0 && Math.abs(prev.angle - s.angle) < 0.05) { const t = Math.tan(rad(s.angle)); return { extra: s.length - s.w * t + kerf / Math.cos(rad(s.angle)), nest: s.w * t }; }
    return { extra: s.length + kerf / Math.cos(rad(Math.max(s.angleA, prev?.angleB ?? 0))), nest: 0 };
  };
  const fits = (boards, s) => {
    for (const p of boards) {
      const n = need(p.pieces[p.pieces.length - 1], s);
      if (p.used + n.extra - kerf <= p.cap + 1e-6) { p.pieces.push({ ...s, offset: p.used - n.nest }); p.used += n.extra; return true; }
    }
    return false;
  };
  const place = (boards, s, cap) => {
    if (fits(boards, s)) return;
    const p = { cap, used: trim, pieces: [] }, n = need(null, s);
    p.pieces.push({ ...s, offset: p.used }); p.used += n.extra; boards.push(p);
  };
  const sections = [];
  for (const sec of perSection.values()) {
    const sorted = sec.pieces.slice().sort((a, b) => b.length - a.length), key = timberKey(sec.group, sec.section), quoted = mine.price(key), listed = cat.pricePerM(sec.group, sec.section);
    // (a short stud, kortregel, keeps its surcharge over the price per metre of the user)
    // the user's own boards first, the shortest that takes a piece; a wide panel that is ripped in lanes is always bought
    const own = cat.group(sec.group)?.rip_lanes ? [] : mine.stock.filter((x) => x.group === sec.group && x.section === sec.section).sort((a, b) => a.length - b.length)
      .flatMap((x) => Array.from({ length: x.count }, () => ({ cap: x.length, length: x.length, used: trim, pieces: /** @type {any[]} */ ([]), pricePerM: 0, short: false, tooLong: false, stock: x.id })));
    const pieces = own.length ? sorted.filter((s) => !fits(own, s)) : sorted, taken = own.filter((b) => b.pieces.length);
    const opts = cat.lengthOptions(sec.group, sec.section).map((o) => (quoted === null ? o : { ...o, pricePerM: listed ? (quoted * o.pricePerM) / listed : quoted })), maxL = opts[opts.length - 1].length;
    let best = null;
    for (const cap of [...new Set(opts.map((o) => o.length))]) {
      if (pieces.length && pieces[0].length + trim > cap && cap !== maxL) continue;
      let boards = [];
      for (const s of pieces) place(boards, s, cap);
      // a wide panel (limfog): narrow pieces ripped side by side – every `lanes` packed strips are one board
      if (cat.group(sec.group)?.rip_lanes) {
        const W = Number(String(sec.section).split('x')[1]), w = Math.max(...pieces.map((x) => x.w));
        const lanes = Math.max(1, Math.floor((W + kerf) / (w + kerf)));
        const merged = [];
        for (let i = 0; i < boards.length; i += lanes) {
          const g = boards.slice(i, i + lanes);
          merged.push({ cap, used: Math.max(...g.map((x) => x.used)), lanes: g.length, pieces: g.flatMap((x, k) => x.pieces.map((q) => ({ ...q, lane: k }))) });
        }
        boards = merged;
      }
      let cost = 0, total = 0;
      for (const p of boards) {
        const o = opts.filter((x) => x.length >= p.used - kerf - 1e-6).sort((a, b) => a.length * a.pricePerM - b.length * b.pricePerM)[0];
        const pick = o ?? opts[opts.length - 1];
        Object.assign(p, { length: pick.length, pricePerM: pick.pricePerM, short: pick.short, tooLong: !o });
        cost += (pick.length / 1000) * pick.pricePerM; total += pick.length;
      }
      if (!best || cost < best.cost - 0.01 || (Math.abs(cost - best.cost) < 0.01 && boards.length < best.boards.length)) best = { boards, cost, total };
    }
    const buy = new Map();
    for (const p of [...best.boards, ...taken]) {
      p.rest = Math.max(0, p.length - p.used);
      p.usableRest = p.rest >= minRest;
      if (p.stock) continue;
      const k = `${p.length}|${p.short ? 1 : 0}`;
      if (!buy.has(k)) buy.set(k, { length: p.length, short: p.short, pricePerM: p.pricePerM, count: 0 });
      buy.get(k).count++;
    }
    const net = sorted.reduce((t, x) => t + x.length, 0), had = taken.reduce((t, b) => t + b.length, 0);
    sections.push({
      ...sec, key, own: quoted !== null, listed, verify: quoted === null && cat.estimated(sec.group, sec.section), pricePerM: quoted ?? listed, boards: [...best.boards.sort((a, b) => b.length - a.length), ...taken],
      buy: [...buy.values()].sort((a, b) => b.length - a.length),
      boughtM: best.total / 1000, neededM: net / 1000, price: Math.round(best.cost), yield: best.total + had ? net / (best.total + had) : 1, stockM: had / 1000,
    });
  }
  const sum = (f) => sections.reduce((t, x) => t + f(x), 0);
  return { sections, total: { boughtM: sum((x) => x.boughtM), neededM: sum((x) => x.neededM), price: sum((x) => x.price), stockM: sum((x) => x.stockM) } };
}

/** Smallest pack that holds `count`, else several of the largest. */
function pack(count, packs) {
  if (!packs?.length) return { text: `${count} pcs`, pieces: count, n: count, per: 'pc', size: 1 };
  const o = [...packs].sort((a, b) => a - b), p = o.find((x) => x >= count);
  if (p) return { text: `1 × pack of ${p}`, pieces: p, n: 1, per: 'pack', size: p };
  const g = o[o.length - 1], n = Math.ceil(count / g);
  return { text: `${n} × pack of ${g}`, pieces: n * g, n, per: 'pack', size: g };
}

/** Fixings (screws +10 % reserve, in packs; bolts with washer and nut) and items. @param {any[]} fixings @param {any[]} items @param {import('../core/catalog.js').Catalog} cat @param {Map<string, any>} [quantities] @param {any} [purchase] project.purchase: the user's own prices */
export function shoppingList(fixings, items, cat, quantities = new Map(), purchase = undefined) {
  const F = cat.fasteners, matName = (m) => F.materials[m]?.name ?? m;
  const map = new Map();
  for (const f of fixings) {
    const key = fixingKey(f);
    if (!map.has(key)) map.set(key, { ...f, count: 0, key, labels: new Set() });
    const e = map.get(key); e.count += f.count ?? 1; if (f.label) e.labels.add(f.label);
  }
  const lines = [];
  for (const e of map.values()) {
    if (e.kind === 'bolt') {
      const price = cat.boltPrice(e.d, e.L, e.mat), B = F.bolts;
      lines.push({ kind: 'fixing', id: e.key, name: `Carriage bolt M${e.d}×${e.L}`, nameSv: B.carriage_bolt.name_sv, mat: matName(e.mat), count: e.count, buy: `${e.count} pcs`, priceEach: price, price: r1(price * e.count), note: `hole Ø${e.hole} mm – ${[...e.labels].join(', ')}`, notes: [`hole Ø${e.hole} mm`, ...e.labels] });
      lines.push({ kind: 'fixing', id: e.key, part: 'washer', name: `Washer M${e.d} (large)`, nameSv: B.washer.name_sv, mat: matName(e.mat), count: e.count, buy: `${e.count} pcs`, priceEach: B.washer.price_each[e.mat], price: r1(B.washer.price_each[e.mat] * e.count), note: 'under the nut' });
      lines.push({ kind: 'fixing', id: e.key, part: 'nut', name: `Nut M${e.d}`, nameSv: B.nut.name_sv, mat: matName(e.mat), count: e.count, buy: `${e.count} pcs`, priceEach: B.nut.price_each[e.mat], price: r1(B.nut.price_each[e.mat] * e.count), note: '' });
    } else {
      const s = F.screws[e.type], v = pack(Math.ceil(e.count * 1.1), s.packs), priceEach = cat.screwPrice(e.type, e.L, e.mat);
      lines.push({ kind: 'fixing', id: e.key, name: `${s.name} ${s.diameter}×${e.L}`, nameSv: s.name_sv, mat: matName(e.mat), count: e.count, buy: v.text, priceEach, price: r1(priceEach * v.pieces), n: v.n, per: v.per, size: v.size, note: [...e.labels].join(', '), notes: [...e.labels], ...(s.verify ? { verify: true } : {}) });
    }
  }
  for (const q of quantities.values()) {
    const m = cat.material(q.id), need = q.amount * (1 + (m.waste ?? 0)), n = Math.ceil(need / m.pack - 1e-9);
    const u = { m2: 'm²', m3: 'm³', m: 'm' }[m.unit] ?? m.unit;
    lines.push({ kind: 'material', id: q.id, name: m.name, nameSv: m.name_sv, mat: '', count: n, buy: `${n} × ${m.pack} ${u} (${q.amount.toFixed(1)} ${u} + ${Math.round((m.waste ?? 0) * 100)} %)`, priceEach: m.price_each, price: r1(m.price_each * n), per: 'pack', note: [...q.notes].join(', '), notes: [...q.notes], verify: !!m.verify });
  }
  for (const it of items) if (it.count > 0) lines.push({ kind: it.unit || it.id in (F.units ?? {}) ? 'unit' : 'item', id: it.id, name: it.name, nameSv: it.nameSv ?? '', mat: '', count: it.count, buy: `${it.count} pcs`, priceEach: it.priceEach, price: r1(it.priceEach * it.count), note: it.note, notes: it.notes, verify: it.verify });
  // what a line is, whatever its number: the price of the user stands with it, per pack or piece (n of them)
  const mine = purchaseOf(purchase);
  for (const l of lines) {
    l.key = [l.id, l.part, l.size > 1 ? `pack ${l.size}` : ''].filter(Boolean).join('|'); l.n ??= l.count; l.per ??= 'pc';
    const own = mine.price(l.key);
    l.own = own !== null; l.listed = l.n ? Math.round((l.price / l.n) * 100) / 100 : 0;
    if (own !== null) { l.price = r1(own * l.n); l.verify = false; }
  }
  return lines;
}

/** @param {{ cutting: any, shopping: any[] }} o */
export function costs({ cutting, shopping }) {
  const timber = cutting.total.price;
  const by = (k) => Math.round(shopping.filter((x) => x.kind === k).reduce((s, x) => s + x.price, 0));
  const fixings = by('fixing'), items = by('item'), units = by('unit'), materials = by('material');
  return { timber, fixings, items, units, materials, total: timber + fixings + items + units + materials };
}
