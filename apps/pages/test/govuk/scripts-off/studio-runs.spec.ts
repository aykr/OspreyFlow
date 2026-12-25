// The Runs place on the GOV.UK tree with scripts switched off (slice IS5d1; `CLAUDE.md` rule 13; ADR-152 decision 6 and invariant I4;
// scenario RN11): every walk of `../keyboard/studio-runs.spec.ts`, each link followed with scripts off, on the GOV.UK service started by
// `../studioServer.ts` (OSPREY_PAGES_TREE: "govuk").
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
test.use({ javaScriptEnabled: false });

const walk = (page: Page, step: (page: Page, base: string, conduit: FakeConduit) => Promise<void>, who = runsPerson()) =>
  withStudio(
    assets,
    async (base, conduit) => {
      seedRunsDrafts(conduit);
      await step(page, base, conduit);
    },
    who,
  );

test.describe("The Runs place on the GOV.UK tree with scripts switched off", () => {
  test("RN11: a day's runs open from its cell with scripts switched off", async ({ page }) => walk(page, openADaysRuns));
  test("RN11: a deployed pipeline is run from Runs with scripts switched off, through Run now or schedule", async ({ page }) => walk(page, runNowFromRuns));
  test("RL9: a run of the list opens by Enter with scripts switched off, and its held rows are one more stop", async ({ page }) => walk(page, openARun));
  test("RL11: a run is undone with scripts switched off, by its Undo this run button", async ({ page }) => walk(page, undoARun, undoPerson()));
  test("RL26: a stopped run is let carry on with scripts switched off, by its button and its question", async ({ page }) => walk(page, allowASize, sizePerson()));
});
