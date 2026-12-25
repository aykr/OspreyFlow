# UX foundations: change log

**From 0.7.7 (ADR-160 decision 8, amended) the library is released per area.** This file keeps the whole library's version (the first
heading below) and its history to 3.8.2; from this change, each part's changes are written in its area's log,
`CHANGELOG.<area>.md` (`case-workspace`, `load-data`, `rules-and-alerts`, `reports`, `admin`, `shell` and `shared`), under that area's own
version, and the place of every part is `parts.json`. The rules below are the same in each log. Changing the log scheme changed no
contract and no drawing, so it has no version entry here (no part changed: rule 'major, minor, patch' below has nothing to record).
A new heading is added here only when the library as a whole needs one.

The library's version is the first heading below (ADR-160 decision 8; 0.7.6 item 9.4). From 1.0.0, every change to a contract file
(`components/<name>.json`, `patterns/<name>.json`: its `params` or its `shows`) or to what a part does is written here, under a new
version, in the same change:

- **major** (2.0.0): a part removed, renamed, or its contract narrowed (a parameter dropped or made required, a word no longer shown);
- **minor** (1.1.0): a part added, or its contract widened (a new optional parameter, a new word shown);
- **patch** (1.0.1): a drawing or behaviour fixed with its contract unchanged.

Each part is named in backticks the first time it appears. `apps/pages/test/kit/library-version.test.ts` (LV1 to LV3) holds that every
contract file is named here and that the versions only rise; LV4 to LV6 hold the same per area.

## 3.8.2 — 21 December 2026

- **`timelineDock`'s Speed is v9's drop-down, and the strip at v9's numbers (D-294, adviser hand-off 101 step 1; no contract file changed).**
  `ui/timelineDock.njk` gains `dockSpeed` (`id`, `name`, `label`, optional `selectId`): "Speed" beside a select of 0.5× to 8×, 1× chosen,
  marked `data-timeline-compact`; the graph's and the case map's docks call it, in place of their own five radios (D-294 departs from
  REQ-006 here). The GOV.UK pack's `pages.css` draws the strip to v9's `.oftl`: its controls 16px and 31px high in v9's light grey, the
  hint 15px secondary grey, the status 15px, the row's rule #b1b4b6, the fold's mark in line; `plain.css` keeps the head's count and dates
  on the line of "Timeline" beside what is shown.
- **`timelineDock`'s first state and its opener (D-296, adviser hand-off 101, added 06:39 and corrected 07:14; no contract file
  changed).** `open` is each page's own first state, as v9 draws it page by page: the graph's strip arrives folded to one line, the map's
  open with its chart, span and Zoom strip. The fold's body gets an id (`<id>-body`); with scripts on, `modules/timelineDock.ts` makes the
  title's word a real `button` "Timeline" (`.timeline-dock__opener`, drawn in the GOV.UK pack as v9's `.oftl-tw`) with `aria-expanded` and
  `aria-controls`, the fold's one tab stop; with scripts off the native summary turns it. A fold the person keeps for the tab wins.

## 3.8.1 — 21 December 2026

- **The dataset map's groups and run order to prototype v9.2 (no contract changed; hand-off 097, D-288).** `packages/design/primitives.css`:
  a map group is a bordered box whose title is its fold (`.dataset-map-group__fold`, a link with no script, the module's button with one,
  its mark first) and whose boxes hide when folded; the run order's Show switch and Find a pipeline (`.dataset-map-run__tools`,
  `.dataset-map-run__find`), the Needs you box (`.dataset-map-needs`), Jump to (`.dataset-map-run__jump`), a stage's fold link and its
  line (`.dataset-map-run__stage-link`, `.dataset-map-run__stage-line`) and the "writes … · after: …" line under a pipeline's name
  (`.dataset-map-run__writes`), all from the tokens.

## 3.8.0 — 20 December 2026

- **`dialog`: its opener's words as markup, and its look (hand-off 090 fix 1, p39's item picker).** Its contract widened by two optional
  parameters (minor): `opener.html`, its words as markup the caller escapes, so a visually hidden part of its name stays hidden (a
  palette's "Add" named for its kind), and `opener.classes`, its look in place of a secondary button's. `modules/dialog.ts` keeps the
  link's own words, markup and all, on the button that replaces it (it copied their text before; a plain-text opener draws as it did). The
  GOV.UK pack's `plain.css` draws the report canvas palette's counts and its small Adds (`.report-palette__count`, `.report-palette__add`,
  v9's `.pi .k` and `.pi button`) and v9's question on the page (`.report-chooser`).
- **`timelineDock`, open (hand-off 090, the owner's tracker review; v9's `.oftl-h` and `.oftl-shown`).** A drawing fixed, its contract
  unchanged (patch): with the dock open, its `shown` line sits on the head line at the right (the GOV.UK pack's `plain.css` lays the fold's
  summary and content into the dock's grid; folded, the line stays under the head, as v9 wraps it). The graph's and the map's docks draw
  the chosen dates bold and one Clear (the graph's row of controls no longer draws a second; its status is for a screen reader alone).
- **The GOV.UK pack (no contract changed; hand-off 090).** `pages.css`: the column holding the Analyse panel white, the panel's note in
  secondary grey, From and To bold over full-width selects (v9's `graph.html`). `plain.css` and `packages/design/caseMap.css`: the case map's
  line above it a band over the map and the side column with a 2px ink rule, the side column against the map with a 2px ink rule between,
  and the timeline at the map's foot (v9's `map.html`).
- **The table pattern's column widths and the `resizableSidePanel` part's width, each through one named helper (no contract changed;
  hand-off 095).** `apps/pages/modules/list-table-columns.ts` writes its widths only through `setColumnWidths` and
  `apps/pages/modules/resizable-side-panel.ts` its `--app-side-panel-width` only through `setSidePanelWidth`, both now listed in the pattern
  note (`packages/glass-shared/src/PATTERNS.md`) and held by `layout/setFrameSize.test.ts`. What is written, and when, is as before.

## 3.7.3 — 20 December 2026

- **The GOV.UK pack's `plain.css` (no contract changed; hand-off 088 item 3, the Reports frame to v9).** Over every Reports tab, the frame's
  head (`.app-reports-head`: the case's name as the `caption` part, the h1 "Reports" and Create a new report in `.app-title-row`) stands 20px
  over the `sideNav` part's sub-tabs, and the sub-tabs 16px over the tab's own h2, as v9's `reports.html`.
- **The GOV.UK pack's `plain.css` (no contract changed; hand-off 090, the owner's review of p41).** Data feeds' pipeline names
  (`.app-data-feeds` row headers) in the row's normal weight, and its state tags on one line, as v9 draws them.

## 3.7.2 — 20 December 2026

- **The GOV.UK pack's `plain.css` (no contract changed; hand-off 086 p42, Reports › Published to v9).** A row's quiet second line in a
  `listTable` or `listTableFrame` table (`.app-row-meta`: GOV.UK's secondary text, 16px, never bold, as v9's `small muted`), and
  Published's row headers (`.app-published-list`) in the row's normal weight, as v9 draws them.

## 3.7.1 — 20 December 2026

- The dataset map to draft v9.1 (hand-off 080, the owner's D-263): the GOV.UK pack draws v9.1's own colours over the map's layout
  (`packages/themes/govuk/pages.css`: muted text #505a5f, borders #b1b4b6, the chosen row's pale blue #e8f1f8, the faded line #d9dadb, and a
  group's `details` summary as v9.1's grey heading bar). No contract changes: the page uses the existing `details`, `tag`, `listTableFrame`
  and `canvasFrame` parts.

## 3.7.0 — 20 December 2026

- **`timelineDock`: a `shown` line (073; v9's `.oftl-shown`).** Its contract widened by one optional parameter (minor): `shown`, markup
  drawn as its own line beside the fold (`.timeline-dock__shown-line`, `data-dock-shown`), seen folded and open: what is shown and, when
  something is chosen, Clear. The graph's and the map's docks pass it; what is shown has left their summaries, so no link sits inside a
  `summary`. Both docks are now closed by default (073, the owner's word, reversing D-046 on those pages), and the map's folded line has the
  graph's sparkline.
- **`timelineDock`, the graph's folded line (UX09c; v9's `.oftl-h`).** A drawing fixed, its contract unchanged (patch): under the graph,
  the line reads Timeline in bold at 17px, the count and range in secondary grey, and, folded, the sparkline a 200 by 20 line in link
  blue, 1.5px (v9's `.oftl-mini`). The map's dock is unchanged.

## 3.6.0 — 20 December 2026

- The Domain model page (izi 074, p44): the GOV.UK pack draws v9's one-line adds (`.studio-model-add-line`) and "Built on" as a row of tick boxes (`.studio-model-built-on`); the page grid is three columns. No contract changes: the page uses the existing `details`, `checkboxes`, `select` (its `filter` drop-down) and `button` (`html`) parts.

- **`listTable` and `listTableFrame`, a drawing fixed (izi 071 p45).** The column resize grip on the last column's right edge is no longer
  drawn at rest (it edged every table with a stray border); it shows again on hover and focus. The contract is unchanged.
- **The GOV.UK pack's `plain.css` (patch; no contract changed).** The dataset map's canvas box is no longer held to 80% of the window
  (`[data-canvas-scroll]`'s `max-height`): outside full screen it grows with the drawing and scrolls only sideways, so the map is shown whole
  and the text under it no longer runs under the drawing (adviser hand-off 071 item 4 (a); the owner's D-255). Every other canvas keeps the
  rule; full screen is unchanged.

## 3.5.0 — 20 December 2026

Adjustable column widths in the table pattern (adviser hand-off 059; the owner's word, D-239), built once so every table on the
pattern has them. A minor change: `listTable`'s contract widened by one optional parameter.

- **`listTable` and `listTableFrame`.** A new optional parameter, `columns` { keep, min, resize, reset } (`listTableFrame(label, columns)`
  takes the same): the frame carries `data-column-widths` with its words, and nothing more is drawn, so with scripts off the table keeps its
  own widths and nothing changes. `apps/pages/modules/list-table-columns.ts`, loaded on every page by the GOV.UK pack's frame, puts a
  resize handle on each column's header: a focusable `separator` named "Resize column <header>", its width in px between its minimum
  (`min`, 80 px if none) and 1200 px; ArrowRight widens and ArrowLeft narrows by 20 px, Home and End go to the limits, a pointer drags its
  edge. A table wider than its frame scrolls in the frame, never the page. "Reset column widths" (shown once a width is changed) gives the
  table its own widths back. The widths are kept in this browser under `ospreyflow.columns.<keep>`; with no `keep`, the page's name and a
  hash of the header words, so nothing of a row, the address or the person is stored. Nothing moves: no transition or animation.
  The table is the frame's own, or the one a page draws inside `listTableFrame` (by hand or with the `table` atom); a table with more
  than one header row or a spanning header, and an ARIA grid (the Matrix), are left as they are. A table drawn with the `table` atom
  outside the frame is not on the pattern and has no handles.
- The keyboard, drag and kept-store code is shared with `resizableSidePanel` (`apps/pages/modules/resize-sash.ts`); its behaviour is
  unchanged.

## 3.4.0 — 19 December 2026

The GOV.UK pack's frame made consistent across every page, as the frozen v9 prototype draws it (adviser hand-off 054; D-215). No part's
contract changed: drawings fixed, numbered by INT at merge.

- **Three column widths.** A page's body stands in one centred column picked once by the page's type (`apps/pages/server/frameColumn.ts`,
  every page of the layout tracker's list typed): narrow 840px (New case), standard 1040px (Home, Your cases, Account, Help, Admin and its
  sections, Case settings and history, a person), wide 1260px (a case's other pages that are not a canvas: search results, dossiers,
  documents, Reports, submitted data, Ask, Find paths and connections), or the window less the frame's gutters (the canvases, Load data and
  Rules and alerts, their menu at the page's edge). Below its width a column takes the window less the gutters (reflow at 320 unchanged).
  Your account's own centred 1040px, Home's 1040px at the left gutter and the Ask page's and the Ask safeguards guide's 960px measure are
  folded in (the Ask conversation keeps its 960px measure inside the wide column; the guide, Help's, runs the standard column).
- **No two-thirds measure.** A page's h1 and its intro run the column's width (the 640px hold on text in the default column, and on the
  search page's intro lines, is gone), so a long case-page title no longer wraps.
- **The context row.** One height inside a case and out (the Search at one y on every page); the Search box wide enough for its whole
  placeholder (250px; at 230px it was clipped); on a Rules and alerts page with a case chosen the crumb stops at the case, as inside a case
  of Analyse networks (hand-off 051). The signed-out Welcome is drawn in the signed-out frame, with no context row, as Sign-in help is.
- **The heading block.** The way back, the caption and the h1 start v9's 24px under the context row, or inside a case under the tab
  band, on every page (40px, 30px and 55px before); Case history and Dossiers draw the case's name as Case settings' caption.

## 3.3.0 — 19 December 2026

One part widened, for the frozen v9 prototype's Search results (adviser hand-off 052; D-151); no part removed and no contract narrowed,
so a minor version (numbered by INT at merge, D-215).

- `select` widened: `filter` (optional), a filter beside a list as v9 draws Search results' Where from: a drop-down however few its
  choices, its label bold (GOV.UK's small label), the select marked `data-filter-select`, which the kit's REQ-006 check
  (`apps/pages/test/kit/pageRules.ts`) lets through as it does a grid's cell and the marking drop-down. Without it a select draws exactly
  what it drew before, and a short select without it is still refused.
- A drawing fixed, no contract changed: the GOV.UK pack draws the search page's filters with no fold (v9), Where from as wide as the
  column, and, with a script (`apps/pages/modules/search-filters.ts`), the form's Filter out of sight while More filters is closed and
  Filter does not have the focus (Tab reaches and shows it; with scripts off it is always shown). `checkboxes`' `small` and `pagination`'s
  `showing` and `landmarkLabel` are used as they are.

## 3.2.0 — 19 December 2026

Two parts widened, for the frozen v9 prototype's search-first Home (adviser hand-off 045 item 3; D-151); no part removed and no contract
narrowed, so a minor version (numbered by INT at merge, D-215).

- `barSearch` widened: `place` may be `"page"`, the frame's search drawn large in a page under its heading (v9's Home): the box takes the
  row's width with 24px words, the green Search attached (with `joined`), and its `hint` shown under the row (`govuk-hint`), still the box's
  description. `views/frame-search.njk` draws it on Home alone (`homeSearch`), where the row under the navigation then draws no Search.
  Every other place draws exactly what it drew before.
- `tiles` widened: `columns: "quarters"`, four to a row as v9 draws Home's cards (two to a row below 64em, one on a phone; two tiles are
  two quarters, never stretched). Without it a grid draws exactly what it drew before.
- A drawing fixed, no contract changed: the GOV.UK pack spaces S.7's Help guides block (`views/help-guides.njk`) as v9 groups each guide:
  a gap above the block, each guide's "Guide · For …" line close above its own title, and a gap before the next guide (before, the line sat
  tight under the guide above and read as its). Seen in seat 1's before/after pictures for hand-off 048.
- A drawing fixed, no contract changed (adviser hand-off 051; the frozen v9 prototype's one context row): from GOV.UK's desktop width
  (769px) the GOV.UK pack draws the row under the navigation on one line. Its right group (the Search, Ask AI, Hide) keeps its width and
  never wraps; the breadcrumb gives way, its last crumb cut with an ellipsis, its whole words still in the page and in the crumb's `title`.
  Below 769px the row wraps as before, for reflow. `searchAskBar`'s optional `ask.guide` is kept as it is; the pages no longer pass it (the
  row draws no Ask safeguards guide, as v9's does not).

## 3.1.0 — 19 December 2026

Two parts widened, and one behaviour, for sending whole Ask answers to a dossier (D-206, hand-off 044); no part removed and no contract
narrowed.

- `toggleButton` widened: `form` (optional), the id of the form the toggle is sent with when it is not inside it (the native `form`
  attribute); `modules/toggle-button.ts` gives its hidden field the same form. Without it a toggle draws exactly what it drew before.
- `askAnswer` widened: `select.form` (optional), passed to its `toggleButton`; and `actions.citeDialog` (optional), the id of a `dialog`
  the page draws, which *Cite in a dossier* opens with scripts on (`data-dialog-opener`; drawn as the quiet line's buttons are), its address
  staying the dialog's plain page. Without them it draws exactly what it drew before.
- `dialog`'s module keeps a page's own opener's `aria-label` on the button it puts in the link's place, so an opener named for a screen
  reader by what it is for ("Add the drawing of the answer to “…” to a dossier") keeps that name with scripts on.

## 3.0.0 — 19 December 2026

One part's contract narrowed, so a major version by this log's own rule: the frame's Search moves into the row under the navigation, as
the frozen v9 prototype draws it on every page (adviser hand-off 045, item 2; D-151; seat 5's tracker run 1, shared finding 1). No part
removed.

- `searchAskBar` narrowed: `search.link` and `search.here` are gone. They were R223's narrow-window plain "Search" link in the service
  navigation row and the box shown at every width only on its own page; the box now stands in the row under the navigation, where there is
  room for it at every width, so it is drawn at every width and no link stands in for it. The form's class is `app-search-ask__search`
  (it was `app-nav-search`). The frame draws it from `views/frame-search.njk` (it was `views/nav-search.njk`), in the row
  (`views/context-bar.njk`) after "Where you are" and About this case, and before Ask AI and the Ask safeguards guide. It stays a GET form
  that works with scripts off; it is no longer pinned with scripts off (R96 pinned the navigation row that held it): with the part's
  module the row is pinned under the navigation, and with scripts off it is simply in the page. Its sample passes `field.place: "row"`.
- `barSearch` widened (adviser hand-off 046, the owner: "bring this closer to the prototype"): `placeholder` (optional) draws words in
  the empty box, and `joined` (optional) draws v9's joined control, a wide box showing its placeholder with the green Search attached,
  its label for a screen reader alone. The frame's row passes both ("Search this case or the help" inside a case, whose search finds the
  help guides too; "Search your cases" outside one, whose search is of the cases' names alone). Without them it draws exactly what it drew
  before. This replaces, for the frame's box alone, the frame review's S1 (a label one can see) with v9's placeholder.
- The row's "Where you are:" is said to a screen reader alone, the breadcrumb on the left as v9 draws it.
- The frame (`frame.njk`, the components README's "The frame"): the service navigation holds the service's name, its phase's tag, the
  places and the account's two links, and no Search. The organisation bar is unchanged: its name and words are the deployment's own
  (`appearance.organisation`, `appearance.banner_text`), so "Preview organisation" and "Preview: synthetic data only" are drawn only on
  the deployment that sets them. `apps/pages/test/govuk/frame-v9.test.ts` (V1 to V6) holds the frame as v9 draws it.

## 2.5.0 — 19 December 2026

The per-person saved view on the canvases (0.7.6, seat 5; the owner's D-190, hand-off 013 item 2; ADR-155 Amendment 3). A behaviour added to a
pattern; no contract file changes and nothing narrowed. (Follows 2.4.0.)

- Pattern `canvasFrame`, the saved view: the dataset map, the pipeline editor, the live graph, the case map and the board open at the zoom and
  centre the person left them at, kept on the server per person and per canvas (`GET` and `PUT .../layouts/{canvas}`, the layouts API's
  `view` field; Graph's and Map's apart, each board's and pipeline's its own). One client for all five, `apps/pages/modules/canvas-view.ts`:
  it reads the view once as the canvas opens, puts it back with no motion inside the canvas's limits (the shared 25% to 400%, D-193's
  floor on the Load data canvases, the engine's own), and saves a change about a second after the last (and at once when the page is going,
  by `fetch` with `keepalive`), never while restoring and never what is kept already. What the person did first wins: an explicit Fit, or any
  gesture before the view came back; so does an address that asks for something (a chosen box, a focus, a place, a search, a chosen item or
  an answer's items on the graph), which also holds saving back until the person's own first gesture. A refusal (403, 404, 422), an
  unreadable answer or none opens the canvas's default, says nothing new and saves nothing.
- What is kept is stable across sessions: the scaled canvases (the dataset map, the pipeline editor, the board) their percentage and centre in
  the drawing's own coordinates (`scrollBoxCamera`'s new `extent`); the live graph Sigma's camera (`100 / ratio`, `x`, `y`); the case map its
  zoom level as `100 * 2^level` and its centre as longitude (x) and latitude (y), restored by `jumpTo`, never its `percent()`, which is measured
  against a zoom set again on every load. The dataset map's and the pipeline canvas's figures carry `data-view-canvas` and `data-view-dataset`.
- Left without one, having no layouts canvas name: the Domain model's diagram, the report, the saved view, Studio Verify, Preview, the Map
  step's graph, the site plans, the rule area and the Timeline.

## 2.4.0 — 19 December 2026

The canvas wheel as UX-12a draws it, and a floor on three canvases (0.7.6, seat 5; the owner's D-190 and D-193, hand-offs 013 and 014; v9's
graph page). A behaviour changed in a pattern and two optional words added; no contract file changes and nothing narrowed. (1.12.0 is another
change's section, on its own branch.)

- Pattern `canvasFrame`, the wheel: a plain wheel, and a plain two-finger swipe, over any canvas scroll the page (nothing is prevented; the
  canvas neither zooms nor moves on them); pinch, and Ctrl (Cmd on a Mac) with the wheel, zoom about the pointer and the page holds. This
  supersedes UX01's D-046 wheel (a mouse wheel zoomed, two fingers moved the view, the page never scrolled under a canvas). The engines
  (Sigma, MapLibre) never hear a plain wheel (`apps/pages/modules/canvas-camera.ts` stops it in the capture phase on the canvas's container,
  before the engine's listener on a layer inside it) and zoom themselves on Ctrl, Cmd and a pinch. A sideways swipe is the page's too
  (proposed: v9 shows nothing). `containInnerScroll` no longer sees a wheel over the canvas, so a canvas that is a box that scrolls hands
  the page on at its end.
- The hint: on a plain wheel over a canvas, v9's words, "To zoom, pinch, or hold Ctrl (⌘ on a Mac) and scroll." (on a Mac, "To zoom, pinch,
  or hold ⌘ and scroll."), centred over the canvas for 1.5 s, in one polite status per region, written once so it is announced once. It
  fades only where motion is allowed (`.app-canvas-wheel-hint`, plain.css). The words are the frame's: `canvasFrame`'s new words `hint` and
  `hintMac`, drawn by `canvasZoom` as `data-label-hint` and `data-label-hint-mac`. The keys' words (`keysPan`, `keysAlt`) now say "Hold
  Ctrl (⌘ on a Mac) and scroll, or pinch, to zoom at the pointer; dragging an empty part moves the view."
- The floor (D-193): the dataset map, the pipeline editor and the Domain model's diagram, which give the camera their drawing's `bounds`,
  go no lower than the larger of 50% and the percentage at which the whole drawing fits the box (at most 100%: proposed reading for a small
  drawing), by −, the keys, a pinch and Ctrl and the wheel alike, and work it out again on a resize and in full screen (the zoom a reader has
  is kept, never pushed up). The zoom row's − is `aria-disabled` there and says `outLeast`, a new word of the frame: "Zoom out (already at the
  smallest size)". Every other canvas keeps 25%.
- Tests: `canvas-camera.test.ts` (CB-M2, CB-W1 to CB-W3 and CB-W6, CB-H1 to CB-H4, CB-L1 to CB-L6), `canvas-frame-engines.test.ts` (CE-S3,
  CE-M3, CE-T2), `kit/loading-outline.test.ts` (LO8's words), and the browser walks `keyboard/canvas-behaviour.spec.ts` (CBW1 to CBW7) and
  `keyboard/canvas-frame-525.spec.ts` (FW1, FW5, FW7, FT8), CI only.

## 2.3.0 — 19 December 2026

One part widened for lists a page at a time (D-202, hand-off 042: the case list and the alert queue); no part removed and no contract
narrowed.

- `pagination` widened, each parameter optional: `items`, the page numbers (`{ number, href, current }`) and the gaps between them
  (`{ ellipsis: true }`), drawn as GOV.UK's numbered pagination with the current page `aria-current="page"`; `landmarkLabel`, the
  navigation's name; and `showing`, the line said before it ("Showing 101 to 200 of 4,320"). Given `showing` alone, the part draws the
  line and no navigation (a list that fits on one page). Called with `previous` and `next` alone, it draws exactly what it drew before.

## 2.2.0 — 19 December 2026

One atom widened for the Ask page's conversations (0.7.6 F5); no part removed and no contract narrowed.

- `sideNav` widened: an item's `line` (optional) is a second line of words under the item's own, inside the item (the link, the current
  item or the words alone), as the frozen v9 prototype draws a conversation's "when, how many questions". It is words in the page, never
  a colour or a mark alone. Without it an item draws exactly what it drew before. Its sample shows one ("Today, 2 questions").

## 2.1.0 — 19 December 2026

One part widened for the context bar's Ask slot (0.7.6 F4); no part removed and no contract narrowed.

- `searchAskBar` widened: `ask.guide` (optional; `{ words, href }`) draws the Ask safeguards guide as a plain link beside the Ask AI
  button, as the frozen v9 prototype's context bar does ("Ask safeguards guide"). The case bar (`views/case-bar.njk`) passes it on every
  case page where Ask AI is drawn. Without it the part draws exactly what it drew before. Its sample now shows the link.

## 2.0.0 — 19 December 2026

One contract narrowed, so a major version by this log's own rule ("a word no longer shown"); nothing else changes.

- `searchAskBar`: the server no longer draws Hide (a button drawn `hidden`), so the contract's `shows` no longer holds "Hide". It draws an
  empty, hidden placeholder (a span, not a control) whose attributes hold Hide's words and spoken name, and
  `apps/pages/modules/search-ask-bar.ts` makes the real button from it as it mounts, at the row's end: Hide still shows, as UX-27 asks, but
  only where the script that works it runs. Why: as served, the button was a control that cannot be used with scripts off, and the pages'
  checks that read the markup counted it as a tab stop and read its word into "Where you are". Since 1.6.0 that broke HP5, AX14, AP8, AM8,
  MS14, MS17, MS19 and DM1 on integration. Tests: `apps/pages/test/kit/search-ask-bar.test.ts` (SB1, SB3 and SB4 hold that no button and
  no word is served; SB9b that the module makes it).

## 1.13.0 — 19 December 2026

One part widened for Ask beside the graph (0.7.6 item 3b.1); no part removed and no contract narrowed.

- `askComposer` widened: `reads` (the Reading chip) is optional. Beside the graph, a question about the items chosen there (0.7.6 item
  5.10) is about those items whatever a chip would say, so the chip is not drawn then. With it the part draws what it drew before.

- `askComposer` widened: `question.autofocus` (optional; true where the page opens on the question, as the graph's side panel does on
  `&ask=open`, the owner's PV-ASK) marks the question's field `autofocus`, so it takes focus with scripts off too. Without it the part
  draws exactly what it drew before.

## 1.12.0 — 19 December 2026

Two parts widened and one drawing fixed for the Ask page (0.7.6 P1); no part removed and no contract narrowed.

- `searchAskBar` widened: `ask.current` (optional; true on the Ask page itself) draws Ask AI with `aria-current="page"`, and the pack
  draws it dark with its AI mark light, as the frozen v9 prototype does (`.ofx-ctx .ofx-btn2[aria-current]`; item 7.7: no case tab is
  current on Ask). Without it the part draws exactly what it drew before.
- `askComposer`, `askAnswer` and `askTrace`: their small text (the composer's note, who asked, the quiet line's tags, the trace's chips and
  key) is drawn at 16px, not 14px, so a page built from them keeps the frame's text-size rule. Their contracts are unchanged.
- `askComposer` widened: `question.hint` (optional) is the caller's hint for the question; `false` draws none. Without it the part draws
  the hint it drew before (the prototype's example, which names its own case: a real case's page passes its own words or none).

## 1.11.0 — 19 December 2026

Motion on the graph, the map and the panels (0.7.6 item 6.1, seat 5; hand-off 010; izi 026; WCAG 2.3.3). A behaviour added to a pattern;
no contract file changes and nothing narrowed.

- One motion rule, `apps/pages/modules/reducedMotion.ts` (F1's common area): each move's time named once (`MOTION_MS`: the graph's
  layout move 420 ms, `--dur-graph`; a graph's camera 150 ms; the map's camera at the frozen v9 `map.html`'s times: Fit 500, to a place or
  into a group 450, North 350, 3D 450, a turn 250, the zoom row 200; the trail's follow 200, proposed, not drawn in v9; Play's fade 300),
  one easing (`ease`, `--ease-graph`), `motion(kind)` and `motionMs` (0 under reduced motion), and the engines' own settings: `mapMotion()`
  (MapLibre: `reduceMotion` and no label fade) and `sigmaMotion()` (Sigma: wheel, inertia and double-click zoom at once).
- Pattern `canvasFrame`: every camera move of its graph and map canvases goes through the rule. The leaks closed: the case map's Fit (a
  bare 300 ms whatever the setting) and its eases to a place and into a group (bare 300 and 400 ms), and MapLibre's and Sigma's own
  animations, which no module set.
- The live graph's items move to a new layout over 420 ms instead of jumping, and at once under reduced motion, where *Show previous
  positions* stays the cue (spec/02 §3.4; `apps/pages/modules/graph/liveMove.ts`). Nothing drawn or selected changes.
- Panels: unchanged. The side column hides and shows by `hidden`, and the drawers keep `primitives.css`'s `--dur-panel` transition,
  which `tokens.css`'s reduced-motion block sets to 0; v9 draws no panel motion, so none is added. v9's selection pulse on the map is not
  built: the case map draws no mark on the map for the place opened, and adding one is a redesign (proposed).
- Tests: `apps/pages/test/govuk/reduced-motion.test.ts` (RM1, now over every module under `modules/`, RM1-P, RM2 to RM4),
  `graph-motion.test.ts` (GM1 to GM6), and the browser walk `keyboard/motion-6-1.spec.ts` (MW1 to MW4, CI only).

## 1.10.0 — 19 December 2026

The other canvases in the shared frame (0.7.6 item 5.25, seat 5; ADR-155 decisions 1, 5 and 6, and its proposed Amendment 2), and the
graph's timeline dock open by default and smaller (the owner's D-046 of 16 December 2026). A pattern used more widely, and one pattern
widened; nothing narrowed.

- Pattern `canvasFrame` now drawn by eight more canvases, each mounting the shared camera: a saved view, Studio Verify's graph, the
  pipeline's Preview graph and the Map step's template graph (through `apps/pages/modules/graph/sigma-camera.ts`, Sigma's own wheel, drag
  and x1.5 step, as the live graph), a site plan's map, Add a site's pinning and check maps and a rule's area map (through
  `apps/pages/modules/map/map-camera.ts`, MapLibre's own wheel, drag and keys, a whole level a step, as the case map), and the Timeline
  page's chart (`apps/pages/modules/timeline/chart.ts`: zoomed along time, 100% to 400%, its words and counts keeping their size). The saved
  view's and Verify's text buttons (Zoom in, Zoom out, Fit to view) are gone. The theme gains 5.25's one block in `plain.css`
  (`[data-canvas-grow]` in full screen, the rows' spacing, a zoomed Timeline chart).
- Pattern `timelineDock` widened: an optional `asked` (drawn as `data-dock-asked` on the fold), for a dock the address asked something of;
  with none it draws exactly what it drew before. `dockChart` draws the span from the chart's own `top` and `base` (the same 10 and 140 as
  before for the map's strip); the graph's dock is drawn 120 high (`GRAPH_DOCK_FRAME`). `apps/pages/modules/timelineDock.ts` gains `frame`
  and `foldKey` (the person's own fold kept for the tab, never over `data-dock-asked`).
- Tests: `apps/pages/test/govuk/canvas-frame-everywhere.test.ts` (CF1 to CF4: every canvas wears the frame and mounts the camera, shown red
  on planted files), `canvas-frame-engines.test.ts` (CE-S1 to CE-S4, CE-M1, CE-M2, CE-T1, CE-T2, CE-D1), the browser walks
  `keyboard/canvas-frame-525.spec.ts` and `scripts-off/canvas-frame-525.spec.ts`.

## 1.9.0 — 19 December 2026

One canvas behaviour on every canvas (0.7.6 UX01, seat 5; the owner's UX-1 and D-046 of 16 December 2026; ADR-155 decision 6 and its
proposed Amendment 2). A behaviour added to a pattern and a component widened; every canvas the frame draws now takes it.

- Pattern `canvasFrame`: its canvases share one camera, `apps/pages/modules/canvas-camera.ts` (F1's common area): a mouse wheel zooms about
  the pointer and a pinch or Ctrl and the wheel zoom too, a trackpad's two-finger swipe moves the view, and a wheel over a canvas never
  scrolls the page; a drag on an empty part moves the view; on the focused canvas Alt (Option) and an arrow move the view everywhere, the
  arrows alone where they choose nothing, + and − zoom through one set of steps (25% to 400%), F or 0 fits; full screen in and out keeps the
  zoom and the middle (no refit, no reset). The frame says the keys' words once, and the module adds them to the canvas's description.
  `canvas-zoom.ts` gains `onBeforeChange`, said before full screen changes the page. The theme holds a scrolling canvas box within the
  window (`[data-canvas-scroll]`, a block of its own in `plain.css`).
- Component `canvasZoom` widened: two optional words, `keysPan` and `keysAlt` (drawn as `data-label-keys-pan` and `data-label-keys-alt`);
  with neither it draws exactly what it drew before.
- Tests: `apps/pages/test/govuk/canvas-camera.test.ts` (CB-M1 to CB-M4, CB-F1 to CB-F3, CB-W1 to CB-W3, CB-K1, CB-K2, CB-D1), the browser
  walks `apps/pages/test/govuk/keyboard/canvas-behaviour.spec.ts` (CBW, CBD, CBK and CBF on the seven canvases) and
  `scripts-off/canvas-behaviour.spec.ts` (CBO1, CBO2); `test/kit/loading-outline.test.ts` LO8 takes the frame's two new words.

## 1.8.0 — 19 December 2026

The Ask panel (0.7.6 build plan F6, the foundations lane): one pattern in four parts, and a wrapper, each with its contract, its GOV.UK
drawing and its tests; no page uses them yet, so no page changes (the Ask page is P1, the graph's side panel 3b.1). Each works with scripts
off (pattern 2). (1.5.0, 1.6.0 and 1.7.0 are F11's, S.8a's and S.8b's, on their own branches.)

- Patterns: `askComposer` (the two chips, the model and what it reads, each a `chipSelect`; the question; Ask; the line on time and the
  caller's limit; "Questions and answers are recorded and may be reviewed", always; a start form and the conversation's; one POST form with
  the anti-forgery token), `askAnswer` (the question, who asked and Select, a `toggleButton`; each version, more than one through `tabs`;
  Revised by you; a flagged source's line with Leave it out and ask again, and the No source line; the sentences with their source numbers,
  each a link to its source, and the "No source" mark; the one quiet line, Suggested by AI, the model, where it went, the time, and the
  actions the caller passes: Revise, Cite in a dossier, Suggest to the sketch, Wrong? (a POST); Sources closed until opened, cited ones
  only), `askTrace` ("How this was answered": the marks, said in words; Looked up, Read from text, Carried forward; the steps; the drawing
  in four stages drawn by the server as SVG, "looked up" solid and "read from text" dashed and both said in words, a source read and not
  cited grey, dashed and below the cited ones (D-026), "and N more"; the same content as text; names only as the caller passes them, rule 3),
  `askChecklist` ("Safeguards on this answer": the counts, then each safeguard the caller passes, flagged first, its state in a mark and in
  words, its note and About; the shape the safeguards register, F9, will feed) and `askPanel` (a named region: the turns in order, then
  the composer). The browser module `apps/pages/modules/ask-panel.ts` makes an answer's versions tabs (the current one chosen; the arrows,
  Home and End) and opens Sources at a source number, with the focus on its row.
- Component `warning` widened: an optional `html`, for a line that ends in a link (`askAnswer`'s flagged source).
- Tests: `apps/pages/test/kit/ask-composer.test.ts` (AC1 to AC7), `ask-answer.test.ts` (AA1 to AA12, AP1), `ask-trace.test.ts` (AT1 to
  AT11), `ask-checklist.test.ts` (AK1 to AK6), and `apps/pages/test/govuk/keyboard/ask-panel.spec.ts` with `scripts-off/ask-panel.spec.ts`,
  on the sample page `test/govuk/uxAskPanelPage.ts`.

## 1.7.0 — 19 December 2026

Shared library parts of 0.7.6 item S.8 (owner decision D-112, 18 December 2026: "Shared library parts from today: searchAskBar, toolsPanel
(Word-style), resizableSidePanel, canvasFind, matchExplain"; `searchAskBar` is another change's). Each is a pattern with its contract, its GOV.UK
drawing and, where it needs one, its browser module. No page uses them yet, so no page changes. (1.4.0 to 1.6.0 are other changes' sections.)

- Patterns: `toolsPanel` (a canvas's tools in labelled groups, Word-style, after the frozen v8 prototype's ribbon in `graph.html`: one slim row
  under its own button, each group's name before its tools, in the page's flow; with scripts off a `details` disclosure whose links stand in
  their named groups and whose actions and toggles, which need a script, are not offered; with `apps/pages/modules/tools-panel.ts` the row is a
  `toolbar` with one tab stop, ArrowRight and ArrowLeft move along the tools across the groups, Home and End, Esc closes it and returns the focus
  to its button, a toggle's `aria-pressed` flips; nothing moves). Tests: `apps/pages/test/kit/tools-panel.test.ts` (TP1 to TP8),
  `apps/pages/test/govuk/keyboard/tools-panel.spec.ts` (PK1 to PK4) and `scripts-off/tools-panel.spec.ts` (PO1, PO2).
- Patterns: `resizableSidePanel` (a page's side column beside its main content, after the prototype's side column in `map.html` and `graph.html`;
  with scripts off simply in the page, open, with no control; with `apps/pages/modules/resizable-side-panel.ts` its head row is a group of Narrow
  (a toggle, `aria-pressed`) and Hide, "Show the side column" is put after it, and its left edge is a `separator` (`aria-valuenow` its width in px,
  ArrowLeft and ArrowRight by 20, Home and End to the limits; a drag); the width and the hidden state kept in this browser only when the page
  names `keep`; stacked under the content at 900px and under; nothing moves). Tests: `apps/pages/test/kit/resizable-side-panel.test.ts` (RS1 to
  RS9), `keyboard/resizable-side-panel.spec.ts` (SK1 to SK5) and `scripts-off/resizable-side-panel.spec.ts` (SO1, SO2).
- Patterns: `canvasFind` (find an item on a canvas, after the prototype's `graph.html` `.gfind`; with scripts off a plain GET search form to the
  page's own address, labelled, with the fields it keeps and the server's words for its answer; with `apps/pages/modules/canvas-find.ts` hidden
  behind "Find on the graph" (`aria-expanded`), the page asked for the matches by a `canvas-find` event and told which to show by
  `canvas-find-show`, the result said in words in a status line (none, one, "3 items in this case match. Showing 1 of 3: …"), Enter again or
  Next and Shift+Enter or Previous step through them, Esc or Close closes it and returns the focus; a page that does not answer leaves the form
  to the server; nothing moves). Tests: `apps/pages/test/kit/canvas-find.test.ts` (CF1 to CF8), `keyboard/canvas-find.spec.ts` (FK1 to FK4) and
  `scripts-off/canvas-find.spec.ts` (FO1, FO2).
- Patterns: `matchExplain` (the probable-match "why" view, drawn from P.B's provenance alone: its `match` parameter is P.B's `MatchProvenance`
  (`packages/schemas/matching_rules.py`, ADR-021 Amendment 1 point 5, as `GET /v1/investigations/{id}/links/{link_id}/match` answers it), with the
  case's strictness beside the score; after the prototype's "Why we think so" (`graph.html`): How sure, Where, How (each compared field, what the
  comparison found, its weight as a bar with its signed number and "up" or "down"), With what (the library, the weights, the rules). **It never
  draws a record's value**: the prototype's two columns of the records' values are left out, and the drawing reads nothing of the call but P.B's
  named keys. An analyst's link says it has no score; a link made before fields were recorded says so. No script). Tests:
  `apps/pages/test/kit/match-explain.test.ts` (ME1 to ME7; ME2 and ME3 the guard: a key outside P.B's shape read, a loop over a field's keys, or a
  record value planted beside the provenance and drawn, fails) and `apps/pages/test/govuk/scripts-off/match-explain.spec.ts` (MO1, MO2).

## 1.6.0 — 19 December 2026

One pattern added (0.7.6 item S.8, the shared library parts; the owner's decisions of 18 December 2026: D-112 and UX-27; drawn by the frozen
v8 prototype). UX-12a's canvas wheel, built with it, is held back: it contradicts the merged shared camera (UX01, D-046), so it waits for a ruling.

- Pattern: `searchAskBar` (Search and Ask AI, one shared part, never copied into an area; it moves to the shell in 0.7.7): the frame's search
  (a GET form, with R223's narrow-window link), Ask AI with the AI mark, and the row's Hide, each optional. The frame draws its Search
  (`views/nav-search.njk`) and the row's Ask (`views/case-bar.njk`) through it, the same markup as before, and the row under the navigation
  (`views/context-bar.njk`) ends with its Hide, drawn hidden. With `apps/pages/modules/search-ask-bar.ts` (loaded by the frame on every
  signed-in page) the row stays pinned under the navigation as the page scrolls, under the navigation and the marking, never over them;
  once pinned it shows Hide (a real button, "Hide this bar until you scroll back up"); Hide tucks the row away and puts the focus on the main
  landmark; scrolling back up 40 px brings it back, pinned. Hide is never hidden with the focus in it. Nothing of the row moves. With scripts
  off the row is simply in the page and Hide is not offered. Tests: `apps/pages/test/kit/search-ask-bar.test.ts` (SB1 to SB9),
  `apps/pages/test/govuk/keyboard/search-ask-bar.spec.ts` (SK1 to SK6) and `scripts-off/search-ask-bar.spec.ts` (SO1).

## 1.5.0 — 19 December 2026

One pattern added (0.7.6 build plan F11, D-048: job progress next to its button), with its contract, its GOV.UK drawing and its browser
module (`apps/pages/modules/job-progress.ts`); no page uses it yet, so no page changes.

- Patterns: `jobProgress` (a job's button with its state in words beside it, after the frozen v8 prototype's Ask wait line. With scripts
  off the button submits the page's form and the page that comes back is the status page: the job's words, and while it is not final a
  link to see how it is going. With scripts on the status line is kept current from the status address the page draws, a pages-server
  address read as the person; the button stays visible, `aria-disabled` while the job is not final; one polite live region says each change
  of state, not each read; reading stops on done, failed, or a 401, 403 or 404; done gives its result as a link, failed says what went
  wrong in words. Nothing moves.) Tests: `apps/pages/test/kit/job-progress.test.ts`, `apps/pages/test/govuk/keyboard/job-progress.spec.ts`
  with `scripts-off/job-progress.spec.ts`.

## 1.4.0 — 19 December 2026

Two patterns added (0.7.6 build plan F7 and F8, the foundations lane), each with its contract, its GOV.UK drawing and its tests; no page uses
them yet, so no page changes. Both work with scripts off (pattern 2). (1.2.0 and 1.3.0 are F10's and F12's, on their own branches.)

- Patterns: `sendToDossier` (what is sent, Which dossier with one radio per dossier the caller passes and A new dossier, the marking line
  with the caller's marking word, Send and Cancel; a POST form with the anti-forgery token to the caller's action, the body of a `dialog`,
  and with `plain` the plain page's content, the same form; no route and no read of its own), `selectionBar` (the count in the caller's
  words, the caller's actions as links or form buttons, and Clear, in a named region held at the bottom; its browser module
  `apps/pages/modules/selection-bar.ts` counts the pressed `toggleButton`s in the container it is for, says each change in a polite live
  status, hides the bar when none is chosen, and makes Clear let them all go in place).
- Component `dialog` widened: an optional `submit` { text, form }, a primary submit button for a form in its body, drawn before its close
  button (the prototype's Send beside Cancel). Its module now counts a radio group once, at its chosen radio, when it keeps the focus
  inside (Tab from the last control goes to the chosen dossier, as the browser's own Tab would).
- Tests: `apps/pages/test/kit/send-to-dossier.test.ts` (SD1 to SD10), `selection-bar.test.ts` (SB1 to SB8), and
  `apps/pages/test/govuk/keyboard/ux-patterns.spec.ts` with `scripts-off/ux-patterns.spec.ts`, on the sample page `test/govuk/uxPatternsPage.ts`.

## 1.3.0 — 19 December 2026

One pattern added (0.7.6 build plan F12, owner decision D-048; ADR-155 decision 2, "menus for the rest"), with its contract, its GOV.UK drawing and
its browser module (`apps/pages/modules/tool-menu.ts`). No page uses it yet, so no page changes; the existing tool menus (the graph's Tools, the
timeline dock's More, the pipeline editor's) keep their own markup until their owners swap them.

- Patterns: `toolMenu` (the menu a canvas's toolbar opens from its own button: with scripts off a `details` disclosure whose links are a plain list and
  whose action buttons, which need a script, are not offered; with scripts, a button with `aria-haspopup="menu"`, `aria-expanded` and `aria-controls`
  that opens the same list as a menu next to it; the arrow keys, Home and End move among the items, Esc closes it and returns the focus to the button,
  Tab out or a press outside closes it; it appears with a 120 ms fade and drop, none under `prefers-reduced-motion: reduce`). Tests:
  `apps/pages/test/kit/tool-menu.test.ts` (TM1 to TM10), `apps/pages/test/govuk/keyboard/tool-menu.spec.ts` (TK1 to TK5) and
  `scripts-off/tool-menu.spec.ts` (TO1, TO2).

## 1.2.0 — 19 December 2026

One pattern added and one widened (0.7.6 build plan F10, owner D-048); no page uses the new parts yet, so no page changes.

- Pattern: `loadingOutline` (a static outline where a canvas or a panel will be while its content loads: the graph, the map, the timeline,
  the Ask panel, the Load data canvases and Field intelligence). Drawn hidden, so with scripts off it never shows and the page's own
  scripts-off view (its table or list) stands; `apps/pages/modules/loading-outline.ts` shows it and marks its region `aria-busy="true"`
  (`startLoading`), and takes it out of the page and clears the mark when the content has come or failed (`endLoading`, `loadingWhile`).
  Nothing in it moves, with or without reduced motion. Tests: `apps/pages/test/kit/loading-outline.test.ts` (LO1 to LO9),
  `apps/pages/test/govuk/loading-outline.spec.ts` and `scripts-off/loading-outline.spec.ts`.
- Pattern widened: `canvasFrame` takes an optional `loading` (a `loadingOutline`'s parameters), drawn after the zoom control; with none it
  draws exactly what it drew before (LO8, every current caller's shape).

## 1.1.0 — 19 December 2026

Three components added (0.7.6 build plan F1 to F3, the foundations lane), each with its contract, its GOV.UK drawing and its browser module
(`apps/pages/modules/chip-select.ts`, `toggle-button.ts`, `dialog.ts`); no page uses them yet, so no page changes. Each works with scripts
off, and its scripted form removes the scripts-off control and sends the same thing (pattern 2).

- Components: `chipSelect` (a select; with scripts, a chip that opens the options as a grouped list, a disabled option with its reason),
  `toggleButton` (a checkbox; with scripts, a button on or off with `aria-pressed`, its state in words and shape), `dialog` (a link to a
  plain page; with scripts, a modal that keeps the focus, closes on Esc and returns the focus to its opener). Tests:
  `apps/pages/test/kit/chip-select.test.ts`, `toggle-button.test.ts`, `dialog.test.ts`, and `apps/pages/test/govuk/keyboard/ux-atoms.spec.ts`
  with `scripts-off/ux-atoms.spec.ts`.

## 1.0.0 — 18 December 2026

The library as 0.7.5 left it, versioned (step 1a; owner, 15 and 18 December, D-015 and D-112). No contract changed.

- Components: `aiMark`, `backLink`, `barSearch`, `breadcrumbs`, `button`, `canvasZoom`, `caption`, `checkboxes`, `choose`, `command`,
  `dateInput`, `details`, `emptyState`, `errorMessage`, `errorSummary`, `fieldGroup`, `fileUpload`, `imageButton`, `inset`,
  `notification`, `pagination`, `panel`, `passwordField`, `problem`, `radioCards`, `radios`, `select`, `shortId`, `sideNav`,
  `summaryList`, `table`, `tabs`, `tag`, `textarea`, `textField`, `tiles`, `warning`.
- Patterns: `canvasFrame`, `caseHeaderTabs`, `filtersPanel`, `listTable`, `loadDataFrame`, `segmentedChoice`, `timelineDock`.
