// The Model step on the GOV.UK tree by keyboard, with scripts on (slice GS1; `CLAUDE.md` rule 13; scenario MS14, MS9 and MS10): the
// Default tree's walk (`apps/pages/keyboard/studio-model.spec.ts`) on the GOV.UK service, OSPREY_PAGES_TREE: "govuk", started by
// `../studioServer.ts`. Tab reaches every stop in the page's order; a pin is typed and Enter on Save draft saves it; Enter on Discard
// draft discards it; a stale save is refused in an error summary with the typed text kept; the help opens by keyboard.
// `../scripts-off/studio-model.spec.ts` is the same with scripts off.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withResizeStops } from "../resizeStops.js";
import { withStudio } from "../studioServer.js";
import { inspectWalk, organiseWalk, MODEL_PERSON, MODEL_TAB_ORDER, modelTabOrder, openModel, proveTheTables, removeWalk, saveThenDiscard, seedModel, staleSave } from "../studioModelWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("the Model step on the GOV.UK tree by keyboard", () => {
  test("GM1 (MS14): every stop is a native one, in the page's own order, and the types are a table", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        seedModel(conduit);
        await openModel(page, base);
        await proveTheTables(page);
        // Hand-off 059: a resize handle on each column of the types table.
        expect(await modelTabOrder(page)).toEqual(withResizeStops(MODEL_TAB_ORDER, "div: Types in the draft of Harbour prison extract (synthetic)", ["Type", "Class", "Identifiers", "Matching rule", "Properties"]));
        await expect(page.getByRole("link", { name: "Domain model" })).toHaveAttribute("aria-current", "step");
      },
      MODEL_PERSON,
    );
  });

  test("GM1b (rule 13): Organise by Space and Back to columns by kind by Enter, Tab reaching each, the diagram laid out as each says", async ({ page }) => {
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

  test("GM1c (rule 13): Inspect the changes in the diagram by Enter marks the changed type for a few seconds and puts the focus on the diagram", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        seedModel(conduit);
        await openModel(page, base);
        await inspectWalk(page, true);
      },
      MODEL_PERSON,
    );
  });

  test("GM2 (MS9, MS10): a pin is typed and saved, and the draft discarded, by keyboard, each carried out by the Conduit", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        seedModel(conduit);
        await openModel(page, base);
        await saveThenDiscard(page, conduit);
      },
      MODEL_PERSON,
    );
  });

  test("GM3 (MS9): a stale save by keyboard says the copy was out of date and keeps what was typed", async ({ page }) => {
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

  // GM4 (izi 060): removed. The help no longer shares a page with a form (it is on Who can work on it alone), so there is no typed value for opening it to lose; GF3 proves it opens by keyboard.

  test("GM5 (hand-off 079; rule 13): a type the draft adds is removed by keyboard: Remove, the confirm step, its button", async ({ page }) => {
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
