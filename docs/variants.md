# Variants (phase 9)

Every variant is a template in the app (*Template*) and a case in `npm run check` (no error, no warning at its
defaults), `npm run sheets` (the A3 set) and `npm run ui`. The generators are the same as for the reference house;
a variant only adds what that building needs. Rules and sources are in `rules/` (`verify: true` where a value is
practice or still to check).

| Template | Size | What is special |
|---|---|---|
| House (floor plan) | 12.0 × 10.0 m, 1 storey | the reference house ([reference-house.md](reference-house.md)) |
| House on a crawl space | as the reference house | *krypgrund*: block foundation wall, sill, glulam beams on piers, timber floor by calculation |
| House, two storeys | 9.6 × 7.2 m, 2 × 69 m² | *tvåplansvilla*: intermediate floor, stairs opening, upper walls on the floor |
| House, storey and a half | 9.6 × 7.2 m, 69 + 69 m² | *1½-plansvilla*: knee walls of 1200 mm, sloping ceiling, windows in the gables |
| Attefallshus | 5.9 × 4.8 m, 29.6 m² | a small house to live in: *byggnadsarea* ≤ 30 m², ridge ≤ 4.0 m (PBL 9:4 a) |
| Garage (attefall) | 5.8 × 4.9 m | unheated (service class 2), walls 45 × 95, sectional door under a header by calculation |
| Extension | 4.2 × 3.2 m | *attefallstillbyggnad* ≤ 15 m² against an existing wall (`existing: true`); energy by element U-values |
| Garden shed | 3.6 × 2.5 m | the *friggebod* of phase 1, equal to Buildplans' `tuinhuis` |

## Two storeys and a storey and a half

**Model.** The ground storey is the building itself (`building.walls`, `openings`, `rooms`). An upper storey is
`building.storeys[0] = { id, wallHeight, walls, openings, rooms, stairs: { x0, y0, x1, y1 } }`. Its exterior walls
follow the outline of the ground storey (an overhang or a smaller upper storey is an error: not generated yet); its
walls have their own ids. In the editor (tab *Edit plan*) the buttons *Ground floor / Upper floor* switch the storey;
the walls below are shown dashed, and *Stairs opening* draws the opening as a rectangle. The form has *Storeys*
(one, two, 1½) and *Upper wall height*; the openings table lists the openings of every storey, an upper window can be
marked *gable*.

Upper walls of at most `house.storey.knee_wall_max_mm` (1600) are **knee walls**: the storey has a sloping ceiling
under the rafters, so the roof must be *rafters on a ridge beam* (an error with trusses). Choosing 1½ in the form sets
that roof structure and says so.

**Intermediate floor** (`generate/house/storey.js`, rules `framing.house.storey`):
- Joists span between the exterior walls and the load-bearing interior walls of the ground storey (the bands of the
  crawl-space floor, `crawl.js bands`). One depth and spacing for the whole floor, the smallest of 45 × 170/195/220
  at c/c 600/400/300 that passes EN 1995-1-1 in bending, shear, bearing, deflection and the 8 Hz of 7.3.3, within a
  stock length. A span that no joist manages is an error that asks for a load-bearing wall or a glulam beam.
- The interior walls that carry the floor become load-bearing (an info message names them); their studs and headers
  take the line load from above (floor, upper wall, roof) in the combination *snow and floor*.
- Rim joists on the top plates of the exterior walls; joists butt over interior walls with nail plates.
- The **stairs opening** is checked against BBR 8:232 (free width ≥ 900, length for a straight stair with rise 180,
  going 250 and 2000 headroom): warnings. Trimmers and headers (*växlar*) are sized by calculation (2 or 3 × 45),
  in joist hangers; tail joists to the supports; a railing around the free edges (BBR 8:2321).
- A post of the ridge beam on an upper wall goes down through the floor on squash blocks to a wall of the ground
  storey and on to the foundation; without a wall under it: an error. The studs under a post are sized by calculation
  in each storey (`studPack` in `structure/timber.js`: compression with buckling over their real length – up to the
  beam in an interior wall under the sloping ceiling – and bearing on the bottom plate), from as many as the post is
  deep up to `post.max_studs` (rules/structure.yaml, practice); the top plate under the beam runs over the whole
  pack. The posts are numbered along the beam (ridge post 2 on wall j1) in the messages, on the roof framing plan
  (K-01: rafters, beam with its spans and joints, a legend of the posts) and in the section (A-03). `check` runs both
  storey templates at sk 2.5 and 3.0 without errors.
- Layers: 22 mm floor chipboard, 95 mm mineral wool for sound, the ceiling of the room below (battens 28 × 70 c/c 300,
  13 mm gypsum); insulation and the vapour barrier strip at the rim joist.

**Upper walls** stand on the floor (bottom plate screwed through the boards into the rim joist or a joist every
300 mm). In a 1½ storey the interior walls run up to the sloping ceiling: their top plates follow the underside of
the rafters (`w.top`, `roof.js ceilingLine`), studs get a sloping top cut, and a gable window above a knee wall is
framed with the gable studs (`gable: true`).

**Checks.** Racking per storey (the upper storey slides on its bottom-plate screws, `anchors.floor_screw_shear`),
uplift on the top storey, studs per storey with the load from above, Atemp and heat losses over both storeys plus the
thermal bridge at the rim joist (ψ 0.02 W/mK, `physics.yaml`, `verify`).

**Drawings.** A-01 ground floor plan and A-01-2 upper floor plan (both show the stairs; the upper one dashed as an
opening), levels of the floor in the elevations and the section, K-02 the floor framing plan of the upper storey,
the wall drawings of both storeys (raked walls with their sloping members).

**Not yet.** An upper storey that is smaller or overhangs, dormers, a third storey, a winding stair, a beam in the
floor instead of a load-bearing wall (glulam by calculation), sound insulation by calculation (R'w, L'n,w).

## Crawl space, attefallshus, garage, extension

See the doc comments of the templates in `app/js/core/project.js` and the commits of phase 9. In short: the crawl
space gets a block foundation wall on a strip footing, a sill on sill seal anchored to it, glulam beams on concrete
piers where a span needs them, joists by the same calculation as the intermediate floor, vents and the floor
U-value by EN ISO 13370 9.3. The attefallshus and the garage are checked against the limits of the building type
(`rules/building_types.yaml`); the extension leaves the existing wall unbuilt and ends its walls and roof on it.
