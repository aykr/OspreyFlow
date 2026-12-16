// Build the next pipeline for me with scripts switched off (hand-off 020; `CLAUDE.md` rule 13; scenario LG20): the same walk, the button a plain form.
import { test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { startBuildService } from "../../support/buildPipelineConduit.js";
import { buildConduitPerson, buildOne } from "../studioBuildPipelineWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test("LG20: the next pipeline built by posting the form, tested and not loaded", async ({ page }) => {
  const s = await startBuildService(assets, buildConduitPerson());
  try {
    await buildOne(page, s.base, s.conduit, false);
  } finally {
    await s.stop();
  }
});
