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
- **Notch**: not for rafter pairs, which stand on the joist ends.
- **Snow drift** counts on the whole roof (on the safe side), not at a chimney or behind a dormer: no source asks it on a pitched roof.
- **Collar bolts**: the shear beside them counts with the bolts in the middle of the rafter.
- **Railings**: one bought per metre is checked as a handrail of 45 × 45, the rest is the maker's; the load on one baluster is assumed.
- **Racking**: a wind barrier on an insulation frame (`wall_double_parallel`) does not brace; an error asks for OSB.
- **Fixes** do not move walls; they offer beams, another section, pitch or template.

## Ground

- The frost depth is interpolated between four towns by Fgeo; settlement is not calculated; the bars are customary, not calculated.
- The ground of the permit set is a plane through the levels, without contour lines.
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
  Its vents and gap openings are not checked against the fire or sound classes of the walls.

## Fire, moisture and energy

- Moisture: condensation in January and the place of the vapour barrier; no mould over the year, no summer in a crawl space, no cold attic by
  hour. The app says so in an info (`moisture.scope`, `.attic`, `.crawl`).
- A garage in or against a home: the app names what must be EI 30, but does not design the ceiling, the door or the penetrations.
- The way out through a window: the ground under it and the handle are not checked. Two ways out are asked on the ground storey too, more
  than BFS 2024:7 7 kap. 11 § asks of a dwelling. A wood stove in a sauna gets no message.
- The electric heater of an exhaust air heat pump: no monthly temperatures per municipality; they are estimated from Fgeo.

## Climate impact of the materials

- Only the manufacture (A1–A3) of what is bought, to compare variants with; it is no *klimatdeklaration*. The generic factors are
  the typical values of Boverkets klimatdatabas 02.07.000, taken from its workbook; four of single products (crushed stone, trusses, tiles) were read
  in search results and are `verify` (`rules/carbon.yaml`).
- No factor was found for installations, pressure-treated timber, the EPS edge element of a slab, garage doors, wood-fibre wind boards, tile adhesive
  and small metal parts; the table names them and their share of the price. The comparison gives no difference between two designs of which
  only one has such a material (from 1 % of the price).
- Mineral wool is counted as glass wool; stone wool has more than twice the impact per m³. Trusses are weighed from the drawn members.
