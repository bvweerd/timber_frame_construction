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
- **Bungalow, Torsby – what the app cannot do yet** (docs/variants.md, 2026-12-22): a raised heel (*förhöjd fot*)
  on the trusses – the 600 mm of loose-fill thins out towards the eaves under the top chords, while the U-value counts
  it full over the whole ceiling; thermal bridges of passive-house details (ψ of the slab edge with 400 mm EPS, the
  window fitted in the insulation layer – today the ordinary values of rules/physics.yaml); a local climate for the
  heating power and the frost depth with the ground insulation outside the slab edge (*markisolering*, SS-EN ISO
  13793); the ducts and units of FTX and the outdoor unit of the heat pump; the accessibility rules of BBR 3:1 checked
  (free circle 1.5 m in the bathroom, door widths) rather than drawn by hand; a wall with U ≈ 0.10 – the generated
  framing has 14–26 % timber in the 45 × 195 layer (studs at every opening), so the crossed build-up reaches
  0.12–0.14 (an I-joist or a thicker crossed layer would be the next step, if it can be bought).
- **Storage loft – what is left**: over site-built trusses, on a plan with more than one roof strip, a floor over
  the whole attic, attic trusses (*vindsstol*) with a room in the roof, the loft on the roof framing plan (K-01) with
  its floor and hatch, a railing at the open edge by the hatch.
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
- **Room checks** (`rooms.js`): not yet circulation widths (hall ≥ 1.2 m, door clearances, SS 91 42 21) and the
  accessibility rules of BBR 3:1 (a bathroom of the accessible size on the entrance level).

## 4. Electrical points

- Points of an upper storey (only the first floor of an electrical project is read); horizontal conduit runs
  through studs; ceiling boxes against the ceiling battens.

## 5. Translations

- The messages of the checks, the catalogue names and the drawings are English in every language
  ([architecture.md](architecture.md#translations-phase-11)).
