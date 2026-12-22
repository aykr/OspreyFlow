// The Model step on the GOV.UK tree with scripts switched off (slice GS1; `CLAUDE.md` rule 13; ADR-152 decision 6 and invariant I4;
// scenario MS14, MS9 and MS10): the same stops and tasks as `../keyboard/studio-model.spec.ts`, every form posting with no script, on
// the GOV.UK service started by `../studioServer.ts` (OSPREY_PAGES_TREE: "govuk").
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withStudio } from "../studioServer.js";
import { DIAGRAM_SCRIPT_STOPS, inspectWalk, organiseWalk, MODEL_PERSON, MODEL_TAB_ORDER, modelTabOrder, openModel, proveTheTables, removeWalk, saveThenDiscard, seedModel, staleSave } from "../studioModelWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("the Model step on the GOV.UK tree with scripts switched off", () => {
  test("GMO1 (MS14): the same page and the same stops", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        seedModel(conduit);
        await openModel(page, base);
        await proveTheTables(page);
        // No script, no Hide button on the menu (`side-nav.ts` makes it).
        expect(await modelTabOrder(page)).toEqual(MODEL_TAB_ORDER.filter((stop) => stop !== "button: Hide the menu" && !DIAGRAM_SCRIPT_STOPS.includes(stop)));
      },
      MODEL_PERSON,
    );
  });

  test("GMO1b (rule 13): Organise and Back to columns by kind by keyboard with scripts switched off", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        seedModel(conduit);
        await openModel(page, base);
        await organiseWalk(page);
      },
      MODEL_PERSON,
    );
  });

  test("GMO1c (rule 13): Inspect the changes in the diagram by Enter with scripts switched off: the page again at the diagram, the type marked", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        seedModel(conduit);
        await openModel(page, base);
        await inspectWalk(page, false);
      },
      MODEL_PERSON,
    );
  });

  test("GMO2 (MS9, MS10): save and discard by keyboard with scripts switched off", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        seedModel(conduit);
        await openModel(page, base);
        // Save, discard, then open again (the walk's last step reaches Open a draft by Tab and presses Enter), with no script.
        await saveThenDiscard(page, conduit);
        // The draft is open again: its Discard draft is among the actions at the top (the pins' Save draft is folded away).
        await expect(page.getByRole("button", { name: "Discard draft" })).toBeVisible();
      },
      MODEL_PERSON,
    );
  });

  test("GMO3 (MS9): a stale save with scripts switched off says so and keeps what was typed", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        seedModel(conduit);
        await openModel(page, base);
        await staleSave(page, conduit);
      },
      MODEL_PERSON,
    );
  });

  test("GMO5 (hand-off 079; rule 13): a type the draft adds is removed by keyboard with scripts switched off: Remove, the confirm step, its button", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        seedModel(conduit);
        await openModel(page, base);
        await removeWalk(page, conduit);
      },
      MODEL_PERSON,
    );
  });
});
