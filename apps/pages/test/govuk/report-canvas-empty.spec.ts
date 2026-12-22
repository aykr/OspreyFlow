// The report canvas with no blocks, drawn (hand-off 071 item 3; v9 `reportcanvas.html`'s `.cvw`, `.pal` and `.cvarea`): to an editor, the
// palette (270px, v9's `.pal{width:270px}`) at the left of the empty canvas, their tops level, and the canvas a gridded area of its own
// height (v9's `.cvarea{min-height:900px}`) with "Drag a kind of item or event here to start."; a palette entry dragged onto the canvas by
// the mouse asks v9's question for its kind (hand-off 090; it opened the Add a block form before). To a Viewer, the same empty canvas, with no palette.
//
// Which test fails if it is broken (rule 12): no canvas drawn for an empty report, or the palette not beside it -> REL1, REL2;
// a palette entry dropped on the canvas doing nothing -> REL3; a Viewer shown the palette, or no canvas -> REL4.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { CASE, PEOPLE } from "./dossiersConduit.js";
import { withReportCanvas } from "./dossiersServer.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { canvasWorld } from "./reportCanvasConduit.js";
import type { CanvasWorld } from "./reportCanvasConduit.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const EMPTY = `/reports/canvas?case=${CASE}&report=r-empty`;
const SHOTS = process.env["P39_SHOTS"];

function withEmpty(): CanvasWorld {
  const world = canvasWorld();
  world.reports.push({ id: "r-empty", started_by: PEOPLE.alex!.id, published: [], versions: [
    { version: 1, made_by: PEOPLE.alex!.id, made_at: "2026-12-06T10:00:00Z", title: "Untitled report", blocks: [] },
  ] });  // fmt: skip
  return world;
}

async function besideAndLevel(page: Page): Promise<void> {
  const palette = await page.locator("[aria-label='What you can put on the canvas']").boundingBox();
  const canvas = await page.locator("#report-canvas").boundingBox();
  expect(palette, "the palette is drawn").not.toBeNull();
  expect(canvas, "the canvas is drawn").not.toBeNull();
  expect(Math.round(palette!.width), "v9's palette is 270px wide").toBe(270);
  // The page's zoom row (an addition v9 does not draw) sits at the top of the canvas's region, above the canvas: the palette is level with it.
  const region = await page.locator("#report-region").boundingBox();
  expect(Math.abs(palette!.y - region!.y), "palette and the canvas's region tops level").toBeLessThanOrEqual(2);
  expect(canvas!.x, "the canvas is at the palette's right").toBeGreaterThanOrEqual(palette!.x + palette!.width - 1);
  expect(canvas!.height, "the empty canvas has its own height").toBeGreaterThanOrEqual(480);
  expect(canvas!.width, "the canvas takes the rest of the row").toBeGreaterThan(400);
  const grid = await page.locator("#report-canvas").evaluate((e) => getComputedStyle(e).backgroundImage);
  expect(grid, "the empty canvas is gridded, as v9's").toContain("linear-gradient");
}

for (const width of [1024, 1440]) {
  test(`REL1-REL2: at ${width}, an editor's empty report is the palette beside a gridded empty canvas`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withReportCanvas(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${EMPTY}&edit=1`);
      await expect(page.locator("#report-canvas")).toHaveText("Drag a kind of item or event here to start.");
      await besideAndLevel(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/page_empty_edit_${width}.png`, fullPage: true });
    }, "alex", withEmpty());
  });

  test(`REL4: at ${width}, a Viewer reads the same empty canvas, with no palette`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withReportCanvas(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${EMPTY}&edit=1`);
      await expect(page.locator("#report-canvas")).toHaveText("This report has no blocks yet.");
      await expect(page.locator("[aria-label='What you can put on the canvas']")).toHaveCount(0);
      const canvas = await page.locator("#report-canvas").boundingBox();
      expect(canvas!.height, "the empty canvas is drawn").toBeGreaterThanOrEqual(200);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/page_empty_viewer_${width}.png`, fullPage: true });
    }, "olu", withEmpty());
  });
}

test("REL3: a palette entry dragged onto the empty canvas by the mouse opens Add a block with its kind chosen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withReportCanvas(assets, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}${EMPTY}&edit=1`);
    await expect(page.locator(".report-palette__item").first(), "the editing script makes the entries draggable").toHaveAttribute("draggable", "true");
    // By the mouse, as a person drags (the canvas's middle is below the fold at 900px, so the drop is near its top left, where v9's words are).
    const from = await page.locator("[aria-label='What you can put on the canvas'] [data-add-href]", { hasText: "Phone number" }).boundingBox();
    const to = await page.locator("#report-canvas").boundingBox();
    await page.mouse.move(from!.x + 20, from!.y + from!.height / 2);
    await page.mouse.down();
    await page.mouse.move(from!.x + 60, from!.y + from!.height / 2, { steps: 5 });
    await page.mouse.move(to!.x + 120, to!.y + 80, { steps: 10 });
    await page.mouse.up();
    // Hand-off 090: the drop asks v9's question for the kind, as its Add does.
    const dialog = page.getByRole("dialog", { name: "How should Phone number show?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Put it on the canvas" }).click();
    await expect(page.getByText("The block is on the report.")).toBeVisible();
    await expect(page.locator("main section.report-block h2")).toHaveText(["Phone number: a count"]);
  }, "alex", withEmpty());
});

for (const width of [1024, 1440]) {
  test(`REL5: at ${width}, v9's palette entries (the kind, its count, Add) and its question, a modal over the canvas (hand-off 090)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withReportCanvas(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${EMPTY}&edit=1`);
      const entry = page.locator(".report-palette__item", { hasText: "Person" });
      const box = await entry.boundingBox();
      const count = await entry.locator(".report-palette__count").boundingBox();
      const add = await entry.getByRole("button", { name: "Add Person" }).boundingBox();
      // v9's `.pi`: the kind and its count at the left, Add at the right, on one line; the count smaller (`.k{font-size:13px}`).
      expect(count!.x, "the count follows the kind").toBeGreaterThan(box!.x + 20);
      expect(add!.x + add!.width, "Add at the entry's right").toBeGreaterThan(box!.x + box!.width - 16);
      expect(Math.abs((count!.y + count!.height / 2) - (add!.y + add!.height / 2)), "one line").toBeLessThanOrEqual(6);
      expect(add!.height, "Add is a link-sized button, as v9's").toBeLessThanOrEqual(28);
      expect(await entry.locator(".report-palette__count").evaluate((e) => getComputedStyle(e).fontSize)).toBe("13px");
      await entry.getByRole("button", { name: "Add Person" }).click();
      const dialog = page.getByRole("dialog", { name: "How should Person show?" });
      await expect(dialog).toBeVisible();
      const d = await dialog.boundingBox();
      expect(d!.x + d!.width / 2, "the question is in the middle of the window").toBeGreaterThan(width / 2 - 40);
      expect(d!.x + d!.width / 2).toBeLessThan(width / 2 + 40);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/page_picker_dialog_${width}.png`, fullPage: false });
      await page.keyboard.press("Escape");
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/page_picker_${width}.png`, fullPage: true });
      await page.goto(`${base}${EMPTY}&edit=1&source=item&kind=Person#add-a-block`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/page_picker_noscript_${width}.png`, fullPage: true });
    }, "alex", withEmpty());
  });
}
