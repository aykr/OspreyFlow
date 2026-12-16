// Load data's step guide, step 1, by keyboard with scripts on (hand-off sol 017; `CLAUDE.md` rule 13; scenario LG9): Tab reaches *Do this step for
// me* on a fresh dataset's Domain model, Enter makes the model live and lands on Data sources, which says so once; the Domain model then says Done.
import { test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withStudio } from "../studioServer.js";
import { STEP_PERSON, stepOne } from "../studioStepGuideWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("Load data's step guide by keyboard", () => {
  test("LG9: the model made live by Tab and Enter on a fresh dataset, Done after", async ({ page }) => {
    await withStudio(assets, async (base, conduit) => stepOne(page, base, conduit, true), STEP_PERSON);
  });
});
