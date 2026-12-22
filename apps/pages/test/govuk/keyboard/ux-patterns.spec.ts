// The library's patterns by keyboard alone, scripts on (UX foundations 1.4.0; 0.7.6 F7, F8; `CLAUDE.md` rule 13): the send-to-dossier dialog
// and the selection bar on the sample page built in memory (`../uxPatternsPage.ts`), with the real stylesheets and the modules bundled. No
// `page.mouse`, no `.click()`, no script's focus: Tab, Shift+Tab, Enter, Space, the arrows and Esc.
//   UP1  sendToDossier: Tab reaches the opener; Enter opens it named, the focus on the first dossier; the arrows choose another; Tab reaches
//        Send then Cancel and wraps to the chosen dossier, Shift+Tab back to Cancel; Esc closes and the focus returns; Enter on Cancel does
//        too; Enter on Send posts the choice with the anti-forgery token
//   UP2  selectionBar: the count is the pressed toggles'; Space on a toggle changes it and the live status says it; Enter on Clear lets them
//        all go, hides the bar and puts the focus on the first toggle; the bar is sticky at the bottom, white on black
//   UP3  with reduced motion asked for, and without, nothing in them moves (no transition, no animation)
// The same page with scripts off is `../scripts-off/ux-patterns.spec.ts`.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { ORIGIN, PLAIN_PATH, openSample } from "../uxPatternsPage.js";

async function tabTo(page: Page, target: Locator, limit = 30): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

test.describe("the library's patterns by keyboard, scripts on", () => {
  test.beforeEach(async ({ page }) => {
    await openSample(page, true);
  });

  test("UP1: the send-to-dossier dialog opens on the first dossier, keeps the focus, closes back to its opener, and posts the choice", async ({ page }) => {
    const opener = page.locator("main > button[aria-haspopup=dialog]");
    const dialog = page.getByRole("dialog", { name: "Send to a dossier" });
    await expect(page.locator("a[data-dialog-opener]")).toHaveCount(0);
    await expect(dialog).toBeHidden();
    await tabTo(page, opener);
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    const first = dialog.getByRole("radio", { name: "A family network on Wing F organises the throw-overs" });
    const second = dialog.getByRole("radio", { name: "Ryan Vance runs the handset supply on Wing F" });
    await expect(first).toBeFocused();
    await expect(first).toBeChecked();
    await expect(dialog.getByRole("group", { name: "Which dossier" })).toBeVisible();
    await expect(dialog.getByText("The dossier takes at least the highest marking of what it cites: OFFICIAL. Nothing is added to the case's data.")).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await expect(second).toBeFocused();
    await expect(second).toBeChecked();
    const send = dialog.getByRole("button", { name: "Send", exact: true });
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    await page.keyboard.press("Tab");
    await expect(send).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(cancel).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(second).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(cancel).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Shift+Tab");
    await expect(cancel).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await page.keyboard.press("Space");
    await expect(dialog).toBeVisible();
    // Opened again, the focus is on the dossier still chosen.
    await expect(second).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(dialog.getByRole("radio", { name: "A new dossier" })).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(send).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + PLAIN_PATH);
    await expect(page.locator("#posted")).toHaveText("_csrf=sample-anti-forgery-token&answer=turn-2&dossier=new");
  });

  test("UP2: the selection bar counts the pressed toggles, says a change, and Clear lets them all go", async ({ page }) => {
    const bar = page.getByRole("region", { name: "Selected answers" });
    const status = page.locator("[data-selection-status]");
    await expect(bar).toBeVisible();
    await expect(bar).toContainText("1 answer selected");
    const look = await bar.evaluate((el) => {
      const s = getComputedStyle(el);
      return { position: s.position, bottom: s.bottom, background: s.backgroundColor, colour: s.color, display: s.display };
    });
    expect(look).toEqual({ position: "sticky", bottom: "0px", background: "rgb(11, 12, 12)", colour: "rgb(255, 255, 255)", display: "flex" });
    const two = page.getByRole("button", { name: "Answer 2", exact: true });
    await tabTo(page, two);
    await page.keyboard.press("Space");
    await expect(two).toHaveAttribute("aria-pressed", "true");
    await expect(bar).toContainText("2 answers selected");
    await expect(status).toHaveText("2 answers selected");
    await expect(status).toHaveAttribute("aria-live", "polite");
    const clear = bar.getByRole("link", { name: "Clear" });
    await tabTo(page, clear);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + "/sample");
    await expect(bar).toBeHidden();
    await expect(status).toHaveText("0 answers selected");
    await expect(page.locator("#answers button[aria-pressed=true]")).toHaveCount(0);
    const one = page.getByRole("button", { name: "Answer 1", exact: true });
    await expect(one).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(bar).toBeVisible();
    await expect(bar).toContainText("1 answer selected");
    await tabTo(page, bar.getByRole("button", { name: "Send to a dossier" }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + PLAIN_PATH + "?answer=turn-1");
  });
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test.describe(`the library's patterns with reduced motion ${reducedMotion}`, () => {
    test.use({ reducedMotion });
    test(`UP3: nothing in them moves (${reducedMotion})`, async ({ page }) => {
      await openSample(page, true);
      await page.locator("main > button[aria-haspopup=dialog]").focus();
      await page.keyboard.press("Enter");
      const moving = await page.evaluate(() =>
        Array.from(document.querySelectorAll(".app-send-dossier, .app-send-dossier *, .app-dialog, .app-dialog *, .app-selection, .app-selection *"))
          .map((el) => getComputedStyle(el))
          .filter((s) => s.animationName !== "none" || s.transitionDuration.split(",").some((d) => parseFloat(d) > 0)).length,
      );
      expect(moving).toBe(0);
    });
  });
}
