// The library's `canvasFind` by keyboard, scripts on (UX foundations 1.7.0; 0.7.6 S.8, D-112; `CLAUDE.md` rule 13), on the sample page built in
// memory (`../uxPartsPage.ts`) with the real stylesheets and `modules/canvas-find.ts` bundled; the sample page answers the find as a canvas would.
//   FK1  Tab reaches "Find on the graph" (aria-expanded false); Enter opens it with the focus in the box
//   FK2  typing and Enter says the matches in words; Enter again goes to the next, Shift+Enter back; Tab to Next and Previous, which step too
//   FK3  Esc closes it, the focus back on "Find on the graph", the box cleared; Close by keyboard does the same
//   FK4  nothing matching, and an empty box, are said in words in the status line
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

test.describe("the canvasFind by keyboard, scripts on", () => {
  test.beforeEach(async ({ page }) => {
    await openPart(page, drawPart("canvasFind", sampleOf("canvasFind")), "canvas-find.ts", true);
    await page.evaluate(() => {
      const root = document.querySelector("[data-canvas-find]") as HTMLElement;
      const items = ["Alpha Road", "Alpha Street", "Alpha Way", "Beta Lane"];
      root.addEventListener("canvas-find", (e) => {
        const d = (e as CustomEvent<{ query: string; answer: (l: string[]) => void }>).detail;
        d.answer(items.filter((i) => i.toLowerCase().includes(d.query.toLowerCase())));
      });
      root.addEventListener("canvas-find-show", (e) => {
        (document.getElementById("said") as HTMLElement).textContent = "shown " + (e as CustomEvent<{ label: string }>).detail.label;
      });
    });
  });

  test("FK1: Tab reaches the button; Enter opens the find with the focus in the box", async ({ page }) => {
    const open = page.getByRole("button", { name: "Find on the graph" });
    await tabTo(page, open);
    await expect(open).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("searchbox", { name: "Find an item on this graph" })).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("searchbox", { name: "Find an item on this graph" })).toBeFocused();
    await expect(page.getByRole("search", { name: "Find an item on this graph" })).toBeVisible();
  });

  test("FK2: the matches are said in words; Enter again and Shift+Enter step, as do Next and Previous", async ({ page }) => {
    const status = page.getByRole("status");
    await tabTo(page, page.getByRole("button", { name: "Find on the graph" }));
    await page.keyboard.press("Enter");
    await page.keyboard.type("alpha");
    await page.keyboard.press("Enter");
    await expect(status).toHaveText("3 items in this case match. Showing 1 of 3: Alpha Road.");
    await expect(page.locator("#said")).toHaveText("shown Alpha Road");
    await page.keyboard.press("Enter");
    await expect(status).toHaveText("3 items in this case match. Showing 2 of 3: Alpha Street.");
    await page.keyboard.press("Shift+Enter");
    await expect(status).toHaveText("3 items in this case match. Showing 1 of 3: Alpha Road.");
    await page.keyboard.press("Shift+Enter");
    await expect(status).toHaveText("3 items in this case match. Showing 3 of 3: Alpha Way.");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Previous" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(status).toHaveText("3 items in this case match. Showing 2 of 3: Alpha Street.");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Next" })).toBeFocused();
    await page.keyboard.press("Space");
    await expect(status).toHaveText("3 items in this case match. Showing 3 of 3: Alpha Way.");
    await expect(page.locator("#said")).toHaveText("shown Alpha Way");
  });

  test("FK3: Esc closes it and returns the focus, the box cleared; Close by keyboard does the same", async ({ page }) => {
    const open = page.getByRole("button", { name: "Find on the graph" });
    const box = page.getByRole("searchbox", { name: "Find an item on this graph" });
    await tabTo(page, open);
    await page.keyboard.press("Enter");
    await page.keyboard.type("beta");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Found in this case: Beta Lane.");
    await page.keyboard.press("Escape");
    await expect(box).toBeHidden();
    await expect(open).toBeFocused();
    await expect(open).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    await expect(box).toHaveValue("");
    await tabTo(page, page.getByRole("button", { name: "Close" }), 6);
    await page.keyboard.press("Enter");
    await expect(box).toBeHidden();
    await expect(open).toBeFocused();
  });

  test("FK4: nothing matching and an empty box are said in words", async ({ page }) => {
    await tabTo(page, page.getByRole("button", { name: "Find on the graph" }));
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Type a name, number, registration or place.");
    await page.keyboard.type("zebra");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Nothing on the graph matches “zebra”. To look further, use Search this case at the top.");
    await expect(page.getByRole("button", { name: "Next" })).toBeHidden();
  });
});
