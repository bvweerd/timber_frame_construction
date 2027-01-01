# Carport

A free-standing carport (`kind: carport`, template *Carport for two cars (30 m²)*): a mono-pitch roof on two rows of glulam posts, open
all round. It has no walls, so nothing of the wall framing is used; the roof layers, gutter, eaves, fixings and lists are those of a
house. Code: `app/js/generate/carport/`, `app/js/structure/canopy.js`, drawings `app/js/output/carportdrawing.js`; values in
`rules/structure.yaml` `canopy` and `rules/framing.yaml` `carport`.

| Setting | Meaning |
|---|---|
| `building.length`, `depth` | outside of the posts: across the rows (the way the roof falls, low side left) and along them |
| `building.clearHeight` | under the low beam |
| `building.posts` | posts in each row; empty: by calculation |
| `building.cars` | checks the free width, 2.5 m for each car, between the posts and between the knee braces 1.5 m above the ground; changes nothing |
| `building.roof` | pitch, overhang, covering |
| `building.foundation` | `ground`, `depth` of the piers; empty: the shallowest that holds and is free of frost; `groundwater`: it can rise above the pads |

A setting that is no number or lies outside `CARPORT_LIMITS`, `SITE_LIMITS` or the numbers of posts of the rules is an error that names it,
and nothing is built (`input.js`). The form lists only the numbers of posts that leave room for the knee braces (`postCounts`).

## Construction

Pads and piers ø200 with a cast-in post base, posts, a beam in one piece on each row, rafters on bevelled seat blocks with two anchors
and a screw from above. A rafter lies over every post, flush with its face, so a knee brace (*snedsträva*) can be bolted on the side of
both; where one is too little there is a second rafter and brace on the other face. Along the row the braces stand on the outer face, one
in every bay. Post and beam are joined by a nailing plate on each face and, against the push across the row, an angle bracket on the front and
the back of the post under the beam.

## Calculation

`sizing.js` tries the rafters first, then posts, beams, braces and the number of posts from cheap to dear, and takes the first set that
stays below 95 % everywhere (`canopy.target`), else the first below 100 %. When none does it assesses the largest posts and rafters with
every number of posts and brace, then the beams, and draws the nearest of those with an error that names the check. When no rafter spans
the width, or the number of posts leaves no room for the braces, there is only the error, with the number that fits.

- **Wind on the open roof** (SS-EN 1991-1-4 7.3): net coefficients down and up (the lowest of φ = 0 and 1, so a van under the roof is
  counted), zones A, B, C per rafter, the resultant at d/4 for the rows of posts.
- **Wind sideways**: the slope of the roof, the roof edge, the beams, the posts and friction, both ways along both axes, with the lean of the posts.
- **Snow** from the site, the dead load from the covering, plus the weight of the rafters by section and number where it presses; against
  uplift only the covering counts. Five situations by SS-EN 1990 6.10a/b, and 0.9 G with the wind lifting.
- **Frames** (`kneeFrame`): plane frames, posts hinged at the foot, along each row and across at every post; the braces give way with the
  slip of their bolts (EN 1995-1-1 table 7.1). Across, the braces, not the post base, keep it upright.
- **Forces at the same time**, their shares added per situation: at the top of the post uplift, moment and both forces sideways; at the post
  base the force along the post and the one sideways. An approval may allow another rule.
- **Checks**: rafter (also lifted, the underside not held), rafter in the frame, beam, post with buckling both ways, brace as an
  eccentric strut, its bolts, splitting at the bolts, nailing plates, angle brackets, rafter anchors, post base, pad pressure, the
  weight of pier and fill against uplift, the pier sideways in the ground (Broms), its bars.

- **Angle brackets**: only the nails count that stand far enough from the end and the edge of the post or beam and from each other, by
  the force on each nail (EN 1995-1-1 table 8.2, not pre-drilled; `cornerLeg`). The long leg stands on the post, its first nails 60 mm from the end.
  Sizes from product data, the places of the nails assumed.
- **Post base**: the capacity by post width is from memory, so the sizes are chosen to stay below 80 % of it (`canopy.target_base`); a warning gives the forces that the approval (ETA) of the shoe bought has to cover.
- **Ground**: the pier holds as a short pier in friction soil that is drained (sand, gravel, till, and ground that is not known). With high
  groundwater pier and fill weigh less. In clay, silt and peat and on rock there is no such check but an error: an engineer designs it. On
  ground that heaves or is not known the pads stand under the frost of the municipality, with a warning.

`tools/checks/carport.mjs` holds the calculations by hand, `carportfaults.mjs` what the reviews found.

**Speed**: every frame is solved once per set of sizes for unit loads and added up per situation (`kneeModel`), and a set that differs only in what
hardly changes a check that is far too high is left out. A run takes under 0.5 s for usual sizes, about 1.3 s for the worst found.

## Permit

A carport is a building (PBL 1 kap. 4 §) and a *komplementbyggnad*: the limits are those in `rules/building_types.yaml`. Boverket's page
[Bygglov för nybyggnad av komplementbyggnad](https://www.boverket.se/sv/PBL-kunskapsbanken/lov--byggande/anmalningsplikt/byggnader/nybyggnad/komplementbyggnad/)
(read 2026-12-31) names the carport as an example and gives the same limits. The area is worked out by SS 21054:2020: open area counts, and
whether an overhang counts depends on its horizontal depth and the height of its lowest point above the ground. The app takes the outside of
the roof boards, the safe side; the template is 29.98 m². Within 30 m of the middle of a railway track, or 4.5 m of the boundary, a permit is needed
unless the neighbour or the manager of the track agrees in writing (PBL 9 kap. 34–35 §§).
