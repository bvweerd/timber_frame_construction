// What the walk through the house adds to the 3D view and changes in it: walls and ceilings in the colour of a finished
// room, a floor finish per room, the door leaves open, steps before a door that is high above the ground, the furnishing
// proposal as simple boxes, and light indoors. Only looks: nothing here is in the model, the lists or the drawings.
import * as THREE from 'three';
import { ROLE, LAYER, layerOf } from '../core/roles.js';
import { clip } from '../core/geometry.js';

/** What nobody sees in a finished house, or what is folded away: not drawn while walking. */
const HIDDEN = new Set([ROLE.vapourBarrier, ROLE.hardware, ROLE.loftLadder, ROLE.windDeflector, ROLE.waterPipe, ROLE.sewer, ROLE.heatingPipe, ROLE.door]);
const WALL = '#ebe6dc', CEILING = '#fbfaf6', WET = '#d9e4e7', TRIM = '#f2f0ea';
/**
 * How the parts look while walking. @type {{ hide: (d: any) => boolean, colour: (d: any, c: string) => string, opacity: (d: any, o: number) => number, grow: (d: any) => number, back: (layer: string) => boolean }}
 */
export const FINISHED = {
  hide: (d) => layerOf(d) === LAYER.insulation || HIDDEN.has(d.role),
  colour: (d, c) => (d.role === ROLE.ceiling ? CEILING : d.role === ROLE.plasterboard ? (/wet/i.test(d.name) ? WET : WALL) : d.role === ROLE.lining || d.role === ROLE.airDuct ? TRIM : c),
  /** The sides of studs and rafters right behind a board shone through it in dashes: the depth of a face seen on its edge is not exact. */
  back: (layer) => layer === LAYER.framing,
  /** Boards on the walls and the ceiling meet: the joints are filled and painted. */
  grow: (d) => (d.role === ROLE.plasterboard || d.role === ROLE.ceiling ? 5 : 0),
  opacity: (d, o) => (d.role === ROLE.existing || d.role === ROLE.pipeShaft ? 1 : d.role === ROLE.window ? 0.25 : o),
};

const WETROOM = /^(bathroom|wc|laundry)/, BARE = /^(garage|shed)/;

/** Boxes and triangles of many colours in one mesh. */
class Shapes {
  constructor() { /** @type {number[]} */ this.pos = []; /** @type {number[]} */ this.col = []; }
  /** @param {number[][]} q a flat convex polygon @param {string} colour */
  face(q, colour) { const c = new THREE.Color(colour); for (let i = 1; i < q.length - 1; i++) for (const p of [q[0], q[i], q[i + 1]]) { this.pos.push(p[0], p[1], p[2]); this.col.push(c.r, c.g, c.b); } }
  /** A box: from the point o, u along it and v across it in the plan. @param {(u: number, v: number) => number[]} at @param {number[]} b u0, v0, z0, u1, v1, z1 @param {string} colour */
  box(at, [u0, v0, z0, u1, v1, z1], colour) {
    const o = at(0, 0), e = at(1, 0), f = at(0, 1); if ((e[0] - o[0]) * (f[1] - o[1]) < (e[1] - o[1]) * (f[0] - o[0])) { [u0, u1] = [u1, u0]; }   // always counterclockwise: faces outwards
    const P = (u, v, z) => [...at(u, v), z], a = [P(u0, v0, z0), P(u1, v0, z0), P(u1, v1, z0), P(u0, v1, z0)], b = [P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)];
    this.face(b, colour); this.face([...a].reverse(), colour); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face([a[i], a[j], b[j], b[i]], colour); }
  }
  /** @param {any} mat */
  mesh(mat) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true;
    return m;
  }
}

/** A floor picture: boards or tiles, drawn once. @type {Map<string, any>} */
const floors = new Map();
/** @param {'boards' | 'tiles'} kind */
function floorMat(kind) {
  if (!floors.has(kind)) {
    const c = document.createElement('canvas'), n = 512; c.width = c.height = n;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')), boards = kind === 'boards'; g.fillStyle = boards ? '#c9a271' : '#b9bdbb'; g.fillRect(0, 0, n, n);
    const tone = [0.05, 0.12, 0.02, 0.09, 0.14, 0.04, 0.1, 0.01];
    for (let r = 0; r < 8; r++) for (let k = 0; k < (boards ? 1 : 8); k++) {
      const h = n / 8; g.fillStyle = `rgb(60 35 10 / ${boards ? tone[r] : tone[(r * 3 + k * 5) % 8] / 3})`; g.fillRect(boards ? 0 : k * h, r * h, boards ? n : h, h);
      if (boards) for (let i = 0; i < 5; i++) { g.fillStyle = `rgb(70 40 10 / ${tone[(i + r) % 8]})`; g.fillRect(0, r * h + 8 + i * 11, n, 1.5); }
      g.fillStyle = boards ? 'rgb(50 30 10 / .55)' : 'rgb(245 245 240 / .8)'; g.fillRect(0, r * h, n, boards ? 2 : 4); g.fillRect(boards ? tone[r] * 7 * h * 8 / 8 + r * 37 : k * h, r * h, boards ? 2 : 4, h);
    }
    const m = new THREE.CanvasTexture(c); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8;
    floors.set(kind, new THREE.MeshLambertMaterial({ map: m, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  }
  return floors.get(kind);
}

/** The floor of every room, round the stairs opening. @param {import('./walkspace.js').Space} space @param {any} group */
function floorFinish(space, group) {
  const pos = { boards: /** @type {number[]} */ ([]), tiles: /** @type {number[]} */ ([]) };
  for (const l of space.levels) for (const r of l.rooms) {
    if (!(r.poly?.length > 2) || BARE.test(r.type ?? '')) continue;
    const out = pos[WETROOM.test(r.type ?? '') ? 'tiles' : 'boards'], v = r.poly.map((p) => new THREE.Vector2(p[0], p[1])), h = l.hole;
    for (const t of THREE.ShapeUtils.triangulateShape(v, [])) {
      const T = t.map((i) => [v[i].x, v[i].y]);
      // the four strips round the opening
      const mid = h ? clip(clip(T, [-1, 0], -h[0]), [1, 0], h[2]) : [];
      for (const q of h ? [clip(T, [1, 0], h[0]), clip(T, [-1, 0], -h[2]), clip(mid, [0, 1], h[1]), clip(mid, [0, -1], -h[3])] : [T]) {
        const up = q.reduce((s, p, i) => { const n = q[(i + 1) % q.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0) > 0, Q = up ? q : [...q].reverse();
        for (let i = 1; i < Q.length - 1; i++) for (const p of [Q[0], Q[i], Q[i + 1]]) out.push(p[0], p[1], l.z + 3);
      }
    }
  }
  for (const kind of /** @type {('boards' | 'tiles')[]} */ (['boards', 'tiles'])) {
    const p = pos[kind]; if (!p.length) continue;
    const g = new THREE.BufferGeometry(), uv = [], size = kind === 'boards' ? 1200 : 1600; for (let i = 0; i < p.length; i += 3) uv.push(p[i] / (kind === 'boards' ? 2400 : size), p[i + 1] / size);
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, floorMat(kind)); m.receiveShadow = true; group.add(m);
  }
}

const BOARD = 41;   // battens of 28 mm and a board of 13 under the rafters
/** The sloping ceilings: the model counts their boards but does not draw them, so they follow the underside of the insulation between the rafters. @param {any} model @param {Shapes} S */
function slopes(model, S) {
  for (const d of model.shapes) {
    if (d.role !== ROLE.insulation) continue;
    const roof = / between the rafters/.test(d.name), gable = /in the gable/.test(d.name);
    for (const f of d.faces) {
      const under = f.n[2] < -0.05 && f.n[2] > -0.999;
      if (f.pts.length < 3 || !(under || ((roof || gable) && Math.abs(f.n[2]) < 0.05))) continue;
      // (the upright faces close the gable and the strip between the wall plate and the ceiling: 5 mm in front of the framing)
      S.face(f.pts.map((/** @type {number[]} */ p) => (under ? [p[0], p[1], p[2] + BOARD / f.n[2]] : [p[0] + f.n[0] * 5, p[1] + f.n[1] * 5, p[2]])), under ? CEILING : WALL);
    }
  }
}

/** The insides of the cheeks of the dormers, not drawn by the model either: at both ends of the ceiling under the dormer rafters, down to the sloping ceiling. @param {any} model @param {any} space @param {Shapes} S */
function cheeks(model, space, S) {
  const l = space.levels.find((/** @type {any} */ x) => x.slope?.free?.length);
  if (l) for (const d of model.shapes) if (d.role === ROLE.ceiling && Math.abs(d.n[2]) < 0.999) {
    const c = l.slope.i, a = 1 - c, P = d.bottom, zs = P.map((/** @type {number[]} */ p) => p[2]), top = Math.max(...zs), low = Math.min(...zs);
    for (const at of [Math.min(...P.map((/** @type {number[]} */ p) => p[a])), Math.max(...P.map((/** @type {number[]} */ p) => p[a]))]) {
      const end = P.filter((/** @type {number[]} */ p) => Math.abs(p[a] - at) < 1), i = end.find((/** @type {number[]} */ p) => p[2] > top - 1), o = end.find((/** @type {number[]} */ p) => p[2] < low + 1);
      if (!i || !o) continue;
      const tri = [i, o, [o[0], o[1], top - Math.abs(i[c] - o[c]) * l.slope.tan]];
      S.face(tri, WALL); S.face([...tri].reverse(), WALL);   // (faces show on one side: which side the room is on differs)
    }
  }
}

/** The open leaves of the doors: a wide one of glass in a frame. @param {any} space @param {Shapes} S @param {Shapes} G the glass */
function leaves(space, S, G) {
  for (const { at, u0, u1, r, z0, z1, wide, exterior } of space.leaves) {
    if (!wide) { S.box(at, [u0, 10, z0, u1, r, z1], exterior ? '#4b6062' : TRIM); S.box(at, [u0 - 45, r - 170, z0 + 1015, u1 + 45, r - 60, z0 + 1035], '#8f8f8b'); continue; }   // with its handle
    for (const [v0, h0, v1, h1] of [[10, z0, 90, z1], [r - 80, z0, r, z1], [90, z0, r - 80, z0 + 110], [90, z1 - 80, r - 80, z1]]) S.box(at, [u0, v0, h0, u1, v1, h1], TRIM);
    G.box(at, [u0 + 15, 90, z0 + 110, u1 - 15, r - 80, z1 - 80], '#ffffff');
  }
}

/** One piece of the furnishing proposal as a few boxes: u along the wall, v from it. @param {Shapes} S @param {any} f of furnitureOf */
function piece(S, f) {
  const [x0, y0, x1, y1] = f.box, d = f.dir ?? [0, 1], across = Math.abs(d[0]) > 0.5, W = across ? y1 - y0 : x1 - x0, D = across ? x1 - x0 : y1 - y0;
  const o = [d[0] > 0.5 ? x0 : d[0] < -0.5 ? x1 : x0, d[1] < -0.5 ? y1 : y0], at = (u, v) => (across ? [o[0] + d[0] * v, o[1] + u] : [o[0] + u, o[1] + d[1] * v]), z = f.z + 4, h = f.h;
  const box = (u0, v0, h0, u1, v1, h1, c) => S.box(at, [u0, v0, z + h0, u1, v1, z + h1], c), wood = '#a9825a', white = '#f2f1ed', cloth = '#7f8f9c', dark = '#5f6468';
  const pillows = W > 1300 ? [[80, W / 2 - 40], [W / 2 + 40, W - 80]] : [[80, W - 80]];
  /** @type {Record<string, () => void>} */
  const DRAW = {
    bed: () => { box(0, 0, 0, W, D, 260, wood); box(0, 0, 260, W, 40, 900, wood); box(20, 50, 260, W - 20, D - 10, 500, '#e9e6de'); box(15, 700, 300, W - 15, D, 520, '#8ea3ad'); for (const [a, b] of pillows) box(a, 90, 500, b, 480, 600, white); },
    sofa: () => { box(0, 0, 60, W, D, 400, cloth); box(0, 0, 400, W, 220, h, cloth); for (const a of [0, W - 160]) box(a, 0, 400, a + 160, D, 600, cloth); box(170, 230, 400, W - 170, D - 20, 460, '#93a2ae'); },
    table: () => { box(0, 0, h - 40, W, D, h, wood); for (const u of [40, W - 100]) for (const v of [40, D - 100]) box(u, v, 0, u + 60, v + 60, h - 40, wood); },
    desk: () => { box(0, 0, h - 35, W, D, h, wood); for (const u of [20, W - 60]) box(u, 20, 0, u + 40, D - 20, h - 35, dark); },
    kitchen: () => { box(0, 0, 100, W, D - 20, h - 40, white); box(0, 0, 0, W, D - 80, 100, dark); box(0, 0, h - 40, W, D, h, '#6e655b'); box(W * 0.2, 120, h, W * 0.2 + 500, D - 120, h + 4, '#c9cdce'); box(W * 0.7, 80, h, Math.min(W, W * 0.7 + 580), D - 80, h + 6, '#26282a'); for (let u = 600; u < W; u += 600) box(u - 2, D - 20, 110, u + 2, D - 17, h - 50, '#b9b5ac'); },
    wc: () => { box(W / 2 - 180, 0, 0, W / 2 + 180, 200, 800, white); box(W / 2 - 180, 200, 0, W / 2 + 180, D, h, white); },
    basin: () => { box(0, 0, 450, W, D, h, white); box(60, 90, h, W - 60, D - 50, h + 3, '#cfd8da'); },
    tub: () => { box(0, 0, 0, W, D, h, white); box(70, 70, h, W - 70, D - 70, h + 3, '#cfe0e4'); },
    shower: () => { box(0, 0, 0, W, D, 6, '#c3cbcc'); box(W / 2 - 15, 0, 900, W / 2 + 15, 40, 2050, '#9aa3a5'); box(W / 2 - 100, 40, 2020, W / 2 + 100, 260, 2035, '#9aa3a5'); },
    washer: () => { box(0, 0, 0, W, D, h, white); box(W / 2 - 170, D, 250, W / 2 + 170, D + 8, 590, dark); },
    shelf: () => { for (const u of [0, W - 30]) box(u, 0, 0, u + 30, D, h, wood); for (let k = 0; k < 5; k++) box(30, 0, 60 + k * 450, W - 30, D, 85 + k * 450, wood); },
    panel: () => box(0, 0, 1300, W, D, h, '#d5d8d8'),
    closet: () => { box(0, 0, 0, W, D, h, f.kind === 'pump' || f.kind === 'fridge' ? '#e3e5e5' : '#e6dfd2'); for (let u = 600; u < W; u += 600) box(u - 3, D, 40, u + 3, D + 3, h - 20, '#8d877c'); box(60, D, h / 2, 90, D + 25, h / 2 + 160, dark); },
  };
  (DRAW[{ bed1: 'bed', bed2: 'bed', dryer: 'washer' }[f.kind] ?? f.kind] ?? DRAW.closet)();
}

/**
 * All that is added while walking, as one group (`dispose` frees it). @param {any} res @param {import('./walkspace.js').Space} space
 * @param {any[]} furniture furnitureOf(layout), [] when it is switched off @param {any} glass the material of the panes
 */
export function dress(res, space, furniture, glass) {
  const group = new THREE.Group(), S = new Shapes(), G = new Shapes(), F = new Shapes();
  if (res.project?.heated !== false) floorFinish(space, group);
  leaves(space, S, G); slopes(res.model, S); cheeks(res.model, space, S);
  for (const t of space.steps) { const xy = t.poly.reduce((q, p, i) => { const n = t.poly[(i + 1) % 4]; return q + p[0] * n[1] - n[0] * p[1]; }, 0) > 0 ? t.poly : [...t.poly].reverse(); for (let i = 0; i < 4; i++) { const a = xy[i], b = xy[(i + 1) % 4]; S.face([[...a, t.foot - 100], [...b, t.foot - 100], [...b, t.z], [...a, t.z]], '#a3a29c'); } S.face(xy.map((p) => [...p, t.z]), '#b4b3ad'); }
  for (const f of furniture) piece(F, f);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const x of [S, F]) if (x.pos.length) group.add(x.mesh(mat));
  if (G.pos.length) { const m = G.mesh(glass); m.castShadow = false; group.add(m); }
  // light indoors, without shadows: a little from two sides, so walls that meet in a corner differ, and a lamp that goes along
  for (const [x, y, z, k] of [[1, 2.2, 1.2, 0.75], [-2.4, -0.8, 1.6, 0.4], [0.3, 0.2, -1, 1.1]]) { const d = new THREE.DirectionalLight('#fff6ea', k); d.position.set(x, y, z); group.add(d, d.target); }
  const lamp = new THREE.PointLight('#fff6e8', 0.5, 16000, 0); group.add(lamp);
  return { group, lamp, furniture: F.pos.length / 9, dispose: () => { group.traverse((/** @type {any} */ o) => o.geometry?.dispose()); mat.dispose(); } };
}

/** The camera of a walker: a wide view that still shows a room on an upright phone. */
export const walkCamera = () => { const c = new THREE.PerspectiveCamera(62, 1, 40, 400000); c.up.set(0, 0, 1); return c; };
/** Put the camera at an eye, looking along yaw (from the x axis, counterclockwise) and pitch. @param {any} cam @param {number[]} eye @param {number} yaw @param {number} pitch */
export function aim(cam, [x, y, z], yaw, pitch) {
  cam.position.set(x, y, z);
  cam.lookAt(x + Math.cos(yaw) * Math.cos(pitch) * 1000, y + Math.sin(yaw) * Math.cos(pitch) * 1000, z + Math.sin(pitch) * 1000);
}
