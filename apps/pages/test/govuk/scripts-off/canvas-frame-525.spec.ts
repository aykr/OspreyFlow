// The other canvases in the shared frame, with scripts switched off (0.7.6 item 5.25; ADR-155 decision 5, a scripts-off route, and decision
// 6: "without scripts the button is not offered"): on each canvas 5.25 brought in, nothing of the frame is offered (no row, no full screen,
// no keys' words, nothing claimed for the camera), and the page's own way to the task stays: the Matrix, the tables, the forms, the
// picture and its points, the corners box, the chart and its table. CI only, as `../keyboard/canvas-frame-525.spec.ts`.
//
// Which test fails if it is broken (rule 12): a row, full screen or the keys' words drawn by the server where only the script does them,
// or the scripts-off route lost -> FO1 to FO8.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { recording } from "../../kit/page.js";
import { scriptsOffWalk } from "../canvasFrame525Walk.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { previewPerson } from "../previewGraphWalk.js";
import { withRuleArea } from "../ruleAreaServer.js";
import { SMALL_PATH, openView, withSavedView } from "../savedViewServer.js";
import { FRESH_PATH, openSites, withSites } from "../sitesServer.js";
import { VERIFY_PERSON } from "../studioVerifyWalk.js";
import { readWithoutScripts, seedGraph } from "../studioVerifyGraphWalk.js";
import { withStudio } from "../studioServer.js";
import { CASE_ID, openTimeline, withTimeline } from "../timelineServer.js";
import { mapper } from "../../support/mapStepFixture.js";
import { DATASET, PIPELINE_ID, startEditorService } from "../../support/pipelineEditorConduit.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test("FO1: a saved view: no row and no full screen; the Matrix is the view", async ({ page }) => {
  await withSavedView(assets, async ({ base }) => {
    await openView(page, base, SMALL_PATH);
    await expect(page.locator("#saved-view-graph")).toBeHidden();
    await scriptsOffWalk(page, page.locator("#matrix-entities"));
  });
});

test("FO2: Verify's graph: no row and no full screen; the sentence and the tables", ({ page }) =>
  withStudio(
    assets,
    async (base, conduit) => {
      seedGraph(conduit);
      await readWithoutScripts(page, base, conduit);
      await scriptsOffWalk(page, page.locator("#verify-graph-scripts-off"));
    },
    VERIFY_PERSON,
  ));

async function onEditor(page: Page, person: Parameters<typeof startEditorService>[1], path: string, run: () => Promise<void>): Promise<void> {
  const s = await startEditorService(assets, person);
  try {
    await page.goto(`${s.base}/session/sign-in`);
    await page.goto(`${s.base}${path}`);
    await run();
  } finally {
    await s.stop();
  }
}
test("FO3: the Preview graph: the row drawn hidden, no full screen; the sentence and the tables", ({ page }) =>
  onEditor(page, previewPerson(), `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&item=1&view=preview`, () => scriptsOffWalk(page, page.locator(".preview-graph__fallback"))));
test("FO4: the Map step's template: the row drawn hidden, no full screen; the sentence and the forms", ({ page }) =>
  onEditor(page, mapper(), `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=map&item=delivery`, async () => {
    await scriptsOffWalk(page, page.locator(".map-template__fallback"));
    await expect(page.getByRole("button", { name: "Bind delivered_at", exact: true })).toBeVisible();
  }));

test("FO5: a site plan: no map, no row; the picture with its grid and the table of its points", async ({ page }) => {
  await withSites(assets, async ({ base }) => {
    await openSites(page, base);
    await expect(page.locator("#site-plan-map")).toBeHidden();
    await scriptsOffWalk(page, page.locator("#site-plan-points"));
  });
});
test("FO6: Add a site's pinning: no map, no row; the plan to press and the typed places", async ({ page }) => {
  await withSites(assets, async ({ base }) => {
    await openSites(page, base, `${FRESH_PATH}&pin=1`);
    await expect(page.locator("#site-pin-map")).toBeHidden();
    await scriptsOffWalk(page, page.locator('input[name="p1where"]'));
  });
});

test("FO7: a rule's area: no map, no row; the corners box does the work", async ({ page }) => {
  await withRuleArea(assets, recording("rule-editor"), async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}/rules?case=case-b4&draft=rule-ed-1&link=at_location`);
    await expect(page.locator("#case-map")).toBeHidden();
    await scriptsOffWalk(page, page.locator("#corners"));
  });
});

test("FO8: the Timeline chart: drawn whole at its column's width, no row, no stop; its table follows", async ({ page }) => {
  await withTimeline(assets, async (base) => {
    await openTimeline(page, base, CASE_ID);
    // An image, or a group when each event is its own link mark (UX10d, v9's lanes): the chart is named either way.
    await expect(page.getByRole("img", { name: "Events over time" }).or(page.getByRole("group", { name: "Events over time" }))).toBeVisible();
    await expect(page.locator("[data-timeline-canvas]")).not.toHaveAttribute("tabindex", /.*/);
    // The counts table is a native details, closed until asked (the page says "Counts table"): open it as a reader does, with no script.
    await page.locator("details.app-timeline__counts > summary").click();
    await scriptsOffWalk(page, page.getByRole("table", { name: "Events in each period" }));
  });
});
