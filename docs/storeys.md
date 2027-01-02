# Storeys, stairs, overhang and set-back

Part of [variants.md](variants.md). Rules: `rules/framing.yaml` `house.storey`.

## Two storeys and a storey and a half

**Model.** The ground storey is the building itself; an upper storey is `building.storeys[0] = { id, wallHeight, walls, openings,
rooms, stairs }`. Its exterior walls follow the outline of the ground storey, overhang it or are set back from it (below). Upper walls
of at most `knee_wall_max_mm` (1600) are **knee walls**: a sloping ceiling, so a roof on a ridge beam or with the floor as tie.

**Intermediate floor** (`storey.js`)

- One depth and spacing for the whole floor: the smallest of 45 × 170/195/220 at c/c 600/400/300 that passes EN 1995-1-1 (bending,
  shear, bearing, deflection, vibration 7.3.3) within a stock length; else an error that asks for a load-bearing wall or a beam.
- Interior walls that carry the floor become load-bearing (an info names them). Rim joists on the exterior walls; joists butt over
  interior walls with nailing plates. 22 mm chipboard, 95 mm wool, battens, 13 mm gypsum.
- **Stairs opening** at least 900 wide (practice) with 2000 mm headroom (BFS 2024:9 2 kap. 25 §); trimmers and headers (*växlar*) by
  calculation, tail joists in hangers, a railing round the free edges.
- A post of the ridge beam goes down on squash blocks to a wall below and the foundation; no wall under it is an error. Where that wall
  runs across, a steel plate on the blocks spreads the load (`crossplate.js`, EN 1993-1-8 6.2.5).
- Under a stud or jack stud of an exterior upper wall that is too much for the rim joist short studs stand behind it (`rimblocks.js`).
- **Ceiling** (`building.floorCeiling`): battens c/c 300 with one board, or `channel`: resilient channels c/c 400 with two boards
  (`sound.js` estimates both).

**Doors** hang `left` or `right` (seen along the wall) and open to the usual side, or with `opens: 'other'` to the other one. The
plans, the doors at the stairs (`stairdoors.js`) and the free floor beside the handle (`rooms.js`) follow it.

**Upper walls** are screwed into the rim joist or a joist. In a storey and a half interior walls run up to the sloping ceiling
(`roof.js ceilingLine`). Racking runs per storey; Atemp and heat losses cover both, the rim joist as thermal bridge.

## Stairs

`stairs.js`, `stairquarter.js`, `stairwinder.js`; rules `house.storey.stairs`.

- **Rise and going**: the shortest flight with a rise of 170–200, a going ≥ 250 and 2 · rise + going of 600–630.
- **Place**: from the end of the opening where it arrives (`stairs.top`, or auto: the end with the most free floor). Too little
  headroom, width or landing is a warning; a chosen end is kept.
- **Stringers** as inclined beams (qk 2.0 kN/m²), `building.stairs`: `site` (default), limträ 56 × 270 with treads housed 12 mm;
  `cut`, 45 × 220 with a throat of about 72 mm on a stud wall each (AWC DCA 6: free-spanning needs 127 mm); or `bought`.
- **Treads** 40 mm limfog, for qk and a point load of 2.0 kN; a child-safety strip keeps the rise under 100 mm open, or a closed stair
  (`stairRisers: closed`) with risers (*sättsteg*) of 18 mm.
- **Shapes** (`stairs.shape`), each with housed or cut stringers:
  - `quarter` (*kvartsvilplan*): a landing as wide as the stair, a short lower flight at 90°; the highest landing with headroom and
    700 mm before the bottom step.
  - `winder` (*vridna steg*): two or three treads turn in that square, three where the walking line keeps a going of 250 mm.
  - `half` (*halvsvarvsvilplan*): two flights side by side, 100 mm apart, on a landing on six posts. In an opening narrower than
    2 × 900 + 100 the lower flight runs under the floor beside it.
  - `halfwinder`: winding treads in both corners of the half turn, the second corner on a frame of its own on four posts.
- **Landing with cut stringers**: the upper flight is plumb cut against the landing rim (angle brackets); a short lower flight whose
  wall would be under 300 mm spans to the rim on its throat.
- **Trimming**: the stair hangs on the edge it arrives at, each stringer a point load where it meets it; so along or across the
  joists decides whether the header or the trimmer is the heavier member.
- **Against a wall**: an edge of the opening may lie at the face of the wall that carries the joists (no tail joists, one edge
  header); between that face and 300 mm is an error.
- **Railings** (`railing.js`, `stairrail.js`): round openings and along the open sides of flights and landings, posts bolted and
  checked. `building.railing: { height, infill }`: 900, 1000 or 1100 (BFS 2024:9 2 kap. 11 § names no height); `infill: built` lists
  handrail, bottom rail and balusters at most 100 mm apart instead of a railing per metre.

## Overhanging upper storey (*utkragning*)

`overhang.js`, `lookout.js`; template `overhangHouse`. Nothing to set: the overhang is read from the upper exterior walls as drawn.

- **Where.** Over the walls the floor joists cross: one or both long walls of a rectangle, any such wall of an L, T or U (each band of
  the floor its own overhang; the corners of the ground storey in the same order).
- **How far.** 600 mm with joists of 45 × 220 or deeper, 400 mm with 45 × 170/195 (National Building Code of Canada 9.23.9.9, no Swedish
  table found, `verify`). Up to `beam_max_mm` (900) as cantilever beams of two or three plies, by calculation only, with a warning: the
  engineer designs them.
- **Joists** as cantilevers (`structure/timber.js cantilever`): floor on the cantilever, the upper wall with its share of the roof at the
  tip – bending, shear, bearing, the tip's deflection against 2a/300, a back span of at least 3 × the overhang (IRC R502.3.3(1)). Where no
  single joist passes they are doubled, then tripled, screwed c/c 300 (a warning names the check that failed).
- **Uplift** of the back end (EN 1990 EQU, 0.9 G): angle brackets 70 into the top plate, then through the wall below against its weight;
  what is left goes into steel straps and the anchor bolts.
- **Rim, underside, facade.** A rim joist on the joist ends carries the upper wall and is checked beside its widest opening; blocking over
  the wall below. Wool in the joist depth, vapour barrier, wind barrier board, battens and boards – a floor over the outside air in the
  energy balance, its area in Atemp. The upper cladding hangs down to the soffit with a drip flashing; downpipes get two more bends.
- **Loads below**: the wall under the overhang carries it levered by (1 + a / L); the far wall is not relieved.
- **Over a gable wall** (rectangular plan): lookout joists (*utliggare*) at right angles, reaching 6 × the overhang inside to hangers on a
  joist of two to four plies (NBC 9.23.9.9 (3), `verify`); uplift, hangers and that joist checked. A stairs opening in the zone is refused.
- **Under a roof with the floor as tie** (rafters or attic trusses): eaves walls up to 600 mm out, on stepped roof strips each strip its
  own distance. The roof is as wide as the upper outline, the joists run on under the rafter feet, the tie is checked with the foot that
  much further out (EN 1995-1-1 6.2.3).

**Refused, with the way out**: deeper than the rules; over a gable and a long wall at once; over a wall the joists run along on an L, T
or U; under a tie roof set back, past a gable, or with a dormer in the overhanging wall. Checks: `tools/checks/overhang.mjs`.

## Smaller upper storey with a lean-to roof (*pulpettak mot vägg*)

`setback.js`, `leanto.js`, `leanwarm.js`; template `setbackHouse`; rule `house.storey.setback` (practice, `verify`). Read from the upper
exterior walls as drawn.

- **Where.** Set back 1200–3600 mm from a wall of the ground storey: along an eaves wall, on two opposite sides, from a gable (the lean-to
  across the ridge), or on an L, T or U any wall with an outer corner at both ends. The main roof (trusses, site-built trusses, ridge
  beam, hip or mono-pitch) covers the upper storey only; knee walls work the same way.
- **The set-back wall** stands over a load-bearing interior wall of the ground storey along its whole length, or over a wide open passage
  in it whose glulam header carries it. The floor joists bear there; blocking under the bottom plate.
- **The strip**: the joists run on as ceiling joists of a cold lean-to attic with loose-fill, vapour barrier, wind deflectors and vents.
  `roof.leanWarm` puts it inside the envelope instead: wool between the rafters and between cross battens to `target_u`, as the insulated
  storage attic; it stays a void outside Atemp.
- **Lean-to roof**: rafters c/c 600 from a wall plate to a ledger 45 × 195 (*bärlina*) screwed to every stud of the upper wall. Pitch
  `roof.leanPitch` (14°, at least the covering's minimum). Snow drift by EN 1991-1-3 5.3.6 with sliding from a roof steeper than 15°.
- **Covering**: that of the main roof, its own gutter, an abutment flashing 300 mm up behind the upper cladding. A window or door whose
  sill lies under the flashing + 100 mm is refused. Downpipes of the main roof end on it on a shoe.
- **Building height** (PBF 1 kap. 3 §): the section marks it from both facades; the municipality decides which counts.

**Refused**: round a corner, at an inner corner, set back and overhanging at once, a strip outside the rule, a roof with the floor as
tie, no load-bearing wall below, a stairs opening over the strip. Checks: `tools/checks/setback.mjs`.
