# Architecture

Plain ES modules, no build step, no framework; static files on GitHub Pages. Libraries through an import map:
three.js from jsDelivr, js-yaml vendored in `app/vendor/`.

## Data flow

```
project JSON ──generate(project, cat, rules)──▶ builder (parts, shapes, fixings, items, messages)
             ──check──▶ messages      ──lists──▶ parts list, cutting plan, shopping list, costs
                                                   │
                         output/*  ◀───────────────┘  3D, wall drawings, tables
```

- The **project** (`core/project.js`) is what the user edits: building, openings, settings, pins. It is saved,
  loaded and shared as JSON; `normalise` brings an old or partial document to the current version.
- The **generators** (`generate/`) derive everything else. Each step takes the shared context `c` and returns what
  later steps need (`layout → foundation → walls → rafters → roofing → cladding → units → summary`). Every part
  carries `origin: 'rule:<id>'` and, where it will be pinnable, a stable `element` id (phase 5).
- **Checks** never change the model; messages carry a `code` (`check.*`, `material.*`, `opening.*`, `strength.*`,
  `type.*`, `adjusted`). A generator never silently changes the user's choice: it rejects with an error or adjusts
  with a warning.
- `analysis/index.js` `run()` is the whole pipeline; it runs without the DOM, so the Node tools use it directly.

## Layers

| Layer | Folder | Does | May import |
|---|---|---|---|
| core | `app/js/core/` | geometry, catalogue, builder, project model | – |
| structure | `app/js/structure/` | loads (snow, combinations), Eurocode 5 member checks, member sizing – pure functions | core |
| import | `app/js/import/` | (phase 3) image/PDF, home_electrical_plans | core, structure |
| generate | `app/js/generate/` | the generators; they size members with `structure/` while they build | core, structure |
| analysis | `app/js/analysis/` | checks, lists, the pipeline | core, structure, generate |
| output | `app/js/output/` | 3D viewer (DOM), wall drawings and tables as strings | all lower |
| ui | `app/js/ui/` | the page | everything |

`import` and `generate` must not import each other. `npm run layers` enforces the table, rejects cycles and
functions over 150 lines.

## Tools

| Command | What |
|---|---|
| `npm run check` | default project (no errors or warnings) + 300 random projects: no exception, no technical error (`check.*`, `material.*`, `generate.*`), save → load unchanged, deterministic; then `layers` |
| `npm run snapshot` | summaries of four example projects against `tools/snapshots/` (`-- --update` for a deliberate change, own commit) |
| `npm run reference` | the friggebod equals Buildplans' `tuinhuis` part for part (needs a Buildplans checkout, `BUILDPLANS=` or `../Buildplans`) |
| `npm run layers` | layer direction, cycles, function length |
| `npm run ui` | Playwright: open the app, change settings, all tabs filled, no console errors; screenshots in `tools/out/` |
| `node tools/one.mjs [project.json]` | run one project and print messages, counts and costs |
