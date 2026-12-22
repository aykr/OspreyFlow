// The library's `toolsPanel` by keyboard, scripts on (UX foundations 1.7.0; 0.7.6 S.8, D-112; `CLAUDE.md` rule 13), on the sample page built in
// memory (`../uxPartsPage.ts`) with the real stylesheets and `modules/tools-panel.ts` bundled. Keys only: Tab, Shift+Tab, Enter, Space, arrows, Esc.
//   PK1  Tab reaches the panel's button; Enter opens the row; one Tab more lands on the first tool, a second Tab leaves the toolbar
//   PK2  ArrowRight and ArrowLeft move along the tools across the groups, wrapping; Home and End; Shift+Tab back into it lands where it was
//   PK3  Space on a toggle flips aria-pressed; Enter on an action reaches the page; Esc closes the row and the focus is on the button
//   PK4  the row lies in the page's flow under its button: what follows moves down, nothing is covered; the groups are named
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

const at = (page: Page): Promise<string> => page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");

test.describe("the toolsPanel by keyboard, scripts on", () => {
  test.beforeEach(async ({ page }) => {
    await openPart(page, drawPart("toolsPanel", sampleOf("toolsPanel")), "tools-panel.ts", true);
    await page.evaluate(() => {
      document.querySelector("[role=toolbar]")?.addEventListener("click", (e) => {
        (document.getElementById("said") as HTMLElement).textContent = (e.target as HTMLElement).getAttribute("data-action") ?? "";
      });
    });
  });

  test("PK1: Tab reaches the button; Enter opens the row; the toolbar is one Tab stop", async ({ page }) => {
    const button = page.locator("summary", { hasText: "Tools" });
    const bar = page.getByRole("toolbar", { name: "Tools" });
    await tabTo(page, button);
    await expect(bar).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(bar).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(bar.getByRole("button", { name: "Communities" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("#after")).toBeFocused();
  });

  test("PK2: the arrows, Home and End move along the tools across the groups; the toolbar keeps the last tool as its stop", async ({ page }) => {
    const bar = page.getByRole("toolbar", { name: "Tools" });
    await tabTo(page, page.locator("summary", { hasText: "Tools" }));
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight");
    expect(await at(page)).toBe("Ranking");
    for (let i = 0; i < 3; i += 1) await page.keyboard.press("ArrowRight");
    expect(await at(page)).toBe("Grid");
    await page.keyboard.press("End");
    expect(await at(page)).toBe("Clear the graph");
    await page.keyboard.press("ArrowRight");
    expect(await at(page)).toBe("Communities");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(bar.getByRole("button", { name: "Export the chart" })).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(bar.getByRole("button", { name: "Export the chart" })).toBeFocused();
    await page.keyboard.press("Home");
    expect(await at(page)).toBe("Communities");
  });

  test("PK3: Space flips a toggle; Enter on an action reaches the page; Esc closes the row and returns the focus", async ({ page }) => {
    const bar = page.getByRole("toolbar", { name: "Tools" });
    const button = page.locator("summary", { hasText: "Tools" });
    await tabTo(page, button);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    const communities = bar.getByRole("button", { name: "Communities" });
    await expect(communities).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Space");
    await expect(communities).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await expect(page.locator("#said")).toHaveText("clear-graph");
    await page.keyboard.press("Escape");
    await expect(bar).toBeHidden();
    await expect(button).toBeFocused();
  });

  test("PK4: the open row lies in the flow under its button, moving what follows down; its groups are named", async ({ page }) => {
    const before = (await page.locator("#after").boundingBox()) as { y: number };
    const button = page.locator("summary", { hasText: "Tools" });
    await button.focus();
    await page.keyboard.press("Enter");
    const b = (await button.boundingBox()) as { y: number; height: number };
    const bar = page.getByRole("toolbar", { name: "Tools" });
    const r = (await bar.boundingBox()) as { y: number; height: number };
    expect(r.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
    const after = (await page.locator("#after").boundingBox()) as { y: number };
    expect(after.y).toBeGreaterThan(before.y);
    expect(after.y).toBeGreaterThanOrEqual(r.y + r.height - 1);
    for (const name of ["Show", "Arrange", "Links", "Files", "Graph"]) await expect(bar.getByRole("group", { name })).toBeVisible();
  });
});
