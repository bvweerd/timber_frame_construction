# Architecture

Plain ES modules, no build step, no framework; static files on GitHub Pages. Libraries through an import map:
three.js and js-yaml vendored in `app/vendor/` (`npm run check` compares them with `package.json`); pdf.js and
Tesseract come from jsDelivr, only when a plan is imported. A project from outside (share link, file) goes through
`core/sanitize.js`: no id, choice or key can hold markup; texts of the user are escaped where they are shown.

## Data flow

```
project JSON ──generate(project, cat, rules)──▶ builder (parts, shapes, fixings, items, messages)
             ──check──▶ messages ──freezeModel──▶ model ──lists──▶ parts list, cutting plan, shopping list, costs
                                                   │
                         output/*  ◀───────────────┘  3D, wall drawings, tables
```

- The **project** (`core/project.js`) is what the user edits: building, openings, settings, pins. It is saved,
  loaded and shared as JSON; `normalise` brings an old or partial document to the current version.
- The **generators** (`generate/`) derive everything else. Each step takes the shared context `c` and returns what
  later steps need (`layout → foundation → walls → rafters → roofing → cladding → units → summary`). Every part
  carries `origin: 'rule:<id>'` and, where it can be pinned, a stable `element` id.
- **Checks** never change the model; messages carry a `code` (`check.*`, `material.*`, `opening.*`, `strength.*`,
  `type.*`, `adjusted`). A generator never silently changes the user's choice: it rejects with an error or adjusts
  with a warning.
- **The model** (`core/model.js freezeModel`) is what the outputs and the UI get: plain, frozen data without the
  builder's methods or the catalogue, so a worker can post it as it is (the default; `?worker=0` runs on the page). The colour and the name of a timber
  group are in `model.groups`. Nothing after `run()` adds to it; an edit goes into the project.
- **Roles** (`core/roles.js`) say what a part is (`ROLE.rafter`) and in which layer it shows (`layerOf`). Drawings, checks and
  lists select by role, never by the English name. The list is closed: `check.role` reports a part without a known role.
- **Building steps**: a generator adds a step with `b.step(id, text)`; `core/steporder.js` holds the one list of ids in the order
  of the work, so a step lands in its place whatever generator runs first (an id outside the list throws). The steps every house
  has are in `generate/house/steps.js`: each names only what the model holds (parts, sheets, purchased quantities), never what the
  kind of building usually has. `tools/checks/buildsteps.mjs` guards the order and the words over all templates.
  A new item on the list needs its row in `tools/checks/stepgoods.mjs`: the steps that use it and the word one of them says; the same
  check holds its delivery stage (`rules/deliveries.yaml`, `early` for what a part of the work needs sooner) against those steps.
- **Final texts**: `tools/checks/finaltexts.mjs` translates every text of every template and fails on an English word left in it. Parts
  joined by "; " are translated one by one, so give each part a key of its own.
- **Texts and dimensions on a sheet**: nothing under 1.8 mm on A3. A plan, wall or detail is drawn anew for each scale it may get
  (`svgkit.js` `toScale`), so its texts keep their size on paper. `output/settingout.js` gives the running dimensions from the front
  left corner of the storey (interior walls, pads, strips, bars of a heavy edge, columns of a basement). `tools/checks/drawings.mjs`
  measures every sheet of every template.
- **Types** (`app/js/types.d.ts`): the project, the model, a part, a resolved wall and the house context, used from JSDoc;
  `npm run types` checks them.
- **Shared helpers**: `generate/common.js` (window heights, spacing, boards that fill a surface, header reports),
  `output/svgkit.js` (escaping, section labels, templates, callouts), `core/geom2d.js`. Look there before writing one.
- **Fixes** (`analysis/fixes.js`): per message code a short list of changes a user could make. Each is tried on a copy with a
  whole run; it is offered only when its message is gone and no new error came. The user clicks; nothing is changed by itself.
  `brief.js` is the summary of a run that fixes, budget and the comparison share; `ui/trial.js` runs them in workers of their own, up to three at a time.
- **Variants** (`ui/store.js`): every project in the browser has its own place (`tfc-variant:<id>`); a tab remembers which it has
  open. A project that cannot be read stays in the browser under `tfc-project-unread`, and a full browser is said on the page until it can save again. **Deliveries** (`analysis/deliveries.js`, `rules/deliveries.yaml`): the shopping list by building stage and the weight of each
  wall frame, under the shopping list. **Budget** (`analysis/budget.js`, `rules/budget.yaml`): `project.budget` holds only what the user filled in; a suggestion
  comes from the rules with its source, and a post without either is reported as empty, never counted as 0 in silence.
- **Numbers from outside** (`core/numbers.js`): a project from a file, a link or Drive comes through `normalise…`, which keeps every number within what a
  building can have, so a run always ends. A new number field needs its range there when the general one is too wide.
- **Quantities** (`core/builder.js`): `quantity()` adds, `deduct()` takes off; the deductions are settled once, before the fasteners are counted.
- **Purchase** (`analysis/purchase.js`, `ui/purchasetab.js`, `output/csv.js`): `project.purchase` holds the prices of the user (`prices[key]`: per pack, piece
  or metre of timber, with a note of the supplier) and boards the user has (`stock`), which the cutting plan fills first. The key is what is bought
  (article, pack size, section), so a price survives a change of the design; one that fits nothing now is kept and shown. CSV: semicolon and
  decimal comma in Swedish and Dutch; a text that starts like a formula gets an apostrophe.
- **Climate impact** (`analysis/carbon.js`, `rules/carbon.yaml`, shown by `output/carbontable.js` under the energy and in the comparison):
  kg CO₂e of the materials bought (A1–A3, fossil; stored carbon is never subtracted) as `res.carbon`. A line of the shopping list without
  a factor is reported with its mass and its share of the price. Boards from the user's own stock count too. A new product: an entry in `products` (its mass) and, if a source gives one, in `factors`.
- **Building site** (`analysis/progress.js`, `ui/sitetab.js`): `project.progress` holds what the user ticked: `goods` (ordered or
  delivered, how many, a note), `sawn` (how many of how many), `walls` and `steps` (done, on a date). `sitePlan` lists what a run asks
  for, `siteProgress` lays the ticks on it. A key says what a thing is, never its number in a list: the id of a material, stage,
  timber, section and stock length of a board, `key` of `partsList`, the name of a wall, the title and first words of a step.
  Beside each tick stands what the design asked then (a number, or `sig` for the shape of a frame and the text of a step). A
  difference is shown until the user accepts it, and a ticked thing the design no longer has stays under *No longer in the design* until the user
  takes it off. A tick saves the project and patches the tab; it starts no run. Limits: another stock length in the cutting plan
  is another board; a wall drawn anew has another id; other wording of a step after an update of the app counts as a change.
- `analysis/index.js` `run()` is the whole pipeline; it runs without the DOM, so the Node tools use it directly.

## Layers

| Layer | Folder | Does | May import |
|---|---|---|---|
| core | `app/js/core/` | geometry, catalogue, builder, project model | – |
| structure | `app/js/structure/` | loads (snow, combinations), Eurocode 5 member checks and bolts, member sizing, a plane truss, a continuous beam and a plane frame (`frame.js`) – pure functions | core |
| physics | `app/js/physics/` | U-values (EN ISO 6946, 13370), Glaser, the monthly energy method – pure functions | core |
| import | `app/js/import/` | generated house plans (`generate.js`, for the checks); plan images (`detect.js`, `rooms.js`); the floor format of home_electrical_plans (`electrical.js`) | core, structure |
| generate | `app/js/generate/` | the generators (a carport `carport/`, [carport.md](carport.md); solar panels `house/solar.js`, a terrace and canopy `house/terrace.js`, the rules for windows `house/windowrules.js`, external screens `house/screens.js`; which window is a way out `house/escape.js`; what the exhaust air gives a heat pump `house/exhaustpump.js`; the meter cupboard `house/meterroom.js`; the sauna `house/sauna.js`, its air `house/saunaair.js` and the way out `house/saunaescape.js`; wall cupboards, a wall-hung toilet and a rain shower `house/fittings.js`; a wood stove with its chimney: `house/stove.js`; sewage, water and ventilation: `house/services.js`, `risers.js`, `pipes.js`, `ducts.js`, `cooker.js`; heating pipes and radiators: `heatingpipes.js`; their electrical connections: `consumers.js`); they size members with `structure/` while they build. The shed: `layout`, `foundation`, `walls`, `roof`, `cladding`, `summary`; the house in `house/`: `plan` (walls, layers, junctions), `openings` (loads, headers), `frame` (framed layers, pins), `layers` (sheets, insulation, membranes, cavity), `slab`, `crawl`, `groundwork` (digging, drain, bars, frost insulation of both), `floorheating` with `heatinglayout` (loops and their way) and `heatedfloors`, `storey` (intermediate floor, stairs opening: sizing), `floorgeom` (joist positions, wall lines, cuts) and `floorparts` (its parts), `overhang` (an upper storey that overhangs: cantilevered joists, rim, soffit), `setback` (a smaller upper storey: its checks, the wall under it, the lean-to's loads) with `leanto` (the lean-to roof against the upper wall: plate, ledger, rafters, flashing, cold attic), `stairs` with `stairflight`, `stairwall`, `stairquarter`, `roofplan` (strips, load widths), `roof` (what the roof needs before the walls, trusses, rafters), `ridgebeam` (ridge beam, purlins, posts), `roofgable`, `rooflayers` (covering, insulation, ceiling), `drainage` (gutters, downpipes), `roofsafety` (roof ladder, snow guard), `ceilingline` (top of the interior walls), `tieroof` with `collar`, `nailplates` (the nailing plates and their nails), `dormer` and `ceilingtie` (the ceiling joists of a one-storey tie roof, heel blocks, cold ceiling), `sitetruss`, `loft` (a storage floor and loft ladder over trusses or ceiling joists), `rooms` (the plan as a home: room sizes, daylight, doors, stair in the hall, heat-pump room), `stability`, `physics`, `electrical` | core, structure, physics |
| analysis | `app/js/analysis/` | checks, lists, the pipeline, fixes, budget, progress on the site | core, structure, generate |
| output | `app/js/output/` | 3D viewer (`viewer3d.js`, DOM), the walk through the house (`walkspace.js`, `walkscene.js`) and what surfaces look like (`surfaces3d.js`: textures, their direction, paint); drawings as SVG strings (plan, elevations, section, roof framing, foundation, build-ups, walls, trusses, stair), the sheets, the report, DXF, IFC, tables | all lower |
| ui | `app/js/ui/` | the page: `main.js` (the project, updating, tabs), `runner.js` (the pipeline on the page or in a worker), `files.js` (open, save, import, print), `chrome.js` (menus, the parts on a phone, messages); Google Drive (`drive.js`, `drivemenu.js`; [drive.md](drive.md)), Nextcloud (`host.js`, `cloud.js`, `cloudsync.js`, `cloudmenu.js`; [nextcloud.md](nextcloud.md)) – data files are fetched with `dataUrl` of `host.js`, the panel beside the plan (`panel.js`: selection, edits, patching the page) with the settings of the whole building (`form.js`) or the one selected object (`objectpanel.js`), both pure HTML strings from `fields.js`; the plan editor (`planeditor.js`; `planview.js`: zoom and snapping), framing mode in the wall drawings (`framing.js`: pins), image import (`importer.js`); fixes (`fixer.js`), `budgettab.js`, `sitetab.js`, `variants.js` | everything |

`import` and `generate` must not import each other. `npm run layers` enforces the table, rejects cycles and
functions over 150 lines.

## Tools

| Command | What |
|---|---|
| `npm run detect` | 30 generated houses drawn as images in varied styles, detected, imported and generated: ≥ 80 % must pass (outline within 100 mm, most openings, no technical error) |
| `npm run check [N] [filter…] [--times]` | the feature checks in `tools/checks/*.mjs` (each file exports `checks`, a list of `[name, fn]`; a failure is printed with its file and check): every template without an error or warning, the reference house in every heated build-up and in every municipality of `rules/climate.yaml` × terrain 0–IV, the roof, stair, room, loft and load-bearing variants, 20 round trips through the floor format of home_electrical_plans, the electrical plans of the reference house and the two-storey house (`tools/fixtures/`), a box under a window fed sideways, and 20 randomly edited plans; and the sweep (`tools/checks/sweep.mjs`) of N = 300 random sheds and N/5 generated houses (rectangles and L-shapes): no exception, no technical error (`check.*`, `material.*`, `generate.*`), save → load unchanged, deterministic. Every check and every sweep case is a task for a pool of worker threads (one per core, `CHECK_WORKERS=n`); the results are put back in order, so the output does not depend on the threads. A filter runs only the files or checks whose name contains it (`sweep` for the sweep); `--times` lists the slowest tasks. Then `calc-check` and `layers` |
| `npm run pins [n]` | 300 generated houses with random pins (studs removed, moved, added; noggins; pinned header sections): no technical error, every pin reported (applied / rejected with the rule / unused), kept through save → load and a change of build-up, applied pins visible in the model, deterministic |
| `npm run calc-check` | the calculation cores (`structure/`, `physics/`) against values from the standards (μ1, ce(z) from EN 1991-1-4 fig. 4.2, γd · 6.10b, psat) and hand calculations (beam, stud, U by the combined method, slab on ground, Glaser, the monthly method, EP_pet); also run by `check` |
| `npm run sheets` | the A3 drawing set of the reference house (every heated build-up, ridge beam, ridge along y), three generated houses and the shed: every view at one of its scales, and in Chromium nothing outside its view or the sheet border; the DXF has timber, openings and text; screenshots in `tools/out/sheets/` |
| `npm run snapshot` | summaries of every template of `core/project.js` (found by itself: every function without arguments that returns a project) and variants of the shed and the houses (19 cases) against `tools/snapshots/`: messages, parts, fixings, items, cutting, costs, wall members and per group (a part's `origin`, a shape's name) a hash of the rounded geometry, so a part that moves is caught (`-- --update` for a deliberate change, own commit; a file without a case is reported, and removed by `--update`) |
| `npm run reference` | the garden shed equals Buildplans' garden house part for part (fails when the design is not found; needs a Buildplans checkout, `BUILDPLANS=` or `../Buildplans`) |
| `npm run layers` | the "may import" column of the table above for static `import`, `export … from` and `import()` (a computed `import()` only in `ui`), cycles, and the size of every function: at most 150 lines and 15 000 characters; the 10 largest are printed as a warning list, so the limits can come down as the code is split |
| `npm run preload [-- --check]` | the `modulepreload` links in `app/index.html`, one for every module `main.js` needs, so the browser fetches them at once; run it after adding, removing or renaming a module (`--check` in CI) |
| `npm run vendor` | copies three.js from `node_modules` to `app/vendor/three` after an update and minifies the two big files: the package has no minified build since 0.186 |
| `npm run offline [-- --check]` | runs `preload`, then writes in `app/sw.js` every file the app needs with a hash of its content; the last step after any change in `app/`, `rules/` or `catalog/` (`--check` in CI). After a merge conflict in that list: take either side and run it |
| `npm run ui:offline` | Playwright, in CI, on a copy of the site under a subpath: the first visit, a reload with the site down, a new version with an open page, a deploy that is half there, a change without `npm run offline`. `CHROMIUM=<path>` takes another browser |
| `node tools/icons.mjs` | the icons of the installed app in `app/icons/`, from the house of the tab icon |
| `npm run types` | TypeScript over the JSDoc (no build, nothing emitted): wrong fields, wrong arguments, unused imports and names (`tsconfig.types.json`) |
| `npm run ui:panel` | Playwright, in CI: select an object in the plan, 3D, the list or a message and change it; drag, keyboard, invalid input, undo, save / open / share; en, sv and nl on a desktop and a phone, without overflow or serious axe-core faults |
| `npm run ui` | Playwright: open the app, change settings, all tabs filled, no console errors; a plan image with room names imported with OCR (`NO_OCR=1` skips it offline); the landing page and its gallery links; the app in Swedish and Dutch; screenshots in `tools/out/` |
| `npm run i18n` | the texts of the UI (literal `t('…')`, `data-t` in `index.html`, choice labels, the names in `rules/` and the part and member names of every template) against `app/i18n/sv.json` and `nl.json`: none missing, none unused, no lost `{placeholder}` |
| `npm run pages` | the landing page and a page per example of `tools/pages-texts.mjs` in English, Dutch and Swedish, and `sitemap.xml`: plain HTML, because search engines do not read `?template=`. The numbers come from the run of the template; never edited by hand. A slug that is live stays. `google*.html` proves to Google Search Console who owns the site |
| `npm run gallery` | every template opened in the app by `?template=`, its 3D view cropped to the model and saved as `gallery/<template>.jpg` for the landing page (no errors in any) |
| `node tools/one.mjs [project.json]` | run one project and print messages, counts and costs |

GitHub Actions, on Node 22: `.github/workflows/check.yml` runs `check` and `ui:panel` (each in two halves side by side, `--shard 1/2`),
`ui:offline`, `types`, `offline --check` (with `preload`), `snapshot`, `i18n`, `reference` (with
a checkout of Buildplans; skipped with a notice if it cannot be checked out), `detect`, `pins` and `ui:nextcloud` on every
pull request and every push to main. `review.yml`, started by hand, runs `ui`, `sheets` and `gallery` and keeps their pictures
for a week as artifacts.

## Pins (phase 5)

A user edit of the framing is a pin in `project.pins`, never a change of the generated model: `{ id, kind, wall,
layer, u, … }` with `kind` `stud.remove` · `stud.move` (`to`) · `stud.add` · `noggin` (`z`); `u` is the left edge of
the stud as the grid placed it (mm along the wall from its start). A header section is pinned on the opening
(`header: '45x195'` or `'90x270'`). `generate/house/frame.js` applies the pins on every run and records each one in
`model.pinReport`: `applied`, `rejected` (an error naming the rule; the stud stays where the grid put it) or
`unused` (the plan changed and nothing matches; a warning). A removed stud that breaks the spacing or leaves a
sheet joint without a stud gives a warning with the rule. A pinned header that fails the calculation is an error,
never replaced. The pin always stays in the project until the user removes it.

## Structure (phase 6)

`rafternotch.js` cuts and checks a notched rafter, `planks.js` the screws between planks, `joints.js` headers (screws,
wind), stud ends and the tops of interior walls after the framing, `suction.js` the wind suction on the fasteners outside;
the formulas are in `structure/notch.js`, `structure/screws.js` and `structure/loads.js` (`drift`, `roofWind`).

`generate/house/stability.js` runs after the roof: wind per SS-EN 1991-1-4 (`structure/loads.js` `peakPressure`,
vb and terrain from the project site, defaults and coefficients in `rules/structure.yaml` `wind`), then per
load-bearing wall the worst stud (`structure/timber.js` `stud`: buckling about the strong axis with wind bending,
eq. 6.23, and bearing on the bottom plate) and the post studs under a ridge beam, the racking of the house in both
directions (EN 1995-1-1 9.2.4.2 method A from the fastener capacity of the sheathing, `racking`; only sheets fixed to the
load-bearing or partition studs count, not the plasterboard on service battens; `building.sheathing` empty: the generator (`generate/index.js bracedHouse`) builds the house again with OSB where the wind gives an error
without it, says so (`choice.sheathing`, `layout.sheathing`) and leaves the project as it is; `none`: the wind barrier alone, an error if that is too little; `osb` adds OSB 11 on
the inside of the load-bearing studs, `projectBuildUps`, `wall.sheathing: osb | none` on one exterior wall, `wallBuildUp`; sliding on the anchor
bolts, extra bolts proposed by calculation) and the uplift of the roof against the truss/rafter anchors (`anchors`).
`generate/house/sheetframe.js` plans every layer of sheets with its frame (`l.sheets`: joints, rows, the board by `size_mm` and `longer` in the
catalogue) and puts timber behind each edge: studs, short studs, noggins. `layers.js` draws that plan and `bracing.js` `panels` counts it, so the
racking is that of the sheets as laid; the joints of a bracing layer are chosen where they leave the widest sheets. A pin that takes such a stud
away gives `pin.sheetJoint`, an edge without room `sheet.bearing`. `tools/checks/sheetedges.mjs` measures the finished model.
`generate/house/connections.js` holds the connections outside the racking: joist hangers, the bottom plates of interior
walls, sill anchors, the wind uplift down to the foundation. `generate/fixings.js` runs last, over the quantities and
items: the nails, screws and staples of what is counted and not drawn, by `fixings` in `rules/framing.yaml` (a new
material or item needs an entry there; `tools/checks/fixings.mjs`).

**The wind force per wall** (`model.windForces`, the same list on every level as `h.windForces`; the interface between the racking
and the joints). `stability.js` shares the wind of both directions over the walls under a stiff plate (`structure/racking.js`
`wallShares`: along the wind F r / R, and on every wall, also those across the wind, F e r d / Σ r d² of the twist) and lists one entry per wall and
wind direction: `{ wall, storey (0 | 1), along ('x' | 'y': the way the wall runs), wind ('x' | 'y': the way it blows), foot, top, twist, capacity, signed }`,
design forces in kN along the wall. `foot`: what leaves at its bottom plate (the whole wind on its storey and above; for the
racking, the bolts, the hold-downs, the rim joist on the wall below). `top`: what comes in at its top plate (without the lower half of the storey:
for the joint to the trusses, the ceiling or the floor above). `twist`: the part of `foot` from the twist. `capacity`: its racking capacity.
`signed`: the equilibrium with its sign, for the shear in the plate only. `bracing.js` `windForce(h, wallId, 'top' | 'foot')`
gives the larger of the two winds. `h.feet` (one per wall: `{ wall, dir, F, item, each, own, n }`, F the larger wind with the twist) and `h.holdDowns`
follow from it and are used by the joints; `h.upliftStraps` has the straps against uplift per eaves wall.

**The joints of the walls** follow from those forces, after the timber is there (`generate/house/index.js`: tops, hold-downs, straps, feet).
`wallfix.js` reads the force (`wallForce`) and what is already in the model. `walltops.js`, `wallblocks.js` and `raketops.js`: toe screws, and noggins
45 × 95 (`plateNoggin`) where a truss or joist runs along the wall. `wallfeet.js`: the bolts and plugs in a slab, the screws through a timber
floor, the rim joist on the sill and its anchors. `floorstraps.js`: the pull of an upper storey on steel straps past the floor onto a stud
below (one is added where its place is free), and the straps against uplift. Every fastener is in the model with its place, so it is
counted once; `layout.wallJoints[wall]` lists the places for the drawings (`output/wallmarks.js`). Checks with hand numbers: `tools/checks/joints.mjs`.

**The plate on the walls.** The shares above need a plate that is really there. `diaphragm.js` takes the wind through it as a
beam between the walls (`shearFlow`, from `h.plate`) and checks the plasterboard ceiling of a heated building and the chipboard of an
intermediate floor. A building without a ceiling gets a lying lattice of steel strap and runners under the bottom chords
(`windbracing.js`: the generator picks the grid, draws it, lists it and adds a step); for a roof this is not calculated for (hip, more
than one part, no ties, against an existing building) the result is an error, never a green check. The garden shed has its own
calculation in `generate/shedwind.js`: straps in the walls and on the top plates, uplift straps, pads under the piers.

`generate/house/landings.js` runs before the openings, the upper storey first: every truss, rafter, joist, stairs trimmer
and stud of the storey above is a point load on its wall (`w.landings`), the rest a line load (`w.restSegs`), for the studs, the
plate between them and the headers ([structural-review.md](structural-review.md)). `loadpath.js footOf` gives what a wall brings
to what it stands on, with the reactions of its headers at the jack studs; the storey below, the slab (`slabbeams.js`, its pads `slabpads.js`), the
beams, piers and footing of a crawl space (`crawlload.js`), the edge under heavy posts (`edgeacross.js`), the top plates under roof beams (`seatplate.js`) and the blocks in the floors read that and nothing else.
`loadbook.js` keeps the sums (`layout.loadBook`); `tools/checks/loadbooks.mjs` closes them for every template on a slab and
over a crawl space and looks for the timber or concrete under every group of studs.
Every result is a `b.strength` entry with its checks; `output/report.js` turns them, with the loads and the site, into
the standalone calculation report (button *Calculation report*). Snow and wind per municipality come from
`rules/climate.yaml` (BFS 2024:6, `verify: true`): the highest zone covering at least 5 % of the municipality; `site.climate` warns below
its lowest zone. The project can override both.

## Building physics (phase 7)

`physics/thermal.js` (U-value by the combined method of SS-EN ISO 6946 over every path through the framed layers,
slab on ground by SS-EN ISO 13370, Glaser by SS-EN ISO 13788) and `physics/energy.js` (monthly method of SS-EN ISO
13790, the primary energy number) are pure, layer 1 like `structure/`. `generate/house/physics.js` runs after the stability:
per exterior wall the timber fraction of each framed layer from the generated members (studs, plates, headers,
noggins), inside dimensions for Aom and Atemp, thermal bridges by length (`rules/physics.yaml` ψ), the ceiling (cold
attic or sloping, with the gables above the wall plate) and the slab; then Um, the heating need in the reference
climate (Stockholm; local need = need × Fgeo. `site.energyRules`: BFS 2026:9 takes the local need and a limit with Fgeo, BBR the
reference need), the exhaust air heat pump with its electric heater (`exhaustpump.js`), hot water
and fans by Sveby, EP_pet against the limit for Atemp, and the moisture checks of each build-up (vapour barrier in the
warm third, a vapour-open outside, Glaser in January, a ventilated cavity behind cladding). Result: `model.physics`,
shown in the Energy tab and the calculation report; messages `energy.*`, `moisture.*`. Heating system, ventilation,
q50 and the direction of north are in `project.site`.

## Storeys (phase 9)

An upper storey is `building.storeys[0]` (walls, openings, rooms, stairs, wallHeight); the ground storey stays in
`building.walls/openings/rooms`. `generate/house/index.js` resolves both plans and runs every generator per level on its
own context: `h` (ground) and `hU = { ...h, ...plan, z, H, storey: 1, knee }` (upper); `h.levels = [h, hU]`, the roof
gets `hRoof` (base at the top of the upper walls). Order: plans → loads → `storey.js sizeFloor` (joists by calculation
over the bands of `crawl.js`, the carrying walls become load-bearing, the stairs opening checked) → posts of the ridge
beam carried down (`postsDown`) → openings and walls per level (upper walls with their axes at z = the top of the
floor; raked interior walls of a 1½ storey get `w.top` from `ceilingline.js`) → `floorparts.js buildFloor` → roof →
stability and physics per level. The layout carries `storeys`, `storeyOf` and `floor` for the drawings
(`planDrawing(..., { storey })`, level marks, sheet A-01-2, the floor framing plan). Editing: `core/planedit.js
storeyView` gives the editor the plan of one storey with the ids of the others, `addStorey` puts an upper storey on the
outline. Details and limits: [variants.md](variants.md).

## Electrical points (phase 10)

`import/electrical.js` converts both ways between a house and the floor format of home_electrical_plans, now with
its points (`pointsOf`, `building.electrical.points`: storey, wall, u, n, z, face, data) and one floor per storey
(`fromProject`, `toElectricalProject`). `generate/house/electrical.js` runs after the roof, when every part of the
walls exists: a box per wall point in the innermost frame on its side of a wall of its storey, tested against the
wall's parts (`inside`) and openings, a vertical drop that collects the members it crosses as holes or notches, under
an opening a horizontal run to the first stud bay beside it (`sideways`); a ceiling box per ceiling point between the
ceiling battens of its storey (`ceilingBoxes`). Result `model.electrical` (`boxes`, `holes`, `ceiling`), drawn by
`walldrawing.js` and `plandrawing.js`. [electrical.md](electrical.md).

## The walk through the house

A walk at eye height in the 3D view, in three modules:

- `output/walkspace.js` (pure, no DOM): where one can stand and go. Surfaces (floors with the hole of the stairs, treads, landings, sills,
  terraces, the ground) and convex solids with a height range (walls with every door opening left free, posts, the stove, furniture).
  `walk` moves in small steps, slides along what is in the way, and lets a solid stop only a move towards it, so nobody gets stuck.
  `groundOf` is the one place that knows the height of the ground: today a level plane.
- `output/walkscene.js` (three.js): what is only drawn here – floor finish, open doors, sloping ceilings and cheeks of dormers (counted by the model,
  not drawn), steps outside a high door, the furniture proposal, light. None of it is in the model or the lists.
- `ui/walk.js`: keys, mouse, pad and the clock. It draws only while something moves. The layer `#walk` lies over the 3D view, so its keys and
  pointers reach neither the plan editor nor undo.

`viewer3d.js` only has `stroll`: another camera and look for a while, then the camera, layers and cut there were. A change of the design
builds the space again and leaves the walker in place, or puts them at the nearest free spot.
Limits: the crawl space and the loft cannot be entered; open doors do not stop anyone; a bought stair, or one that runs into a wall
(there is a warning for that), cannot be climbed: choose a room on the other storey. `tools/checks/walk.mjs` walks from the entrance to
every room of every template and up the stairs in every shape.

## The interface

- The bar has what is used all the time, the rest stands in the menu (`#menu`) or under *Print and export* (`#out`). Below 900 px one part shows at a time
  (`main[data-part]`: views, form, output) and `.wide` buttons give way to their doubles in the menu (`data-for`).
- Checks (`messagesTable`): first the verdict, then errors and warnings, open. Strength is one line per kind of member with its highest utilisation, the rest one
  line per topic; both unfold, and stay unfolded when a change draws the tab again. The printed report has everything open.
- Placing: a door or window can be dragged from the tools; a ghost shows where it comes. Walls and openings line up with others (Alt: free); the bar at what is selected
  centres, duplicates and deletes.

## Offline

On its own site the app works without internet after the first visit, and a phone can install it (`app/app.webmanifest`).
`ui/offline.js` registers the service worker `app/sw.js`. Its scope is `app/`; requests of a page in that scope for `rules/` and `catalog/`
go through it too.

- **What is kept**: every file of the list in `app/sw.js`, made by `npm run offline`. Google, jsDelivr and everything else outside
  `app/`, `rules/` and `catalog/` is never answered or kept. Reading a PDF and the room names of a picture (pdf.js, Tesseract) need internet; the app says so.
  The projects are in localStorage, which the worker cannot reach.
- **Versions**: a version is the whole list. It is fetched beside the one there is (only what changed) and used only when every file has
  the hash of the list, so a deploy that is half there changes nothing. A page, with the workers it starts, keeps the version it started
  with until it is closed; the next load has the new one. So after a deploy the first load still shows the old version, with a message and a *Reload* button.
- **When `npm run offline` was forgotten** `npm run check` and CI fail. On the site no update would come, so every six hours the worker compares
  its list with the site (it starts this itself, so a page that crashes at its start is repaired too). After a difference that is still there a
  quarter of an hour later, new pages take everything from the site and what is kept serves only without internet, until list and site agree
  again. Until then it compares every hour. Only a site that
  still has this worker in `app/sw.js` counts: an outage, a 404 or another page for everything changes nothing. A request gets at most a minute.
- **Links** with `?template=` or `#p=` can come from a newer version than the one that is kept. The worker first asks the site for its `app/sw.js`:
  the same list, or no answer within five seconds: what is kept opens, whole. Another list: this load takes everything from the site, as without a worker.
- **Known**: at the very first visit with the worker the page itself may come from the HTTP cache (ten minutes on GitHub Pages) and be one
  deploy older than what is kept. A file it asks for later is then of the newer version; the next load is right.
- **Switch it off for everybody**: `cp tools/sw-off.js app/sw.js`, commit, deploy; `npm run offline -- --check` accepts it. A browser takes it at the next visit,
  which can still show the old version; the load after that comes from the site. It removes only the caches of this app; projects stay. Only deleting
  `app/sw.js` does not work. Back on: put the old `app/sw.js` back (`git log -- app/sw.js`) and run `npm run offline`.
- **Off** inside Nextcloud (`tools/nextcloud.mjs` leaves the worker, the manifest and the icons out) and on localhost, where a page
  without `?offline=1` also removes a worker that is there.
- The content security policy needs nothing extra: `default-src 'self'` covers the manifest, `worker-src 'self'` the worker.

## Shared with the other two apps

The kitchen garden planner, the electrical planner and the building app look and work the same. `app/js/ui/common/` is byte for byte the
same in all three: `icons.js` (one set of line icons), `shell.js` (menus, the message with *Undo*, a file to download) and `onplan.js`
(guides, free space, the bar at what is selected, a tool dragged onto the plan). They know nothing of one app. To change one: change it
here, run `npm run common -- --give` with the three repositories beside each other, and test all three. `npm run common` compares the files
with `tools/common.json`; a test does the same, so that a change in one app only does not go unseen.
Of the Nextcloud apps `nextcloud/lib/Direct/`, `DirectController.php` (opening from the phone app) and `nextcloud/js/files.js` are shared too; there
only the PHP namespace differs. What an app calls itself, its files and its folder stand in `nextcloud/lib/AppInfo/Application.php`.

## Translations (phase 11)

`ui/i18n.js` (from home_electrical_plans): the English text is the key, `t(text, vars)` looks it up in
`app/i18n/<lang>.json`, `translateDom` fills the elements marked `data-t`. The language comes from `?lang=`, the
saved choice or the browser; the select in the header saves it and reloads. Pass a literal to `t()` (not
`t(a ? 'x' : 'y')`), so `npm run i18n` finds it. The messages, the summary and
the strength checks are made by the engine with their numbers in them: `tm(text)` finds the pattern a text was made from
(`{0} mm …`, the numbers in order) and translates what stands on its places the same way. `tools/messagekeys.mjs` reads
those patterns from the source, so `npm run i18n` fails when a new message has no translation, and it runs the templates
through `tm()` to find parts that stayed English. The building steps and the catalogue names go the same way. What stays English for
now: the notes on the shopping list and some labels in the drawings.

## Drawings (phase 8)

`output/project2d.js` projects or cuts the model's convex prisms in a view frame (top, or a compass direction with
`site.north`); the floor plan, the elevations and the section (`output/elevation.js`) and the DXF (`output/dxf.js`)
use it, so every drawing shows exactly what the generators built. Windows and doors are bought units, not parts: the
elevations draw them from the layout. `output/framingplan.js` draws the roof framing plan, `slabplan.js` the foundation, `groundplan.js` the excavation and the reinforcement, `heatingplan.js` the floor heating (both in the frame of `planframe.js`), `buildupdrawing.js` the build-ups. `details.js` (junctions) and
`junctiondetails.js` (ridge, storey junction, door sill), `roofdetails.js` (gable and verge, valley, hip, lean-to roof on the upper wall, roof window, the roof of an unheated building), `walldetails.js` (outer corner and interior wall on exterior wall from above, overhang), `sheddetails.js` (the garden shed), `structuredetails.js` (headers, posts, piers …) and `foundationdetails.js` (groundwork, bars, heating pipes: drawn from the layout, not from parts) crop and annotate the model with the helpers of `detailkit.js`. Every view is an SVG
string with `data-s` (px per mm); `output/sheets.js` places it on an A3 sheet at the first of its scales that fits its
cell and reports a view that fits at none (`problems`, shown in the Drawing set tab), never clipping it. The sheets
print to PDF from one HTML page (A3 landscape, true scale).

**IFC** (`output/ifc.js`, `ifcclasses.js`, `stepfile.js`): the whole model as an IFC4 file (STEP text, mm) for the structural engineer. Every
timber part is one element with its pieces (`of`) as extrusions, so a mitre or a notch is really there; the shapes, the pipes and ducts and the
windows and doors (a box of the rough opening) are in it too. `ifcclasses.js` says per role its class, storey, material and whether it carries
load; what the model does not know is left out. A new role needs a line there (`npm run check -- ifc`); until then it goes out as an
IfcBuildingElementProxy of which nothing is claimed. `TimberFrame_Part.Bracing` is TRUE on the sheets and the frame of a wall the racking
calculation counts on (`layout.racking` per wall, from `stability.js`; `braces` on a sheet): `LoadBearing` is never FALSE there, but left out.
The project, the building and FILE_DESCRIPTION say how many errors are open, `TimberFrame_Checks` on the building has their texts and the
warnings; the user hears of them at the download, and an empty model gives no file. A piece without a usable shape (an unfinished plan) is left
out and counted there (`LeftOut`) and at the download. A name the user gave a room appears in those texts as the use and the id of the room. `TimberFrame_Part` holds position number,
section, strength class (`model.groups[g].classes`), length, cuts and rule. A GlobalId is a hash of the project name and the `element` of the
part, or its role, name and place: it stays between exports, not after renaming the project. Not in it: screws and nails (`fixings`), loads,
an analysis model, rooms, walls as objects of their own, and the address and names of `project.site`. The file says that it is a planning basis.

**Building permit** (*bygglov*, `rules/permit.yaml`). The A sheets are line drawings for the municipality, apart from the
framing drawings (K, D): `permitplan.js` (black walls, furnishing from `core/furnish.js` and `core/furnishplan.js`, dimensions, net areas), `permitviews.js`
(elevations with material, colour and ground; section with room, building and ridge height; roof plan), `permitsite.js`
(site plan, ground section) and `permitset.js` (the list of sheets, what is still missing). The furnishing is a proposal
and no part of the model. What only the user knows is in `project.site`: `property`, `address`, `builder`, `designer`,
`revision`, `colours {facade, roof, trim}`, `floorLevel` (m above the sea), `road` and `plot {width, depth, x, y, levels
{sw, se, ne, nw}}`, or `plot {points, house}`: the boundary points and the middle of the house as text with map coordinates (`core/plot.js`; on a slope `core/ground.js`). The title block says *draft* and names what is missing until all of it is filled in and the model has
no error. `permitdoc.js` makes the document beside them: checklists, areas (BYA, BTA, rooms), technical description,
draft *kontrollplan* and waste plan. The Drawing set tab prints both in Swedish in every language of the app.
