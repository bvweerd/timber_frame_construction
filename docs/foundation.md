# Foundation, load-bearing walls and beams

Part of [variants.md](variants.md). Rules: `rules/framing.yaml` `groundwork`, `rules/structure.yaml` `foundation` (`verify`: the engineer
and the geotechnical survey decide).

## Load-bearing interior walls

Each interior wall is *auto*, *load-bearing* or *not load-bearing* (`loadBearing`). On auto it becomes load-bearing when the floor, a
post, the ceiling joists or the trusses need it (an info). A post on a wall marked *not load-bearing* is checked with a warning.

- **On a slab** (`slab.js thickenings`): a strip under every such wall and a pad under every post, the narrowest that passes the long-term
  pressure on EPS S100 (≤ 30 kPa) and SS-EN 1992-1-1 12.9.3 as plain concrete; then bars ø12 c/c 200, then EPS S200 or S300.
- **On a crawl space** (`crawl.js sizeBand`, `crawlwalls.js`): across the joists a beam line with piers; along them two or three joists
  under the wall, on piers where the bay is too long; pads up to 1200 × 1200 × 400.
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
differs less than 50 mm, nothing changes: the ground is level, as before. Otherwise `h.terrain` (`layout.ground`) says for every point where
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
  the lowest corner, the sewer down inside the wall, elevations, sections, mean ground level, excavation plan and the 3D ground.
