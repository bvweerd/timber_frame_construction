# Open work

What is known to be missing or next, most important first. Phases 1–11 of [plan.md](plan.md) are done; this list
takes over from the "Not yet" notes there. Move an item to the plan or the docs of its area when it is done.

## 1. Load-bearing interior walls (*bärande innerväggar*)

Status (2026-12-20): an interior wall becomes load-bearing on its own when the floor of an upper storey needs it
(`generate/house/storey.js`), when a post of the ridge beam stands on it (`roof.js`) or when a post comes down from
the upper storey (`index.js`); an info message says so, and its headers and studs are then checked with the load.
The template "two storeys" has the load-bearing wall `i1`. With trusses (the default for one storey) interior walls
carry nothing: the trusses span from eaves wall to eaves wall (up to 15 m).

Missing:

1. **Choose it yourself.** No "load-bearing" choice in the plan editor or the walls table (only `loadBearing` in the
   project JSON). Add a checkbox; a wall the user marks is pinned, a wall the generator makes load-bearing keeps its
   message.
2. **The foundation under it.** The slab on ground is only thickened at the edge (200 × 300). Under a load-bearing
   interior wall there is no thickened strip, under a post (ridge beam, upper storey) no thickened pad, and the
   compressive stress on the EPS (S100) and the concrete section are not checked. Swedish practice: a thickened
   strip in the slab under a load-bearing interior wall and a thickening under point loads, sized for the load
   (source to be found; `verify: true` until then). On a crawl space a load-bearing interior wall stands on the
   floor joists: it needs a beam line on piers under it. Draw the thickenings on a slab plan and count them in the
   shopping list. This changes the output of the storey and ridge-beam templates: its own snapshot commit.
3. **Trusses on an intermediate support** (*mellanstöd*) as a choice: the trusses are still designed by the truss
   maker; the app carries the support down. Today a span over the truss limit is only an error.

## 2. Roof on a ridge beam (storey and a half, no trusses)

Status (2026-12-20), the 1½ template (rafters on a limträ ridge beam, knee walls 1200): rafters 45 × 220 C24 c/c
600 from the knee wall to the ridge beam 140 × 315 GL30c (spans 3000 + 4200 + 2400, joints over the posts), posts in
the gables and in the interior walls j1 and j3, squash blocks in the floor, post studs below, down to the slab. At the
template's 2.0 kN/m² everything passes; at **sk 2.5 kN/m²** the post studs under the inner post fail: 4 × 45 × 95 in
the 95 interior walls j1 (upper) and i1 (ground), 45 kN, 104 % in compression perpendicular to the grain of the
bottom plate.

Missing:

1. **Size the post studs by calculation.** The pack under a post is fixed at 4 studs (`ceil(post depth / 45)`); it
   should grow with the load like the headers: more studs, a wider bottom plate or a glulam post down to the slab,
   as a suggestion (a pinned choice stays and gets a message). Then the 1½ template passes at 2.5 kN/m² too.
2. **Roof framing plan (K-01) labelled.** Rafters, ridge beam and posts are drawn but carry no text: add the rafter
   section and spacing, the beam section, class, spans and joints, the post sections and positions. The note says
   "Trusses are designed and delivered by the truss maker" also for a ridge-beam roof: give it its own note.
3. **Section (A-03) labelled.** Name the ridge beam, the post line and the rafters in the cut. The ceiling note says
   "500 loose-fill mineral wool (trusses 45 × 145 c/c 1200)" for a roof with a sloping ceiling under the rafters:
   wrong, take the build-up of the roof that is there.
4. **Number the posts.** Every post is called "ridge post 1" (the strip number) in the messages and the stud
   labels; number them per position (post 1–4, or by the wall they stand on).

These change the output and the drawings: a snapshot commit of their own and a look at `npm run sheets`.

## 3. Self-built roof structures as strong as trusses

Status (2026-12-20): the roof is either trusses (*takstolar*, designed and delivered by the truss maker) or rafters
on a limträ ridge beam with posts down to the foundation (section 2). `plan.md` §5 already names "rafter pairs with
a tie"; it is not built. A truss is strong because it is a closed triangle (two top chords and a tie): the options
below close the triangle, or shorten the span, on site. Each becomes a choice under Roof structure, sized by
calculation, with its connections, drawings (roof framing plan, section, a detail of the joints) and a build step.

1. **Rafters with the floor as tie** (*sparrtak med bjälklaget som dragband*) – the usual self-build roof of a 1½
   house. The rafter foot is fixed to the end of a floor joist, which takes the thrust like a bottom chord; a collar
   tie (*hanbjälke*) at about 2.3–2.4 m carries the ceiling and shortens the rafter under unbalanced snow. No ridge
   beam and no posts: the plan below stays open and the interior walls carry no roof (it also removes the 104 % of
   section 2 and the post loads on the slab). To calculate: rafter and collar under balanced and unbalanced snow
   (EN 1991-1-3 5.3.3), the tension in the foot joint (rough order 10–20 kN per pair at 7.2 m and sk 2.5 – to be
   computed) and its fixing (bolts, nailed plywood gussets or a nail plate), the joist in tension and bending (no
   butt joint without a tension splice), the knee wall as a non-structural infill. With one storey the ceiling
   joists are the tie in the same way.
2. **Site-built trusses with plywood gussets** (*egenbyggda takstolar*) – the same W or attic truss as the
   factory's, with nailed and glued plywood gussets instead of nail plates; as strong when designed, more labour
   (a jig, many nails). Offered as a choice with the message that a structural engineer (*konstruktör*) designs or
   checks them, as the truss maker does for factory trusses; the app gives the geometry, the timber and the gusset
   plywood for the shopping list. Note that factory trusses are usually cheaper and faster in Sweden.
3. **Purlins** (*åsar*) – one or two per roof side, from gable to gable or on interior walls, shorten the rafter
   span. Like the ridge beam they need supports carried down to the foundation (section 1), so they do not remove
   posts; size them by calculation like the ridge beam (glulam or solid), with their joints over a support.
4. **I-joists as rafters** (*lättbalk*) – long spans and light to lift; a material for options 1 and 3 and for the
   ridge-beam roof, not a structure of its own. Needs I-joists in the catalogue with their design values (from the
   manufacturer's data, `verify: true` until checked) and the web stiffeners and hangers they need.

Advice for the 1½ template: option 1.

## 4. Structure and variants

- A smaller or overhanging upper storey, dormers, hip and valley roofs, a lean-to roof against an existing building.
- A beam in the intermediate floor instead of a wall; sound insulation by calculation.

## 5. Drawings

- A slab plan with the edge elements, thickenings and anchor bolts; junction details (base, eaves, window); a plot
  editor for the site plan.

## 6. Electrical points

- Points of an upper storey; horizontal conduit runs through studs.

## 7. Translations

- The messages of the checks, the catalogue names and the drawings are English in every language
  ([architecture.md](architecture.md#translations-phase-11)).
