# Open work

What is known to be missing or next, most important first. Phases 1–11 of [plan.md](plan.md) are done; this list
takes over from the "Not yet" notes there. Move an item to the plan or the docs of its area when it is done.

## 1. Self-built roof structures as strong as trusses

Status (2026-12-20): the roof is either trusses (*takstolar*, designed and delivered by the truss maker) or rafters
on a limträ ridge beam with posts down to the foundation ([variants.md](variants.md)). `plan.md` §5 already names "rafter pairs with
a tie"; it is not built. A truss is strong because it is a closed triangle (two top chords and a tie): the options
below close the triangle, or shorten the span, on site. Each becomes a choice under Roof structure, sized by
calculation, with its connections, drawings (roof framing plan, section, a detail of the joints) and a build step.

1. **Rafters with the floor as tie** (*sparrtak med bjälklaget som dragband*) – the usual self-build roof of a 1½
   house. The rafter foot is fixed to the end of a floor joist, which takes the thrust like a bottom chord; a collar
   tie (*hanbjälke*) at about 2.3–2.4 m carries the ceiling and shortens the rafter under unbalanced snow. No ridge
   beam and no posts: the plan below stays open and the interior walls carry no roof (it also removes the post loads on the walls
   and the slab). To calculate: rafter and collar under balanced and unbalanced snow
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
   span. Like the ridge beam they need supports carried down to the foundation (load-bearing walls,
   [variants.md](variants.md#load-bearing-interior-walls)), so they do not remove
   posts; size them by calculation like the ridge beam (glulam or solid), with their joints over a support.
4. **I-joists as rafters** (*lättbalk*) – long spans and light to lift; a material for options 1 and 3 and for the
   ridge-beam roof, not a structure of its own. Needs I-joists in the catalogue with their design values (from the
   manufacturer's data, `verify: true` until checked) and the web stiffeners and hangers they need.

Advice for the 1½ template: option 1.

## 2. Structure and variants

- A smaller or overhanging upper storey, dormers, hip and valley roofs, a lean-to roof against an existing building.
- A beam in the intermediate floor instead of a wall; sound insulation by calculation.
- A load-bearing wall along the joists of a crawl space (a doubled joist; today a warning); a reinforced ground
  beam or EPS S200 when the narrowest strip of the rules does not pass (today an error).

## 3. Drawings

- Junction details (base, eaves, window); a plot editor for the site plan; a section through a thickening of the
  slab.

## 4. Electrical points

- Points of an upper storey; horizontal conduit runs through studs.

## 5. Translations

- The messages of the checks, the catalogue names and the drawings are English in every language
  ([architecture.md](architecture.md#translations-phase-11)).
