# The patterns' contract (UX foundations, stage 1)

A pattern is a product piece used on several pages, built once from components (`../components/`) and drawn once per look. This
folder holds one file per pattern, `<name>.json`, **the same shape as a component's**:

```json
{
  "params": { "the": "parameters of a sample call" },
  "shows": ["the words the pattern must show for that call"]
}
```

Every pack supplies `ui/<name>.njk` with a macro of the same name for every file here, and no other (a pattern never shares a name
with a component). `apps/pages/test/kit/pattern.test.ts` renders each sample through every pack: P1a valid contract, P1b present,
P1c its words, P1d accessible, and P1e shows the checks red on planted violations.

**Patterns so far:** `loadDataFrame` (uxf 003), `canvasFrame` (5: the shared zoom and full-screen control, its words said once; since 1.9.0 one canvas behaviour, `apps/pages/modules/canvas-camera.ts`: a drag moves the view, Alt and an arrow move the view, F or 0 fits, and full screen keeps the zoom and the middle; since 2.1.0 (UX-12a, D-190) a plain wheel scrolls the page and shows the frame's hint once, pinch and Ctrl (Cmd) with the wheel zoom about the pointer, and the dataset map, the pipeline editor and the Domain model's diagram stop zooming out at the larger of 50% and the whole drawing fitting (D-193); since 2.2.0 (D-190) the dataset map, the pipeline editor, the live graph, the case map and the board keep each person's zoom and centre on the server and open at them (`apps/pages/modules/canvas-view.ts`: read once, saved about a second after the last change, never over a Fit, a gesture or an address's ask, and the case map by its level and longitude and latitude, never its percentage); since 1.10.0 drawn by every canvas, the saved view, Studio Verify's, Preview's and the Map step's graphs, the site plans' maps, the rule area map and the Timeline page's chart included, `apps/pages/test/govuk/canvas-frame-everywhere.test.ts` holding that each does) `timelineDock` (6: the dock's skeleton and its parts `dockChart`, `dockZoom`, `dockMore`, `dockPanel`, izi 008) and `loadingOutline` (0.7.6 F10: the static outline while a region loads; `canvasFrame` can draw it through its optional `loading`). `toolMenu` (F12, ADR-155: a canvas toolbar's one menu, opened from its button). Since 1.4.0 `sendToDossier` (0.7.6 F7, on the `dialog` atom) and `selectionBar` (F8, with its browser module `apps/pages/modules/selection-bar.ts`). `searchAskBar` (1.6.0, S.8: Search and Ask AI, one shared part, and the pinned row's Hide, UX-27). `toolsPanel` (S.8, D-112: a canvas's tools in labelled groups, Word-style). `resizableSidePanel` (S.8: a side column narrowed, hidden and resized by its edge, by keyboard too). `canvasFind` (S.8: find on a canvas, a GET form with scripts off). `matchExplain` (S.8: the probable-match "why" view, from P.B's provenance, never a record's value). Since 1.8.0 `askPanel` (0.7.6 F6) and its parts `askComposer`, `askAnswer`, `askTrace` and `askChecklist`, with the browser module `apps/pages/modules/ask-panel.ts`. The adviser sends the rest in order; each is added here with its sample, in the same
change as its drawing.

Stage 1 assumption, for the adviser to confirm in uxf 002: a pattern's drawing lives where a component's does, in the pack's `ui/`
folder (`packages/themes/<pack>/ui/`), until stage 2 moves each look's drawings under `ux_foundations`.
