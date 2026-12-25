// Reports › Reports built in this case: a report's design out as a file, and a file brought in, by keyboard alone, with scripts on and with
// scripts off (0.7.7 item W5; `CLAUDE.md` rule 13). Tab and Enter only (a file is given to the focused file field, as the browser's own
// chooser does): the import page by its button, the file, "See what it would make", the preview, "Make this report", landing on the new
// draft; and a row's "Download its design" by its link, the route's file saved as it names it. The service is started for the `govuk` tree
// against `reportCanvasConduit.ts`, which refuses what the real routes refuse. `../scripts-off/report-canvas-definition.spec.ts` is the
// same walk by links and forms alone.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { REPORT_CANVAS_PAGE, withReportCanvas } from "../dossiersServer.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const DESIGN = ["apiVersion: ospreyflow.io/v1", "kind: ReportDefinition", "metadata:", "  title: Calls to Wing F, by week", "spec:", "  blocks:",
  "  - source: event", "    kind: CALLED", "    view: over_time", "  - source: event", "    kind: CALLED", "    view: table", ""].join("\n");

async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 160; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Tab never reached the target");
}

async function press(page: Page, target: Locator): Promise<void> {
  await tabTo(page, target);
  await page.keyboard.press("Enter");
}

async function bringIn(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${REPORT_CANVAS_PAGE}`);
  await press(page, page.getByRole("button", { name: "Bring in a report from a file" }));
  // C.1 (058): the import page is inside the Reports frame (its h1 is Reports); the page's own heading is the frame's h2.
  await expect(page.getByRole("heading", { level: 2, name: "Bring in a report from a file" })).toBeVisible();
  await expect(page.getByText("A report's design, downloaded from a case here or on another install.")).toBeVisible();
  const field = page.getByLabel("Choose the file");
  await tabTo(page, field);
  await field.setInputFiles({ name: "design.report.yaml", mimeType: "application/octet-stream", buffer: Buffer.from(DESIGN) });
  await press(page, page.getByRole("button", { name: "See what it would make" }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What it would make");
  await expect(page.getByText("A new report in this case, Calls to Wing F, by week. It starts as a draft, and is not published.")).toBeVisible();
  await expect(page.locator("main table tbody tr")).toHaveCount(2);
  await expect(page.getByText("Nothing has been saved yet.")).toBeVisible();
  await press(page, page.getByRole("button", { name: "Make this report" }));
  await expect(page.getByText("The report is made from the file. It is a draft, and is not published.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Calls to Wing F, by week");
}

async function cancelWalk(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${REPORT_CANVAS_PAGE}&import=1`);
  const field = page.getByLabel("Choose the file");
  await tabTo(page, field);
  await field.setInputFiles({ name: "design.report.yaml", mimeType: "application/octet-stream", buffer: Buffer.from(DESIGN) });
  await press(page, page.getByRole("button", { name: "See what it would make" }));
  await press(page, page.getByRole("link", { name: "Cancel" }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Reports");
  await expect(page.getByRole("link", { name: "Calls to Wing F, by week" })).toHaveCount(0);
}

async function download(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${REPORT_CANVAS_PAGE}`);
  const link = page.getByRole("link", { name: "Download its design of Calls around the throw-overs" });
  await tabTo(page, link);
  const saved = page.waitForEvent("download");
  await page.keyboard.press("Enter");
  const file = await saved;
  expect(file.suggestedFilename()).toBe("report-r-calls-v2.report.yaml");
}

test.describe("a report's design out and in, by keyboard", () => {
  test("RDK1: the file brought in and made into a draft", async ({ page }) => {
    await withReportCanvas(assets, (base) => bringIn(page, base));
  });
  test("RDK2: Cancel from the preview leaves the case as it was", async ({ page }) => {
    await withReportCanvas(assets, (base) => cancelWalk(page, base));
  });
  test("RDK3: a row's design downloaded by its link", async ({ page }) => {
    await withReportCanvas(assets, (base) => download(page, base));
  });
  test.describe("with scripts off", () => {
    test.use({ javaScriptEnabled: false });
    test("RDK4: the same three walks", async ({ page }) => {
      await withReportCanvas(assets, (base) => bringIn(page, base));
      await withReportCanvas(assets, (base) => cancelWalk(page, base));
      await withReportCanvas(assets, (base) => download(page, base));
    });
  });
});
