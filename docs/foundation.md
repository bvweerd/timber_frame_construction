# Foundation, load-bearing walls and beams

Part of [variants.md](variants.md). Rules: `rules/framing.yaml` `groundwork`, `rules/structure.yaml` `foundation` (`verify`: the engineer
and the geotechnical survey decide).

## Load-bearing interior walls

Each interior wall is *auto*, *load-bearing* or *not load-bearing* (`loadBearing`). On auto it becomes load-bearing when the floor, a
post, the ceiling joists or the trusses need it (an info). A post on a wall marked *not load-bearing* is checked with a warning.

- **On a slab** (`slab.js thickenings`): a strip under every such wall and a pad under every post of an interior wall, the narrowest that
  passes the long-term pressure on EPS S100 (≤ 30 kPa) and SS-EN 1992-1-1 12.9.3 as plain concrete; then bars ø12 c/c 200, then EPS S200 or
  S300. Strips are beams on the EPS under the loads at their places.
- **The edge of a slab** (`slabbeams.js`, `structure/elastic.js`): a closed ring on an elastic bed (Hetényi) with every stud, jack stud and
  post at its place; checked on the EPS, across and along (bending, shear). A post at an exterior wall has no pad: its load stood at the rim
  of one. At an inward corner with a post the edges run on 1200 mm into the slab. Where the mesh
  does not hold the edge level under a heavy post (`edgeacross.js`): EPS S300, up to 1200 wide, bars ø12 at the top across it far into the
  slab and 300 or 450 mm crushed stone, only at those posts; edge and slab together as a strip on the EPS that cannot pull. Stiffness of the bed: `foundation.elastic` (`verify`).
- **On a crawl space** (`crawl.js sizeBand`, `crawlwalls.js`, `crawlload.js`): across the joists a beam line with piers, sized with the wall's
  loads at their places; along them two or three joists under the wall, on piers where the bay is too long; pads up to 1200 × 1200 × 400.
- **Timber under the walls over a crawl space** (`crawlblocks.js`): blocking between the joists over the beam, short studs on end under a
  post or a pack of studs that is too much for it, also behind the rim joist on the sill. The strip footing and the block wall are checked
  under the heaviest studs; a cast block in the top course or a wider piece of footing where they ask for it. The ends of the floor beams are checked in their pockets
  (145 mm deep), on a cast block where the blocks are too soft.
- **OSB on interior walls** (`wall.sheathing: osb`) braces along that wall. `building.innerBracing: false` leaves partition walls without
  OSB out of the racking check, so they need no hold-downs.
- **Hold-downs** (`holddowns.js`): the slab 200 mm deeper over 500 × 500 under each one that stands on no strip, edge or pad.

## Headers and beams

- **Headers** (`building.headers`): `auto` tries 2–4 plies of 45 before glulam; `solid` refuses glulam; `glulam` asks for it. In an
  insulated outer wall a sandwich: a plank outside, wool, one or two planks inside, each checked for 67 or 50 % of the load (own estimate,
  `header.sandwich`); `packed` keeps the planks together.
- **A wide open passage** (*Open passage, no door*) in a load-bearing wall: its header is the beam, up to 190 wide, standing out of the
  wall boxed in with plasterboard, on up to 6 studs per end and a pad from 2.0 m.
- **Beam instead of a wall** (`wall.beam`, `floorbeam.js`): glulam under the joists on posts with pads (`wall.beamPosts`), 2.1 m free under
  it; `hidden`: as deep as the joists, these in hangers, spans about 2.7 m. In one storey under a tie roof it carries the ceiling joists.
  Refused: along the joists, over a crawl space, under a post of the upper storey, a post in the stairs; hidden where the joists tie the roof.
- **Ceiling batten plan** (`ceilingbattens.js`): a sheet per flat ceiling with every batten, the hatch or stairs opening and the boxes.

## Groundwork

`groundwork.js`; `layout.slab.ground` feeds drawings, list and build sequence.

- **Excavation** 600 mm outside a slab, a trench for a crawl space; at least 150 mm crushed stone on geotextile, founded at least 400 mm
  deep; a drain with 5 mm per m.
- **Bars** ø12 K500C in edge, strips, pads and footing, laps of 60 diameters: customary, the calculation passes as plain concrete.
- **Frost insulation** (Grundboken, EPS-bygg, after SS-EN ISO 13793) with the frost depth by Fgeo of the municipality, only on ground that
  heaves or is not known; `foundation.frostInsulation: false` leaves it out.
- **Kind of ground** (`foundation.ground`, `groundwater`): design pressure after BFS 2015:6 table I-2, halved for sand and silt under high
  groundwater; not chosen: 100 kPa with a message. Soft ground is an error: a geotechnical engineer.
- **Crawl space** (`crawl.js`): block foundation wall on a strip footing, anchored sill, glulam beams on piers or walls of blocks
  (`foundation.support: wall`, `crawlinner.js`), vents, U-value by EN ISO 13370 9.3.
- **Drawings**: setting out, excavation and drain; reinforcement with bar list; `foundationdetails.js`.

## Sloping plot

`core/ground.js` (the ground as numbers), `generate/house/slope.js` (what the foundation makes of it), rules `framing.yaml → house.slope`.
Input is what the permit set asks anyway: `site.floorLevel` and the four `site.plot.levels`. Without them, or when the ground under the house
differs less than 50 mm, the ground is level, as before; when the floor then lies more than 250 mm from the level the foundation is made
for, a warning (`slope.floor`) names the level that fits. A level that is no number, or a floor more than 20 m from the ground, is one error
(`slope.levels`) and no level is used. Otherwise `h.terrain` (`layout.ground`) says for every point where
the existing ground lies and where the finished ground comes.

- **Finished ground**: falls 1:20 over 3 m away from every wall, then a bank of at most 1:2 to the existing ground. On the high side that
  makes a swale with a cut-off ditch (*avskärande dike*).
- **Slab**: one level pad, cut on the high side and filled with crushed rock on the low side; volumes in the shopping list. More than
  0.5 m of fill is a warning, more than 1.5 m an error: no standard gives a limit, the numbers are choices.
- **Crawl space**: the ground follows the existing ground, never higher than 800 mm under the floor. The footing goes down in level steps of
  whole block courses, each at least 600 mm long and at least as deep under the ground as on a level plot; the wall is as much taller, up to
  2.4 m. Wall and piers are calculated with their real height (`structure/groundwall.js`: EN 1996-1-1 annex G, EN 1992-1-1 12.6). The wall
  is **not** a retaining wall: the ground lies equally high on both sides.
- **Errors**: a cut deeper than 1.5 m beside the house (it needs a retaining wall), too much fill, too tall a wall; a warning for a footing
  steeper than 1:3, and where the banks do not reach the existing ground before the boundary.
- **What follows**: steps at the doors, terrace piers, height for the roof safety and the fall from a window, wind height, drain from the highest to
  the lowest corner (as deep as the footing goes down), the sewer down inside the wall and along the slope to its end, elevations, sections, mean ground level, excavation plan and the 3D ground.
- **Sewer**: it falls with the ground, never less than usual, or to `building.services.sewerDepth` under the ground at the connection. A
  warning when no fall is left, when it would come out of the ground, or arrive more than 2.5 m deep (practice): a pump or another side.
- **Doors**: the number of steps is said per door, not generated; a door that a terrace serves is left out. A garage door asks a ramp of 1:8.

## Basement

`building.foundation = { kind: 'basement', clear: 2200 | 2400 | 2600, openings: false? }`: `generate/house/basement.js`, calculation in
`structure/groundwall.js`, heat in `physics/thermal.js uBasement`, drawings in `output/basementdrawing.js`, rules `framing.yaml →
house.basement` and `structure.yaml → foundation.earth`. An **unheated** basement under a **rectangular** house. Everything is a proposal:
the structural and the geotechnical engineer decide.

- **What is made**: walls of 200 mm reinforced concrete, a strip footing with 250 mm outside the wall, a floor of 100 mm on 100 mm EPS and a
  radon membrane, cast columns under the floor beams (their weight is on their pads), and on top the timber floor of the crawl space (`crawl.js timberFloor`, `band`, `layers`).
  In the layout it stays a foundation of kind `crawl` – a timber floor over a cold space – with `slab.basement` beside it; the project is asked
  with `core/ground.js onTimberFloor`. Outside: drained insulation boards, geotextile, 500 mm washed stone, the drain below the floor.
  The membrane lies on the EPS and the top of the footings, right under the concrete, taped up against the walls. The EPS lies between the footings.
- **Earth pressure**: at rest, K0 = 1 − sin φ with φ 30° and 18 kN/m³, 5 kN/m² on the ground beside the house, water kept out by the drain.
  The wall is a **cantilever** from its footing, its foot kept level by the floor slab; the timber floor is not counted on. If that floor
  does hold the top, the bending on the inside is checked too. Checked: bending, shear, least reinforcement, compression (as plain concrete).
- **Plate that compacts the fill**: its push (Ingold 1979) is in the bending and shear of the wall where it is more than earth and load at
  rest: 100 kg and 15 kN, no nearer than 300 mm to the boards, about 10.7 kN/m². A heavier plate is not covered; a message says so.
- **Every height of the wall** along the slope is checked with its own weight and the most earth that stands against it; the worst decides.
- **Clay or silt** beside the wall: the whole width of the pit is filled with stone, on the list, in the section and in the steps.
- **Frost** on a level plot: where it reaches under the footing, the strip goes down in a trench, 200 mm at a time (`basement.frost`).
- **Loads of the house** come down where they stand (`loadpath.js footOf`, posts, jack studs, trusses) and spread at 45° down the wall; the
  concrete under the studs, every lintel with its own points and the footing beside an opening (one-sided) are checked. The stepped footing of
  a crawl space takes the same loads: spread through its lowest wall, weighed with its highest.
- **Footing**: three cases (filled before the house stands, filled with it, no earth), the load within a third of the width from the middle,
  pressure on B′ = B − 2e against the table value of the ground, bending and shear of the part inside the wall; the narrowest that passes,
  its bars as close as those of the wall or closer.
- **Slope**: the ground and the steps of [Sloping plot](#sloping-plot). The difference in earth pressure in both directions together (the
  resultant), down to the underside of the footing, has to be held by friction. One door (1000 × 2100) where the ground lies at least 50 mm under the floor of the basement, windows of
  900 × 600 where it leaves 200 mm under them; lintels calculated. More than 0.6 m of air under the floor on the low side is an error.
- **Refused** (error `basement.refused`, a crawl space is drawn): not a rectangle, beside an existing building, soft ground, groundwater above
  the foundation. **Said, not made**: a wall of lightweight aggregate blocks (`wall: 'block'`; no source for its capacity in bending could be
  read), a heated basement (`heated`), a block wall in the middle (`support: 'wall'`). Clay or silt beside the wall is a warning.
- **Groundwater** is asked on every ground (`groundwater: true | false`); not answered is a warning.
- **Cracks** are not calculated: a message gives the level bars, what restraint may ask and that joints are the engineer's.
- **Report**: every open error is in the calculation report, whose summary is then never green (all buildings).
- **Not made**: a stair from the house or an outside stairwell; without a door on the free side a warning says so. Windows of the basement are
  on its own plan, not in the window schedule.
- **Uplift** is a message, no check: the height of water that would lift the house, and the floor alone (0.9 × weight).
- **Energy**: EN ISO 13370 9.4 with 0.3 air changes per hour. **Areas**: the basement counts in BTA (SS 21054); more than 1.5 m between the
  mean ground and the floor over it is a message (PBF 1 kap. 4 §: it counts as a storey).
- **Sources**: read on www.boverket.se on 2026-12-31: Rapport 2014:4 (when a basement counts as a storey, the mean ground level) and the pages of
  the PBL knowledge bank on basement walls, surface water and radon; they give no numbers for earth pressure, plates or cracks. None of the
  standards could be opened (December 2026). From memory and marked `verify: true`: SS-EN 1997-1 6.5.4, 9.5.2 and
  annex D, SS-EN 1992-1-1 6.1, 6.2.2, 9.2.1.1 and 12.6.5, SS 21054, Ingold's formula. Only in search summaries: ISO 13370 9.4 with n = 0.3, the price of
  the boards, the price of the formwork. Hand-calculated cases for the formulas are in `tools/calc-check.mjs`.
