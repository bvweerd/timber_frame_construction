# Plan: online design tool for timber frame construction (Sweden)

Status: 2026-12-20 · phases 1–11 done (core ported, reference test equal; house model; floor plan editor and import; roof; pins; structure with wind, studs, racking, anchors and the calculation report; U-values, energy and moisture; the A3 drawing set and DXF; variants with 2 and 1½ storeys; the points of home_electrical_plans in the framing), phase 11 done (the UI in Swedish and Dutch, room names by OCR, landing page with a gallery); what is missing or next: [open-work.md](open-work.md). Basis and inspiration: [Buildplans](https://github.com/bvweerd/Buildplans)
(parametric timber model, cutting plan, working drawings, assembly instructions, checks) and
[home_electrical_plans](https://github.com/bvweerd/home_electrical_plans) (floor plan editor, import, suggestion
engine with *pinned* edits, rules as data).

## 1. Goal

A browser app in which you design a **detached house** (*villa, enbostadshus*) in timber frame construction
(*träregelstomme*) the way a Swedish builder builds it: you draw or import the floor plan with outer and inner walls,
choose wall, floor and roof build-ups that meet BBR, and the app suggests the complete structure – slab or crawl
space, wall frames with insulation and vapour barrier, roof trusses or rafters, the attic or upper floor – which you
can change everywhere. From that it produces the drawings for the building permit (*bygglov*) and for the site,
drawings per wall, cut lists, a priced shopping list at Swedish builders' merchants and DIY stores, a build sequence,
and checks of strength, stability, U-values and energy, moisture safety, fire and sound.

**Audience and scope.** Self-builders (*självbyggare*), small builders and people who want a well-prepared design
before they hire a structural engineer, a *kontrollansvarig* and a builder.

| Type | Swedish | Permit (verify) | Role here |
|---|---|---|---|
| **Detached house, 1 storey** | *enplansvilla* | *bygglov*, *startbesked*, KA, *konstruktör* | **main target** (reference house, phases 2–7) |
| Detached house, 1½ storeys | *1½-plansvilla* | as above | ✅ phase 9 |
| Detached house, 2 storeys | *tvåplansvilla* | as above | ✅ phase 9 |
| Holiday home | *fritidshus* | *bygglov* | the same model with other build-ups |
| Annex / guest house | *attefallshus* | ≤ 30 m², *anmälan* | the same model, small |
| Garden shed | *friggebod* | ≤ 15 m² | **test only**: proves the port of Buildplans (reference test, done) |
| Garage, workshop, extension | *garage, tillbyggnad* | *bygglov* | phase 8 |

Out of scope: buildings over two storeys, CLT/solid timber, steel or concrete frames, basements, a supplier's prefab
system. **The structural engineer, the *kontrollansvarig* and the municipality decide**: every output is a *planning
basis*, "checked against rule X", never "complies".

### What makes a house different from the shed

| Subject | Garden shed (done) | House (to build) |
|---|---|---|
| Plan | rectangle, 4 walls | any orthogonal plan, outer and inner walls, rooms, load-bearing inner walls |
| Foundation | piers | **slab on ground** (*platta på mark*, EPS + edge elements, default), crawl space (*krypgrund*) as option |
| Walls | 45 × 95, cladding only | 45 × 170/195 c/c 600 + **service cavity** 45 × 45/70, mineral wool, **vapour barrier** (*ångspärr*), wind barrier, battens 28 × 70 for a **ventilated cavity**, cladding; inside gypsum (+ OSB) |
| Openings | bought shed units | windows and doors from the catalogue with U-value, rough opening + 20 mm, sill and head per manufacturer, fire and escape-window rules (*utrymningsfönster*) |
| Roof | rafter pairs, råspont, shingles | **trusses** (*takstolar*) c/c 1200 with counter-battens/tiles or råspont/sheet metal; ceiling battens (*glespanel*) under the trusses; 400–500 mm loose-fill insulation; eaves ventilation; option: rafters + ridge beam for a vaulted ceiling |
| Physics | none | U-value per build-up, **energy** (*primärenergital*) by BBR 9, moisture (BBR 6:5, ByggaF), airtightness |
| Structure | simple bending | EKS/Eurocode 5 per member, racking, anchors, snow and wind per municipality |
| Drawings | assembly drawings | *bygglov* set (plan, elevations, section, site plan), construction set (wall drawings, truss plan, details), instructions per phase |
| Lists | timber + fixings | + sheets, insulation, membranes, tapes, windows, doors, roofing, concrete, EPS; quantities per building phase |

## 2. Outputs

| Output | Format | Purpose |
|---|---|---|
| **3D model** | viewer (three.js) + GLB | Look around, layers on/off (cladding, insulation, framing), exploded view per wall |
| **Floor plan view** (*planritning*) | in the app + SVG | The plan at ± 1 m: walls with their layers, studs, openings with door swings, rooms with name and area, dimension chains; the view the user draws in (§3) |
| **Plan, elevations, section** | SVG/PDF, A3, 1:50 | *Bygganmälan*/*bygglov* (*planritning, fasadritning, sektionsritning*), with dimensions and levels |
| **Site plan** | SVG/PDF, 1:200–1:500 | Distance to the boundary and existing buildings (*situationsplan*) |
| **Wall drawing per wall** (*väggritning, regelritning*) | SVG/PDF, A3/A4, 1:20 | Stud positions from one corner, openings with king/jack studs and header, plate lengths, sheet layout |
| **Joist and rafter drawing** | SVG/PDF | Floor joists, ceiling joists, rafters/trusses with spacing, bearings, anchors |
| **Detail drawings** | SVG/PDF | Build-up of wall/floor/roof with layers and thicknesses; junctions (base, eaves, window, corner) |
| **Cut list + cutting plan** | table + CSV | Per wall/element: which piece comes out of which board (first-fit-decreasing, from Buildplans) |
| **Sheet layout** | drawing + table | Plasterboard, OSB, wind barrier, roof boarding: sheets per wall, joints on studs, waste |
| **Shopping list (BOM)** | table + CSV, per store | Timber, sheets, insulation, membranes, fasteners, hardware, windows and doors; packs rounded up; indicative prices |
| **Calculations** | Structure tab + report | Loads (snow and wind per municipality, dead loads from the build-ups, imposed loads), then every load-bearing member with its section and each check (value, limit, utilisation, clause); racking, anchors, U-values |
| **Build sequence / instructions** | text + drawings | Foundation → floor → walls (built flat, raised) → roof → weather-tight → finishing (Buildplans instructions) |
| **Checks** | panel in the app | Every deviation with rule and source; never silently reverted |
| **Exchange** | JSON, DXF, IFC (later) | Floor plan to home_electrical_plans; DXF for the engineer |

## 3. User flow

```
1. Project       → building type (friggebod / attefall / garage / …), municipality (→ snow zone, wind speed, terrain),
                   heated or unheated, stores to compare
2. Floor plan    → draw (rectangle template, free) or import: an image or PDF (wall recognition from
                   home_electrical_plans, calibrate the scale), or a project file of home_electrical_plans itself
                   (same floor format); outer walls, inner walls, openings (door/window from the window catalogue),
                   rooms with name and area – in a plan view with dimensions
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
| Editor (`ui/canvas.js`, `edit.js`, `store.js`): modes, snapping, rulers, grid, undo/redo, autosave, share link; wall and corner moves with rooms following (`edit.js`, without DOM) | floor plan editor with modes **Plan**, **Framing** (per wall), **Roof** – ported, not rewritten |
| Import (`import/detect.js`, `rooms.js`, `plan.js`, `ui/importer.js`): an image → walls (with thickness, exterior or not), openings, rooms and scale; PDF via pdf.js and labels via Tesseract (lazy-loaded); click-to-room | **import a floor plan** from a broker drawing, a sketch or a scan, then calibrate and correct it in the editor; for an extension, the existing house |
| Floor format: `floors[] { walls[] {id, a, b, thickness, exterior}, openings[] {wallId, kind, t, width, sill}, rooms[] {poly, type, name} }` (metres) | **the same format** for the plan here, so a plan drawn or imported in one app opens in the other |
| `tools/detect-check.mjs`, `import-example.mjs` | the same recognition test on generated plans, and the example plan |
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
├── settings      building type, municipality → {snow sk, wind vb, terrain}, heated (→ service class), safety class, stores, rule set version
├── site          boundary, existing buildings, north arrow (site plan)
├── buildUps[]    id, kind (outer wall/inner wall/floor/ceiling/roof), layers[] {material, thickness, studs c/c?}
├── building
│   ├── foundation  kind (piers / strip / slab), dimensions, level
│   ├── storeys[]
│   │   ├── walls[]     axis (line), build-up id, height, load-bearing?, junctions (corner, T), alignment (inside/outside/axis)
│   │   ├── openings[]  wall id, offset, window/door (catalogue: module size, type), sill height,
│   │   │               header: auto | solid | glulam (sized by calculation, §8)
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

### Build-ups: insulation, double framing and the service cavity

A build-up is a list of **layers from outside to inside**. A layer is a sheet or membrane, a ventilated cavity, or a
**framed layer** – its own studs (or battens) with insulation between them. A wall can have one, two or three framed
layers; the generator frames each one separately, so these are all the same model:

| Build-up (outside → inside) | Typical use | Insulation | U (approx., verify) |
|---|---|---|---|
| cladding · battens 28 × 70 (ventilated) · wind barrier · **45 × 170** + wool · **vapour barrier** · **45 × 45 service cavity** + wool · gypsum | standard house (Swedish practice) | 170 + 45 | 0.18 |
| … · **45 × 195** + wool · vapour barrier · **45 × 70 service cavity** + wool · gypsum | better standard | 195 + 70 | 0.15 |
| … · **45 × 145** + wool · **45 × 95 crossing (horizontal) frame** + wool · vapour barrier · 45 × 45 service cavity · gypsum | **double framing**, crossed: thermal bridges of the studs broken | 145 + 95 + 45 | 0.13 |
| … · **45 × 120 outer frame** + wool · **gap 50–100** + wool · **45 × 120 inner frame (load-bearing)** + wool · vapour barrier · service cavity · gypsum | **double framing**, two parallel walls (passive/low energy) | 290–340 + 45 | 0.10 |
| cladding · battens · wind barrier · 45 × 95 · OSB/plywood (no insulation) | unheated: garage, shed | – | – |

Rules the generators and checks follow:

1. **One load-bearing layer** per wall carries the roof and sets the openings' headers; the other framed layers
   are non-load-bearing (light studs, battens) and are fixed to it. For parallel double walls the inner one bears
   (inside the vapour barrier the timber stays warm and dry).
2. **Vapour barrier** (*ångspärr*, PE 0.2 mm) between the service cavity and the insulation, within the **warm third**
   of the thermal resistance (practice: at most ⅓ of the insulation on its warm side; checked with the R-values per
   layer – BBR 6:5, ByggaF); laps taped, penetrations sealed. Services run in the **service cavity**
   (*installationsskikt*) only, so the barrier stays unbroken – this is where boxes and conduits from
   home_electrical_plans go (phase 10).
3. **Crossing layers** run perpendicular (horizontal battens over vertical studs) so the thermal bridges do not line up;
   **parallel layers** stagger their studs by half a spacing.
4. **Openings** through a thick wall get a **lining** (*fönsterbox, smyg*) from the window to the inside face; the window
   sits in the insulation plane (position set per window type), the header is in the load-bearing layer only, the other
   layers frame the opening with their own studs and a sill/head piece.
5. **Corners and T-junctions per layer**: the load-bearing layer as in §7.1, the other layers run on past the corner
   (outside) or stop at it (inside), with backing for the gypsum.
6. **Insulation is bought** as batts in the widths that fit c/c 600/450 (565/415 wide) and the thickness of each
   layer, or as loose fill (attic); cut pieces around openings are counted, waste 5–10 %.
7. **U-value** per build-up with the timber fraction of each framed layer (EN ISO 6946, `isolatie.js` in Buildplans as
   start); the energy check (phase 7) uses the wall, roof, floor and window U-values and areas.

The same structure holds for the roof/ceiling (trusses + loose fill + vapour barrier + ceiling battens as service
cavity) and the slab (concrete + EPS layers), so one layer engine does walls, ceilings and floors.

### Glulam (*limträ*) and other engineered members

Solid C24 is the default; **glulam GL30c (*limträ*)** is an option wherever a member carries more than solid timber
can, and the calculation chooses between them (§8) – never a fixed span limit:

| Where | Glulam use | Choice |
|---|---|---|
| Headers over openings | one beam as wide as the stud (90 in a 95 wall, 165 in 170, 190 in 195) instead of 2 × 45 on edge | per opening: auto · solid · glulam ✅ (phase 2) |
| Ridge beam | rafters + ridge beam for a vaulted ceiling (no ties), the beam on posts down to the foundation | roof structure option (phase 4) |
| Floor beams (*bärlina*) | intermediate support under joists instead of a load-bearing inner wall; open plans | per support (phase 2/9) |
| Posts and columns | under a ridge beam or a beam end; with a post base on the slab | with the beam |
| Beams in open plans | replace a load-bearing inner wall; trimmers around a stair opening | per wall (phase 9) |

Glulam sections and lengths are in `catalog/timber_se.yaml` (group `glulam`: standard widths 42–215 mm, heights in
45 mm steps, lengths up to 12 m; strength from EN 14080). Later: I-joists (*lättbalk*) for floors and rafters, LVL
(*fanerträ*, Kerto) for heavily loaded headers – the same rule: a candidate the calculation can choose.

## 7. Generators (the suggestion engine)

Every generator is a pure function `(design, rules, pins) → elements`; then a translator builds the elements with
the builder API ported from Buildplans into parts, fasteners and assemblies, so lists, checks and drawings work at
once.

1. **Junctions.** Corners (three-stud corner or California corner with room for insulation), T-junction (backing
   stud or blocking), end stud against an existing wall.
2. **Studs.** Modular 600 (or 450) c/c from the reference corner, so sheet joints fall on studs; extra studs at
   corners, junctions and openings; a stud that comes too close to another one is dropped (rule with a minimum).
3. **Openings.** King stud + jack studs, header, cripple studs above, sill and cripples below; rough opening =
   window + 20 mm. The header and the number of jack studs come from the calculation (§8): the smallest section
   that passes (solid 2 × 45 on edge before glulam, unless the user chose), with 1–3 jack studs for the bearing.
   ✅ phase 2.
4. **Plates.** Bottom plate (on piers/joists on the floor, on a slab with sill seal + anchor), top plate (double, or
   with a wall plate if roof members can fall between studs), joints over a stud.
5. **Joists.** Joists at 600 (or 400) c/c, size by calculation from span × load, rim joists, trimming for a
   stair or chimney, minimum bearing; a support (beam or wall) when no joist passes.
6. **Roof.** Rafter pairs from Buildplans (two rafters + tie) or rafters on a wall plate and ridge beam; trusses
   (*takstolar*) as an ordered element with only the dimensions for the supplier; a truss anchor on each truss.
   ✅ phase 4: the plan is split into strips along the ridge, each a gable roof; trusses (default) or rafters on a
   glulam ridge beam on posts (rafters, beam and supports by calculation, double studs under the posts).
7. **Racking and anchors.** Plasterboard/OSB as a diaphragm (Gyproc table or EKS method), wind bracing in the roof,
   anchors against uplift and sliding (angle brackets, anchor bolts in the slab), number from the calculation.
8. **Sheets.** Layout per layer: joints on studs, staggered between layers, minimal waste; openings cut out.
9. **Services (link).** From home_electrical_plans: boxes and conduits → holes in studs (Ø ≤ ⅓ of the width, in the
   middle), preferably in the service cavity so the vapour barrier stays intact.

Rules as data in `rules/`: `framing.yaml` (spacing, minimum distances, corner variants), `structure.yaml` (loads,
combinations, timber strength classes, kmod/kdef, deflection limits, candidate sections – no span tables),
`buildups.yaml` (standard build-ups with layers and U-value), `climate.yaml` (snow and
wind values per municipality, from EKS/Boverket), `building_types.yaml` (friggebod/attefall limits).

## 8. Checks and calculations

**Calculate before choosing.** Every member that carries load is sized by calculation, not by a fixed size or a
span table: the generator tries candidate sections from small to large (solid, then glulam) and takes the first
that passes all checks; when none passes it is an error that names the check, and the user's own choice is never
replaced (it gets the error). The loads follow the load path down: roof (snow + dead load) → trusses/rafters →
headers and studs of the load-bearing walls → bottom plate → floor or slab → foundation. Each result shows the
loads, the section and every check in the **Structure** tab.

| Load | Value | Basis |
|---|---|---|
| Snow | s = μ1 · Ce · Ct · sk; sk per municipality, μ1 by roof pitch (0.8 up to 30°) | SS-EN 1991-1-3, EKS tabell C-1 (`rules/climate.yaml`, phase 2) |
| Wind | qp(z) from vb per municipality and terrain type; on walls (studs) and for racking and uplift | SS-EN 1991-1-4, EKS |
| Dead load | from the build-ups (roof covering, insulation, sheets, framing), per m² | product data, `rules/structure.yaml` |
| Imposed load | floors category A 1.5 kN/m² + partitions, attic | SS-EN 1991-1-1, EKS |
| Combinations | 6.10a/6.10b with γd for the safety class; ψ for snow by sk | SS-EN 1990, EKS |
| Timber | kmod by service class (heated: 1, unheated: 2) and load duration, kdef, γM, kh | SS-EN 1995-1-1, EKS |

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

**Calculation core.** A layer `structure/` below the generators (they size members while they build), with loads
(`loads.js`: snow sk·μ1·Ce·Ct ✅, combinations with γd ✅, wind qp(z), self-weight from the model), checks
(`timber.js`: bending, shear, bearing on supports and plates, final deflection with kdef ✅; buckling of studs,
lateral torsional buckling) and sizing (`members.js`: headers ✅, then rafters, joists, studs, beams, posts). Every check returns `{utilisation, formula, input, source}`,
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
| 1 structure | `app/js/structure/` | loads, combinations, timber checks, member sizing, racking, building physics (U, vapour) – below the generators, which size members while they build |
| 2 import | `app/js/import/` | image/PDF, detection, calibration, import from home_electrical_plans |
| 2 generate | `app/js/generate/` | junctions, wall, opening, floor, roof, anchors, sheets; `index.js` runs them in order |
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
| **0 Research and plan** | this plan, `swedish-rules.md` with sources, glossary, first `rules/` and catalogue | ✅ plan; rules file in progress |
| **1 Core (port)** | geometry, catalogue, builder, lists and checks ported from Buildplans; project model; generators for the shed | ✅ the friggebod reference equals Buildplans' `tuinhuis` part for part; `check` green |
| **2 House model** | project model with outer and inner walls (orthogonal), corners and T-junctions, rooms, in the **floor format of home_electrical_plans** (§4); a **floor plan view** in the app (walls with their layers, studs, openings, door swings, rooms, dimensions); **loads and member sizing by calculation** (§8: snow per municipality, dead loads from the build-ups; headers ✅ with glulam ✅, then rafters, joists, studs, beams); **build-ups with several framed layers** (main frame + service cavity, double framing crossed or parallel, §6) with insulation, vapour barrier and window linings; **joints in long members** (plates spliced over a stud, rim beams over a support, staggered board and sheet joints on studs/rafters – a house wall is 10–15 m, stock timber ≤ 5.4 m); **intermediate supports** (a joist span over ± 4 m needs a beam – solid or glulam by calculation – or a load-bearing inner wall; on a slab the floor needs none); build-up library (heated walls, floors, ceilings); slab on ground; openings from a window/door catalogue; the **reference house** (1 storey, ± 120 m²) as a template | ✅ (studs, wind and the municipality table of sk follow in phase 6) the reference house generates its slab, all wall frames with service cavity and sheet layout without errors, in the standard build-up and in a double-framed one; every load-bearing member shows its calculation |
| **3 Floor plan: draw and import** | the editor of home_electrical_plans ported (canvas, `edit.js`, store with undo, snapping, rulers): draw and drag walls and openings, inner walls, rooms; **import** an image or PDF (`detect.js`: walls, openings, rooms, scale; calibrate and correct) and a home_electrical_plans project; 3D next to it | ✅ (an SVG editor in the tab Edit plan, undo/redo; room names by OCR added in phase 11) the reference house can be drawn from scratch and imported from an image of its plan; `detect` finds the generated plans back |
| **4 Roof** | trusses c/c 1200 (order dimensions for the supplier), gable and hip ends later, ceiling battens, attic insulation and ventilation; rafters + ridge beam (glulam, on posts) as option, sized by calculation | ✅ (gable roofs per strip along the ridge – an L gives a stepped gable; hips and valleys later) the reference house has a complete roof with BOM |
| **5 Editing with pins** | Framing mode: add/move/remove a stud, change a section, add a noggin; pins survive a new run; messages for a broken rule (a pinned section that fails the calculation is an error, never replaced) | ✅ (`npm run pins`; framing mode in the tab Wall drawings, header sections pinned per opening) 300 generated houses with random pins: nothing lost |
| **6 Structure** | wind per municipality, buckling of studs under roof + wind, racking (diaphragms), anchors against uplift and sliding, the calculation report for the engineer (member sizing itself is in phase 2) | ✅ `npm run calc-check`: snow (EN 1991-1-3 table 5.2), qp(z) against figure 4.2 of EN 1991-1-4, combinations, a beam and a stud by hand (published worked examples still to add); the reference house passes in all 26 municipalities of `rules/climate.yaml` × terrain 0–IV in every heated build-up; generated houses that fail are rejected with the remedy (more studs under a post, OSB or more bracing walls) |
| **7 Building physics and energy** | U-values with timber fraction, thermal bridges (ψ), energy balance and *primärenergital* by BBR 9 (simple monthly method), moisture and airtightness checks | ✅ `physics/` (EN ISO 6946 combined method with the timber fraction of the generated framing, EN ISO 13370, EN ISO 13788 Glaser, EN ISO 13790 monthly method), `rules/physics.yaml`; the reference house meets BBR 9:2 in all four heated build-ups (EP 82–87 kWh/m² ≤ 95, Um 0.18–0.20 ≤ 0.30, exhaust air heat pump); a house that misses it gets a warning with how far off it is; `calc-check` covers U, slab, psat, Glaser and the monthly method by hand |
| **8 Drawings and documents** | *bygglov* set (plan, elevations, section, site plan 1:400), construction set (wall drawings, truss plan, slab plan, details), instructions per building phase, DXF | ✅ `output/sheets.js`: A-01 plan 1:100, A-02 four elevations, A-03 section 1:50 (cut through the windows, levels, build-up notes), A-04 site plan 1:200–1:500 with the distances to the boundary, K-01 roof framing plan, D-01 build-ups 1:5/1:10, K-xx wall drawings 1:50, G-01 build sequence; print to PDF from one HTML (A3 landscape, true scale); DXF R12 of the plan; `npm run sheets` checks every house variant in Chromium (nothing outside its view or the border). Not yet: a slab plan with the edge elements and the anchor bolts, junction details (base, eaves, window), a plot editor |
| **9 Variants** | 1½ and 2 storeys (floor joists, stairs opening), crawl space, garage, extension against an existing wall, attefallshus | ✅ ([variants.md](variants.md)) every type is a template without errors or warnings and a case in `check`, `sheets` and `ui`: crawl space (block wall, glulam beams on piers, joists by calculation, EN ISO 13370 9.3), attefallshus, garage (unheated, sectional door), extension (`existing` wall); two storeys and 1½ (intermediate floor sized by calculation, carrying walls made load-bearing, stairs opening with växlar in joist hangers by BBR 8:232, posts of the ridge beam carried down on squash blocks, raked interior walls and gable windows under a sloping ceiling, racking and energy per storey, plans per storey). Not yet: a smaller or overhanging upper storey, dormers, a beam in the floor instead of a wall, sound by calculation; the gallery is phase 11 |
| **10 Links** | export/import with home_electrical_plans beyond the floor plan (walls ↔ conduits, holes in studs and the service cavity) | ✅ ([electrical.md](electrical.md)) the points of an electrical plan come in on their walls and go back unchanged (`check`: 61 points of the reference house in every heated build-up); each wall box is checked against the framing (stud, batten, opening, vapour barrier) with the nearest free place as a warning, never moved; conduits from above get their holes and notches in the wall drawings. Not yet: points of an upper storey, horizontal runs through studs |
| **11 Translations and finishing** | UI in English, Swedish and Dutch; gallery; landing page | ✅ `i18n` and `ui` green in all three languages: translations (`app/i18n/sv.json`, `nl.json`, `npm run i18n`; check messages, catalogue names and drawings stay English for now) · room names read by OCR on import (`nameRooms`; `ui` imports a plan with names and gets all five back); the landing page `index.html` with a gallery of the templates (`npm run gallery` makes the pictures, `?template=` opens one) |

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

1. **Language: English** for code, identifiers, docs and commits (2026-12-18). UI English by default, Swedish and
   Dutch as translations. Swedish trade terms stay Swedish where a buyer needs them, with the English term next to
   them once (as in home_electrical_plans).
2. **Target: a real house** (2026-12-18). The detached house is the product; the garden shed only proves the port.
3. **Sharing with Buildplans**: port and translate, with provenance (§4).
4. **Reference house**: one storey, ± 12 × 10 m, slab on ground, trusses, gable roof 27°, heated – details in
   [`docs/reference-house.md`](reference-house.md) ✅.
5. **Trusses**: order dimensions for the supplier; own calculation only for traditional rafters.
6. **License**: all rights reserved, personal non-commercial use of the published app allowed (`LICENSE`, as the
   other two repos).
7. **Glulam and calculation** (2026-12-18): glulam (*limträ*) is an option for every heavily loaded member; whether a
   member is solid or glulam, and how big, follows from the loads (snow per municipality, dead loads, the load
   path) and the Eurocode checks – no fixed span limits.
8. **Floor plan like home_electrical_plans** (2026-12-18): the same floor format, editor and image/PDF import,
   ported; the floor plan editor moves forward to phase 3 (before the roof).
