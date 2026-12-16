// Build the next pipeline for me by keyboard with scripts on (hand-off 020; `CLAUDE.md` rule 13; scenario LG20): Tab reaches the button on the dataset map,
// Enter builds the first source's pipeline and tests it, and the pipeline's page says so. Only fake-Conduit cases: no dev stack (rule 14).
import { test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { startBuildService } from "../../support/buildPipelineConduit.js";
import { buildConduitPerson, buildOne } from "../studioBuildPipelineWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test("LG20: the next pipeline built by Tab and Enter, tested and not loaded", async ({ page }) => {
  const s = await startBuildService(assets, buildConduitPerson());
  try {
    await buildOne(page, s.base, s.conduit, true);
  } finally {
    await s.stop();
  }
});
