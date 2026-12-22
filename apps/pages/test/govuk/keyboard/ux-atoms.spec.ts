// The library's scripted atoms by keyboard alone, scripts on (UX foundations 1.1.0; 0.7.6 F1 to F3; `CLAUDE.md` rule 13): the chip select, the
// toggle button and the dialog on the sample page built in memory (`../uxAtomsPage.ts`), with the real stylesheets and the modules bundled.
// No `page.mouse`, no `.click()`, no script's focus: Tab, Shift+Tab, Enter, Space, the arrows and Esc.
//   UA1  chip select: Tab reaches the chip; Enter opens the list on the chosen option; the arrows reach the disabled option and its reason;
//        Enter there chooses nothing; Enter on an enabled option chooses it, closes and returns to the chip; Esc closes and returns; Tab out closes
//   UA2  toggle button: Tab reaches it; Space and Enter flip aria-pressed and its words; off is dashed and struck through, not colour alone
//   UA3  dialog: Tab reaches the opener; Enter opens it with the focus inside; Tab and Shift+Tab stay inside; Esc closes and the focus returns;
//        Space opens it again and Enter on its close button closes it, the focus back on the opener
//   UA4  with reduced motion asked for, and without, nothing in them moves (no transition, no animation)
// The same page with scripts off is `../scripts-off/ux-atoms.spec.ts`.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { openSample } from "../uxAtomsPage.js";

/** Tab from the top of the page until `target` has the focus. */
async function tabTo(page: Page, target: Locator, limit = 30): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

const focused = (page: Page): Promise<string> => page.evaluate(() => (document.activeElement?.textContent ?? "").replace(/\s+/g, " ").trim());

test.describe("the library's atoms by keyboard, scripts on", () => {
  test.beforeEach(async ({ page }) => {
    await openSample(page, true);
  });

  test("UA1: the chip select opens, moves, refuses the disabled option, chooses, and closes back to the chip", async ({ page }) => {
    await expect(page.locator("select")).toHaveCount(0);
    const chip = page.getByRole("button", { name: "Model: Harbour Small" });
    const list = page.getByRole("listbox", { name: "Model" });
    await tabTo(page, chip);
    await expect(chip).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    await expect(list).toBeVisible();
    await expect(chip).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("group", { name: "Subscriptions" })).toBeVisible();
    await expect(page.getByRole("option", { name: /Harbour Small/ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    const off = page.getByRole("option", { name: /Cloud Summary/ });
    await expect(off).toBeFocused();
    await expect(off).toHaveAttribute("aria-disabled", "true");
    await expect(off.getByText("Your administrator has not turned this on.")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(list).toBeVisible();
    await expect(page.locator("input[type=hidden][name=model]")).toHaveValue("harbour-small");
    await page.keyboard.press("ArrowUp");
    await expect(page.getByRole("option", { name: /Harbour Large/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(list).toBeHidden();
    const chosen = page.getByRole("button", { name: "Model: Harbour Large" });
    await expect(chosen).toBeFocused();
    await expect(page.locator("input[type=hidden][name=model]")).toHaveValue("harbour-large");
    await page.keyboard.press("Space");
    await expect(list).toBeVisible();
    await page.keyboard.press("Home");
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
    await expect(chosen).toBeFocused();
    await expect(page.locator("input[type=hidden][name=model]")).toHaveValue("harbour-large");
    await page.keyboard.press("Enter");
    await expect(list).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(list).toBeHidden();
  });

  test("UA2: the toggle button flips on Space and Enter, in aria-pressed and in words, and off is drawn by shape", async ({ page }) => {
    await expect(page.locator("input[type=checkbox]")).toHaveCount(0);
    const alex = page.getByRole("button", { name: "Alex Morgan", exact: true });
    await tabTo(page, alex);
    await expect(alex).toHaveAttribute("aria-pressed", "true");
    await expect(alex).toContainText("Read");
    await page.keyboard.press("Space");
    await expect(alex).toHaveAttribute("aria-pressed", "false");
    await expect(alex).toContainText("Left out");
    await expect(alex).toBeFocused();
    const look = await alex.evaluate((el) => ({ border: getComputedStyle(el).borderTopStyle, line: getComputedStyle(el.querySelector(".app-toggle__text") as Element).textDecorationLine }));
    expect(look).toEqual({ border: "dashed", line: "line-through" });
    await page.keyboard.press("Enter");
    await expect(alex).toHaveAttribute("aria-pressed", "true");
    await expect(alex).toContainText("Read");
    const sam = page.getByRole("button", { name: "Sam Reed", exact: true });
    await page.keyboard.press("Tab");
    await expect(sam).toBeFocused();
    await expect(sam).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Space");
    await expect(sam).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("input[type=hidden][name=read]:not([disabled])")).toHaveCount(2);
  });

  test("UA3: the dialog opens with the focus inside, keeps it, closes on Esc and its button, and returns it", async ({ page }) => {
    await expect(page.getByRole("link", { name: "Send to a dossier" })).toHaveCount(0);
    const opener = page.getByRole("button", { name: "Send to a dossier" });
    const dialog = page.getByRole("dialog", { name: "Send to a dossier" });
    await expect(dialog).toBeHidden();
    await tabTo(page, opener);
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    const note = page.getByRole("textbox", { name: "Note" });
    await expect(note).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(note).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.press("Tab");
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await page.keyboard.press("Space");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    expect(await focused(page)).toBe("Send to a dossier");
  });
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test.describe(`the library's atoms with reduced motion ${reducedMotion}`, () => {
    test.use({ reducedMotion });
    test(`UA4: nothing in them moves (${reducedMotion})`, async ({ page }) => {
      await openSample(page, true);
      await page.getByRole("button", { name: "Model: Harbour Small" }).focus();
      await page.keyboard.press("Enter");
      const moving = await page.evaluate(() =>
        Array.from(document.querySelectorAll(".app-chip-select, .app-chip-select *, .app-toggle, .app-toggle *, .app-dialog, .app-dialog *"))
          .map((el) => getComputedStyle(el))
          .filter((s) => s.animationName !== "none" || s.transitionDuration.split(",").some((d) => parseFloat(d) > 0)).length,
      );
      expect(moving).toBe(0);
    });
  });
}
