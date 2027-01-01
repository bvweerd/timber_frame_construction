# Structural review

A review of the whole construction as a structural engineer would do it (2026-12-22): follow the load from the roof to
the ground, ask at every joint *what carries this, and was that calculated*, and change the generator where the answer
was no. It is a review of the app's own calculations, not an approval: the structural engineer of the project decides,
and nothing here claims compliance.

## Plan

1. **Read** every generator along the load path: roof (trusses, rafters, ridge beam and purlins, ties, dormers) → top
   plate → studs and headers → floors and stairs opening → bottom plate → slab, EPS, piers → ground; then sideways (wind on the
   wall, racking, sliding, hold-down) and upwards (uplift).
2. **Recalculate** each step by hand or with a script on every template, with the load where it really stands.
3. **Fix** what is wrong or missing: rule with a source, calculation, part, shopping list, drawing.
4. **Prove**: hand calculations in `tools/calc-check.mjs`, features in `tools/checks/loadpath.mjs`, every municipality
   and terrain in `tools/checks/climate.mjs`.
5. **Look** at every detail drawing, and draw the pieces the builder has to make.

Basis: SS-EN 1990, 1991-1-1/-3/-4, 1992-1-1, 1995-1-1, 1997-1 with BFS 2024:6; safety class 2 unless chosen.

## Findings and what was done

Severity: **A** a part could be overloaded, or was missing; **B** a check or a quantity was missing or too favourable;
**C** detail or wording.

| No | Sev. | Finding | Done |
|---|---|---|---|
| R1 | A | Trusses c/c 1200 and joists c/c 400–571 land between the studs c/c 600 on **one** 45 mm top plate; the calculation spread them as a line load. Plate up to 242 % (two storeys, eaves), 194 % (interior wall under the floor) | `landings.js`: every member is a point load. A stud stands under it where the plate does not carry it, over an opening the header itself tight under the plate (deflection limit L/150, practice). Taking one out with a pin gives a warning (`pin.landing`) |
| R2 | A | Studs were checked with an average load of 600 mm, not with the reaction of the truss on them (30 % became 59 %) | `stability.js studs()` |
| R3 | A | Headers: point loads of trusses and joists over the opening were smeared out | `openings.js`; `beam()` superposes point loads exactly |
| R4 | B | King and jack studs beside an opening were never checked (header reaction and the wind of half the opening) | `sideStuds()`; more jack studs until they pass |
| R5 | A | The edge of the slab was 200 wide whatever stood on it: up to 3 × the long-term pressure S100 may take | the width, and EPS S200 or S300 under it, by calculation; the slab mesh holds the edge level |
| R6 | B | Strips and pads: own weight of the concrete and the floor load over them left out | added |
| R7 | A | The piers of the crawl space (Ø 200) stood on the ground with no pad: about 900 kPa | a cast pad by calculation on an **assumed** 100 kPa (`foundation.ground`, `verify`); the strip footing is checked too |
| R8 | B | The floor beam over the piers: reaction and shear of a simple span | 1.25 and 0.625 q L |
| R9 | A | The posts of a ridge beam were 42 × 180 or 56 × 225 while the bearing counted 90; their buckling was not checked | at least 90 along the beam, buckling about the weak axis checked |
| R10 | B | Two pieces of a ridge beam or purlin meet over a post: each has half of it | counted; a steel bearing plate 10 × 150 where it decides |
| R11 | A | Rafters on a ridge beam run 25–160 mm **above** the top plate (clear of the cladding); nothing stood between | a bevelled seat under every rafter |
| R12 | A | The stairs opening carried its tail joists, not the stair | half of the flight on the header or the trimmer, headers as point loads; up to 4 trimmers |
| R13 | A | Racking: a piece of wall counted with its whole length, though its sheets are 1200 wide, narrower at openings | per sheet, nothing under h/4 |
| R14 | B | Racking: the bracing walls taken as placed around the middle | the twist added per wall (stiff ceiling); OSB nailed c/c 100 where the wind asks for it |
| R15 | A | Hold-downs reported, not chosen, and without the storey above | on the shopping list, with the pull of the storey above, checked against 10 kN each (`verify`) |
| R16 | B | The screws and nails of the sheets, on which the racking rests, were not on the shopping list | added per m² of sheet |
| R17 | B | Roof uplift without the pressure under the overhang; the ceiling counted as weight there | both corrected; two anchors per bearing where one is not enough |
| R18 | B | Wind leading: the floor load combined with the ψ0 of snow | the larger ψ0 |
| R19 | A | Much snow × span: a truss c/c 1200 crushes the plates under it | trusses c/c 600 where the real reaction does not fit (R58), and always on a load-bearing interior wall |
| R20 | B | `wall_double_parallel` has no board on its load-bearing frame: it does not brace the house (125–141 %) | an error that names OSB; no longer hidden by R13 |
| R21 | C | The annex failed its racking by R13/R14 | its west window 1400 instead of 1600, out of the middle |
| R22 | A | Rafters on seats: the screw from above ended at the top plate and the rafter anchor (170) reached the rafter only about 33 mm: next to nothing against wind uplift | the screw goes into the seat; nailing plates tie the rafter to the seat where the anchor reaches less than 60 mm up it (practice; the engineer checks the capacity) |
| R23 | B | A point load near one support was left out of the shear at **both** supports: a header with one truss near its end showed 0 % | per support (EN 1995-1-1 6.1.7 (3)) |
| R24 | B | Rafter pairs on the floor joists: no wind barrier or cladding over the floor zone at the eaves | `eavescladding.js`: up to the rafters |
| R25 | B | Crawl space: rim joist and sill stood outside the cladding and the wind barrier | both run down over the sill, 20 mm past it |
| R26 | C | Detail drawings: a vapour barrier in an unheated garage, no seat or joist end behind the cut, references to the wrong sheet, "truss" for a rafter, the header drawn at its nominal size, the EPS under the edge not named | corrected; checked in `tools/checks/details.mjs` |
| R27 | A | The anchor bolt through the 45 bottom plate was M10 × 80: some 25 mm left in the concrete | M10 × 120, clamps up to 50 mm |
| R28 | A | Crawl space: sliding was calculated with anchor bolts in concrete; there are screws into the timber floor and anchors in a lightweight block wall | both links checked with their own values (1.5 kN per sill anchor, assumed), more sill anchors where the wind asks for them |
| R29 | B | Interior walls: no fasteners for their bottom plates, though they brace the house | bracing walls bolted (slab) or screwed (timber floor) and each wall checked for its own share of the wind; other walls hammer plugs |
| R30 | B | Joist hangers not checked; one size for everything. The upper header of a dormer with its sideways thrust: 111 % | hangers by plies and depth against product data, down and sideways together; 3 × 45 in a 140 hanger |
| R31 | B | Raked interior walls: one screw in a joint with a low wall | two in every batten where there are fewer than three battens |
| R32 | B | Wind uplift stopped at the rafter anchor; the posts of ridge beam and purlins had brackets at the top only | checked down to the foundation (edge nails with the racking, plate screws, brackets); brackets at the foot too |
| R33 | B | Nails and screws of cladding, råspont, battens, chipboard, ceilings, tiles, membranes, brackets, windows and doors not on the shopping list | `rules/framing.yaml` `fixings` by Svenskt Trä's nail table; a check asks an entry for every material and item |
| R34 | C | A notch (*hak*) of up to 1/4 over a purlin was allowed in the notes; the rafter was calculated with its full depth | a bevelled wedge, no notch; R35 adds the notch as a choice |
| R35 | B | A notch is what builders usually saw | `roof.seat: notch`: 35 mm deep on the plate and over the purlins; shear at the notch (6.5.2), bending of what is left, the bearing on the seat (6.2.2); the ridge beam keeps its wedge (`rafternotch.js`) |
| R36 | A | A header of 2 × 45 had no screws between its planks, though it was calculated as one beam | ø6 in two or three rows, c/c 300 to 100 by calculation (`planks.js`); the planks of trimmers and headers at a joist hanger the same |
| R37 | A | Nails 75 in the counter battens: enough inland, up to 375 % too little at the edge of a roof on the open coast | screws 5 × 90 where the suction asks for them, and always under sheet metal (`suction.js`); boards, battens and råspont checked too |
| R38 | B | The tops of the interior walls had no fasteners on the list | screws 6 × 120 into the trusses, joists or noggins, for a bracing wall as many as its wind needs (`joints.js`) |
| R39 | B | Not checked: lateral buckling of deep headers and beams (6.3.3), wind across a header (6.1.6), wind pressing on rafters and top chords, the screws at the ends of the studs, splitting at the collar bolts (8.1.4), shear and bearing of site-built trusses | checked; none of them decides a size in the sample houses |
| R40 | B | Snow drifting against a higher roof or an existing building | EN 1991-1-3 5.3.6 on the whole roof, on the safe side; for an extension the user enters how much higher the building is |
| R41 | C | The shear of an anchor in lättklinker was assumed (1.5 kN) | product data: 1.6 kN (Hilti HIT-HY 270, "Sweden Leca typ 3"); 1.5 kept |
| R42 | B | Insulated storage attic (2026-12-23): the cross battens met end to end on one rafter of 45 mm, the 8 mm screws 10 mm from their ends: the wood splits | the pieces lap side by side, 150 mm past the rafter; every screw at least 80 mm (10 d) from an end; checked in `tools/checks/eaves.mjs` |
| R43 | B | The cladding carried up over heel blocks, joist ends and floor zones: no cavity battens on the shopping list, drawn as one solid layer | battens counted; cladding, cavity and wind barrier drawn apart |
| R44 | – | Weight of the insulated slope (cross battens, wool, plasterboard: about 0.25 kN/m² of slope) on the rafters | covered: the rafters and collars are sized with 0.50 kN/m² for the ceiling |
| R45 | B | The horizontal load on the railings (0.5 kN/m, BFS 2024:6 18 §, tabell 4:2) was not calculated | posts 45 × 95 at the spacing that passes, two bolts M12 with 37 mm washers through the joist or stringer, noggins behind them, the floor sheet screwed c/c 75 along that joist (`railing.js`); the detail of the post; noggins in the edge of the storage loft, which had no joist there. The handrail between the posts, its screws, and the balusters of a railing built on site are checked too; on a quarter landing the posts go through its rims (deck screwed c/c 60, a noggin behind) |
| R46 | B | No railing along an edge of the stairs opening on a load-bearing wall below, although the floor runs on behind it | a railing on every edge except where the flight arrives and where a wall of the upper storey stands |
| R47 | C | The verge had no batten for the barge board and was not checked | batten 45 × 70, open or boxed-in underside (`verge.js`); the råspont over the gable under snow and under a person of 1.0 kN (17 §), spread over 600 mm by the batten (assumption) |
| R48 | C | The gable studs 45 × 95 were drawn 45 × 45, so what stands against them inside was not seen to clash; under the ridge of a tie roof the last two stood up to 1000 apart | drawn 95 deep, flat beside the heel blocks; a stud under the ridge where the gap is more than 600; a drawing of each gable (`gabledrawing.js`) |
| R49 | A | Over a crawl space nothing but the chipboard stood under a post or a wall across the joists, and the beam under it was sized for the even load only: a post of 54 kN on a beam 90 × 225 with 1.3 kN/m (about 330 % by hand) | blocking and blocks on end (`crawlblocks.js`); beams, piers, footing and block wall with every load at its place (`crawlload.js`) |
| R50 | A | The trimmers beside the stairs, a storage loft on the trusses and the headers of the upper storey came down as an even line load or not at all: header under a stairs trimmer 117 %, loft 3.2 kN per truss missing | one list of landings per wall (`landings.js`, `floorload.js`, `loadpath.js`), read by everything below |
| R51 | A | A post at an exterior wall stood at the rim of its pad: the pad tips | the slab edge as a beam on the EPS, checked against Hetényi (`slabbeams.js`, `npm run calc-check`) |
| R52 | B | The weight of the floor joists (0.1 kN/m²) and of tiles upstairs (0.55 kN/m², assumed) left out | added to the walls below and to the strength of the joists; not to their vibration |
| R53 | A | A post on a wall that runs across the wall below touches it on 95 × 95 mm only: 58 kN, 205 % (`storeyAndHalf`) | a steel plate 15 mm on the squash blocks (`crossplate.js`) |
| R54 | A | Headers of planks at stairs openings and dormers counted sideways as one solid beam, although screws between planks cannot carry that shear: 71 % was 105 %, the stairs header 222 %; the thrust over a stairs opening had no joints | each plank on its own, glulam where that is not enough (`headerpack.js`); nailing plates tail joist – header – trimmer |
| R55 | A | A lean-to truss on 35 mm of ledger: 171 % across the grain in the untouched template, no row for the ledger or its screws | ledger and screws calculated for one whole truss (`leanledger.js`); trusses c/c 600: 86 % |
| R56 | A | No drifted snow in the valley of an L: girder 68.7 kN, with the drift 84; trusses at 123 % | valley by analogy with EN 1991-1-3 5.3.4 in every reaction and the order (`valley.js`) |
| R57 | A | Site-built trusses: the nails at a chord that runs through counted for the largest web alone, 4 where 7 are needed | the vector sum of the webs (`sitetruss.js`) |
| R58 | B | c/c 600 followed from sk × span, without the drift; no row for the plate under a truss; the order texts left out loads | the real reaction decides (`trussbearing.js`), a row per wall; one order for all roofs (`trussorder.js`) |
| R59 | A | The top plate under a ridge beam on an interior wall never checked: 127 % in the untouched `storeyAndHalf` (58.0 kN on 190 + 60 mm) | checked under every beam and post; a steel plate over the whole pack where the timber is too soft (`seatplate.js`): 96 %; `npm run check -- loadseats` |
| R60 | A | The pads beside a wide opening got half of the header each: 118 % where the stairs stand on one side | what comes down on each side (`slabbeams.js besideOpening`); `npm run check -- loadseats` |
| R61 | A | L roofs from sk 2.5: the slab edge under the girder posts at 231 to 321 % | bars at the top across the edge, deeper stone, up to 1200 wide (`edgeacross.js`): passes to sk 3.5 and 4; `npm run check -- loadseats` |
| R62 | B | List and calculation of the steel plate in a floor differed (15 mm ordered, 20 or 25 asked) | an item per thickness, its size on the drawing; `npm run check -- loadseats` |
| R63 | B | Studs of a post not fixed to each other; a free-standing post in front of a door | screws c/c 600; the post out of the way, or a warning; `npm run check -- loadseats` |
| R64 | B | The end of a floor beam in the foundation wall not checked: 107 % and more in the blocks | checked, a cast block under it (`crawlload.js pockets`); `npm run check -- loadseats` |
| R65 | C | The bed counted twice where two edges cross in a corner; strips bent up with 2 bars at the top (143 %) | half of it for each; as many bars as it needs; `npm run check -- loadseats` |
| R66 | B | Pads beside two neighbouring wide openings lay in each other, each checked alone: together 102 % | one pad under both loads, its middle under theirs (`slabpads.js`); `npm run check -- clashes` |
| R67 | B | Dormer header 38 mm into the top plate of a wall; posts of a beam beside a wall or in a door; studs missing under a refused opening; battens, backing studs and screws through or past a part | the header fits over the wall, or an error that says what to change; `npm run check -- clashes` |
| R68 | B | Screws of a gable rafter on a 43° roof ended in the rafter (300 mm for 301 mm of timber) | the plate counted as thick as it is along the screw; `npm run check -- clashes` |
| R69 | A | Studs taken out or moved by pins: the studs beside them were still sized for their own spacing, and a truss on a plate with no stud near was a warning | the wider strip on those studs (`studloads.js pinnedBay`); the plate is an error and a failed entry of the strength tab |
| R70 | A | A truss, joist or post on the king stud, past the end of the header, was not counted in the studs beside the opening (d2 of the reference house in heavy snow: 55 % where it is 96 %) | `sideStuds()` takes what lands on the whole pack; `openings.js` puts it down where it stands |
| R71 | B | Studs under a post in an exterior wall were checked without the wind across the wall; the foundation wall of a crawl space without a post near its end | both combined as for the other studs (`studCombos`); `crawlwalls.js` |
| R72 | B | Two purlins a side, interior walls of 120 mm and very low openings left parts loose or through each other | posts flush with the pack, the wall under the ridge flat at its lowest rafter; `npm run check -- hidden` |

## Construction drawings

The last D sheets ("Construction details", `output/structuredetails.js`), each only where the house has it, at 1:5–1:50,
drawn from the generated model with its fasteners in red: the most loaded header with its king, jack and cripple studs;
a truss or joist that lands between two studs; the rafter on its seat or with its notch; the load line under a ridge or purlin post down
through the floor; the stairs opening from above; the thickened slab under a load-bearing wall; the foot over the crawl
space; the pier and its pad; the hold-down at the end of a braced panel, with the list of places. The loads and the
percentages on them are those of the calculation; type and capacity of steel parts are the maker's.

Checked and found right: timber classes, kmod, kh, buckling factors, bolt and gusset formulas, n_ef, the thrust of the
rafter pairs, the W truss by the method of sections, snow shape coefficients, qp(z). Kept on the safe side: the full
wall height in the racking wind, k_cr 0.67, wind and snow both counted on the studs beside an opening.

## Detail review 2: building physics and construction, detail by detail (2026-12-23)

**Plan.** Every detail and build-up sheet (D sheets) of the reference set, one house type at a time, looked at as a
building engineer (water, air, vapour, heat, fire, ventilation of the cavities, what the builder has to make) and as a
structural engineer (what carries, what fixes, does the drawing match the calculated model). Order: two storeys (slab),
storey and a half, crawl space, bungalow with a loft, the variants (stove, extension, garage). A finding is fixed in the
generator or the drawing, checked with `npm run sheets` and the checks, and listed here.

| No | Sev. | Finding | Done |
|---|---|---|---|
| T1 | A | Wood stove in a house of two storeys: the pipe and its 50 mm to timber do not fit between joists c/c 400; the app gave up | a trimmed bay in the floor: the joist cut, headers in hangers, the joists beside it doubled (`chimneybay.js`) |
| T2 | B | The headroom over the stairs under a sloping ceiling upstairs was not checked | every tread against the face of the roof or ceiling member over it, less the lining (`stairheadroom.js`) |
| T3 | B | A drain of the upper storey whose outlet lies over a joist went through the joist | shifted across the joists into the next bay with an offset bend |
| T4 | B | Door sill on the slab (D sheet): the thickened edge was drawn standing on the ground, while the model and the foot of the wall put it on EPS | EPS drawn and named under it |
| T5 | B | No build-up of the floor between the storeys | its own build-up drawing (chipboard, joists with the air and the sound insulation, battens, plasterboard) |
| T6 | C | The build-up of the slab left out the radon and moisture membrane the groundwork detail shows | added between the EPS and the stone |
| T7 | C | Gable detail: the drip flashing at the level joint of the cladding was drawn but not named | named |
| T8 | A | Chimney bay: the single header and the doubled trimmers were argued, not calculated; with two joists cut the argument fails | headers and trimmers sized like those of the stairs opening (tail joists and header reactions as point loads), a second header ply or a third trimmer ply where needed; both in the table of strength |
| T9 | B | The stairs-opening detail took the headers of the chimney bay for its own | only the headers of the stairs |
| T10 | B | No drawing of the chimney bay in the floor | a plan of the bay from above: headers, trimmers, tail joists, hangers and the clearance ring |
| T11 | B | Extension: no detail of the roof against the existing building, where water and air get in first | a section at the existing wall: the abutment flashing under the existing cladding, the underlay turned up, the vapour barrier sealed to the existing wall, the snow drift |
| T12 | B | Extension: no detail of where the new walls meet the existing wall | a plan detail: the end stud held in line only, a fogband in the joint, the wind barrier lapped onto the existing one, a cover board outside, the vapour barrier sealed inside |
| T13 | B | Storage loft: no detail of the hatch, the weakest place of the ceiling for air and heat | a section through the hatch: the insulated lid with its U value, the vapour barrier taped to the frame, the well holding back the loose-fill, the framing with its utilisation |
| T14 | A | Header in a 70 mm interior wall: a double header 2 × 45 = 90 mm was chosen and stood 20 mm out of the wall, and its bearing counted the 90 mm on studs of 70 | one ply on edge where two do not fit (else glulam 56 wide); the bearing of a beam wider than the studs counts only their width; up to 4 jack studs each side (a purlin post on a header in a 70 wall now takes 56 × 225 GL30c on 4) |

Looked at and found right (two storeys, storey and a half, crawl space): eaves over a cold attic and of the insulated
roof, foot of the wall on the slab, gable and verge, window head and sill, ridge, the wall at the intermediate floor,
groundwork with bars and frost insulation, the corner bars, a drain through the slab, the header, a truss between the
studs, the stairs opening, the railing post, the strip under a load-bearing wall, the hold-down, the exhaust duct.
Also looked at and found right: the storey and a half (insulated eaves, rafter seat, ridge with its beam, the load
line under the ridge post, stairs opening, railing post, strip), the crawl space (window, door sill, groundwork of the
footing, foot of the wall, pier, header), the chimney through the ceiling and the roof. The bearing of a header on
its jack studs is calculated with the extra length of EN 1995-1-1 6.1.5 (`structure/timber.js`). Also right: the notch
(hak) of a rafter (bearing at the angle to the grain and the shear at the notch calculated), the heel of a rafter pair
on the floor, the load line under a purlin post. 

## Detail review 3: the junctions that had no drawing yet (2026-12-29)

New details: gable and verge under an insulated, mono-pitch, L or unheated roof, valley, hip, lean-to roof on the upper wall, roof
window, eaves and ridge of the garage, outer corner, interior wall on the exterior wall, overhang, hold-down over a crawl space, and four
details of the garden shed. They are crops of the model; drawing them showed four faults in it, now repaired:

- Under a roof on rafters (ridge beam, floor as tie, attic trusses) the cladding, its battens and the wind barrier of the gable ended under
  the end rafter: the strip up to the råspont was neither in the model nor on the list (`verge.js`, `rafterBand`).
- The corner boards ran up through the råspont at the eaves; they now end under it (`cornerboards.js`).
- A roof window lay a little too high up the slope for the opening between its headers (`roofwindow.js`).
- In an insulated storage attic the wool, vapour barrier and plasterboard of the slope stopped at the inside of the wall of the storey
  below; they now run on to the thinner gable of the attic (`warmattic.js`). The energy balance counts that strip too.

The detail of the exterior wall at the intermediate floor of a house with a smaller upper storey showed the wall under the lean-to roof; it now
shows one with a wall on it. `tools/checks/detailset.mjs` checks which details each building must have, and these points.

**Joints of the walls** (2026-12-31, second audit). The bracing was calculated in the walls, not in the joints that bring the wind in and out:

- Gable trusses, eaves walls and rim joists on the top plates: no joint, or toe screws ø5 c/c 600 that held about half. Now sized for the force of
  each wall (`walltops.js`), on the drawing of the wall.
- Interior walls between two trusses or joists were screwed to noggins that did not exist; they are now parts with angle brackets.
- Bolts, plugs, screws and straps were numbers on the list; they now have a place, clear of the studs, on the drawings (`wallfeet.js`).
- Hold-downs of an upper storey ended in the floor; steel straps now go on to the studs below (`floorstraps.js`).
- The detail of the hold-down was cut at the wrong stud where the panel ends beside a door.

## What the engineer still has to do

See [open-work.md](open-work.md#2-structure-and-variants-waits-for-the-engineer): the ground itself, the product data marked `verify`, the reinforcement of the slab edge.

## Wind and stability review (2026-12-31)

An audit of the sideways load path, recalculated by hand; the checks are in `tools/checks/stability.mjs`.

| No | Sev. | Finding | Done |
|---|---|---|---|
| U1 | A | The twist of the building was put only on the walls along the wind; a narrow garage passed at 81 % | on every bracing wall for both winds, forces per wall in `h.windForces` ([architecture.md](architecture.md)); the same garage is an error, 197 % |
| U2 | A | Without a ceiling (garage) nothing brought the wind from the long walls to the gables | crosses of steel strap and runners under the trusses, sized and on the list (`windbracing.js`); an error where they do not fit |
| U3 | A | The ceiling and the floor were taken as stiff plates without a check | shear calculated, closer screws where it asks for them (`diaphragm.js`) |
| U7 | A | Mono-pitch roofs took the wind and the uplift of a gable roof | own coefficients, the high wall in the wind, straps and anchors along the walls |
| U9 | A | The garden shed had no wind calculation; its cladding braces nothing | strap crosses, hold-down and pads under the piers (`shedwind.js`) |
| U10 | A | In windy places the reference house failed on racking and on two screws per stud end | OSB added by itself where nobody chose, nails c/c 100, 75 or 50, four screws or an angle bracket at the stud ends (`studends.js`), Solve for hold-downs and the ceiling; every municipality at terrain 0–IV is checked (`climate.mjs`) |
| W1, W2, W5, W6 | B | Uplift beside wide openings and under an attic truss, the weight of a partition on its hold-down, kmod of the sheets | per wall and storey; partition 0.22 kN/m²; √(kmod timber · kmod sheet), a second face of another kind at 50 % |
