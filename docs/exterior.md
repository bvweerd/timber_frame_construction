# Outside: cladding, windows, gutters, roof safety, fire and the permit set

Part of [variants.md](variants.md).

## Cladding, eaves and wind barrier

- **Cladding** (`building.cladding`, `facade.js`, `nailers.js`): standing boards 22 × 120 with cover battens 22 × 45 (*lockläktspanel*) on
  level battens 28 × 70 c/c 600, or `lying` boards on upright battens (Svenskt Trä, AMA Hus 18 HSD.16). A side higher than a board gets a
  level joint with a drip flashing. Corner boards 22 × 95. `building.paint`: `primed` or `falu` (*slamfärg* on sawn boards).
- **Outside of the eaves** (`roof.eaves`): `open`, or `boxed` (*inklädd takfot*) with a ventilation gap of 20 mm; where joist ends stick out
  past the wall the boards lie level under them.
- **Wind barrier** (`building.windBarrier`): exterior gypsum 9 mm, or a foil (*vindduk*), which does not brace and does not count for EI 30.
- **Trim** (`openingtrim.js`): casings, flashings, strip insulation, sealant, linings and packers as amounts;
  window boards and threshold flashings as whole lengths, the insect mesh of the cavity, and the trim of the garden shed. **Ridge** (`ridgecaps.js`):
  tiles on a ridge batten, or a folded cap.

## Windows and doors

`windowrules.js`, rule `framing.house.windows`; the result is `layout.windows` and the sheet *Windows and doors*
(`output/windowschedule.js`): every unit with its size, sill, hinges, U-value and what to order it with.

- **Way out in a fire** (BFS 2024:7 26 §, 7 kap. 14 and 16 §§): every storey needs a window with a free opening of 500 × 600 mm, together
  1500, at most 1200 above the floor and 5 m above the ground (or two outer doors on the ground storey); none is a warning, a bedroom
  without one an info. The free opening is taken 110 mm less than the hole (practice). `escape.js`: a window does not count over a lower
  roof or canopy, in a sauna, or, more than 2 m above the ground, in a room open to the stairs (the floor is searched from the stairs
  opening; walls and doors stop it, a passage does not). Not checked: the ground under the window, the handle.
- **Glass** lower than 600 mm: safety glass, laminated where the fall is more than 2 m (BFS 2024:9 30–31 §§). **Children** (4 §): a catch on
  windows with a fall over 2 m and a sill under 1.8 m, roof windows too.
- **Daylight**: glass of 10 % of the floor (SS 91 42 01) for the daylight factor of BFS 2024:8 4 kap. 1 §, over half of the living area.
- **Heat of the sun** in summer per room: 800 W/m² × g × glass ÷ floor (560 over two directions; Miljöbyggnad 3.1, bronze 38 W/m²),
  with the shading that would bring it down. An info; a warning where a screen outside is not enough. Roof windows count as upright.
- **Tilt and turn** (kipp-dreh, inwards; `opening.opens: 'tilt_turn'`, `hinge` left or right): a unit of its own with U 0.8. A warning over
  1650 × 2600 mm, 3 m² or a width of 1.5 × the height (product data of MACO). Not for a fire-rated window (fixed) or one in an attic gable.
- **External screen** (zipscreen; `opening.screen`, `screens.js`): on a window or a glazed door, bought with its guides and motor, drawn in 3D
  and the elevations, and counted in the check on summer heat as closed. A warning outside the widths of the product, on a door
  without glass, and where the window opens outwards and so against the closed screen.

## Terrace and canopy

`terrace.js`. **Terrace** (*altan*): `wall.terrace` (its depth, `terraceFrom`/`terraceTo` along the wall), rules `house.terrace`. Decking
28 × 120 on treated joists in hangers between double beams on concrete piers, free of the facade; sized for 3.5 kN/m² (balconies, BFS 2024:6
tabell 4:1) or the snow, in service class 3, with the fewest piers that pass. Over 500 mm above the ground it asks for a railing (not generated).
Its sheet *Terrace* (`output/terracedrawing.js`) shows the piers, beams and joists with their dimensions. **Canopy** (*skärmtak*): `opening.canopy`, a bought unit; its snow load is held against the snow that drifts and slides from the roof above.

## Solar panels

`solar.js`, setting `roof.solar` ({ slopes: best | all, kw }), rules `house_roof.solar`: panels of 440 W in rows, standing or lying, 300 mm
from the edges and clear of what stands on the roof. Their weight, 0.15 kN/m², is in the dead load of the whole roof, but not where that
load holds the roof down against the wind. The yield is an estimate without shade; it is not in the energy number.

## Gutters and roof safety

`layout.drainage`, `layout.roofSafety`; rules `house_roof.drainage` and `roof_safety` (sources: Lindab, Wibe, TJB, BFS 2024:9).

- **Gutters** by the roof area that drains into them: 50 m² 100/75, 100 m² 125/90, over that 150/100; brackets c/c 600. `roof.gutters`
  chooses a size (too small: a warning) or `none`; `roof.leafGuards`.
- **Downpipes**: one for at most 10 m of gutter, clear of windows, doors and corner boards. `roof.downpipeOutlet`: `spout`, or `ground`: into
  a stormwater pipe to a soakaway (*stenkista*) of cassettes at the lowest corner of the plot – a proposal, the municipality may ask otherwise.
- **Roof ladder** to the ridge; up to 4 m eaves height a loose ladder with a stop, above that a fixed wall ladder with a back cage (BFS
  2024:9 17–18 §§). **Walkways** (*takbrygga*) from it to each hood and chimney more than 600 mm away; over the ridge, past dormers and on
  wings a ladder of their own. The distances are practice.
- **Snow guard** over an entrance under eaves steeper than 18° (24 §).

## Fire separation towards another building

`site.neighbour: { distance, side, small }` (`fire.js`): nearer than 8 m, BFS 2024:7 6 kap. 5, 7 and 10 §§. EI 30 in the facing wall, at most
1 m² of openings without a class at 2–5 m, 4 m² at 5–8 m, none under 2 m; an outbuilding of at most 15 m² is free. A wall passes with 95 mm
stone wool and gypsum on both faces (`ei30`, `verify`); an opening can be marked `fireRated`. The gable triangle of a cold attic gets wool and
plasterboard. The other building counts as a wall along the whole side. An annex or garage over 15 m² without `site.neighbour` gets an info.

**A garage in or against a home** (`fire.js` `garageFire`): a fire compartment of its own, normally EI 30 (5 kap. 26 §). A warning names the
walls, the ceiling, the doors and the penetrations between them, and whether each wall's build-up can be EI 30. Nothing is changed for it.

## Building permit set

`output/permitset.js`, `permitviews.js`, `permitsite.js`, `permitdoc.js`, `rules/permit.yaml`; checklists of Södertälje, Alingsås and Torsby.

- **Building height** (*byggnadshöjd*, PBF 1 kap. 3 §): from the mean level of the ground beside the house to where the facade meets a 45°
  plane that touches the roof; nearer than 6 m to the road from the mean level along that boundary (`site.road`, `site.plot.levels`).
- **Plot** by its width and depth, or by its boundary points (`site.plot.points`, `core/plot.js`) typed from the *nybyggnadskarta*, with the
  house at `site.plot.house`; a house over the boundary, too few points or crossing sides give a warning.
- Drawing the house on the municipality's own map is left to the user: that map is ordered from the municipality.
