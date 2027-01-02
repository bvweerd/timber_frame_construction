// npm run sheets: the drawing set of the reference house (every heated build-up, a ridge beam, the ridge along y),
// generated houses and the shed on A3. Every view at one of its scales (no `problems`), and in Chromium: no text of
// a view outside its own frame, nothing outside the sheet border; the DXF of the plan has timber, openings and text.
// Screenshots of the reference set in tools/out/sheets/.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, cat, rules, project, run, rng, purlinHouse, monoRafterHouse, tieTwoStorey, steppedPurlinHouse, steppedTieHouse, footPostBungalow, setbackDormerHouse, gableDormerHouse } from './lib.mjs';
import { randomHouse } from '../app/js/import/generate.js';
import { drawingSet, printableSet } from '../app/js/output/sheets.js';
import { planDxf, readDxf } from '../app/js/output/dxf.js';
import { fromFloor } from '../app/js/import/electrical.js';

const { chromium } = createRequire(path.join(ROOT, 'package.json'))('playwright');
const out = path.join(ROOT, 'tools/out/sheets');
fs.mkdirSync(out, { recursive: true });
const fails = [];
const house = (name, f) => { const p = project.referenceHouse(); f?.(p); return [name, p]; };
const VARIANTS = ['rafters on the ceiling joists, two stepped roof strips', 'shower with a linear drain, a door and a screen', 'quarter landing, cut stringers', 'winding treads in a half turn, cut stringers', 'mono-pitch roof on rafters', 'gable roof on an L', 'lean-to roof', 'lean-to roof on posts', 'lean-to roof on its own wall', 'mono-pitch roof over two storeys', 'two storeys with an overhang', 'two storeys, smaller upper storey with a lean-to roof', 'hip roof on an L', 'mono-pitch roof', 'floor heating in the slab', 'floor heating on a crawl space', 'floor heating on two storeys', 'electrical', 'factory trusses, raised heel', 'annex', 'garage', 'extension', 'crawl space', 'crawl space with a wall under the middle', 'two storeys', 'storey and a half', 'storey and a half with purlins', 'storey and a half with purlins, notched rafters', 'storey and a half, rafters on the floor', 'bungalow with a storage loft, Torsby', 'bungalow with an insulated storage attic', 'site-built trusses', 'site-built trusses, raised heel', 'site-built trusses on an interior support', 'storey and a half, collar ties on the ridge beam', 'annex, purlins of solid timber', 'purlins', 'two purlins a side, one on a wall along it', 'two storeys, rafters on the ceiling joists', 'storey and a half on rafters, a roof window', 'purlins on two stepped roof strips', 'bungalow, raised foot on stub posts', 'storey and a half on rafters, a dormer set back', 'storey and a half on rafters, a gable dormer'];
const CASES = [
  house('reference'),
  ...Object.keys(rules.buildUps).filter((k) => rules.buildUps[k].heated && !rules.buildUps[k].interior && k !== 'wall_standard_195').map((k) => house(k, (p) => { p.building.buildUps.exterior = k; })),
  house('ridge beam', (p) => { p.building.roof.structure = 'ridge_beam'; }),
  house('site-built trusses', (p) => { p.building.roof.structure = 'site_truss'; }),
  house('site-built trusses, raised heel', (p) => { p.building.roof.structure = 'site_truss'; p.building.roof.heel = 450; }),
  house('factory trusses, raised heel', (p) => { p.building.roof.heel = 400; }),
  house('site-built trusses on an interior support', (p) => { Object.assign(p.building.roof, { structure: 'site_truss', trussSupport: 'interior' }); p.building.walls.find((w) => w.id === 'i1').buildUp = 'interior_120'; }),
  ['purlins', purlinHouse(1)],
  ['two purlins a side, one on a wall along it', (() => { const p = purlinHouse(2); p.building.walls.find((w) => w.id === 'i2').loadBearing = true; return p; })()],
  house('ridge along y', (p) => { p.building.roof.ridge = 'y'; }),
  ...[3, 7, 11].map((seed) => { const r = rng(seed); return [`generated ${seed}`, randomHouse(r)]; }),
  ['mono-pitch roof', project.monoHouse()],
  ['mono-pitch roof on rafters', monoRafterHouse()],
  ['hip roof on an L', project.lHouse()],
  ['gable roof on an L', project.lGableHouse()],
  ['annex', project.annex()],
  ['garage', project.garage()],
  ['carport', project.carport()],
  ['extension', project.extension()],
  ['lean-to roof', project.leanTo()],
  ['mono-pitch roof over two storeys', (() => { const p = project.twoStorey(); p.building.roof = { ...p.building.roof, shape: 'mono', pitch: 14 }; return p; })()],
  ['lean-to roof on its own wall', (() => { const p = project.leanTo(); p.building.roof.leanSupport = 'wall'; return p; })()],
  ['lean-to roof on posts', (() => { const p = project.leanTo(); p.building.roof.leanSupport = 'posts'; return p; })()],
  ['crawl space', project.crawlHouse()],
  ['basement in a slope', project.basementHouse()],
  ['basement on a level plot', (() => { const p = project.basementHouse(); delete p.site.plot; delete p.site.floorLevel; return p; })()],
  ['crawl space with a wall under the middle', (() => { const p = project.crawlHouse(); p.building.foundation.support = 'wall'; return p; })()],
  ['two storeys with heat recovery', (() => { const p = project.twoStorey(); p.site.ventilation = 'ftx'; return p; })()],
  ['bungalow with the cooker hood on the ventilation unit', (() => { const p = project.bungalowTorsby(); p.building.services = { cooker: 'unit' }; return p; })()],
  ['annex with electric radiators', project.annex()],
  ['bungalow with a wood stove', (() => { const p = project.bungalowTorsby(); p.building.stove = true; return p; })()],
  house('floor heating in the slab', (p) => { p.building.floorHeating = { ground: true, covering: 'wood' }; }),
  ...[['floor heating on a crawl space', project.crawlHouse()], ['floor heating on two storeys', project.twoStorey()]].map(([name, p]) => { p.building.floorHeating = { ground: true, upper: true, covering: 'wood' }; return [name, p]; }),
  ['two storeys', project.twoStorey()],
  ['two storeys, rafters on the ceiling joists', tieTwoStorey()],
  ['purlins on two stepped roof strips', steppedPurlinHouse()],
  ['rafters on the ceiling joists, two stepped roof strips', steppedTieHouse()],
  ['bungalow, raised foot on stub posts', footPostBungalow()],
  ['storey and a half on rafters, a dormer set back', setbackDormerHouse()],
  ['storey and a half on rafters, a gable dormer', gableDormerHouse()],
  ['two storeys with an overhang', project.overhangHouse()],
  ['two storeys, smaller upper storey with a lean-to roof', project.setbackHouse()],
  ['shower with a linear drain, a door and a screen', (() => { const p = project.twoStorey(); p.building.rooms.find((r) => /^bathroom/.test(r.type)).shower = { drain: 'linear', screen: 'door' }; p.building.storeys[0].rooms.find((r) => /^bathroom/.test(r.type)).shower = { screen: 'fixed', recovery: true }; return p; })()],
  ['quarter landing, cut stringers', (() => { const p = project.twoStorey(); p.building.stairs = 'cut'; Object.assign(p.building.storeys[0].stairs, { shape: 'quarter', landing: 6 }); return p; })()],
  ['winding treads in a half turn, cut stringers', (() => { const p = project.twoStorey(); p.building.stairs = 'cut'; Object.assign(p.building.storeys[0].stairs, { shape: 'halfwinder', y0: -2210 }); return p; })()],
  ['storey and a half', project.storeyAndHalf()],
  ['storey and a half, collar ties on the ridge beam', (() => { const p = project.storeyAndHalf(); p.building.roof.collar = true; return p; })()],
  ['storey and a half with purlins', project.storeyAndHalfPurlins()],
  ['annex, purlins of solid timber', (() => { const p = project.annex(); Object.assign(p.building.roof, { structure: 'ridge_beam', purlins: 1, purlinMaterial: 'solid' }); p.building.sheathing = 'osb'; return p; })()],
  ['storey and a half with purlins, notched rafters', (() => { const p = project.storeyAndHalfPurlins(); p.building.roof.seat = 'notch'; return p; })()],
  ['storey and a half, rafters on the floor', project.storeyAndHalfTie()],
  ['storey and a half on rafters, a roof window', (() => { const p = project.storeyAndHalfTie(); p.building.storeys[0].dormers.push({ id: 't1', type: 'roofWindow', wall: 'south2', centre: -4700 }); return p; })()],
  ['bungalow with a storage loft, Torsby', project.bungalowTorsby()],
  ['bungalow with an insulated storage attic', (() => { const p = project.bungalowTorsby(); p.building.roof.loft = { ...p.building.roof.loft, kind: 'warm' }; return p; })()],
  ['shed', project.gardenShed()],
  // phase 10: the reference house with the points of its electrical plan (boxes and holes in the wall drawings)
  ['electrical', fromFloor(JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/fixtures/reference-house-electrical.json'), 'utf8')).buildings[0].floors[0], { buildUps: rules.buildUps }).project],
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1700, height: 1200 } });
// SHEETS_ONLY=<text>: only the cases whose name contains it (a quick look at one case)
for (const [name, p] of CASES.filter(([n]) => !process.env.SHEETS_ONLY || n.includes(process.env.SHEETS_ONLY))) {
  const res = run(p, cat, rules);
  if (res.model.exception) { fails.push(`${name}: exception`); continue; }
  const set = drawingSet(res, rules, (x) => x, { date: '2026-01-01' });
  for (const s of set) fails.push(...s.problems.map((x) => `${name}: ${x}`));
  const need = p.kind === 'house' ? ['A-01', 'A-02', 'A-03', 'A-04', 'A-05', 'A-06', 'K-01', 'D-01'] : ['A-01', 'A-02'];
  for (const id of need) if (!set.some((s) => s.id === id)) fails.push(`${name}: sheet ${id} missing`);
  const counts = readDxf(planDxf(res.model));
  // a carport has glulam posts and no openings
  if (!counts['POLYLINE:TIMBER'] || (p.kind !== 'carport' && !counts['POLYLINE:OPENINGS'])) fails.push(`${name}: DXF without timber or openings (${JSON.stringify(counts)})`);
  await page.setContent(printableSet(set, name));
  const bad = await page.evaluate(() => {
    const issues = [];
    for (const sh of document.querySelectorAll('svg.sheet')) {
      const id = sh.dataset.sheet, border = sh.querySelector(':scope > rect:nth-of-type(2)').getBoundingClientRect();
      for (const v of sh.querySelectorAll(':scope > svg.view')) {
        // the view itself on the page: its own rectangle would take in what runs out of it
        const m = v.getScreenCTM(), vb = v.viewBox.baseVal, box = new DOMRect(m.e, m.f, vb.width * m.a, vb.height * m.d);
        for (const el of v.querySelectorAll('text')) {
          const r = el.getBoundingClientRect();
          if (!r.width && !r.height) continue;
          if (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1) { issues.push(`${id}: ${el.tagName} "${(el.textContent || '').slice(0, 30)}" outside its view`); break; }
        }
        if (box.left < border.left - 0.5 || box.right > border.right + 0.5 || box.top < border.top - 0.5 || box.bottom > border.bottom + 0.5) issues.push(`${id}: a view outside the border`);
      }
    }
    return issues;
  });
  fails.push(...bad.map((x) => `${name}: ${x}`));
  // screenshots: the reference house in the folder itself, each variant template in its own folder
  const shots = name === 'reference' ? out : VARIANTS.includes(name) ? path.join(out, name) : null;
  if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    const pages = await page.$$('.page');
    for (let i = 0; i < pages.length; i++) await pages[i].screenshot({ path: path.join(shots, `${set[i].id}.png`) });
  }
  console.log(`sheets: ${name} – ${set.map((s) => `${s.id} ${s.scales}`).join(' · ')}`);
}
await browser.close();
if (fails.length) { console.log([...new Set(fails)].slice(0, 40).join('\n')); console.log(`sheets: ${fails.length} failure(s)`); process.exit(1); }
console.log('sheets: ok');
