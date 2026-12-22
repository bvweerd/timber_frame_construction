# Open work

What is missing or next, most important first: the one list of it (the docs of each area link here). Phases 1–11
of [plan.md](plan.md) are done. When an item is done, remove it here and describe it in the docs of its area.

## 1. Self-built roof structures as strong as trusses

Status (2026-12-21): trusses, rafters on a limträ ridge beam, **rafters with the floor as tie** for a 1½ house on a
rectangular plan (option 1, [variants.md](variants.md#rafters-with-the-floor-as-tie-sparrtak)), **site-built W
trusses with plywood gussets** (option 2, [variants.md](variants.md#site-built-trusses-egenbyggda-takstolar)) and
**purlins** under a ridge-beam roof (option 3, [variants.md](variants.md#purlins-åsar)). A truss is strong
because it is a closed triangle; the options below close the triangle, or shorten the span, on site. Each becomes a
choice under Roof structure, sized by calculation, with its connections, drawings and a build step.

1. **Rafters with a tie – what is left** (collar ties are done): the ceiling joists of a full upper storey or of a
   one-storey house as the tie; a collar tie on the ridge-beam roof;
   plans with more than one roof strip; a roof window, a gable dormer (*sadelkupa*) or a dormer set back from the
   facade (the front dormer is done).
2. **Site-built trusses – what is left**: an attic truss (*vindsstol*) with a room in the roof, a raised heel for
   more insulation at the eaves, spans that need more panels (a double W), a truss on an interior support.
3. **Purlins – what is left**: a support for a post on an upper storey with no wall under it other than a wall (a
   column to the slab or a beam in the floor; today the error says where a wall would carry it); purlins of solid
   timber; purlins on a plan with more than one roof strip where a strip ends without a gable wall; a purlin
   carried by a wall along it (*mellanvägg* under the purlin).

I-joists (*lättbalk*) as rafters were dropped (2026-12-21): a factory product, not something to build on site.

## 2. Structure and variants

- A smaller or overhanging upper storey, a third storey, hip and valley roofs, a lean-to roof against an
  existing building.
- A beam in the intermediate floor instead of a wall (glulam by calculation); sound insulation by calculation
  (R'w, L'n,w).
- A load-bearing wall along the joists of a crawl space (a doubled joist; today a warning); a reinforced ground
  beam or EPS S200 when the narrowest strip of the rules does not pass (today an error).

## 3. Drawings

- **Stairs**: straight or with a quarter landing, built on site (docs/variants.md, Stairs). Not yet: a winding
  stair, a half landing, a quarter landing with cut stringers, risers (a closed stair), a stair along the joists that
  changes the trimming, the headroom under a sloping ceiling upstairs, checking a door swing against the flight.
- **Stair against a load-bearing wall**: today the opening keeps ≥ 300 mm from the wall that carries the joists (room
  for the header and the tail joists), so the stair stands free of the wall. A builder would put the edge of the
  opening on the wall (the joists end on it, no header there) and fix the stringer to the wall.
- Junction details (base, eaves, window, the heel of a rafter pair at 1:10); a plot editor for the site plan; a
  section through a thickening of the slab. The rafter pair is drawn at 1:50 (8 m span); a 1:20 detail of the heel
  and the ridge is still missing.
- **Room checks** (`rooms.js`): halls, door passages and the accessible bathroom on the entrance storey are checked
  (BFS 2024:12, docs/variants.md, Rooms). **Templates to change** (core/project.js; listed in `PENDING` in
  `tools/check.mjs`, printed as a note until fixed): the attefallshus shower room is 1.27 m deep inside the walls
  (accessible 1.7 × 1.9 m) behind an 800 door; in the two-storey and the three 1½ templates the doors d3 (hall →
  living) and d6 (laundry) have 800 openings (± 0.69 m free passage, 0.76 m asked: a 9M door, ± 900). Not yet:
  the free floor beside a door's handle side and in front of it (SS 91 42 21), the free space for help along a bed
  (BFS 2024:12 2 kap. 10 §), level differences on the entrance storey, a corridor that is not a rectangle (only the
  turning circle is checked there), a WC-only room as the accessible one, a suterräng house whose entrance is upstairs
  (the ground storey is taken as the entrance storey), and a flag for a fritidshus (exempt, PBL 8 kap. 6 §).

## 4. Electrical points

- Points of an upper storey (only the first floor of an electrical project is read); horizontal conduit runs
  through studs; ceiling boxes against the ceiling battens.

## 5. Translations

- The messages of the checks, the catalogue names and the drawings are English in every language
  ([architecture.md](architecture.md#translations-phase-11)).
