# Variants

Every variant is a template in the app (*Template*) and a case in `npm run check` (no error, no warning at its defaults), `npm run
sheets` and `npm run ui`. The generators are those of the reference house; a variant only adds what that building needs. Rules and
sources are in `rules/` (`verify: true` where a value is practice or still to check).

| More about | |
|---|---|
| [storeys.md](storeys.md) | intermediate floor, stairs, overhang, smaller upper storey with a lean-to |
| [roofs.md](roofs.md) | tie roof, storage loft and insulated attic, site-built trusses, ridge beam and purlins, mono-pitch, hip, valley, attic trusses |
| [rooms.md](rooms.md) | checks of the plan as a home, accessibility, wet rooms |
| [foundation.md](foundation.md) | load-bearing walls, headers and beams, slab, crawl space, sloping plot, basement, groundwork |
| [services.md](services.md) | sewage, water, ventilation, heating, floor heating, own sewage and well, wood stove |
| [carport.md](carport.md) | the carport: settings, wind on an open roof, knee braces, piers |
| [exterior.md](exterior.md) | cladding, gutters, roof safety, fire separation, building permit set |
| [known-limits.md](known-limits.md) | what the app deliberately does not do, and what is assumed |

| Template | Size | What is special |
|---|---|---|
| House (floor plan) | 12.0 × 10.0 m, 1 storey | the reference house ([reference-house.md](reference-house.md)) |
| House on a crawl space | as the reference house | *krypgrund*: block foundation wall, sill, glulam beams on piers |
| House on a basement in a slope | as the house on a crawl space, plot falling 6 m over 30 m | *källare, suterräng*: walls of reinforced concrete against the earth, a door and windows on the low side ([foundation.md](foundation.md#basement)) |
| L-shaped house with a hip roof | with a 7 × 5 m wing, 22° | *vinkelhus*: hips, one valley on lay-on trusses |
| L-shaped house with a gable roof and a valley | the same L, 27° | gables at every end, the roofs crossing in a valley |
| House with a mono-pitch roof | 14°, sheet metal | *pulpettak* on factory mono trusses |
| House with a hip roof | 22° | *valmat tak*: four roof planes on factory trusses |
| House, two storeys | 11.4 × 7.2 m, 2 × 82 m² | *tvåplansvilla* with a quarter-landing stair |
| Two-storey house with an overhang | upper storey 300 mm out | *utkragning* |
| Two-storey house with a smaller upper storey | ground storey 3 m deeper | a lean-to roof against the upper wall |
| House, storey and a half | 11.4 × 7.2 m | *1½-plansvilla*: knee walls of 1200, ridge beam; also with purlins, or with rafters on the floor |
| Storey and a half on attic trusses | 12.0 × 8.4 m, 42° | *vindsstolar*: floor, knee walls and roof in one truss, free span |
| Bungalow with a storage loft, Torsby | 13.2 × 8.8 m, 100 m² | towards passive-house level, no factory trusses ([below](#bungalow-with-a-storage-loft-torsby)) |
| Annex to live in | 5.9 × 4.8 m, 29.6 m² | *komplementbostadshus* without a permit: ≤ 30 m², ridge ≤ 4.0 m (PBL 9:4) |
| Garage | 5.8 × 4.9 m | unheated, sectional door under a header by calculation |
| Carport | 5.5 × 4.6 m over the posts, 30 m² roof | open, mono-pitch: posts, beams, knee braces and piers by calculation for wind and snow ([carport.md](carport.md)) |
| Extension, also with a lean-to roof | 4.2 × 3.2 m | *tillbyggnad* against an existing wall (`existing: true`), which stays unbuilt |
| Garden shed | 3.6 × 2.5 m | equal to Buildplans' `tuinhuis` |

**What you can build yourself.** Every template on factory trusses can take site-built ones (`site_truss`, with the message that an engineer
checks them); the bungalow and the storey and a half with rafters on the floor buy no ready roof parts. Stair stringers can be sawn
(`stairs: cut`), which needs a larger opening than that of the templates for a straight flight; headers are made on site by default.

## Bungalow with a storage loft, Torsby

Template `bungalowTorsby` (`?template=bungalow`), an *enplansvilla* for a plot in Värmland; figures as the app computed them (December 2026).

- **Roof**: rafter pairs with collar ties on the ceiling joists, no factory trusses or plywood. The 6 m stock length sets the overhang at
  350 mm at 35°; 600 mm fits at 31° or less. Two walls along the ridge carry the joists, the hatch lies in the corridor between them.
- **A cold loft, not a storey and a half**: no real stair, nothing in Atemp, the insulation flat on the ceiling.
- **Climate**: sk 3.5 kN/m² is the upper value of the municipality – look the plot up on the snow map of BFS 2024:6 – and the DVUT of the town,
  or the plot's own (`site.dvut`).

| Element | Build-up | U (W/m²K) |
|---|---|---|
| Walls | `wall_passive_460`: 45 × 195, crossed 45 × 195, service cavity 45 × 70, all with wool | 0.095–0.108 |
| Ceiling | 600 mm loose-fill | 0.069 |
| Slab | 100 concrete on 400 EPS S100 | 0.079 |
| Windows, doors | passive products | 0.8 |

Um 0.149 W/m²K (≤ 0.30), primary energy number 42 kWh/m² Atemp (≤ 103) with an air/water heat pump, FTX and q50 0.3; heat loss 2.3 kW at DVUT.
Thermal bridges of passive details: `rules/physics.yaml` `thermal_bridges.passive`. The template chooses 45 × 220 ceiling joists and a heel
block of 195, because the smaller automatic choice leaves too little room for the nailing plates.
