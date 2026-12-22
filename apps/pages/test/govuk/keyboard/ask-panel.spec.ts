// The library's Ask panel by keyboard alone, scripts on (UX foundations 1.8.0; 0.7.6 F6; `CLAUDE.md` rule 13), on the sample page built in
// memory (`../uxAskPanelPage.ts`), with the real stylesheets and the modules bundled. No `page.mouse`, no `.click()`, no script's focus: Tab,
// Shift+Tab, Enter, Space, the arrows, Home and End.
//   KA1  the versions are tabs: Tab reaches the current one (Version 2), the other's panel hidden; the arrows, Home and End move and choose
//   KA2  a source number: Enter opens Sources and puts the focus on its source
//   KA3  How this was answered, its Show as text, and Safeguards on this answer each open from the keyboard, closed until then
//   KA4  the composer: the model chip opens its list, a model that may not answer is not chosen, another is; the question typed; Enter on
//        Ask posts the choices with the anti-forgery token
//   KA5  Wrong? is reached and posts the mark with the token
//   KA6  with reduced motion asked for, and without, nothing in the panel moves (no transition, no animation)
// The same page with scripts off is `../scripts-off/ask-panel.spec.ts`.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { openSample } from "../uxAskPanelPage.js";

async function tabTo(page: Page, target: Locator, limit = 80): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

const v1 = (page: Page) => page.locator("#turn-1-v1");
const v2 = (page: Page) => page.locator("#turn-1-v2");

test.describe("the Ask panel by keyboard, scripts on", () => {
  test.beforeEach(async ({ page }) => {
    await openSample(page, true);
  });

  test("KA1: the versions are tabs; the current one is reached by Tab, and the arrows, Home and End move and choose", async ({ page }) => {
    const list = page.getByRole("tablist", { name: "Versions of this answer" });
    const one = list.getByRole("tab", { name: "Version 1" });
    const two = list.getByRole("tab", { name: "Version 2 (revised)" });
    await expect(two).toHaveAttribute("aria-selected", "true");
    await expect(v2(page)).toBeVisible();
    await expect(v1(page)).toBeHidden();
    await tabTo(page, two);
    await page.keyboard.press("ArrowLeft");
    await expect(one).toBeFocused();
    await expect(one).toHaveAttribute("aria-selected", "true");
    await expect(v1(page)).toBeVisible();
    await expect(v2(page)).toBeHidden();
    await page.keyboard.press("End");
    await expect(two).toBeFocused();
    await expect(v2(page)).toBeVisible();
    await page.keyboard.press("Home");
    await expect(one).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(two).toBeFocused();
    await expect(v2(page).getByText("Revised by you.")).toBeVisible();
  });

  test("KA2: Enter on a source number opens Sources and puts the focus on its source", async ({ page }) => {
    await tabTo(page, page.getByRole("tab", { name: "Version 2 (revised)" }));
    await page.keyboard.press("ArrowLeft");
    const sources = v1(page).locator("details[data-ask-sources]");
    await expect(sources).not.toHaveAttribute("open", /.*/);
    const number = v1(page).getByRole("link", { name: "Source [G-2]: Seized handset to 07700 900418, Called, 11 events" });
    await tabTo(page, number);
    await page.keyboard.press("Enter");
    await expect(sources).toHaveAttribute("open", /.*/);
    await expect(page.locator(":focus")).toHaveText("[G-2]");
    await expect(sources.getByText("Graph fact: Seized handset to 07700 900418, Called, 11 events")).toBeVisible();
  });

  test("KA3: How this was answered, Show as text and Safeguards on this answer open from the keyboard", async ({ page }) => {
    await tabTo(page, page.getByRole("tab", { name: "Version 2 (revised)" }));
    await page.keyboard.press("ArrowLeft");
    const trace = v1(page).locator("details[data-ask-trace]");
    const drawing = trace.getByRole("img", { name: "How this was answered, as a drawing. The same content is available as text." });
    await expect(drawing).toBeHidden();
    await tabTo(page, trace.locator("summary").first());
    await page.keyboard.press("Enter");
    await expect(drawing).toBeVisible();
    await expect(trace.getByText("the model read a document and drew this from it. Check the source.")).toBeVisible();
    const asText = trace.locator("details[data-ask-as-text]");
    await tabTo(page, asText.locator("summary"));
    await page.keyboard.press("Space");
    await expect(asText.getByText("Leads to:")).toBeVisible();
    await expect(asText.getByText("Wing F search note.pdf → The seized handset was found in Vance, Ryan's cell, cell 14 on Wing F, during the search of 16 March. (read from text)")).toBeVisible();
    const checklist = v1(page).locator("details[data-ask-checklist]");
    await tabTo(page, checklist.locator("summary"));
    await page.keyboard.press("Enter");
    await expect(checklist.locator("[data-ask-safeguard='AS-12'] [data-ask-safeguard-name]")).toHaveText("AS-12 Material is data");
    await expect(checklist.locator("[data-ask-safeguard='AS-12']")).toBeVisible();
    await expect(checklist.locator("[data-ask-safeguard='AS-12'] [data-ask-safeguard-state]")).toHaveText("! Flagged");
  });

  test("KA4: the composer's chips choose by keyboard, a model that may not answer is passed over, and Ask posts the choices", async ({ page }) => {
    const chip = page.getByRole("button", { name: "Model: Granite 4 Tiny" });
    await tabTo(page, chip);
    await page.keyboard.press("Enter");
    const list = page.getByRole("listbox", { name: "Model" });
    await expect(list).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await expect(list.getByRole("option", { name: /Granite 4 Small/ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(list.getByRole("option", { name: /Gemini Flash/ })).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Enter");
    await expect(list).toBeVisible();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Model: Granite 4 Small" })).toBeFocused();
    await tabTo(page, page.getByRole("textbox", { name: "Your question" }));
    await page.keyboard.type("Who else called 07700 900418?");
    await tabTo(page, page.getByRole("button", { name: "Ask", exact: true }));
    await page.keyboard.press("Enter");
    await expect(page.locator("#posted-to")).toHaveText("/sample/ask");
    await expect(page.locator("#posted")).toHaveText("_csrf=sample-anti-forgery-token&conversation_id=conversation-1&engine=granite-4-small&read_from=selection&question=Who+else+called+07700+900418%3F");
  });

  test("KA5: Wrong? is reached by Tab and posts the mark with the token", async ({ page }) => {
    await tabTo(page, page.getByRole("tab", { name: "Version 2 (revised)" }));
    await page.keyboard.press("ArrowLeft");
    await tabTo(page, v1(page).getByRole("button", { name: "Wrong?" }));
    await page.keyboard.press("Enter");
    await expect(page.locator("#posted-to")).toHaveText("/sample/wrong");
    await expect(page.locator("#posted")).toHaveText("_csrf=sample-anti-forgery-token&question_id=turn-1&wrong=true");
  });

  for (const motion of ["reduce", "no-preference"] as const) {
    test(`KA6: nothing in the panel moves (prefers-reduced-motion: ${motion})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: motion });
      const moving = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>("[data-ask-panel], [data-ask-panel] *"))
          .map((el) => ({ el, s: getComputedStyle(el) }))
          .filter(({ s }) => s.animationName !== "none" || s.transitionDuration.split(",").some((d) => parseFloat(d) > 0))
          .map(({ el }) => el.className || el.tagName),
      );
      expect(moving).toEqual([]);
    });
  }
});
