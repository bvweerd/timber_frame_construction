# Pipes, ducts, heating and the wood stove

Part of [variants.md](variants.md). Rules: `rules/services.yaml`, `rules/physics.yaml` `floor_heating`. On for a heated house with drains;
`building.installations: false` leaves everything out. A proposal: the plumber, the ventilation contractor and the installer design,
balance and test. Electrical points: [electrical.md](electrical.md).

## Pipes and ducts

`services.js` with `risers.js`, `pipes.js`, `ducts.js`; the shapes are in `layout.services.shapes`, not in the model.

- **Places are the user's.** Every point is in `building.services.points[<id>]`: `at`, `q` (l/s), `off`, `on`. A chosen place is never
  moved; a collision is a warning. A moved drain takes its fixture along (`core/furnishplan.js`).
- **Sewage**: a main Ø110 under the floor to the side with the least pipe, 15 mm per m, branches at 45°, floor drains, a vent through the
  roof; the upper storey through a stack. **Pipe shafts** (*rörschakt*) over both storeys, against a wall, with a hatch.
- **Water**: a manifold, every tap its own pipe in pipe; the wait for hot water. `waterpressure.js`: 250 kPa in the street assumed, at least
  100 kPa at the tap; PEX 20 or a PEM 40 service where it falls short. The tank against 40 l a person and 100 l for a bathtub.
  A rain shower is counted with 0.26 l/s; the drain of a wall-hung toilet stands 75 mm from the wall.
- **Ventilation**: heat recovery (FTX) with supply, exhaust, intake and roof hood, or exhaust ventilation with vents in the walls. Ducts in
  the cold attic clear of the trusses, elsewhere in a lowered ceiling, with 90° bends.
- **Cooker hood** (`services.cooker`): a fan and duct of its own through the roof (default), `unit`, `recirculate` or `none`; EI 15.
- **Drawings**: K sheets "Water and sewage" and "Ventilation" with all points, elevations, roof plan, the 3D layer "pipes and ducts".

## Heating

- **Radiators** (`heatingpipes.js`) for the heat need of a room on the coldest day at 45/35 °C, under a window where one fits; two pipes each
  from a manifold; presets and pump head from the pressure loss. A **towel radiator** (`services.towel`) in every bathroom.
- **Heat source** against the heat loss at DVUT (`energy.size`, `energy.power`): a heat pump at 70 %, the next size of 6–16 kW; the exhaust
  air heat pump as much as the exhaust air gives, a pellet boiler at least about 10. The **outdoor unit** (`outdoorunit.js`) near the technical room, 3 m from
  bedroom windows.

**Exhaust air heat pump** (`exhaustpump.js`, `physics/energy.js` `topUp`): its power by the exhaust flow (`flow_kw`, 3.4 kW at 42 l/s); what the
house and its hot water need above that, day by day round the mean of the month, is the electric heater's, with factor 1. The seasonal factor
follows from both: 2.3 for the reference house in Stockholm, 2.05 in Kiruna, where most templates then exceed their limit and the message points
to a ground source heat pump. The temperatures of a site are estimated from Fgeo and the winter design temperature (`heating.top_up`, `verify`).

**Floor heating** (*golvvärme*, `building.floorHeating: { ground, upper, covering, manifold, manifoldUpper }`, off by default;
`floorheating.js`, `heatinglayout.js`, `heatingfill.js`): 17 mm pipes in the slab, or in grooved chipboard with aluminium plates on joists.

- Output by Uponor's tables lowered by the covering (EN 1264-2); the widest spacing of 200, 150 or 100 mm that manages; a warning above
  35 °C water or for a floor that gets too warm.
- Loops of at most 100 m, one room per loop, 100 mm from every wall, through the doorways to the manifold. None under kitchen units, the
  bathtub or the stove. The pump from the pressure loss (Darcy–Weisbach, Blasius). The extra loss to the ground counts in the energy.

## In the ground

- **Frost-free pipes** (`servicefrost.js`): the water service at the frost depth (Fgeo) + 200 mm, or `services.pipesFrost: 'insulated'`:
  0.6 m deep under boards with a heat cable. A board over the sewer where its cover is less than the frost depth;
  `services.sewerDepth` (the *vattengång* at the connection point) gives an even fall, under 10 ‰ is a warning. The trench in m³ and
  in the budget (1 500 kr per metre, `verify`).
- **Own sewage and well** (`services.sewage: own`, `services.water: well`, `ownsupply.js`): septic tank and infiltration bed of 6 m² a
  person; `services.treatment`: a sand filter bed, a package plant or a closed tank for the WC. The well as far from the bed as the plot
  allows, a warning under 50 m (the municipality decides).

## Sound

`sound.js`: R'w of interior walls and R'w / L'n,w of the floor between the storeys from tabled build-ups; a word where a bedroom lies beside a
wet room or kitchen, and about the footsteps through the floor.

## Wood stove with a steel chimney

`building.stove`, `stove.js`: `true` finds a place (living room, against a wall, near the ridge); `{ at, dir, air }` is the user's.

- The chimney (*modulskorsten* Ø150/280) goes straight up, 50 mm clear of timber, its mouth 1.0 m over the covering (BFS 2024:7 4 kap. 16 §).
  A member above it is an error with the distance to move; between narrow joists a trimmed bay (`chimneybay.js`).
- Hearth plate 300 in front, 100 beside; outside air through a duct. On a timber floor its weight is checked, and the maker's 400 kg.
- In a garage or a workshop it is an error, in a storage room a warning (4 kap. 15 §).
- Its heat is left out of the energy number on purpose: how often it burns is the owner's.
