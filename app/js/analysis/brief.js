// The result of a run in a few numbers: what the fixes (fixes.js) and the comparison of variants weigh. Plain data, small
// enough to post from a worker.
import { signedArea } from '../core/geom2d.js';

/** The share of the floor area on the ground storey: by the outline of each storey (a set-back upper storey is smaller). */
function groundShare(res, storeys) {
  const at = (res.model.layout?.storeys ?? []).map((/** @type {any} */ s) => (s.outline?.length ? Math.abs(signedArea(s.outline)) : 0));
  return at.length > 1 && at.every((/** @type {number} */ a) => a > 0) ? at[0] / at.reduce((/** @type {number} */ s, /** @type {number} */ a) => s + a, 0) : 1 / storeys;
}

/** Heated floor area (Atemp) of a heated house, else the area inside the outline of the frame on every storey (m²). */
export function floorArea(res) {
  const P = res.model.physics, p = res.project, B = p.building;
  if (P?.Atemp) return P.Atemp;
  if (p.kind !== 'house') return (B.length * B.depth) / 1e6;
  const ring = loop((B.walls ?? []).filter((w) => w.exterior && w.a && w.b));   // a wall may still miss a point
  return (Math.abs(signedArea(ring)) / 1e6) * (1 + (B.storeys?.length ? 1 : 0));
}

/** The exterior walls as one ring of points, whatever their order and direction ([] when they do not close). */
function loop(walls) {
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 5, left = [...walls], first = left.shift();
  if (!first) return [];
  const ring = [first.a, first.b];
  while (left.length) {
    const end = ring[ring.length - 1], i = left.findIndex((w) => near(w.a, end) || near(w.b, end));
    if (i < 0) return [];
    const [w] = left.splice(i, 1);
    ring.push(near(w.a, end) ? w.b : w.a);
  }
  return ring.slice(0, -1);
}

/** @param {any} res result of run() */
export function brief(res) {
  const P = res.model.physics, ms = res.model.messages.map((m) => ({ type: m.type, code: m.code, text: m.text }));
  const area = floorArea(res), storeys = res.project.kind === 'house' && res.project.building.storeys?.length ? 2 : 1;
  return {
    messages: ms.filter((m) => m.type !== 'info'),
    errors: ms.filter((m) => m.type === 'error').length, warnings: ms.filter((m) => m.type === 'warning').length,
    material: res.costs.total, area, ground: area * groundShare(res, storeys), weight: res.weight,
    form: 2 * (res.model.layout?.slab?.basement?.face ?? 0),
    trench: res.model.layout?.services?.frost?.trench?.length ?? 0,
    carbon: res.carbon ? { total: res.carbon.total, perM2: res.carbon.perM2, covered: res.carbon.covered, missing: res.carbon.missing.map((r) => ({ key: r.key, name: r.name, price: r.price })), price: res.carbon.price } : null,
    energy: P ? { EP: P.EP, limit: P.limit ?? null, bought: P.bought, Um: P.Um } : null,
  };
}
