// The Pipeline editor's Guided/Expert switch with scripts switched off (0.7.5 group 1; `CLAUDE.md` rule 13; ADR-152 invariant I4):
// scenario GM8, the walk of `../keyboard/pipeline-mode.spec.ts` with plain links alone.
import { test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { addressAloneDecides, switchMode } from "../pipelineModeWalk.js";
import { startEditorService } from "../../support/pipelineEditorConduit.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("The Pipeline editor's mode switch with scripts switched off", () => {
  test("GM8: Enter on Expert opens the canvas as the editor, and Enter on Guided returns, with scripts off", async ({ page }) => {
    const service = await startEditorService(assets);
    try {
      await switchMode(page, service.base);
    } finally {
      await service.stop();
    }
  });

  test("GM11: nothing is remembered with scripts off: the address alone decides", async ({ page }) => {
    const service = await startEditorService(assets);
    try {
      await addressAloneDecides(page, service.base);
    } finally {
      await service.stop();
    }
  });
});
