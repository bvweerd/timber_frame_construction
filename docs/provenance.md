# Provenance of ported code and data

[Buildplans](https://github.com/bvweerd/Buildplans) had Dutch names until December 2026. Code and data from there
are **ported**: rewritten with English names, same behaviour. `npm run reference` proves the port: the framing,
floor, roof and cladding generated for the garden shed template equal those of Buildplans' garden house (`tuinhuis`) part for part
(name, section, length, position to 0.5 mm).

Ported from Buildplans at commit `81a40a9` (2026-12-18); the paths and names below are those of that commit:

| Here | Buildplans source | Notes |
|---|---|---|
| `app/js/core/geometry.js` | `configurator/js/kern/geo.js` | vectors, `binnen` → `inside`, `knip` → `clip`, `doordringing` → `penetration` |
| `app/js/core/catalog.js` | `configurator/js/kern/catalogus.js` | timber, screws, bolts; no sheets or finishes yet |
| `app/js/core/builder.js` | `configurator/js/kern/model.js` (Bouwer) | `blok` → `box`, `deel` → `part`, `schroef` → `screw`, `bout` → `bolt`, `beslag` → `hardware`, `artikel` → `item`, `bekleding` → `shape`, `buiging` → `bending`; `partAt` with a grid index (`onderdeelOp` in `bouwstenen/basis.js`) |
| `app/js/generate/layout.js` | `ontwerpen/tuinhuis.js` (`indeling`, `hoh`), `bouwstenen/verdeel.js` (`verdeelPlanken`) | openings come from the project instead of parameters |
| `app/js/generate/foundation.js` | `ontwerpen/tuinhuis.js` (`fundering`) | |
| `app/js/generate/walls.js` | `ontwerpen/tuinhuis.js` (`wand`, `wanden`), `bouwstenen/balk.js` (`kskr`) | **changed**: the header (solid or glulam) and the number of jack studs come from the calculation in `structure/members.js` instead of a span table (same result for the reference); screws through the floor move onto a board; short bottom plates keep their screws inside |
| `app/js/generate/summary.js` | `ontwerpen/tuinhuis.js` (sterkte) | **changed**: the header check of Buildplans (point load, `b.buiging`) is replaced by the Eurocode 5 calculation of every header; rafter and joist checks follow in phase 2 |
| `app/js/generate/roof.js` | `ontwerpen/tuinhuis.js` (`spanten`, `dak`), `bouwstenen/dak.js` | the eaves follow Buildplans `53d2481` (2026-12-26, `blocks/house/trusses.js`): rafter tails cut to the fascia, boarding over the fascia, eaves blocking with insect mesh |
| `app/js/generate/cladding.js` | `ontwerpen/tuinhuis.js` (`bekleed`, `gevelbekleding`) | **changed**: a gable tip with no framing behind it and inside the barge board band is left out (Buildplans left it unfixed; found by `npm run check`) |
| `app/js/analysis/lists.js` | `analyse/lijsten.js` | parts list, cutting plan, fixings; no own stock, sheets or finishes yet |
| `app/js/analysis/checks.js` | `analyse/controle.js` (rules 1–4, 7) | overlap, fixings in timber, every part fixed, catalogue |
| `catalog/*.yaml` | `catalogus/virke_se.yaml`, `catalogus/bevestiging_se.yaml` | keys in English; only what the generators use; units (windows, doors) new |
| `rules/framing.yaml` | numbers in `ontwerpen/tuinhuis.js` | now data with source and `verify` |

From [home_electrical_plans](https://github.com/bvweerd/home_electrical_plans) at commit `33aac30` (2026-12-18): the
approach (project JSON with `origin`/`pinned`, rules as YAML, layer tool, vendored `app/vendor/js-yaml.mjs`) and:

| Here | home_electrical_plans source | Notes |
|---|---|---|
| `app/js/import/detect.js` | `app/js/import/detect.js` | same behaviour; `detectPlan` split into `extendEnds` and `classify` (functions ≤ 150 lines); `clearText` (large lettering out of the drawing) taken over from home_electrical_plans `app/js/import/detect.js` on 2026-12-23, unchanged |
| `app/js/import/rooms.js` | `app/js/import/rooms.js` | unchanged (`roomAt`) |
| `app/js/import/geom2d.js` | `app/js/core/geom.js` | only the helpers the import and editor use |
| `app/js/ui/importer.js` | `app/js/ui/importer.js` | `fileToCanvas`, `canvasToDataUrl`, `ocrLabels` (Tesseract, swe + eng); **changed**: calibration by the outside width; the words name the rooms by `nameRooms` in `import/rooms.js` (reading order, areas and sizes left out) instead of the room-type dictionary; Tesseract reads sparse text (page segmentation 11) from a copy of the plan without the walls |
| `app/js/core/planedit.js` | `app/js/ui/edit.js` | `jointAt`, `moveWall` (corners and T-junctions follow), openings keep their place; **changed**: mm with `[x, y]` points, and a dragged corner keeps the plan orthogonal |
| `app/js/ui/planeditor.js` | `app/js/ui/canvas.js` (modes) | rewritten as a small SVG editor: select/drag, exterior and interior walls, door, window, room |
| `app/js/ui/i18n.js` | `app/js/ui/i18n.js` | unchanged: `t(text, vars)` with the English text as key, `translateDom` for `data-t`, `data-t-title`, `data-t-placeholder` |
| `tools/i18n.mjs` | `tools/i18n.mjs` | same checks (missing, unused, lost `{placeholders}`); **changed**: the keys also come from the part and member names of the generated templates and the names in `rules/` |
| `tools/detect.mjs` | `tools/detect-check.mjs` | the drawing of test plans; **changed**: our generated houses, no pngjs (RGBA in memory), the house is generated from the result |

`app/js/import/electrical.js` (the floor format ⇄ house project) is new: the electrical app draws walls as centre
lines with a thickness in metres (y down), this app keeps the outside of the framing in mm (y up).

`app/js/ui/host.js`, `cloud.js`, `cloudsync.js` and `cloudmenu.js` (Nextcloud) are the same files as in home_electrical_plans; change both.

When a ported module changes in Buildplans, port the change here and update this table.

Deliberate difference (2026-12-22): the shopping list of the shed also has the anchor nails of its angle brackets and the
frame screws of its windows and doors (`generate/fixings.js`); its framing is unchanged. Since 2026-12-31 also the wind (`generate/shedwind.js`):
steel straps behind the cladding and on the top plates, uplift straps and concrete pads under the piers. They are shapes and items, not parts, so the framing stays equal to Buildplans'.
