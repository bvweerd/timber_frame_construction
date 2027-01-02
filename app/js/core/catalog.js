// Catalogue: Swedish timber sections, fasteners, items and bought units (windows, doors).
// Pure logic (no fetch/yaml) so Node can use it too. Ported from Buildplans kern/catalogus.js (docs/provenance.md).

/** "45x95" → { t: 45, w: 95 } @param {string} size */
export function parseSize(size) {
  const [t, w] = String(size).split('x').map(Number);
  return { t, w };
}

const r1 = (x) => Math.round(x * 10) / 10;

/** The lowest strength class of the rules (structure.yaml timber): on the safe side where the class is not known. */
export const LOWEST_CLASS = 'C14';

/** How deep a screw has to go into the second part: 6 d, less the 1 mm a screw of 80 through 45 mm leaves. @param {number} d */
export const minTip = (d) => 6 * d - 1;

export class Catalog {
  /** @param {any} timber @param {any} fasteners @param {any} [materials] catalog/materials_se.yaml */
  constructor(timber, fasteners, materials = { materials: {}, units: {} }) {
    this.timber = timber;
    this.fasteners = fasteners;
    this.materials = materials;
  }

  /** A material bought by area, volume or length (sheets, insulation, membranes, slab). @param {string} id */
  material(id) { return this.materials.materials?.[id]; }
  /** Mineral wool of a thickness, if the catalogue has it. @param {number} t */
  insulation(t) { return this.material(`mineral_wool_${t}`) ? `mineral_wool_${t}` : null; }
  /** Thicknesses of the mineral wool batts in the catalogue (mineral_wool_<t>), thickest first. @returns {number[]} */
  batts() { return Object.keys(this.materials.materials ?? {}).map((k) => /^mineral_wool_(\d+)$/.exec(k)?.[1]).filter(Boolean).map(Number).sort((a, x) => x - a); }
  /** Price of a house window or door: base + per m² of the rough opening. @param {string} id @param {number} m2 */
  unitPrice(id, m2) { const u = this.materials.units?.[id]; return u ? Math.round(u.price_base + u.price_per_m2 * m2) : null; }

  get stockLengths() { return [...this.timber.stock_lengths_mm].sort((a, b) => a - b); }
  get maxLength() { return Math.max(...this.timber.stock_lengths_mm); }
  /** Longest length you can buy of a section (a group can have its own lengths, e.g. glulam). */
  maxLengthOf(group, size) { const o = this.lengthOptions(group, size); return o.length ? o[o.length - 1].length : this.maxLength; }
  get kerf() { return this.timber.kerf_mm ?? 3; }
  get endTrim() { return this.timber.end_trim_mm ?? 0; }
  get usableOffcut() { return this.timber.usable_offcut_mm ?? 300; }

  /** @param {string} group */
  group(group) { return this.timber.groups[group]; }

  /** Find a section in (one of) the groups: { group, item } or null. @param {string} size @param {string[]} groups */
  findSection(size, groups) {
    for (const g of groups) {
      const item = this.timber.groups[g]?.sections.find((d) => d.size === size);
      if (item) return { group: g, item };
    }
    return null;
  }

  /** All sections that exist in the given groups. @param {string[]} groups */
  sections(groups) {
    const s = new Set();
    for (const g of groups) for (const d of this.timber.groups[g]?.sections ?? []) s.add(d.size);
    return [...s];
  }

  /** @param {string} group @param {string} size */
  pricePerM(group, size) {
    const item = this.timber.groups[group]?.sections.find((d) => d.size === size);
    if (item?.price_per_m) return item.price_per_m;
    const { t, w } = parseSize(size);
    return r1(t * w * this.timber.price_estimate.sek_per_mm2_per_m);
  }

  /** Is the price of a section an estimate, not one read in a store? @param {string} group @param {string} size */
  estimated(group, size) {
    const g = this.timber.groups[group], item = g?.sections.find((d) => d.size === size);
    return !!(g?.verify || item?.verify || !item?.price_per_m);
  }

  /** Lengths you can buy for a section: [{ length, pricePerM, short }]. @param {string} group @param {string} size */
  lengthOptions(group, size) {
    const gr = this.timber.groups[group];
    const it = gr?.sections.find((d) => d.size === size);
    const p = this.pricePerM(group, size);
    const opts = (it?.lengths ?? gr?.lengths ?? this.stockLengths).map((l) => ({ length: l, pricePerM: p, short: false }));
    if (it?.short) opts.push({ length: it.short.length ?? this.timber.short_length_mm ?? 2500, pricePerM: it.short.price_per_m ?? p, short: true });
    return opts.sort((a, b) => a.length - b.length);
  }

  /** @param {string} group */
  colour(group) { return this.timber.groups[group]?.colour ?? '#e6c88f'; }
  /** @param {string} group */
  density(group) { return this.timber.groups[group]?.density_kg_m3 ?? this.timber.density_kg_m3 ?? 480; }
  /** @param {string} group */
  groupName(group) { return this.timber.groups[group]?.name ?? group; }
  /** The strength class the catalogue states for a section (C24, GL30c); null without one, or where the timber is not graded and the class is only what the calculation takes. @param {string} group @param {string} size @returns {string | null} */
  strengthClass(group, size) {
    const g = this.timber.groups[group], item = g?.sections.find((d) => d.size === size);
    if (g?.graded === false) return null;
    return item?.class ?? /\bC\d\d\b/.exec(item?.type ?? '')?.[0] ?? g?.strength_class ?? null;
  }
  /** The class of the glulam of the catalogue. @returns {string} */
  glulamClass() { return this.strengthClass('glulam', '') ?? LOWEST_CLASS; }
  /** The class a calculation takes for a section: what the catalogue states, and the lowest one, C14, where it states none (ungraded, or not in these groups). @param {string} size @param {string[]} [groups] @returns {string} */
  calcClass(size, groups = ['structural']) {
    const f = this.findSection(size, groups);
    return (f && this.strengthClass(f.group, size)) ?? LOWEST_CLASS;
  }

  // ---------- fasteners ----------
  /** Shortest screw of a type that is at least minLength. @param {string} type @param {number} minLength */
  chooseScrew(type, minLength) {
    const s = this.fasteners.screws[type];
    if (!s) throw new Error(`Unknown screw type ${type}`);
    const L = s.lengths.find((l) => l >= minLength - 0.5) ?? s.lengths[s.lengths.length - 1];
    return { type, d: s.diameter, L, tooShort: L < minLength - 0.5 };
  }

  /**
   * The first of these types with a length that goes at least MIN_TIP diameters into the second part (EN 1995-1-1 8.3.1.2,
   * 8.7.2 (3)) and stays 5 mm inside it, or null; as deep as wanted where it can. @param {number} through mm @param {number} receive mm @param {string[]} types @param {number} [want] mm
   */
  fitScrew(through, receive, types, want = 0) {
    for (const type of types) {
      const s = this.fasteners.screws[type], ok = s.lengths.filter((l) => l >= through + minTip(s.diameter) && l <= through + receive - 5);
      if (ok.length) return { type, penetration: (ok.find((l) => l >= through + want - 0.5) ?? ok.at(-1)) - through };
    }
    return null;
  }

  /**
   * As fitScrew, slanting where no length fits square to the joint: tilt is the sine of the angle with it, through along the screw.
   * @param {number} through mm @param {number} receive mm @param {string[]} types @param {number} [want] mm
   */
  tiltScrew(through, receive, types, want = 0) {
    for (const tilt of [0, 0.25, 0.4, 0.5]) { const c = Math.sqrt(1 - tilt * tilt), f = this.fitScrew(through / c, receive / c, types, want); if (f) return { ...f, tilt, cos: c, through: through / c, receive: receive / c }; }
    return null;
  }

  /** @param {number} d @param {number} grip */
  chooseBolt(d, grip) {
    const b = this.fasteners.bolts.carriage_bolt;
    const need = grip + this.fasteners.bolts.nut_washer_height_mm;
    const L = b.lengths.find((l) => l >= need) ?? b.lengths[b.lengths.length - 1];
    return { d, L, tooShort: L < need };
  }

  /** @param {string} type @param {number} L @param {string} mat */
  screwPrice(type, L, mat) { return r1((this.fasteners.screws[type].price_per_100mm[mat] ?? 1) * L / 100); }

  /** @param {number} d @param {number} L @param {string} mat */
  boltPrice(d, L, mat) {
    const b = this.fasteners.bolts.carriage_bolt;
    return r1((b.price_per_100mm[mat] ?? 7) * (b.diameter_factor[d] ?? 1) * L / 100);
  }

  /** An item (hardware, roofing, pier) or a bought unit (window, door). @param {string} id */
  item(id) { return this.fasteners.items?.[id] ?? this.fasteners.units?.[id] ?? this.materials.units?.[id]; }
}
