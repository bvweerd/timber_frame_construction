# Roofs

Part of [variants.md](variants.md). Rules: `rules/framing.yaml` `house_roof`, `rules/structure.yaml`. Stepped roof strips, their
choice per structure and what each roof refuses are named with it.

## Rafters with the floor as tie (sparrtak)

`roof.structure: 'rafter_tie'` (`tieroof.js`). The usual self-built roof of a storey and a half, as strong as a truss because the
triangle is closed: the rafter foot stands on the end of a floor joist, which takes the thrust. No ridge beam, posts or pads.

- **Geometry.** The joists run past the eaves walls, cut along the underside of the rafter; nailing plates on both faces at heel and
  ridge, blocking between the joists, a truss anchor at each end. The eaves walls of the upper storey move in as knee walls (no windows in
  them: a dormer or roof window); interior walls end on them, the gable walls run up to the rafters.
- **Calculation.** A three-hinged frame, H = (W1 + W2) D / 8r; the rafter as strut with bending (EN 1995-1-1 6.3.2), the joist in tension
  with bending (6.2.3), snow on one side (EN 1991-1-3 5.3.3). At the stairs opening the thrust goes tail joist → header → trimmer:
  nailing plates over and under both joints, the trimmers as the tie. On the side where an interior wall carries the joists the trimmers
  end at that wall: that path is not calculated, a message gives it to the engineer.
- **Headers bent sideways** (stairs opening, dormers; `headerpack.js`): screws between planks share a load, they do not make one beam, so
  each plank bends on its own (W = n · h · 45² / 6). Two, three (floor: four) planks, else glulam, sideways with the strength of its
  weaker lamellas (`timber.glulam_sideways`, `verify`).
- **Nailing plates** (*hålplåt* 100 × 300 × 2 with anchor nails 4.0 × 40, not the toothed *spikplåt* of a truss factory;
  `structure/nailplate.js`): 1.66 kN per nail (8.10), the group with n_ef and its eccentricity; every pattern on its own sheet. Nails
  4.0 × 60 at a header where those of 40 do not hold.
- **Collar ties** (*hanbjälkar*, `roof.collar`, `collar.js`): a board beside each pair with M12 bolts under a flat ceiling
  (`roof.collarCeiling`, 2400), the pair solved as a plane frame.
- **Stepped roof strips**: each strip its own knee walls, rafters, collars, dormers, roof windows and overhang. The gable above the
  lower roof is an insulated wall (`stepwall.js`: 120 mm wool between the studs, 45 mm between cross battens). An interior wall on the step
  closes the space behind the lower knee wall, else an info.
- **Limits**: joists across the ridge, a rafter in one stock length; racking of the upper storey through the roof boarding and the gables
  is the engineer's (an info).

**Dormers** (*takkupor*, `storeys[0].dormers`), all members by calculation:

- *Front dormer* (`dormer.js`): shed roof of sheet metal at 7°, its front wall in the facade, cheeks on doubled rafters on doubled joists,
  an upper header and a floor header. Refused: too narrow for the window, < 600 mm to a gable or a step, < 1200 mm to another dormer, a
  wall inside it, its roof within 400 mm of the ridge, trimmers in the stairs opening.
- *Set back* (`dormer.setback`): the front wall on the floor, that far in; the rafters below it run from the eaves to a lower header. At
  least 400 mm of roof in front, the sill at least 150 mm above it.
- *Gable dormer* (*sadelkupa*, `dormer.roof: 'gable'`, `gabledormer.js`): a gable roof of 30° (`dormer.pitch`) on a ridge beam, two valley
  rafters, snow in the valleys by EN 1991-1-3 5.3.4 (`verify`).

**Roof windows** (`type: 'roofWindow'`, `roofwindow.js`): 55 cm wide in a bay of its own between two joists or two attic trusses; no
rafter is cut, the roof is sized for the wider strip beside it. Refused near gables, trimmers, knee wall, collars or ridge.

### One storey: the ceiling joists as tie (cold attic)

`rafter_tie` without an upper storey, or on a full one (`ceilingtie.js`): the *sparrtak med kallvind*.

- **Ceiling joists** (*bindbjälkar*) in the planes of the rafter pairs, on the eaves walls and every interior wall along the ridge (they
  become load-bearing); joints only over such a wall or a beam under the joists. On a full upper storey such a wall carries only where a
  wall of the ground storey runs under it.
- **Raised foot** (*upplyft takfot*, `roof.raisedFoot`) so that the loose-fill keeps its depth at the eaves: a heel block on each joist
  end (limited by the overhang), or a stub post (*kortling*, `roof.footKind: 'post'`, `footpost.js`) 45 × 145–220 with glued and nailed
  plywood gussets, rise 200–500 mm. The post is a cantilever with a moment joint; heavy snow or tiles make it fail with an error.
- **Collar ties** 1200 mm above the loft floor, M12, M16 or a pair in double shear; a brace along the ridge.
- **Stepped strips**: each sized on its own span with one joist depth for all; at the step each its own rafter pair, clear of the step.

**The gable at a step** (`stepgable.js`; tie roof and ridge beam): studs c/c 600 between, or lapped on, the end rafters of both strips;
nothing stands on the ceiling joists. Where both strips have a wall of their own there, or pairs of collars: a warning, the engineer
frames it. Barge board and abutment flashing: `rooflayers.js stepEdges`.

### Insulated storage attic (isolerat förråd, varm vind)

`roof.loft.kind: 'warm'` under a one-storey tie roof with collar ties (`warmattic.js`, `warmframe.js`, `warmstep.js`; rule
`warm_attic`, `verify`): storage inside the envelope, not a habitable room.

- Wool between the rafters (50 mm ventilated gap), cross battens on edge with a second layer to reach `target_u`, vapour barrier and
  plasterboard down to the wall plate, without knee walls. The collars carry a flat ceiling at 1900 mm with 500 mm loose-fill. Chipboard on
  the ceiling joists that carry the storage load; the rest is reported. The gables get the same layers.
- `heated: true`: kept above 10 °C, its floor counts in Atemp (BFS 2026:9 1 kap. 5 §).
- **Stepped strips**: the strip with the hatch, the others cold behind an insulated partition hung from the end rafters; or all of them
  (`allStrips: true`): one partition per step with a doorway of 900 mm, insulated only above and beside the lower attic.
- Gable windows (`gable: true`) in this or a cold attic; the energy message compares it with the cold loft (about a third more heat in the
  bungalow: only for storage that must stay dry and frost-free).

## Storage loft (`roof.loft`, `loft.js`)

- **Where**: between the inner webs of W trusses, or on a tie roof as wide as the rafters leave `min_free_height_mm`; beside the hatch, or
  the whole attic (`side: 'all'`, `loftfloor.js`). On stepped strips in the strip of the hatch. Load qk 1.0 kN/m², Qk 1.5 kN.
- **Building it**: risers up to the top of the insulation, joists 45 × 220 along the ridge, 22 mm chipboard, loose-fill blown under it.
- **Hatch** (`hatchframe.js`): an insulated loft ladder in a hall or landing, with noggins, a trimmer and a well. No joist or truss is
  cut: the two beside it move apart. The ladder with a person on it is checked, and the joists beside it; the ladder is drawn folded out,
  less than 700 mm before its foot is a warning. A place of the user is never moved.
- **Railing** 900 high where the floor touches the hatch, open over 600 mm; `roof.loft.railing: false` leaves it out.
- **A storage room in factory trusses** (`kind: 'room'`, `roomtruss.js`): knee posts and a collar instead of W webs, pitch 27–55°, span up
  to 10 m, cold; the truss maker designs them.

## Site-built trusses (egenbyggda takstolar)

`site_truss` (`sitetruss.js`, `structure/truss.js`): a W truss c/c 600 with plywood gussets nailed and glued. An engineer checks it (a
warning says so); factory trusses are usually cheaper and faster.

- **Calculation**: pinned joints; full snow, snow on one side, permanent load; chords with the bending of their panel, webs with buckling,
  nails (glue not counted), gussets, final deflection with creep and slip ≤ span/300. At a chord that runs through, the nails take the
  vector sum of its webs, not the largest of them.
- **Raised heel** (*förhöjd takfot*, `roof.heel`, 300–900 mm): a heel post and a diagonal per end. Factory trusses take it too.
- **Double W** where no W passes; braces at the middle of its webs where they fail. Not with a raised heel or a loft.
- **Interior support** (*mellanstöd*, `roof.trussSupport: interior`): the wall along the ridge in the middle half of the span; solved on
  three supports, a king post near the middle. Factory trusses take the same setting; the app takes a two-span reaction.
- **Limits**: free span about 13 m (double W 15 m) at 27° and 2.5 kN/m², pitch 14–45°.

**Eaves of every truss roof**: a wind deflector under the 50 mm gap; the thin strip of insulation is an element of its own in the energy
balance. A raised heel of 300 mm is the default of the crawl-space house and the extension.

## Ridge beam and purlins (åsar)

`ridge_beam` (`ridgebeam.js`, `structure/continuous.js`), with `roof.purlins` 1 or 2 per side.

- **Purlins** at equal spans, moved up to a quarter span clear of gable openings; from post to post, on walls across that have a wall
  under the post, on a wall along them that the user marks load-bearing (posts at most 1800 apart), or on free-standing posts. A post over
  an opening stands on its header. Lower than 2.0 m above the floor is a warning.
- **Rafters** continuous over the purlins, butt joints over a purlin where the stock is too short. On the plate and the purlins a bevelled
  block, or a **notch** (*hak*, `roof.seat: 'notch'`, `rafternotch.js`): 35 mm, a chosen depth or `roof.seatDepth: 'auto'` – the smallest
  with which the shallowest rafters pass and every seat and butt joint is at least 45 mm.
- **Solid timber** (`roof.purlinMaterial: solid`): 2 or 3 planks 45 × 145–220 screwed together, up to about 3.3 m; not under a mono-pitch.
- **Collar ties** (`roof.collar`, without purlins, `ridgeCollar`): carry a flat ceiling below the beam and tie the pair.
- **Stepped strips**: a free-standing post, or a post on a wall along the beam, where a beam ends at the step.
- **Gables above the wall plate** (`gablewarm.js`, practice): wool between the studs and between cross battens 45 × 95, vapour barrier and
  plasterboard, a line of their own in the energy balance (U about 0.21).
- **Free-standing posts** (`freeposts.js`), the last way out, on a slab only: glulam on a post base with its own pad; on an upper storey
  down through the floor. Over a crawl space the error stays.

## Mono-pitch roof (pulpettak)

`roof.shape: 'mono'`, `roof.high: 'c1' | 'c0'` (`monoroof.js`).

- **Trusses** with N webs, 6° (sheet metal) to 45°, over one storey or two; the high wall clad up to the top chords, one gutter, a top
  flashing on the high edge. No raised heel, loft or interior support. Over an L or T each strip its own span, all high on one side.
- **On rafters** (`ridge_beam`, `monorafters.js`): continuous from the low wall over 0–3 purlins (unset: the fewest that pass) to a **knee
  wall** (*knävägg*) on the high wall. Its studs stand over those below (`kneeframe.js`), spliced past the stock length
  (`studsplice.js`); the wind on the plate between them goes into the two plies or a glulam wind beam (`windbeam.js`).
- **Low roofs**: the lowest purlin moves up the slope, then free-standing posts, else an error with the pitch or section that fits.
- **Lean-to against an existing wall** (*tillbyggnad med pulpettak*), trusses or rafters (`leanrafters.js`): on a ledger screwed to every
  stud of that wall (`leanledger.js`: 45 × 195, wider or glulam where the end of a truss, 10 mm clear of the wall, or the ledger is crushed
  across the grain; one whole truss on the screws of one stud), or with `roof.leanSupport: 'posts'` a glulam beam (`leanbeam.js`) or `'wall'` a stud wall of its own
  (`leanwall.js`), 20 mm clear of it, so that the existing building carries nothing. Abutment flashing, vents in the gable triangles, the
  drift against the higher building (`roof.existingAbove`). A low eaves against the existing wall is refused.

## Hip roof (valmat tak)

`roof.shape: 'hip'` (`hiproof.js`, `hipposts.js`): one pitch on four sides over a rectangle, factory trusses, ridge at least 600 mm.

- W trusses between the hips, a girder and flat-topped trusses from 2400 mm inside the end wall, jack trusses and hip rafters: a proposal,
  the truss maker designs the set. The girders stand on posts of studs down to a pad in the slab.
- Refused: another structure, a raised heel, a loft, an interior support.

**Over a plan with wings** (L, T, U, cross; `hipl.js`, `roofsurface.js`): every wing across the main roof has a hip at its outer end; the
first truss of a wing is a girder in line with the wall of the main roof, the valley is built with lay-on trusses (*påstolar*). Wings on one
side at least both overhangs + 1200 mm apart. A wing wider than the main roof, in steps or too short is refused.

**Gable roof with a valley** (`shape: 'gable'`, `roof.lRoof: 'valley'`): the same set with gable trusses instead of hips. Without `lRoof` a
plan with wings keeps stepped roof strips, each with its own gables.

**Snow in the valley** (`valley.js`): EN 1991-1-3 names no load for the valley of a wing across a roof. The app takes that of multi-span
roofs (5.3.4) by analogy: μ2 = 0.8 + 0.8 α/30 on the line of the valley, falling evenly to μ1 at the ridges beside it, on top of the load on
the whole roof. That is on the safe side, and a message asks the engineer to confirm it. It is in the reaction of every truss and girder
(`hipLandings`), so in the walls and their studs, the landings below, the spacing and the order.

## Bought trusses: spacing, bearing, order

- **Spacing** (`trussbearing.js`): c/c 1200; c/c 600 where the real reaction of one truss, with its drifted snow and storage loft, is more than 45 mm of
  chord takes across the grain on the plate or the ledger (EN 1995-1-1 6.1.5), and always over an interior support. A message says why. Each
  wall under trusses has a row `Truss on the top plate`.
- **Order** (`trussorder.js`): the same lines for every roof on bought trusses: snow with its drift, dead load with solar panels, wind,
  safety and service class, bearing length and largest reaction, and the thickness a girder needs on its plate.
- **Counter battens** c/c 600, also between trusses c/c 1200 (nailed in the råspont); one tile batten, 25 × 38, is enough on them.

## Attic trusses (vindsstolar)

`attic_truss` (`attictruss.js`): factory trusses with a room, on the geometry of the tie roof; pitch 27–55°, at most 10 m between bearings,
on stepped strips ordered per strip.

- The order names span, pitch, room, loads, spacing and the bays of roof windows; the truss maker designs the truss. A quarter of the roof
  is taken on an interior support (estimate, `verify`).
- The stairs lie between two doubled trusses, parallel to them, at most 1100 mm wide. Refused: a dormer, stairs across the trusses.
