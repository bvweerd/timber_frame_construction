# Rooms and wet rooms

Part of [variants.md](variants.md).

## Rooms: the plan as a home

`rooms.js` checks every storey, with warnings that name the rule (values in `house.rooms`, `verify`). Practice unless a paragraph is
given; SS 91 42 21 itself was not read (its figures come through Boverket's guidance).

| Subject | Check |
|---|---|
| Bedroom | ≥ 7 m², ≥ 2.4 m wide; under a sloping ceiling only the floor with 1.9 m headroom counts (SS 21054) |
| Daylight | a window in every living room, bedroom, kitchen and office; a glazed door ≥ 1200 counts. BFS 2024:8 4 kap. asks a daylight factor: estimated by the glass area ([exterior.md](exterior.md#windows-and-doors)) |
| Doors, stair | a door into every bedroom, bathroom, office and laundry; the stair in a hall or entrance on both storeys |
| Laundry, heat pump | 1800 mm of wall, 600 deep, 800 free in front; a room to put the heat pump in |
| Bathroom upstairs | ≥ 1.5 m wide, ≥ 2.8 m² |
| Comfort | one bedroom (house from 50 m²) with a bed of 1800 × 2100 free on both sides; no room more than twice as long as wide |

**Accessibility of the entrance storey** (a heated home, not an extension; BFS 2024:12). A *fritidshus* (House → *Holiday home*) is exempt
(PBL 8 kap. 6 §). The entrance storey is the ground storey, or the upper one where only it has an exterior door.

- **Hall** ≥ 1.2 m wide, the narrowest leg of an L or T too (practice), with a free circle of Ø 1.3 m (1 kap. 6 §).
- **Doors** with a free passage of 0.76 m (1 kap. 6 §): 9M passes, 8M does not. The entrance door 0.80 m (former BBR, practice).
- **Bathroom** (2 kap. 9, 12 §§) with 1.7 × 1.9 m of free floor (practice); without one a WC room of that size, with an info.
- **Room in front of a door** (2 kap. 3 §): the wheelchair of 0.70 × 1.20 m on both sides, clear of the sweep of the leaf; 0.5 m beside the
  handle is practice (an info).
- **Help at a bed** (2 kap. 10 §): one bedroom takes a bed of 0.9 × 2.0 m with 600 mm on one side and 1.2 × 1.2 m on the other. With every
  bedroom upstairs another room may take it (12 §).

**Meter cupboard** (room type `meter`, `meterroom.js`, rule `house.meter_room`): the consumer unit hangs opposite its door and the conduits
start there. Warnings: smaller than 770 × 350 mm inside (the Dutch size; Sweden sets none), no door, a door that is not reached from the
hall or entrance (practice), less than 700 mm free in front. The meter of the grid owner usually hangs outside on the facade in Sweden.

**What hangs on a wall** (`fittings.js`, rule `house.fittings`; the result is `layout.fittings`): wall cupboards over the worktop
(`room.wallCupboards`), a wall-hung toilet on a frame in a box 150 mm deep (`room.wc: 'wall'`) and a rain shower (`room.shower.head:
'rain'`). Each gets noggins 45 × 95 between the studs, in the wall drawings and on the list. The cupboards stay clear of the windows and
the hood; they belong to the post of the kitchen. No place for one is a warning.

`npm run check` asserts each warning on a plan that breaks it, that the templates are clean, and furnishes every template.

## Sauna (bastu)

Room type `sauna`: `generate/house/sauna.js` (amounts, checks), `generate/house/saunaair.js` (vents and gap openings), `core/saunaplan.js` (benches and heater, shared with the furnishing),
`output/saunadrawing.js`; numbers in `rules/framing.yaml` `house.sauna`, result `layout.saunas`. No page was opened: every figure comes from
search results of 2026-12-31 or is practice, so all of it is `verify: true`.

- **A room in the room**: the lining stands on its own frame in front of the finished walls and under the ceiling, 104 mm: 22 mm of
  ventilated air, 45 × 45 with mineral wool, aluminium foil with taped laps on the warm side, battens, panel. The frame, plasterboard
  and vapour barrier of the house are not touched, so racking and the energy calculation stay as they are.
- **Moisture at an outer wall**: the PE of the house and the foil of the sauna are two tight layers with wool between them. That is wrong
  only when nothing between them can dry; the gap lets it, but the lining stands inside closed walls, so the gap needs openings of its own:
  up to two Ø 100 mm low at the floor and two over the ceiling of the sauna, through inner walls to a room without a membrane on its walls,
  counted, drawn and in the build step. Without a low and a high one at an outer wall: a warning that the builder has to make them. Without
  the gap (`gap: 'none'`): a warning. An unheated building has no vapour barrier, and the text then says so. The makers differ on the
  foil (Harvia with, Tylö without), so `foil: 'none'` is a choice.
- **Height**: under 1900 mm inside (a knee wall, or a value of the user) no sauna fits: one warning, nothing counted, the value is kept.
- **Windows**: the heater keeps away from a window that starts lower than 300 mm above it (and 136 mm
  beside it: the side distance and the casing), unless the user chose that wall: then it stays
  there with a warning. A window within reach of the benches: a note on safety glass (planning basis).
- **Narrow parts**: a niche narrower than twice the lining is left closed off, with a note.
- **Heater**: 1 kW per m³ on average, 1 m² of glass, tile or stone without insulation counts as 1.2 m³; the smallest heater whose range
  holds that volume. The glass door and windows are counted, more by hand (`hard`, m²). Above 14 m³ none is counted: a warning.
- **Benches**: the longest free wall, 600 mm deep at 1100 mm under the ceiling, a lower one of 400 before it if it fits; the heater near the
  door with its free distances. `benchWall` and `heaterWall` choose the wall.
- **Vents**: six air changes an hour, both in inner walls between the studs, the intake Ø 50–100 mm and the exhaust twice as wide. The
  place of the heater, the intake and the exhaust are chosen together: the exhaust not nearer to the heater than the intake, or a warning
  with both distances. The exhaust goes to a room with an exhaust valve, else to a wet room, else to a room that is no bedroom. A valve is
  mechanical exhaust, and the intake then sits 500 mm over the heater; without one the air rises by itself and the intake sits low (Harvia
  manuals in search summaries; a Swedish trade leaflet puts it low in every case, so ask the contractor). A warning when the valve takes
  less than the sauna needs.
- **Where no hole goes**: a garage, a meter cupboard, another sauna, the place of a shower or a bathtub. A vent through the membrane of a
  bathroom has a note and a line in the build step (the certified wet room company seals it); so has a hole behind furniture, with the piece.
- **Way out in a fire** (`generate/house/saunaescape.js`): a window in a sauna is not counted (`windowrules.js`); a warning when the ground
  storey has its second way out only through an outer door of the sauna, or when the only door of a living room, bedroom, kitchen or office goes through it. What BFS 2024:7 says of a sauna was not read.
- **Floor**: a membrane and tiles without a drain (its water seal dries out in the heat). GVK does not describe a sauna, so it
  is not in the message on wet rooms. The fall goes to the shower outside the door only when there is one.
- **Warnings**: size, height, no door, a door that opens inwards or is higher than the ceiling, no place for bench or heater, heater too
  small or large or too near the ceiling, window behind the heater, vents, moisture, floor finish, wall finish other than paint (hidden behind the
  lining, still counted), span of the ceiling joists. No shower at the door is an info.

`room.sauna: { height, heater, hard, door: 'wood', benchWall, heaterWall, gap: 'none', foil: 'none' }`; empty is the proposal.

## Wet rooms, tiles and the entrance

`wetrooms.js`, `wetlining.js`, `core/finishes.js`; numbers in `rules/services.yaml` `wet_rooms` and `shower_heat` (`verify`). Sources: GVK
*Säkra Våtrum 2026*, Säker Vatten *Byggtekniska förutsättningar 2026:1*, SBUF 13571. The certified company (GVK or BKR) builds the membrane
and gives the certificate (*våtrumsintyg*); every figure is "checked against", never a claim that the room complies.

- **Finish per room** (`room.finish: { floor, wall }`): floor `tiles`, `entry` (a tiled zone of 2.4 × 1.5 m at the door), `vinyl`
  (*våtrumsmatta*) or `other`; wall `tiles`, `shower` (tiles there, paint elsewhere), `vinyl` or `paint`. An unknown value is kept and reported.
- **Build-up** (GVK): in a bathroom a membrane on the whole floor and every wall to the ceiling, elsewhere the floor with an upstand of
  130 mm (100 under paint). Wet room board on the bathroom walls, in 3D and on the wall drawings. Membrane foil on walls and timber floors,
  a roll-on membrane only on a slab. Walls are counted to the real ceiling, sloping or not.
- **Fall** (6.4.3–6.4.4): 15 mm/m in the shower, 7 on the rest, steeper within GVK's range where the door is near; a warning where even that
  does not reach (`wet.fall`). Drain at least 200 mm from the wall. A slab is cast with the fall; on a timber floor chipboard with at least
  12 mm fall mortar. Arrows on the permit plan (`fallsymbol.js`).
- **Joists under tiles** (GVK 5.1.1 tables 1 and 2): where a bay is too long an extra joist between every two under the room; over a crawl
  space a deeper joist; else a warning (`wet.joists`).
- **Vinyl** (8.2) is membrane and finish in one, on plasterboard. **Levelling compound** 12 mm under tiles on a timber floor without mortar.
- **Shower** (`room.shower`): `wall` (the side the user chooses), `drain: linear` (*duschränna*, on a timber floor in one joist bay),
  `screen: fixed | door` on every open side, `recovery` (*duschvärmeväxlare*: 25 % efficiency × 50 % of the hot water, prices assumed).
- **Washing machine** in a room with a watertight floor and a floor drain (Säker Vatten B4.2.2).
