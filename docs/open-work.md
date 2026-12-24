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
2. **Site-built trusses – what is left**: a truss on an interior
   support (another truss: its webs would change sign; today an error that names the wall).
   A raised heel as the default of the templates needs more bracing first (docs/variants.md, the eaves of every truss
   roof): `building.sheathing: osb` with more anchor bolts.
3. **Purlins – what is left**: a support for a post on an upper storey with no wall under it other than a wall (a
   column to the slab or a beam in the floor; today the error says where a wall would carry it); purlins of solid
   timber; purlins on a plan with more than one roof strip where a strip ends without a gable wall; a purlin
   carried by a wall along it (*mellanvägg* under the purlin).

A third storey was dropped (2026-12-23, not wanted). I-joists (*lättbalk*) as rafters were dropped (2026-12-21): a factory product, not something to build on site.

## 2. Structure and variants

- **Budget**: the carpenter's rate (`verify: true`) comes from a search result; groundwork, connections and design are one public
  model for 120 m². Hours of carpentry per part would give a suggestion for the labour.
- **Fixes** do not move walls: a floor that spans too far gets only the offer of a template.
- **Smaller upper storey – what is left** (docs/variants.md, `setback.js`, `leanto.js`): set back on more than one side,
  from a gable (a roof of its own across the ridge) or on an L; a beam in the floor instead of a wall under the set-back
  wall; a main roof other than a gable roof on trusses, knee walls over a setback; a warm (insulated sloping) lean-to;
  the lean-to drawn on the roof plan and framing plan as its own strip; the byggnadshöjd measured at the upper facade; the
  drift is counted over the whole strip (EN 1991-1-3 allows the triangle); the ledger screws and the abutment
  flashing height are practice values (`verify`). **Overhang – what is left** (docs/variants.md): an overhang on an L or other plan, over a gable
  wall (the joists would need to turn: a beam or ledger at the cantilever), deeper than 600 mm (a cantilever beam), under a
  tie roof; doubled joists or a beam under the tip where the deflection fails; the upper wall's sheathing as a beam that
  spreads the tip load; the uplift through the wall below the back end; the downpipe bends follow the overhang without a check of
  the openings below.
- Hip roofs on site-built rafters, over a T- or U-shaped plan or with a wing wider than the main roof,
  an L with gables over more than one storey or on site-built rafters; a mono-pitch roof over an L-shaped plan.
- **Mono-pitch roof on rafters** (`monorafters.js`, 2026-12-24) – what it does not do yet: the top plate of the high wall, where
  the knee wall stands on it, is held sideways only by the walls across it (no ceiling at that height): the wind on the wall and
  the knee wall meets there – an info for the engineer, no check (a wind beam or spliced studs); purlin posts stand only on walls
  across the slope (none free-standing on the slab), so the two-storey template (no wall under the upper partitions north of
  i1) and the reference house with the slope along y (a 7 m free span in the living room) get a purlin error; interior
  partitions of 45 × 70 under purlin posts fail at heavy snow (sk ≥ 3.5); no lean-to roof on rafters; the eaves detail sheet only
  where the low eaves is at c0; the vapour barrier of the knee wall is joined to the sloping ceiling and the wall below by
  quantity only (no junction detail); the knee wall's studs stand under the rafters, not over the studs of the wall below.
  Steep or low: above about 25° on a 12 m house the knee wall and the gable studs pass the stock length (a material.length
  error, no spliced studs); below about 10° the purlin nearest the low wall has too little height for a glulam section (a
  strength error, no way out named). The mono-pitch template (`monoHouse`, ridge along x) on rafters gets errors of its plan
  (a purlin post at door d5, door d4 too wide for wall i4).
- Attic trusses (*vindsstolar*): dormers and roof windows, stairs across the trusses (the truss maker's own opening), an L-shaped plan,
  a one-storey house with only a storage room in the truss; the share of the roof on an interior support (estimate).
- A beam in the intermediate floor without a wall line (hidden in the floor, or hanging under it on posts); a passage in a load-bearing wall now reaches about 4.6 m with a beam wider than the wall (docs/variants.md); sound insulation is estimated from tabled build-ups (`sound.js`: the walls beside a bedroom, the footsteps through the floor) – resilient channels under the floor are a choice (`building.floorCeiling`), no calculation by SS-EN ISO 12354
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
  the whole attic. **Railings**: a railing bought per metre is checked as a handrail of at least 45 × 45, the rest of it is the maker's; the load on one
  baluster is an assumption; the infill along the flights is counted, not drawn.
- **Insulated storage attic – what is left** (docs/variants.md, 2026-12-22): more floor where the joists span too far (a beam or a wall under them). Windows in the gables are done; not under trusses.
- **Outside of the eaves – what is left** (docs/variants.md): joist ends that stick out past the wall stay in sight under open eaves (boxed in they lie behind level boards).
- **Racking**: an outer wind barrier on an insulation frame (`wall_double_parallel`) does not brace (an error asks for
  OSB); the size of the thickening under a hold-down of an inner wall is practice (`verify`).
- **Left over from the structural review** ([structural-review.md](structural-review.md)): the bearing pressures per kind of ground (`verify`); the capacities of hold-downs and bearing plates and their prices (a hold-down from a Danish shop price, a bearing plate assumed), the core and head of the screws, the limits of
  the snow drift and the depth of a notch from practice (`verify`); drift counts on the whole roof, not on its zone, and
  not at a chimney or behind a dormer; the shear beside the bolts of a collar counts with the bolts in the middle of the rafter.
- **A notch (*hak*)** (`roof.seat: notch`): one depth (35 mm) for every rafter; not together with a butt joint over a
  purlin (an error); not for rafter pairs on the joists (they stand on the joist ends).
- **Cladding**: the cover battens, the boards 22 × 120, the drip edge (2026-12-23) and the drip flashing of 100 mm (2026-12-24, an Areco
  underbleck of the same profile) are priced from shop pages (`verify`).
- A load-bearing wall on a crawl space close beside a foundation wall (a doubled rim joist; today a warning); a reinforced ground
  beam when no strip or edge of the rules passes (today an error).

- **Pipes in the ground** (`servicefrost.js`): the routes on the site plan are a proposal (straight out on the side the sewage
  leaves; from a well round the house); the trench volume is an info, not in the groundwork total or the budget; the sewer is
  insulated along its shallow part, not laid steeper to reach the depth of the connection point; the septic tank and the well head are the installer's.
- **Groundwork – what is left** (docs/variants.md, 2026-12-22): the frost depth comes from Fgeo by interpolation between four
  towns, not from a frost index; settlement is not calculated; the bars are customary, not calculated; the places of the drains under the slab are the plumber's.
- **Floor heating – what is left**: a shower cabinet (shifted on site); the power of a heat source other than the exhaust air heat pump
  (its 6 kW of the compressor are compared with the heat loss at DVUT; the others are sized by the installer).

## 3. Drawings

- **Building permit**: the fire separation under 8 m is checked for walls, openings, gable and eaves (`house/fire.js`), but a fire-rated window has no price
  and the eaves vent and boards are chosen by their approval, not by the app;
  the rule for the building height (*byggnadshöjd*, PBF 1:3) is taken from practice and measured
  from the finished ground at the house, not the mean ground level; the plot is a rectangle and the house square to it;
  the house is not drawn on the municipality's map (*nybyggnadskarta*); no checklist of Torsby itself was found (the
  list follows Södertälje and Alingsås); no separate sheets for ventilation, water and sewage.
- **Gutters and roof safety** (`drainage.js`, `roofsafety.js`): a fixed wall ladder (*väggstege*) is named but has no
  price (none found in public), so the total of a house with eaves over 5 m is too low by it; the roof walkways
  (*takbrygga*) to the hoods and the chimney are placed but not routed round a dormer (a warning), an object on a hip end
  or the wing of an L gets no walkway (an info message), the second ladder over the ridge always stands beside the first,
  the walkway kits for shingles carry the price of those for tiles and the reach of 600 mm and the other walkway
  distances are practice (`verify`); the price of the sweep's platform is indicative;
  the stormwater pipe in the ground (`roof.downpipeOutlet: ground`) is counted by an estimate (along the facade to the nearer
  corner and out), drawn on the site plan so far, the rest to the soakaway dotted (not counted); the shed has no gutters (it stays equal to Buildplans).
  The kit prices for shingles are those for tiles (`verify`). Read only in search summaries, to be checked in the text
  itself: the 5 m limit of a loose ladder, the pitch of 1:3 for the snow guard (former BBR 8:2434), Lindab's bracket
  spacing and 10 m per downpipe, the price of the ladder stop, the prices of the leaf guard, the cleaning funnel (and
  whether it takes 90 and 100 mm downpipes) and the ground pipe.
- **Pipes and ducts** (`services.js`): the pressure at every tap is calculated (`waterpressure.js`, SS-EN 806-3: the street pressure assumed at 250 kPa until the municipality gives it, `verify`), and a tap short of the 100 kPa through PEX 16 gets PEX 20 from the manifold (its price from a Polish shop, `verify`); the service pipe stays 32 mm; the sound estimate is in `sound.js`; the electrical conduits
  are drawn as a proposal room by room on the ceiling batten plan and counted (`conduits.js`), not by circuit; the heating pipes get no pump or balancing calculation, the heat source is chosen under Energy and priced as one installed unit (`heat_source_*`, `verify`) with the heat loss at DVUT, but not sized; the ducts take right angles; own septic tank with an infiltration bed, a sand filter bed or a package plant, and a well (`ownsupply.js`; prices from forum quotes, `verify`; no closed tank for the WC); a moved drain does not move the
  furniture in the plan; a drain over a floor joist goes down in the next bay with an offset bend (no joist is cut).
- **Wet rooms** (`wetrooms.js`, docs/variants.md): the wet room board replaces the plasterboard on the list only (the 3D
  model and the wall drawings still show plasterboard); wall areas take the wall height of the storey (a knee wall or a sloping
  ceiling upstairs is counted too high); one membrane system (Kiilto) and one tile of each kind; no wet room vinyl as a finish
  (`other` warns); the shower stays where the furnishing puts it (only the drain point moves); a shower open on two sides gets
  one screen; the GVK joist table (5.1.1: 45 × 195 C24 c/c 600 up to 3.0 m) is not checked against the floor; the falls are
  not drawn; the floor of the entrance on a timber floor gets no levelling compound; the prices of both heat exchangers are
  assumptions (no Swedish shop page found), and the RISE type approval (efficiency) could not be read.
- **Wood stove** (`stove.js`, `chimneybay.js`): a floor joist between the storeys in the way is cut in a trimmed bay (headers in
  hangers, the joists beside it doubled); a ceiling joist, a rafter or a truss is never cut. One stove, only on the ground storey, with a round steel chimney (no masonry chimney, no wall outlet with a bend);
  the heat of the stove is not in the energy calculation (said; on purpose: how often it burns is unknown); the weight on a timber floor is held against the 400 kg
  of the maker, not calculated. Prices of one shop, `verify`.
- **Stairs**: straight, with a quarter landing, winding treads or a half landing, built on site (docs/variants.md, Stairs).
  Not yet: winding treads with cut stringers or in a half turn, a stair along the joists that
  changes the trimming; the side of its wall an interior door opens to is
  fixed (the drawn one), only the hinge side is a choice.
- **Room checks** (`rooms.js`): halls, door passages (the entrance door 0.80 m, practice after the former BBR guidance), the room in front of the doors, the free space for help at a bed
  (in another room of the entrance storey when every bedroom is upstairs: office, living or dining, the first that takes it)
  and the accessible bathroom on the entrance storey are checked (BFS 2024:12, docs/variants.md, Rooms). Not yet:
  the room in front of a door is only the wheelchair (0.70 × 1.20 m) beside the opening, not the swing of the leaf
  past it (the handle side is an info, 0.5 m after practice, `verify`; the reference house keeps one door in the corner
  of its corridor); and the free space at the foot of the bed has no figure in the rules (600 mm, practice, an info:
  the annex shows it), level differences on the entrance storey, a corridor that is not a rectangle (only the
  turning circle is checked there), a WC-only room as the accessible one, a suterräng house whose entrance is upstairs
  (the ground storey is taken as the entrance storey).

## 4. Electrical points

- An electrical plan opened here keeps what only it knows and gives it back on export ([electrical.md](electrical.md)),
  but it is not shown or edited here. Its suggestions, circuits and lists run without the DOM (tried on five houses,
  2026-12-23), so they can be used here from a fixed version instead of being copied.
- A sloping ceiling (rafters on a ridge beam, rafters on the floor) is not checked against its battens; a third
  floor of an electrical project is left out (two storeys are generated).
