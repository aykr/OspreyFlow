// The GOV.UK tree's Pipelines page with scripts switched off (slice IS4a; ADR-152 decision 6 and invariant I4; `CLAUDE.md` rule 13;
// scenario PPO2): the same page, the same steps as stops in the order drawn, and each link still does what it says, because the page
// needs no script. `../keyboard/pipelines.spec.ts` is the same walk with scripts on.
import { expect, test } from "@playwright/test";

import { FOOTER_TAB_STOPS } from "../../support/footerStops.js";
import { buildScratchAssets, tabOrder, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { DATASET, startPipelinesService } from "../pipelinesServer.js";
import { focusThenEnter } from "../focusThenEnter.js";
import { editorFrameStops } from "../studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("the Pipelines page with scripts switched off", () => {
  test("PPO2: a pipeline is complete, its steps are stops in the order drawn, and a step and the way back work by Enter", async ({ page }) => {
    const s = await startPipelinesService(assets);
    try {
      await page.goto(`${s.base}/session/sign-in`);
      await page.goto(`${s.base}/studio/pipelines?dataset=${DATASET}&pipeline=r1`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Visits");
      await expect(page.getByText("Fed by: step 1, Gate log; step 2, Officer list.")).toBeVisible();
      expect(await tabOrder(page)).toEqual([
        "a: Skip to main content",
        "a: Home",
        // The Load data place (HM2, named by its task since H1).
        "a: Load data",
        "a: Your account", "button: Sign out",
        // The crumb's Load data and the frame's Search (v9: the row under the navigation), the Load data strip, the menu and the editor's other tab (Amendment 29).
        ...editorFrameStops(false),
        // Since slice IS4d the pipeline links to its definition, first. Its link to the workspace's Studio went with D5.
        "a: Definition",
        "button: Reopen for editing",
        "a: Step 1 Gate log Source",
        "a: Step 2 Officer list Source",
        "a: Step 3 Visits with officers Join",
        "a: Step 4 Load",
        "a: All pipelines of this dataset",
        "a: All datasets",
        "a: Back to Home",
        ...FOOTER_TAB_STOPS,
      ]);
      await focusThenEnter(page, page.getByRole("link", { name: "Step 4 Load", exact: true }));
      // Since slice IS4b a step opens its drawer, on the same page.
      await expect(page).toHaveURL(/&step=l#drawer$/);
      await expect(page.getByRole("complementary", { name: "The drawer of Load" })).toBeVisible();
      // The browser goes to `#drawer` once the stylesheet is in, and the drawer (`tabindex="-1"`) takes focus there, so a keyboard
      // user lands in it. Until then a focus given to another link is taken back by the drawer: on a loaded runner the link was
      // focused first and Enter fell on the drawer (CI run 47194164105; shown here by delaying the stylesheet 3 s).
      await expect(page.locator("aside#drawer")).toBeFocused();
      await focusThenEnter(page, page.getByRole("link", { name: "All pipelines of this dataset" }));
      await expect(page).toHaveURL(new RegExp(`/studio/pipelines\\?dataset=${DATASET}&view=list$`));
      await expect(page.getByRole("table")).toBeVisible();
    } finally {
      await s.stop();
    }
  });
});
