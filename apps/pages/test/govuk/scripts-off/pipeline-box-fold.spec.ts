// The Pipeline editor's folds to prototype v9.2 with scripts switched off (hand-off 097 point 3; D-288; `CLAUDE.md` rule 13): the same walk
// as `../keyboard/pipeline-box-fold.spec.ts`, because each fold, and Fold every box, is a form's own button.
import { test } from "@playwright/test";

import { editor, startEditorService } from "../../support/pipelineEditorConduit.js";
import { ALL_RIGHTS } from "../../support/studioWorld.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { boxFoldWalk } from "../pipelineBoxFoldWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test("BF1o (v9.2): the same fold walk with scripts switched off", async ({ page }) => {
  const s = await startEditorService(assets, editor({ rights: [...ALL_RIGHTS, "verify_pipelines", "write_sql_transforms"] }));
  try {
    await boxFoldWalk(page, s.base);
  } finally {
    await s.stop();
  }
});
