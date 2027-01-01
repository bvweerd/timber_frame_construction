# Known limits

What the app deliberately leaves out or assumes, so that nobody takes it for missing work. What is still to build or waits for somebody
is in [open-work.md](open-work.md). What a variant refuses is named with that variant ([variants.md](variants.md)).

## Dropped

- A third storey; I-joists (*lättbalk*, a factory product); steeper stairs than the former BBR; labour in the shopping list (no public
  time norm per part: Wikells is a subscription).

## Structure

- **Trusses**: factory trusses (also hip sets, girders, attic trusses, trusses with a storage room) are a proposal; the maker designs them.
  Dormers and stairs across attic trusses are the maker's own opening. The share of a roof on an interior support is an estimate.
- **Insulated storage attic**: only on a one-storey tie roof with collar ties, not under trusses.
- **L roofs in much snow**: with the snow in the valley the slab edge under the girder posts carries the template with a hip roof up to
  sk 3.5 kN/m², the one with a gable roof up to sk 4; from sk 4 the bearing of the trusses fails too: a smaller span, a wider frame, or
  the engineer (piles, a pad on the ground). Attic trusses in a storey and a half: up to sk 4.5. One width of edge goes all round.
- **Floor beams on the foundation wall** of a crawl space: beam and blocks are checked in the pocket, not the strip footing under that spot.
- **Notch**: not for rafter pairs, which stand on the joist ends.
- **Snow drift** counts on the whole roof (on the safe side), not at a chimney or behind a dormer: no source asks it on a pitched roof.
- **Collar bolts**: the shear beside them counts with the bolts in the middle of the rafter.
- **Vertical loads**: all variable loads count together without ψ0; beams on piers and on the EPS are calculated with the full load everywhere,
  not with every pattern of loaded spans (never less than the two-span coefficients). The chipboard under a wall is not checked in compression.
- **Railings**: one bought per metre is checked as a handrail of 45 × 45, the rest is the maker's; the load on one baluster is assumed.
- **Racking**: a wind barrier on an insulation frame (`wall_double_parallel`) does not brace; an error asks for OSB.
- **Interior walls under a sloping ceiling of one storey** (ridge beam, purlins, mono-pitch rafters) stop at the wall height: nothing holds their top, so
  they do not brace (a message names them); the outer walls need OSB. The same for a short outer wall under the jack trusses of a hip.
- **Sheet edges**: over and under an opening, out to its king studs, a joint may hang free over at most 320 mm between the head and the plate; under
  the eaves of a gable the outer sheet runs up to 320 mm past the end stud. The outer sheets of two walls meet at the corner, they do not
  lap. The upright noggins in a service cavity are in the cut list and the 3D model, not in the wall drawing, which shows the bearing frame.
- **The plate that carries the wind** (`diaphragm.js`): the ceiling and the floor are taken whole, without the stairs opening, a hatch or an interior
  wall that interrupts them; chords over the walls are checked only for the straps of an open roof. Straps are calculated for trusses on one
  gable or mono-pitch roof; other roofs without a ceiling are an error. The upper storey under a tie roof is left to the engineer (a message says so).
- **Automatic OSB** is 11 mm the clear widths in the plan editor do not know of: choose the OSB there for exact widths.
- **Garden shed**: racking, the top plates, overturning, uplift and piers are calculated, its studs, boarding and shingles under wind are not.
  A shed deeper than about 3.4 m fails on its gable plate: ask the engineer.
- **Post of a ridge beam or purlin beside a wall below**: where it comes down partly next to a wall, no post is made; the error says what to move.
- **Carport**: free-standing with a mono-pitch roof only. No gable roof; against a house use the extension with a lean-to roof; no closed storage
  part. Not calculated: a car hitting a post, drifted or uneven snow, a limit on the sway (reported only). Wide roofs in open terrain
  ask more than the bolted braces carry: an error. Piers are worked out in friction soil only; clay, silt and rock ask an engineer. The wind
  coefficients and post bases are from memory (`verify`).
- **Fixes** do not move walls; they offer beams, another section, pitch or template.

## Ground

- The frost depth is interpolated between four towns by Fgeo; settlement is not calculated; the bars are customary, not calculated.
- The ground is a plane through the four levels of the plot, without contour lines, rock or a survey; a retaining wall and stairs outside are not
  generated. The limits for fill, cut and the height of a block wall on a slope are choices, no standard gives them; the stability of the
  slope itself is not calculated.
- **Basement** ([foundation.md](foundation.md#basement)): unheated, under a rectangle, walls of reinforced concrete only. No block walls against
  the earth, no water pressure, no soft ground, no stair down. Soil values are assumed (friction soil, φ 30°), not from a survey.
  Crack width, joints and the joint between wall and footing are the engineer's; a plate heavier than 100 kg / 15 kN is not covered.
- The sewer in the ground is one straight fall; a shaft or a pump is named, not made. Water follows the ground at its frost-free depth.
- The routes of pipes in the ground are a proposal; septic tank, well head and the drains under the slab are the installer's.

## Services and finishes

- Conduits are drawn room by room; circuits live in home_electrical_plans ([electrical.md](electrical.md)), without a third floor.
- The pipes under a shower cabinet are shifted on site.
- Wood stove on the ground storey with a straight steel chimney only: no masonry chimney or outlet through the wall.
- A terrace is a rectangle in front of one wall; its steps and railing are not generated, and two of them do not share a corner.
- Daylight is checked by the 10 % of glass of SS 91 42 01, not by the daylight factor; a window is side-hung or tilts and turns, never sliding or folding.
- A sauna is a room inside a heated house. There is no template for a sauna building outside (its insulation, foundation and frost are not
  sized), no wood-fired heater, and one maker's range of heaters up to 14 m³. Points of an electrical plan inside a sauna are not checked,
  the budget counts its paint and trim as in any room, and its joists have a largest span from practice, not a calculation. Under a sloping ceiling its height is that of the lowest
  corner, so a room with a knee wall gets no sauna. The guard rail of the heater, duckboards and the trim of its door and windows through the lining are not counted.
  The choice of the vents knows the proposed furniture, not yours. Their holes are named but not taken off in the racking of the walls. They are not checked against the fire or sound classes of the walls.

## Fire, moisture and energy

- Moisture: condensation in January and the place of the vapour barrier; no mould over the year, no summer in a crawl space, no cold attic by
  hour. The app says so in an info (`moisture.scope`, `.attic`, `.crawl`).
- A garage in or against a home: the app names what must be EI 30, but does not design the ceiling, the door or the penetrations.
- The way out through a window: the ground under it and the handle are not checked. Two ways out are asked on the ground storey too, more
  than BFS 2024:7 7 kap. 11 § asks of a dwelling. A wood stove in a sauna gets no message.
- The electric heater of an exhaust air heat pump: no monthly temperatures per municipality; they are estimated from Fgeo.

- Paint, floor finish, skirting and the filling of the joints inside are in the budget, not on the shopping list; the last steps say so.
- The cover batten nails (35 per m², Svenskt Trä as quoted by a search result) look high for battens c/c 600; the source itself was not read.

## Climate impact of the materials

- Only the manufacture (A1–A3) of what is bought, to compare variants with; it is no *klimatdeklaration*. The generic factors are
  the typical values of Boverkets klimatdatabas 02.07.000, taken from its workbook; four of single products (crushed stone, trusses, tiles) were read
  in search results and are `verify` (`rules/carbon.yaml`).
- No factor was found for installations, pressure-treated timber, the EPS edge element of a slab, garage doors, wood-fibre wind boards, tile adhesive
  and small metal parts; the table names them and their share of the price. The comparison gives no difference between two designs of which
  only one has such a material (from 1 % of the price).
- Mineral wool is counted as glass wool; stone wool has more than twice the impact per m³. Trusses are weighed from the drawn members.
