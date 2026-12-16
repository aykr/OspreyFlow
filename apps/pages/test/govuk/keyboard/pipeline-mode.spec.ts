// The Pipeline editor's Guided/Expert switch by keyboard, with scripts on (0.7.5 group 1; `CLAUDE.md` rule 13): scenario GM7.
import { test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { modeIsRemembered, switchMode } from "../pipelineModeWalk.js";
import { startEditorService } from "../../support/pipelineEditorConduit.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("The Pipeline editor's mode switch by keyboard", () => {
  test("GM7: Enter on Expert opens the canvas as the editor, and Enter on Guided returns", async ({ page }) => {
    const service = await startEditorService(assets);
    try {
      await switchMode(page, service.base);
    } finally {
      await service.stop();
    }
  });

  test("GM10: the mode chosen is remembered in this browser: the plain editor address then opens in it, and the other choice is remembered in turn", async ({ page }) => {
    const service = await startEditorService(assets);
    try {
      await modeIsRemembered(page, service.base);
    } finally {
      await service.stop();
    }
  });
});
