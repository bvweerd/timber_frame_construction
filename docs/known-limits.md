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

## Climate impact of the materials

- Only the manufacture (A1–A3) of what is bought, to compare variants with; it is no *klimatdeklaration*. The generic factors are
  the typical values of Boverkets klimatdatabas 02.07.000, taken from its workbook; four of single products (crushed stone, trusses, tiles) were read
  in search results and are `verify` (`rules/carbon.yaml`).
- No factor was found for installations, pressure-treated timber, the EPS edge element of a slab, garage doors, wood-fibre wind boards, tile adhesive
  and small metal parts; the table names them and their share of the price. The comparison gives no difference between two designs of which
  only one has such a material (from 1 % of the price).
- Mineral wool is counted as glass wool; stone wool has more than twice the impact per m³. Trusses are weighed from the drawn members.
