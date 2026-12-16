# UX foundations

Two shared libraries for every page of the product, so that if a pattern or a component is not liked it is changed **once**.
Created in stage 1 on 13 December 2026, on the owner's word; owned by the UX foundations builder (`handoff/uxf/`).

## The three layers

| Layer | What it is | Where |
| --- | --- | --- |
| **Components** | The basic pieces: a button, a text field, a table. Each is defined by a contract file (`<name>.json`) and drawn once per look by `ui/<name>.njk` in the look's pack. | `components/` |
| **Patterns** | Product pieces used on several pages, built from components: the same piece on two pages is one pattern, drawn once. | `patterns/` |
| **Pages** | One screen of the walkthrough, written against patterns and components, with one owner. | `apps/pages/views/`, `apps/pages/modules/`, and the look's own tree |

## The rule

**A page draws only from `ux_foundations`. Nothing is invented in the page. A missing piece is asked for as a new pattern**, from the
UX foundations builder, who adds it here with its sample and its tests; the page then uses it. No builder changes a page it does not own.

## The contract format

A component or a pattern is one file, `<name>.json`: `params` (the parameters of a sample call) and `shows` (the words it must show for
that call). Every pack supplies `ui/<name>.njk` with a macro of the same name for each file, and no other.

- Components: `apps/pages/test/kit/pack.test.ts` (S1a present, S1b words, S1c accessible). The pack folder's contract in full:
  `components/README.md` (it also holds the frame's contract).
- Patterns: `apps/pages/test/kit/pattern.test.ts` (P1a to P1e; P1e proves the checks red). Format: `patterns/README.md`.

## Index

### Patterns

| Pattern | File | Pages that use it |
| --- | --- | --- |
| `loadDataFrame` (pattern 1: the dataset bar, the one row of numbered steps, and, under it, the step guide `loadDataGuide` with its optional *Do this step for me* form: sol 017, reviewed by uxf 018; its branches are covered by `apps/pages/test/govuk/step-guide.test.ts` (`done`: SG4, and `build-pipeline.test.ts` BP6; `link`: SG9; the action form: SG2, BP1; a value escaped in the form: SG10)) | `patterns/loadDataFrame.json`, drawn by `packages/themes/govuk/ui/loadDataFrame.njk` | Every Load data page: the 30 that extend `apps/pages/views/studio/frame.njk` (model, proposals, sources, connect, screening lists, dataset map, runs, held, promotions, drawn merge, external, publish, releases, review submitted, verify, provenance and the rest) and the Pipeline editor (`apps/pages/tree-govuk/pipelines.njk`) |
| `caseHeaderTabs` (pattern 3: the case's name and its tabs) | `patterns/caseHeaderTabs.json`, drawn by `packages/themes/govuk/ui/caseHeaderTabs.njk` | Every case page through the frame (`views/case-tabs.njk` is a thin wrapper), and the Reports pages and Connection strength (uxf 004) Case is marked current also when the page says it sits under Case: the frame's list (Case history, Ask and chat) or a page's own `caseHere: true` in its render (uxf 024; `test/govuk/case-tab-here.test.ts`). A case page names itself in "Where you are" with `whereHere` (uxf 022; `test/govuk/where-leaf.test.ts`). |
| `listTable` (pattern 4: a list with its state and row actions) | `patterns/listTable.json`, drawn by `packages/themes/govuk/ui/listTable.njk` | Submitted data (`tree-govuk/submitted.njk`); other list tables still draw their own markup, and take its look from `plain.css` (long ids break, headings are left-aligned) until swapped |
| `emptyState` (pattern 8: nothing here, and what to do next) | `components/emptyState.json`, drawn by `packages/themes/govuk/ui/emptyState.njk` | Every list page's empty text (28 places in 25 templates); `test/govuk/empty-state.test.ts` ES1 fails on a bare paragraph |
| `sideNav` (pattern 7: the section menu) | `components/sideNav.json`, drawn by `packages/themes/govuk/ui/sideNav.njk` | Load data, Rules and alerts, the Reports pages: one component, fed by `loadDataNav.ts`, `rulesAndAlertsNav.ts`, `reportsNav.ts`; `test/govuk/section-menu.test.ts` SM1 fails on a page's own side menu |
| `canvasFrame` (5) | `patterns/canvasFrame.json` | the live graph, the case map, the board, the report canvas, the pipeline canvas, the dataset map |
| `timelineDock` (6) | `patterns/timelineDock.json` | the live graph, the case map |
| `segmentedChoice` and `filtersPanel` (pattern 9) | `patterns/segmentedChoice.json`, `patterns/filtersPanel.json`, drawn by `ui/segmentedChoice.njk` and `ui/filtersPanel.njk` | Board Arrange, case map trail, watches audience, alert-queue filters, analyse steps, Admin operations and models (segmented); the dataset map's filter (panel). `segmented-choice.test.ts` SG1 fails on a short choice drawn as inline circles |

**Rule (pattern 2, one rule, built once):** a control a script hides with the `hidden` attribute is hidden, whatever display a class gives it
(`.govuk-template [hidden] { display: none !important; }` in `packages/themes/govuk/plain.css`). A scripts-off form or control that a scripted
replacement takes over is removed by the replacement's script, and the form still works with scripts off. Tested by
`apps/pages/test/govuk/load-data-frame.test.ts` (LF2, with LF4 showing the check red on a stylesheet that breaks it).

### Components

"Pages that use it" is the folders of `apps/pages/` whose templates or modules call the component (found by search on 13 December 2026,
a first index, not a per-page one): `views/` is the pack-neutral pages, `tree-govuk/` the GOV.UK tree, `modules/` the drawing modules.
The page owners refine it per page as pages start.

| Component | File | Used in |
| --- | --- | --- |
| `aiMark` | `components/aiMark.json` | `tree-govuk/`, `views/` |
| `backLink` | `components/backLink.json` | `views/`, `views/admin/`, `views/studio/` |
| `barSearch` | `components/barSearch.json` | `views/` |
| `breadcrumbs` | `components/breadcrumbs.json` | none yet |
| `button` | `components/button.json` | `modules/`, `modules/graph/`, `modules/map/`, `tree-govuk/`, `tree-govuk/studio/`, `views/`, `views/admin/`, `views/boards/`, `views/studio/` |
| `canvasZoom` | `components/canvasZoom.json` | `modules/`, `tree-govuk/`, `tree-govuk/studio/`, `views/`, `views/studio/` |
| `caption` | `components/caption.json` | `modules/graph/`, `views/admin/` |
| `checkboxes` | `components/checkboxes.json` | `tree-govuk/`, `views/`, `views/admin/`, `views/studio/` |
| `choose` | `components/choose.json` | `modules/`, `tree-govuk/studio/`, `views/`, `views/admin/` |
| `dateInput` | `components/dateInput.json` | `views/` |
| `details` | `components/details.json` | `tree-govuk/`, `tree-govuk/studio/`, `views/`, `views/admin/`, `views/studio/` |
| `emptyState` | `components/emptyState.json` | `tree-govuk/`, `views/` |
| `errorMessage` | `components/errorMessage.json` | `views/` |
| `errorSummary` | `components/errorSummary.json` | `tree-govuk/`, `tree-govuk/studio/`, `views/`, `views/admin/`, `views/boards/`, `views/studio/` |
| `fieldGroup` | `components/fieldGroup.json` | `views/admin/` |
| `fileUpload` | `components/fileUpload.json` | `views/`, `views/admin/`, `views/boards/` |
| `imageButton` | `components/imageButton.json` | `views/` |
| `inset` | `components/inset.json` | `views/`, `views/admin/`, `views/studio/` |
| `notification` | `components/notification.json` | `views/`, `views/admin/`, `views/boards/`, `views/studio/` |
| `pagination` | `components/pagination.json` | none yet |
| `panel` | `components/panel.json` | none yet |
| `passwordField` | `components/passwordField.json` | `views/admin/` |
| `problem` | `components/problem.json` | `tree-govuk/`, `views/`, `views/admin/`, `views/studio/` |
| `radioCards` | `components/radioCards.json` | `views/` |
| `radios` | `components/radios.json` | `tree-govuk/`, `tree-govuk/studio/`, `views/`, `views/admin/`, `views/boards/`, `views/studio/` |
| `select` | `components/select.json` | `modules/`, `modules/graph/`, `modules/matrix/`, `tree-govuk/`, `views/`, `views/admin/`, `views/boards/`, `views/studio/` |
| `sideNav` | `components/sideNav.json` | `modules/`, `tree-govuk/`, `views/`, `views/studio/` |
| `summaryList` | `components/summaryList.json` | `tree-govuk/studio/`, `views/`, `views/admin/` |
| `table` | `components/table.json` | `tree-govuk/`, `tree-govuk/studio/`, `views/`, `views/admin/`, `views/boards/`, `views/studio/` |
| `tabs` | `components/tabs.json` | `tree-govuk/studio/` |
| `tag` | `components/tag.json` | `views/`, `views/admin/`, `views/boards/` |
| `textField` | `components/textField.json` | `tree-govuk/`, `tree-govuk/studio/`, `views/`, `views/admin/`, `views/boards/`, `views/studio/` |
| `textarea` | `components/textarea.json` | `tree-govuk/`, `views/`, `views/admin/`, `views/boards/`, `views/studio/` |
| `tiles` | `components/tiles.json` | `views/` |
| `warning` | `components/warning.json` | `views/`, `views/admin/` |

## Where the rest still lives (until stage 2)

Stage 2 moves these under `ux_foundations/`, in one commit while nothing else is in flight, after the in-flight fixes merge.

- **Each look's drawings** of the components (and, for now, of the patterns): `packages/themes/<pack>/ui/<name>.njk` (today one pack,
  `packages/themes/govuk/`), with the frame `packages/themes/<pack>/frame.njk`.
- **The shared styling**: `packages/design/` (`tokens.css`, the page rules such as `panelFrame.css` and `graphPage.css`).
- The pack-neutral page templates and partials: `apps/pages/views/`. The path to the contract folders is `apps/pages/server/pack.ts`
  (`contractFolder()`, `patternContractFolder()`).
