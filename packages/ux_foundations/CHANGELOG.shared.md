# UX foundations: change log, Shared (used by several areas, by the frame, or by none yet)

This is the log for the parts of the shared library that `parts.json` assigns to the area `shared`, with its own version (ADR-160 decision 8, amended in 0.7.7). The whole library's version and its history up to 3.8.2 stay in `CHANGELOG.md`. The rule is the library's: from 1.0.0, every change to one of this area's contract files (`components/<name>.json`, `patterns/<name>.json`: its `params` or its `shows`) or to what the part does is written here, under a new version, in the same change; **major** (2.0.0): a part removed, renamed, or its contract narrowed; **minor** (1.1.0): a part added, or its contract widened; **patch** (1.0.1): a drawing or behaviour fixed with its contract unchanged. A part that moves to another area is a major entry here and a minor entry there, in the same change. Each part's entry begins with its name in bold backticks (`- **`name`** ...`); `apps/pages/test/kit/library-version.test.ts` (LV4 to LV6) holds that every part of the area has one here, that this log leads no entry with another area's part, and that the versions only rise.

## Unreleased

- **`radios`** (component) takes `legendSmall`: the legend drawn at the small size (0.7.7; a drawing option, no existing use changes).
- **`segmentedChoice`** (pattern) takes `legendSmall`, as `radios` does (0.7.7).
- **`select`** (component) takes `labelSmall`: the label drawn at the small size (0.7.7).
- **`matchExplain`** (pattern) says "not recorded" for a part of the explanation that was not kept, instead of drawing nothing (0.7.7).

## 1.0.0 — 23 December 2026

- **Baseline: first released per area, at library 3.8.2.** The version starts at 1.0.0 and carries no earlier history here; every change to these parts up to library 3.8.2 is in `CHANGELOG.md`. Nothing about a part changed in this entry: its contract and its drawing are as in library 3.8.2.
- Parts held at this baseline (51):
  - **`aiMark`** (component) held here from 1.0.0.
  - **`askAnswer`** (pattern) held here from 1.0.0.
  - **`askChecklist`** (pattern) held here from 1.0.0.
  - **`askComposer`** (pattern) held here from 1.0.0.
  - **`askTrace`** (pattern) held here from 1.0.0.
  - **`backLink`** (component) held here from 1.0.0.
  - **`barSearch`** (component) held here from 1.0.0.
  - **`breadcrumbs`** (component) held here from 1.0.0.
  - **`button`** (component) held here from 1.0.0.
  - **`canvasFind`** (pattern) held here from 1.0.0.
  - **`canvasFrame`** (pattern) held here from 1.0.0.
  - **`canvasZoom`** (component) held here from 1.0.0.
  - **`caption`** (component) held here from 1.0.0.
  - **`caseHeaderTabs`** (pattern) held here from 1.0.0.
  - **`checkboxes`** (component) held here from 1.0.0.
  - **`chipSelect`** (component) held here from 1.0.0.
  - **`command`** (component) held here from 1.0.0.
  - **`dateInput`** (component) held here from 1.0.0.
  - **`details`** (component) held here from 1.0.0.
  - **`dialog`** (component) held here from 1.0.0.
  - **`emptyState`** (component) held here from 1.0.0.
  - **`errorMessage`** (component) held here from 1.0.0.
  - **`errorSummary`** (component) held here from 1.0.0.
  - **`fieldGroup`** (component) held here from 1.0.0.
  - **`fileUpload`** (component) held here from 1.0.0.
  - **`filtersPanel`** (pattern) held here from 1.0.0.
  - **`inset`** (component) held here from 1.0.0.
  - **`jobProgress`** (pattern) held here from 1.0.0.
  - **`listTable`** (pattern) held here from 1.0.0.
  - **`loadingOutline`** (pattern) held here from 1.0.0.
  - **`matchExplain`** (pattern) held here from 1.0.0.
  - **`notification`** (component) held here from 1.0.0.
  - **`pagination`** (component) held here from 1.0.0.
  - **`panel`** (component) held here from 1.0.0.
  - **`problem`** (component) held here from 1.0.0.
  - **`radios`** (component) held here from 1.0.0.
  - **`resizableSidePanel`** (pattern) held here from 1.0.0.
  - **`searchAskBar`** (pattern) held here from 1.0.0.
  - **`segmentedChoice`** (pattern) held here from 1.0.0.
  - **`select`** (component) held here from 1.0.0.
  - **`sideNav`** (component) held here from 1.0.0.
  - **`summaryList`** (component) held here from 1.0.0.
  - **`table`** (component) held here from 1.0.0.
  - **`tabs`** (component) held here from 1.0.0.
  - **`tag`** (component) held here from 1.0.0.
  - **`textField`** (component) held here from 1.0.0.
  - **`textarea`** (component) held here from 1.0.0.
  - **`toggleButton`** (component) held here from 1.0.0.
  - **`toolMenu`** (pattern) held here from 1.0.0.
  - **`toolsPanel`** (pattern) held here from 1.0.0.
  - **`warning`** (component) held here from 1.0.0.
