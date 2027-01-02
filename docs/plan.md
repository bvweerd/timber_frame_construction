# Plan: online design tool for timber frame construction (Sweden)

Phases 1–11 are done; what is missing or next is in [open-work.md](open-work.md), what is left out on purpose in
[known-limits.md](known-limits.md). How it is built:
[architecture.md](architecture.md); the buildings beyond the reference house: [variants.md](variants.md). Basis:
[Buildplans](https://github.com/bvweerd/Buildplans) (parametric timber model, cutting plan, drawings, checks) and
[home_electrical_plans](https://github.com/bvweerd/home_electrical_plans) (floor plan editor, import, suggestions
with *pinned* edits, rules as data).

## 1. Goal and scope

A browser app in which you design a **detached house** (*villa, enbostadshus*) in timber frame construction
(*träregelstomme*) the way a Swedish builder builds it: draw or import the floor plan, choose wall, floor and roof
build-ups, and the app proposes the whole structure – slab or crawl space, wall frames with insulation and vapour
barrier, trusses or rafters, the intermediate floor and the stair – which you can change everywhere. Out come the
drawings for the *bygglov* and the site, wall drawings, cut lists, a priced shopping list, a build sequence and
checks of strength, stability, energy and moisture.

**For** self-builders (*självbyggare*), small builders and anyone who wants a prepared design before hiring a
*konstruktör*, a *kontrollansvarig* and a builder. **Buildings**: one storey (the reference house), 1½ and two
storeys, crawl space, unheated basement (*källare*), annex, garage, extension; the garden shed only proves the port of Buildplans. **Not**:
more than two storeys, CLT, steel or concrete frames, heated basements, a supplier's prefab system. **The engineer, the
*kontrollansvarig* and the municipality decide**: every output is a planning basis, "checked against rule X", never
"complies".

## 2. Outputs

| Output | Where |
|---|---|
| 3D model with layers on/off | tab 3D (three.js) |
| Floor plan per storey (walls with their layers, studs, openings, rooms, stairs, dimensions) | editor and A-01 |
| *Bygglov* set: plans, four elevations, section, site plan, roof plan, ground section; a document with checklists, areas, draft *kontrollplan* | A-01…A-06, A3, true scale, in Swedish |
| Construction set: roof and floor framing, build-ups, wall drawings, stair | K-01…, D-01, K-xx |
| Build sequence | G-01 |
| Cut list, cutting plan, shopping list, costs, each as CSV; own prices and own boards | tabs Parts, Cutting plan, Shopping list |
| Calculations: loads, every member with its checks, racking, anchors, U, energy | tabs Structure and Energy, the calculation report |
| Checks with rule and source; never silently reverted | tab Checks |
| Exchange: project JSON and share link, DXF of the plan, the 3D model as IFC4, the floor format of home_electrical_plans | header buttons, tab Drawing set |

**User flow**: project (type, municipality → snow and wind, heated or not) → floor plan (draw, or import an image,
PDF or electrical project) → build-ups → roof and foundation → the generators propose → edit (pins survive every
run) → checks → drawings and lists; save or share.

## 3. Rules and sources

| Subject | Source | Use |
|---|---|---|
| Law and permits | PBL (2010:900), PBF, Boverket | limits per building type (`rules/building_types.yaml`) |
| Building rules | **BFS 2024:7–12 and 2026:9** (they replaced BBR; BBR 9 can still be chosen for applications before 2027-10-01) | U-values, energy (2026:9), moisture (2024:8), stairs (2024:9), railings, fire distances |
| Structure | **BFS 2024:6** (replaced EKS) / Eurocode 0, 1, 5 with Swedish parameters | loads per municipality, C14/C24/GL30c, kmod, service class |
| Workmanship | **AMA Hus**, Svenskt Trä, Gyproc, Isover/Paroc | c/c 600, sections, service cavity, sheet joints on studs |
| Moisture | BFS 2024:8, **ByggaF** | vapour barrier in the warm third, ventilated cavity, wind barrier |
| Windows and doors | Hus AMA, Nordiska Fönster | frame 20 mm smaller than the opening, blocks, sealing |

Every value in `rules/` and `catalog/` has a source and a date; a rule from practice says so; an unchecked value is
`verify: true` and shows as an assumption.

## 4. Data model

The **project** is what the user edits, saved and shared as JSON (`core/project.js`, `normalise` brings an old
document to the current version); the **model** is derived on every run and never saved. A manual change of the
framing is a **pin** in the project, applied on every run ([architecture.md](architecture.md#pins-phase-5)).

```
project (JSON, version)
├── settings    building type, safety class, fastener material
├── site        snow sk, wind vb, terrain, municipality, heating, ventilation, q50, north, plot
├── heated      → service class 1 or 2
├── building    wallHeight, buildUps {exterior, interior}, foundation {kind}, roof {shape, pitch, overhang,
│               covering, ridge, structure, …}, stairs (kind), electrical (points)
│   ├── walls[]     {id, a, b, exterior, buildUp?, loadBearing?, existing?}  (mm; exterior: the outside face)
│   ├── openings[]  {id, wall, kind, centre, width, height, sill, header: auto | solid | glulam | a section}
│   ├── rooms[]     {id, name, type, poly}
│   └── storeys[]   the upper storey: wallHeight, walls, openings, rooms, stairs {x0, y0, x1, y1, top, shape, turn, landing}
└── pins[]      {id, kind: stud.remove | stud.move | stud.add | noggin, wall, layer, u, …}
```

The plan converts both ways to the floor format of home_electrical_plans (`import/electrical.js`). **Wall = line +
build-up**: thickness comes from the layers; corners and T-junctions are derived, so a change in the plan updates
the framing.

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
   layer – BFS 2024:8, ByggaF); laps taped, penetrations sealed. Services run in the **service cavity**
   (*installationsskikt*) only, so the barrier stays unbroken – this is where boxes and conduits from
   home_electrical_plans go ([electrical.md](electrical.md)).
3. **Crossing layers** run perpendicular (horizontal battens over vertical studs) so the thermal bridges do not line up;
   **parallel layers** stagger their studs by half a spacing.
4. **Openings** through a thick wall get a **lining** (*fönsterbox, smyg*) from the window to the inside face; the window
   sits in the insulation plane (position set per window type), the header is in the load-bearing layer only, the other
   layers frame the opening with their own studs and a sill/head piece.
5. **Corners and T-junctions per layer**: the load-bearing layer as in §5, the other layers run on past the corner
   (outside) or stop at it (inside), with backing for the gypsum.
6. **Insulation is bought** as batts in the widths that fit c/c 600/450 (565/415 wide) and the thickness of each
   layer, or as loose fill (attic); cut pieces around openings are counted, waste 5–10 %.
7. **U-value** per build-up with the timber fraction of each framed layer (EN ISO 6946 combined method); the energy check
   uses the wall, roof, floor and window U-values and areas.

The same structure holds for the roof/ceiling (trusses + loose fill + vapour barrier + ceiling battens as service
cavity) and the slab (concrete + EPS layers), so one layer engine does walls, ceilings and floors.

### Glulam (*limträ*) and the calculation

Solid C24 is the default; glulam GL30c is a candidate wherever a member carries more than solid timber can, and the
calculation chooses (§6) – never a fixed span limit: headers (one beam as wide as the stud), the ridge beam and its
posts, floor beams under joists, trimmers around a stair opening, stair stringers. Sections and lengths in
`catalog/timber_se.yaml` (group `glulam`, EN 14080). I-joists (*lättbalk*) were dropped (2026-12-21): a factory
product, not built on site.

## 5. Generators

Every generator is a function of the project, the rules and the pins; it builds with the builder ported from
Buildplans, so lists, checks and drawings follow at once. In order: plan and junctions (three-stud or California
corners, backing at T-junctions) → loads → the intermediate floor and the stair → openings (king and jack studs,
header by calculation tight under the top plate, a flat head at the opening, cripples; rough opening = unit + 20 mm) → wall frames per framed layer (studs c/c 600 from the
reference corner so sheet joints land on studs, plates spliced over a stud) → slab or crawl space → roof (strips
along the ridge: trusses ordered by span, rafters on a ridge beam, rafters with the floor as tie, site-built W
trusses, purlins) → sheets, insulation, membranes, cladding → stability (racking, anchors) → physics → electrical
points. Rules as data: `framing.yaml`, `structure.yaml`, `buildups.yaml`, `climate.yaml`, `physics.yaml`,
`building_types.yaml`.

## 6. Checks and calculations

**Calculate before choosing.** Every load-bearing member is sized by calculation: candidate sections from small to
large (solid, then glulam), the first that passes every check; when none passes, an error names the check. The
user's own choice is never replaced (it gets the error). The loads follow the load path roof → rafters/trusses →
headers and studs → plates → floor or slab → foundation; each result shows its loads, section and checks in the
Structure tab and the report (`{utilisation, formula, input, source}`).

| Load | Value | Basis |
|---|---|---|
| Snow | s = μ1 · Ce · Ct · sk; sk per municipality, μ1 by roof pitch (0.8 up to 30°) | SS-EN 1991-1-3, BFS 2024:6 figur 4:2 (`rules/climate.yaml`) |
| Wind | qp(z) from vb per municipality and terrain type; on walls (studs) and for racking and uplift | SS-EN 1991-1-4, BFS 2024:6 |
| Dead load | from the build-ups (roof covering, insulation, sheets, framing), per m² | product data, `rules/structure.yaml` |
| Imposed load | floors category A 1.5 kN/m² + partitions, attic | SS-EN 1991-1-1, BFS 2024:6 |
| Combinations | 6.10a/6.10b with γd for the safety class; ψ for snow by sk | SS-EN 1990, BFS 2024:6 |
| Timber | kmod by service class (heated: 1, unheated: 2) and load duration, kdef, γM, kh | SS-EN 1995-1-1, BFS 2024:6 |

| Check | What | Basis |
|---|---|---|
| Studs | buckling + compression under roof/snow load and wind on the wall (combined), per wall the worst stud | SS-EN 1995-1-1 § 6.3, BFS 2024:6 |
| Headers, joists, beams | bending, shear, bearing, deflection (L/300 floor, L/200 roof), floor vibration (8 Hz) | SS-EN 1995-1-1, BFS 2024:6 |
| Roof | rafters, ridge beam and posts, tie and its connection, purlins, site trusses (members and gussets) | EN 1995-1-1 |
| Stability | horizontal wind load → diaphragms → anchors; enough bracing length per direction | BFS 2024:6, Gyproc |
| Anchors | uplift and sliding per corner/wall against self-weight | SS-EN 1991-1-4 |
| Bearing | compression perpendicular to grain on the bottom plate (kc,90) under heavily loaded studs | SS-EN 1995-1-1 § 6.1.5 |
| U-value | per build-up with the timber fraction of the generated framing, windows and doors; vs. the energy rules for the type | BFS 2026:9 / EN ISO 6946 |
| Moisture | vapour barrier on the warm side and within ⅓; cavity ventilated; no vapour-tight layer outside | BFS 2024:8, ByggaF |
| Fire | distance to the boundary (4.5 m); the 8 m to other buildings, from the distance the user enters | PBL, BFS 2024:7 |
| Building type | outbuilding, annex, extension without a permit (rules since 1 December 2025): area, ridge height, distance to the boundary; otherwise "bygglov needed" | PBL, Boverket |
| Geometry | collisions, every part fixed, screws/nails in timber, sheet joint on a stud | Buildplans `controle.js` |
| Stairs | rise, going, step rule, free width, headroom, landing; stringers, treads and landing joists by EN 1995 | BFS 2024:9, Boverket, EN 1991-1-1 |
| Catalogue | only materials you can buy; a missing item is an error | both repos |

`npm run calc-check` holds the calculation cores against the standards and hand calculations.

## 7. Phases

| Phase | Content |
|---|---|
| 0 Plan | this plan, rules and catalogue with sources, glossary |
| 1 Core | geometry, catalogue, builder, lists and checks ported; the garden shed equals Buildplans' `tuinhuis` ([provenance.md](provenance.md)) |
| 2 House model | walls, junctions, rooms; build-ups with several framed layers; slab; openings with headers by calculation; the [reference house](reference-house.md) |
| 3 Floor plan | editor ported from home_electrical_plans; import of an image, PDF or electrical project |
| 4 Roof | strips along the ridge; trusses or rafters on a limträ ridge beam, by calculation |
| 5 Pins | framing mode: studs, noggins, header sections pinned; `npm run pins` |
| 6 Structure | wind, studs, racking, anchors, the calculation report |
| 7 Physics | U with the real timber fraction, thermal bridges, energy, moisture |
| 8 Drawings | the A3 set, DXF ([architecture.md](architecture.md#drawings-phase-8)) |
| 9 Variants | crawl space, annex, garage, extension, 1½ and two storeys, stairs ([variants.md](variants.md)) |
| 10 Links | electrical points on their walls, holes in the framing ([electrical.md](electrical.md)) |
| 11 Finishing | UI in Swedish and Dutch, room names by OCR, landing page with a gallery |
| After 11 | load-bearing interior walls, self-built roofs (tie, site trusses, purlins), the stair built on site with a quarter landing; next: [open-work.md](open-work.md) |

## 8. Risks

| Risk | Approach |
|---|---|
| Users take the output as an approved structural design | "Design basis" everywhere; calculation report with formulas and input for the engineer; never "complies" |
| Regulations change | Rules as data with version and date; rule set version in the project |
| Standards are paid (Boverket's rules are free, SS-EN and AMA are not) | Free sources first (Boverket, Svenskt Trä, manufacturers' handbooks); uncertain values `verify: true` |
| Arbitrary floor plans make the generator complicated | Rectangle and orthogonal walls first; sloping walls only once the rest is stable |
| Ported code drifts from Buildplans | Provenance per file; the reference test; later a shared core |
| Prices and assortment change | Catalogue with source and date per price; "indicative" |
| Browser performance for a whole building (thousands of parts) | Spatial index for collisions, instanced rendering in three.js, checks cached per wall |

## 9. Decisions

1. **English** for code, docs and commits; UI English with Swedish and Dutch; Swedish trade terms kept (2026-12-18).
2. **A real house** is the product; the shed only proves the port (2026-12-18).
3. **Port, don't share**: Buildplans' code is rewritten in English with the same behaviour, recorded in
   [provenance.md](provenance.md) and proved by `npm run reference`.
4. **Reference house**: one storey, ± 12 × 10 m, slab, trusses, 27°, heated ([reference-house.md](reference-house.md)).
5. **Trusses** are ordered by their dimensions; own calculation for rafters, ridge beams, purlins and site trusses.
6. **License**: all rights reserved, personal non-commercial use of the app allowed (`LICENSE`).
7. **Glulam by calculation**, never by a fixed span (2026-12-18).
8. **Floor plan like home_electrical_plans**: same format, editor and import (2026-12-18).
9. **Stairs as the former BBR asked** (2026-12-21): going ≥ 250, rise 170–200; no steeper stair as an option. Built on site with
   housed treads in limträ stringers by default, cut stringers on stud walls as a choice; no tie rods.
