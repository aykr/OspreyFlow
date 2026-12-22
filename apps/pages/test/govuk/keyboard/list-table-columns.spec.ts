// Adjustable column widths in the library's table pattern, by keyboard and by pointer, scripts on (adviser hand-off 059, D-239; `CLAUDE.md`
// rule 13), on the sample page built in memory (`../uxPartsPage.ts`) with the real stylesheets and `modules/list-table-columns.ts` bundled:
// the `listTable` contract sample (four columns, kept as `submitted-items`).
//   LK1  Tab reaches the first column's handle, which shows the focus ring; ArrowRight widens the drawn column by 20px; the width is kept
//        across a reload; Reset column widths gives the table its own widths back, forgets them, and the focus goes to the first handle
//   LK2  ArrowLeft, pressed many times, stops at the column's minimum: the drawn column is never narrower
//   LK3  a mouse drag on a handle widens its column by the distance dragged
//   LK4  a table widened past its column scrolls inside its own frame, never the page
//   LK5  with reduced motion asked for, nothing on the table has a transition or an animation
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import nunjucks from "nunjucks";

import { packTemplateFolders } from "../../../server/pack.js";
import { drawPart, openPart, sampleOf } from "../uxPartsPage.js";

const SAMPLE = sampleOf("listTable");
const MIN = (SAMPLE["columns"] as { min: number } | undefined)?.min ?? NaN;
const BODY = drawPart("listTable", SAMPLE);

async function tabTo(page: Page, target: Locator, limit = 30): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

const widthOf = async (l: Locator): Promise<number> => Math.round(((await l.boundingBox()) as { width: number }).width);
const header = (page: Page, name: string): Locator => page.getByRole("columnheader", { name, exact: true }); // exact: the handle inside a header does not change the header's own name

test.describe("the table pattern's column widths, scripts on", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await openPart(page, BODY, "list-table-columns.ts", true);
  });

  test("LK1: a handle by keyboard: the focus ring, ArrowRight widens the column, kept on reload, Reset gives it back", async ({ page }) => {
    const what = header(page, "What");
    const before = await widthOf(what);
    const handle = page.getByRole("separator", { name: "Resize column What" });
    await tabTo(page, handle);
    const ring = await handle.evaluate((el) => getComputedStyle(el).outlineStyle + " " + getComputedStyle(el).outlineWidth);
    expect(ring).toBe("solid 3px");
    await expect(page.getByRole("button", { name: "Reset column widths" })).toBeHidden();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    expect(Math.abs((await widthOf(what)) - (before + 40))).toBeLessThanOrEqual(1);
    expect(Math.abs(Number(await handle.getAttribute("aria-valuenow")) - (before + 40))).toBeLessThanOrEqual(1);
    await page.reload();
    expect(Math.abs((await widthOf(header(page, "What"))) - (before + 40))).toBeLessThanOrEqual(1);
    const reset = page.getByRole("button", { name: "Reset column widths" });
    await tabTo(page, reset);
    await page.keyboard.press("Enter");
    expect(await widthOf(header(page, "What"))).toBe(before);
    await expect(page.getByRole("separator", { name: "Resize column What" })).toBeFocused();
    await expect(reset).toBeHidden();
    expect(await page.evaluate(() => window.localStorage.getItem("ospreyflow.columns.submitted-items"))).toBeNull();
  });

  test("LK2: ArrowLeft many times stops at the column's minimum", async ({ page }) => {
    const handle = page.getByRole("separator", { name: "Resize column Added by" });
    await tabTo(page, handle);
    for (let i = 0; i < 40; i += 1) await page.keyboard.press("ArrowLeft");
    await expect(handle).toHaveAttribute("aria-valuenow", String(MIN));
    expect(await widthOf(header(page, "Added by"))).toBe(MIN);
    await page.keyboard.press("Home");
    expect(await widthOf(header(page, "Added by"))).toBe(MIN);
  });

  test("LK3: a mouse drag on a handle widens its column by the distance dragged", async ({ page }) => {
    const col = header(page, "Where it stands");
    const before = await widthOf(col);
    const box = (await page.getByRole("separator", { name: "Resize column Where it stands" }).boundingBox()) as { x: number; y: number; width: number; height: number };
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2, { steps: 3 });
    await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 3 });
    await page.mouse.up();
    expect(Math.abs((await widthOf(col)) - (before + 60))).toBeLessThanOrEqual(1);
  });

  test("LK4: a table widened past its column scrolls inside its own frame, never the page", async ({ page }) => {
    const handle = page.getByRole("separator", { name: "Resize column What" });
    await tabTo(page, handle);
    await page.keyboard.press("End");
    const frame = page.getByRole("group", { name: "Submitted items, scrolls sideways" });
    const sizes = await frame.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(sizes.scroll).toBeGreaterThan(sizes.client);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
});

// The shape the alert queue and hotlists draw: the `table` atom inside `listTableFrame`, a cell whose words never wrap (found by the 059
// pictures: there the drawn width fell short of the width said, and a drag barely moved a column).
const ATOM_BODY = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true }).renderString(
  '{% from "ui/listTable.njk" import listTableFrame %}{% from "ui/table.njk" import table %}{% call listTableFrame("Alerts, scrolls sideways") %}{{ table(t) }}{% endcall %}',
  {
    t: {
      caption: "Alerts",
      head: [{ text: "Alert" }, { text: "Kind" }, { text: "Severity" }, { text: "Graph" }],
      rows: [[{ text: "A hotlisted identifier appeared" }, { text: "Hotlist" }, { text: "High" }, { text: "Show on the graph for a hotlisted identifier that appeared", nowrap: true }]],
    },
  },
);

test.describe("the table pattern's column widths on a table drawn with the table atom inside the frame", () => {
  test("LK6: by keyboard and by mouse the drawn column is the width said, though another column's words never wrap", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await openPart(page, ATOM_BODY, "list-table-columns.ts", true);
    const handle = page.getByRole("separator", { name: "Resize column Alert" });
    const before = await widthOf(header(page, "Alert"));
    await tabTo(page, handle);
    for (let i = 0; i < 8; i += 1) await page.keyboard.press("ArrowRight");
    expect(Math.abs(Number(await handle.getAttribute("aria-valuenow")) - (before + 160))).toBeLessThanOrEqual(1);
    expect(Math.abs((await widthOf(header(page, "Alert"))) - (before + 160))).toBeLessThanOrEqual(1);
    const kind = header(page, "Kind");
    const was = await widthOf(kind);
    const box = (await page.getByRole("separator", { name: "Resize column Kind" }).boundingBox()) as { x: number; y: number; width: number; height: number };
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 100, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    expect(Math.abs((await widthOf(kind)) - (was + 100))).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
});

test.describe("the table pattern's column widths, reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("LK5: nothing on the table moves", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await openPart(page, BODY, "list-table-columns.ts", true);
    await tabTo(page, page.getByRole("separator", { name: "Resize column What" }));
    await page.keyboard.press("ArrowRight");
    const moving = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>(".app-list-table, .app-list-table *"))
        .map((el) => getComputedStyle(el))
        .filter((s) => s.transitionDuration.split(",").some((d) => parseFloat(d) > 0) || s.animationName !== "none").length,
    );
    expect(moving).toBe(0);
  });
});
