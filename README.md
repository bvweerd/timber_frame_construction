# Timber Frame Construction

Online design tool for **timber frame buildings** (*träregelstomme*) following Swedish rules and practice: draw or
import a floor plan → the app suggests framing, joists and rafters → wall drawings, cut list, priced shopping list,
build sequence and checks of strength, stability, insulation and moisture.

Built on the approach and code of [Buildplans](https://github.com/bvweerd/Buildplans) (parametric timber model,
cutting plan, drawings, instructions) and [home_electrical_plans](https://github.com/bvweerd/home_electrical_plans)
(floor plan editor, import, suggestions you can change).

> **Status:** phase 2 done – a house from a floor plan: slab on ground, exterior walls with several framed layers
> (service cavity, double framing), interior walls, headers sized by calculation (solid or limträ), sheets,
> insulation and a priced shopping list; the [reference house](docs/reference-house.md) is the default template.
> Phase 3 done: draw the plan in the editor, import a plan image or PDF, or a home_electrical_plans project, and
> export the plan back to it. Phase 4 done: the roof on trusses (ordered by span from the truss maker) or on rafters and
> a limträ ridge beam sized by calculation, with covering, gables, ceiling and attic insulation. Phase 5 done: framing
> mode – remove, move or add studs, add noggins, pin a header section; pins survive every new run. Phase 6 done: wind per
> municipality, stud buckling, racking, sliding and uplift, and a printable calculation report. Phase 7 done: U-values with the real timber
> fraction, thermal bridges, Um and the primary energy number of BBR 9:2 by the monthly method, moisture checks.
> Phase 8 done: the A3 drawing set – plan, elevations, section, site plan, roof framing, build-ups, wall drawings,
> build sequence – printable as PDF at true scale, and the plan as DXF. Phase 9 done: variants – crawl space,
> attefallshus, garage, extension, two storeys and a storey and a half with an intermediate floor and a stairs opening
> by calculation ([docs/variants.md](docs/variants.md)). Phase 10 done: the points of a home_electrical_plans project come in on their walls
> and go back unchanged; their boxes are checked against the framing and their conduits get holes in the wall drawings
> ([docs/electrical.md](docs/electrical.md)). Phase 11 done: the UI in English, Swedish and Dutch, room names read by OCR on
> import, and a [landing page](index.html) with a gallery of the templates. See [docs/plan.md](docs/plan.md).

## Running locally

```bash
python3 -m http.server 8000
```

Run it in the repo root, then open <http://localhost:8000/> (the landing page) or <http://localhost:8000/app/>.
Add `?lang=sv` or `?lang=nl` for Swedish or Dutch, `?template=garage` (or another template) to start from one.

## Checks

```bash
npm install
npm run check        # default + 300 random projects, then the layers
npm run snapshot     # outputs unchanged
npm run reference    # equal to Buildplans' tuinhuis (needs ../Buildplans)
npm run ui           # browser smoke test (also in sv and nl, the OCR import and the landing page)
npm run i18n         # translations complete
npm run gallery      # the pictures of the landing page
```

## Documentation

- [CLAUDE.md](CLAUDE.md): working agreements
- [docs/plan.md](docs/plan.md): goal, outputs, data model, phases
- [docs/open-work.md](docs/open-work.md): what is missing or next
- [docs/architecture.md](docs/architecture.md): layers, data flow, tools
- [docs/provenance.md](docs/provenance.md): what was ported from Buildplans
- [docs/glossary.md](docs/glossary.md): English, Swedish and Dutch terms

## License

© 2026 bvweerd – all rights reserved; personal, non-commercial use of the published app allowed. See [LICENSE](LICENSE).

> A planning tool, not an approved structural design: the structural engineer and the municipality decide.
