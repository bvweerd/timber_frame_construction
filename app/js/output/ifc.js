// IFC4 export (STEP text) of the whole model for the structural engineer: every timber part with its real ends, the
// sheets, layers, foundation, hardware and installations, and the windows and doors as plain boxes, each in its storey
// with its position number, section, strength class and origin. Units mm, x to the east, y to the north of the plan, z = 0
// at the top of the ground floor. It is a planning basis, and says so. Which class a role becomes: ifcclasses.js; the
// text form: stepfile.js. Pure; the geometry is the same convex prism the 3D view and the drawings use.
import { add, mul, sub, dot, cross } from '../core/geometry.js';
import { ROLE, layerOf } from '../core/roles.js';
import { colourOf } from '../core/model.js';
import { kindOf } from './ifcclasses.js';
import { StepFile, real, text, guid } from './stepfile.js';

const APP = 'timber_frame_construction';
const STATUS = 'Planning basis, not an approved design: the structural engineer and the municipality decide.';
/** What our own property Bracing means, beside the checks on the building. */
const BRACING = 'TimberFrame_Part.Bracing = TRUE: this sheet, or the frame it is fixed to, belongs to a wall that the wind (racking) calculation of the app counts on; without it the house is less stable. LoadBearing is left out where the app does not know it.';
/** Half the depth of the box of a window or a door (mm): the depth of the frame in the 3D view. */
const FRAME = 35;
/** Classes whose standard property set (Pset_…Common) states whether they carry load. */
const COMMON = new Set('IfcBeam IfcColumn IfcMember IfcPlate IfcSlab IfcWall IfcFooting'.split(' '));
const LINEAR = new Set('IfcBeam IfcColumn IfcMember'.split(' '));

const list = (/** @type {number[]} */ p, digits = 4) => p.map((x) => real(x, digits));

/** The storeys as building storeys: { name, z, from }: an element at height h belongs to the last one with from <= h. @param {any} model */
function levelsOf(model) {
  const L = model.layout ?? {}, z0 = L.zF ?? 0, top = L.zTop ?? z0 + 2400, base = Math.min(L.groundZ ?? z0 - 200, z0 - 200);
  const S = L.storeys?.length ? L.storeys.map((s) => ({ z: s.z, H: s.H })) : [{ z: z0, H: top - z0 }];
  return [
    { key: 'foundation', z: base, from: -Infinity },
    ...S.map((s, i) => ({ key: `storey${i}`, z: s.z, from: i ? S[i - 1].z + S[i - 1].H : Math.min(base, z0 - 400) })),
    { key: 'roof', z: top, from: Math.max(top, (S.at(-1)?.z ?? z0) + 2400) },   // a room under the slope is higher than its knee walls
  ];
}

/** Which wall a part or shape stands in: its own element, else that of the parts made with it (a sheet of a wall). @param {any} model */
function wallFinder(model) {
  const own = (d) => (d.element?.startsWith('wall/') ? d.element.split('/')[1] : undefined), made = new Map();
  for (const d of model.parts) { const w = own(d), id = d.assembly?.at(-1); if (w && id !== undefined && !made.has(id)) made.set(id, w); }
  return (d) => own(d) ?? (d.element ? undefined : made.get(d.assembly?.at(-1)));
}

/** The index of the storey of an element. @param {any} d @param {any} kind @param {ReturnType<typeof levelsOf>} levels @param {number | undefined} storey of its wall */
function levelOf(d, kind, levels, storey) {
  const last = levels.length - 1, z = d.bottom.concat(d.top).map((p) => p[2]), hi = Math.max(...z), lo = Math.min(...z), mid = (hi + lo) / 2;
  if (kind.at === 'foundation') return 0;
  if (kind.at === 'roof') return last;
  // a floor belongs to the storey that stands on it: the nearest level at its top
  if (kind.at === 'floor') return levels.reduce((b, l, i) => (i && Math.abs(l.z - hi) < Math.abs(levels[b].z - hi) ? i : b), 1);
  if (kind.at === 'stair') return Math.max(1, levels.findLastIndex((l, i) => i < last && l.z <= mid));
  if (storey !== undefined) return storey + 1;
  return levels.findLastIndex((l) => l.from <= mid);
}

/**
 * What the app says of a part: does it carry load, and does the racking calculation count on it (a sheet on the frame of
 * a bracing wall, or a member of that frame)? undefined: not said. Never "carries nothing" of a part in a wall the wind
 * calculation uses, or that it does not judge: who takes out the walls without load would take the stability with them.
 * @param {any} d @param {any} kind @param {any} L @returns {{ loadBearing?: boolean, bracing?: boolean }}
 */
function duty(d, kind, L) {
  const [what, id, layer] = d.element?.split('/') ?? [], wall = what === 'wall' ? id : undefined, outer = L.exterior?.[wall ?? ''];
  const frame = layer === 'loadbearing' || layer === 'partition', on = d.braces ?? (frame ? wall : undefined), counts = L.racking?.[on ?? ''];
  // the inner frames of an exterior wall hold insulation
  const own = kind.bearing === 'wall' ? (outer && !frame ? false : L.loadBearing?.[wall ?? '']) : kind.bearing;
  return { loadBearing: own === false && on && counts !== false ? undefined : own, bracing: d.braces || kind.braces ? counts : undefined };
}

/**
 * The windows and doors of a house as boxes of the size of their rough opening, without the open passages (a shed has
 * them among its shapes, and so has a roof window).
 * @param {any} L the layout
 */
function units(L) {
  if (L.kind !== 'house') return [];
  return Object.entries(L.openings ?? {}).flatMap(([wall, os]) => os.filter((o) => L.wallAxes?.[wall] && (o.kind === 'window' || o.kind === 'door') && o.product !== 'passage').map((o) => {
    const A = L.wallAxes[wall], [lo, hi] = L.exterior?.[wall] ? [0, 0] : L.spans?.[wall] ?? [0, 0], v = (lo + hi) / 2 - FRAME, n = A.v;
    const bottom = [[o.u0, o.z0], [o.u1, o.z0], [o.u1, o.z1], [o.u0, o.z1]].map(([u, z]) => add(add(A.o, add(mul(A.u, u), mul(n, v))), [0, 0, z]));
    return { name: `${o.kind === 'door' ? 'Door' : 'Window'} ${o.id}`, id: o.id, role: ROLE[o.kind], element: `wall/${wall}/unit/${o.id}`, n, U: A.u, t: 2 * FRAME, bottom, top: bottom.map((p) => add(p, mul(n, 2 * FRAME))),
      colour: o.kind === 'door' ? '#4b6062' : '#8fb6c9', ...(o.kind === 'door' ? {} : { opacity: 0.5 }) };
  }));
}

/** Can a piece be drawn: every number of it is one, its axes have a length, and its outline (3 corners or more) and thickness a size. @param {any} d */
function sound(d) {
  if (!Number.isFinite(d.t) || d.t <= 0 || ![d.U, d.n, ...d.bottom, ...d.top].every((v) => v?.length === 3 && v.every(Number.isFinite))) return false;
  if ([d.U, d.n].some((v) => Math.abs(Math.hypot(...v) - 1) > 1e-3)) return false;
  const distinct = d.bottom.filter((p, i) => d.bottom.findIndex((q) => Math.hypot(...sub(p, q)) <= 0.05) === i);
  if (distinct.length < 3) return false;
  return Math.hypot(...distinct.reduce((s, p, i) => add(s, cross(sub(p, distinct[0]), sub(distinct[(i + 1) % distinct.length], distinct[0]))), [0, 0, 0])) > 0.1;
}

/**
 * Everything of the model, in order: every timber part with the pieces of its board (a notched rafter is drawn in convex
 * pieces, `of`), the shapes, the installations, the windows and doors.
 * @param {any} model @returns {{ d: any, pieces: any[] }[]}
 */
function everything(model) {
  const L = model.layout ?? {}, of = new Map();
  for (const d of model.parts) if (d.of) of.set(d.of, [...(of.get(d.of) ?? []), d]);
  const whole = model.parts.filter((d) => !d.of).map((d) => ({ d, pieces: [d, ...(of.get(d) ?? [])] }));
  return [...whole, ...[...model.shapes, ...(L.services?.shapes ?? []), ...units(L)].map((d) => ({ d, pieces: [d] }))];
}

/** What the file holds: everything that can be drawn (an unfinished plan can give a part without a size). @param {any} model @returns {{ d: any, pieces: any[] }[]} */
export const ifcElements = (model) => everything(model).filter(({ d }) => sound(d)).map(({ d, pieces }) => ({ d, pieces: pieces.filter(sound) }));
/** How many pieces the file leaves out. @param {any} model @returns {number} */
const leftOut = (model) => { const n = (/** @type {{ pieces: any[] }[]} */ es) => es.reduce((s, e) => s + e.pieces.length, 0); return n(everything(model)) - n(ifcElements(model)); };

/**
 * The names the user gave the rooms, for in the messages of the file: who reads "Anna's room" there reads who sleeps where.
 * They become the use and the id of the room: Bedroom r1; when several rooms share the name only the use, or "Room". A name that is
 * also a word of the message ("wall") changes that word too: better than a name in the file. `hide` works before the translation, `show` after it.
 * @param {any} project @param {(s: string) => string} t
 */
function rooms(project, t) {
  const all = [project.building, ...(project.building?.storeys ?? [])].flatMap((s) => s?.rooms ?? []).filter((r) => /\p{L}|\d{4}/u.test(r.name ?? ''));
  /** @type {Map<string, any[]>} */ const by = new Map();
  for (const r of all) by.set(String(r.name).trim(), [...(by.get(String(r.name).trim()) ?? []), r]);
  const names = [...by].sort(([a], [b]) => b.length - a.length);
  const own = { living: 'Living room', wc: 'Toilet', technical: 'Technical room', meter: 'Meter cupboard (meterkast)' };
  const use = (type) => own[type] ?? (type ? `${type[0].toUpperCase()}${type.slice(1).replace(/_/g, ' and ')}` : 'Room');
  const said = (rs) => { const u = new Set(rs.map((r) => use(r.type))); return `${t(u.size === 1 ? [...u][0] : 'Room')}${rs.length === 1 ? ` ${rs[0].id}` : ''}`; };
  const re = names.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${names.map(([n]) => n.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null;
  return {
    hide: (s) => (re ? s.replace(re, (x) => `§${names.findIndex(([n]) => n === x)}§`) : s),
    show: (s) => s.replace(/§(\d+)§/g, (x, i) => { const rs = names[Number(i)]?.[1]; return rs ? said(rs) : x; }),
  };
}

/** The project's name, or a word for one without. @param {any} res */
const titleOf = (res) => String(res.project.name ?? '').trim() || 'Plan';
/** Errors the app still reports. @param {any} res @returns {number} */
const openErrors = (res) => (res.model.messages ?? []).filter((m) => m.type === 'error').length;
/** What the file is, and how the building stands in the checks of the app. @param {any} res */
const statusOf = (res) => { const n = openErrors(res); return `${STATUS} Open errors in the checks of the app: ${n}.${n ? ' This building does not pass them yet.' : ''}`; };
/** @param {string} what @param {string[]} texts @returns {[string, string, string][]} */
const numbered = (what, texts) => texts.map((x, i) => [`${what}${String(i + 1).padStart(2, '0')}`, 'IfcText', x]);

/** What the user must know before the file goes out: nothing in it, how many errors are open, how many parts are left out. @param {any} res */
export const ifcState = (res) => ({ empty: !res?.model || !ifcElements(res.model).length, errors: res?.model ? openErrors(res) : 0, leftOut: res?.model ? leftOut(res.model) : 0 });

/** Writes the elements of one model: keeps the file, the storeys and what several elements share. */
class Writer {
  /** @param {any} res @param {{ t: (s: string) => string, tm: (s: string) => string, date: Date }} o */
  constructor(res, o) {
    this.res = res; this.model = res.model; this.L = res.model.layout ?? {}; this.t = o.t; this.f = new StepFile();
    /** @type {Map<string, number>} */ this.used = new Map();
    /** @type {Map<string, { refs: string[], make: () => string }>} what is stated of several elements at once: sets of properties, materials */ this.shared = new Map();
    /** @type {Map<string, string[]>} */ this.layers = new Map();
    const R = rooms(res.project, o.t), said = (type) => (this.model.messages ?? []).filter((m) => m.type === type).map((m) => R.show(o.tm(R.hide(m.text))));
    this.errors = said('error'); this.warnings = said('warning'); this.status = statusOf(res);
    this.levels = levelsOf(this.model); this.wallOf = wallFinder(this.model);
    const f = this.f, app = text(APP), stamp = String(Math.floor(o.date.getTime() / 1000));
    const org = f.add('IfcOrganization', '$', app, '$', '$', '$');
    const user = f.add('IfcPersonAndOrganization', f.add('IfcPerson', text('Not stated'), '$', '$', '$', '$', '$', '$', '$'), org, '$');
    this.owner = f.add('IfcOwnerHistory', user, f.add('IfcApplication', org, text('1'), app, app), '$', '.NOTDEFINED.', '$', '$', '$', stamp);
  }

  /** The name in the language of the app; a window or a door keeps its id: Raam w1. @param {any} d */
  nameOf(d) {
    const m = d.role === ROLE.window || d.role === ROLE.door ? /^(Roof window|Window|Door) (.+)$/.exec(d.name) : null;
    return m ? `${this.t(m[1])} ${m[2]}` : this.t(d.role === ROLE.windBarrier && d.board ? d.board : d.name);
  }

  /** A GlobalId for a key; the same key again (two plies of a header) gets a number. @param {string} key */
  id(key) {
    const k = `${this.res.project.name}|${key}`, n = this.used.get(k) ?? 0;
    this.used.set(k, n + 1);
    return text(guid(n ? `${k}|${n}` : k));
  }

  /** @param {number[]} p @param {number[]} [z] @param {number[]} [x] */
  axes(p, z = [0, 0, 1], x = [1, 0, 0]) {
    const f = this.f, dir = (v) => f.once('IfcDirection', list(v, 9));
    return f.once('IfcAxis2Placement3D', f.once('IfcCartesianPoint', list(p)), dir(z), dir(x));
  }

  /** One prism as an extrusion, in the frame of its element: a rectangle along the member, or its outline over the thickness. @param {any} d @param {boolean} linear */
  prism(d, linear) {
    const f = this.f, U = d.U, n = d.n, V = cross(n, U), o = d.bottom[0];
    const flat = d.bottom.map((p) => [dot(sub(p, o), U), dot(sub(p, o), V)]), q = flat.filter((p, i) => { const r = flat[(i + 1) % flat.length]; return Math.hypot(p[0] - r[0], p[1] - r[1]) > 0.05; });
    const u = q.map((p) => p[0]), v = q.map((p) => p[1]), u0 = Math.min(...u), u1 = Math.max(...u), v0 = Math.min(...v), v1 = Math.max(...v);
    const near = (x, a, b) => Math.abs(x - a) < 1e-4 || Math.abs(x - b) < 1e-4, box = q.length === 4 && q.every((p) => near(p[0], u0, u1) && near(p[1], v0, v1));
    const at = (a, b, c) => add(o, add(mul(U, a), add(mul(V, b), mul(n, c))));
    const rect = (name, x, y) => f.once('IfcRectangleProfileDef', '.AREA.', name ? text(name) : '$', f.once('IfcAxis2Placement2D', f.once('IfcCartesianPoint', ['0.', '0.']), '$'), real(x), real(y));
    if (box && linear && u1 - u0 >= v1 - v0) return { o: at(u0, (v0 + v1) / 2, d.t / 2), x: V, z: U, profile: rect(d.section, v1 - v0, d.t), depth: u1 - u0 };
    if (box) return { o: at((u0 + u1) / 2, (v0 + v1) / 2, 0), x: U, z: n, profile: rect('', u1 - u0, v1 - v0), depth: d.t };
    const pts = q.map((p) => f.once('IfcCartesianPoint', list(p)));
    return { o, x: U, z: n, profile: f.once('IfcArbitraryClosedProfileDef', '.AREA.', '$', f.once('IfcPolyline', [...pts, pts[0]])), depth: d.t };
  }

  /** The place and the shape of an element in its storey. @param {any[]} pieces @param {boolean} linear @param {{ z: number, place: string }} level */
  body(pieces, linear, level) {
    const f = this.f, all = pieces.map((d) => this.prism(d, linear)), F = all[0], y = cross(F.z, F.x);
    const local = (v) => [dot(v, F.x), dot(v, y), dot(v, F.z)];
    const solids = all.map((s, i) => {
      const item = f.add('IfcExtrudedAreaSolid', s.profile, i ? this.axes(local(sub(s.o, F.o)), local(s.z), local(s.x)) : this.axes([0, 0, 0]), f.once('IfcDirection', list([0, 0, 1], 9)), real(s.depth));
      f.add('IfcStyledItem', item, [this.style(pieces[i])], '$');
      return item;
    });
    const shape = f.add('IfcShapeRepresentation', this.context, text('Body'), text('SweptSolid'), solids), layer = layerOf(pieces[0]);
    this.layers.set(layer, [...(this.layers.get(layer) ?? []), shape]);
    return [f.add('IfcLocalPlacement', level.place, this.axes([F.o[0], F.o[1], F.o[2] - level.z], F.z, F.x)), f.add('IfcProductDefinitionShape', '$', '$', [shape])];
  }

  /** The colour of the 3D view. @param {any} d */
  style(d) {
    const f = this.f, c = colourOf(this.model, d), hex = /^#[0-9a-f]{6}$/i.test(c) ? c : '#cccccc', rgb = [1, 3, 5].map((i) => real(parseInt(hex.slice(i, i + 2), 16) / 255));
    return f.once('IfcSurfaceStyle', text(hex), '.BOTH.', [f.once('IfcSurfaceStyleShading', f.once('IfcColourRgb', '$', ...rgb), real(1 - (d.opacity ?? 1)))]);
  }

  /** @param {string} key @param {string} ref @param {() => string} make */
  share(key, ref, make) { const s = this.shared.get(key); if (s) s.refs.push(ref); else this.shared.set(key, { refs: [ref], make }); }

  /** A set of properties on an element; elements with the same values share it. @param {string} ref @param {string} name @param {[string, string, any][]} values [property, IFC type, value]; undefined is left out */
  properties(ref, name, values) {
    const written = values.filter(([, , v]) => v !== undefined && v !== null && v !== '').map(([k, type, v]) => [k, `${type.toUpperCase()}(${typeof v === 'boolean' ? (v ? '.T.' : '.F.') : /Measure$/.test(type) ? real(v, 6) : type === 'IfcInteger' ? String(v) : text(v, type === 'IfcText' ? 4000 : 255)})`]);
    if (!written.length) return;
    const key = `${name}|${written.join('|')}`;
    this.share(`IfcRelDefinesByProperties|${key}`, ref, () => this.f.add('IfcPropertySet', this.id(key), this.owner, text(name), '$', written.map(([k, v]) => this.f.once('IfcPropertySingleValue', text(k), '$', v, '$'))));
  }

  /** What it is made of: the bought timber with its strength class, else what the role says. @param {string} ref @param {any} d @param {any} kind @param {string | undefined} cls */
  material(ref, d, kind, cls) {
    const group = d.section ? this.model.groups[d.group]?.name : undefined, name = group ? [group, group.includes(cls ?? '') ? '' : cls].filter(Boolean).join(' ') : kind.material;
    if (!name) return;
    this.share(`IfcRelAssociatesMaterial|${name}`, ref, () => {
      const f = this.f, m = f.add('IfcMaterial', text(name), '$', group ? text('Wood') : '$');
      if (cls) f.add('IfcMaterialProperties', text('Pset_MaterialWood'), '$', [f.once('IfcPropertySingleValue', text('StrengthGrade'), '$', `IFCLABEL(${text(cls)})`, '$')], m);
      return m;
    });
  }

  /** One element. @param {{ d: any, pieces: any[] }} e @param {{ z: number, place: string, refs: string[] }[]} storeys */
  element({ d, pieces }, storeys) {
    const kind = kindOf(d), wall = this.wallOf(d), L = this.L, linear = LINEAR.has(kind.cls) && !d.cast;   // a cast column is drawn as its foot, over its height
    const level = storeys[levelOf(d, kind, this.levels, L.storeyOf?.[wall ?? ''])], [place, shape] = this.body(pieces, linear, level);
    const mid = [0, 1, 2].map((i) => Math.round(d.bottom.reduce((s, p) => s + p[i], 0) / d.bottom.length + (d.n[i] * d.t) / 2));
    const tag = d.pos ?? d.id, cls = d.section ? this.model.groups[d.group]?.classes?.[d.section] : undefined, { loadBearing, bracing } = duty(d, kind, L);
    const id = this.id(d.element ? `part|${d.element}` : `${d.role}|${d.name}|${mid}`), more = [];
    if (d.role === ROLE.window || d.role === ROLE.door) {
      const size = (axis) => { const q = d.bottom.map((p) => dot(p, axis)); return Math.max(...q) - Math.min(...q); }, V = cross(d.n, d.U), [across, up] = Math.abs(d.U[2]) < Math.abs(V[2]) ? [d.U, V] : [V, d.U];
      more.push(real(size(up)), real(size(across)), `.${kind.type}.`, '.NOTDEFINED.', '$');
    } else more.push(`.${kind.type}.`);
    const ref = this.f.add(kind.cls, id, this.owner, text(this.nameOf(d)), '$', text(d.role ?? ''), place, shape, tag === undefined ? '$' : text(tag), ...more);
    level.refs.push(ref);
    if (COMMON.has(kind.cls)) this.properties(ref, `Pset_${kind.cls.slice(3)}Common`, [['Reference', 'IfcIdentifier', d.pos], ['IsExternal', 'IfcBoolean', kind.cls === 'IfcFooting' ? undefined : L.exterior?.[wall ?? '']], ['LoadBearing', 'IfcBoolean', loadBearing]]);
    this.properties(ref, 'TimberFrame_Part', [['PositionNumber', 'IfcIdentifier', d.pos], ['Role', 'IfcLabel', d.role], ['Section', 'IfcLabel', d.section], ['RippedToWidth', 'IfcPositiveLengthMeasure', d.rip], ['StrengthClass', 'IfcLabel', cls],
      ['Length', 'IfcPositiveLengthMeasure', d.section ? d.length : undefined], ['CutAngleA', 'IfcPlaneAngleMeasure', d.section ? (d.angleA * Math.PI) / 180 : undefined], ['CutAngleB', 'IfcPlaneAngleMeasure', d.section ? (d.angleB * Math.PI) / 180 : undefined],
      ['Wall', 'IfcLabel', wall], ['LoadBearing', 'IfcBoolean', loadBearing], ['Bracing', 'IfcBoolean', bracing], ['Rule', 'IfcLabel', d.origin], ['Product', 'IfcLabel', typeof d.hardware === 'object' ? d.hardware.id : undefined]]);
    this.material(ref, d, kind, cls);
  }

  /** Project, site, building and storeys. @returns the storeys with the elements they will hold */
  frame() {
    const f = this.f, name = text(titleOf(this.res)), t = this.t, north = ((this.res.project.site?.north ?? 0) * Math.PI) / 180, own = this.owner;
    const model = f.add('IfcGeometricRepresentationContext', '$', text('Model'), '3', '0.01', this.axes([0, 0, 0]), f.once('IfcDirection', list([Math.sin(north), Math.cos(north)], 9)));
    this.context = f.add('IfcGeometricRepresentationSubContext', text('Body'), text('Model'), '*', '*', '*', '*', model, '$', '.MODEL_VIEW.', '$');
    const units = f.add('IfcUnitAssignment', [['.LENGTHUNIT.', '.MILLI.', '.METRE.'], ['.AREAUNIT.', '$', '.SQUARE_METRE.'], ['.VOLUMEUNIT.', '$', '.CUBIC_METRE.'], ['.PLANEANGLEUNIT.', '$', '.RADIAN.'], ['.MASSUNIT.', '.KILO.', '.GRAM.']].map((u) => f.add('IfcSIUnit', '*', ...u)));
    const project = f.add('IfcProject', this.id('project'), own, name, text([...new Set([this.status, t('Planning basis – checked against the rules named in the app, not an approved design.'), t('Open errors in the checks of the app: {n}.').replace('{n}', String(this.errors.length))])].join(' '), 2000), '$', '$', text('Planning basis'), [model], units);
    const at = (z, parent) => f.add('IfcLocalPlacement', parent, this.axes([0, 0, z])), ground = at(0, '$'), house = at(0, ground);
    const site = f.add('IfcSite', this.id('site'), own, text('Site'), '$', '$', ground, '$', '$', '.ELEMENT.', '$', '$', '$', '$', '$');
    const building = f.add('IfcBuilding', this.id('building'), own, name, text(this.status, 2000), '$', house, '$', '$', '.ELEMENT.', '$', '$', '$');
    this.properties(building, 'TimberFrame_Checks', [['OpenErrors', 'IfcInteger', this.errors.length], ['Warnings', 'IfcInteger', this.warnings.length], ['LeftOut', 'IfcInteger', leftOut(this.model)], ['Bracing', 'IfcText', BRACING],
      ...numbered('Error', this.errors), ...numbered('Warning', this.warnings)]);
    const names = [t('Foundation'), t('Ground floor'), ...this.levels.slice(2, -1).map(() => t('Upper floor')), t('Roof')];
    const storeys = this.levels.map((l, i) => { const place = at(l.z, house); return { z: l.z, place, refs: /** @type {string[]} */ ([]), ref: f.add('IfcBuildingStorey', this.id(l.key), own, text(names[i]), '$', '$', place, '$', '$', '.ELEMENT.', real(l.z)) }; });
    const parts = (key, whole, of) => f.add('IfcRelAggregates', this.id(`rel|${key}`), own, '$', '$', whole, of);
    parts('project', project, [site]); parts('site', site, [building]); parts('building', building, storeys.map((s) => s.ref));
    return storeys;
  }

  /** The elements, and after them everything that holds for several of them. */
  write() {
    const storeys = this.frame(), f = this.f, own = this.owner;
    for (const e of ifcElements(this.model)) this.element(e, storeys);
    storeys.forEach((s, i) => { if (s.refs.length) f.add('IfcRelContainedInSpatialStructure', this.id(`rel|in|${this.levels[i].key}`), own, '$', '$', s.refs, s.ref); });
    for (const [key, { refs, make }] of this.shared) f.add(key.split('|')[0], this.id(`rel|${key}`), own, '$', '$', refs, make());
    for (const [layer, refs] of this.layers) f.add('IfcPresentationLayerAssignment', text(layer), '$', refs, '$');
    return f;
  }
}

/**
 * The model as an IFC4 file.
 * @param {any} res the result of run() @param {{ t?: (s: string) => string, tm?: (s: string) => string, date?: Date }} [opts] t: names
 *   in another language, tm: messages; date: of the export (without it 1970, so the same model gives the same file)
 * @returns {string}
 */
export function modelIfc(res, { t = (s) => s, tm = (s) => s, date = new Date(0) } = {}) {
  return new Writer(res, { t, tm, date }).write().toString({
    schema: 'IFC4', name: `${titleOf(res)}.ifc`, time: date.toISOString().slice(0, 19), system: APP,
    description: ['ViewDefinition [DesignTransferView_V1.0]', `Comment [${statusOf(res)}]`], authorisation: 'None: planning basis, not an approved design',
  });
}
