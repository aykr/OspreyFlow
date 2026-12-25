# UX foundations: change log, Case workspace

This is the log for the parts of the shared library that `parts.json` assigns to the area `case-workspace`, with its own version (ADR-160 decision 8, amended in 0.7.7). The whole library's version and its history up to 3.8.2 stay in `CHANGELOG.md`. The rule is the library's: from 1.0.0, every change to one of this area's contract files (`components/<name>.json`, `patterns/<name>.json`: its `params` or its `shows`) or to what the part does is written here, under a new version, in the same change; **major** (2.0.0): a part removed, renamed, or its contract narrowed; **minor** (1.1.0): a part added, or its contract widened; **patch** (1.0.1): a drawing or behaviour fixed with its contract unchanged. A part that moves to another area is a major entry here and a minor entry there, in the same change. Each part's entry begins with its name in bold backticks (`- **`name`** ...`); `apps/pages/test/kit/library-version.test.ts` (LV4 to LV6) holds that every part of the area has one here, that this log leads no entry with another area's part, and that the versions only rise.

## 1.0.0 — 23 December 2026

- **Baseline: first released per area, at library 3.8.2.** The version starts at 1.0.0 and carries no earlier history here; every change to these parts up to library 3.8.2 is in `CHANGELOG.md`. Nothing about a part changed in this entry: its contract and its drawing are as in library 3.8.2.
- Parts held at this baseline (7):
  - **`askPanel`** (pattern) held here from 1.0.0.
  - **`choose`** (component) held here from 1.0.0.
  - **`imageButton`** (component) held here from 1.0.0.
  - **`radioCards`** (component) held here from 1.0.0.
  - **`selectionBar`** (pattern) held here from 1.0.0.
  - **`sendToDossier`** (pattern) held here from 1.0.0.
  - **`timelineDock`** (pattern) held here from 1.0.0.
