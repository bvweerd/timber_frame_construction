# Links with home_electrical_plans (phase 10)

[home_electrical_plans](https://github.com/bvweerd/home_electrical_plans) plans the electrical installation of a
house: points (outlets, switches, ceiling points, data), circuits and conduit runs. This app and that one share the
floor format of its `docs/plan.md` §4 (walls as centre lines in metres, y down). Both directions go through
`app/js/import/electrical.js`, pure functions without the DOM.

## There: Export for electrical plans

`toElectricalProject(project)` writes a home_electrical_plans project with one floor per storey (level 0 the ground
storey, level 1 the upper storey): the walls as centre lines with the thickness of their build-up, the openings, the
rooms, and the points of that storey (`building.electrical.points`, `storey`) at the place they were drawn. Open it there with *Open a file*; its suggestion engine places
the points on these walls.

### The connections of the installations

What this app places and needs electricity goes along as a point (`generate/house/consumers.js`, result
`layout.services.power`; `withInstallations`): the heat source, the ventilation unit or exhaust fan, the cooker hood, the
manifold of the floor heating, towel radiators with an element, electric radiators and the heater of a sauna (circuit `Sauna`).

- Each is a *fixed connection* (`tf-…`, pinned) on a wall of its room, clear of openings and timber when there is such a
  place within 600 mm. Electric radiators are together on groups of at most 2000 W (`Heating 1`, …).
- `load` holds the watts (`rules/services.yaml` `electricity`, `verify: true`); home_electrical_plans counts it before the
  rated power of the appliance (from its commit `7557f29`), and knows `ftx`, `radiator` and `towel_radiator`.
- An air/water heat pump: that app places the outdoor unit itself (`settings.heatPump`); with another heat source none.
- The shower, bathtub, WC, basin, machines, sink and hob go along as fixtures, so its bathroom zones and appliances are
  where the pipes and the hood are. With the ventilation of this app its setting `ventilation: central` leaves out the
  extract fan it would put in every wet room.
- Opened here again, a point stays where the electrical plan put it (`data.from`), until its appliance moves here; one
  whose appliance is gone is left out.
- What only the electrical plan knows (its settings, panels, removed suggestions, own fixtures, circuit choices, details,
  test protocol and other buildings) is kept with the project under `building.electrical.data` when it is opened here,
  and given back by the export. It is not shown or edited here; its routes are made again there from the points.

## Back: Open an electrical project

*Open a file* takes a home_electrical_plans project (`fromProject`): the floors of its main building by level, the lowest
becomes the plan of the ground storey, the next one the upper storey (`building.storeys[0]`, walls 2400 high; change
it under *Storeys*). A wall id of the upper floor that is used downstairs gets a new one as `addStorey` gives it
(`south` → `south2`); openings are numbered on, rooms keep their id. An upper floor without exterior walls of its own gets those
of the ground storey. A third floor is left out with a message. The floor format has no stairs opening and no
build-up per wall; this app adds them as extra fields (`timberStairs` on the upper floor, `buildUp` on an interior wall),
which home_electrical_plans keeps. In a plan drawn there both are missing: add them after opening. The points
of each floor come along (`pointsOf`) with their storey (`storey: 1` upstairs):

- a **wall point** gets its wall (the one it was drawn on, else the nearest within 400 mm), its place along it
  (`u`, mm from the start), its distance from the wall line (`n`), the height of the centre of its box (`z`) and the
  side it faces (`face`);
- a **ceiling point** (types `ceiling`, `ap`, `smoke`, or a point without a height) keeps its x and y;
- every other field (type, room, rule, circuit, pinned, …) is kept as it is (`data`), so a project goes there and
  back without loss. `npm run check` opens a project made by home_electrical_plans for the reference house
  (`tools/fixtures/reference-house-electrical.json`) in every heated build-up and checks that all 61 points come
  back unchanged. It also opens `tools/fixtures/two-storey-electrical.json` (made by home_electrical_plans for the
  two-storey template, 52 + 53 points): every point on its storey, boxes in the walls of the upper storey, ceiling
  boxes between the battens of both storeys, the points back on their own floor.

## In the framing

`generate/house/electrical.js`, rules `framing.house.electrical` (practice, `verify: true`):

| What | How |
|---|---|
| Box (*apparatdosa*) Ø 68, 45 deep | in the innermost framed layer on its side of the wall: the service cavity (*installationsskikt*) of an exterior wall, the frame of an interior wall |
| Box against the framing | it may not hit a stud, batten, noggin or plate (5 mm clear): a **warning** with the nearest free place along the wall – the point is not moved; move it in the electrical plan or pin the stud |
| Box in an opening | an **error** |
| Exterior wall without a service cavity (heated) | the box goes through the vapour barrier: a **warning** – airtight boxes (*lufttäta apparatdosor*) and sealed conduits |
| Point on the outside of an exterior wall | on a mounting block in the cladding, conduit sealed through the wall (info) |
| Storey | a point is checked in the walls of its own storey (`storey`), the conduit drops from the floor above or the attic |
| Conduit | from above, the usual way in a Swedish timber house (*förtrådat rör* 16 mm from the attic or the floor above): a hole Ø 20 in every member it crosses, **in the middle of the depth of the member**, a notch where the hole would take more than a third of that depth (TräGuiden allows h/2 in a joist; a stud in compression: h/3, practice) |
| Box under an opening | fed sideways: a **horizontal run** at the height of the box (half a box higher or lower where that height runs along a sill or a horizontal batten) to the first stud bay beside the opening from which the drop is clear, on the side with the shorter run (at most 1.5 m); a hole in every stud it crosses – none between the horizontal battens of a service cavity. No such bay: info, the electrician routes it |
| Ceiling box (*takdosa*) Ø 75, 40 deep | between the ceiling battens (*glespanel* 28 × 70 c/c 300) of its storey: across the joists of the floor above or the bottom chords of the trusses, the first batten against the inside of the exterior wall. Screwed to the side of a batten (within 10 mm) or to a **bridge** of batten between two (in the shopping list); a box that hits a batten is a **warning** with the nearest free place against its side – not moved. Outside the plan or in the stairs opening: a warning. Under the cold attic it is deeper than the battens: airtight ceiling box (info). Under a **sloping ceiling** (rafters on a ridge beam or on the floor, attic trusses) the battens lie across the rafters, c/c 300 *along the slope* from the inside of the eaves wall (a plan distance of 300 × cos pitch), under collar ties across the flat strip from its edge; the box is checked the same way, its height rises with the slope (`slope: true`). Under the ceiling of a dormer: not checked (info) |

The result is `model.electrical = { boxes, holes, ceiling }`: red squares (boxes) and circles or squares (holes,
notches; `run`: vertical or horizontal) in the wall drawings and the floor plan, the ceiling boxes as
crossed circles in the floor plan (filled where one hits a batten, the nearest free place dashed; `fix`:
batten, bridge, sloping; `batten`: where the nearest batten lies), and a step *Electrical rough-in* in the build
sequence. The boxes and the
conduits are the electrician's, in the shopping list of home_electrical_plans, not in this one.

The sloping ceiling has no batten plan of its own (the ceiling batten plan shows the flat ceilings). The points are
edited in the electrical plan, not here ([known-limits.md](known-limits.md#services-and-finishes)).

Sources of the new rules (`rules/framing.yaml` `electrical`, `verify: true`): TräGuiden *håltagning i bjälkar* (as
quoted on [Byggahus.se](https://www.byggahus.se/forum/threads/regelverk-for-urtag-haltagning-i-barande-konstruktioner.356432/),
read 2026-12-22); ceiling boxes on glespanel: [Byggahus.se, *eldosor i tak*](https://www.byggahus.se/forum/threads/eldosor-i-tak.400818/)
(read 2026-12-22), the box from the catalogue of home_electrical_plans (ELKO takdosa 14 kg 40 mm, Bauhaus, seen
2026-12-14).

## Conduits

`generate/house/conduits.js`: from the consumer unit (the main panel kept with the electrical plan, else the
meter cupboard, else the technical room) up into the ceiling of each storey and room by room from box to box, nearest first; the legs along
the joists in a joist bay, across them in the layer of the ceiling battens, so no joist is drilled. Drawn on the
ceiling batten plan, counted as pre-wired conduit 16 mm with a loop at each box and 10 % waste, with the wall and
ceiling boxes. A proposal for the amounts: the circuits are the electrical plan's (`verify` prices).
