# Outside: cladding, gutters, roof safety, fire and the permit set

Part of [variants.md](variants.md).

## Cladding, eaves and wind barrier

- **Cladding** (`building.cladding`, `facade.js`, `nailers.js`): standing boards 22 × 120 with cover battens 22 × 45 (*lockläktspanel*) on
  level battens 28 × 70 c/c 600, or `lying` boards on upright battens (Svenskt Trä, AMA Hus 18 HSD.16). A side higher than a board gets a
  level joint with a drip flashing. Corner boards 22 × 95. `building.paint`: `primed` or `falu` (*slamfärg* on sawn boards).
- **Outside of the eaves** (`roof.eaves`): `open`, or `boxed` (*inklädd takfot*) with a ventilation gap of 20 mm; where joist ends stick out
  past the wall the boards lie level under them.
- **Wind barrier** (`building.windBarrier`): exterior gypsum 9 mm, or a foil (*vindduk*), which does not brace and does not count for EI 30.
- **Trim** (`openingtrim.js`): casings, flashings, strip insulation, sealant, linings and packers as amounts. **Ridge** (`ridgecaps.js`):
  tiles on a ridge batten, or a folded cap.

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
plasterboard. The other building counts as a wall along the whole side.

## Building permit set

`output/permitset.js`, `permitviews.js`, `permitsite.js`, `permitdoc.js`, `rules/permit.yaml`; checklists of Södertälje, Alingsås and Torsby.

- **Building height** (*byggnadshöjd*, PBF 1 kap. 3 §): from the mean level of the ground beside the house to where the facade meets a 45°
  plane that touches the roof; nearer than 6 m to the road from the mean level along that boundary (`site.road`, `site.plot.levels`).
- **Plot** by its width and depth, or by its boundary points (`site.plot.points`, `core/plot.js`) typed from the *nybyggnadskarta*, with the
  house at `site.plot.house`; a house over the boundary, too few points or crossing sides give a warning.
- Drawing the house on the municipality's own map is left to the user: that map is ordered from the municipality.
