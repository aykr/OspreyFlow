// The library's `toolMenu` by keyboard, scripts on (UX foundations 1.3.0; 0.7.6 F12; ADR-155; `CLAUDE.md` rule 13), on the sample page built in memory
// (`../uxToolMenuPage.ts`) with the real stylesheets and the module bundled. Keys only: Tab, Shift+Tab, Enter, Space, the arrows, Home, End, Esc.
//   TK1  Tab reaches the button (aria-expanded false); Enter opens the menu next to it, the focus on the first item, aria-expanded true
//   TK2  the arrows and End move among the items; Enter on an action does it, closes the menu and returns the focus to the button
//   TK3  Esc closes it and the focus returns to the button; Tab out closes it and the focus goes on to the next control
//   TK4  the menu opens beside its button (below it), over the content and moving nothing; the end-aligned one ends at its button's right edge
//   TK5  with reduced motion asked for nothing moves; without it the menu appears with a short movement (no longer than 200 ms)
// The same page with scripts off is `../scripts-off/tool-menu.spec.ts`.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { openSample } from "../uxToolMenuPage.js";

async function tabTo(page: Page, target: Locator, limit = 30): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

test.describe("the toolMenu by keyboard, scripts on", () => {
  test.beforeEach(async ({ page }) => {
    await openSample(page, true);
    await page.evaluate(() => {
      for (const b of Array.from(document.querySelectorAll("[data-action]"))) {
        b.addEventListener("click", () => {
          (document.getElementById("said") as HTMLElement).textContent = (b as HTMLElement).dataset.action ?? "";
        });
      }
    });
  });

  test("TK1: Tab reaches the button; Enter opens the menu with the focus on its first item", async ({ page }) => {
    await expect(page.locator("details")).toHaveCount(0);
    const button = page.getByRole("button", { name: "Tools" });
    const menu = page.getByRole("menu", { name: "Tools" });
    await tabTo(page, button);
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
    await expect(menu.getByRole("menuitem")).toHaveCount(4);
  });

  test("TK2: the arrows and End move among the items; Enter on an action does it and the focus returns to the button", async ({ page }) => {
    const button = page.getByRole("button", { name: "Tools" });
    const menu = page.getByRole("menu", { name: "Tools" });
    await tabTo(page, button);
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: "Provenance" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(menu.getByRole("menuitem", { name: "Clear the graph" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(menu.getByRole("menuitem", { name: "Clear the graph" })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(page.locator("#said")).toHaveText("export-chart");
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute("aria-expanded", "false");
  });

  test("TK3: Esc closes it and returns the focus; Tab out closes it and the focus goes on", async ({ page }) => {
    const button = page.getByRole("button", { name: "Tools" });
    const menu = page.getByRole("menu", { name: "Tools" });
    await tabTo(page, button);
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(button).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(menu).toBeHidden();
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("button", { name: "More" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(button).toBeFocused();
  });

  test("TK4: the menu opens under its button, over the page, and moves nothing; the end-aligned one ends at its button's right edge", async ({ page }) => {
    const before = await page.locator("#after").boundingBox();
    const button = page.getByRole("button", { name: "Tools" });
    await button.focus();
    await page.keyboard.press("Enter");
    const b = (await button.boundingBox()) as { x: number; y: number; width: number; height: number };
    const m = (await page.getByRole("menu", { name: "Tools" }).boundingBox()) as { x: number; y: number; width: number; height: number };
    expect(m.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
    expect(m.y).toBeLessThan(b.y + b.height + 24);
    expect(Math.abs(m.x - b.x)).toBeLessThan(4);
    expect(await page.locator("#after").boundingBox()).toEqual(before);
    await page.keyboard.press("Escape");
    const more = page.getByRole("button", { name: "More" });
    await more.focus();
    await page.keyboard.press("Enter");
    const b2 = (await more.boundingBox()) as { x: number; width: number };
    const m2 = (await page.getByRole("menu", { name: "More" }).boundingBox()) as { x: number; width: number };
    expect(Math.abs(m2.x + m2.width - (b2.x + b2.width))).toBeLessThan(4);
  });

  for (const reduce of ["reduce", "no-preference"] as const) {
    test("TK5: the menu's movement (" + reduce + ")", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: reduce });
      await page.getByRole("button", { name: "Tools" }).focus();
      await page.keyboard.press("Enter");
      const s = await page.getByRole("menu", { name: "Tools" }).evaluate((el) => {
        const c = getComputedStyle(el);
        return { name: c.animationName, ms: c.animationDuration.split(",").map((d) => parseFloat(d) * (d.trim().endsWith("ms") ? 1 : 1000)) };
      });
      if (reduce === "reduce") expect(s.name).toBe("none");
      else {
        expect(s.name).not.toBe("none");
        expect(Math.max(...s.ms)).toBeLessThanOrEqual(200);
      }
    });
  }
});
