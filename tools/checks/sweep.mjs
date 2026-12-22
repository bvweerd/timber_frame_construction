// The random sweep of npm run check: N random sheds within project.LIMITS (extremes more often) and N/5 generated
// houses (rectangles and L-shapes) with random build-ups, roofs, storeys and snow loads. Every project: no exception,
// no technical error (TECH; for houses also plan.*), save → load unchanged, the same model twice (deterministic).
// Errors that reject a setting are allowed and counted.
//
// tools/check.mjs runs one case per task across worker threads. Every worker makes the same sequences from the same
// seeds (cheap) and runs only the cases it is given; the results are put back in case order, so the output does not
// depend on the number of workers.
import { cat, rules, project, run, rng, TECH, sig } from './shared.mjs';
import { calcReport } from '../../app/js/output/report.js';
import { addStorey } from '../../app/js/core/planedit.js';
import { randomHouse } from '../../app/js/import/generate.js';

/** Number of generated houses for N random sheds. */
export const housesFor = (N) => Math.max(20, Math.round(N / 5));

/** Random project within the limits; extremes come more often. */
function random(r) {
  const p = project.gardenShed(), L = project.LIMITS, B = p.building;
  const pick = (k) => { const q = L[k], x = r(); const v = x < 0.1 ? q.min : x > 0.9 ? q.max : q.min + Math.round((r() * (q.max - q.min)) / q.step) * q.step; return v; };
  B.length = pick('length'); B.depth = pick('depth'); B.wallHeight = pick('wallHeight');
  B.roof.pitch = pick('pitch'); B.roof.overhang = pick('overhang');
  p.settings.buildingType = r() < 0.5 ? 'complement' : 'complement_rural';
  const door = B.openings[0];
  door.width = [800, 900, 1000][Math.floor(r() * 3)];
  door.centre = Math.round((r() - 0.5) * (B.length - door.width - 800) / 2 / 10) * 10;
  const w = [500, 600, 700, 800, 900, 1000][Math.floor(r() * 6)], h = [500, 600, 700, 800, 900, 1000][Math.floor(r() * 6)];
  B.openings = [door, ...project.windowsBesideDoor(p, w, h).slice(0, Math.floor(r() * 3))];
  if (r() < 0.4) B.openings.push({ id: 's1', wall: r() < 0.5 ? 'left' : 'right', kind: 'window', centre: 0, width: w, height: h, sill: null, header: 'auto' });
  // the header is sized by calculation: random snow load, heating and choice; sometimes a wide door at the back
  p.site.snowLoad = [1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.5][Math.floor(r() * 7)];
  p.heated = r() < 0.5;
  for (const o of B.openings) o.header = ['auto', 'auto', 'solid', 'glulam'][Math.floor(r() * 4)];
  if (r() < 0.3) B.openings.push({ id: 'b2', wall: 'back', kind: 'door', centre: 0, width: [1800, 2400, 3000].filter((x) => x <= B.length - 1000)[Math.floor(r() * 3)] ?? 1200, height: 1900, hinge: 'left', header: r() < 0.5 ? 'auto' : 'glulam' });
  if (r() < 0.3) B.openings.push({ id: 'b1', wall: 'back', kind: 'window', centre: Math.round((r() - 0.5) * B.length), width: w, height: h, sill: null, header: 'auto' });   // anywhere: some do not fit and must be rejected
  return p;
}

/** House i of the sequence, in the forms the sweep varies by its index. */
function variedHouse(rh, i) {
  const p = randomHouse(rh);
  // the roof in its other forms: a ridge beam, the ridge along y, shingles (rejections by calculation are allowed)
  if (i % 3 === 1) p.building.roof.structure = 'ridge_beam';
  if (i % 10 === 8) p.building.roof.structure = 'site_truss';
  if (i % 4 === 2) p.building.roof.ridge = 'y';
  if (i % 5 === 3) p.building.roof.covering = 'shingles';
  // the variants of phase 9: a crawl space, an unheated building, an extension against an existing wall
  if (i % 6 === 5) p.building.foundation = { kind: 'crawl' };
  p.building.sheathing = 'osb';   // the random openings leave little closed wall: braced as the two-storey templates
  if (i % 7 === 4) { p.heated = false; p.building.buildUps.exterior = 'wall_unheated_95'; }
  if (i % 8 === 6) p.building.walls.find((w) => w.exterior).existing = true;
  // an upper storey on the outline: full walls or knee walls (rejections by calculation are allowed: a house without a
  // load-bearing line under the floor gets 'strength.floor')
  if (i % 9 === 7 && !p.building.walls.some((w) => w.existing)) addStorey(p.building, { knee: i % 2 === 1, wallHeight: i % 2 === 1 ? 1200 : 2400 });
  if (i % 9 === 7 && i % 2 === 1) p.building.roof.structure = 'ridge_beam';
  // purlins (åsar) under the rafters of a ridge-beam roof: one or two per side, a storey and a half among them
  if (i % 11 === 10 || (i % 9 === 7 && i % 4 === 3)) { p.building.roof.structure = 'ridge_beam'; p.building.roof.purlins = 1 + (i % 2); }
  return p;
}

// the sequences, made once per worker (each case is run once, as the projects come from the generators)
const made = { shed: [], house: [] };
function sequence(kind, n) {
  const S = made[kind];
  if (S.length >= n) return S;
  const r = rng(kind === 'shed' ? 20261218 : 20261219);
  S.length = 0;
  for (let i = 0; i < n; i++) S.push(kind === 'shed' ? random(r) : variedHouse(r, i));
  return S;
}

/**
 * Run case i of a sweep. @param {'shed'|'house'} kind @param {number} i @param {number} n length of the sequence
 * @returns {{ fails: string[], errors: string[] }} errors: the codes of the error messages (rejected settings)
 */
export function sweepCase(kind, i, n) {
  const p = sequence(kind, n)[i], fails = [], house = kind === 'house', tag = house ? `house #${i}` : `#${i}`;
  const again = project.normalise(JSON.parse(JSON.stringify(p)));
  if (JSON.stringify(again) !== JSON.stringify(p)) fails.push(`${tag}: save → load changes the project`);
  const res = run(p, cat, rules);
  if (res.model.exception) return { fails: [...fails, `${tag}: exception ${res.model.exception.stack}`], errors: [] };
  if (house) try { calcReport(res, (x) => x, { date: '2026-01-01' }); } catch (err) { fails.push(`${tag}: calculation report ${err.stack}`); }
  for (const m of res.model.messages) if (m.type === 'error') {
    if (!house && TECH.test(m.code)) fails.push(`${tag} ${JSON.stringify(p.building)}: ${m.text}`);
    if (house && (TECH.test(m.code) || m.code.startsWith('plan.'))) fails.push(`${tag} (${p.name}, ${p.building.buildUps.exterior}): ${m.text}`);
  }
  const errors = res.model.messages.filter((m) => m.type === 'error').map((m) => m.code);
  if (sig(res) !== sig(run(again, cat, rules))) fails.push(`${tag}: not deterministic`);
  return { fails, errors };
}
