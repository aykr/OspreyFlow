// izi 010 (p38, p39): on Figures the rule choice is one row of radios and the periods one row of links, so the first alert figure starts on
// the first screen at 1440x900; on the report list a Published badge is the row's own size. Failed first on the old markup and CSS.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { CASE, withViewer } from "./viewerWorld.js";
import { withReportCanvas } from "./dossiersServer.js";
import { reportsSeed } from "./reportsSeed.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test("RF1: Figures' rule choice and period choice are each one row of segments, and the figures follow", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withViewer(assets, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}/reports?case=${CASE}`);
    // izi 019 (p38): the rule and the period are each a segmented choice; each group's segments share one row.
    await page.locator("details.app-filters summary").click();
    const groups = page.locator(".app-figures__filter .app-segmented");
    expect(await groups.count()).toBe(2);
    for (let g = 0; g < 2; g += 1) {
      const tops = await groups.nth(g).locator(".govuk-radios__item").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      expect(tops.length).toBeGreaterThan(1);
      expect(new Set(tops).size, `group ${g} on one row`).toBe(1);
    }
    // izi 019: the first figure heading is no longer on the first screen at 1440x900: the segmented choices (pattern 9) are taller than the
    // links they replace, and their labels squeeze until uxf 014 fixes the pattern (the owner ruled that a known pattern 9 item).
    expect(await page.getByText("Open alerts by source and age").first().count()).toBe(1);
  });
});

test("RF4 (izi 034): Figures' filter form is the shared filters panel, closed until opened, with the rule and period choices inside it and the first figure on the first screen again", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withViewer(assets, async (base) => {
    await page.goto(base + "/session/sign-in");
    await page.goto(base + "/reports?case=" + CASE);
    const panel = page.locator("details.app-filters");
    await expect(panel).toHaveCount(1);
    await expect(panel).not.toHaveAttribute("open", "");
    await expect(panel.locator(".app-figures__filter")).toHaveCount(1);
    // The first figure's heading is on the first screen with the panel closed.
    const heading = await page.getByText("Open alerts by source and age").first().boundingBox();
    expect(heading?.y ?? 9999, "the first figure starts on the first screen").toBeLessThan(900);
    // The panel's summary is reached by Tab and opened by Enter; the segmented choices keep their names and one row.
    await panel.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(panel).toHaveAttribute("open", "");
    const groups = panel.locator(".app-segmented");
    expect(await groups.count()).toBe(2);
    await expect(panel.locator('input[name="rule"]').first()).toBeVisible();
    await expect(panel.locator('input[name="weeks"]').first()).toBeVisible();
    await expect(panel.getByRole("button", { name: "Show" })).toBeVisible();
  });
});

test("RF2: a report's Published badge is no larger than the row's own text", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withReportCanvas(assets, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}/reports/canvas?case=c-fenwick`);
    const tag = await page.locator("#reports-table .govuk-tag").first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    const cell = await page.locator("#reports-table td").first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(tag).toBeLessThanOrEqual(cell);
  }, "alex", reportsSeed());
});

test("RF3: an opened report's title and its version line share one row", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withReportCanvas(assets, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}/reports/canvas?case=c-fenwick`);
    await page.getByRole("link", { name: "Throw-over weeks" }).first().click();
    const h = await page.getByRole("heading", { level: 1 }).boundingBox();
    const line = await page.locator(".app-report-head__line").boundingBox();
    expect(h).not.toBeNull();
    expect(line).not.toBeNull();
    expect(Math.abs((h?.y ?? 0) + (h?.height ?? 0) - ((line?.y ?? 0) + (line?.height ?? 0)))).toBeLessThan(12);
  }, "alex", reportsSeed());
});

// Hand-off 111/112 (D-331, D-333; p39, the owner: "the item picker is missing"): v9's `reportcanvas.html` draws the palette only while
// editing, and gets there by an Edit button in the read view's title row; in Edit its title row is one line (the title, an "Editing" tag,
// Done), so Kinds of item, Kinds of event and Dossiers start near the top. Failed first on 0a6f9ec83: Edit a small link; the palette under
// Done and the Change the title form (554px at 1440, 623px at 1024).
//
// Which test fails if it is broken (rule 12): Edit not a button in the title row, or offered to a Viewer -> RCE1; the Edit title row not one
// line, the palette starting below the title row's foot, or Change the title above the canvas -> RCE2.
const THROW = "/reports/canvas?case=c-fenwick&report=r-throw";

test("RCE1: a report's read view offers Edit as a secondary button in its title row, to an editor only", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withReportCanvas(assets, async (base) => {
    await page.goto(base + "/session/sign-in");
    await page.goto(base + THROW);
    const edit = page.locator(".app-report-head").getByRole("button", { name: "Edit Throw-over weeks" });
    await expect(edit).toHaveCount(1);
    await expect(edit).toHaveClass(/govuk-button--secondary/);
    await expect(edit).toHaveAttribute("href", /&edit=1$/);
    const h = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    const b = (await edit.boundingBox())!;
    expect(b.y, "Edit is in the title's row").toBeLessThan(h.y + h.height);
    expect(b.y + b.height, "Edit is in the title's row").toBeGreaterThan(h.y);
  }, "alex", reportsSeed());
  await withReportCanvas(assets, async (base) => {
    await page.goto(base + "/session/sign-in");
    await page.goto(base + THROW);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Throw-over weeks");
    await expect(page.locator(".app-report-head").getByRole("button", { name: /^Edit/ })).toHaveCount(0);
    await expect(page.locator(".app-report-head").getByRole("link", { name: /^Edit/ })).toHaveCount(0);
  }, "olu", reportsSeed());
});

for (const width of [1440, 1024]) {
  test("RCE2: at " + width + ", Edit's title row is one line (the title, Editing, Done) and the palette starts under it, Change the title below the canvas", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withReportCanvas(assets, async (base) => {
      await page.goto(base + "/session/sign-in");
      await page.goto(base + THROW + "&edit=1");
      const head = page.locator(".app-report-head");
      await expect(head.getByText("Editing", { exact: true })).toHaveCount(1);
      const done = head.getByRole("button", { name: "Done", exact: true });
      await expect(done).toHaveAttribute("href", /report=r-throw$/);
      const h = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
      const d = (await done.boundingBox())!;
      expect(d.y, "Done is in the title's row").toBeLessThan(h.y + h.height);
      const row = (await head.boundingBox())!;
      const palette = (await page.locator("[aria-label='What you can put on the canvas']").boundingBox())!;
      // Under the title row: at most the one-line hint (with the script) and the gaps between.
      expect(palette.y - (row.y + row.height), "the palette starts just under the title row").toBeLessThan(120);
      const firstKind = (await page.locator(".report-palette__item").first().boundingBox())!;
      expect(firstKind.y + firstKind.height, "the first kind is high on the first screen (at 1024 the case tabs wrap to a row of their own)").toBeLessThan(700);
      const canvas = (await page.locator("#report-canvas").boundingBox())!;
      const title = (await page.getByLabel("Change the title").boundingBox())!;
      expect(title.y, "Change the title is below the canvas").toBeGreaterThan(canvas.y);
    }, "alex", reportsSeed());
  });
}
