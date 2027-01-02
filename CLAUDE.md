# Working agreements

A browser app that designs Swedish timber frame houses: floor plan in → slab, wall frames, roof, build-ups out →
drawings, cut lists, a priced shopping list and checks. See README.md and `docs/`: `plan.md` (goal, phases), `open-work.md` (what is missing or next), `known-limits.md` (left out on purpose),
`variants.md` (index of the docs per subject),
`shared.md` (what holds for all four apps), `architecture.md` (layers, tools), `provenance.md` (what was ported from Buildplans), `glossary.md`.

## Language

- Code, identifiers, comments, docs and commit messages: **English**.
- UI: the English text is the key, with Swedish and Dutch translations.
- Swedish trade terms stay Swedish where a buyer needs them in the store or with the builder (*råspont*,
  *ångspärr*, *takstol*). Put the English term next to them once; see `docs/glossary.md`.

## Technology (same approach as bvweerd/Buildplans and bvweerd/home_electrical_plans)

- Plain ES modules, **no build step, no framework**, GitHub Pages. Libraries via an import map.
- The whole pipeline (project → generators → checks → lists) runs **without the DOM**, so Node checks hundreds of
  generated buildings.
- Data lives in YAML in `catalog/` (materials, prices) and `rules/` (framing defaults, building types). Every price
  and every rule has a **source and a date**; unverified values are marked `verify: true`.
- A project is a JSON document: save, load and share it. Never lose user edits.
- Code ported from Buildplans keeps its behaviour; record it in `docs/provenance.md`. `npm run reference` must stay
  equal unless a difference is deliberate and documented there.

## Rules for the domain

1. **Swedish practice first**: Boverket's rules in force (BFS 2024:6 structure, 2024:8–12, 2026:9 energy; they replaced EKS and BBR), Eurocode 5, AMA Hus, Svenskt Trä. A rule from practice rather than a
   standard says so.
2. **Every suggestion can be changed.** The generators propose, the user decides; a pinned edit is never
   overwritten by a new run.
3. **Never silently "fix" the user's choice.** Reject with an error or adjust with a warning (`b.adjusted`),
   naming the rule; never move things back quietly.
4. **Only materials that can be bought.** Catalogue items only; a missing item is an error.
5. **The engineer and the municipality decide.** Outputs are a planning basis. Do not claim compliance; say
   "checked against rule X".
6. **Build like a builder**: every part supported and fixed, members within stock lengths (joints over a support),
   sheet and board joints on studs.

## Before every commit and before main

This computer has few cores and also does other work: locally only what the change touches, the full run on GitHub.

- **Before a commit**: `npm run types && npm run lint` and `npm run check -- "<part of the name of a check>"` for what changed; `npm run i18n` after a
  new text (it gets its Swedish and Dutch translation at once); `npm run offline` (it writes the preload links too) as the last step after
  any change in `app/`, `rules/` or `catalog/`: the list of files for use without internet;
  `npm run snapshot` after a change of the output;
  `npm run pages` after a change of a template, a price, a rule or their texts (the landing pages; `check` fails without it). A
  deliberate change of output gets its own snapshot commit (`npm run snapshot -- --update`).
- **Code review of every change**, before it goes into a pull request: `/code-review` over the whole diff of the branch, by a reviewer that
  did not write it. Fix what it finds, or write down why not; a fix of a real fault gets a check. Review again after larger fixes. A change
  without a review is not done, however green its tests are.
- **Before main**: a pull request; merge only when `check.yml` is green. It runs all of `check`, `types`, `snapshot`, `i18n`,
  `reference`, `ui:panel`, `detect`, `pins` and the app in Nextcloud. No direct pushes to main.
- **Pictures**: after changes to the drawings (`sheets`), the UI (`ui`) or what shows in 3D (`gallery`) also
  `gh workflow run review.yml --ref <branch>`; it must be green too. Fetch the pictures with `gh run download <run id> --dir <new folder>`
  and look at them; after a change in 3D copy the new ones to `gallery/`.
