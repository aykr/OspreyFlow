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

**Patterns so far:** `loadDataFrame` (uxf 003), `canvasFrame` (5: the shared zoom and full-screen control, its words said once) and `timelineDock` (6: the dock's skeleton and its parts `dockChart`, `dockZoom`, `dockMore`, `dockPanel`, izi 008). The adviser sends the rest in order; each is added here with its sample, in the same
change as its drawing.

Stage 1 assumption, for the adviser to confirm in uxf 002: a pattern's drawing lives where a component's does, in the pack's `ui/`
folder (`packages/themes/<pack>/ui/`), until stage 2 moves each look's drawings under `ux_foundations`.
