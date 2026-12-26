# Open work

What is missing or next, most important first: the one list of it (the docs of each area link here). Phases 1–11
of [plan.md](plan.md) are done. When an item is done, remove it here and describe it in the docs of its area.

## Status (2026-12-26)

On main since 2026-12-24: wet rooms and the entrance (finishes, membrane, falls, linear drain, shower screen, drain water
heat recovery, the wet room board in 3D, the GVK joist table), the mono-pitch roof on rafters (spliced studs, wind beam,
free posts, lean-to on rafters), the smaller upper storey (set back on one or more sides, from a gable, on an L; a warm
lean-to) and the overhang (deeper than 600 mm, on an L, T or U, over a gable wall on lookouts, under a tie roof), roof
safety, pipes, room checks and electrical boxes under a sloping ceiling, the permit heights from the mean ground level,
site-built trusses on an interior support, collar ties on the ridge-beam roof, solid-timber purlins, purlins over more
than one roof strip, a roof window in the tie roof, the stub post (*kortling*) with plywood gussets and the dormer set
back from the facade, and the trench in the budget.

Work that was started but is not finished or checked lies on its own branches (not on main; merge main into it first):

- `claude/wip-gable-dormer`: the gable dormer (*sadelkupa*) of item 1.
- `claude/wip-stairs-section2a`: winding treads with cut stringers or in a half turn, a stair along the joists (section 3,
  Stairs); the rest of that part of section 2 (fixes that move walls, hip/T/U/L roofs, attic trusses, a beam in the floor,
  ISO 12354) was not started.
- `claude/wip-section2b`: the Torsby bungalow (outdoor unit of the heat pump, climate, thermal bridges), floor heating and
  racking; the other items of section 2 were not started.

Everything still open is listed below.

## 1. Self-built roof structures as strong as trusses

Status (2026-12-21): trusses, rafters on a limträ ridge beam, **rafters with the floor as tie** for a 1½ house on a
rectangular plan (option 1, [variants.md](variants.md#rafters-with-the-floor-as-tie-sparrtak)), **site-built W
trusses with plywood gussets** (option 2, [variants.md](variants.md#site-built-trusses-egenbyggda-takstolar)) and
**purlins** under a ridge-beam roof (option 3, [variants.md](variants.md#purlins-åsar)). A truss is strong
because it is a closed triangle; the options below close the triangle, or shorten the span, on site. Each becomes a
choice under Roof structure, sized by calculation, with its connections, drawings and a build step.

1. **Rafters with a tie – what is left** (collar ties, also on the ridge-beam roof, the ceiling joists of one storey or
   a full upper storey, the eaves wedge in the energy balance, the stub post and the dormer set back from the facade
   are done): plans with more than one roof strip; a gable dormer (*sadelkupa*) (the front dormer and the roof window
   are done).

A third storey was dropped (2026-12-23, not wanted). I-joists (*lättbalk*) as rafters were dropped (2026-12-21): a factory product, not something to build on site.

## 2. Structure and variants

- **Budget**: no labour suggestion: no public time norm per part was found (Wikells Sektionsfakta is a subscription).
- **Fixes** do not move walls: a floor that spans too far gets only the offer of a template.
- Hip roofs on site-built rafters, over a T- or U-shaped plan or with a wing wider than the main roof,
  an L with gables over more than one storey or on site-built rafters; a mono-pitch roof over an L-shaped plan.
- Attic trusses (*vindsstolar*): dormers and roof windows, stairs across the trusses (the truss maker's own opening), an L-shaped plan,
  a one-storey house with only a storage room in the truss; the share of the roof on an interior support (estimate).
- A beam in the intermediate floor without a wall line (hidden in the floor, or hanging under it on posts); a passage in a load-bearing wall now reaches about 4.6 m with a beam wider than the wall (docs/variants.md); sound insulation is estimated from tabled build-ups (`sound.js`: the walls beside a bedroom, the footsteps through the floor) – resilient channels under the floor are a choice (`building.floorCeiling`), no calculation by SS-EN ISO 12354
  (R'w, L'n,w).
- **Bungalow, Torsby – what the app cannot do yet** (docs/variants.md, 2026-12-22): the 6 m rafters need the
  overhang of 350 – a wider overhang needs a rafter joint or a lower pitch; racking across the house is at 100 %
  (sliding on the anchor bolts, which OSB does not change); thermal bridges of passive-house details (ψ of the slab edge with 400 mm EPS, the
  window fitted in the insulation layer – today the ordinary values of rules/physics.yaml); a local climate for the
  heating power; the ducts and units of FTX and the outdoor unit of the heat pump; a wall with U ≈ 0.10 – the generated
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
- A load-bearing wall on a crawl space close beside a foundation wall (a doubled rim joist; today a warning); a reinforced ground
  beam when no strip or edge of the rules passes (today an error).

- **Pipes in the ground** (`servicefrost.js`): the routes on the site plan are a proposal (straight out on the side the sewage
  leaves; from a well round the house); the sewer is
  insulated along its shallow part, not laid steeper to reach the depth of the connection point; the septic tank and the well head are the installer's.
- **Groundwork – what is left** (docs/variants.md, 2026-12-22): the frost depth comes from Fgeo by interpolation between four
  towns, not from a frost index; settlement is not calculated; the bars are customary, not calculated; the places of the drains under the slab are the plumber's.
- **Floor heating**: the pipes under a shower cabinet are shifted on site (the plan does not know its place).

## 3. Drawings

- **Building permit**: the plot is a rectangle and the house square to it.
- **Pipes and ducts**: the electrical conduits are drawn room by room (`conduits.js`), not by circuit: the circuits live in
  the electrical plan (section 4).
- **Wet rooms** (`wetrooms.js`, docs/variants.md): the prices of both drain water heat exchangers are assumptions (no Swedish
  shop publishes one).
- **Wood stove** (`stove.js`): only on the ground storey, with a straight steel chimney (no masonry chimney, no outlet
  through the wall with a bend); prices of one shop, `verify`.
- **Stairs**: straight, with a quarter landing, winding treads or a half landing, built on site (docs/variants.md, Stairs).
  Not yet: winding treads with cut stringers or in a half turn, a stair along the joists that
  changes the trimming.

## 4. Electrical points

- The electrical plan is shown and edited in home_electrical_plans (its points, circuits and lists), not here; a third
  floor of an electrical project is left out (two storeys are generated).
