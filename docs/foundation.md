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
