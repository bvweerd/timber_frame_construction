# Timber Frame Construction

Online design tool for **timber frame buildings** (*träregelstomme*) following Swedish rules and practice: draw or
import a floor plan → the app suggests framing, joists and rafters → wall drawings, cut list, priced shopping list,
build sequence and checks of strength, stability, insulation and moisture.

Built on the approach and code of [Buildplans](https://github.com/bvweerd/Buildplans) (parametric timber model,
cutting plan, drawings, instructions) and [home_electrical_plans](https://github.com/bvweerd/home_electrical_plans)
(floor plan editor, import, suggestions you can change).

**What it does** (phases 1–11 of [docs/plan.md](docs/plan.md) done; next: [docs/open-work.md](docs/open-work.md)):

- **Plan**: draw it in the editor, or import an image, a PDF or a home_electrical_plans project; one or two storeys.
- **Structure**, every load-bearing member by calculation (BFS 2024:6/Eurocode 5): slab on ground, crawl space or unheated basement; wall
  frames with a service cavity or double framing; headers of solid timber or limträ; load-bearing interior walls;
  an intermediate floor; gable, mono-pitch and hip roofs on trusses, rafters
  on a ridge beam with purlins, rafters with the floor as tie or site-built trusses, with dormers; a storage loft; an overhanging or
  smaller upper storey; a wood stove; sewage, water, heating and ventilation; wind, racking, anchors.
- **Stairs**: built on site – housed treads in limträ stringers or cut stringers on stud walls, straight, with
  a landing or with winding treads – or bought.
- **Groundwork**: excavation, drain, reinforcement and frost insulation for self-builders, with plans and details.
- **Floor heating** in the slab or on a timber floor: loops per room, spacing, flows and the water temperature.
- **Physics**: U-values with the real timber fraction, thermal bridges, energy by BFS 2026:9 (or the former BBR), moisture.
- **Out**: 3D, the A3 drawing set (plan, elevations, section, site plan, framing plans, build-ups, wall drawings,
  stair, build sequence) as PDF at true scale, DXF, the 3D model as IFC4 for the structural engineer, cut list and cutting plan, a priced shopping list, a calculation
  report; electrical points checked against the framing ([docs/electrical.md](docs/electrical.md)).
- **See it on your plot** through the camera of a phone: in true size, or as a model on the table, whole or only the frame.
- **Walk through it** in 3D at eye height: keys and mouse, or two thumbs on a phone; up the stairs, with or without furniture.
- **Buy**: your own supplier prices beside the catalogue, boards you already have in the cutting plan, and the lists as CSV.
- **Decide**: variants side by side (size, cost, energy, climate impact of the materials, errors), a *Solve* button at an error the app knows a change for, and a
  budget of the whole project with your own amounts beside the calculated shell.
- **Building site**: on the phone, tick off what is ordered, delivered, sawn and built; when the design changes after that, the
  app says what is different from what you ticked.
- **Also**: a garage, a carport, a shed, a guest house or an extension; a basement and a sloping plot; a sauna as a room in the house.
- **Without internet**: after the first visit the app opens offline, and a phone or computer can install it as an app.
- **Edit** everything: pinned studs, noggins and sections survive every run. UI in English, Swedish and Dutch;
  templates on the [landing page](index.html) ([docs/variants.md](docs/variants.md)).

## Running locally

```bash
python3 -m http.server 8000
```

Run it in the repo root, then open <http://localhost:8000/> (the landing page) or <http://localhost:8000/app/>.
Add `?lang=sv` or `?lang=nl` for Swedish or Dutch, `?template=garage` (or another template) to start from one.
The service worker (use without internet) stays off on localhost, unless you add `?offline=1`.

## Checks

```bash
npm install
npm run check        # default + 300 random projects, then the layers
npm run snapshot     # outputs unchanged
npm run reference    # equal to Buildplans' garden house (needs ../Buildplans)
npm run ui:panel     # select and edit objects as a user: languages, phone, accessibility (in CI)
npm run ui           # browser smoke test (also in sv and nl, the OCR import and the landing page)
npm run ui:offline   # the app without internet, and how a new version arrives (in CI)
npm run offline      # writes the list of files for use without internet: after any change in app/, rules/ or catalog/
npm run i18n         # translations complete
npm run gallery      # the pictures of the landing page
npm run pages        # the landing pages in three languages, for search engines (index.html, en/, nl/, sv/, sitemap.xml)
npm run nextcloud    # packs the Nextcloud app; npm run ui:nextcloud tests it in a real Nextcloud (needs PHP 8.3)
```

## Documentation

- [CLAUDE.md](CLAUDE.md): working agreements
- [docs/plan.md](docs/plan.md): goal, outputs, rules, data model, phases, decisions
- [docs/variants.md](docs/variants.md): the templates; per subject [carport](docs/carport.md), [storeys](docs/storeys.md), [roofs](docs/roofs.md), [rooms](docs/rooms.md),
  [foundation](docs/foundation.md), [services](docs/services.md), [exterior and permit](docs/exterior.md)
- [docs/reference-house.md](docs/reference-house.md), [docs/electrical.md](docs/electrical.md)
- [docs/nextcloud.md](docs/nextcloud.md): the app in your own Nextcloud, with every variant as a file
- [docs/open-work.md](docs/open-work.md): what is missing or next; [docs/known-limits.md](docs/known-limits.md): what is left out on purpose
- [docs/structural-review.md](docs/structural-review.md): the review of the calculations, finding by finding
- [docs/architecture.md](docs/architecture.md): layers, data flow, tools
- [docs/provenance.md](docs/provenance.md): what was ported from Buildplans
- [docs/glossary.md](docs/glossary.md): English, Swedish and Dutch terms

## License

© 2026 bvweerd – all rights reserved; personal, non-commercial use of the published app allowed. See [LICENSE](LICENSE).

> A planning tool, not an approved structural design: the structural engineer and the municipality decide.
