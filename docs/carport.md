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
| `building.cars` | checks the free width, 2.5 m for each car; changes nothing |
| `building.roof` | pitch, overhang, covering |
| `building.foundation` | `ground`, `depth` of the piers; empty: the shallowest that holds |

## Construction

Pads and piers ø200 with a cast-in post base, posts, a beam in one piece on each row, rafters on bevelled seat blocks with two anchors
and a screw from above. A rafter lies over every post, flush with its face, so a knee brace (*snedsträva*) can be bolted on the side of
both; where one is too little there is a second rafter and brace on the other face. Along the row the braces stand on the outer face, one
in every bay.

## Calculation

`sizing.js` tries the rafters first, then posts, beams, braces and the number of posts from cheap to dear, and takes the first set that
passes everything. When none does it draws the nearest one with an error that names the check; when no rafter spans the width there is
only the error.

- **Wind on the open roof** (SS-EN 1991-1-4 7.3): net coefficients down and up (the lowest of φ = 0 and 1, so a van under the roof is
  counted), zones A, B, C per rafter, the resultant at d/4 for the rows of posts.
- **Wind sideways**: the slope of the roof, the roof edge, the beams, the posts and friction, both ways along both axes, with the lean of the posts.
- **Snow** from the site, the dead load from the covering. Five situations by SS-EN 1990 6.10a/b, and 0.9 G with the wind lifting.
- **Frames** (`kneeFrame`): plane frames, posts hinged at the foot, along each row and across at every post; the braces give way with the
  slip of their bolts (EN 1995-1-1 table 7.1). Across, the braces, not the post base, keep it upright.
- **Checks**: rafter (also lifted, the underside not held), rafter in the frame, beam, post with buckling both ways, brace as an
  eccentric strut, its bolts, splitting at the bolts, nailing plates, rafter anchors, post base (down, up, sideways), pad pressure, the
  weight of pier and fill against uplift, the pier sideways in the ground (Broms), its bars.

`tools/checks/carport.mjs` holds the calculations by hand.

## Permit

A carport is a building (PBL 1 kap. 4 §) and counts as a *komplementbyggnad*: the limits are those in `rules/building_types.yaml`. The
area is taken to the outside of the roof boards, the safe side; municipalities differ on a narrow overhang. The template is 29.98 m². On
2026-12-31 Boverket's pages could not be opened: only search summaries were read for the carport, none at the source.
