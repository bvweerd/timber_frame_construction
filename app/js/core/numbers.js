// The numbers of a project that comes from outside (a share link, a file, an old save). A number without an end, or a word
// where a number belongs, would keep the calculation going for ever (a roof with an overhang of 120 m, a wall of 10 km):
// every size is brought within wide limits. They are far outside what the app can build – inside them the generators
// still report what does not work – so a project written by the app passes unchanged.

/** [lowest, highest] by the name of the field, anywhere under `building`. Sizes in mm, angles in degrees. */
const RANGE = /** @type {Record<string, [number, number]>} */ ({
  pitch: [2, 70], leanPitch: [1, 70], overhang: [0, 2000], wallHeight: [100, 8000], clearHeight: [1000, 8000], clear: [100, 10000],
  length: [100, 60000], depth: [0, 60000], width: [50, 60000], height: [50, 10000], sill: [-500, 10000], centre: [-60000, 60000],
  eps: [0, 1000], insulation: [0, 1500], heel: [0, 2000], raisedFoot: [0, 2000], collarCeiling: [1000, 10000], existingAbove: [0, 20000],
  purlins: [0, 6], posts: [2, 60], cars: [1, 20], kw: [0, 200], sewerDepth: [0, 10000], setback: [0, 20000], terrace: [0, 20000],
});
/** The same under `site`. */
const SITE = /** @type {Record<string, [number, number]>} */ ({ snowLoad: [0, 15], windSpeed: [5, 60], north: [-360, 360], q50: [0.01, 20], dvut: [-60, 20], floorLevel: [-1000, 3000] });
/** Furthest from the middle of the plan that anything stands, and any other number in a building. */
const FAR = 60000, ANY = 1e5;

const isObject = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);

/** A number within its range; null and undefined (an automatic value) and true/false stay, what is no number becomes `or`. */
function within(/** @type {any} */ v, /** @type {[number, number]} */ [lo, hi], /** @type {any} */ or = null) {
  if (v === null || v === undefined || typeof v === 'boolean') return v;
  const n = typeof v === 'string' && v.trim() ? Number(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : or;
}

/** @param {any} v @param {any} base the same field of the template: what a word in the place of a number becomes @param {[number, number]} [range] */
function walk(v, base, range) {
  if (range && !Array.isArray(v) && !isObject(v)) return within(v, range, typeof base === 'number' ? base : null);
  if (typeof v === 'number') return within(v, [-ANY, ANY], 0);
  if (Array.isArray(v)) return v.map((x) => walk(x, undefined));
  if (!isObject(v)) return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'electrical' ? x : walk(x, base?.[k], Object.hasOwn(RANGE, k) ? RANGE[k] : undefined)]));
}

/** A point of the plan; null when it is none. */
const point = (/** @type {any} */ p) => (Array.isArray(p) && p.length >= 2 && p.slice(0, 2).every((x) => typeof x !== 'object' && x !== null && x !== '' && Number.isFinite(Number(x))) ? p.slice(0, 2).map((x) => Math.max(-FAR, Math.min(FAR, Number(x)))) : null);

/** The plan of a storey: walls with two points, rooms with an outline (one with no outline yet keeps an empty one). @param {any} S */
function plan(S) {
  const list = (/** @type {any} */ x) => (Array.isArray(x) ? x.filter(isObject) : x);
  if (S.walls) S.walls = list(S.walls).map((/** @type {any} */ w) => ({ ...w, a: point(w.a), b: point(w.b) })).filter((/** @type {any} */ w) => w.a && w.b);
  if (S.rooms) S.rooms = list(S.rooms).map((/** @type {any} */ r) => ({ ...r, poly: Array.isArray(r.poly) ? r.poly.map(point).filter(Boolean) : [] }));
  if (S.openings) S.openings = list(S.openings);
}

/** The building with every number in its range. @param {any} building @param {any} base that of the template */
export function boundedBuilding(building, base) {
  const b = walk(building, base), must = (/** @type {any} */ o, /** @type {any} */ from, /** @type {string[]} */ keys) => { for (const k of keys) if (o && typeof o[k] !== 'number' && typeof from?.[k] === 'number') o[k] = from[k]; };
  must(b, base, ['wallHeight', 'length', 'depth']); must(b.roof, base.roof, 'pitch overhang'.split(' '));
  plan(b); for (const S of Array.isArray(b.storeys) ? b.storeys : []) { plan(S); must(S, { wallHeight: base.wallHeight }, ['wallHeight']); }
  return b;
}

/** The site with every number in its range. @param {any} site @param {any} base */
export function boundedSite(site, base) {
  const s = { ...site };
  for (const [k, r] of Object.entries(SITE)) if (k in s) s[k] = within(s[k], r, base?.[k] ?? null);
  if (typeof s.snowLoad !== 'number') s.snowLoad = base.snowLoad;
  return s;
}
