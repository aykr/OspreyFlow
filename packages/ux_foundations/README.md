# UX foundations

Two shared libraries for every page of the product, so that if a pattern or a component is not liked it is changed **once**.
Created in stage 1 on 13 December 2026, on the owner's word; owned by the UX foundations builder (`handoff/uxf/`).

**Version 3.8.2** (the whole library's version; 21 December 2026; 3.8.1, 3.8.0, 3.7.3, 3.7.2, 3.7.1, 3.7.0, 3.6.0, 3.5.0, 3.4.0, 3.3.0, 3.2.0, 3.1.0, 3.0.0, 2.5.0, 2.4.0, 2.3.0, 2.2.0, 2.1.0, 2.0.0, 1.13.0, 1.12.0, 1.11.0, 1.10.0 and 1.9.0 the same day, 1.8.0 to 1.5.0 on seat 1's branches, 1.4.0, 1.3.0, 1.2.0 and 1.1.0 the same day, 1.0.0 on 18 December, ADR-160 decision 8). Every change to a contract or to what a part does is written
under a new version, in the same change: from 0.7.7, in its area's log (`CHANGELOG.<area>.md`, below) and not in `CHANGELOG.md`, which keeps the library's version and its history.

## Released per area

From 0.7.7 (ADR-160 decision 8, amended) each area's part of the library has its own version and its own change log, beside the library's.
`parts.json` places every component and pattern in one area, or in `shared`: a part that the pages of one area alone use is that area's;
a part used by pages of several areas, by the frame, or by none yet is `shared`. Nothing moves: the contracts and the packs stay where they are.

**The rule: a change to a part is logged in its area's file, under that area's new version** (major, minor and patch as in
`CHANGELOG.md`: a part removed, renamed or narrowed; added or widened; a drawing fixed). A part that changes area is a major entry in the
log it leaves and a minor entry in the one it joins, and its line in `parts.json` changes in the same change. `CHANGELOG.md` keeps
the whole library's version, the one on the first line of this file, and its history to 3.8.2.

| Area | Log | Parts | Version |
| --- | --- | --- | --- |
| `case-workspace` | `CHANGELOG.case-workspace.md` | 7 | 1.0.0 |
| `load-data` | `CHANGELOG.load-data.md` | 2 | 1.0.0 |
| `rules-and-alerts` | `CHANGELOG.rules-and-alerts.md` | 0 | 1.0.0 |
| `reports` | `CHANGELOG.reports.md` | 0 | 1.0.0 |
| `admin` | `CHANGELOG.admin.md` | 1 | 1.0.0 |
| `shell` | `CHANGELOG.shell.md` | 1 | 1.0.0 |
| `shared` | `CHANGELOG.shared.md` | 51 | 1.0.0 |

Each area started at 1.0.0 on 23 December 2026, at library 3.8.2 ("first released per area"; the history before it is in `CHANGELOG.md`).
`apps/pages/test/kit/library-version.test.ts` holds it: LV4 (every contract file is in `parts.json` once, under a valid area, and no
entry is stale), LV5 (each part is led in its own area's log and in no other; each log's versions only rise from 1.0.0; this table says
what the logs and `parts.json` say), LV6 (the rules, shown red on planted faults).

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
| `sendToDossier` (0.7.6 F7: what is sent, which dossier, the marking line; on the `dialog` atom, and the plain page's content with `plain`) | `patterns/sendToDossier.json`, drawn by `packages/themes/govuk/ui/sendToDossier.njk` | none yet (the Ask page's Cite and Send, the graph's Cite and its selection bar, R255) |
| `selectionBar` (0.7.6 F8: a count, actions, Clear; browser module `modules/selection-bar.ts`, which counts the pressed `toggleButton`s) | `patterns/selectionBar.json`, drawn by `packages/themes/govuk/ui/selectionBar.njk` | none yet (the Ask page's selected answers, the graph's selection bar, R255) |
| `jobProgress` (0.7.6 F11, D-048: a job's button with its state in words beside it; browser module `modules/job-progress.ts`; the status page with scripts off; `test/kit/job-progress.test.ts`) | `patterns/jobProgress.json`, drawn by `packages/themes/govuk/ui/jobProgress.njk` | none yet (Pipeline runs, Undo a run, report exports, Ask) |
| `searchAskBar` (S.8, D-112, UX-27: Search and Ask AI, one shared part, and the row's Hide; with `modules/search-ask-bar.ts` the row under the navigation is pinned as the page scrolls, Hide tucks it away until the reader scrolls back up; scripts off, the row is simply in the page) | `patterns/searchAskBar.json`, drawn by `ui/searchAskBar.njk` | The frame on every signed-in page, in the row under the navigation (3.0.0, v9): its Search (`views/frame-search.njk`), the row's Ask (`views/case-bar.njk`) and Hide (`views/context-bar.njk`); `test/kit/search-ask-bar.test.ts` SB1 to SB9 |
| `segmentedChoice` and `filtersPanel` (pattern 9) | `patterns/segmentedChoice.json`, `patterns/filtersPanel.json`, drawn by `ui/segmentedChoice.njk` and `ui/filtersPanel.njk` | Board Arrange, case map trail, watches audience, alert-queue filters, analyse steps, Admin operations and models (segmented); the dataset map's filter (panel). `segmented-choice.test.ts` SG1 fails on a short choice drawn as inline circles |
| `toolMenu` (the menu a canvas's toolbar opens from its own button: ADR-155; a `details` with scripts off, a button with `aria-expanded` and a menu with `modules/tool-menu.ts`) | `patterns/toolMenu.json`, drawn by `ui/toolMenu.njk` | none yet (the graph's Tools, the timeline dock's More, the case map's, the pipeline editor's: their owners swap them); `test/kit/tool-menu.test.ts` TM1 to TM10 |
| `searchAskBar` (S.8, D-112, UX-27: Search and Ask AI, one shared part, and the row's Hide; with `modules/search-ask-bar.ts` the row under the navigation is pinned as the page scrolls, Hide tucks it away until the reader scrolls back up; scripts off, the row is simply in the page. With it in 1.6.0, every canvas's wheel (UX-12a): a plain wheel scrolls the page, Ctrl or ⌘ and the wheel, or a pinch, zooms, with the prototype's hint, `modules/canvas-scroll-zoom.ts`) | `patterns/searchAskBar.json`, drawn by `ui/searchAskBar.njk` | The frame on every signed-in page, in the row under the navigation (3.0.0, v9): its Search (`views/frame-search.njk`), the row's Ask (`views/case-bar.njk`) and Hide (`views/context-bar.njk`); `test/kit/search-ask-bar.test.ts` SB1 to SB9 |
| `toolsPanel` (S.8, D-112: a canvas's tools in labelled groups, Word-style, one slim row under its button; a `details` with scripts off, a `toolbar` with arrow keys with `modules/tools-panel.ts`) | `patterns/toolsPanel.json`, drawn by `ui/toolsPanel.njk` | none yet (the live graph's toolbar row and its Tools menu, `tree-govuk/live-graph.njk`; the case map's, the board's, the pipeline editor's tools); `test/kit/tools-panel.test.ts` TP1 to TP8 |
| `resizableSidePanel` (S.8, D-112: a side column the reader narrows, hides and resizes by its edge, by keyboard too; open with no control when scripts are off; `modules/resizable-side-panel.ts`) | `patterns/resizableSidePanel.json`, drawn by `ui/resizableSidePanel.njk` | none yet (the live graph's side column, `tree-govuk/panel-frame.njk` with `modules/panel-frame.ts`; the case map's, `views/case-map.njk` `#sidecol` with `modules/map/map-side-column.ts`); `test/kit/resizable-side-panel.test.ts` RS1 to RS9 |
| `canvasFind` (S.8, D-112: find on a canvas; a GET search form with scripts off; with `modules/canvas-find.ts` opened from "Find on the graph", the matches said in words, stepped by keyboard, Esc closing it) | `patterns/canvasFind.json`, drawn by `ui/canvasFind.njk` | none yet (the live graph's canvas, `tree-govuk/live-graph.njk`, which has no find today; the case map's place search, `views/case-map.njk` `case-map-find`, a GET form in a fold); `test/kit/canvas-find.test.ts` CF1 to CF8 |
| `matchExplain` (S.8, D-112: the probable-match "why" view, from P.B's `MatchProvenance` only, never a record's value; no script) | `patterns/matchExplain.json`, drawn by `ui/matchExplain.njk` | none yet (no page reads P.B's `links/{link_id}/match` yet: the item's Provenance page, `views/item-provenance.njk`, and the live graph's Inspector, `modules/graph/liveInspector.ts`, for a probable-match link; the person page's records); `test/kit/match-explain.test.ts` ME1 to ME7 |
| `askPanel` (0.7.6 F6: one Ask conversation, its turns then the composer, in a named region) and its parts `askComposer` (the chips, each a `chipSelect`; the question; Ask; the recorded line), `askAnswer` (the sentences with their source numbers and the No source mark, the quiet line, Sources closed until opened, versions through `tabs`), `askTrace` (the marks, the steps, the drawing by stage drawn by the server as SVG with its text equivalent; names only as passed) and `askChecklist` (the safeguards on an answer, the shape F9 feeds); browser module `modules/ask-panel.ts` | `patterns/askPanel.json`, `askComposer.json`, `askAnswer.json`, `askTrace.json`, `askChecklist.json`, drawn by `ui/<name>.njk` | none yet (the Ask page, P1; the graph's side panel, 3b.1; Admin's Follow a question reads `askTrace` as counts, round 3); `test/kit/ask-*.test.ts` |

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
| `chipSelect` | `components/chipSelect.json` (browser module `modules/chip-select.ts`) | none yet (askComposer, F6) |
| `choose` | `components/choose.json` | `modules/`, `tree-govuk/studio/`, `views/`, `views/admin/` |
| `dateInput` | `components/dateInput.json` | `views/` |
| `details` | `components/details.json` | `tree-govuk/`, `tree-govuk/studio/`, `views/`, `views/admin/`, `views/studio/` |
| `dialog` | `components/dialog.json` (browser module `modules/dialog.ts`) | none yet (sendToDossier, Admin) |
| `emptyState` | `components/emptyState.json` | `tree-govuk/`, `views/` |
| `errorMessage` | `components/errorMessage.json` | `views/` |
| `errorSummary` | `components/errorSummary.json` | `tree-govuk/`, `tree-govuk/studio/`, `views/`, `views/admin/`, `views/boards/`, `views/studio/` |
| `fieldGroup` | `components/fieldGroup.json` | `views/admin/` |
| `fileUpload` | `components/fileUpload.json` | `views/`, `views/admin/`, `views/boards/` |
| `imageButton` | `components/imageButton.json` | `views/` |
| `inset` | `components/inset.json` | `views/`, `views/admin/`, `views/studio/` |
| `notification` | `components/notification.json` | `views/`, `views/admin/`, `views/boards/`, `views/studio/` |
| `pagination` | `components/pagination.json` | `views/` (the case list and the alert queue, D-202) |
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
| `toggleButton` | `components/toggleButton.json` (browser module `modules/toggle-button.ts`) | none yet (Revise, the selection bar) |
| `warning` | `components/warning.json` | `views/`, `views/admin/` |

## Where the rest still lives (until stage 2)

Stage 2 moves these under `ux_foundations/`, in one commit while nothing else is in flight, after the in-flight fixes merge.

- **Each look's drawings** of the components (and, for now, of the patterns): `packages/themes/<pack>/ui/<name>.njk` (today one pack,
  `packages/themes/govuk/`), with the frame `packages/themes/<pack>/frame.njk`.
- **The shared styling**: `packages/design/` (`tokens.css`, the page rules such as `panelFrame.css` and `graphPage.css`).
- The pack-neutral page templates and partials: `apps/pages/views/`. The path to the contract folders is `apps/pages/server/pack.ts`
  (`contractFolder()`, `patternContractFolder()`).
