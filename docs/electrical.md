# Links with home_electrical_plans (phase 10)

[home_electrical_plans](https://github.com/bvweerd/home_electrical_plans) plans the electrical installation of a
house: points (outlets, switches, ceiling points, data), circuits and conduit runs. This app and that one share the
floor format of its `docs/plan.md` §4 (walls as centre lines in metres, y down). Both directions go through
`app/js/import/electrical.js`, pure functions without the DOM.

## There: Export for electrical plans

`toElectricalProject(project)` writes a home_electrical_plans project with one floor: the walls as centre lines with
the thickness of their build-up, the openings, the rooms, and the points the house carries
(`building.electrical.points`) at the place they were drawn. Open it there with *Open*; its suggestion engine places
the points on these walls.

## Back: Open an electrical project

*Open* takes a home_electrical_plans project: its first floor becomes the plan (`fromFloor`), and its points come
along (`pointsOf`):

- a **wall point** gets its wall (the one it was drawn on, else the nearest within 400 mm), its place along it
  (`u`, mm from the start), its distance from the wall line (`n`), the height of the centre of its box (`z`) and the
  side it faces (`face`);
- a **ceiling point** (types `ceiling`, `ap`, `smoke`, or a point without a height) keeps its x and y;
- every other field (type, room, rule, circuit, pinned, …) is kept as it is (`data`), so a project goes there and
  back without loss. `npm run check` opens a project made by home_electrical_plans for the reference house
  (`tools/fixtures/reference-house-electrical.json`) in every heated build-up and checks that all 61 points come
  back unchanged.

## In the framing

`generate/house/electrical.js`, rules `framing.house.electrical` (practice, `verify: true`):

| What | How |
|---|---|
| Box (*apparatdosa*) Ø 68, 45 deep | in the innermost framed layer on its side of the wall: the service cavity (*installationsskikt*) of an exterior wall, the frame of an interior wall |
| Box against the framing | it may not hit a stud, batten, noggin or plate (5 mm clear): a **warning** with the nearest free place along the wall – the point is not moved; move it in the electrical plan or pin the stud |
| Box in an opening | an **error** |
| Exterior wall without a service cavity (heated) | the box goes through the vapour barrier: a **warning** – airtight boxes (*lufttäta apparatdosor*) and sealed conduits (BBR 6:255) |
| Point on the outside of an exterior wall | on a mounting block in the cladding, conduit sealed through the wall (info) |
| Conduit | from above, the usual way in a Swedish timber house (*förtrådat rör* 16 mm from the attic or the floor above): a hole Ø 20 in every member it crosses, a notch where the hole would take more than a third of the width; a box under an opening is fed from the side (info) |
| Ceiling points | counted; airtight ceiling boxes where they pass the vapour barrier of the ceiling (info) |

The result is `model.electrical = { boxes, holes }`: red squares (boxes) and circles or squares (holes, notches) in
the wall drawings and the floor plan, and a step *Electrical rough-in* in the build sequence. The boxes and the
conduits are the electrician's, in the shopping list of home_electrical_plans, not in this one.

## Not yet

- Points of an upper storey (only the first floor of an electrical project is read; `storey` on a point is used
  when it is set).
- Horizontal runs through the studs (the runs of home_electrical_plans are computed there, not stored); ceiling
  boxes against the ceiling battens.
- Changing the points here: the electrical plan is where they are edited.
