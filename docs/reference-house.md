# The reference house

The house every change is checked on (`referenceHouse()` in `app/js/core/project.js`, the default template of the
app, snapshot cases `reference-house*` in `tools/snapshots/`). It is deliberately ordinary: what a Swedish family
would build from a catalogue house supplier, so the output can be compared with real drawings and price lists.

| | |
|---|---|
| Size | 12.0 × 10.0 m outside the framing, ± 120 m² gross, 1 storey |
| Wall height | 2500 mm (top of slab to top of the top plate) |
| Foundation | slab on ground: 100 mm concrete C25 on 300 mm EPS S100 (3 × 100), edge element, mesh, radon membrane |
| Exterior walls | `wall_standard_195`: cladding 22 × 120 · ventilated cavity 28 × 70 · wind barrier gypsum 9 · studs 45 × 195 c/c 600 with mineral wool · PE vapour barrier · service cavity 45 × 70 horizontal · gypsum 13 |
| Interior walls | `interior_70`: gypsum 13 · studs 45 × 70 c/c 600 · gypsum 13 (non-load-bearing: the trusses span 10 m) |
| Roof | gable, 27°, ridge along x (the 12 m side), overhang 500, concrete tiles, trusses c/c 1200 |
| Site | sk = 2.0 kN/m² (e.g. Stockholm, Uppsala: EKS 13 tabell C-1), safety class 2, heated (service class 1) |

## Plan

```
 north  ┌───────────────────────────────────────────────┐
        │        d2 patio          w4 kitchen           │
        │ w7                                         w6 │
        │            Living and kitchen 60 m²           │
 y = 0  ├────────d3────┬─────────┬──────────d4─────────┤  i1
        │ w8         d5│   Hall  │d6 Bathroom│       w5 │
        │ Bedroom 1    │  10 m²  │   10 m²   │ Bedroom 2│
        │  20 m²       │         │           │  20 m²   │
 south  └──w1─────────┴───d1────┴──w2───────┴────w3────┘
       x = −6000    −2000        0         2000      6000
```

Walls: `south`, `east`, `north`, `west` (exterior, counter-clockwise, the line is the outside of the framing),
`i1` along the ridge at y = 0 and `i2`/`i3`/`i4` across it to the front (centre lines). Openings (rough openings,
mm): front door d1 1000 × 2100, patio door d2 2400 × 2100, windows w1/w3 1200 × 1300, w2 600 × 600 (bathroom,
sill 1500), w4 1600 × 1100, w5/w8 1000 × 1300, w6/w7 1600 × 1300, interior doors d3–d6 1000 × 2100.

## What the generators make of it (2026-12-18)

| Build-up of the exterior walls | Parts | Sheets, insulation, membranes | Fixings |
|---|---|---|---|
| `wall_standard_195` (default) | 462 | 501 | 2079 |
| `wall_standard_170` | 462 | 501 | 2080 |
| `wall_double_crossed` | 602 | 533 | 2958 |
| `wall_double_parallel` | 612 | 565 | 2657 |

All four generate without an error or a warning (`npm run check` keeps it so). Headers by calculation
(docs/plan.md §8): over the 2400 patio door a limträ 190 × 225 GL30c, over the 1600 kitchen window 2 × 45 × 195 C24
on two jack studs each side, the others 2 × 45 × 95…145 on one; each with its utilisation in the Structure tab.

The roof (phase 4): 11 W trusses of 10 000 mm span (2 of them gable trusses with studs for the cladding) to order
from a truss maker with the loads (sk 2.0, s = 1.6 kN/m², roof 0.65 kN/m², ceiling 0.5 kN/m²), a truss anchor at
each bearing, råspont 23, underlay, counter battens and tile battens, concrete tiles (155.6 m²), ridge tiles,
fascia and barge boards, eaves ventilation; the ceiling 108 m² of glespanel, vapour barrier and plasterboard under
500 mm loose-fill. Ridge 5.34 m above the slab.

Structure (phase 6, sk 2.0, vb 24 m/s, terrain III, qp(5.3 m) = 0.48 kN/m²): studs 45 × 195 at c/c 600 reach
30 % (bearing on the bottom plate under the trusses) on the long walls and 10 % on the gables; racking 51 % along x
and 70 % along y, governed by sliding on the anchor bolts of the bottom plates; the roof is held down by its dead
weight (net uplift none). The house passes in all 26 municipalities of `rules/climate.yaml` and in terrain 0–IV.
All checks, with inputs and references, are in the calculation report.

Energy (phase 7, exhaust air heat pump, exhaust ventilation, q50 0.6): Atemp 108 m², Aom 318 m²; walls U 0.17–0.18
(timber fraction from the framing 16–19 % in the main frame, 13–14 % in the service cavity – more than the nominal
7.5 % of the studs alone), ceiling 0.081, slab 0.101, windows and doors 1.0; Um 0.193 W/m²K (BBR ≤ 0.30); heating
need 9 100 kWh per year in the Stockholm climate, EP_pet 85 kWh/m² (BBR ≤ 95 for 90 < Atemp ≤ 130). The double
framed build-ups reach EP 82–84 and Um 0.18–0.19. Moisture: the vapour barrier has 27 % of the thermal resistance on
its warm side (≤ ⅓), the outside is 700 × more vapour open than the inside, no condensation in January (Glaser).

Indicative cost of what is generated (slab, walls, roof, ceiling, windows and doors): ± 518 000 kr.

## Drawing set

Eleven A3 sheets: A-01 plan 1:100 (1:50 where it fits, as on the two-storey house), A-02 elevations 1:100, A-03 section 1:50, A-04 site plan 1:200, K-01 roof
framing 1:100, D-01 build-ups 1:5 / 1:10, K-02…K-05 wall drawings 1:50, G-01 build sequence (`npm run sheets`,
screenshots in `tools/out/sheets/`).

## Still to come

Variants (phase 9).
