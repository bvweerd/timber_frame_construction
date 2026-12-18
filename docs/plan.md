# Plan: online design tool for timber frame construction (Sweden)

Status: 2026-12-18 · phase 1 in progress. Basis and inspiration: [Buildplans](https://github.com/bvweerd/Buildplans)
(parametric timber model, cutting plan, working drawings, assembly instructions, checks) and
[home_electrical_plans](https://github.com/bvweerd/home_electrical_plans) (floor plan editor, import, suggestion
engine with *pinned* edits, rules as data).

## 1. Goal

A browser app in which you design a small timber frame building (*träregelstomme*) the way a Swedish carpenter
builds it: you draw or import the floor plan, choose wall, floor and roof build-ups, and the app suggests the
complete framing – studs, plates, headers, joists, rafters – which you can change everywhere. From that it produces
drawings per wall, a cut list, a priced shopping list at Swedish DIY stores, a build sequence and checks of strength,
stability, insulation and moisture safety.

**Audience and scope.** Self-builders and small contractors; buildings of one storey with an attic:

| Type | Swedish | Limit (verify) | Priority |
|---|---|---|---|
| Garden shed / storage | *friggebod* | ≤ 15 m², ridge ≤ 3.0 m | MVP (already a design in Buildplans) |
| Annex / guest house | *attefallshus* | ≤ 30 m², ridge ≤ 4.0 m, *bygganmälan* + *startbesked* | MVP target |
| Garage, carport with storage, workshop | *garage, förråd* | *bygglov* | phase 6 |
| Extension | *tillbyggnad* | *bygglov*; connection to an existing wall | phase 6 |
| Summer house, small dwelling | *fritidshus, villa* | *bygglov*, full BBR requirements | later |

Out of scope: several load-bearing storeys, CLT/solid timber, a supplier's prefab elements, pile foundations or
basements. **The structural engineer and the municipality decide**: every output is a *design basis*, "checked
against rule X", never "complies".

## 2. Outputs

| Output | Format | Purpose |
|---|---|---|
| **3D model** | viewer (three.js) + GLB | Look around, layers on/off (cladding, insulation, framing), exploded view per wall |
| **Plan, elevations, section** | SVG/PDF, A3, 1:50 | *Bygganmälan*/*bygglov* (*planritning, fasadritning, sektionsritning*), with dimensions and levels |
| **Site plan** | SVG/PDF, 1:200–1:500 | Distance to the boundary and existing buildings (*situationsplan*) |
| **Wall drawing per wall** (*väggritning, regelritning*) | SVG/PDF, A3/A4, 1:20 | Stud positions from one corner, openings with king/jack studs and header, plate lengths, sheet layout |
| **Joist and rafter drawing** | SVG/PDF | Floor joists, ceiling joists, rafters/trusses with spacing, bearings, anchors |
| **Detail drawings** | SVG/PDF | Build-up of wall/floor/roof with layers and thicknesses; junctions (base, eaves, window, corner) |
| **Cut list + cutting plan** | table + CSV | Per wall/element: which piece comes out of which board (first-fit-decreasing, from Buildplans) |
| **Sheet layout** | drawing + table | Plasterboard, OSB, wind barrier, roof boarding: sheets per wall, joints on studs, waste |
| **Shopping list (BOM)** | table + CSV, per store | Timber, sheets, insulation, membranes, fasteners, hardware, windows and doors; packs rounded up; indicative prices |
| **Calculations** | report | Studs (buckling), headers, joists, rafters, snow/wind per municipality, racking, anchors, U-values |
| **Build sequence / instructions** | text + drawings | Foundation → floor → walls (built flat, raised) → roof → weather-tight → finishing (Buildplans instructions) |
| **Checks** | panel in the app | Every deviation with rule and source; never silently reverted |
| **Exchange** | JSON, DXF, IFC (later) | Floor plan to home_electrical_plans; DXF for the engineer |

## 3. User flow

```
1. Project       → building type (friggebod / attefall / garage / …), municipality (→ snow zone, wind speed, terrain),
                   heated or unheated, stores to compare
2. Floor plan    → draw (rectangle template, free) or import (image/PDF, from home_electrical_plans), calibrate;
                   outer walls, inner walls, openings (door/window from the window catalogue)
3. Build-up      → per kind of wall/floor/roof a build-up from a library (unheated 45×95, heated 45×145 + service
                   cavity, …) or composed layer by layer; U-value shown directly
4. Roof          → gable / mono-pitch / hip (later), pitch, overhang; rafter pairs with a tie or rafters + ridge beam
5. Foundation    → piers, strip foundation or slab (*platta på mark*); the choice sets the floor build-up
6. Suggest       → one click: framing of all walls, joists, rafters, anchors, sheet layout
7. Edit          → move or add a stud (e.g. behind a kitchen cabinet or WC cistern), move an opening, change a
                   section; an edit is *pinned* and survives a new suggestion run
8. Check         → strength, stability, anchors, U-value, moisture safety, rules for the building type
9. Output        → drawings, lists, instructions; save the project (JSON) or share it (link)
```

## 4. What we reuse

### From Buildplans (computing and drawing timber)

| Part | What it does already | Use here |
|---|---|---|
| `kern/geo.js` | vectors, convex polygons, clipping, interpenetration, spatial index | ported to `core/geometry.js` |
| `kern/catalogus.js` + `catalogus/*.yaml` | sections, lengths, prices (Byggmax/Bauhaus/Hornbach), density | ported to `core/catalog.js`; extended with sheets, insulation, membranes, windows, anchors |
| `kern/model.js` (Bouwer) | parts as extruded polygons, screws/bolts, hardware, assemblies, messages | ported to `core/builder.js`: every stud and plate is a part, every wall an assembly |
| `ontwerpen/tuinhuis.js` | piers, joists, walls at 600 c/c with king/jack studs and a double header, rafter pairs, roof boarding, shingles, cladding | the first version of the generators (`wall`, `floor`, `roof`) – generalised from a rectangle to any plan |
| `bouwstenen/` door, window, `kozijn.js`, roof, `isolatie.js` | windows and doors as in practice, roof boarding/covering/drip edge, U-value (`uLagen`, `uGewogen`) | ported when needed; `isolatie.js` becomes the start of the build-up module |
| `analyse/lijsten.js` | parts list, cutting plan (FFD over stock lengths), fasteners per pack, finish, costs | ported to `analysis/lists.js`, plus 2D sheet optimisation |
| `analyse/controle.js` | collisions, screws/bolts in timber, connectivity, hardware on timber | ported to `analysis/checks.js`; rules per building part added |
| `bouwstenen/boog.js`, greenhouse | Eurocode work (snow/wind, γ, kmod, deflection) | extended to a calculation layer `structure/` |
| `uitvoer/` drawings, views, instructions, 3D | A3/A4 sheets, views with hidden lines, dimensions, balloons, steps, 3D | wall drawing = view of one assembly; instructions per wall |
| tools: check, snapshot, layers, review | sweep over settings, frozen behaviour, layer direction | same approach; the sweep generates floor plans instead of sliders |

### From home_electrical_plans (floor plan and suggestions)

| Part | Use here |
|---|---|
| Editor (`ui/canvas.js`, `edit.js`, `store.js`): modes, snapping, rulers, grid, undo/redo, autosave, share link | floor plan editor with modes **Plan**, **Framing** (per wall), **Roof** |
| Import (`import/detect.js`, `rooms.js`, `plan.js`): wall detection, calibration, rooms, pdf.js | an existing sketch or broker drawing as background; for an extension, the existing house |
| Project model with `origin: 'rule:<id>'` and `pinned: true` | the same agreement for generated studs, joists and rafters |
| Rules as YAML with source, date and `verify: true` | `rules/`: spacing, span tables, build-ups, snow zones |
| `output/dxf.js`, report, print sheets, i18n | DXF export of walls and joists; report for the *bygganmälan* |
| `generate.js` (generated houses for CI) | generated floor plans for `npm run check` |

**Exchange between the apps.** Both work with the same floor plan (`walls`, `openings`, `rooms`). An export *to*
home_electrical_plans gives the electrical app the real walls; an import *back* of the conduit runs shows here where
holes through studs or a service cavity are needed (`trades.js` exists there already). Format: the `floors[]` JSON of
home_electrical_plans, with a version in the file.

**How we share code.** No build step means no npm package in the browser, and this repo is in English while
Buildplans is in Dutch. So we **port** what we need: the module is rewritten with English identifiers, keeps the
behaviour, and `docs/provenance.md` records the source file and commit. The reference test (§10) proves the port
gives the same framing as Buildplans. A shared core as a git submodule can come later, once we know what really is
shared and in which language.

## 5. Swedish rules and practice

Worked out in `docs/swedish-rules.md`, every rule with source, date and confidence. Core:

| Subject | Source | Use |
|---|---|---|
| Law and permits | PBL (2010:900), PBF; Boverket on friggebod/attefall | limits per building type, which drawings the municipality asks for |
| Building rules | **BBR** (BFS 2011:6) and Boverket's new regulations (2025, transition period – **verify** which version applies) | U-values, energy, moisture (ch. 6), fire (distances to boundary/buildings), accessibility |
| Structure | **EKS** / Eurocode 0, 1, 5 with Swedish parameters (SS-EN 1990, 1991-1-3 snow, 1991-1-4 wind, 1995-1-1 timber) | loads per municipality, strength classes C14/C24, kmod, service class |
| Workmanship | **AMA Hus**, Svenskt Trä (*Träguiden*, timber frames), Gyproc handbook, Isover/Paroc build-ups | 600 c/c (450 under some boards), studs 45×95/45×120/45×145/45×170, double top plate, service cavity 45×45, sheet joints on studs |
| Moisture | BBR 6:5, **ByggaF**, Svenskt Trä | vapour barrier (*ångspärr*) on the warm side, within a third of the insulation; ventilated cavity behind the cladding; wind barrier |
| Windows and doors | Hus AMA, Nordiska Fönster (already in Buildplans `kozijn.js`) | frame 20 mm smaller than the opening, setting blocks, sealing strip |

A **rule from practice** is marked as such; a value without a checked source gets `verify: true` and shows in the UI
as "assumption".

## 6. Data model

Two levels, as in home_electrical_plans: a **design** the user edits and a **framing** the generators derive from it,
with pins for every manual change.

```
Project (JSON, version)
├── settings      building type, municipality → {snow sk, wind vb, terrain}, heated, consequence class, stores, rule set version
├── site          boundary, existing buildings, north arrow (site plan)
├── buildUps[]    id, kind (outer wall/inner wall/floor/ceiling/roof), layers[] {material, thickness, studs c/c?}
├── building
│   ├── foundation  kind (piers / strip / slab), dimensions, level
│   ├── storeys[]
│   │   ├── walls[]     axis (line), build-up id, height, load-bearing?, junctions (corner, T), alignment (inside/outside/axis)
│   │   ├── openings[]  wall id, offset, window/door (catalogue: module size, type), sill height
│   │   ├── rooms[]     polygon, name (for drawings and export)
│   │   └── floor       build-up id, span direction
│   └── roof        shape, pitch, overhang, build-up id, structure (rafter pairs / rafters + ridge beam / trusses)
└── framing       generated, per element: {id, origin: 'rule:<id>', pinned?, change}
    ├── wallFrames[]   per wall: studs, bottom plate, top plate(s), headers, cripple and sill members, corner
    │                  construction, backing studs for inner walls, noggins (*kortlingar*) for fixings
    ├── floorFrames[]  floor/ceiling: joists, rim joists, trimmers, bearings
    ├── roofFrame      rafters/trusses, ridge, wall plate, wind bracing, truss anchors
    └── sheets[]       per layer: sheet layout with joints
```

**Wall = axis + build-up.** A wall is a line with a reference to a build-up; its thickness comes from the layers.
Corners and T-junctions are derived (which wall runs through, which one butts against it), so a change in the plan
updates the framing by itself. A pinned stud keeps its distance to the reference point the user chose (start of the
wall or centre of an opening).

## 7. Generators (the suggestion engine)

Every generator is a pure function `(design, rules, pins) → elements`; then a translator builds the elements with
the builder API ported from Buildplans into parts, fasteners and assemblies, so lists, checks and drawings work at
once.

1. **Junctions.** Corners (three-stud corner or California corner with room for insulation), T-junction (backing
   stud or blocking), end stud against an existing wall.
2. **Studs.** Modular 600 (or 450) c/c from the reference corner, so sheet joints fall on studs; extra studs at
   corners, junctions and openings; a stud that comes too close to another one is dropped (rule with a minimum).
3. **Openings.** King stud + jack stud(s), header on edge (double, size from the span table or a calculation), cripple
   studs above, sill and cripples below; rough opening = window + 20 mm.
4. **Plates.** Bottom plate (on piers/joists on the floor, on a slab with sill seal + anchor), top plate (double, or
   with a wall plate if roof members can fall between studs), joints over a stud.
5. **Joists.** Joists at 600 (or 400) c/c, size from span × load (table or calculation), rim joists, trimming for a
   stair or chimney, minimum bearing.
6. **Roof.** Rafter pairs from Buildplans (two rafters + tie) or rafters on a wall plate and ridge beam; trusses
   (*takstolar*) as an ordered element with only the dimensions for the supplier; a truss anchor on each truss.
7. **Racking and anchors.** Plasterboard/OSB as a diaphragm (Gyproc table or EKS method), wind bracing in the roof,
   anchors against uplift and sliding (angle brackets, anchor bolts in the slab), number from the calculation.
8. **Sheets.** Layout per layer: joints on studs, staggered between layers, minimal waste; openings cut out.
9. **Services (link).** From home_electrical_plans: boxes and conduits → holes in studs (Ø ≤ ⅓ of the width, in the
   middle), preferably in the service cavity so the vapour barrier stays intact.

Rules as data in `rules/`: `framing.yaml` (spacing, minimum distances, corner variants), `spans.yaml` (tables per
section/class/load, with source), `buildups.yaml` (standard build-ups with layers and U-value), `climate.yaml` (snow and
wind values per municipality, from EKS/Boverket), `building_types.yaml` (friggebod/attefall limits).

## 8. Checks and calculations

| Check | What | Basis |
|---|---|---|
| Studs | buckling + compression under roof/snow load and wind on the wall (combined), per wall the worst stud | SS-EN 1995-1-1 § 6.3, EKS |
| Headers and joists | bending, shear, deflection (L/300 floor, L/200 roof), floor vibration | SS-EN 1995-1-1, EKS |
| Rafters | rafters, tie, connection (nail plate/bolt), spreading | Buildplans rafter pair + EN 1995 |
| Stability | horizontal wind load → diaphragms → anchors; enough bracing length per direction | EKS, Gyproc |
| Anchors | uplift and sliding per corner/wall against self-weight | SS-EN 1991-1-4 |
| Bearing | compression perpendicular to grain on the bottom plate (kc,90) under heavily loaded studs | SS-EN 1995-1-1 § 6.1.5 |
| U-value | per build-up with the timber fraction (`uGewogen`), windows and doors; vs. BBR requirements for the type | BBR 9 / EN ISO 6946 |
| Moisture | vapour barrier on the warm side and within ⅓; cavity ventilated; no vapour-tight layer outside | BBR 6:5, ByggaF |
| Fire | distance to boundary/neighbours (4.5 m / 8 m rules), otherwise fire-resistant facade | BBR 5 (verify) |
| Building type | friggebod/attefall: area, ridge height, distance to the boundary; otherwise "bygglov needed" | PBL, Boverket |
| Geometry | collisions, every part fixed, screws/nails in timber, sheet joint on a stud | Buildplans `controle.js` |
| Catalogue | only materials you can buy; a missing item is an error | both repos |

**Calculation core.** A layer `structure/` with loads (`loads.js`: self-weight from the model, snow sk·μ·Ce·Ct, wind
qp(z)), combinations (`combinations.js`: EKS factors, consequence class) and checks (`timber.js`: bending, buckling,
compression perpendicular to grain, deflection with kdef). Every check returns `{utilisation, formula, input, source}`,
so the report writes the calculation out and an engineer can follow it. Validation against published examples
(Svenskt Trä design examples, span tables) in `tools/calc-check.mjs`.

## 9. Technology

Same approach as both repos: **ES modules, no build step, no framework**, GitHub Pages, libraries via an import map
(three.js, js-yaml; pdf.js lazy for import). The whole pipeline runs without the DOM, so Node can compute hundreds of
generated buildings.

```
project JSON ─► generators (framing, pins kept) ─► builder (ported model) ─► structure/ ─► lists ─► checks ─► output
```

### Layers

| Layer | Folder | Content |
|---|---|---|
| 0 core | `app/js/core/` | geometry, catalogue, builder (parts, fasteners, assemblies, messages), project model (version, ids, pins) |
| 1 import | `app/js/import/` | image/PDF, detection, calibration, import from home_electrical_plans |
| 1 generate | `app/js/generate/` | junctions, wall, opening, floor, roof, anchors, sheets; `index.js` runs them in order |
| 2 structure | `app/js/structure/` | loads, combinations, timber checks, racking, building physics (U, vapour) |
| 3 analysis | `app/js/analysis/` | checks, lists (cut list, cutting plan, sheet layout, BOM, costs) |
| 4 output | `app/js/output/` | plan, elevations, section, wall drawing, joists, details, instructions, 3D, DXF, report |
| 5 ui | `app/js/ui/` | editor (modes plan/framing/roof/3D), panels, storage, share link, i18n |

`import` and `generate` must not import each other. `npm run layers` enforces this, as in both repos.

### Folders

```
timber_frame_construction/
├── index.html                ← landing page, link to the app
├── app/                      ← the web app (index.html, css/, i18n/, js/ as above)
├── catalog/                  ← timber, sheets, insulation, membranes, fasteners, hardware, windows (YAML, source + date)
├── rules/                    ← framing, spans, build-ups, climate, building types (YAML, source + verify)
├── docs/                     ← plan, swedish-rules, provenance, architecture, glossary EN/SV/NL
└── tools/                    ← check, snapshot, layers, reference, calc-check, i18n, ui
```

## 10. Quality control

| Command | What |
|---|---|
| `npm run check` | generated floor plans (rectangle, L, T, with inner walls) × building types × build-ups × roofs: no exceptions, no red messages by default, everything from the catalogue, pins kept, a second run gives the same result |
| `npm run snapshot` | behaviour of fixed example buildings frozen (framing, lists, messages, drawings) |
| `npm run reference` | the framing of the reference building equals Buildplans' `tuinhuis` |
| `npm run calc-check` | checks against published calculation examples and tables |
| `npm run layers` | layer direction, cycles, functions ≤ 150 lines |
| `npm run i18n` / `npm run ui` | every UI text translated; Playwright smoke test without console errors |

**Reference building.** The garden shed (*friggebod*) from Buildplans at its default settings is the first reference:
the framing the generators make for the same rectangle must equal that of `tuinhuis.js` (or the difference is
recorded on purpose, with a reason).

## 11. Phases

| Phase | Content | Done when |
|---|---|---|
| **0 Research and plan** | this plan, `swedish-rules.md` with sources, glossary, first `rules/` and catalogue | sources per rule; open questions answered |
| **1 Core + rectangle** | port the core (geometry, catalogue, builder, lists), project model, generators for a rectangular building on piers with a gable roof (from `tuinhuis.js`), 3D, cut list, cutting plan, BOM | the friggebod reference equals Buildplans; `check` and `snapshot` green |
| **2 Floor plan editor** | draw walls and openings (editor from home_electrical_plans), inner walls, corners and T-junctions, build-up library, U-value | an L-shaped attefallshus with inner walls generates without errors |
| **3 Editing with pins** | Framing mode: add/move/remove a stud, change a section, add a noggin; pins survive a new run; messages for a broken rule | 300 generated buildings with random pins: nothing lost |
| **4 Structure** | loads per municipality, checks of stud/header/joist/rafter, racking, anchors, calculation report | `calc-check` against published examples; the standard build-ups pass in all snow zones or say clearly what is needed |
| **5 Drawings and documents** | wall drawings, joists, rafters, details, plan/elevations/section/site plan for the *bygganmälan*, instructions, sheet layout, DXF | an attefallshus gives a complete set of A3 sheets that fit on the page |
| **6 Variants** | slab on ground, strip foundation, mono-pitch roof, trusses (order dimensions), garage/workshop with a large span, extension against an existing wall | each type as an example in the gallery |
| **7 Links** | export/import with home_electrical_plans (walls ↔ conduits, holes in studs), image/PDF import as background | the home_electrical_plans example goes there and back without loss |
| **8 Translations and finishing** | UI in English, Swedish and Dutch; gallery; landing page | `i18n` and `ui` green in all three languages |

## 12. Risks

| Risk | Approach |
|---|---|
| Users take the output as an approved structural design | "Design basis" everywhere; calculation report with formulas and input for the engineer; never "complies" |
| Regulations change (Boverket's new rules 2025, transition period) | Rules as data with version and date; rule set version in the project |
| Standards are paid (EKS is free, SS-EN and AMA are not) | Free sources first (EKS, Boverket, Svenskt Trä, manufacturers' handbooks); uncertain values `verify: true` |
| Arbitrary floor plans make the generator complicated | Rectangle and orthogonal walls first; sloping walls only once the rest is stable |
| Ported code drifts from Buildplans | Provenance per file; the reference test; later a shared core |
| Prices and assortment change | Catalogue with source and date per price; "indicative" |
| Browser performance for a whole building (thousands of parts) | Spatial index for collisions, instanced rendering in three.js, checks cached per wall |

## 13. Decisions

1. **Language: English** for code, identifiers, docs and commits (decided 2026-12-18). UI English by default, Swedish
   and Dutch as translations. Swedish trade terms stay Swedish where a buyer needs them, with the English term next
   to them once (as in home_electrical_plans).
2. **Sharing with Buildplans**: port and translate, with provenance (§4).
3. **First target building**: the friggebod reference (phase 1), then a heated attefallshus of 30 m² (phase 2–5).
4. **Trusses**: order dimensions only for the supplier; own calculation only for traditional rafters.
5. **Place in the ecosystem**: Buildplans' `tuinhuis` stays there for now; whether it later points to this app is
   open.
