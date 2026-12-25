// The Runs place on the GOV.UK tree by keyboard, with scripts on (slice IS5d1; `CLAUDE.md` rule 13; scenario RN10): React's grid cases
// (`apps/workspace/keyboard/ingest-studio.spec.ts`) rebuilt for the page on the GOV.UK service, OSPREY_PAGES_TREE: "govuk", started by
// `../studioServer.ts`. `../scripts-off/studio-runs.spec.ts` is the same with scripts off.
import { test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { openADaysRuns, openARun, runNowFromRuns, runsPerson, seedRunsDrafts, sizePerson, allowASize, undoARun, undoPerson } from "../studioRunsWalk.js";
import { withStudio } from "../studioServer.js";
import type { FakeConduit } from "../../support/fakeConduit.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const walk = (page: Page, step: (page: Page, base: string, conduit: FakeConduit) => Promise<void>, who = runsPerson()) =>
  withStudio(
    assets,
    async (base, conduit) => {
      seedRunsDrafts(conduit);
      await step(page, base, conduit);
    },
    who,
  );

test.describe("The Runs place on the GOV.UK tree by keyboard", () => {
  test("RN10: a day's runs open from its cell by keyboard", async ({ page }) => walk(page, openADaysRuns));
  test("RN10: a deployed pipeline is run from Runs by keyboard, through Run now or schedule", async ({ page }) => walk(page, runNowFromRuns));
  test("RL8: a run of the list opens by Enter, and its held rows are one more stop", async ({ page }) => walk(page, openARun));
  test("RL11: a run is undone by keyboard, by its Undo this run button", async ({ page }) => walk(page, undoARun, undoPerson()));
  test("RL26: a stopped run is let carry on by keyboard, by its button and its question", async ({ page }) => walk(page, allowASize, sizePerson()));
});
