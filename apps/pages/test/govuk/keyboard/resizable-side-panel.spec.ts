// The library's `resizableSidePanel` by keyboard, scripts on (UX foundations 1.7.0; 0.7.6 S.8, D-112; `CLAUDE.md` rule 13), on the sample page
// built in memory (`../uxPartsPage.ts`) with the real stylesheets and `modules/resizable-side-panel.ts` bundled: a canvas and the column beside it.
//   SK1  Tab reaches the column's edge, then Narrow, then Hide; the column stands to the right of the canvas at its width
//   SK2  the arrows on the edge change the column's drawn width and the canvas's by the same amount; Home and End go to the limits
//   SK3  Space on Narrow narrows the drawn column to 300px (aria-pressed true); again, it is as wide as it was
//   SK4  Enter on Hide hides the column, the canvas takes the room, the focus is on Show; Enter on Show brings it back, the focus on Hide
//   SK5  the width and the hidden state are kept across a reload (`keep`); at 900px and under the column stacks under the canvas, no edge
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { drawPart, openPart, sampleOf } from "../uxPartsPage.js";

async function tabTo(page: Page, target: Locator, limit = 30): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

const BODY = '<div id="row" style="height:300px"><div id="canvas" style="background:#f3f2f1"><p>The canvas</p></div>' + drawPart("resizableSidePanel", sampleOf("resizableSidePanel")) + "</div>";
const widthOf = async (l: Locator): Promise<number> => Math.round(((await l.boundingBox()) as { width: number }).width);

test.describe("the resizableSidePanel by keyboard, scripts on", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openPart(page, BODY, "resizable-side-panel.ts", true);
  });

  test("SK1: Tab reaches the edge, Narrow and Hide in turn; the column stands right of the canvas at its width", async ({ page }) => {
    const side = page.getByRole("region", { name: "Side column" });
    const edge = page.getByRole("separator", { name: "Resize the side column" });
    await tabTo(page, edge);
    await expect(edge).toHaveAttribute("aria-valuenow", "380");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Narrow the side column" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Hide the side column" })).toBeFocused();
    expect(await widthOf(side)).toBe(380);
    const c = (await page.locator("#canvas").boundingBox()) as { x: number; width: number };
    const s = (await side.boundingBox()) as { x: number };
    expect(s.x).toBeGreaterThanOrEqual(c.x + c.width - 1);
  });

  test("SK2: the arrow keys on the edge resize the drawn column, the canvas taking the rest; Home and End go to the limits", async ({ page }) => {
    const side = page.getByRole("region", { name: "Side column" });
    const edge = page.getByRole("separator", { name: "Resize the side column" });
    const canvas = page.locator("#canvas");
    const before = await widthOf(canvas);
    await tabTo(page, edge);
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    expect(await widthOf(side)).toBe(420);
    expect(await widthOf(canvas)).toBe(before - 40);
    await expect(edge).toHaveAttribute("aria-valuenow", "420");
    await page.keyboard.press("ArrowRight");
    expect(await widthOf(side)).toBe(400);
    await page.keyboard.press("Home");
    expect(await widthOf(side)).toBe(240);
    await page.keyboard.press("End");
    expect(await widthOf(side)).toBe(560);
  });

  test("SK3: Space on Narrow narrows the drawn column; again, it is as wide as it was", async ({ page }) => {
    const side = page.getByRole("region", { name: "Side column" });
    const narrow = page.getByRole("button", { name: "Narrow the side column" });
    await tabTo(page, narrow);
    await page.keyboard.press("Space");
    await expect(narrow).toHaveAttribute("aria-pressed", "true");
    expect(await widthOf(side)).toBe(300);
    await page.keyboard.press("Space");
    await expect(narrow).toHaveAttribute("aria-pressed", "false");
    expect(await widthOf(side)).toBe(380);
  });

  test("SK4: Hide hides it and the focus goes to Show; Show brings it back and the focus goes to Hide", async ({ page }) => {
    const side = page.getByRole("region", { name: "Side column" });
    const hide = page.getByRole("button", { name: "Hide the side column" });
    const show = page.getByRole("button", { name: "Show the side column" });
    const canvas = page.locator("#canvas");
    const before = await widthOf(canvas);
    await expect(show).toBeHidden();
    await tabTo(page, hide);
    await page.keyboard.press("Enter");
    await expect(side).toBeHidden();
    await expect(show).toBeFocused();
    // The canvas takes the column's room, less what Show takes beside it (its width and its 8px margin).
    expect(Math.abs((await widthOf(canvas)) + (await widthOf(show)) + 8 - (before + 380))).toBeLessThanOrEqual(2);
    await page.keyboard.press("Enter");
    await expect(side).toBeVisible();
    await expect(hide).toBeFocused();
    await expect(show).toBeHidden();
  });

  test("SK5: the width and the hidden state are kept across a reload; a narrow screen stacks the column under the canvas, with no edge", async ({ page }) => {
    const edge = page.getByRole("separator", { name: "Resize the side column" });
    await tabTo(page, edge);
    await page.keyboard.press("End");
    await page.reload();
    await expect(page.getByRole("separator", { name: "Resize the side column" })).toHaveAttribute("aria-valuenow", "560");
    expect(await widthOf(page.getByRole("region", { name: "Side column" }))).toBe(560);
    await page.setViewportSize({ width: 800, height: 800 });
    const c = (await page.locator("#canvas").boundingBox()) as { y: number; height: number };
    const s = (await page.getByRole("region", { name: "Side column" }).boundingBox()) as { y: number };
    expect(s.y).toBeGreaterThanOrEqual(c.y + c.height - 1);
    await expect(page.getByRole("separator")).toBeHidden();
  });
});
