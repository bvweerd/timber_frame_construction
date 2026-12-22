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

1. **Rafters with a tie – what is left** (collar ties and the ceiling joists of a one-storey house are done): the
   ceiling joists of a full upper storey as the tie; a collar tie on the ridge-beam roof; a stub post (*kortling*) on
   the wall plate instead of the heel block; the eaves wedge of the loose-fill in the energy balance when the raised
   foot does not give the full depth (today only a warning and an info line);
   plans with more than one roof strip; a roof window, a gable dormer (*sadelkupa*) or a dormer set back from the
   facade (the front dormer is done).
2. **Site-built trusses – what is left**: an attic truss (*vindsstol*) with a room in the roof, spans that need
   more panels (a double W), a truss on an interior support.
   A raised heel as the default of the templates needs more bracing first (docs/variants.md, the eaves of every truss
   roof): `building.sheathing: osb` with more anchor bolts.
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
- **Bungalow, Torsby – what the app cannot do yet** (docs/variants.md, 2026-12-22): the 6 m rafters need the
  overhang of 350 – a wider overhang needs a rafter joint or a lower pitch; racking across the house is at 100 %
  (sliding on the anchor bolts, which OSB does not change); thermal bridges of passive-house details (ψ of the slab edge with 400 mm EPS, the
  window fitted in the insulation layer – today the ordinary values of rules/physics.yaml); a local climate for the
  heating power; the ducts and units of FTX and the outdoor unit of the heat pump; the free floor beside and in front of doors (the
  turning circle, door passages and the bathroom size are checked, BFS 2024:12); a wall with U ≈ 0.10 – the generated
  framing has 14–26 % timber in the 45 × 195 layer (studs at every opening), so the crossed build-up reaches
  0.12–0.14 (an I-joist or a thicker crossed layer would be the next step, if it can be bought).
- **Storage loft – what is left**: on a plan with more than one roof strip, a floor over
  the whole attic, attic trusses (*vindsstol*) with a room in the roof, the loft on the roof framing plan (K-01) with
  its floor and hatch, a railing at the open edge by the hatch.
- **Insulated storage attic – what is left** (docs/variants.md, 2026-12-22): its eaves detail (D-02 draws the cold
  eaves only), the attic floor on K-01, more floor where the joists span too far (a beam or a wall under them),
  windows in the gables, and the attic counted in Atemp when it is heated.
- **Racking**: an outer wind barrier on an insulation frame (`wall_double_parallel`) does not brace (an error asks for
  OSB); a choice of OSB per wall; the place of each hold-down on the wall
  drawings and in 3D (the construction details list the places); a hold-down in the 100 mm slab under an inner wall needs
  a short anchor or a thickening, which the app does not choose.
- **Left over from the structural review** ([structural-review.md](structural-review.md)): the ground (an assumed
  100 kPa); the prices and capacities of hold-downs and bearing plates, the core and head of the screws, the limits of
  the snow drift and the depth of a notch from practice (`verify`); drift counts on the whole roof, not on its zone, and
  not at a chimney or behind a dormer; the shear beside the bolts of a collar counts with the bolts in the middle of the rafter.
- **A notch (*hak*)** (`roof.seat: notch`): one depth (35 mm) for every rafter; not together with a butt joint over a
  purlin (an error); not for rafter pairs on the joists (they stand on the joist ends).
- **Around windows and doors**: casings (*foder*), strip insulation (*drevremsa*), sealant, packers and window sills are
  drawn in the details but not on the shopping list (the frame screws are).
- A load-bearing wall along the joists of a crawl space (a doubled joist; today a warning); a reinforced ground
  beam when no strip or edge of the rules passes (today an error).

- **Groundwork – what is left** (docs/variants.md, 2026-12-22): the frost depth comes from Fgeo by interpolation between four
  towns, not from a frost index; the kind of ground is not a setting; the ledge of the frost insulation is not in the
  volume to dig; the bars are customary, not calculated; the places of the drains under the slab are the plumber's.
- **Floor heating – what is left**: areas without pipes (kitchen, bath), the pressure loss and the pump, a room per
  thermostat zone chosen by the user, and comparing the heat need with the power of the heat source.

## 3. Drawings

- **Building permit**: the distance to other buildings on or beside the plot (8 m, BFS 2024:7) is a note, not a check;
  the rule for the building height (*byggnadshöjd*, PBF 1:3) is taken from practice and measured
  from the finished ground at the house, not the mean ground level; the plot is a rectangle and the house square to it;
  the house is not drawn on the municipality's map (*nybyggnadskarta*); no checklist of Torsby itself was found (the
  list follows Södertälje and Alingsås); no separate sheets for ventilation, water and sewage.
- **Gutters and roof safety** (`drainage.js`, `roofsafety.js`): a fixed wall ladder (*väggstege*) is named but has no
  price (none found in public), so the total of a house with eaves over 5 m is too low by it; no gutter hooks in 3D, no
  hoods or chimney steps, no leaf guards or drains in the ground; the shed has no gutters (it stays equal to Buildplans).
  The kit prices for shingles are those for tiles (`verify`). Read only in search summaries, to be checked in the text
  itself: the 5 m limit of a loose ladder, the pitch of 1:3 for the snow guard (former BBR 8:2434), Lindab's bracket
  spacing and 10 m per downpipe, the price of the ladder stop.
- **Stairs**: straight or with a quarter landing, built on site (docs/variants.md, Stairs). Not yet: a winding
  stair, a half landing, a quarter landing with cut stringers, risers (a closed stair), a stair along the joists that
  changes the trimming, the headroom under a sloping ceiling upstairs, checking a door swing against the flight.
- Junction details still missing (D-02, D-03 have eaves, base, gable and window): the ridge, the storey junction, a
  door sill, the heel of a rafter pair at 1:10 (the construction details have the header, the seat, the post, the stairs
  opening, the strip, the pier, the crawl-space foot and the hold-down). The rafter pair is drawn at 1:50 (8 m span); a 1:20 detail of the heel
  and the ridge is still missing.
- **Room checks** (`rooms.js`): halls, door passages and the accessible bathroom on the entrance storey are checked
  (BFS 2024:12, docs/variants.md, Rooms). Not yet:
  the free floor beside a door's handle side and in front of it (SS 91 42 21), the free space for help along a bed
  (BFS 2024:12 2 kap. 10 §), level differences on the entrance storey, a corridor that is not a rectangle (only the
  turning circle is checked there), a WC-only room as the accessible one, a suterräng house whose entrance is upstairs
  (the ground storey is taken as the entrance storey).

## 4. Electrical points

- The ceiling battens are a quantity, not parts: no ceiling batten plan yet.
- A sloping ceiling (rafters on a ridge beam, rafters on the floor) is not checked against its battens; a third
  floor of an electrical project is left out (two storeys are generated).

## 5. Translations

- The messages of the checks, the catalogue names and the drawings are English in every language
  ([architecture.md](architecture.md#translations-phase-11)).
