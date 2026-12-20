# Open work

What is known to be missing or next, most important first. Phases 1–11 of [plan.md](plan.md) are done; this list
takes over from the "Not yet" notes there. Move an item to the plan or the docs of its area when it is done.

## 1. Load-bearing interior walls (*bärande innerväggar*)

Status (2026-12-20): an interior wall becomes load-bearing on its own when the floor of an upper storey needs it
(`generate/house/storey.js`), when a post of the ridge beam stands on it (`roof.js`) or when a post comes down from
the upper storey (`index.js`); an info message says so, and its headers and studs are then checked with the load.
The template "two storeys" has the load-bearing wall `i1`. With trusses (the default for one storey) interior walls
carry nothing: the trusses span from eaves wall to eaves wall (up to 15 m).

Missing:

1. **Choose it yourself.** No "load-bearing" choice in the plan editor or the walls table (only `loadBearing` in the
   project JSON). Add a checkbox; a wall the user marks is pinned, a wall the generator makes load-bearing keeps its
   message.
2. **The foundation under it.** The slab on ground is only thickened at the edge (200 × 300). Under a load-bearing
   interior wall there is no thickened strip, under a post (ridge beam, upper storey) no thickened pad, and the
   compressive stress on the EPS (S100) and the concrete section are not checked. Swedish practice: a thickened
   strip in the slab under a load-bearing interior wall and a thickening under point loads, sized for the load
   (source to be found; `verify: true` until then). On a crawl space a load-bearing interior wall stands on the
   floor joists: it needs a beam line on piers under it. Draw the thickenings on a slab plan and count them in the
   shopping list. This changes the output of the storey and ridge-beam templates: its own snapshot commit.
3. **Trusses on an intermediate support** (*mellanstöd*) as a choice: the trusses are still designed by the truss
   maker; the app carries the support down. Today a span over the truss limit is only an error.

## 2. Structure and variants

- A smaller or overhanging upper storey, dormers, hip and valley roofs, a lean-to roof against an existing building.
- A beam in the intermediate floor instead of a wall; sound insulation by calculation.

## 3. Drawings

- A slab plan with the edge elements, thickenings and anchor bolts; junction details (base, eaves, window); a plot
  editor for the site plan.

## 4. Electrical points

- Points of an upper storey; horizontal conduit runs through studs.

## 5. Translations

- The messages of the checks, the catalogue names and the drawings are English in every language
  ([architecture.md](architecture.md#translations-phase-11)).
