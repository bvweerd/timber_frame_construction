# Variants

Every variant is a template in the app (*Template*) and a case in `npm run check` (no error, no warning at its
defaults), `npm run sheets` (the A3 set) and `npm run ui`. The generators are the same as for the reference house;
a variant only adds what that building needs. Rules and sources are in `rules/` (`verify: true` where a value is
practice or still to check).

| Template | Size | What is special |
|---|---|---|
| House (floor plan) | 12.0 × 10.0 m, 1 storey | the reference house ([reference-house.md](reference-house.md)) |
| House on a crawl space | as the reference house | *krypgrund*: block foundation wall, sill, glulam beams on piers, timber floor by calculation |
| L-shaped house with a hip roof | the reference house with a 7 × 5 m wing to the north, hip roof 22° | *vinkelhus*: a hip at every outer corner, one valley at the inner corner; lay-on trusses (*påstolar*) for the valley |
| L-shaped house with a gable roof and a valley | the same L under gable roofs, 27° (`roof.lRoof: 'valley'`) | gables at both ends of the main roof and at the end of the wing, the roofs crossing in one valley |
| Extension with a lean-to roof | 4.2 × 3.2 m against the existing house wall, mono 14°, sheet metal | *tillbyggnad med pulpettak*: mono trusses on a ledger screwed into the existing wall, abutment flashing at the top |
| House with a mono-pitch roof | as the reference house, 14°, sheet metal | *pulpettak*: one roof plane on factory mono trusses, high at the back; the high wall clad up to the roof, one gutter |
| House with a hip roof | as the reference house, 22° | *valmat tak*: four roof planes on factory trusses (girder, flat-topped and jack trusses, hip rafters), gutters all round |
| House, two storeys | 11.4 × 7.2 m, 2 × 82 m² | *tvåplansvilla*: hall with a quarter-landing stair, office, bathroom, laundry with the heat pump, living room and kitchen with a passage; four bedrooms, bathroom and storage round a landing upstairs |
| House, storey and a half | 11.4 × 7.2 m, 82 + 82 m² | *1½-plansvilla*: the same ground floor; knee walls of 1200 mm, sloping ceiling; two bedrooms, office, bathroom in the corners, all with gable windows |
| Storey and a half on attic trusses | 12.0 × 8.4 m, 42° | *vindsstolar* (*ramverkstakstolar*): the floor, the knee walls and the roof come in one truss, free span, no wall needed on the ground floor; the stairs between two doubled trusses |
| Bungalow with a storage loft, Torsby | 13.2 × 8.8 m, 100 m² | *enplansvilla med förvaringsvind* towards passive-house level for Torsby (sk 3.5): walls 360 mm of wool, 600 mm loose-fill, 400 mm EPS, windows U 0.8, q50 0.3, FTX and an air/water heat pump; built on site with collar ties, no factory trusses; a storage floor with a loft ladder from the hall; three bedrooms, accessible bathroom, laundry off the hall ([below](#bungalow-with-a-storage-loft-torsby)) |
| Annex to live in | 5.9 × 4.8 m, 29.6 m² | *komplementbostadshus* without a permit: *byggnadsarea* ≤ 30 m² (45 m² with the other ones on the plot), ridge ≤ 4.0 m (PBL 9:4, since 1 December 2025) |
| Garage | 5.8 × 4.9 m | unheated (service class 2), walls 45 × 95, sectional door under a header by calculation |
| Extension | 4.2 × 3.2 m | *tillbyggnad*, permit-free up to 30 m² in all and under the ridge of the house, against an existing wall (`existing: true`); energy by element U-values |
| Garden shed | 3.6 × 2.5 m | the shed of phase 1, equal to Buildplans' `tuinhuis` |

### What you can build yourself

What a template buys as a ready structural part, and the choice that replaces it. Site-built trusses always come with
the message that a structural engineer checks them.

| Template | Bought ready by default | Built on site instead |
|---|---|---|
| Reference house, annex, garage, extension | factory trusses | `site_truss` |
| House on a crawl space | factory trusses, limträ floor beams | `site_truss`; the beams stay limträ |
| Two storeys | factory trusses, limträ stair stringers | `site_truss`; the stringers stay limträ |
| Storey and a half (with purlins) | limträ ridge beam, posts, stringers (and purlins) | rafters with the floor as tie (its own template) |
| Storey and a half, rafters on the floor | limträ stair stringers | – |
| Bungalow, Torsby | nothing: rafter pairs, sawn C24, nailing plates and bolts | `site_truss` as the option |

Cut stringers of sawn timber (`stairs: cut`) make every shape of stair (straight, landings, winding treads in a quarter or
a half turn); the straight one does not fit the openings of the templates (headroom, room in front of the bottom step). Headers are made on site in every template at its default site.
A **storage loft** fits in the reference, crawl-space and two-storey house and the bungalow; the roofs of the annex,
garage and extension are too low or unheated.

## Rooms: the plan as a home

`rooms.js` checks every storey, with warnings that name the rule (values in `house.rooms`, `verify: true`). Practice
unless a paragraph is given; SS 91 42 21 itself was not read (its figures come through Boverket's guidance).

| Subject | Check |
|---|---|
| Bedroom | ≥ 7 m², ≥ 2.4 m wide; under a sloping ceiling only the floor with 1.9 m headroom counts (SS 21054) |
| Daylight | a window in every living room, bedroom, kitchen and office; a glazed door ≥ 1200 counts. BFS 2024:8 4 kap. asks a daylight factor, which the app does not compute |
| Doors | a door into every bedroom, bathroom, office and laundry; the laundry opens into the hall |
| Stair | in a hall or entrance on both storeys |
| Heat pump | a laundry, technical room, storage or garage to put it in |
| Laundry | 1800 mm of wall, 600 deep, 800 free in front; in a bathroom besides its own 1.7 × 1.9 m |
| Bathroom upstairs | ≥ 1.5 m wide, ≥ 2.8 m² |
| Comfort | one bedroom (house from 50 m²) with a bed of 1800 × 2100 free on both sides; no room more than twice as long as wide |

**Accessibility of the entrance storey** (a heated home, not an extension; BFS 2024:12, in force since 2025-07-01):

- a **hall** at least 1.2 m wide (practice, every storey) with a free circle of Ø 1.3 m (1 kap. 6 §); a hall that is
  not a rectangle (an L or a T) is checked for its narrowest leg too: the floor inside the finished faces that no
  square of 1.2 m covers, more than 0.3 m² of it (a niche is let pass) a warning (2026-12-25);
- a **door** into every room with a free passage of 0.76 m (1 kap. 6 §): the rough opening less about 110 mm, so a 9M
  door passes and an 8M door does not; storage, garage and technical rooms are left out;
- a **bathroom** (2 kap. 9 and 12 §§) with 1.7 × 1.9 m of free floor (practice: Boverket's figure under the former
  BBR; BFS 2024:12 names only the circle and room for the fixtures); with no bathroom there, a WC room of that size
  is taken as the room for personal hygiene with an info that it must take a shower too (2026-12-25);
- **room in front of a door** (2 kap. 3 §: room to open and close it from a wheelchair, no measure given): the plan
  measure of the wheelchair of a dwelling, 0.70 × 1.20 m (1 kap. 6 §), on the free floor on both sides of the door,
  square to it or along its wall over 700 mm of the opening, at one door into every room (an exterior door from inside;
  storage, garage and technical rooms left out) – a warning. On the side the leaf opens to the chair stands clear of the
  quarter circle the leaf sweeps (Boverket: open and close the door without being in the way of the leaf; 2026-12-25):
  beside the swing, beyond the open leaf, or along the wall past the handle jamb. The Torsby bungalow hangs its laundry
  and bathroom doors on the right for it. 0.5 m beside the handle on the side the door opens towards is practice, an info;
- **help at a bed** (2 kap. 10 §, on the entrance storey by 12 §): one bedroom takes a bed of 0.9 × 2.0 m with 600 mm
  along its far long side and 1.2 × 1.2 m free in front of the near one (Boverket's figures after SS 91 42 21), together
  2.7 × 2.0 m clear of the walls in either direction – it has to be possible to arrange, so the furniture the app
  proposes is not what is measured; a warning. The free space at the foot that BFS 2024:12 adds has no figure: 600 mm
  (practice, 2.7 × 2.6 m) is an info. The annex keeps that info: its bedroom of 3.25 × 2.75 m between the walls takes
  the bed with help on both sides, the shower room beside it keeps its 1.7 × 1.9 m.
  With every bedroom upstairs the bed place of the entrance storey may be in another room (12 §): the office, living
  room or dining room that takes it is named in an info (the two-storey templates: the office); none, a warning;
- the **entrance door** gives 0.80 m of free passage (a door of 910 mm or more): Boverket's guidance to the former BBR,
  practice now (BFS 2024:12 keeps 0.76 m) – a warning;
- the **entrance storey** is the ground storey, or the upper one where only it has an exterior door (a house on a slope
  entered upstairs, *suterräng*; an info names it, 2026-12-25). Each storey has one floor level in this app, so there are
  no level differences inside the entrance storey to check; the step from the ground to the floor is the path of the
  site plan (1:24).

A fritidshus with at most two dwellings is exempt (PBL 8 kap. 6 §): House → *Holiday home* leaves these checks out.
`npm run check` asserts each warning on a plan that breaks it, that the templates are clean, and furnishes every
template (beds, wardrobes, bathroom fixtures, a dining table).

## Two storeys and a storey and a half

**Model.** The ground storey is the building itself; an upper storey is `building.storeys[0] = { id, wallHeight, walls,
openings, rooms, stairs }`. Its exterior walls follow the outline of the ground storey, overhang it or are set back from it
([below](#overhanging-upper-storey-utkragning)); anything else is an error.
Upper walls of at most `knee_wall_max_mm` (1600) are **knee walls**: the storey has a sloping ceiling, so the roof must
be rafters on a ridge beam or with the floor as tie.

**Intermediate floor** (`storey.js`, rules `framing.house.storey`):

- One depth and spacing for the whole floor: the smallest of 45 × 170/195/220 at c/c 600/400/300 that passes
  EN 1995-1-1 (bending, shear, bearing, deflection, vibration of 7.3.3) within a stock length; else an error that asks
  for a load-bearing wall.
- Interior walls that carry the floor become load-bearing (an info message names them) and take the load from above.
- Rim joists on the exterior walls; joists butt over interior walls with nailing plates.
- **Stairs opening**: width ≥ 900 (practice), 2000 mm headroom (BFS 2024:9 2 kap. 25 §). Trimmers and headers (*växlar*)
  by calculation, tail joists in hangers, a railing round the free edges.
- A post of the ridge beam goes down through the floor on squash blocks to a wall below and to the foundation; without
  a wall under it: an error. The studs under a post are sized for buckling and bearing, up to `post.max_studs`.
- Layers: 22 mm chipboard, 95 mm wool, battens and 13 mm gypsum.

**Doors: hinge side and the side they open to** (2026-12-25): every door has its hinges `left` or `right` (seen along the
wall) and opens to the usual side – an exterior door outwards, an interior door to the side the plan draws – or, with
`opens: 'other'` (panel of the door, "Opens to"), to the other side of its wall. The plans, the check of the doors at the
stairs (`stairdoors.js`) and the free floor beside the handle (`rooms.js`) all follow it.

**Stairs** (`stairs.js`, rules `framing.house.storey.stairs`):

- **Rise and going**: the shortest flight with a rise of 170–200, a going ≥ 250 and 2 · rise + going of 600–630.
- **Place**: from the end of the opening where it arrives (`stairs.top`, or auto: the end with the most free floor)
  down beyond it. Too little headroom, width or landing is a warning; a chosen end is kept.
- **Stringers** as inclined beams (qk 2.0 kN/m²): `site` (default), limträ with treads housed 12 mm deep, 56 × 270
  because a 45 × 220 leaves too little wood round the housing; `cut`, 45 × 220 with a throat of ± 72 mm, so each stands
  on a stud wall (AWC DCA 6: free-spanning needs 127 mm); or `bought`.
- **Closed stair** (`building.stairRisers: closed`): a riser (*sättsteg*) of 18 mm limfog behind every tread between housed stringers, or in front of
  every tooth of cut stringers, glued and screwed; no child-safety strips then.
- **Treads** 40 mm from limfog boards, checked for qk and a point load of 2.0 kN; a child-safety strip keeps the open
  rise under 100 mm.
- **Quarter landing** (*kvartsvilplan*, `stairs.shape: 'quarter'`, with `site` or `cut`; `stairquarter.js`): a landing as wide
  as the stair with a short lower flight at 90°. Auto takes the highest landing with 2000 mm headroom, no wall in the
  way and 700 mm before the bottom step.
- **Winding treads** (*vridna steg*, `stairs.shape: 'winder'`; `stairwinder.js`): two or three treads turn in the square
  of the landing, three where the walking line (the middle of the stair) keeps a going of 250 mm. The lowest tread is the
  landing frame, the next ones are boxes one rise high, stacked on it. One or two treads fewer in the upper flight.
- **Half landing** (*halvsvarvsvilplan*, `stairs.shape: 'half'`; `stairquarter.js`): two flights side by side, turning
  180° on a landing across both, as deep as the stair is wide, 100 mm between the flights (*trappöga*). The landing
  stands on six posts, with joists at the spacing of the quarter landing. In an opening at least 2 × 900 + 100 wide
  each flight takes half of it. In a narrower opening the stair is as wide as the opening, and the lower flight runs
  under the floor beside it, which keeps the landing low for headroom.
- **Landing with cut stringers** (`building.stairs: cut` with a quarter or half landing; 2026-12-24): each flight has
  cut stringers of 45 × 220 on stud walls as the straight stair. The upper flight's stringers run on under the nosing
  of the landing deck to the landing rim, plumb cut against it with an angle bracket, and their stud walls go down to the
  floor beside the landing. A short lower flight whose wall would be under 300 mm high (`wall_min_mm`, practice) has no
  wall: its stringers stand on the floor, an angle bracket each, and span to the rim on their throat (checked as a
  beam, EN 1995-1-1). **Winding treads with cut stringers** (2026-12-25): the boxes of the winding treads stand on the
  landing frame as with housed stringers; the upper flight's cut stringers are plumb cut against the rim of the top box,
  an angle bracket each, and both flights stand on their stud walls.
- **Winding treads in a half turn** (*halvsvarvstrappa med vridna steg*, `stairs.shape: 'halfwinder'`, 2026-12-25;
  `stairquarter.js`, `stairwinder.js`): the half landing with two or three winding treads in each corner instead of the
  flat landing, as many in each as the walking line keeps a going of 250 mm. The first corner (over the lower flight) is
  a square landing frame with its boxes; the trappöga and the second corner stand on a frame of their own, one rise
  above the first corner's top tread, on four posts, with the boxes of the second corner on it – no box higher than
  one rise. The lower flight arrives over the edge of the first frame, the upper flight leaves from the top box of the
  second. Headroom over every winding tread is checked under the floor beside the opening; the frames are sized as the
  landing joist (EN 1995-1-1). With housed or cut stringers; in an opening at least 2 × 900 + 100 wide each flight
  takes half of it (also with cut stringers now), else the lower flight runs under the floor.
- **The direction of the stair and the trimming** (2026-12-25, `storey.js`): the stair hangs on the edge it arrives at,
  each stringer as a point load of half the flight over half the width, where it meets that edge. A stair **along the
  joists** hangs on a header, its stringers next to the trimmers (the header carries them mostly in shear and the
  hanger reaction grows), and the trimmer gets them through the header nearer its mid-span; a stair **across the
  joists** hangs on a trimmer between its headers. So the direction changes which member is heavier: in the templates
  (across the joists) the trimmers came down from three plies to two once the stringers stand where they are and not at
  the header.
- **Against a wall**: an edge of the opening may lie at the face of the wall that carries the joists: no tail joists, a
  single edge header, the stringer screwed to the studs. Between the face and 300 mm is an error.
- Sheet K-0n shows the stair with section and cut list.

**Upper walls** stand on the floor, screwed into the rim joist or a joist. In a 1½ storey interior walls run up to the
sloping ceiling (`roof.js ceilingLine`). **Checks** run per storey: racking (the upper one slides on its plate screws),
studs with the load from above; Atemp and heat losses cover both, with the rim joist as thermal bridge.

### Overhanging upper storey (*utkragning*)

Template *Two-storey house with an overhang* (`overhangHouse`, 2026-12-24; `generate/house/overhang.js`): the upper storey of the
two-storey house stands 300 mm outside the south wall. Nothing to set: the overhang is read from the upper exterior walls as
they are drawn (drag the upper wall out in the plan of the upper storey).

- **Where.** A rectangular plan, one or both long walls – the walls the floor joists cross (they span the short side). On
  an L, T or U (2026-12-25) any wall the joists cross, each band of the floor (between the corners along the joists) with
  the overhang of the wall at its end: the upper storey has the corners of the ground storey in the same order, the walls
  across the joists moved straight out. One joist depth, spacing and number of plies for the whole floor, as without an
  overhang; one strength entry per wall (the band that governs). Checked on the two-storey house with a wing (both bands
  over the south wall, or the wing band alone over its end wall). Up to
  600 mm with joists of 45 × 220 or deeper, 400 mm with 45 × 170/195 (practice abroad, no Swedish table found: the National
  Building Code of Canada 9.23.9.9 lets joists that carry roof loads cantilever 400 mm (38 × 184) or 600 mm (38 × 235); rule
  `framing.house.storey.overhang`, `verify`).
- **Joists.** They run on past the wall below as cantilevers. The floor is sized as before, and each overhanging side also as
  a joist with an overhang (`structure/timber.js cantilever`): the floor on the cantilever and, at its tip, the upper wall
  with its share of the roof (`roofplan.js tributary`) – bending, shear and bearing over the wall below (EN 1995-1-1 6.1.5–7),
  the tip's final deflection against 2 a / 300 (EN 1995-1-1 table 7.2 gives l/125–l/175 net for a cantilever), the back span
  at least 3 × the overhang (IRC table R502.3.3(1) note c, practice) and the depth rule above. The first spacing and depth
  that passes everywhere is chosen. 300 mm under half of a 27° concrete-tile roof asks 45 × 220 c/c 300.
- **Doubled joists** (2026-12-25). Where no single joist carries the tip (400 mm fails on its deflection), the joists are
  doubled – two plies 45 × depth beside each other, checked as one member of 90 (bending, shear, bearing, uplift and the
  tip's deflection with both plies), screwed together from alternate sides in two rows c/c 300 over the cantilever and
  twice its length behind the wall below. A warning says so and names the check that single joists failed: the engineer
  confirms them. 400 and 500 mm take 2 × 45 × 220 c/c 400, 600 mm c/c 300; where doubled joists fail too (600 mm at sk 3.5),
  tripled ones are tried, the middle ply where the spacing put the joist.
- **Deeper than 600 mm** (2026-12-25). Up to `beam_max_mm` (900) the joists are built up into cantilever beams of two or three
  plies (*sammansatta balkar*), by calculation only – beyond the practice limit of single joists, so a warning says the
  engineer designs them; the back span still at least 3 × the overhang. In the two-storey house 800 and 900 mm take
  3 × 45 × 220 c/c 300 (900 mm at 100 %, the back ends strapped through wall i1). Deeper, or where three plies fail
  (900 mm at sk 3.5), an error asks for a shorter overhang or steel or glulam by the engineer.
- **Uplift.** The back end lifts when the tip is loaded and the back span is not (EN 1990 EQU, 0.9 · G holds it down): angle
  brackets 70 from each joist (a doubled joist: on its two outer faces; each trimmer pack of a stairs opening in that bay)
  into the top plate, one or two by `anchors.angle_bracket_uplift`. Tail joists hang in the header's hangers. The lift goes
  on down through the wall under the back ends (*Uplift of the overhang through wall …*): per metre against 0.9 × the wall's
  own weight and the permanent load that stands on it (EN 1990 EQU); what is left goes into steel straps from the top plate
  over a stud to the bottom plate (`anchors.tension_strap`, on the list) and the anchor bolts of the bottom plate in tension.
  In the template the weight of wall i1 holds it (31 %); 600 mm with doubled joists needs the straps.
- **Rim and blocking.** A rim joist on the joist ends in the wall line of the upper storey, screwed into every end; it carries
  the upper wall. Beside the widest window or door of that wall the jack studs put half its header's load on the rim
  between two joists: the rim is checked as a beam over the joist spacing with that point load in the middle, the bottom
  plate bearing across the joist top, the sheathing of the wall not counted (*Rim joist under wall … of the overhang*; 31 %
  in the template). Over the wall below, blocking between the joists closes the floor zone. The edge rims along the gables run
  on past the wall below, with the first joist beside them.
- **Underside.** Mineral wool between the joists over their depth, the vapour barrier under the floor board over the
  overhang (lapped onto the wall below), a wind barrier board 12 under the joists, battens 28 × 70 c/c 600 across them (an
  air gap, mesh at both ends) and the boards of the boxed-in eaves – the same build-up as a floor over a crawl space. In the
  energy balance as a floor over the outside air (U ≈ 0.17); its area counts in Atemp.
- **Facade.** The outer layers of the upper walls hang down over the floor zone to the underside of the soffit all round;
  those of the ground storey stop there, with a drip flashing in that level joint. The downpipes under an overhang turn
  back to the wall below with two more bends under the soffit; their place along the wall is clear of the windows and
  doors of the wall below as well as of the upper wall.
- **Loads below.** The wall under the overhang carries the cantilevers: the floor on them and the upper wall with its roof,
  levered up by (1 + a / L). The far wall is not relieved (on the safe side). The byggnadsarea is the outline of the upper
  storey.
- **Over a gable wall** (2026-12-25, `generate/house/lookout.js`, rectangular plan, one or both gables): the joists run along
  that wall, so lookout joists (*utliggare*) 45 × the floor depth at the floor spacing run at right angles to them over
  its top plate, reaching `lookout_ratio` (6) × the overhang inside the wall, where they hang in joist hangers on a joist of
  two, three or four plies (the first that carries them) in place of the regular joists of that zone – NBC 9.23.9.9 (3):
  lookouts at right angles at least 6 × the cantilever inward, fastened to an interior doubled header joist (via the
  Ontario mirror of the code, obc-342.pages.dev, read 2026-12-25; `verify`). Same limits as over a long wall (600 / 400 mm).
  A rim joist on their tips carries the upper gable wall; blocking between them on the gable wall; the underside, the
  facade joint and the drip flashing as over a long wall. Checked: the lookouts as cantilevers (floor, at the tip the upper
  gable wall with the gable triangle on the mean and the verge; the uplift of the back end held by its hanger), each hanger
  down and in uplift (R2 of the hanger taken as R3 until the R2 column of ETA-06/0270 is read: `verify`), the joist they hang
  on as a beam with their reactions, and the net uplift on it against 0.9 × its weight and its half bay of floor, the rest
  in angle brackets at its ends. The gable wall below carries the floor on the lookouts and the upper gable wall, levered by
  (1 + d / L). A stairs opening in the zone is refused.

**Refused, with the way out:** a smaller upper storey set back on more than one side or deeper or shallower than its rule
(below); more than `beam_max_mm`; over a gable more than 600 mm, or over a gable and a long wall at once (the lookouts
and the cantilevers would meet over the corner); over a wall the joists run along on an L, T or U; under a roof with the
floor as tie: set back (the rafter feet would stand on the floor inside the wall below, with a second roof over the strip),
past a gable (the last rafter pair would need the rim of the lookouts as its tie), a dormer in the overhanging wall (its
front on the tips of cantilevered trimmers), more than 600 mm; on another plan, an upper storey whose corners are not over those of the ground storey or
that is set back (`storey.setback`). Checks: `tools/checks/overhang.mjs`; sheets:
*two storeys with an overhang*.

### Smaller upper storey with a lean-to roof (*pulpettak mot vägg*)

Template *Two-storey house with a smaller upper storey* (`setbackHouse`, 2026-12-24; `generate/house/setback.js`,
`leanto.js`): the ground storey is 3 m deeper than the upper storey of the two-storey house at the south side. Nothing to
set: the setback is read from the upper exterior walls as they are drawn (drag the upper wall in, onto a load-bearing
interior wall below).

- **Where.** The upper storey set back from a wall of the ground storey by 1200–3600 mm (rule
  `framing.house.storey.setback`, practice, `verify`); its other walls stand on the ground walls. The main roof covers the
  upper storey only. Set back (2026-12-25):
  - along a long (eaves) wall, as in the template;
  - on **two opposite sides**: a lean-to on each, each with its rafters, drift, gutter, line loads and ceiling in the energy
    balance (`h.leans`, `layout.leans`); the section gives the building height on each set-back side;
  - from a **gable**: the lean-to stands across the ridge in front of the gable wall, in a frame of its own (along and
    across changed over), its gutter a run of its own. The floor joists run along the set-back wall there, so a doubled
    joist lies on the wall below under the wall's frame (`floorgeom.js positions`) in place of the blocking. The snow drifts
    against the gable with the worse of its eaves and its top as the step (a higher step gives a smaller μw, EN 1991-1-3
    5.3.6 (1)), b1 the length of the roof along the ridge, nothing sliding; against a hip end its eaves, with sliding;
  - on an **L, T or U** plan (`overhangPlan` → `setbackPlan`): any wall moved in that has an outer corner at both ends (the
    end wall of a wing in the check), its lean-to between those corners; the main roof's gutter above it empties onto it.
  The wall below may be several walls on one line meeting others in a T (a wall crossing another is not framed).
- **Main roof.** A gable or hip roof on trusses, site-built trusses or rafters on a ridge beam (purlins as over any
  upper storey), or a mono-pitch roof high or low over the lean-to: high over it, the step for the drift is its high side
  and its snow slides away from the lean-to. Knee walls (storey and a half under rafters on a ridge beam) work the same way:
  the lean-to meets the knee wall under the main eaves. The posts of a ridge beam or a hip on the set-back wall go down
  onto the wall in its frame below. Not under a roof with the floor as tie (rafters or attic trusses stand on the joist
  ends of the whole ground storey, so its upper storey is the ground storey with knee walls): refused.
- **The set-back wall.** It stands on the floor over a load-bearing interior wall of the ground storey whose centre line
  lies within its load-bearing frame and runs its whole length (in the template wall i0, 45 × 120 studs: 45 × 95 failed on
  the bearing on the bottom plate under the upper wall, half the main roof, the floor and the high side of the lean-to).
  That wall is made load-bearing; the floor joists bear on it as on any wall below (its support line is forced into
  every joist band), blocking 45 × depth between the joists under the upper wall's bottom plate. Its line load (upper wall,
  roof, the high side of the lean-to with its drift) goes into the studs, the headers, the slab and its footing.
- **The strip.** The floor joists run on over the strip as the ceiling joists of a cold lean-to attic. The floor board
  covers only the upper storey; the ceiling (battens and plasterboard) the whole ground storey. Loose-fill on the joists as
  deep as the rafters leave room for, 50 mm of air under the boarding, a vapour barrier, wind deflectors at the eaves, eaves
  vents in the soffit and a vent in each triangle. In the energy balance as *Ceiling under the lean-to roof* (U averaged
  over the depth, joists 45/c/c); Atemp is the ground storey plus the smaller upper storey.
- **Warm lean-to** (`building.roof.leanWarm`, Roof → *Warm lean-to*, `leanwarm.js`): the strip inside the envelope, insulated
  in the slope like the sloping ceiling of the storage attic: mineral wool between the rafters under the 50 mm ventilated gap
  (in at the eaves, out under the ventilated abutment flashing), cross battens 45 × D on edge c/c 600 under the rafters
  (screwed to each rafter, lapped side by side under a rafter) with a second layer of wool, the depth D the first of
  `warm_attic.cross_batten_depths` that reaches `target_u` (0.13), vapour barrier and plasterboard; the studs of the
  triangles turned (`warm_gable_stud` 45 × 145) with wool between them. The ceiling under the strip stays (plasterboard on
  battens) without loose-fill or vapour barrier. The rafters carry the extra dead load (`dead_loads.ceiling.insulated`). In
  the energy balance as *Sloping ceiling of the warm lean-to* and *Triangles of the warm lean-to* in place of the cold ceiling;
  the strip is not in Atemp (a void, not a room).
- **Lean-to roof.** Rafters 45 × depth C24 c/c 600 from a wall plate 45 × 145 on the rim over the ground eaves wall (bird's
  mouth) to a ledger 45 × 195 (*bärlina*) screwed to every stud of the upper wall, its joints on studs (Svenskt Trä,
  *Tak över uterum*: beams on a bärlina at the wall). Each rafter end is screwed into the plate and the ledger and gets a
  rafter anchor at the plate. Pitch `building.roof.leanPitch` (Roof → *Pitch of the lean-to roof*), by default 14°, at
  least the covering's minimum. The snow drifts against the upper wall as EN 1991-1-3 5.3.6 figure 5.7 draws it: μ2 (with
  the snow sliding from a main roof steeper than 15°) at the wall, falling linearly to μ1 at ls = 2 h (5–15 m); a strip
  shorter than ls ends with what is left at its eaves (5.3.6 (3)) – in the template 3.71 kN/m² at the wall, 2.48 over the
  wall plate. The rafters are sized by `sizeMember` with the snow at the plate uniform and the rest of the triangle as ten
  point loads along the rafter; the line loads on the wall plate and the ledger follow the triangle (the high side gets
  more). The ledger screws (8 mm, 2.0 kN each by hand, EN 1995-1-1 8.2.2, `verify`) are counted from the ULS line load per stud.
- **Covering and flashing.** The covering and boarding of the main roof, a fascia, a gutter of its own; an abutment flashing
  300 mm up the wall behind the upper cladding (Weber: *ståndskivor dras upp 300 mm*, practice); the upper wall's cladding and
  cavity stop 30 mm above the roof. A window or door of the upper wall whose sill lies under the flashing + 100 mm is refused
  (`roof.lean`). The downpipes of the main roof on that side end on the lean-to covering on a shoe; their area is added to
  the lean-to's gutter.
- **Gables.** Studs 45 × 70 on the rim under the end rafters fill the triangles over the gable walls, with wind barrier,
  battens and the cladding of the facade.

- **A beam instead of the wall below.** Where the room under the set-back wall must stay open, a wide open passage in the
  wall below (*Open passage, no door*) makes its header the glulam beam that carries the set-back wall, its half of the main
  roof, the floor and the high side of the lean-to: 3.6 m in the template takes 190 × 405 GL30c on 6 jack studs each side,
  a pad under the slab under each end (from 2.0 m, `slab.opening_pad_from_mm`).
- **Drawings.** The roof framing plan shows the lean-to as a strip of its own: its outline dashed, the rafters named
  (section, spacing, pitch), the ledger and the wall plate named along their lines and the spacing of its rafters in a row
  of its own (the trusses' spacing in the row above). The floor framing plan leaves it out. The roof plan reaches over the
  lean-to: an arrow down its slope with its pitch, a thick dashed line where it meets the upper wall under the main eaves.
- **Building height** (*byggnadshöjd*, PBF 1 kap. 3 §): on the set-back side the section marks it both ways – from the
  facade of the ground storey (*fasadytan eller dennas förlängning*, the wording of SOU 1945:15 that the 45° rule comes
  from; 3.36 m above the floor in the template) and from the facade of the upper storey (some courts take the dominant,
  set-back wall as the facade plane, MMD Vänersborg P 3094-11, Boverket's report 2014 on the definitions); the municipality
  decides which counts. The application document lists both. The other side, at full height, gives the building height.

**Refused, with the way out** (`storey.setback`): set back round a corner (two lean-tos would meet in a valley over the
corner); a wall that ends in an inner corner of the plan (its lean-to would run into the other wing); set back and
overhanging; a strip outside the rule; a roof with the floor as tie (`storey.overhang`); no load-bearing
wall under the set-back wall (or an open passage in it); a stairs opening over the strip; a pitch under the covering's
minimum (`roof.pitch`); the ledger under the upper wall's bottom plate.
Checks: `tools/checks/setback.mjs`; sheets: *two storeys, smaller upper storey with a lean-to roof*.

## Rafters with the floor as tie (sparrtak)

Roof structure `rafter_tie` (`tieroof.js`), template *House, 1½ with rafters on the floor*. The usual self-built roof of
a 1½ house, as strong as a truss because the triangle is closed: the rafter foot stands on the end of a floor joist,
which takes the thrust. No ridge beam, no posts, no pads.

- **Geometry.** The joists run past the eaves walls and are cut along the underside of the rafter; nailing plates on both
  faces at the heel and the ridge, blocking between the joists instead of a rim joist, a truss anchor at each end.
- **Upper storey** (`tieStorey`). The eaves walls move in to where the ceiling reaches the knee height: partitions, no
  windows in them (use a dormer). Interior walls across the ridge end on them; the gable walls run up to the rafters.
- **Overhang** (2026-12-25, `overhang.js tieOverhang`). Upper eaves walls drawn straight out past those of the ground storey
  (one or both, up to 600 mm, the limit of an overhang over a long wall): the roof is as wide as the upper outline, the
  joists run on that far further past the wall below (or, under attic trusses, the bottom chords: the truss maker is told)
  with the rafter feet on their ends; the joist as tie is checked over the wall plate with the rafter foot that much
  further out and the floor on that end (EN 1995-1-1 6.2.3). The underside is insulated and boarded as under any overhang
  (the sloping ceiling runs down to the joist ends, so that floor is over the outside air); the ground eaves wall's outer
  layers stop under the soffit; the gables get the level joint with a drip flashing. The eaves wall below carries the roof
  from the outer edge, levered by (1 + d / L).
- **Calculation.** A three-hinged frame: thrust H = (W1 + W2) D / 8r. The rafter as a strut with bending (EN 1995-1-1
  6.3.2), the joist in tension with bending (6.2.3), the plates also under snow on one side (EN 1991-1-3 5.3.3). At the stairs opening the headers are checked sideways and the trimmers tie the eaves.
- **Nailing plates** (*hålplåt* 100 × 300 × 2 with anchor nails, *ankarspik* 4.0 × 40; not the toothed *spikplåt* that
  only a truss factory can press in; `structure/nailplate.js`, `generate/house/nailplates.js`): a nail in every second
  hole with enough wood around it, the two faces staggered; 1.66 kN per nail (EN 1995-1-1 (8.10), characteristic, C24),
  the group with n_ef and its eccentricity. The heel takes N = H cos + V sin along the bevel, not only the thrust. The
  number of plates follows from the force; every nail pattern is on its own sheet (`output/nailing.js`).
- **Collar ties** (*hanbjälkar*, `roof.collar`, `collar.js`): a board beside each pair, bolted (M12, by calculation),
  with a flat ceiling under it (`roof.collarCeiling`, default 2400, practice). The pair becomes a plane frame
  (`structure/frame.js`). It relieves the rafters but increases the thrust; the rafter stays 45 × 220 for its
  insulation and ventilation gap.
- **Dormers** (*takkupor*, `storeys[1].dormers`, `dormer.js`): a front dormer (*frontkupa*) with a shed roof of sheet
  metal at 7°, its front wall in the facade. Cheeks on doubled rafters that land on doubled joists; an upper header
  carries the short rafters to the ridge, a floor header stops the joists. All of it is calculated. Errors: too narrow
  for the window, < 600 mm to a gable, < 1200 mm to another dormer, a wall across the ridge inside it, a dormer roof
  within 400 mm of the ridge, trimmers in the stairs opening.
- **Set-back dormer** (*indragen takkupa*, `dormer.setback` in mm, 2026-12-25): the front wall stands on the floor
  that far in from the facade and the roof runs on in front of it. The joists under the dormer run on to the eaves
  like the others (no floor header). The rafters below the dormer run from the eaves, on their joist ends with the
  usual heel plates, to a lower header (*nedre växel*) between the trimmers, just in front of the cladding of the front
  wall, in joist hangers. The lower header is checked for bending down and sideways and for shear (6.1.6, 6.1.7). The
  sideways load is the pull of the joist that ties the rafter opposite, which comes in through the heel and the rafter
  below. The rafter below is checked as a member (6.3.2 with bending). The trimmer frame gets the lower header as a
  fourth node. Each joist under the front wall carries its share of the dormer roof and the wall at `setback` from the
  bearing, checked for bending with the tension of the tie (6.2.3). The bottom plate is screwed through the floor into
  each joist under it. Roof covering, boarding and insulation run in front of the front wall. The cladding of the front
  wall starts over the roof, above an apron flashing (*nockplåt*) that counts in the flashing length. The dormer roof
  drips onto the roof below, so no gutter is counted for it. Errors: less than 400 mm of roof in front
  (`setback_min_mm`, practice), a front wall at or behind the knee wall, and a window sill less than 150 mm above the
  roof at the front wall (`sill_above_roof_mm`, AMA Hus / sheet-metal practice, `verify`). The build step has its own
  order: lower header and rafters below before the front wall. Sheets: case *storey and a half on rafters, a dormer set
  back*; check *a dormer set back from the facade* in `tieroof.mjs`.
- **Gable dormer** (*sadelkupa*, `dormer.roof: 'gable'`, 2026-12-26, `gabledormer.js`): the cheeks level at the top of the
  front wall and a gable roof on them in the covering of the main roof, 30° unless `dormer.pitch` says otherwise (at least
  what the covering needs). A ridge beam (*kupnock*) from two posts in the front gable to a hanger on the upper header; the
  dormer rafters hang on it, so they do not push the cheeks out. Behind the cheeks two valley rafters
  (*ränndalssparrar*) from the trimmers to the end of the ridge beam, with the jack rafters of the dormer and of the roof
  on them. By calculation: ridge beam and valley rafters (bending, shear, deflection), the notched rafter end in its
  hanger, the point load of the ridge end on the upper header, the cheek and the valley rafter on the trimmer frame. The
  roof beside the valleys is put back in the areas and the lists; valley flashing (*ränndalsplåt*), ridge and barge boards
  count. The ridge must meet the roof at least 400 mm of short rafter below the main ridge: a lower window or a narrower
  dormer, else an error. It can be set back as well. Snow drifts
  into the valleys (EN 1991-1-3 5.3.4, μ2 up to 1.6 for the mean of the two pitches, `structure.yaml` snow.valley, `verify`): counted on
  the whole dormer roof and the jack rafters of the roof beside it, on the safe side.
  Sheets: case *storey and a half on rafters, a gable dormer*; check in `tieroof.mjs`.
- **Roof windows** (*takfönster*, an entry of `storeys[1].dormers` with `type: 'roofWindow'`, `roofwindow.js`,
  2026-12-25): a centre-pivot window 55 cm wide (maker's size CK02/04/06) in the slope above an eaves wall, its lower
  edge 100 mm above the knee wall or where the user puts it. The rafters stand on the joists (c/c about 400), too close
  for it, so the window gets a bay of its own: a joist each side 5 mm clear of the frame, the joists within one spacing
  of it spaced anew (`floorgeom.js`); no rafter is cut and every pair stays tied. The whole tie roof (rafters, joists as
  ties, nailing plates, collars) is sized for the widest strip beside the bay (`fl.trib`), the floor joists beside it
  by their checks scaled to that strip; a plumb header of the rafter section between the rafters above and below the
  frame, screwed through the rafters into its end grain (EN 1995-1-1 6.1.6, 8.7). The window counts in the energy
  balance (U 1.1, out of the sloping ceiling) and gives the room under it daylight. Bought as one unit with its flashing
  and vapour barrier collar (`roof_window`, an estimate, `verify: true`). Errors: not between rafters clear of the
  gables, beside the trimmers of a dormer or the stairs, below the knee wall, up to the collars or the ridge. Drawn on
  K-01 and in the elevations; a build step.
- **Limits.** One rectangular strip; joists across the ridge; a rafter in one stock length. Racking of the upper storey
  goes through the roof boarding and the gables: an info message, the engineer designs it.
- **Drawings.** K-01 with position numbers, K-02 the rafter pair, a sheet per dormer.

### One storey: the ceiling joists as tie (cold attic)

`rafter_tie` without an upper storey (`ceilingtie.js`; the bungalow): the *sparrtak med kallvind*.

- **Ceiling joists** (*bindbjälkar*) in the planes of the rafter pairs, on the eaves walls and on every interior wall
  along the ridge. Those walls become load-bearing. Joints only over such a wall; a joist longer than the stock
  (5.4 m, 6 m in 45 × 220) without one is an error. Depth 170–220 by calculation, deeper where that gives the full
  insulation at the eaves.
- **More than one roof strip** (stepped strips, 2026-12-26): each strip is sized on its own span and walls – joists,
  rafters, collars, nailing plates – with one joist depth for all, the deepest any strip needs, so the roof starts at one
  height. At the step each strip has its own rafter pair on its own joist, clear of the step, and the wider strip an
  edge joist on the wall beside the narrower one.
- **The gable at the step** (`stepgable.js`, 2026-12-26; tie roof and ridge beam): studs c/c 600 screwed to the end rafters
  of both strips – 45 × 120 in the gap of 120 between them on a tie roof; on a ridge beam 45 × 95 flat under the upper end rafter,
  lapped on the lower one, one on each side of a purlin. Nothing stands on the ceiling joists: the two end rafters, each with about half
  a bay of roof, sag together. By calculation: the studs under wind and the end rafter, the load on the two end rafters.
  Where both strips have a wall of their own at the step, or with pairs of collar ties, there is no place for studs: a warning
  (the engineer frames it). The higher roof runs on past the
  cladding there with a barge board and its batten, as far as it stays clear of the lower roof, and an abutment flashing lies on the
  lower roof (`rooflayers.js stepEdges`; under any roof structure with stepped strips).
- **A storey and a half over stepped strips** (2026-12-26): each strip has its own knee walls, rafters, collars, dormers and roof
  windows; a dormer keeps clear of the step as of a gable. An interior wall on the step runs up to the lower of the two ceilings; without
  one the space behind the knee wall of the narrower strip is open to the room beside it (an info). The gable above the lower roof is a
  heated wall (`stepwall.js`, practice): 120 mm wool between its studs, 45 mm between level cross battens inside them, its own line in the
  energy balance. Attic trusses (`attictruss.js`) the same, ordered per strip; the truss maker is told of the studs at the step. An overhang:
  one strip. Check *a storey and a half over an L* in `tieroof.mjs`.
- **Raised foot** (*upplyft takfot*, `roof.raisedFoot`): a heel block on the end of each joist lifts the roof so the
  loose-fill keeps its depth over the eaves wall. Auto takes the lowest block that does and fits the overhang; if none
  does, a warning gives the depth left and what would solve it.
- **Raised foot on stub posts** (*kortlingar*, `roof.footKind: 'post'`, `footpost.js`, 2026-12-25): instead of the heel
  block, a plumb post 45 × 145…220 on each joist over the wall plate, its top bevelled along the rafter; the rafter tail
  runs on by itself, so the joist ends at the wall line and the overhang does not limit the rise (200…500 mm). The
  thrust now acts above the tie: the post is a cantilever and the joint post – joist a moment joint, made with a plywood
  gusset (P30 15) glued and nailed on both faces over the joist, the post and the rafter foot. Checked against EN
  1995-1-1: the post in compression and bending (6.2.4) and shear with the gussets beside it, each nail group of the
  gusset (rafter, post, joist) for the force and its moment about the group (8.3, elastic, the kamspik capacity of the
  site trusses; the glue not counted), the gussets in tension across the joint (lever arm 0.75 b, plywood strength
  indicative), the joist as tie with the couple H · (f + b tan/2 + d/2) along its whole length. Drawn in the heel
  detail and on the sheet with the nail patterns; blocking between the posts, the anchor over the gusset; a build step.
  Heavy snow or tiles make it fail (the couple in the joist, the gusset across the joint): an error, not a quiet change.
- **Collar ties** over the cold attic at `attic_clear_mm` (1200) above the loft floor; M12, else M16, else a pair of
  collars in double shear; a brace along the ridge holds them sideways.
- **Storage loft** as over trusses (`loft.js`), the joists and walls under it designed for it. The bay of the hatch is
  widened; no joist is ever cut.
- **On a full upper storey** (2026-12-25): the same over two storeys (an upper storey higher than a knee wall): the
  ceiling joists on the walls of the upper storey, the roof on them. An interior wall of the upper storey along the ridge
  carries them only where an interior wall of the ground storey runs under it (the floor between is not designed for a
  line load); there the joists get their butt joints, and their reaction goes down that wall to the slab with the floor's.
  The two-storey template has its upper walls beside the middle wall below, so the joists would span 7.2 m and an error
  asks for a wall; with the upper walls over it (`tools/lib.mjs tieTwoStorey`) it passes. The form offers the raised foot
  and the loose-fill as on one storey.

### Option: an insulated storage attic (isolerat förråd, varm vind)

The second layer of wool lies between cross battens on edge (c/c 600, `warmframe.js`) under the rafters and inside the gable
studs. The floor runs between the heel blocks at the eaves, with a low lining (*fotskiva*) on their ends; wool between the
joist ends closes the strip over the wall plate. D-02 draws these eaves.

`roof.loft.kind: 'warm'`: the roof space up to the collars inside the envelope, for storage only – not heated, not in
Atemp, no room checks. `roof.loft.heated: true` (2026-12-24): kept above 10 °C, its floor counts in Atemp (a *vindsplan*, BFS 2026:9
1 kap. 5 §), taken as the inside area of the storey below because the sloping ceiling reaches down to the wall plate; airflow and hot
water per m² follow, the EP per m² drops. Still storage: no room checks. Rules `house_roof.warm_attic` (verify).

- Wool between the rafters (50 mm ventilated gap), a cross-battened layer to reach `target_u`, vapour barrier and
  plasterboard **down to the wall plate, without knee walls**: a knee wall leaves a cold triangle to insulate and seal
  apart. Over the collars a flat ceiling with 500 mm loose-fill. No insulation in the room ceiling below.
- The collars carry that ceiling at 1900 mm above the floor. Chipboard straight on the ceiling joists where a 45 × 220
  carries the storage load; the rest stays unfloored and is reported.
- **Windows in the gables** (`gable: true` on a window of a gable wall, `roofgable.js`; the button "+ window in the gable" on the wall):
  over a one-storey tie roof, insulated or cold. The sill counts from the attic floor (auto: 800, height 900, practice). Trimmers up to
  the end rafter, a header, a sill on cripple studs; in an insulated attic battens as deep as the cross-battened layer round the opening,
  and the frame must stay under the sloping ceiling and the collar ceiling (else an error with the excess in mm). In the energy balance
  only when the attic is insulated. The sheet "Gable framing" draws the studs of every gable with their places and lengths.
- An `energy.warmAttic` message compares it with the cold loft of the same house. For the bungalow it costs about a
  third more heat (2026-12-22): choose it only for storage that must stay dry and frost-free.

What is still missing: [open-work.md](open-work.md#1-self-built-roof-structures-as-strong-as-trusses).

## Site-built trusses (egenbyggda takstolar)

Roof structure `site_truss` (`sitetruss.js`, `structure/truss.js`): a W (Fink) truss with plywood gussets nailed and
glued on both faces. As strong when designed, more labour; factory trusses are usually cheaper and faster, and an
engineer (*konstruktör*) checks site-built ones – a warning says so.

- **Geometry.** Top chords with nodes at the quarter points, the bottom chord at its third points, four webs, c/c 600.
  Splices under a gusset. A gable truss has studs instead of webs.
- **Calculation.** Pinned joints, statically determinate: full snow, snow on one side, permanent load. Chords with the
  bending of their panel, webs with buckling, nails per member end (glue not counted), gussets, final deflection with
  creep and nail slip ≤ span/300. The smallest chords and webs that pass (`site_truss` in `rules/structure.yaml`,
  plywood values indicative, `verify`).
- **Building it.** Members in the cut list, plywood in whole sheets, ring-shank nails and PU glue in the shopping list,
  sheet K-02 with nodes, nails and cut lengths.
- **Raised heel** (*förhöjd takfot*, `building.roof.heel`, 300–900 mm): a heel post and a diagonal per end lift the
  roof, so the loose-fill keeps its depth over the eaves wall. Without the diagonal the pinned heel would be a
  mechanism. Factory trusses take the same setting; their maker designs it.
- **Double W.** Where no W truss passes, or a piece would be longer than the stock, the app takes a truss with nodes at the
  sixth points of the top chord and the fifth points of the bottom chord, eight webs. Where it still fails on the webs,
  their middle is held by a brace 45 × 95 along the house with a diagonal at each end (N / 50 per web). Not with a raised
  heel or a storage loft: those need the W.
- **On an interior support** (*mellanstöd*, `roof.trussSupport: interior`, 2026-12-25): the interior wall along the ridge
  in the middle half of the span (as for factory trusses) carries the bottom chord. Near the middle (within D / 12) a king
  post (*hängstolpe*) from a new node of the bottom chord up to the ridge is the extra web over the wall; elsewhere the
  nearer third point of the bottom chord moves over it. The truss is solved on three supports (stiffness method, so the
  share of the wall follows from the stiffness), and because the wall pushes up, webs that pull on two supports may push
  here: every web is checked in compression with buckling and in tension in every load case; a king post or web over the
  wall in compression longer than 1.5 m is braced at its middle like the webs of a double W. The bottom chord's bearing on
  the wall is checked (EN 1995-1-1 6.1.5, the reaction from the equilibrium of its node), the wall is load-bearing and
  gets its landings, a truss anchor on it; the truss drawing shows the support with its reaction. The reference house
  with i1 of 45 × 120 passes with chords 45 × 145 (45 × 170 on two supports); 45 × 70 studs in i1 do not carry it.
- **Limits.** Free span from eaves to eaves up to about 13 m with a W and 15 m with a double W (27°, snow 2.5 kN/m²; less
  under more snow), pitch 14–45°.

**The eaves of every truss roof.** A wind deflector (*vindavledare*) holds the loose-fill under the 50 mm gap
(`house_roof.eaves`, `verify`). The app reports the depth over the inside of the wall and counts the thin strip as an
element of its own in the energy balance. **A raised heel of 300 mm is the default** (2026-12-25) of the heated
templates on trusses that keep their roof – the house on a crawl space and the extension – with OSB on the studs
(`building.sheathing: osb`), which takes the racking of the higher roof; the anchor bolts follow from the racking by
calculation. Both run without an error or warning with it. The reference house and the two-storey house keep the
ordinary heel: they are the base of the hip, mono-pitch and L variants (which refuse a raised heel) and of most checks;
the annex too (300 mm takes its ridge over the 4.0 m of a building without a permit), and the garage and garden shed
are unheated.

**Details** (`output/details.js`, D-02 and D-03, 1:10): eaves, wall foot, gable and window, each a crop of the generated
model with the membranes and flashings drawn on it. The window follows *Fönster & Dörrar Montage Underhåll* and Nordiska
Fönster: outer joint open and drained, strip insulation, sealant inside; the head flashing over the casing and behind
the wind barrier, the cladding ending above it.
**Junctions** (`output/junctiondetails.js`, 1:10): the ridge, the exterior wall at the intermediate floor and the sill of an
outside door on the slab or over the crawl space, and the heel of a rafter pair. **Round windows and doors** (`generate/house/openingtrim.js`): casings, flashings, strip insulation,
backing strip, sealant, linings, window boards and packers are on the shopping list as amounts.

**Construction details** (`output/structuredetails.js`, the sheets after them): headers, seats, posts, piers and hold-downs, see
[structural-review.md](structural-review.md#construction-drawings).

## Gables above the wall plate (ridge beam)

Under a sloping ceiling on a ridge beam the gables above the wall plate stand between the room and the outside. They get
(`gablewarm.js`, 2026-12-26, practice, as the gables of an insulated storage attic): mineral wool between the 45 × 95 gable studs,
level cross battens 45 × 95 on edge c/c 600 inside them with a second layer, clear of the ridge beam, the purlins and their posts and
framed round the gable windows, the vapour barrier and plasterboard. The energy balance has them as a line of their own (U about 0.21);
before, it took the U-value of the walls for them while no wool, foil or plasterboard was on the list, and took the area of the
gable windows off twice. Under a tie roof the gable walls themselves run up to the rafters. Check *the gables above the wall
plate are insulated* in `purlins.mjs`.

## Purlins (åsar)

Roof structure `ridge_beam` with `roof.purlins` 1 or 2 (`ridgebeam.js`, `structure/continuous.js`; template *House, 1½
with purlins*). One or two limträ purlins per roof side shorten the span of the rafters (45 × 145 in the template) and
relieve the ridge beam – at the price of more posts.

- **Where.** At equal spans of the rafter, moved by up to a quarter span to keep the posts clear of gable openings. An
  interior wall across the ridge carries a purlin where a wall of the storey below runs under the post; otherwise the
  purlin passes over it. When a purlin fails, the error says where a wall below would carry a post.
- **A post over an opening** stands on its header, which is sized for the point load too; the load goes down the studs
  beside the opening to a pad under each side (`openings.js postOverOpening`).
- **Calculation.** The rafter is a continuous beam over the purlins (three-moment equation, EN 1995-1-1 6.1.5–6.1.7);
  its reactions load the walls, purlins and ridge beam. A purlin spans from post to post, joints over the posts; lower
  than 2.0 m above the floor is a warning.
- **Building it.** A long rafter gets a butt joint over a purlin and is calculated as such; a bevelled wedge gives full
  bearing (the calculation counts the full depth), or a notch (*hak*) by choice, `roof.seat: notch`, 35 mm deep and calculated with what is left; a butt joint over a purlin goes with it where the seat leaves both pieces 45 mm (up to about 20°, so mostly a mono-pitch roof). K-01 names the purlins with spans and posts.
- **Solid timber** (`roof.purlinMaterial: solid`, 2026-12-25): a purlin of 2 or 3 planks of 45 on edge, C24, 145–220
  deep (`rules/structure.yaml purlin.solid`), screwed together with ø6 in two rows c/c 300 and every plank joint over a
  post; the long lengths of 45 × 220 (6 m) where 5.4 m is too short. Sized as a glulam purlin, but each plank buckles
  sideways on its own between the rafters (EN 1995-1-1 6.3.3, on the safe side); the screws are checked for a rafter that
  bears on one plank only (8.7.1). Planks pass on spans up to about 3.3 m (the annex); on the 5 m spans of the reference
  house the deflection decides and the error names the largest of them – glulam there. Not under a mono-pitch roof.
- **On a wall along it** (*mellanvägg under åsen*, 2026-12-25): an interior wall along the ridge that the user marks
  load-bearing draws a purlin within reach (a quarter span) right over it, and carries it on posts on the wall – from
  300 inside its ends, at most `purlin.wall_post_spacing_mm` (1800) apart, moved clear of its doors and windows, each on
  a pack of studs and a pad in the slab like any post; on an upper storey only where a wall below runs under the post. The
  purlin spans between those posts and the walls across; the walls across carry it too where that gives a smaller
  section. Not marked, the wall gets a hint: marking it load-bearing makes its doors need jack studs, which a door close
  to a junction may not have room for (an error then says so).
- **More than one roof strip** (stepped strips, `roof.lRoof` stepped, 2026-12-25): where the ridge beam or a purlin of a
  strip ends at the step to the next strip with no wall across under it, a free-standing limträ post on a post base on
  the slab carries the end (on the ground storey), moved in clear of the walls there, a pad under it; over a wall that
  runs along the beam under the step, a post on that wall, turned along it. The gable of the higher strip above the
  lower roof stays a warning (the engineer frames it). A gable roof with a valley over an L stays on trusses.

**Collar ties on the ridge-beam roof** (`roof.collar` with `ridge_beam` and no purlins, `collar.js ridgeCollar`,
2026-12-25): a collar beside each rafter pair under the ridge beam carries the flat ceiling (`roof.collarCeiling`, default
2400) and ties the pair under snow on one side and wind. The pair is solved as a plane frame on the beam (feet on the wall
plates, the ridge on the beam, no tie); the rafter stays as sized on its own, the collar (compression with buckling or
tension, bending from the ceiling), its M12 bolts and the splitting of the rafter at them by calculation. The collars must
stay under the beam (an error gives the highest ceiling that does); no collar through a post of the beam; the interior
walls stop at the flat ceiling, the walls under a post go on up to the beam. Not with purlins (an error: their posts stand
where the ceiling would be).

## Bungalow with a storage loft, Torsby

Template `bungalowTorsby` (`?template=bungalow`): an *enplansvilla* of 100 m² with a storage loft (*vind*) for a plot in
Torsby (Värmland), towards passive-house level. The plan itself is in `core/project.js`; the numbers are what the app
computes (2026-12-22).

**Choices**

- **Roof**: rafter pairs with collar ties on the ceiling joists
  ([above](#one-storey-the-ceiling-joists-as-tie-cold-attic)), because the owner builds it without factory trusses or
  plywood. The 6 m stock length sets the overhang at 350 at 35°; a wider overhang in one piece needs a lower pitch, and the
  error of a too long rafter names both limits (at 35° a rafter in stock reaches 360 mm; 600 mm fits at 31° or less, and
  the bungalow passes there) – the fix offers the pitch. A rafter joint is not offered: in a three-hinged pair a joint needs
  a support under it, and at the heel the nailing plates take both faces. Walls along the whole ridge (i1, i2) carry the joists; the
  hatch lies in the corridor between them. Site-built trusses (heel 450, overhang 500) remain an option.
- **A cold loft, not a storey and a half**: a heated storey needs a real stair, counts in Atemp and puts the insulation
  in the slope; here 600 mm of loose-fill lies flat on the ceiling.
- **Climate** (`rules/climate.yaml`): sk 3.5 kN/m², the upper value for the municipality; look the plot up on the snow
  map of BFS 2024:6 before the roof is designed. The frost depth is not modelled.
- **Plan**: living room, kitchen, three bedrooms, an accessible bathroom, laundry with the heat pump off the hall. Main
  glazing south; interior doors 10M; every room check passes.

| Element | Build-up | U (W/m²K) |
|---|---|---|
| Walls | `wall_passive_460`: studs 45 × 195, crossed 45 × 195, service cavity 45 × 70, all with wool | 0.095–0.108, 0.101 over the walls (15–31 % timber in the studs) |
| Ceiling | 600 mm loose-fill | 0.069 |
| Loft hatch | insulated loft ladder | 0.51 |
| Slab | 100 concrete on 400 EPS S100 | 0.079 |
| Windows, doors | passive products | 0.8 |

**Energy** (BFS 2026:9, monthly method): Um 0.149 W/m²K (≤ 0.30), primary energy number 42 kWh/m² Atemp (≤ 103), with an
air/water heat pump, FTX and q50 0.3; the heat loss at DVUT 2.3 kW.

- **Wall U ≈ 0.10** (2026-12-25): the generated framing puts studs at every opening, so the crossed layer 45 × 95 of
  `wall_passive_360` reaches only 0.12–0.14. `wall_passive_460` crosses 45 × 195 over the studs: stock timber and batts,
  no I-joist stud; the screws through the crossed layer are 8 × 240, 45 mm into the stud. The thicker wall brings the inside face in, so
  the auto choice would take a lower heel block and 45 × 195 ceiling joists whose nailing plates do not hold the thrust; the
  template chooses 45 × 220 (`roof.ceilingJoist`, Roof → Ceiling joists) and the heel block 195.
- **Thermal bridges of passive details** (`rules/physics.yaml` `thermal_bridges.passive`): a slab on 400 mm EPS or more with
  its edge element takes ψ 0.05 W/(m·K) (a ground junction hardly comes below 0.04, SINTEF Byggforsk), a passive window or door
  (product `*_passive`) fitted in the insulation layer 0.02 (MDPI Sustainability 18(7) 3474: from 0.27 in the frame plane);
  the other houses keep the ordinary values.
- **Local climate**: the heating power uses the DVUT of the town of the municipality, or the plot's own (`site.dvut`, Energy →
  Design winter temperature of the plot) – a plot higher up or in a hollow is colder; the message says which.
- **Heat sources against the heat loss**: a ground source or air/water heat pump gets the size to buy (`energy.size`); the others
  are held against what they give (`sourcePower`, `energy.power`): the exhaust air heat pump at most 6 kW (NIBE F730), a pellet boiler
  at least about 10 kW (an accumulator tank for a small house), district and electric heating have no fixed size.
- **FTX and the outdoor unit**: the unit, its ducts, valves, silencers and the outdoor air intake were already drawn and counted
  (`ducts.js`); the outdoor unit of the air/water heat pump (`outdoorunit.js`) stands on a ground stand of 470 mm beside the
  outer wall nearest the technical room, clear of the openings and 3 m from bedroom windows, with its wall passage on the list.
  A place the user gives it (point `outdoor`) stays; one in front of an opening or by a bedroom window is a warning.
- **Structure**: racking across the house 80 %, along it 60 % (the anchor bolts that the sliding needs are added by calculation,
  `stability.js`).

### Storage loft (`roof.loft`, `loft.js`)

A **railing** 900 high stands at the edges where the floor touches the hatch, open over 600 mm where one steps off the
ladder (practice); green on K-01. Its posts are bolted to the joist and checked (`railing.js`), like
those round the stairs opening. `building.railing: {height, infill}`: BFS 2024:9 2 kap. 11 § names no height (it follows from the
use and the height of the fall), so 900, 1000 or 1100 can be chosen; `infill: built` lists a handrail 45 × 70, a bottom rail and
balusters 45 × 45 with at most 100 mm between them instead of a railing per metre. `roof.loft.railing: false` or the checkbox in the panel of the hatch leaves it out.
Along the open sides of the flights and landings the railing is drawn too (`stairrail.js`: posts, handrail, bottom rail and balusters, raking
with the nosings; over winding treads high enough for every one). Where a flight comes up beside the edge of the opening it stops at the ceiling.

- **Where**: between the inner webs of W trusses, or as wide as the rafters leave `min_free_height_mm`; beside the
  hatch, the joists in one stock length.
- **A storage room in the trusses** (`roof.loft.kind: 'room'`, *förrådsrum*, `roomtruss.js`, 2026-12-26): factory trusses with two knee
  posts and a collar instead of the W webs, over one storey or a full upper storey. The knee posts stand where the top chord is 1200 mm
  above the floor, the collar at 2100 mm where the ridge leaves room for it, the room no wider than one riser in a stock length
  (practice, `loft.room` in `rules/framing.yaml`). It stays a cold attic: the loose-fill lies on the ceiling. Pitch 27–55° and a span up to 10 m, as attic
  trusses; the truss maker designs them, the app gives the order. Less than 1900 mm free height is a warning. Gable trusses keep their webs.
- **The whole attic** (`roof.loft.side: 'all'`, in the panel of the hatch; `loftfloor.js`, 2026-12-26): from the second truss or joist to the
  last but one, round the hatch. The joists run in stock lengths that lap 100 mm over a riser (practice); at the hatch they stop at
  the members beside it, with a joist on each side of the well and, in the wide bay between factory trusses, a header. All trusses
  or ceiling joists under it get the storage load; in the bungalow the joists then span too far (an error names it) unless a beam on posts
  lies under them (`wall.beam`).
- **Building it**: risers (*påbyggnad*) on the bottom chords up to the top of the insulation, joists 45 × 220 along the
  ridge, 22 mm chipboard, the loose-fill blown under it. Storage load qk 1.0 kN/m², Qk 1.5 kN.
- **Hatch**: an insulated loft ladder in a hall or landing, clear of walls, with noggins, a trimmer and a well of OSB. No joist or truss is cut: the two beside
  the hatch move apart. Checked (`hatchframe.js`): the ladder (0.35 kN) with a person on it (2.0 kN) on one noggin, its angle brackets, and the
  ceiling joists beside the hatch with their own load and the pull of the rafters (the person or the storage load, not both: EN 1991-1-1 6.2.1 (4)). Where such a joist bends too much it gets a second plank; under trusses the truss maker or the truss design does the chords.
  The ladder is drawn folded out (3D and floor plans), towards the side with the most room; less than 700 mm of floor before its
  foot is a warning. It runs across the ridge, between the joists: in the bungalow it comes down in the hall, not across the corridor.
  In the plan the hatch is an object like a door: drag it, type its place, or let the app find one (a hall, with floor before
  the ladder, beside joists that can carry the floor). A place of the user is never moved; K-01 shows the floor and the hatch.
- **Trusses**: site-built ones carry the loft in their design, and the two beside the hatch move apart (a truss is never
  cut); for factory trusses the order names the loads. On a plan with more than one roof strip (2026-12-26) the loft
  stands in one: the strip the hatch is in, else the widest with a hall under it; only its trusses or joists carry it. The
  insulated storage attic is that strip too, the others keep a cold attic: at the step an insulated partition (`warmstep.js`, studs 45 × 95
  hung from the end rafters and their collar, the foot clear of the floor so that the roof does not come down on the end joist – practice),
  the end pair with it calculated as a plane frame, a deeper collar where it needs one.

### Headers made on site (`building.headers`)

`auto` tries plies of 45 screwed together (2, 3, then 4 as the frame layer allows) before it buys glulam. `solid` refuses
glulam: when nothing passes, an error names a narrower opening or more support. `glulam` asks for it.

A header stands tight under the top plate on jack studs; a head on the flat closes the opening. In a raked wall it stays
at the opening, with cripple studs above it.

**Sandwich.** In an insulated outer wall the header is a plank flush with the outside of the frame, mineral wool, and one
or two planks flush with the inside: no pocket that cannot be reached, no loose wool, something to fix the wind barrier
to. The joists press more on the inner planks, so with 1 + 1 each plank is checked for 67 % of the load, with 1 + 2 for
50 % (own estimate, reasoning in `rules/structure.yaml` `header.sandwich`, `verify`); the planks are therefore often one
size deeper than together. Where no sandwich passes (wide patio doors) or fewer than 45 mm of wool fits, the planks stay
together, flush with the inside, with wool outside them. `packed` always asks for that. TräGuiden ("Bärande väggar –
generellt", 2026-12-22) shows the beam on support studs, not how it is divided over the depth.

## Load-bearing interior walls

**Who decides.** Each interior wall is *auto*, *load-bearing* or *not load-bearing* (its panel; `loadBearing`, kept apart
from what the generators add). On auto a wall becomes load-bearing when the floor above, a post, the ceiling joists or
the trusses need it; an info message says so. If a post lands on a wall marked *not load-bearing*, it is checked as
load-bearing with a warning – never quietly.

**Slab on ground** (`slab.js` `thickenings`): a thickened strip under every load-bearing interior wall and a pad under
every post, the narrowest that passes the long-term pressure on the EPS S100 (≤ 30 kPa, creep), its ultimate limit and
the concrete as an unreinforced footing (SS-EN 1992-1-1 12.9.3). Where no width passes as plain
concrete, bars ø12 c/c 200 across the strip count (bending and shear, EN 1992-1-1 6.1, 6.2.2), then EPS S200 or S300 under it (2026-12-26). Values in
`rules/structure.yaml` `foundation` (`verify`). The foundation plan shows strips, pads and anchor bolts; the engineer decides the reinforcement.

**Ridge** (`ridgecaps.js`): ridge tiles one by one on a ridge batten (*nockläkt*), or a folded cap on a sheet roof; in 3D since 2026-12-23,
bought by the metre as before, the batten new on the list.

**Crawl space** (`crawl.js` `sizeBand`): a wall across the joists becomes a beam line with piers, a post gets its own
pier; a wall along the joists is a warning (a doubled joist, by the engineer).

**Trusses on an interior support** (*mellanstöd*, Roof → Truss support): the wall along the ridge in the middle half of
the span carries the trusses with the reaction of a two-span beam. The truss maker designs them. An upper wall needs a
wall under it; the build-up must be able to carry it (45 × 95, not the 45 × 70 partition).

## Crawl space, annex, garage, extension

The crawl space has a block foundation wall on a strip footing, an anchored sill, glulam beams on piers where a span
needs them, joists as in the intermediate floor, vents, and the U-value of EN ISO 13370 9.3. The annex and garage are
checked against the limits of their building type (`rules/building_types.yaml`); the extension leaves the existing wall
unbuilt and ends its walls and roof on it.

## Groundwork and foundation for self-builders

`generate/house/groundwork.js` works out what lies under and around both foundations; `layout.slab.ground` feeds the
drawings, the shopping list and the build sequence. Rules: `rules/framing.yaml` `groundwork`, `rules/structure.yaml`
`foundation.frost` (all `verify`: the engineer and the geotechnical survey decide).

- **Excavation**: 600 mm outside a slab, a trench for the footing of a crawl space; crushed stone (*makadam*) of 150 mm
  or more on geotextile, so that the foundation lies at least 400 mm deep; a drain with a fall of 5 mm per m.
- **Bars**: ø12 K500C in the edge (2 at the top, c/c 200 at the bottom), the strips, the pads and the footing; laps of
  60 diameters (720 mm, EN 1992-1-1 8.4 and 8.7), corner bars of 750 × 750, in 6 m stock. The concrete passes as
  unreinforced in the calculation; the bars are customary, not calculated.
- **Frost insulation** (*markisolering*): the worst-case rule of Grundboken (EPS-bygg, after SS-EN ISO 13793) with a
  frost depth by Fgeo of the municipality: half the depth wide along the sides, 0.75 of it at the outward corners. Only on
  ground that heaves; `foundation.frostInsulation: false` leaves it out.
- **Drawings**: K "Setting out, excavation and drain", K "Reinforcement of the foundation" with its bar list, and
  the details of the edge, its corner, a drain through the radon membrane and the footing (`foundationdetails.js`).

**Kind of ground** (2026-12-23, `building.foundation.ground` and `groundwater`): the design pressure comes from
`rules/structure.yaml` `foundation.ground.kinds` (former EKS, BFS 2015:6 table I-2; halved for sand and silt under high
groundwater). Not chosen: 100 kPa assumed, as before, and a message says so. The pressure spreads 2 : 1 through
the crushed stone, whose weight counts; for the footings of a crawl space only on a chosen ground (not known: no spread). Soft ground is an error: it needs a geotechnical engineer. Frost insulation is
proposed on ground that heaves or is not known and left out on rock, gravel and sand; the user's own choice always wins.

**Load-bearing walls on a crawl space** (2026-12-23): across the joists a wall stands on a glulam beam on piers, over the whole band
also when the wall covers a part of it. Along the joists (`crawlwalls.js`) two or three joists right under it – where it stands on the step of an L beside its line, with one joist more across the line screwed to them – screwed together, sized
with its line load, on piers of their own where the bay is too long or a post stands on them. Where they end on a beam line the
beam gets a pier; on the foundation wall their reaction counts in the check of the footing. Pads up to 1200 × 1200 × 400.

**A wall under the floor instead of beams on piers** (2026-12-23, `building.foundation.support: wall`, `crawlinner.js`): under every
line where joists meet, the blocks, courses and sill of the wall around the house, on a strip footing of 500 to 1000 mm, the narrowest
that passes (ground, unreinforced concrete, masonry with f_k 2.0 N/mm², Benders Leca type 3). One opening of 440–500 mm between two
joists and up to the sill, so it needs no lintel; vents every 4 m. Under a post the top course is a cast block. The number of lines
stays the same: it follows from the span of the joists, about 3.3 m for 45 × 220 c/c 600, where the 1.5 mm under 1 kN governs. A
load-bearing wall along the joists keeps its pack of joists, on piers where the bay is too long.

## Floor heating (golvvärme)

`building.floorHeating: { ground, upper, covering, manifold, manifoldUpper }`; off by default. Water in 17 mm pipes, in
the slab under the mesh, or on a timber floor (over a crawl space or between storeys) in grooved floor chipboard with
aluminium plates, across the joists. Rules and sources: `rules/physics.yaml` `floor_heating`.

- **Heat need** per room: its share of walls, openings, roof, thermal bridges and ventilation at the design winter
  temperature of the municipality (SMHI/Boverket, one day, 1991–2020). The check compares the sum with the house.
- **Output**: the tables of Uponor, lowered by the floor covering (EN 1264-2); the spacing in the slab is the widest of
  200, 150 and 100 mm that manages with cool water. A warning when a floor gets too warm or needs water above 35 °C.
- **Loops**: at most 100 m with the feed, one room per loop, at least 100 mm from every wall (no bolt meets a pipe), to
  the manifold through the doorways only. The plan shows each loop with its length, spacing and flow.
- **Energy**: the extra loss of the warmer floor to the ground or the crawl space counts in the heating need.
- **Not done**: no pipes are left out under a kitchen or a bath, the pump and the pressure loss are not sized, and the pipes
  are not in the 3D model. The installer designs, balances and tests the system.

**Layout, pump and kitchen** (2026-12-23): every heated room gets pipes, halls and landings too. Pipes that pass through a
hall to other rooms are drawn one by one and count as its heating; what is left is filled with loops that follow the shape
of the room (`heatingfill.js`). A bare spot over 1.5 m² is named. No pipes under kitchen units and the fridge
(`core/furnishplan.js` proposes where they stand; the user picks the wall, or asks for pipes there too). The pressure loss
of each loop (Darcy–Weisbach, Blasius) gives the flow and head of the pump.
A bathtub (`room.bath: tub`, or `both` for a shower and a bathtub) keeps the pipes out as well. The bathtub has its own outlet and trap at its end on a branch of its own (50 mm), and its own hot and cold pipe; the floor drain of the room lies in the shower, or in front of the tub when there is none. A room too small for both gets a warning. A washing machine likewise has its own outlet (50 mm, with a trap), and a room with a washing machine or a heat pump gets a floor drain of its own in front of it (Säker Vatten), unless a shower in the same room already has one.

The ceiling under the intermediate floor (`building.floorCeiling`): battens (glespanel) c/c 300 with one layer of plasterboard, or `channel`: resilient channels (akustikprofil) c/c 400 screwed to every joist with two layers of plasterboard screwed only to the channels – the footsteps from upstairs much less heard below (`sound.js` estimates both from tabled build-ups). Rooms can share a thermostat (`room.thermostat`: the id of the other room).

## Hip roof (valmat tak)

`building.roof.shape: 'hip'` (`generate/house/hiproof.js`, `hipposts.js`; 2026-12-23): the same pitch on four sides, no gables.

- **Where.** A rectangular plan (four exterior walls), one or two storeys, factory trusses, the ridge along the long side and at
  least 600 mm long. Another structure, a raised heel, a storage loft or an interior truss support is refused with the reason.
- **Trusses.** W trusses between the hips; from 2400 mm inside the end wall (rule `house_roof.hip`) trusses with a flat top as high
  as the hip plane, the first of them the girder; jack trusses from the end wall in joist hangers on the girder; short jacks and
  a hip rafter at each corner. A proposal: the truss maker designs the set and may divide it otherwise.
- **Loads.** Every truss and jack brings its reaction to the wall under it. The girders stand on posts of two or more studs, beside
  or over an opening, down through a lower storey to a pad in the slab; a pad that would crack as plain concrete is checked
  with the bars it gets anyway (EN 1992-1-1 6.1, 6.2.2). Two truss anchors at each girder bearing.
- **Around it.** Tiles on ridge and hips, fascia, ventilation and gutters on four sides with corner pieces, the loose-fill thinner
  along all four eaves, wind on the hip instead of a gable. Prices of the hip trusses are indicative (`verify`).

## Mono-pitch roof (pulpettak)

`building.roof.shape: 'mono'`, `building.roof.high: 'c1' | 'c0'` (`generate/house/monoroof.js`; 2026-12-24): one plane from the low
eaves to the high side.

- **Pitch.** Mono trusses from 6° (the minimum of sheet metal; builders name about 9°, the truss maker decides, `verify`) to 45°;
  below 14° an info line on snow, leaves and the covering.
- **Over an L or a T** (2026-12-26): every strip of the plan its own span, all high on the same side. With the low
  eaves in one line the roof is one plane; with the high sides in line there is a step, its wall clad and flashed as between stepped
  gable roofs, and the snow drifted against it counts (EN 1991-1-3 5.3.6). On rafters every strip has its own purlins;
  where the high sides stand on one wall one wind beam runs along it. Against an existing wall: a rectangular plan only.
- **Where.** Factory trusses or rafters (below), over one storey or over the upper storey of two (2026-12-24:
  the trusses stand on the walls of the upper storey, as a gable roof does). Another structure, a raised heel, a storage loft or an
  interior truss support is refused with the reason. The eaves walls are the same height.
- **Trusses.** Mono trusses (*pulpettakstolar*) with N webs: the bottom chord on both walls, a tall end post on the high wall, the
  top chord over both overhangs. The truss maker designs them; a truss anchor at each bearing.
- **The high side.** Between the end posts a noggin at the wall line and a stud in each bay on the top plate; the wind barrier and
  the cladding carried up to the top chords. Gables are right-angled triangles.
- **Around it.** One covering plane; no ridge caps but a top flashing (*pulpettaksplåt*, price from a ridge flashing, `verify`)
  over a fascia at the high edge; eaves ventilation at the low eaves and under the high edge; the wind deflector and the thinner
  loose-fill only at the low eaves; one gutter. The roof plan shows one fall arrow.

### Mono-pitch roof on rafters

`roof.structure: 'ridge_beam'` with `shape: 'mono'` (`generate/house/monorafters.js`, 2026-12-24): rafters from the low eaves to
the high edge, a sloping ceiling insulated between them (as under a ridge beam: `R.ridgeBeam`, rooflayers.js `monoSlope`).

- **Supports.** No ridge: the rafter is a continuous beam over [low wall, purlins, high wall] (ridgebeam.js `rafterSpans`, the
  three-moment equation), sized as the rafters of a ridge-beam roof (EN 1995-1-1, the notch and the wind included). Purlins
  (*åsar*, glulam) on posts in the gables and on interior walls across the slope (`lineBeam`, `linePosts`), placed at equal spans
  from the low wall and moved (up to a quarter span) clear of openings and onto walls that can carry a post – in an upper storey
  only where a wall of the storey below runs under it, and not at a door whose side posts would find none. `roof.purlins` 0–3
  (three: the rafter runs the whole span, as long as both halves of a gable roof); unset, the fewest with which the rafters pass
  within the stock lengths and every purlin finds a section (an info names the choice). A rafter longer than the stock is in
  pieces with butt joints over the purlins (nailing plates each side), from the low eaves up.
- **Knee wall** (*knävägg*) on the top plate of the high wall: a bottom plate screwed to the top plate, studs under the rafters
  c/c 600, a double top plate with staggered joints over studs (within the stock), its inner top edge under the rafters; a
  bevelled seat block on it (or the notch), a screw from above and a rafter anchor per rafter. Its studs are as deep as the wall's,
  deeper where they do not pass as columns under the rafter reaction with the wind across (EN 1995-1-1 6.3.2; an info). Outside the
  wind barrier and the cladding up to the rafters; inside insulation, vapour barrier and plasterboard by quantity; its area is
  heated wall in the energy balance ("Knee wall above the wall plate"). Its studs stand over the studs of the wall below
  (`kneeframe.js`: the wall's studs that reach its top plate, the ends, gaps over c/c 600 filled), so a rafter may land
  between two studs: the double top plate is checked laid flat under a rafter midway (EN 1995-1-1 6.1.6).
- **Top plate under the knee wall, wind sideways** (`windbeam.js`, 2026-12-25). No ceiling at that height holds it: the wind on
  half the wall and half the knee wall (qp at the top of the knee wall, cpe zone A plus cpi, rules `wind`) loads the wall top
  plate and the knee wall bottom plate laid flat between the walls across (bending, deflection L/300). Where the two plies do
  not pass, a glulam wind beam (*vindbalk*) laid flat on the room side of the service battens, in pieces between the walls
  across: the smallest that passes, screws 8 mm into the top plate c/c 600–200 checked against their withdrawal (rule
  `anchors.screw_8_withdrawal`), two angle brackets at each end; the end reaction is said for the engineer (the wall across as a
  bracing wall). A failure is an error naming the way out.
- **Spliced studs** (`studsplice.js`, rule `structure.stud_splice`, 2026-12-25). A knee wall or gable stud longer than the stock
  (5400 less end trims) is two pieces with a butt joint and a lap piece (*skarvlask*) of the stud's section on one face,
  screws 6 × 80 each side in rows, spacings by EN 1995-1-1 table 8.2 (as for nails); the joint at least 300 mm above the foot. The
  most loaded screw under the wind moment and shear at the joint (polar moment of the group) is checked against its lateral
  capacity (8.2.2) and is part of the stud's result. Gable studs past the stock get the depth (95–220) with which they pass as
  columns under the end rafter and wind zone A.
- **Low roofs.** Where the lowest purlin has too little height between the rafters and the wall plate for a section that
  passes, it moves up the slope in steps (rules `purlin.shift_step_mm`, up to `max_shift` of its span; an info). Otherwise
  free-standing posts (below); where those cannot stand (a crawl space), the error names the section that would pass, the
  pitch at which it fits, fewer purlins or a wall across.
- **Free-standing posts** (`freeposts.js`, 2026-12-25), the last way out, on a slab only: where a purlin or a ridge beam fails
  with the walls across, up to two glulam posts split its longest spans (near the middle, 200 mm clear of the line of every
  wall), each on a post base with 2 expansion anchors, its own pad under the slab (slab.js, the punching and bending checks of
  the other pads) and an info naming the room. The post is the smallest glulam at least 90 wide that passes as a free column
  (6.3.2). On an upper storey a post on a wall with no wall below goes on down: squash blocks in the floor zone (the joists
  stand aside, as over interior walls) and a glulam post from the slab to the floor, checked. A 45 × 70 partition that cannot
  carry a post even with the most studs (heavy snow) gets the post free beside it, 250 mm along the beam. A ridge beam ending
  against an existing building stands there on a free post 10 mm clear of its wall. Over a crawl space the errors stay.
- **Lean-to on rafters** (`leanrafters.js`, 2026-12-25): the rafters run from the low wall to the existing wall, their high end
  10 mm short of it, on a ledger 45 × 195 screwed into its studs (rule `house_roof.lean_to`, the load the rafters' reaction),
  on a glulam beam on posts beside it or on a stud wall of its own (`roof.leanSupport`, as under trusses; their tops under the
  bearing edge of the rafters). The top of the support is planed to the pitch (or the rafter notched); a screw from above and a
  rafter anchor per rafter; the end rafters stand on the gable walls. No knee wall.
- **Gables** right-angled triangles, studs under the end rafters (clear of the knee wall and the purlin posts).
- **Loads.** `s.eavesShare` = the rafter reactions at the low and the high wall (tributary of the walls, wind uplift, racking);
  `s.beamLines` the purlins (uplift on their screws and brackets). The framing plan draws the purlins, their posts (free ones
  in the legend) and the knee wall. The eaves detail is drawn at whichever side is low; the knee wall detail (D sheets) shows the
  laps of the vapour barrier at the top plate and at the rafters.
- The reference house is checked with the slope along x (ridge `y`), where the wall between the bedrooms and the living area
  carries every purlin (tools/lib.mjs `monoRafterHouse`), and with the slope along y (free posts in the living room).

### Lean-to roof (pulpettak mot befintlig vägg)

An extension whose existing wall runs along the ridge, with `shape: 'mono'`: the high side is that wall (proposed with an info line
when `high` is not set; a low eaves against the existing wall is refused – water and snow would run against the building).

- **Bearing.** The mono trusses stand at the existing wall on a ledger 45 × 195 (*bärregel*) with its top at the top plates,
  between the new side walls, screwed through the wind barrier into every stud of the existing wall: 8 mm screws, at least 2
  per stud, more by the line load of half the roof (ULS 6.10b) over a lateral capacity of 2.0 kN per screw (EN 1995-1-1 8.2.2 by hand,
  rule `house_roof.lean_to`, `verify`). The existing wall then carries the high side: the engineer checks the wall and its foundation.
- **Beam on own posts** (`roof.leanSupport: 'posts'`, `leanbeam.js`, 2026-12-24): instead of the ledger, a glulam beam 90 wide
  20 mm clear of the existing wall, its top at the top plates, on limträ posts 90 × 135 on post bases on the slab (2 expansion
  anchors each), two angle brackets and two 8 mm screws from above per post. The fewest posts (at the side walls and between
  them at equal spans) that let the beam (sizeMember, EN 1995-1-1) and the posts (columns free standing, 6.3.2) pass. The
  existing building carries nothing; the point load on the slab under each post is said for the engineer. A post in front of
  a door or window of the existing wall is a warning (not moved); over a crawl space an error.
- **Stud wall of its own** (`roof.leanSupport: 'wall'`, `leanwall.js`, 2026-12-24): a load-bearing stud wall the same 20 mm clear
  of the existing wall – bottom plate on a sill seal, expansion bolts c/c 1200, studs C24 c/c 600 (the narrowest of 45 × 95 … 195 that
  passes as a column, held about its weak axis by the plasterboard on the room side, EN 1995-1-1 6.3.2), a double top plate the
  trusses stand on, its upper plate screwed into the cap plates of the side walls. A door or window of the existing wall gets an
  opening in it: a header of two plies by calculation on jack studs, king studs, cripples over it (and under a sill). The line load on
  the slab edge under it is said for the engineer; over a crawl space an error.
- **Top.** The trusses end 10 mm from the existing wall, no overhang there; an abutment flashing over the top of the covering, up
  under the existing cladding; the underlay turned up behind it. Detail sheet "Lean-to roof against the existing building".
- **Ventilation.** In at the low eaves, out through grilles high in both gable triangles (practice; HABO 150 × 150, `verify`).
- **Snow.** With `existingAbove` the drift against the higher building (EN 1991-1-3 5.3.6) over the depth of the roof.

## Hip roof over a plan with wings (vinkelhus, L, T, U)

`building.roof.shape: 'hip'` on a plan with one or more wings (`generate/house/hipl.js`, the roof surface in `roofsurface.js`; an L
2026-12-24, more wings 2026-12-26).

- **Where.** Factory trusses. The part along the ridge direction is the main roof, a whole hip roof; every wing across it, on one
  side (an L, a T, a U) or on both (a cross), has a hip at its outer end. Two wings on one side stand at least both overhangs and
  1200 mm apart (rule `hip.between_wings_mm`, practice); a wing in steps is refused. A wing wider than the main roof (its ridge would stand
  higher) or one that stands out less than its hip setback + 1200 mm is refused with the reason.
- **Trusses.** The main roof as an ordinary hip roof. The first truss of the wing is a girder in line with the wall of the main roof:
  it carries the ends of the main trusses over the opening into the wing (the junction load is added to it, its posts in the walls
  below as at every girder). The valley is built on the main roof with lay-on trusses (*påstolar*) c/c 600, from the girder to the
  ridge of the wing, each fixed with truss anchors on the top chords it crosses (Svenskt Trä / truss makers' practice; `verify`).
- **Roof surface.** The covering is the upper envelope of the two hip roofs (each rectangle grown by the overhang): faces, ridges,
  hips and the valley follow from it. Ridge caps over ridges and hips; valley flashing (*ränndalsplåt*) on a valley board; fascia,
  eaves ventilation and gutters around the outline with corner pieces.
- **Ceiling.** The loose-fill thinner along every eaves, the wind deflectors only where there is eaves (not across the opening into
  the wing); load widths on the walls from the roof part they carry (the larger on the wall in line from the main roof into the wing).
- **Drawings.** The roof plan with the wing's fall arrows; the elevations and sections from the 3D model.

## Gable roof on an L-shaped plan with a valley (vinkelhus med sadeltak)

`building.roof.shape: 'gable'` with `roof.lRoof: 'valley'` on a plan with wings (`hipl.js`; 2026-12-24). Without `lRoof` an L
under a gable roof keeps its stepped roof strips, each with its own gables.

- **Where.** As the hip roof above, also a T, a U or a cross: one or two storeys, factory trusses on the outer walls, no raised heel or storage loft; the wing at
  least 1200 mm out from the main roof and not wider than it. Anything else is refused with the reason.
- **Trusses.** The hip set without hips: W trusses over the main roof with a gable truss (*gavelstol*, studs for the cladding) at
  both ends; in the wing the girder in line with the wall of the main roof, W trusses and a gable truss at its outer end; lay-on
  trusses (*påstolar*) on the main roof for the valley (truss makers' practice; `verify`). The girder is a plain girder truss
  (*bärande takstol*, indicative price, `verify`).
- **Roof surface.** The upper envelope of the two gable roofs (`roofsurface.js`, gable sides with no hip): the ridges and two
  valleys a wing, also where the side of the wing runs on in line with the end of the main roof (the slope drains into it there). The verge overhang (`gableOverhang`, at most 300 mm by default) at the gables; where the end of the main roof is in line
  with a side of the wing the eaves overhang runs on. Barge boards (*vindskivor*) up the gables, fascia and gutters along the eaves.
- **Gables and ceiling.** The gable cladding of the main roof with its strip, the wing's gable in its own frame. Eaves insulation and
  wind deflectors only along the eaves, not under the gables; the loose-fill thinner along the eaves only.
- **Drawings.** The roof plan with the fall arrows to the eaves only (none at the gables).

## Attic trusses (vindsstolar)

`building.roof.structure: 'attic_truss'` (`generate/house/attictruss.js`; 2026-12-23): factory trusses with a room in them.
The bottom chord is the floor joist of the upper storey, the collar carries its ceiling. Rule `house_roof.attic_truss`.

- **Where.** A storey and a half on a rectangular plan, the trusses across the short side, pitch 27–55°, at most 10 m between
  bearings (a load-bearing wall along the ridge may stand under them). A dormer is refused: it cuts through several trusses.
- **Order.** The shopping list has the truss with its span, pitch, room, loads and spacing, and the loose rafters of the gables. The chord
  sizes are a proposal; the truss maker designs the truss and gives the reactions. Prices are indicative (`verify`).
- **Loads.** The app checks what stands under the trusses: walls, headers and slab. How much of the roof goes to an interior support
  depends on the truss; the app takes a quarter (estimate, `roof_on_support`, `verify`).
- **Stairs.** The opening lies between two doubled trusses, parallel to them and at most 1100 mm wide, with a header and tail
  joists by calculation. Stairs across the trusses are an error: a truss is never cut.
- **Roof windows** (2026-12-26). 55 cm wide between two trusses, which stand 605 mm apart there; headers above and below screwed to the top
  chords (`roofwindow.js`), the bays named in the order. No truss is cut.

## Fire separation towards another building

`site.neighbour: {distance, side, small}` (`generate/house/fire.js`; 2026-12-23): a building nearer than 8 m on that side of the plan.

- **Rule.** BFS 2024:7 6 kap. 5, 7 and 10 §§: the facing walls share the separation, at least EI 30 in each, with at most 1 m² of openings
  without a fire class at 2–5 m and 4 m² at 5–8 m, none under 2 m. An outbuilding of at most 15 m² is free.
- **Walls.** A build-up passes with 95 mm of stone wool between the studs and gypsum on both faces (rule `ei30`, `verify`); the proof is the
  approval of the boards. An opening can be marked fire-rated (`fireRated`); it then does not count, and it is bought as a fixed
  EI 30 window or glazed door (`window_fire_ei30`, `door_fire_ei30`: from-prices of VillaFönster and Skånska Byggvaror, linear in
  the area between them, `verify`). The eaves vent and the boards are chosen by their approval: the build sequence names them.
- **Gable and eaves.** The triangle of a cold attic gets wool and plasterboard on the list; the step in the build sequence says how to
  close the eaves. The other building is taken as a wall along the whole side; an angle is not calculated.

## Building permit set (A sheets, permit document)

`output/permitset.js`, `permitviews.js`, `permitsite.js`, `permitdoc.js`, `rules/permit.yaml` (2026-12-25).

- **Building height** (*byggnadshöjd*, PBF 1 kap. 3 §, read in the text): from the mean level of the ground beside the house up to
  where the facade meets a plane at 45° that touches the roof. The new ground is graded level against the house (1:20 away from it
  on A-06), so its mean by the area method is that level. When the house stands nearer than 6 m to the road (the public place:
  `site.road`, else the side of the entrance) the heights count from the mean level of the road beside the plot: the existing ground
  along that plot boundary, from the heights at the corners (`site.plot.levels`); without them the section says so and draws from the
  new ground. The section A–A dimensions both heights from that level and says which; the permit document repeats it.
- **Plot by its boundary points** (`site.plot.points`, `core/plot.js`, 2026-12-26): typed from the *nybyggnadskarta*, a line per point (east north level, or the
  Swedish order of SWEREF 99), the middle of the house on the map (`site.plot.house`, else the middle of the plot), turned to the plan by
  `site.north`. The site plan draws the real shape with the length of each side and the distances square to it; the existing ground is the plane
  that fits the levels of the points best; the soakaway, the own well, the pipes and the parking keep to the shape. A house over the boundary,
  too few points or crossing sides give a warning.
- **Documents.** The list follows the checklists of Södertälje and Alingsås; Torsby asks the same four drawings and the
  kontrollansvarig (*situationsplan eller nybyggnadskarta*). For the technical consultation the ventilation and the water and sewage
  point to the K sheets *Ventilation ducts* and *Water and sewage* (and the pipes in the ground on A-04) as the proposal the
  contractors check and complete.
- **The municipality's map.** The site plan gives the dimensions, the boundary distances and the levels; drawing it on the
  *nybyggnadskarta* is left to the user, as the map is ordered from the municipality and is not public.

## Gutters, downpipes and roof safety

Every house gets them; the roof plan A-05, the 3D view and the shopping list use the same data (`layout.drainage`,
`layout.roofSafety`). Rules and sources: `rules/framing.yaml`, `house_roof.drainage` and `roof_safety`.

- **Gutters** (*hängrännor*) along every eaves line, also of a dormer. The size follows the largest roof part that drains
  into one gutter: up to 50 m² 100 mm with a 75 mm downpipe, up to 100 m² 125/90, over that 150/100 (Lindab). Brackets
  c/c 600, stock lengths chosen at the lowest price, joints and end caps counted. The brackets (*rännkrokar*) are drawn in
  3D at the places they are counted (the outer ones 100 from the ends, the rest evenly at most 600 apart): a strip under the
  half round and up its back (role `gutter`, layer roof).
- **Leaf guards** (`roof.leafGuards`, default off; 2026-12-24): a self-cleaning leaf guard (*lövsil*, Lindab SLS, for
  downpipes up to 100 mm) in the outlet of every downpipe, a dormer's included. Price from a search summary, `verify`.
- **Downpipes** (*stuprör*): one for at most 10 m of gutter, a longer gutter at both ends; moved along the wall until no
  window or door is behind the pipe, and at least the width of a corner board + half the pipe + 10 mm from the end of the
  wall, so the brush reaches behind it (practice). A dormer drains into the gutter beside it, whose size counts that water.
- **Foot of the downpipes** (`roof.downpipeOutlet`, 2026-12-24): `spout` (default, the output of before): a shoe
  (*utkastare*) 200 mm above the ground; `ground`: the pipe goes down to the ground into a stormwater connection
  (*dagvattenanslutning*): per downpipe on the wall a cleaning funnel with a leaf guard (*renstratt*, Lindab RT) with its
  sleeve (MRT, for 79–105 mm downpipes: a 75 mm downpipe gets a warning that names the next gutter size), a bend 88.5°
  and 110 mm ground pipe (PP SN8, 3 m lengths). From each downpipe the pipe runs along the facade to the nearer corner and
  2 m out (`drainage.ground.out_mm`); from there one collector goes on to a soakaway (*stenkista*) 4.5 m in from the
  lowest corner of the plot (`site.plot.levels`, else the south-west corner; `core/plot.js soakawayOf`): the end farthest
  from it as an L that keeps 0.5 m clear of the house, the others straight to the nearest point of that line, a bend at
  each turn and join. The whole length is counted and drawn on the site plan A-02. The soakaway is a row of stormwater
  cassettes (*dagvattenkassett*, 11 m² of roof a cassette where the ground drains well, at least two, Markgrossen) with
  two end plates, clips between them and a wrap of geotextile. It is a proposal: the municipality may ask the water into
  its system, and the ground has to take it (a percolation test).
- **Roof ladder** (*takstege*) on a heated house, to the ridge and the ventilation hood, clear of dormers, openings and
  downpipes. Up to 4 m eaves height a loose ladder with a stop against sliding (*glidskydd*, TJB, approved to a climb of
  5 m; Wibe and Lindab draw the line for a loose ladder at 4 m); above that a fixed wall ladder (*väggstege*, BFS 2024:9
  17–18 §§) is priced: sections of 2.4 and 1.8 m (Lindab TVS) from 1.5 m above the ground (out of reach of children,
  18 §) to 30 mm over the eaves, two wall consoles a section, a handrail over the eaves, and where the fall is over 4 m a
  back cage (*skyddskorg*) from 2.5 m above the ground to 0.9 m over the eaves in hoops of 0.9 m, with rails and stays
  after the parts table of Wibe Ladders (`roof_safety.wall_ladder`, `verify`).
- **Roof walkways** (*takbrygga*, 2026-12-24) from the roof ladder to each hood or chimney that is serviced: the exhaust
  hood of the ventilation, the roof hood of the cooker hood and the chimney of the wood stove (the sewage vent asks no
  service). An object whose middle is more than 600 mm along the eaves from the edge of the ladder gets a walkway level
  along the roof, its upper edge 300 mm along the slope under the object, on to 300 mm past its middle; objects on the
  same side of the ladder within 1 m of each other up the slope share one. Bought as complete kits of 1.2 and 2.4 m with
  their brackets for the covering (TJB, platonline.se; for shingles Norosteel's kits for felt and shingle roofs),
  drawn in 3D with a bracket every 1.2 m and on the roof plan as a double line. An object on the other side of the ridge
  gets a second roof ladder from the ridge down to its level, hooked over the ridge beside the first (practice), with
  its own walkway if needed; where a dormer is under that place, the ladder moves along the ridge to the nearest place
  clear of the dormers, with a walkway just under the ridge to it. A walkway that would cross a dormer goes over it,
  higher up the roof (under the top of the ladder), with a short roof ladder down to the object; only where there is no
  room above the dormer it stays a warning. An object on a hip end or on the wing of an L, out of reach of the ladder,
  gets a roof ladder of its own from the eaves under it (with a ladder stop, or a wall ladder where those eaves are over
  4 m); one with no eaves under it (in the corner of an L gable roof) keeps an info message. At the chimney the sweep's
  platform (*skorstensbrygga*, Weland PF1218, counted by `stove.js` when the mouth is more than 1.2 m above the roof) is
  drawn 600 × 400 right under it, and the walkway ends at it. The distances are practice (`roof_safety.walkway`,
  `verify`): BFS 2024:9 15–19 §§ ask for a safe way to what has to be reached, not for these numbers.
- **Snow guard** (*snörasskydd*) over an entrance under the eaves of a roof steeper than 18° (BFS 2024:9 24 § asks for
  it where snow can slide onto people; the pitch is from the former rules, as in Lindab's chart).
- **Sources read** (2026-12-25): Lindab's mounting guide for rectangular roof drainage (brackets c/c 600 and 100 from the
  ends, a fall of 2.5 mm/m, at most 10 m of gutter per downpipe), Lindab's chart of roof safety, the catalogue of Wibe
  Ladders, the TJB ladder stop, BFS 2024:9. Prices from Swedish shops (byggvaror.com, Byggmax, K-Bygg, Velltra, Duab,
  Norosteel, stegar.se, Markgrossen; see `catalog/fasteners_se.yaml`). The shed keeps no gutters: it stays equal to
  Buildplans.

- **Outside of the eaves** (`roof.eaves`, `generate/house/eavesfinish.js`): `open` (default): the råspont and the rafter ends in
  sight, painted; or `boxed` (*inklädd takfot*): boards 22 × 120 under the rafter ends, a second fascia board over their full
  height, a 20 mm ventilation gap with mesh at the cladding. Both with an eaves flashing (*fotplåt*) from the råspont into
  the gutter (shingles have their drip edge). The gap and the layout are practice.
  Where joist ends stick out past the wall (the floor or the ceiling as tie, a raised foot) the boards lie level under them on a
  frame of 45 × 70, with the fascia down to them. Under open eaves they stay in sight, painted: choose `boxed` to hide them.

**Cladding: standing or lying** (`facade.js`, `nailers.js`, `building.cladding`): by default standing boards 22 × 120 with
cover battens 22 × 45 (*stående lockläktspanel*). They are nailed to **level** battens 28 × 70 c/c 600 (*spikläkt*),
screwed into every stud, the first and last about 110 mm from the ends of the boards and one over and under every window and
door; upright battens on the studs give a standing board nothing to nail to. `lying` gives lying boards on upright
battens. The model shows the cover battens (one rhythm over a whole side, storeys and gable alike) and the casings round windows
and doors; the list has the boards by what they cover (125 mm), the cover battens per metre, nails 2.8 × 48 and 2.8 × 70
(short enough to stay out of the wind barrier) and paint for the sides of the battens. Source: Svenskt Trä, *Lockläkt –
monteringsanvisning* (after AMA Hus 18 HSD.16). Where a side is higher than a
board is long (5.4 m), the boards get a level joint at the foot of the storey or gable above, with a drip flashing (*droppbleck*): the ends sawn
slanting, 25 mm between the flashing and the upper boards. The battens behind gables, raised eaves and dormers are drawn too.
The boards, cover battens, drip edge and drip flashing (an Areco *underbleck* of the same profile) are priced from shop
pages, `verify: true` like every price (2026-12-23/24).

**OSB on interior walls** (`wall.sheathing: osb` on an interior wall): OSB 12 on one side of the studs, under the
plasterboard, which keeps the studs on the line of the wall. It braces along that wall (the board on the studs counts, the plasterboard over it
does not) and carries kitchen cupboards; the racking error offers it as a fix (`osbInner`).

**Wind barrier: board or foil** (`building.windBarrier`): exterior gypsum 9 mm (default) or a vapour-open foil (*vindduk*,
sd 0.02 m). The foil keeps wind out and lets moisture through, but does not brace: the racking check then counts
only OSB on the studs (`building.sheathing`), and the fire separation (EI 30) asks for the board.

**Cladding and paint** (`cornerboards.js`, `paint.js`): two corner boards 22 × 95 (*knutbrädor*) at every outer corner.
`building.paint`: `primed` (default) or `falu`: falu red (*slamfärg*) on unprimed boards, sawn side out; the trim stays painted.

Choices: `roof.gutters` (`auto`, `none`, `100`, `125`, `150`), `roof.leafGuards`, `roof.downpipeOutlet` (`spout`, `ground`), `roof.eaves`, `roof.ladder`, `roof.snowGuard`. A gutter that is too small
is kept, with a warning. A dormer or window that leaves no free wall for a downpipe gives a warning too.

## Beam instead of a wall, hold-downs in the slab, ceiling battens (2026-12-23)

- **A beam in the intermediate floor instead of a wall**: keep the wall line and make a wide *open passage* in it (panel of a door:
  "Open passage, no door"). The header in the wall is then the glulam beam that carries the joists, sized with the joists as point loads: about
  3.6 m with 90 × 315 under a normal floor. From 2.0 m (`slab.opening_pad_from_mm`) the studs on each side stand on a pad of their own under
  the slab, sized as under a post, because the strip under the opening is unloaded there.
- **A beam under the floor without a wall** (`wall.beam`, `floorbeam.js`, 2026-12-26): tick "Beam instead of a wall" in the panel of an inner
  wall of the ground storey. The wall line stays in the plan, dashed; the joists of the floor lie on a glulam beam (90–190 wide) that hangs
  under them, on glulam posts on post bases with a pad under the slab each. One post at each end, more between them (`wall.beamPosts`,
  0 to 3) as the calculation asks. 2.1 m must stay free under it (`structure.floor_beam`). A wall on the line or against it interrupts the
  beam, with a post on each side; beam and walls together must run from outer wall to outer wall. An inner post is counted as the middle
  of two equal spans, on the safe side for three or four. Refused with a reason: a beam along the joists, over a crawl space, in a house
  without an upper storey, under a post of the upper storey, a post in the stairs. 
  **Hidden in the floor** (`beam: 'hidden'`): the beam as deep as the joists, planed down a few mm where the limträ is a little deeper (225 to 220),
  the joists and trimmers in joist hangers against its faces. It passes over light walls that cross it, its posts beside them, so there is no
  gap in it. It spans less: about 2.7 m under a normal floor, so more posts. Refused where the joists tie the roof.
  In a house of **one storey** under rafters with the ceiling as tie the same beam lies under the ceiling joists: with one where no wall is
  close enough the storage floor covers the whole attic, cold or insulated (the bungalow: 10 of 23 joists floored without, all with two beams).
- **A longer passage** (2026-12-23): in a load-bearing interior wall the glulam may be wider than the wall (up to 190, `header.passage.wide_mm`), flush with one face and standing out of the other – away from the stairs when they run along the wall – and boxed in with plasterboard (on the list). Up to 6 studs side by side under each end (a built-up post). The bearing on the studs counts only the width of the wall. In the two-storey house a passage of 4.6 m takes 190 × 315 GL30c on 3 jack studs, utilisation 89 % (deflection). Practice, `verify`: the engineer may ask for a glulam post with a steel base.
- **Hold-downs of interior walls** (`holddowns.js holdDownPads`): the anchor does not fit in a slab of 100 mm, so the concrete is 200 mm deeper
  over 500 × 500 under each one that stands on no strip, edge or pad; on the foundation plan and in the concrete. Practice, `verify`.
- **Ceiling batten plan** (`ceilingbattens.js`, `output/ceilingplan.js`): a sheet per flat ceiling with every batten (*glespanel*), the extra
  ones beside walls and openings, the stairs opening or loft hatch, and the ceiling boxes with their place. Not for sloping ceilings.

## Wood stove with a steel chimney, partition walls without wind (2026-12-23)

- **Wood stove** (`building.stove`, `generate/house/stove.js`): `true` lets the app find a place (living room first, against a wall, near the
  ridge); `{ at: [x, y], dir, air }` is the user's, the middle of the chimney, and is never moved: a member above it is an error that says how
  far to move. The chimney (*modulskorsten*, Ø150/280) goes straight up between joists and rafters, 50 mm clear of timber, with a noggin on
  both sides in ceiling and roof; its mouth is 1.0 m over the covering, measured square to the roof (BFS 2024:7 4 kap. 16 §). Hearth plate
  300 mm in front and 100 mm beside (10 §), outside air through a duct (9 §, `air: false` leaves it out). On the list: stove, plate, chimney
  package with metres on top, air duct, platform for the sweep. The roof ladder moves beside the chimney, else a roof walkway leads to it (Gutters, downpipes and roof safety); furniture and floor heating
  keep clear. Drawn on the floor plan, foundation plan, roof plan, elevations, roof framing plan and in two construction details.
  On a timber floor (crawl space) the weight of stove and chimney is calculated (2026-12-25, `stove.js floorUnder`): a
  point load in the middle of the longest joist span, shared by the joists under the hearth plate, with the floor load
  (EN 1995-1-1, `structure/members.js`); a joist that does not pass is a warning (double it, or a beam under the plate),
  and the 400 kg the maker of the chimney gives for an ordinary timber floor is held as well. The heat of the stove is
  left out of the energy number and the heat source on purpose: how often it burns is the owner's, so the house is
  heated without it.
- **Partition walls that carry no wind** (`building.innerBracing: false`, default: they do): only exterior and load-bearing walls, and interior walls
  with OSB, count in the racking check. The partition walls then need no hold-downs and no thicker slab. On the Torsby bungalow the gables
  need OSB for that (`wall.sheathing: osb`), and the hold-downs go from 30 to 18. OSB sits on the inside of the studs, behind the
  vapour barrier and the service battens, so the finish of the room stays the same.

## Pipes and ducts: sewage, water, ventilation (2026-12-23)

`generate/house/services.js` with `risers.js`, `pipes.js` and `ducts.js`; numbers in `rules/services.yaml`. On for a heated house with
drains; `building.installations: false` leaves everything out. It is a proposal: the plumber and the ventilation contractor design,
balance and test.

- **Places are the user's.** Every point (stack, roof hood, unit, manifold, intake, ducts up, each valve, vent and drain) is in
  `building.services.points[<id>]`: `at` (place), `q` (flow in l/s), `off`, `on` (a valve in a room that had none). Drag it in the plan or
  fill in the distances; a click on a room adds or removes its valves. A chosen place is never moved; a collision is a warning.
- **Cooker hood** (`building.services.cooker`, `cooker.js`): over the hob of the furnishing proposal. Default: a hood with its own fan and
  a duct Ø160 straight up through the roof, in the pipe shaft where it passes a room upstairs. `unit`: a hood without a fan on its own
  connection of the ventilation unit (a warning with an exhaust air heat pump: its makers do not allow it). `recirculate`: a carbon filter,
  no duct. `none`. The duct is insulated to EI 15 all the way out (BFS 2024:7 4 kap. 22 §).
- **Heating** (`heatingpipes.js`, after the energy calculation): the heat need of a room on the coldest day sets the radiators, for water of
  45/35 °C (EN 442); under a window where one fits. A room with floor heating gets none. Mains run from the heat source to the manifold of the
  floor heating and to that of the radiators; from there two pipes in one piece to each radiator. The pipes to the upper storey share the
  shaft of the stack. With direct electric heating the radiators are electric and there are no pipes.
- **Towel radiator** (`building.services.towel`) in every bathroom: on the heating water with an electric element for the summer (default),
  `water`, `electric` or `none`; at least 600 mm outside the shower. Where it does not cover the heat need, a message says so.
- Points for these: `cooker:<room>`, `radiator:<room>[:n]` (`len`: the length chosen), `towel:<room>`, `heater`, `heatmanifold`,
  `riser:cooker`, `riser:heating`.
- **Sewage**: a main Ø110 under the floor to the side with the least pipe (or the chosen side), fall 15 mm per m, branches at 45°, floor
  drains, one vent through the roof. The upper storey goes to a stack; drains that cross the joists go under them in a lowered ceiling.
- **Pipe shaft (rörschakt)**: where a pipe goes up through a room, studs, mineral wool and plasterboard, against a wall and clear of
  doors, windows and furniture; shafts beside each other become one; a hatch. A house of two storeys has a shaft for the stack and the water
  over both storeys, and one for the ducts upstairs.
- **Water**: the service in a protective pipe, a manifold, every tap its own pipe in pipe; the wait for hot water.
- **A moved drain takes its fixture along** (2026-12-25, `core/furnishplan.js`): a drain point the user placed moves the WC,
  basin, shower, bathtub, kitchen or washing machine of the furnishing proposal by the same distance on the plan, so the
  fixture stands where its pipe ends. The proposal is not checked again: a fixture moved onto another is the user's choice.
- **Ducts with right-angled bends**: the ducts run along the axes of the plan with 90° bends, as the duct makers' bends
  (Lindab Safe BU 90) are laid in a house; a straight diagonal is the installer's choice on site.
- **Radiators in balance** (2026-12-25, `heatingpipes.js balance`, rules `heating.balance`): the flow of each radiator
  from its watts at 45/35 °C, the friction in its pair of PEX 16 from the manifold (Blasius, 30 % for bends), and the
  preset of its valve (Kv) that makes every way lose as much as the longest plus 5 kPa at the valve; the pump head is
  that plus 5 kPa for the manifold, without the heat source (an info with the presets). The floor heating has had its
  own pump calculation since 2026-12-23.
- **The size of a heat pump** (2026-12-25, rules `physics.heating.sizing`): a ground source or air/water heat pump at 70 %
  of the heat loss at DVUT, the next size of 6, 8, 10, 12 or 16 kW, which gives about 90–95 % of the heat of a year
  (Sunne kommun's fact sheet, Installatörsföretagen, byggahus.se's expert; the rest from its electric heater). An info;
  the installer sizes it with the hot water and the borehole or outdoor unit. The price stays that of one installed unit.
- **Ventilation**: heat recovery (FTX): a unit with its four connections, supply to bedrooms and living room, exhaust from the kitchen,
  bathrooms, WC and laundry (a laundry like a bathroom, 15 l/s before balancing), an intake and a roof hood; else exhaust ventilation with
  vents in the outer walls. The ducts lie in the cold attic on a line clear of the trusses, elsewhere in a lowered ceiling.
- **Drawings**: K sheets "Water and sewage" and "Ventilation" per storey with the list of all points; the detail of the roof hood; the hoods in
  the elevations and on the roof plan; layer "pipes and ducts" in 3D. The pipes are in `layout.services.shapes`, not in `model.shapes`.

## Pipes in the ground kept frost-free (2026-12-24)

`servicefrost.js`, rules `services.frost` (`verify`). The frost depth of the place comes from Fgeo (the table of the frost
insulation: Malmö 1.2 m … Kiruna 2.4 m). The water service from the municipal connection point (about 0.5 m outside the plot,
on the side where the sewage leaves) or the pipe from the own well lies at that depth + 200 mm, and comes up into the house under
the frost insulation of the foundation in its protective pipe; its metres outside the house are on the list. Where rock or ground
water stops the trench (`building.services.pipesFrost: 'insulated'`): 0.6 m deep under boards 1200 × 100 with a self-regulating
heat cable (kits of 40 and 100 m, on a 30 mA breaker). The sewer leaves the house shallow and falls 15 ‰, so a board 1200 wide lies
over it wherever its cover is less than the frost depth. With the depth of the connection point known (`building.services.sewerDepth`, the
underside of the pipe, *vattengång*, below the ground; from the VA company; 2026-12-26) it falls evenly to it, so the board ends sooner and the
trench is counted deeper; a point too shallow for 10 ‰ is a warning (a pump). The ground counts as level there. In a crawl space the service comes up inside the foundation wall. The
VA company (or, with own sewage and a well, the installer with the municipality) decides the depths. On the site plan
(`permitsite.js`): V the water, S the sewer, D the stormwater from each downpipe into the ground and the collector on to the soakaway
(counted, see Gutters), FP the connection point; the pipe from a well goes round the house. The trench (600 mm wide, one for both pipes as far
as they run together) is given in m³ as an info, and its length goes to the budget as the post *Trench for the water and sewage
pipes* at 1 500 kr per metre (a quote on byggahus.se, `verify`; turn it off when the groundwork quote has it).
Sources: Danderyd's fact sheet on private VA pipes (frost-free about 1.8 m in Stockholm), Eskilstuna Energi och Miljö's technical
standard for VA (horizontal, horseshoe or box insulation where the pipe cannot lie deep), Ahlsell's heat cable (0.5 m of cover or
30 mm insulation, a 30 mA breaker); prices of the cable from bygghemma.se.

## Own sewage and well, hot water, tap pressure, sound (2026-12-23)

- **Own sewage and well** (`building.services.sewage: own`, `building.services.water: well`; `ownsupply.js`,
  rules/services.yaml `own`): a septic tank of 2 m³ (3 m³ over five people) 3 m beyond the end of the sewer and an
  infiltration bed of 6 m² a person beyond it; a drilled well in the corner of the plot farthest from the bed. On the
  site plan with the distance well–bed, the tank's distance to the drive of the sludge truck, and on the shopping list
  as installed units with the permit fee and a water analysis (all `verify`). A warning where the bed leaves the plot or
  the well lies nearer than 50 m (the municipality decides: often 30–50 m). Without a plot entered, a plot in the country of
  60 × 70 m is assumed (4 200 m², the house in the middle): tank, bed and well then fit with 50 m between well and bed. The tap pressure then starts from the pump (200 kPa).
  `building.services.treatment` takes a sand filter bed (*markbädd*, 5 m² a person, a phosphorus trap and an outlet
  to a ditch) where the ground does not take the water, or a package plant (*minireningsverk*) in place of tank and bed.
  The well is then measured from that bed or plant. `closedtank` (2026-12-25): a closed tank (*sluten tank*) of 6 m³
  for the WC water beside the septic tank, emptied a few times a year with a low-flush WC, and the BDT water (bath,
  dishes, washing) through the septic tank to an infiltration bed of 3 m² a person; both tanks on the site plan
  (price after byggahus.se quotes, `verify`).
- **Hot water tank**: a peak of 40 l at 60 °C a person (one more than the bedrooms) and 100 l for a bathtub, against
  the tank of the heat source (180 l in a heat pump, 300 l for direct electric heating); advice when it is smaller.
- **Tap pressure** (`waterpressure.js`): the street pressure (250 kPa assumed), the loss in the service pipe at the two
  largest taps together and in the PEX 16 to each tap (Darcy–Weisbach, Blasius), less the height; at least 100 kPa.
  A tap short of it gets PEX 20 from the manifold, its own roll on the list. The service pipe counts its metres in the
  plot (to the boundary where the sewer leaves and 0.5 m beyond) and 10 m in the street; where 32 mm would leave a tap
  short and 40 mm does not, it is PEM 40 inside and outside (an info; the municipality decides the connection; the price
  of PEM 40 is indicative: Ahlsell shows it only with an account).
- **Sound** (`sound.js`): R'w of the interior walls and R'w / L'n,w of the floor between the storeys from tabled
  build-ups; a word where a bedroom lies beside a wet room or kitchen behind 70 mm studs, and about the footsteps
  through the floor – resilient channels with two boards (`building.floorCeiling: channel`) take it away.

## Wet rooms, tiles and the entrance (2026-12-24)

`generate/house/wetrooms.js` with `core/finishes.js`; numbers in `rules/services.yaml` `wet_rooms` and `shower_heat` (all
`verify`). Sources read on 2026-12-24: GVK *Säkra Våtrum 2026* and *Mätning av golvlutning* (2026-02-13), Säker Vatten
*Byggtekniska förutsättningar 2026:1*, SBUF 13571 (drain water heat recovery). The certified wet room company (GVK or BKR)
builds the membrane and gives the wet room certificate (*våtrumsintyg*), the line *Wet rooms* of the kontrollplan
(`rules/permit.yaml`). Every figure below is "checked against", never a claim that the room complies.

- **A finish per room** (`room.finish: { floor, wall }`, panel of the room): floor `tiles` (klinker), `entry` (a tiled zone in
  front of the exterior door, 2.4 × 1.5 m clipped to the room), `vinyl` (wet room vinyl, *våtrumsmatta*) or `other` (a post of
  the budget); wall `tiles` (kakel to the ceiling), `shower` (tiles in the shower and round a bathtub to the ceiling, painted
  elsewhere), `vinyl` (*väggmatta*) or `paint`. Defaults: tiles on
  the floor of a bathroom, WC, laundry, technical room and entrance, the zone in a hall with the front door; tiles on every
  wall of a bathroom, painted walls elsewhere. A value the app does not know is kept and reported (`wet.finish`). A floor
  with tiles gets the tile covering in the floor heating calculation.
- **Build-up** (GVK): a bathroom has a membrane on the whole floor and every wall to the ceiling (8.1.1, 4.2), a WC, laundry
  and technical room on the floor with an upstand of 130 mm under wall tiles, 100 under paint (the figures of 8.2.4, used for
  every membrane). The walls of a bathroom get a wet room board (*våtrumsskiva*, Norgips Humidboard 2.0) in place of the
  plasterboard on the list – the same m² less plasterboard. In the 3D model every plasterboard sheet in the plane of a wall of
  the bathroom, on its side, is cut at the corners of the room and the part in the room becomes the board (pale green); the
  wall drawings show where it lies on each wall (a green band with the room). One membrane system (Kiilto) and one tile of
  each kind are on the list: another system or tile is a change of the catalogue items named in `wet_rooms`. GVK 8.4.2 allows no liquid
  membrane on boards in the shower and wet zone 1 nor on a timber floor, so the walls and timber floors get a membrane foil
  (*tätskiktsfolie*, Kiilto KeraSafe+ glued in K2) and only a slab floor the roll-on K2 in two coats; Keraprimer under both, the
  joint strip, inner and outer corners, collars round every pipe through the wall membrane, the WC outlet and the floor drain.
  Tiles with adhesive and grout per m².
- **Fall** (GVK 6.4.3–6.4.4): 15 mm/m in the shower (7–30), 7 mm/m on the rest (2–10, 5–10 under ceramics), a laundry over its
  whole floor. Where the door is so near that the membrane at the door would lie less than 20 mm above the flange of the
  drain, the falls are made steeper within GVK's range (an info); where even 30 and 10 mm/m do not reach it, a warning
  (`wet.fall`). The floor drain at least 200 mm from the wall, from its outer flange (GVK 6.2.2, Säker Vatten B4.4.5.1; a drain
  the user moves is checked, `wet.drainWall`). On a slab the slab is cast lower with the fall (with floor heating the pipes stay
  under the mesh); on a timber floor 22 mm chipboard with at least 12 mm of fall mortar (GVK 5.1.3), counted in m³; floor
  heating there lies under the membrane, is switched on 28 days after the tiles and gives at most 27 °C (GVK 5.3,
  `wet.heatingSurface`).
- **Washing machine** (Säker Vatten 2026:1 B4.2.2): in a room with a watertight floor and a floor drain; on a floor that is
  not tiled a warning (`wet.washer`). The floor drain in front of it was already placed by `pipes.js`.
- **Linear drain** (`room.shower.drain: linear`, *duschränna*, Unidrain HighLine 800 with its sealing flange): along the wall
  of the shower, the floor falls one way; on the list in place of the round drain and its collar. On a timber floor it must lie
  in one joist bay on noggins on four sides (Säker Vatten B4.4.5.2): across the joists a warning (a round drain, or the engineer
  trims the joists), on a joist a warning with the distance to move the drain point (`wet.linearJoist`).
- **Shower screen** (`room.shower.screen: fixed | door`, 900 mm clear glass, Bauhaus prices): drawn in the permit plan along
  the open side (a thick line, or a door swung out with its arc). A fixed screen keeps the turning circle out of the shower, and
  in the accessible bathroom of the entrance storey it must leave 1.7 × 1.9 m beside the shower (`wet.screenAccess`). A door that
  swings out and folds against the wall keeps the shower in the free floor: Boverket's guidance to the former BBR 3:146,
  practice now – BFS 2024:12 gives no figure (an info).
- **Drain water heat recovery** (`room.shower.recovery`, *duschvärmeväxlare*): horizontal under the shower on the ground
  storey (Purus ShoweReheat), vertical in the drain down through the storey below upstairs – in its pipe shaft, else a warning
  (`wet.recoveryShaft`). The hot water energy (Sveby 20 kWh/m²) less efficiency 25 % (SBUF 13571 measured 20.5–28.4 % in use)
  × the shower's share 50 % (assumption) for the share of the showers that have one; counted in the energy number, with an info
  of the kWh, the money at 2 kr/kWh (assumption) and the payback. SBUF 13571 found it not profitable in apartment blocks at
  today's prices (13 % of the hot water of a family of 3.5 who all shower daily); it also tested the exchanger under a raised
  shower floor, which takes away the level access – said in the info. No Swedish shop price was found for either type: the
  prices are assumptions (`verify`). The RISE type approval SC0080-16 of Purus ShoweReheat (publiccert.ri.se 31276/31277,
  issue 3 of 2023-12-04, valid to 2027-03-27) covers the product and its pressure drop; it gives no efficiency, so the
  measured figures of SBUF 13571 stay.
- **Wall height** (2026-12-25, `wetlining.js`): the walls of a wet room are counted to the real ceiling – the storey height
  under a flat ceiling; in a storey with knee walls the knee height at their inner face, rising with the roof pitch, up under
  the sloping ceiling of a dormer, capped by the ceiling under the collar ties (the inner faces from the band of standing
  height of `rooms.js`). Tiles, membrane, board and vinyl on the walls follow from it.
- **Wet room vinyl** (2026-12-25, GVK 8.2): membrane and finish in one, Tarkett Aquarelle from Bauhaus (469 kr/m² for the
  floor, 359 kr/m² for the walls, read 2026-12-25, `verify`). On the floor with its upstand of 100 or 130 mm (8.2.4), no
  foil, primer, corners or drain collar under it; on the walls on the plasterboard, which GVK 5.4 table 3 accepts in wet zones
  1 and 2, so no wet room board behind it. A vinyl floor with tiled walls gets the foil on the walls. The floor still falls to
  the drain; on a timber floor only the fall is made in mortar (the 12 mm of 5.1.3 is for ceramics; 5.1.4 recommends it).
  The adhesive and the welding of the approved system are the GVK fitter's and not on the list.
- **Levelling compound** (2026-12-25): tiles on a timber floor where no fall mortar lies – the tiled zone of the entrance
  over a crawl space, a tiled hall, a WC without a floor drain – get 12 mm of self-levelling compound (Kiilto Tasoflex,
  1.6 kg/m² per mm) on undiluted Kiilto Start Primer on the chipboard: the reinforcement GVK 5.1.3 asks under ceramics in a
  wet room, practice in a dry room. A slab needs none.
- **Joists under tiles** (2026-12-25, GVK 5.1.1 tables 1 and 2, after *Bygg Badrummet Rätt*): 45 × 195 c/c 600 C14 2.5 m,
  C24 3.0 m, c/c 300 C14 3.2 m, C24 3.8 m; 45 × 220 c/c 600 C14 2.9 m, C24 3.4 m, c/c 300 C14 3.6 m, C24 4.2 m. A tiled
  wet room on a timber floor is held against them: between the storeys the longest bay between the support lines the floor
  was sized with (`storey.js`) under the room, over a crawl space the joist piece less 45 mm. A c/c between 300 and 600 takes
  the 600 row; a deeper joist the 220 row; a shallower one (the 45 × 170 of a crawl space) is not in the table. Over the
  table, or not in it, a warning (`wet.joists`) with the way out: a support under the middle, c/c 300, a load calculation, or
  wet room vinyl (5.1: no reinforcement needed); within it an info. The generators build for it, as a builder does: between
  the storeys, where a bay under a tiled wet room upstairs is too long for the table at the spacing of the floor but not at
  half of it, a joist is laid between every two in that bay under the room (`floorparts.js`, from c/c 400 to 200, from 600
  to 300; the original joists stay, so the board joints stay on joists) – the two-storey templates (45 × 220 c/c 400 over
  3.6 m, GVK 3.4 m at c/c 600) get them; over a crawl space with a tiled wet room the one joist depth of the floor is at
  least the one the table gives for its span (`crawl.js`, the crawl template 45 × 195 in place of 45 × 170; an info).
- **Falls on the floor plan** (2026-12-25, `output/fallsymbol.js`): blue arrows from the corners of the floor and of the
  shower towards the floor drain with the fall in mm/m (GVK 6.4.3), on the permit plan of each storey, with a note.
- **Shower against a wall of the user's choice** (2026-12-25, `room.shower.wall`: front, back, left, right, as the kitchen):
  the furnishing finds its place along that wall, the drain point and the falls follow; where it does not fit there it is
  placed elsewhere with a warning (`wet.showerWall`). The choice is never changed.
- **A screen on every open side** (2026-12-25): a shower in a corner is open at its front and on one side: the front gets the
  fixed screen or the door chosen, every other open side a fixed screen of its own, counted and drawn on the permit plan.
- **Budget**: the post *Bathrooms and laundry* now counts only labour and sanitary ware; membrane, tiles, drains and screens
  are in the material list.
