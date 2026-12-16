// Load data's step guide, step 1, with scripts switched off (hand-off sol 017; `CLAUDE.md` rule 13; scenario LG9): the same walk as
// `../keyboard/studio-step-guide.spec.ts`, the button a plain form, the redirect and the confirmation the server's own.
import { test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withStudio } from "../studioServer.js";
import { STEP_PERSON, stepOne } from "../studioStepGuideWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("Load data's step guide with scripts switched off", () => {
  test("LG9: the model made live by posting the form on a fresh dataset, Done after", async ({ page }) => {
    await withStudio(assets, async (base, conduit) => stepOne(page, base, conduit, false), STEP_PERSON);
  });
});
