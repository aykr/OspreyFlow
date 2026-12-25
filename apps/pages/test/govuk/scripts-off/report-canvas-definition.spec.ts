// Reports › Reports built in this case, a report's design out and in, with scripts switched off (0.7.7 item W5; `CLAUDE.md` rule 13; ADR-152
// decision 6 and invariant I4): the import button is a link, the file goes in a plain multipart form, the preview is a page, "Make this
// report" a plain form and a 303 to the new draft, and the download a link that saves the route's file. A Viewer is offered none of it.
// The keyboard walk is `../keyboard/report-canvas-definition.spec.ts`.
import { expect, test } from "@playwright/test";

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
test.use({ javaScriptEnabled: false });

const DESIGN = ["apiVersion: ospreyflow.io/v1", "kind: ReportDefinition", "metadata:", "  title: Calls to Wing F, by week", "spec:", "  blocks:",
  "  - source: event", "    kind: CALLED", "    view: over_time", ""].join("\n");

test.describe("a report's design out and in with scripts switched off", () => {
  test("RDO1: the file in by forms alone, then the draft", async ({ page }) => {
    await withReportCanvas(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${REPORT_CANVAS_PAGE}`);
      await page.getByRole("button", { name: "Bring in a report from a file" }).press("Enter");
      await page.getByLabel("Choose the file").setInputFiles({ name: "design.report.yaml", mimeType: "application/octet-stream", buffer: Buffer.from(DESIGN) });
      await page.getByRole("button", { name: "See what it would make" }).press("Enter");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("What it would make");
      await page.getByRole("button", { name: "Make this report" }).press("Enter");
      await expect(page.getByText("The report is made from the file. It is a draft, and is not published.")).toBeVisible();
      expect(page.url()).not.toContain("ReportDefinition");
    });
  });
  test("RDO2: a file the route refuses is said in its words at the field", async ({ page }) => {
    await withReportCanvas(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${REPORT_CANVAS_PAGE}&import=1`);
      await page.getByLabel("Choose the file").setInputFiles({ name: "x.yaml", mimeType: "application/octet-stream", buffer: Buffer.from("kind: Pipeline\n") });
      await page.getByRole("button", { name: "See what it would make" }).press("Enter");
      await expect(page.getByText("The file is not a report definition: its kind is 'Pipeline'").first()).toBeVisible();
      await expect(page.getByRole("link", { name: "The file cannot be imported", exact: false })).toHaveAttribute("href", "#design-file");
    });
  });
  test("RDO3: a Viewer is offered neither the import nor a download", async ({ page }) => {
    await withReportCanvas(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${REPORT_CANVAS_PAGE}`);
      await expect(page.getByRole("link", { name: "Calls around the throw-overs", exact: true })).toBeVisible();
      await expect(page.getByText("Bring in a report from a file")).toHaveCount(0);
      await expect(page.getByText("Download its design")).toHaveCount(0);
    }, "olu");
  });
});
