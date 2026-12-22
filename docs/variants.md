# Variants

Every variant is a template in the app (*Template*) and a case in `npm run check` (no error, no warning at its
defaults), `npm run sheets` (the A3 set) and `npm run ui`. The generators are the same as for the reference house;
a variant only adds what that building needs. Rules and sources are in `rules/` (`verify: true` where a value is
practice or still to check).

| Template | Size | What is special |
|---|---|---|
| House (floor plan) | 12.0 × 10.0 m, 1 storey | the reference house ([reference-house.md](reference-house.md)) |
| House on a crawl space | as the reference house | *krypgrund*: block foundation wall, sill, glulam beams on piers, timber floor by calculation |
| House, two storeys | 11.4 × 7.2 m, 2 × 82 m² | *tvåplansvilla*: hall with a quarter-landing stair, office, bathroom, laundry with the heat pump, living room and kitchen with a passage; four bedrooms, bathroom and storage round a landing upstairs |
| House, storey and a half | 11.4 × 7.2 m, 82 + 82 m² | *1½-plansvilla*: the same ground floor; knee walls of 1200 mm, sloping ceiling; two bedrooms, office, bathroom in the corners, all with gable windows |
| Bungalow with a storage loft, Torsby | 13.2 × 8.8 m, 100 m² | *enplansvilla med förvaringsvind* towards passive-house level for Torsby (sk 3.5): walls 360 mm of wool, 600 mm loose-fill, 400 mm EPS, windows U 0.8, q50 0.3, FTX and an air/water heat pump; built on site with collar ties, no factory trusses; a storage floor with a loft ladder from the hall; three bedrooms, accessible bathroom, laundry off the hall ([below](#bungalow-with-a-storage-loft-torsby)) |
| Annex to live in | 5.9 × 4.8 m, 29.6 m² | *komplementbostadshus* without a permit: *byggnadsarea* ≤ 30 m² (45 m² with the other ones on the plot), ridge ≤ 4.0 m (PBL 9:4, since 1 December 2025) |
| Garage | 5.8 × 4.9 m | unheated (service class 2), walls 45 × 95, sectional door under a header by calculation |
| Extension | 4.2 × 3.2 m | *tillbyggnad*, permit-free up to 30 m² in all and under the ridge of the house, against an existing wall (`existing: true`); energy by element U-values |
| Garden shed | 3.6 × 2.5 m | the shed of phase 1, equal to Buildplans' `tuinhuis` |

### What you can build yourself

What each template buys as a ready structural part, and the choice that replaces it (settings, 2026-12-22; run with
zero errors at the default site). Site-built trusses always come with the message that a structural engineer checks
them.

| Template | Bought ready by default | Built on site instead |
|---|---|---|
| Reference house | factory trusses | `site_truss` |
| House on a crawl space | factory trusses, limträ floor beams 56 × 315 | `site_truss`; the floor beams stay limträ |
| Two storeys | factory trusses, limträ stair stringers | `site_truss`; the stringers stay limträ (below) |
| Storey and a half | limträ ridge beam and posts, stair stringers | rafters with the floor as tie (its own template); the stringers stay limträ |
| Storey and a half with purlins | as above, and limträ purlins | as above |
| Storey and a half, rafters on the floor | limträ stair stringers | – |
| Annex, garage, extension | factory trusses | `site_truss` |
| Bungalow, Torsby | nothing: rafter pairs on the ceiling joists with collar ties, sawn C24 only (6 m rafters), nailing plates and bolts | the default; site-built trusses (`site_truss`) as the option |

The quarter-landing stair is made on site, but of limträ stringers with housed treads. Cut stringers (`stairs: cut`) of
sawn timber only make a straight stair, and that does not fit these openings (1933 mm headroom, 590 mm in front of
the bottom step). Headers are made on site in every template at its default site (auto: 2–4 × 45). A **storage loft** fits over the
trusses of the reference and crawl-space house (12.8 m², 2.04 m under the ridge) and, low, of the two-storey house
(7.8 m², 1.33 m), and over the ceiling joists of the bungalow's tie roof (25.5 m², 1.28 m under the collars); the hatch goes into a hall or landing clear of walls unless the project places it; the roofs of the annex, the garage and the extension are too low or unheated for one.

## Rooms: the plan as a home

`rooms.js` checks every storey as a home, with warnings that name the rule (values in `house.rooms`, `verify: true`):
a bedroom of at least 7 m² and 2.4 m wide (practice after SS 91 42 21; under a sloping ceiling only the floor with
1.9 m headroom counts, SS 21054), a window in every living room, bedroom, kitchen and office (BBR 6:322; a glazed door
≥ 1200 mm counts), a door into every bedroom, bathroom, office and laundry, the stair in a hall or entrance on both
storeys, and with a heat pump (exhaust air, ground source, air–water) a laundry, technical room, storage or garage to
put it in. A laundry (`laundry`, `bathroom_laundry`) needs 1800 mm of wall for the washing machine, the dryer and a rack or
bench, 600 deep with 800 free in front (in a bathroom with laundry besides the 1.7 × 1.9 m of the bathroom), and its
door opens into the hall (a lesson of the bungalow: washing and the heat pump not through a bedroom or the living
room) – practice after SS 91 42 21.

**Circulation and accessibility** (values in `house.rooms`, `verify: true`). In a home (a living room, bedroom or
kitchen; heated; not an extension of an existing house) the entrance storey – the ground storey – is checked against
BFS 2024:12, which replaced BBR 3:1 (in force 2025-07-01; BBR only for cases begun before 2025-12-01, until
2026-07-01):
- a **hall** (`hall`, `entrance`) at least 1.2 m wide inside the walls on every storey (practice after SS 91 42 21),
  and on the entrance storey a free circle of Ø 1.3 m – the turning space of a wheelchair in a dwelling
  (1 kap. 6 §); a hall that is not a rectangle is checked for the circle only (`rooms.hallWidth`, `rooms.turning`);
- a **door** into every room of the entrance storey with a free passage of 0.76 m (1 kap. 6 §): the rough opening
  less about 110 mm for the frame and the open leaf, so a 9M door (opening ± 900) passes and an 8M door (± 800)
  does not. Only interior doors count (a patio door does not lead into the house); storage, garage, technical rooms
  and rooms without a door are left out (`rooms.doorWidth`);
- a **bathroom** (`bathroom`, `bathroom_laundry`) on the entrance storey (2 kap. 9 and 12 §§: one room for personal
  hygiene accessible, on the entrance storey of a home on several storeys), with at least 1.7 × 1.9 m of free floor –
  Boverket's figure for the smallest accessible bathroom under the former BBR 3:146, kept as practice since
  BFS 2024:12 names only the Ø 1.3 m circle and room for the fixtures (`rooms.bathroomEntrance`,
  `rooms.bathroomSize`). A fritidshus with at most two dwellings is exempt (PBL 8 kap. 6 §); the app has no flag for
  it, so the warning says so.

The upper storeys need none of this (2 kap. 12 §); BFS 2024:12 gives no minimum size for another bathroom. The app
asks at least 1.5 m wide and 2.8 m² there (practice, `verify`): shower, WC and basin with the floor to use them.

**Comfort** (practice and the wish of the user, not a rule; `main_bed_*` and `max_aspect` in `house.rooms`): one
bedroom takes a bed of 1800 × 2100 with 600 mm to walk on both sides and 700 at the foot (`rooms.mainBed`, houses from
50 m²), and living rooms, bedrooms, kitchens, offices and bathrooms are at most twice as long as wide (`rooms.aspect`).

`check` also furnishes every template (`tools/checks/permit.mjs`): each bedroom with a bed and a wardrobe, each bathroom
with shower, WC and basin, a dining table, and one double bed that is free on both sides. `check` asserts each warning on a plan that breaks it and that
the templates are clean, except the findings listed in `PENDING` in `tools/check.mjs` that wait for a change of the
template (docs/open-work.md).

## Two storeys and a storey and a half

**Model.** The ground storey is the building itself (`building.walls`, `openings`, `rooms`). An upper storey is
`building.storeys[0] = { id, wallHeight, walls, openings, rooms, stairs: { x0, y0, x1, y1 } }`. Its exterior walls
follow the outline of the ground storey (an overhang or a smaller upper storey is an error: not generated yet); its
walls have their own ids. In the editor (tab *Edit plan*) the buttons *Ground floor / Upper floor* switch the storey;
the walls below are shown dashed, and *Stairs opening* draws the opening as a rectangle. The form has *Storeys*
(one, two, 1½) and *Upper wall height*; the openings table lists the openings of every storey, an upper window can be
marked *gable*.

Upper walls of at most `house.storey.knee_wall_max_mm` (1600) are **knee walls**: the storey has a sloping ceiling
under the rafters, so the roof must be *rafters on a ridge beam* or *rafters with the floor as tie* (an error with
trusses). Choosing 1½ in the form sets the ridge beam (unless the tie roof is chosen) and says so.

**Intermediate floor** (`generate/house/storey.js`, rules `framing.house.storey`):
- Joists span between the exterior walls and the load-bearing interior walls of the ground storey (the bands of the
  crawl-space floor, `crawl.js bands`). One depth and spacing for the whole floor, the smallest of 45 × 170/195/220
  at c/c 600/400/300 that passes EN 1995-1-1 in bending, shear, bearing, deflection and the 8 Hz of 7.3.3, within a
  stock length. A span that no joist manages is an error that asks for a load-bearing wall or a glulam beam.
- The interior walls that carry the floor become load-bearing (an info message names them); their studs and headers
  take the line load from above (floor, upper wall, roof) in the combination *snow and floor*.
- Rim joists on the top plates of the exterior walls; joists butt over interior walls with nailing plates.
- The **stairs opening** is checked against BBR 8:232 (free width ≥ 900, length for the straight stair below with
  2000 headroom): warnings. Trimmers and headers (*växlar*) are sized by calculation (2 or 3 × 45),
  in joist hangers; tail joists to the supports; a railing around the free edges (BBR 8:2321).
- A post of the ridge beam on an upper wall goes down through the floor on squash blocks to a wall of the ground
  storey and on to the foundation; without a wall under it: an error. The studs under a post are sized by calculation
  in each storey (`studPack` in `structure/timber.js`: compression with buckling over their real length – up to the
  beam in an interior wall under the sloping ceiling – and bearing on the bottom plate), from as many as the post is
  deep up to `post.max_studs` (rules/structure.yaml, practice); the top plate under the beam runs over the whole
  pack. The posts are numbered along the beam (ridge post 2 on wall j1) in the messages, on the roof framing plan
  (K-01: rafters, beam with its spans and joints, a legend of the posts) and in the section (K sheet). `check` runs both
  storey templates at sk 2.5 and 3.0 without errors.
- Layers: 22 mm floor chipboard, 95 mm mineral wool for sound, the ceiling of the room below (battens 28 × 70 c/c 300,
  13 mm gypsum); insulation and the vapour barrier strip at the rim joist.

**Stairs** (`generate/house/stairs.js`, rules `framing.house.storey.stairs`; `building.stairs`: `site`, the
default, limträ stringers with housed treads; `cut`, cut stringers of konstruktionsvirke on stud walls; or `bought`, a ready stair as an item). A straight stair built on site in the opening:
- **Rise and going** from the floor-to-floor height (top of the slab to the top of the floor boards): the shortest
  flight with a rise of 170–200 (Boverket, Handledning trappor 2011: 0.17–0.21 in one-family houses), a going of at
  least 250 (BBR 8:232 allmänt råd) and 2 · rise + going 600–630 (practice). 2742 mm gives 15 × 182.8 / 250 (615.6).
- **Where it runs**: from the end of the opening where it arrives upstairs (`stairs.top`: `x0`, `x1`, `y0`, `y1` or
  auto) along the long side of the opening and down beyond it. Auto takes the end with the most free floor at both
  the top and the bottom (to a wall, ≥ `landing_min_mm` 700, practice); a flight that runs into a wall of the ground
  storey, too little room at an end, a free width under 900 or less than 2000 mm headroom under the floor edge is a
  warning – a chosen end is kept, never swapped.
- **Stringers** (*vangstycken*), checked by EN 1995-1-1 as inclined beams (cat. A stairs, qk 2.0 kN/m², EN 1991-1-1
  table 6.2 with EKS):
  - `cut`: cut stringers (*sågade vangstycken*) of konstruktionsvirke 45 × 220 C24: seats and risers sawn out, the
    treads glued and screwed from above onto the seats (holes plugged). The cut leaves a throat of ± 72 mm; a
    free-spanning cut stringer needs ≥ 127 mm and spans ≤ 1.8 m (AWC DCA 6, practice), so each stringer stands on a
    stud wall (*trappvägg*: bottom plate 45 × 95 anchored to the floor, studs c/c 600, a sloping top plate screwed up
    into the stringer) – the usual way, and a closet under the stair once clad. One angle bracket to the header. In
    the model a cut stringer is its throat plus a tooth per tread (`of` the throat: one board in the lists).
  - `site` (default): housed treads (*inspårade plansteg*), as a joiner makes them: limträ GL30c stringers, a routed
    housing of 12 mm for each tread end, the tread glued in and screwed through the stringer into its ends (plugged),
    the treads and child-safety strips tie the stringers (no tie rods). Across the stringer a tread takes depth · sin α + thickness ·
    cos α; with 20–50 mm of wood above the nosing and 15 below the tread that is ± 233–253 mm at 36° and a 280 deep
    tread (BBR: going ≥ 250), so 56 × 270 (45 × 220 is too shallow). A steeper stair with shallower treads (a Dutch
    stair: 220 × 40 at ± 45° takes ± 184 mm) does fit a 225 board.
- **Treads** (*plansteg*) 40 mm ripped from limfog furu 40 × 625 × 3010 (Bauhaus), taken as C14 and checked for qk
  and for Qk 2.0 kN at midspan (local, 6.2.1 (4)); a child-safety strip under every nosing so the open rise is under
  100 mm (Boverket, barnsäkerhet). Angle brackets to the header and the floor; a railing along the open sides, a
  handrail where a side is against a wall. The cutting plan rips two treads side by side from one board (`rip_lanes`).
- **Quarter landing** (*kvartsvilplan*, `stairs.shape: 'quarter'`, with `site` only; `stairs.turn` left/right/auto,
  `stairs.landing` the risers below it or auto; `stairquarter.js`): the upper flight arrives as before, a square
  landing as wide as the stair (BBR 8:232) sits at its foot and a short lower flight turns 90° off it. Auto takes the
  highest landing (fewest risers) with no wall in the way, ≥ 2000 mm headroom along the walking line outside the
  opening and ≥ 700 mm in front of the bottom step; otherwise a warning, and a chosen turn or landing is kept. The
  landing is a frame of 45 × 220 rims and a middle joist (ripped when it stands lower; checked as a joist), posts
  45 × 145 at the free corners when it stands above the floor, angle brackets to the floor, a deck of limfog strips
  screwed from above (plugged). The upper stringers stand on the landing rim; the lower ones run from the floor to it.
  Two-storey template: 2 risers below the landing at 366 mm, 13 above, turning right, headroom 2093 mm.
- **Drawing** K-0n *Stair*: a side view (rises and goings, the floor edge with the headroom, the stringer cuts), a
  section across a tread with the free width, the cut list and notes; the plans show every tread and the walking
  line with the arrow up.
- **Templates**: the two-storey house and the 1½ houses have the stair in the hall along the middle wall (opening
  x −1350…1710, y −1110…−60, `top: 'x1'`): it arrives upstairs at the east end on the landing, the landing and the
  short lower flight at the west end turn towards the front door.
- **Against a wall**: an edge of the opening may lie at the face of the wall that carries the joists (or inside it):
  no tail joists on that side, a single 45 edge header in joist hangers on the trimmers, the stringer screwed through
  the board into each stud it crosses (2 × 6 mm a stud) – the template's opening lies so against the middle wall.
  Between the face and 300 mm is an error: no room for a header with its tail joists (`storey.js`, practice).

**Upper walls** stand on the floor (bottom plate screwed through the boards into the rim joist or a joist every
300 mm). In a 1½ storey the interior walls run up to the sloping ceiling: their top plates follow the underside of
the rafters (`w.top`, `roof.js ceilingLine`), studs get a sloping top cut, and a gable window above a knee wall is
framed with the gable studs (`gable: true`).

**Checks.** Racking per storey (the upper storey slides on its bottom-plate screws, `anchors.floor_screw_shear`),
uplift on the top storey, studs per storey with the load from above, Atemp and heat losses over both storeys plus the
thermal bridge at the rim joist (ψ 0.02 W/mK, `physics.yaml`, `verify`).

**Drawings.** A-01 and A-01-2, the plans of both storeys with the stairs, levels of the floor in the elevations and the
section, on the K sheets the wall framing plan of each storey and the floor framing plan of the upper one,
the wall drawings of both storeys (raked walls with their sloping members).

What is still missing: [open-work.md](open-work.md).

## Rafters with the floor as tie (sparrtak)

Template *House, 1½ with rafters on the floor* (`storeyAndHalfTie`), roof structure `rafter_tie`
(`generate/house/tieroof.js`). The usual self-built roof of a 1½ house, as strong as a truss because it closes the
triangle: the rafter foot stands on the end of a floor joist of the upper storey, which takes the thrust like the
bottom chord of a truss. No ridge beam and no posts, so the interior walls carry no roof and the slab needs no pads.

- **Geometry.** The roof starts at the top of the joists: the underside of the rafters passes through the outside of
  the wall frame at the top of the joists. The joists run past the eaves walls by depth / tan(pitch) and are cut along
  the underside of the rafter (the heel); the rafter sits on that cut in the plane of the joist, nailing plates on both
  faces and a screw from above; the pair is joined at the ridge with a nailing plate on each face. Instead of the rim joist
  along the eaves: blocking between the joists on the top plate. A joist anchor (takstolsankare) at each joist end.
  The rafters stand on every joist (and trimmer); the gable rafters lie on the sloping top plates of the gable walls.
- **Upper storey** (`tieStorey`). The eaves walls of the plan move in to where the sloping ceiling is at their height
  (the knee height, 1200 in the template): they become knee walls – partitions, not load-bearing, the interior
  build-up; a window in them is an error (it needs a dormer; a roof window is not generated). Interior walls across the
  ridge end on them; a wall along the ridge behind them is an error. The gable walls run up to the rafters (raked
  top plates, `w.top`); their frame stops where the rafters come within 200 mm of the floor, their outer layers run
  on to the corner. Gable windows are ordinary windows of the gable walls.
- **Calculation.** A rafter pair is a three-hinged frame (`threeHinged`): thrust H = (W1 + W2) D / 8r, the foot
  reaction, the shear at the ridge (W2 − W1)/4. The rafter is a strut with bending (EN 1995-1-1 6.3.2, buckling over
  its length) plus shear and deflection; the joist is checked in tension with the bending of the floor and with the
  bending from the rafter foot over the wall plate (6.2.3).
- **Nailing plates** (*spikningsplåt, hålplåt*, 100 × 300 × 2 with anchor nails – *ankarspik* – 4.0 × 40; not the
  toothed *spikplåt* that only a truss factory can press in). `structure/nailplate.js` puts a nail in every second hole
  where the wood around it is enough (60 mm to a loaded end, 40 to another end, 20 to an edge), shares the lines of
  holes out over the two faces so the nails pass each other in the 45 mm member, and calculates the group with n_ef
  and the moment of its eccentricity: 1.66 kN per nail (EN 1995-1-1 (8.10), characteristic, C24). The heel takes the
  whole force along the bevel, N = H cos + V sin, not only the thrust; the butt joints the thrust, the ridge the shear
  under unbalanced snow (EN 1991-1-3 5.3.3). As many plates as the force needs (`generate/house/nailplates.js`); the
  nails are on the shopping list and the pattern of every joint on the sheet *Nailing plates of the rafter pair*
  (`output/nailing.js`). Values and sources: `connections` in rules/structure.yaml.
- **Over the stairs and the walls.** Over the stairs opening the
  rafters stand on tail joists: the headers are checked sideways for their thrust and get a third or fourth ply when
  they need it; the trimmers tie the eaves. The eaves walls of the ground storey carry the roof (half the span plus
  the overhang) with the floor.
- **Collar ties** (*hanbjälkar*, `roof.collar`, on in the template; `roof.collarCeiling` the ceiling under them,
  default 2400 – BBR 3:311 room height, a lower one is a warning; `collar.js`): a board 45 × 145…220 beside each
  rafter pair towards the middle of the house, its ends cut along the top of the rafters, bolted to each rafter
  (M12, 2–4, 7 d apart, by calculation); a flat ceiling under them (battens, vapour barrier, plasterboard), the
  insulation stays between the rafters up to the ridge, so the space above is warm. The pairs over a gable wall need
  none. With the collar the pair is statically indeterminate: a plane frame (`structure/frame.js`, stiffness method,
  the joist as an axial tie, hinges at the ridge and the collar bolts) for full snow, snow on one side and permanent
  load; the rafter segments in compression and bending over their own length, shear and final deflection; the collar
  in compression with buckling in the frame plane (held sideways by the ceiling battens) and bending from the
  ceiling; the bolts in single shear (EN 1995-1-1 8.6, Johansen). In the template the rafters drop from 77 % to 34 %
  and the bolts govern (91 %); the thrust in the joists grows (3.8 → 5.2 kN), because the collar pushes the rafters
  outwards. The rafter stays 45 × 220 anyway: the sloping ceiling needs 170 mm of wool and a 50 mm gap between the
  rafters (`vault_rafter_min_depth`, BBR 9:2), so the collar buys reserve – heavy snow, a wider house – rather than
  a shallower rafter. Interior walls across the ridge run up to the flat ceiling.
- **Dormers** (*takkupor*, `storeys[1].dormers`, one in the template; `dormer.js`, rule `house_roof.dormer`): a
  front dormer (*frontkupa*) with a shed roof in an eaves wall of the upper storey – its front wall stands in the
  facade on the floor edge, the window in it; the cheeks stand on doubled rafters (*växelsparrar*, bolted M12
  c/c 800) that land on doubled floor joists. The dormer roof is sheet metal at 7° (a low pitch keeps the dormer
  rafter top below the ridge: at 10° it met the main roof 163 mm from the ridge); its rafters run from the front top
  plate to an upper header (*övre växel*, 2–4 plies by calculation) in the rafter plane, where the short rafters to
  the ridge start. Under the dormer the floor joists stop at a floor header (*växel*) between the doubled joists, so
  the doubled joist pair is the tie of the trimmer rafters and takes the header loads. Calculation: the dormer rafters
  (snow at the dormer pitch), the short rafter pairs (three-hinged, propped by the header), the upper header (down and
  sideways, shear, deflection) and the trimmer pairs as a frame with the point loads of the header; the heel plates
  on the outer faces of the trimmer plies, the floor header sideways. Errors (the dormer is not built): too narrow for
  the window, closer than 600 mm to a gable or 1200 mm to another dormer, a wall across the ridge inside it, a dormer
  roof that meets the main roof within 400 mm of the ridge, trimmer joists in the stairs opening. Cladding and
  covering of the main roof stop at the dormer; the ceiling follows the dormer rafters. Not yet: a gable dormer
  (*sadelkupa*), a dormer set back from the facade, roof windows.
- **Limits.** One rectangular roof strip; the floor joists must span across the ridge; the overhang at least the
  joist end + 50; a rafter in one stock length from the eaves to the ridge (the template is 40°: at 45° a 7.2 m
  house needs a rafter over 5.4 m); doors only where the ceiling is high enough (near the middle). Racking of the
  upper storey goes through the roof boarding and the gables into the floor: an info message, the engineer designs it.
- **Drawings.** K-01 roof framing plan at 1:50 with position numbers and a legend (rafter, trimmer = doubled rafter,
  collar, dormer rafters, upper header, short rafters, cheek studs, floor header, with the number of pieces); K-02 the
  rafter pair (*sparrpar*) cut through a rafter: rafters, collar with its bolts, the nailing plates at the heel, the joist
  as tie, span, pitch and ceiling height; per dormer a sheet with its framing seen from outside and a section through
  a dormer rafter; the floor framing plan with the joist ends and the blocking; the section on the K sheets cuts through a rafter pair
  (`elevation.js`, `dormerdrawing.js`); wall drawings of the raked gables.

### One storey: the ceiling joists as tie (cold attic)

On a one-storey house (`rafter_tie` without an upper storey, `generate/house/ceilingtie.js`; the bungalow uses it)
the **ceiling joists** (*bindbjälkar*) are the ties – the usual self-built *sparrtak med kallvind*:

- **Ceiling joists.** Across the house in the planes of the rafter pairs, c/c 600 between edge joists on the gable
  walls; on the eaves walls and on every interior wall along the ridge under them (interior, not marked "not
  load-bearing", 300 mm or more from the eaves). Those walls become load-bearing (an info message names them): their
  studs, headers and the slab strip under them carry the ceiling (and, under the loft, the loft). Butt joints only
  over such a wall, nailing plates on both faces (one or two rows, by calculation); a piece is at
  most a stock length – 5.4 m, or 6 m in 45 × 220 (`structural_long`, Bauhaus "Regel Vida 45x220 6 m", 2026-12-22).
  A joist with no wall where it needs a joint, and a plan that is not one rectangle, are errors (`roof.ceilingTie`,
  `roof.tie`). Depth 170/195/220 by calculation (`rules: house_roof.ceiling_tie`): the ceiling (and over the bays of the
  storage loft its floor and imposed load) with deflection (EN 1995-1-1 7.2), and the joist as a tie in tension and
  bending (6.2.3) – the first depth that passes, a deeper one where it lets the raised foot give the full insulation
  or the joists come in stock lengths. The bay of the loft hatch is widened (no joist is ever cut).
- **Raised foot** (*upplyft takfot*, `roof.raisedFoot`: auto, 0 or a block depth; in the form *Raised foot*). A heel
  block (*fotklack*) 45 × 95…220 on the end of each joist, in its plane, from the rafter foot to 600 mm inside the
  wall, nailed with two plates on each face; the rafter sits on its bevelled top, so the roof is lifted by the block
  and the loose-fill keeps its full depth over the inside face of the eaves wall (50 mm air under the råspont). Auto
  picks the lowest block that gives the full depth and fits the overhang (block / tan + 50 ≤ overhang); if none fits
  a warning gives the depth that is left at the eaves (`roof.eaves`) and the block and overhang that would give the
  full depth. Without a block the joist end is bevelled under the rafter as on the 1½ house. The joist and the block
  are checked together over the wall (45 × (d + block) in tension and bending), the joist alone at the inner end of
  the block (the thrust at its top edge, eccentric by d/2), the plates block–joist in shear. Eaves blocking between
  the joists and between the blocks up to the rafters; the eaves are clad over the joist ends.
- **Collar ties** (`roof.collar`) over the cold attic: as on the 1½ house (`collar.js`) but with no ceiling hanging on
  them, at the height that leaves `attic_clear_mm` (1200) above the loft floor (or the insulation) and keeps the
  collar in a stock length. Bolts M12, else M16 (`collar.bolt_ds`), 2–4 per rafter in single shear; when that does
  not carry it, a **pair of collars**, one on each face of the rafters, bolted through all three in double shear
  (EN 1995-1-1 (8.7)). A brace (*hanbjälkssträva*) 45 × 95 along the ridge on top of the collars holds them sideways.
  The gable walls run up to the gable rafters with studs c/c 600 on the edge joists.
- **Storage loft** on risers on the ceiling joists, as over trusses (`loft.js`), its floor as wide as the rafters
  leave `min_free_height_mm` above it; the free height is measured under the collars. The joists under it are
  designed for it; the walls under them carry it (line loads into the slab).
- **Energy.** As over trusses: the loose-fill on the ceiling with the joists as its timber fraction (45 / 600), the
  hatch and the floor of the loft as elements of their own; the depth at the eaves is reported (info line
  *Insulation at the eaves*).
- **Drawings.** K-02 *Rafter pair with the ceiling joists as tie* (from the ceiling joists up: heel block, nailing plates,
  collar with its bolts, the joist as tie, span and pitch, the collar height); the section cuts through a pair.

### Option: an insulated storage attic (isolerat förråd, varm vind)

`roof.loft.kind: 'warm'` (Roof → Storage loft: *insulated storage attic*) under the same roof: rafter pairs on the
ceiling joists **with collar ties**, one storey. The default stays the cold storage loft. The roof space up to the
collars is inside the envelope; it is storage (*förråd*), not a habitable room: no daylight or room-height check, not
heated and not in Atemp (BBR 1:6: only spaces meant to be heated above 10 °C). Rules `house_roof.warm_attic` (verify).

- **The builder's detail** (Svenskt Trä Träguiden, Isover snedtak details): mineral wool between the rafters (rafter
  depth − 50 mm ventilated gap under the råspont, open at the eaves and the ridge), a cross-battened layer under them
  (*korsregling* 45 × d c/c 600, wool between) as deep as `target_u` (0.13) needs, the vapour barrier (*ångspärr*)
  inside it and plasterboard – **down to the wall plate, no knee walls**: the eaves triangle is inside and the floor
  runs from eaves wall to eaves wall; a knee wall would leave a cold triangle with its own floor, ceiling and hatch
  to insulate and seal. Over the collars a flat ceiling (battens, vapour barrier, plasterboard) with `collar_fill_mm`
  (500) loose-fill and a cold ventilated space up to the ridge. The gables up to that ceiling: wool between the gable
  studs (45 × 95) and the same cross-battened layer. The room ceiling under the joists keeps its plasterboard but
  gets no loose-fill and no vapour barrier (inside).
- **Collars** at `collar_clear_mm` (1900) under their ceiling above the attic floor, carrying the ceiling with its
  loose-fill (0.5 kN/m²); the bungalow gets a pair 2 × 45 × 145 with 3 × M12 per rafter in double shear, 75 %.
- **Floor** of floor chipboard 22 straight on the ceiling joists (no risers, no hatch well), on every joist whose
  span a 45 × 220 joist carries with the storage load (EN 1991-1-1 cat. A); a joist with a longer span (no wall
  under it close enough) stays unfloored and is reported. The hatch with its loft ladder needs no airtight frame.
- **Energy**: the slope, the collar ceiling and the gables replace the ceiling under the cold attic and the loft
  hatch. An info line and an `energy.warmAttic` message compare the heating need, EP and Um with the cold storage
  loft of the same house (computed with the same energy balance).

Bungalow, Torsby (sk 3.5, 2026-12-22): rafters 45 × 220 (170 wool between) + cross battens 45 × 145 → slope U
0.129 (83.4 m²); collar ceiling 500 mm loose-fill U 0.079 (41.3 m²); gables U 0.166 (24.4 m²). Floor 100.3 m² inside
the walls, of it 35.6 m² floored (9 of 23 joists: in the west part the joists span 5.1 m) and 41.3 m² with 1.9 m or
more under the slope and the collars. Heating need 4412 kWh/year against 3251 with the cold loft (+1161), EP 50.9
against 43.2 kWh/m² Atemp, Um 0.173 against 0.165 – the attic costs about a third more heat: a cold loft is the
better choice for storage, the insulated attic for storage that must stay dry and frost-free. Zero errors and
warnings at sk 1.5–4.5 (`tools/checks/loft.mjs`).


What is still missing: [open-work.md](open-work.md#1-self-built-roof-structures-as-strong-as-trusses).

## Site-built trusses (egenbyggda takstolar)

Roof structure `site_truss` (`generate/house/sitetruss.js`, solver `structure/truss.js`). The truss maker's W (Fink)
truss built on site: the same triangle, with plywood gussets nailed and glued on both faces instead of nail plates. As
strong when designed, more labour (a jig, many nails); factory trusses are usually cheaper and faster in Sweden, and a
structural engineer (*konstruktör*) designs or checks site-built trusses – a warning says so on every project that
chooses them.

- **Geometry.** Nodes on the centre lines: the heels (where the centre lines of the chords meet), the quarter points
  of the top chords, the ridge, the third points of the bottom chord; four webs. c/c 600 (`site_truss_spacing_mm`:
  smaller members and gussets than at 1200). A top chord longer than the stock is spliced square at its quarter
  point, a bottom chord at its third points – each splice under a gusset. A web longer than the stock is an error (a
  span that needs more panels). At an exposed gable a gable truss: the chords on the gable wall, studs c/c 600
  instead of webs, gussets on the inside face only.
- **Calculation** (`analyse`). The W truss with pinned joints is statically determinate: the forces follow from the
  node loads (roof and snow on the top chord by tributary length, the overhang at the heel, the ceiling on the
  bottom chord) for full snow, snow on one side and on the other (EN 1991-1-3 5.3.3), and the permanent load alone
  (kmod permanent). Checks: top chord in compression with buckling over the panel in the truss plane (the boarding
  holds it out of plane) with the bending of the panel or the eaves cantilever (EN 1995-1-1 6.3.2); bottom chord in
  tension with the bending from the ceiling (6.2.3); webs in compression with buckling out of the truss plane (the
  45 side) or in tension; nails per member end and face from the force over 2 · F_v,Rd (the glue not counted); the
  gusset across a member end; the nails fit in a gusset leg (spacing EN 1995-1-1 table 8.2 × 0.85 in plywood);
  final deflection of the bottom chord with creep and the slip of the nails (Kser, table 7.1; k_def doubled in the
  joints) ≤ span/300. The smallest chords (45 × 145 … 220), then webs (45 × 95 … 145), that pass. Values in
  `site_truss` of rules/structure.yaml (the nail capacity by hand from (8.6), plywood values indicative, `verify`).
- **Building it.** Members as timber parts in the cut list; gussets as plywood (*konstruktionsplywood P30* 15 mm,
  bought in whole sheets), ring-shank nails 2.8 × 50 (*kamspik*) and PU glue in the shopping list. The truss drawing
  (sheet K-02) shows one truss: members with section and cut length, the gussets dashed with the nails per member end
  and face, the node positions and the cut list. The cavity battens of the walls stop under the top chords.
- **Raised heel** (*förhöjd takfot*, Roof → Raised heel; `building.roof.heel` in mm, 0 = the ordinary heel). The
  underside of the top chord stands `heel` above the top plate at the outside of the framing, so the 500 mm of
  loose-fill keeps its full depth over the eaves wall (an info line gives the depth over the inside face of the wall,
  with and without the heel). Each end gets a heel post (*klack*) 45 × the bottom chord, its outside flush with the
  framing, standing on the square end of the bottom chord over the wall plate, and a heel diagonal (the *sträva*
  builders add to a raised truss foot) from the top of the post down to the bottom chord, run 2 × its rise and at least
  800; a web from its foot to the quarter point triangulates the end panel. Without the diagonal the heel would be a
  mechanism in the pin-jointed truss – the thrust of the top chord would have to bend the post. One plywood gusset on
  each face covers the post, the diagonal and the chord ends. Checked as the rest of the truss, plus the heel posts
  and diagonals in compression or tension, the bottom chord in compression perpendicular to the grain under the foot
  of the post (EN 1995-1-1 6.1.5, continuous support: the chord lies on the wall plate; the foot bears by contact, the
  nails there only hold it) and the nails of both ends fitting on the post and on the diagonal. The whole roof is
  lifted by the heel (`R.lift`: gables, ridge height, the cavity battens under the top chords); along the eaves the
  wind barrier and the cladding of the walls are carried up over the posts (quantities in the shopping list), the
  gap over them stays open for the ventilation of the attic. The truss drawing dimensions the heel and the cut list
  has the posts and diagonals. Heights 300–900 mm (`site_truss.heel` in rules/structure.yaml, `verify`): above 900
  the posts would need bracing out of the truss plane; a heel too low for a post over the bottom chord, or a diagonal
  that would reach past the third point (a short span), is an error.
  *Factory trusses* take the same setting since 2026-12-22: the whole roof is lifted, a heel post and a heel diagonal
  are drawn at each end and the truss order names the heel; the truss maker designs it.
- **The eaves of every truss roof.** The loose-fill runs out over the wall plate to the wind barrier and rises between
  the top chords to the ventilation gap (50 mm under the råspont); a **wind deflector** (*vindavledare*) between the
  trusses holds it there, folded down to the wind barrier and up to 150 mm over the loose-fill (`house_roof.eaves` in
  `rules/framing.yaml`, from the makers' sheets, `verify`; on the shopping list). The app gives the depth over the
  inside of the eaves walls (reference house: 248 of 500 mm with an ordinary heel), names the heel for the full depth,
  and counts the thin strip as an element of its own in the energy balance (its mean U; in the check of an extension
  against BBR 9:92 area-weighted with the rest of the ceiling). The templates keep the ordinary heel: with 400 mm the
  annex and the garage pass the 4.0 m ridge height, and the taller gables take the racking along y to 102 %
  (reference house, open coast) and 105 % (two storeys).
- **Details** (`output/details.js`, sheets D-02 and D-03, 1:10): the eaves, the foot of the wall on the slab, the
  gable and verge, and the window. Each is a crop of the generated model, so it follows the build-ups, the heel and the
  pitch; membranes, tapes, flashings and the window frame are drawn on it. A roof insulated between the rafters gets
  its own eaves detail; under a floor that is the tie the vapour barrier runs in strips between the joists. The window
  follows the Swedish installation guides (*Fönster & Dörrar Montage Underhåll*; Nordiska Fönster): outer part of the
  joint open and drained, strip insulation, sealant inside; the head flashing over the casing and behind the wind
  barrier, cladding and battens ending above it; the sill flashing from the groove in the frame.
- **Headers** stand tight under the top plate, on jack studs, flush with the inner face of the load-bearing layer; the
  rest of the depth outside them is mineral wool, so the header is no thermal bridge and stays on the warm side. That wool goes in
  while the wall lies flat, before the wind barrier, or is pushed up behind the header from the inside (a building step
  says so; practice, byggahus.se: slabs notched and pushed behind a let-in beam). The
  place in the depth is practice – TräGuiden ("Bärande väggar – generellt", read 2026-12-22) shows the beam on support
  studs but does not say where in the depth. A head on the flat, on cripple studs under the
  header, closes the opening. In a raked wall the header stays at the opening, with cripple studs up to the top plate.
- **Limits.** A free span from eaves to eaves (an interior support is an error: choose factory trusses for that);
  pitch 14–45° as for trusses; spans to about 12 m (the webs in one stock length).

## Purlins (åsar)

Template *House, 1½ with purlins (åsar)* (`storeyAndHalfPurlins`): the storey and a half with one purlin per roof
side – rafters 45 × 145 instead of a deep rafter, a lighter ridge beam – and three rooms along the back
(family room, dining and living, kitchen) with open passages; the walls between them stand in line with the bedroom walls upstairs, which carry the purlin posts down to the slab.
Roof structure `ridge_beam` with `roof.purlins` 1 or 2 (Roof → Purlins; `generate/house/ridgebeam.js`, continuous beam in
`structure/continuous.js`). Under the rafters of a ridge-beam roof one or two limträ purlins per roof side, from
gable to gable on posts, shorten the span of the rafters: shallower rafters, and the ridge beam and the eaves walls
carry less. The purlins need supports carried down to the foundation like the ridge beam – posts on the gable walls
and on the interior walls across the ridge, studs under them, a pad in the slab – so they add posts rather than
remove them.

- **Where.** At equal spans of the rafter in plan, moved by up to a quarter of a span (steps of 100 mm, `purlin` in
  rules/structure.yaml) to keep the posts clear of the doors and windows of the gable walls in every storey; a window
  in the gable itself (storey and a half) is avoided first, as the purlin would run through its head. An interior
  wall across the ridge carries a purlin where, on an upper storey, a wall of the storey below runs under the post;
  otherwise the purlin passes over it (the wall stops 20 mm under the beam, a backing stud under each end of that
  low part). When the purlin then fails, the error says where a wall of the storey below (at least
  `min_wall_below_mm`, 1200, in line with the wall above) would carry a post, and what the purlin would then be –
  stacked walls are the builder's answer before a column or a beam in the floor. In a room the purlin is the
  smallest section that leaves the headroom (a wider, shallower one) when one passes.
- **A post over a door or window** (also of the ridge beam) stands on the header of the opening, which is sized for
  the point load as well (P a b / L, its reaction and its deflection at midspan added to the line load; on the safe
  side), with as many jack studs each side as the post load needs (`openings.js postOverOpening`). The load goes down
  beside the opening: the king and jack studs, the studs under them in the storey below (or a header there in turn)
  and a pad in the slab under each side – not under the post. Between the header and the top plate post studs stand
  under the post. A post over a window in the gable stands on a header in the gable framing (2 × 45 or limträ in its
  depth) on jack studs, with studs under them in the wall; when the header does not fit under the purlin, the window
  is reported (make it lower or move it).
- **Calculation.** The rafter runs from the eaves wall over the purlins to the ridge beam as a continuous beam on
  rigid supports (three-moment equation, unequal spans included): its largest moment (never taken below q L² / 8 of
  its longest span), its largest shear and its largest reaction over a purlin size it (EN 1995-1-1 6.1.5–6.1.7,
  deflection as a single span, on the safe side). Its reactions are the line loads of the eaves walls
  (`s.eavesShare`, roofplan.js tributary), of each purlin and of the ridge beam (both sides). Each purlin is sized as
  a glulam beam from post to post (≥ 90 wide, no deeper than the room between the rafters and the wall plate, more
  posts on interior walls when one span does not pass), joints over the posts; its posts and their studs as the
  ridge posts. In a room under the sloping ceiling a purlin lower than 2.0 m above the floor gets a warning.
- **Building it.** A rafter longer than the stock gets a butt joint over a purlin with a nailing plate each side, from
  the eaves up as long as the stock allows; it is then continuous only between its joints (the calculation splits
  it there). Over each purlin a shallow notch (*hak*) or a wedge gives the rafter a full bearing; screws rafter –
  purlin and post – purlin with angle brackets as at the ridge. The roof framing plan (K-01) names the purlins
  (A, B on one side, C, D on the other), their spans and posts; the section labels a purlin.
- **Limits.** Purlins parallel to the ridge on a rectangular strip. A post on an upper storey needs a wall under it
  in the storey below (no column or floor beam yet). A purlin as solid timber is not offered yet.

## Bungalow with a storage loft, Torsby

Template *Bungalow with a storage loft, Torsby (passive level)* (`bungalowTorsby`, `?template=bungalow`, snapshot
`bungalow-torsby`): a one-storey house (*enplansvilla*) of ± 100 m² with a storage loft (*vind*, Dutch *vliering*)
for a plot in Torsby municipality (Värmland), built towards passive-house level. Values with their sources are in
`rules/` (`verify: true` where they are still to check); the numbers below are what the app computes (2026-12-22).

**Roof: rafter pairs with collar ties on the ceiling joists, built by the owner** (2026-12-22, the owner's wish: no
factory trusses and no plywood). The roof is a *sparrtak* (`rafter_tie`, collar ties on) on the ceiling joists as
ties – [Rafters with the floor as tie, one storey](#one-storey-the-ceiling-joists-as-tie-cold-attic). At sk 3.5:
rafters 45 × 220 C24 c/c 600 in 6 m lengths (5 953 mm from the eaves to the ridge – the overhang is 350 so that they
fit; 60 %, compression and bending under snow on one side), ceiling joists 45 × 220 c/c 600 on the eaves walls and
the walls along the ridge (68 %, deflection; as tie 72 % at the end of the heel block; thrust 15.1 kN per pair),
heel blocks 45 × 195 (the full 600 mm loose-fill over the eaves walls), collar ties 45 × 145 bolted with 4 × M16 to
each rafter (92 %; at sk 4.5 a pair of collars with 3 × M12 in double shear), 1 278 mm above the loft floor. For the
joists the plan got walls along the whole ridge: i1 (south of the corridor) from the hall to the east gable, i2
(north) from the west gable to the hall, with an open passage of 2.1 m between kitchen and living room; i1–i3 are
load-bearing 45 × 95. The loft hatch moved to the corridor (x 1700), where both walls carry the joists under the loft.
The site-built trusses below remain an option (Roof → structure: site-built trusses; with the earlier heel of 450
and overhang 500); a check keeps them clean.

**Why a storage loft over trusses, not a storey and a half.** A *vind* is an unheated attic for storage, reached by a
loft ladder; the house is one storey. The generators offer two ways to use the roof: the storey-and-a-half machinery
(knee walls, a floor, a sloping ceiling under rafters on a ridge beam or rafters on the floor) and a cold attic over
trusses. The first makes the roof space a heated storey – it counts in Atemp, needs a stair (BBR 8:232) instead of a
loft ladder, and puts the insulation in the slope, where a passive-house level needs far deeper rafters than the
45 × 220 the tie roof uses. The second keeps the passive-house logic simple: the thick insulation lies flat on the
ceiling (600 mm of loose-fill is cheap there), the attic above stays cold and ventilated. The owner builds the house:
so the template uses **site-built W trusses** (`site_truss`, c/c 600, plywood gussets, ring-shank nails – no factory
trusses) with a **raised heel** of 450 mm (the full 600 mm of loose-fill reaches over the inside of the eaves wall)
and a new **storage loft** (`roof.loft`, `generate/house/loft.js`); factory trusses work too (Roof → structure):

- **Where.** A W truss leaves one open space: the triangle between its two inner webs, which stand on the third points
  of the bottom chord and meet at the ridge. The floor goes there, between the webs with `web_clear_mm` (60) to spare
  at the height of the joists, over `bays` (4) whole bays of factory trusses, or as many bays of site-built trusses c/c 600 for the same length (8),
  beside the hatch – the joists in one stock length.
  At 35° and 8.8 m span that is 4.8 × 2.3 m (11.1 m²) with 2.47 m free height under the ridge (Boverket's 0.6 m for an
  attic one can use is met by far). A steeper roof gives more; the 27° of the reference house gives 1.6 m.
- **Building it.** Risers (*påbyggnad*) 45 × 95…220 on edge on the bottom chord of each truss under the floor, the
  deepest that keeps the floor at the top of the insulation, a nailing plate on each face at the ends and the middle (the
  riser stands on the 45 mm chord: no angle bracket has a seat); joists 45 × 220 along the ridge, truss to truss,
  c/c 600, screwed down into the risers (8 × 280); 22 mm floor chipboard. The loose-fill is blown in afterwards and
  runs on under the floor (585 of the 600 mm). The joists are checked by EN 1995-1-1 for a storage loft (qk 1.0 kN/m²,
  Qk 1.5 kN, Boverket category A; 7 %, bearing on the risers governs).
- **Hatch.** An insulated airtight loft ladder (*vindstrappa*, e.g. Fakro LWT 600 × 1200, U 0.51 W/m²K) in the
  ceiling of the bay next to the floor, in the hall: noggins 45 × 145 between the bottom chords at the ends of the
  hatch (angle brackets in the inner corners), a trimmer beside it, a hatch well (*sarg*) of OSB around it up to the
  top of the insulation so the loose-fill stays back; the vapour barrier taped to the hatch frame. A hatch on a wall
  below, or on a truss (it is drawn in the next bay), gives a warning.
- **Site-built trusses carry the loft in their design** (`sitetruss.js`): the floor's weight and the imposed load of
  a storage loft (per truss over the floor width) on the middle panel of the bottom chord, as node loads at the third
  points and as bending of that panel (the risers as a load of their length in its middle); a case "storage loft
  leading" (snow with ψ0) beside the snow cases (the loft with ψ0 = 0.7); the deflection with the loft's creep. A
  truss is never cut for the hatch: with trusses c/c 600 (555 mm clear) the bay of the hatch is widened to 700 c/c by
  moving the two trusses beside it apart, and every truss is designed for the widest tributary width. In Torsby
  (sk 3.5, raised heel 450) chords 45 × 170, webs 45 × 95; the bearing of the heel post on the bottom chord governs
  (93 %). A structural engineer checks site-built trusses before they are built (a warning says so).
- **Over factory trusses** the truss maker designs the bottom chords for the floor: the truss order says which
  trusses carry it, where, and with which loads; the hatch bay is named too. A loft under rafters (the roof space is
  the heated room) or on a plan with more than one roof strip is an error for now.
- **Energy.** The hatch is an element of its own (0.7 m², U 0.51), the ceiling under the floor has 585 mm.

**Headers made on site** (`building.headers: solid`, Openings → Headers in the UI, for every opening left on auto):
plies of 45 on edge screwed together from the outside (two rows c/c 300), 2 plies first, then 3 or 4 as fit in the
frame layer (4 × 45 = 180 in the 195 layer) – no glulam. The patio door of 2400 under sk 3.5 gets 4 × 45 × 220 C24
(89 %, bearing on the jack studs). When no solid header passes, an error names a narrower opening, more support or
glulam; it is never replaced quietly. Since the bungalow `auto` tries 2, 3 and 4 plies too before it buys glulam, so the patio doors of 2400
in the reference, crawl-space, two-storey and 1½ houses get 3 or 4 × 45 × 220 instead of limträ in the south; under
heavy snow (Norrland) or in a thin frame layer glulam comes back where no solid header passes. `solid` refuses glulam
altogether (an error instead), `glulam` asks for it.

**Site: Torsby** (`rules/climate.yaml`): snow sk **3.5 kN/m²** – the upper value of the range 2.5–3.5 that BKR 10
(BFS 2006:11, tabell 1a, note b: the upper value in higher terrain, in doubtful cases the highest) gives for the
municipality; read the current EKS snow map (figur C-2) for the plot before the trusses are designed. Wind vb **24 m/s**
(EKS map C-6, as Karlstad and Falun), terrain III. *fgeo* **1.2** for Hagfors and Torsby (BBR 9:2, BFS 2020:4, as
reproduced by Rockwool). The energy method of the app is BBR's: the heating need in the reference climate (Stockholm),
the requirement normalised with fgeo; the local need is shown as need × fgeo – so no Torsby climate file is needed. The
frost depth is not modelled: a slab on 400 mm EPS with an insulated edge is frost-protected in practice, the ground
insulation outside the edge (*markisolering*) is the engineer's (open work).

**Plan** (wall lines; the exterior line is the outside of the 45 × 195 frame, rooms inside the walls):

```
 north ┌─────w5──────┬────w6────┬────d1─────┬────w7─────┬─────────────┐
       │             │ Laundry  │           │           │             │
       │  Kitchen    │ + heat  d3   Hall   d4 Bathroom  │  Bedroom 3  w8
       │  (passage)  │ pump     │           │           │             │
 y=700 │             └──────────┘           └───────────┴─────d5──┬───┤
       w4      Living room             Hall / corridor        d8 Storage
 y=−700│                         ┌──d6─────────────┬────d7───────┴───┤
       │                         │  Bedroom 1      │   Bedroom 2      w9
       │                         │                 │                  │
 south └──────w1────────d2───────┴──────w2─────────┴──────w3──────────┘
     x = −6600       −3100 −1000 −300    1250    3000   3650  5000   6600
```

| Room | Inside (m) | m² | |
|---|---|---|---|
| Living room | 5.48 × 4.67 | 25.2 | with the dining table; patio door 2400 and a window to the south, a window west; open to the hall |
| Kitchen | 3.08 × 3.27 | 10.1 | window north, an open passage to the living room |
| Bedroom 1 | 3.70 × 3.27 | 12.1 | window south; a bed of 1800 × 2100 free on both sides |
| Bedroom 2 | 3.08 × 3.27 | 10.1 | windows south and east |
| Bedroom 3 | 2.53 × 3.28 | 8.3 | window east |
| Bathroom | 2.30 × 3.28 | 7.5 | accessible: free 1.7 × 1.9 m fits with WC, basin and shower; door 10M |
| Laundry and heat pump (*tvätt/teknik*) | 2.00 × 3.28 | 6.6 | off the hall (door d3): washer and dryer side by side, sink, drying rack, the indoor unit of the heat pump and the FTX unit; the coordinator's 2.0 × 2.5 m or more (practice) |
| Hall with corridor | 2.15 × 3.28 and a corridor 1.30 wide | ± 15 | front door north, the loft ladder in its ceiling |
| Storage | 1.18 × 1.30 | 1.5 | at the end of the corridor |

Interior doors 10M (1000 rough opening: a free passage over 0.8 m; checked against BFS 2024:12 1 kap. 6 §, 0.76 m), storage 800. The
main glazing faces south; north only the kitchen, the front door and two small windows. Every room check passes
(bedrooms ≥ 7 m² and ≥ 2.4 m wide, daylight, doors, a room for the heat pump).

**Build-ups and U-values** (computed, with the timber fraction from the generated framing):

| Element | Build-up | U (W/m²K) |
|---|---|---|
| Exterior walls | `wall_passive_360`: cladding 22 · cavity 28 · wind barrier gypsum 9 · studs 45 × 195 c/c 600 + wool · 45 × 95 horizontal + wool · PE · service cavity 45 × 70 + wool · gypsum 13 | 0.120–0.136 (timber 14–26 % in the main frame, most on the south wall with its openings) |
| Ceiling | 600 mm loose-fill (`roof.insulation`) over the ceiling joists 45 × 220 c/c 600, PE, battens, gypsum | 0.069 (0.071 under the loft floor) |
| Loft hatch | Fakro LWT type | 0.51 |
| Slab | 100 concrete on 400 mm EPS S100 (`foundation.eps`) | 0.079 (EN ISO 13370) |
| Windows and doors | `window_passive`, `patio_door_passive`, `door_passive` | 0.8 |

**Energy** (BBR 9:2 monthly method): Atemp 100 m², Aom 301 m², **Um 0.166** W/m²K (BBR ≤ 0.30; 0.165 over the
site-built trusses), heating need 3 255 kWh/year in the reference climate (3 900 in Torsby with fgeo 1.2), air/water
heat pump (SCOP 2.7), FTX (80 %), q50 0.3: **EP_pet 43 kWh/m² Atemp** (BBR ≤ 95 for 90 < Atemp ≤ 130). Structure at
sk 3.5: studs 33 % (bearing on the bottom plate), racking 100 % across the house (sliding on the anchor bolts, at the
limit), headers by calculation. Indicative cost of what is generated: ± 662 000 kr (± 617 000 over site-built trusses;
the difference is mostly the 6 m rafters and the deeper ceiling joists).

**Settings this template added** (all houses): *EPS under the slab* (`building.foundation.eps`, 200–500 in layers of
100) and *Loose-fill on the ceiling* (`building.roof.insulation`, 300–800) in the form, through `core/buildups.js`
`projectRules` (the defaults of rules/framing.yaml stay); an opening's `product` with values of its own in
rules/physics.yaml (the passive windows and doors); the build-up `wall_passive_360`; *Storage loft with a loft ladder*
under trusses. What is still missing: [open-work.md](open-work.md#2-structure-and-variants).

## Load-bearing interior walls

**Who decides.** The walls table (tab Model) has a choice per interior wall: *auto*, *load-bearing* or *not
load-bearing*; auto shows what the generators decided. The choice is stored as `loadBearing` on the wall and kept
apart from what the generators add (`userLoadBearing` in `plan.js`). On auto a wall becomes load-bearing when the
floor of an upper storey needs it (`storey.js`), when a post of the ridge beam stands on it (`roof.js`), when a post
comes down from the upper storey (`index.js`) or when it carries the trusses (below); an info message says so. A
wall marked *not load-bearing* is left out as a support of the floor, the ridge beam and the trusses; if a post or the
end of the ridge beam still lands on it, it is checked as load-bearing with a warning (`storey.notBearing`,
`roof.notBearing`) – never quietly.

**Slab on ground** (`slab.js` `thickenings`). Under every load-bearing interior wall of the ground storey a thickened
strip, under every post (ridge beam, from the upper storey) a square pad, both `strip_depth_mm` (200) deeper than the
slab, the narrowest of `strip_widths_mm` / `pad_sizes_mm` (`rules/framing.yaml`) that passes:

- the EPS S100 under it: long-term pressure (G + ψ2·Q) ≤ 30 kPa (≈ 0.3 σ10, creep < 2 % in 50 years,
  SS-EN 13163) and the pressure in the ultimate limit state ≤ σ10 / γM;
- the concrete as an unreinforced footing, SS-EN 1992-1-1 12.9.3: 0.85·hF/a ≥ √(3σgd/fctd,pl), fctd,pl =
  0.8 · 1.8 / 1.5 for C25/30.

The loads: the line load from above (`lineLoads`, two storeys) or the roof over the wall's tributary width (one
storey), the wall itself, and for a pad the post load (G and Q of the beam over its share). Values in
`rules/structure.yaml` `foundation`, `verify: true`. Each strip and pad is a strength entry (tab Structure, the
calculation report), concrete and EPS in the shopping list, and drawn in 3D and on the **foundation plan** (sheet
K, after the floor framing plans): the outline with the thickened edge, the strips hatched with their width, the pads
numbered P1… with a legend, the anchor bolts (≤ 1200 c/c, 300 from the plate ends) and the main dimensions. The
engineer decides the reinforcement.

**Crawl space** (`crawl.js` `sizeBand`). A load-bearing wall across the joists is a fixed beam line: the pieces of
floor between it and the foundation walls get their own bays, and the glulam beam under it carries the floor and the
wall's line load (sized like the other beams, pier spacing from `pier_spacings_mm`); a post on the wall gets a pier
right under it. A wall along the joists gives a warning (a doubled joist, by the engineer).

**Trusses on an interior support** (*mellanstöd*, Roof → Truss support). Per roof strip the interior wall of the top
storey that runs along the whole ridge in the middle half of the span, nearest the middle, carries the trusses too: it
becomes load-bearing with the reaction of a two-span continuous beam (`roofplan.js` `tributary`: (L1 + L2)/2 + M/L1 +
M/L2 with M = q(L1³ + L2³)/8(L1 + L2); 0.625 D in the middle, the eaves walls 0.1875 D), a truss anchor on it, and
the truss order says where the support is. The truss maker designs the two-span trusses. On an upper storey the wall
needs a wall under it in the ground storey. The interior wall must be a build-up that carries it (45 × 95: the
45 × 70 partition fails in the stud check).

## Crawl space, annex, garage, extension

See the doc comments of the templates in `app/js/core/project.js` and the commits of phase 9. In short: the crawl
space gets a block foundation wall on a strip footing, a sill on sill seal anchored to it, glulam beams on concrete
piers where a span needs them, joists by the same calculation as the intermediate floor, vents and the floor
U-value by EN ISO 13370 9.3. The annex and the garage are checked against the limits of the building type
(`rules/building_types.yaml`); the extension leaves the existing wall unbuilt and ends its walls and roof on it.

## Gutters, downpipes and roof safety

Every house gets them; the roof plan A-05, the 3D view and the shopping list use the same data (`layout.drainage`,
`layout.roofSafety`). Rules and sources: `rules/framing.yaml`, `house_roof.drainage` and `roof_safety`.

- **Gutters** (*hängrännor*) along every eaves line, also of a dormer. The size follows the largest roof part that drains
  into one gutter: up to 50 m² 100 mm with a 75 mm downpipe, up to 100 m² 125/90, over that 150/100 (Lindab). Brackets
  c/c 600, stock lengths chosen at the lowest price, joints and end caps counted.
- **Downpipes** (*stuprör*): one for at most 10 m of gutter, a longer gutter at both ends; moved along the wall until no
  window or door is behind the pipe. A dormer drains into the gutter beside it, whose size counts that water.
- **Roof ladder** (*takstege*) on a heated house, to the ridge and the ventilation hood, clear of dormers, openings and
  downpipes; a stop for a loose ladder (*glidskydd*) up to 5 m eaves height, above that a fixed wall ladder is asked for.
- **Snow guard** (*snörasskydd*) over an entrance under the eaves of a roof steeper than 18° (BFS 2024:9 24 §).

Choices: `roof.gutters` (`auto`, `none`, `100`, `125`, `150`), `roof.ladder`, `roof.snowGuard`. A gutter that is too small
is kept, with a warning. A dormer or window that leaves no free wall for a downpipe gives a warning too.
