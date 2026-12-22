// The row under the navigation, pinned, with Hide (UX foundations 1.6.0, `searchAskBar`; the owner's UX-27 of 18 December 2026; the frozen
// v8 prototype's `.ctx-stuck` and `.ctx-hide`), by keyboard with scripts on, on Help's reference page (`/help/roles`, since 068) as the service serves it with the pack's
// stylesheet (`../framePin.ts`). The page is scrolled by script (as a reader's wheel or scroll bar does); Hide is reached and pressed by keys.
//   SK1  at the top the row is in its place and Hide is not offered; scrolled, the row is pinned right under the navigation, Hide is shown,
//        and the marking strip stays at the window's top, in view and over everything
//   SK2  Hide, reached by Tab and pressed by Enter, tucks the row away; the focus goes to the main landmark, never into the row, and Tab goes
//        on into the page
//   SK3  tucked, the row stays away as the reader scrolls on down, and returns pinned, with Hide, when they scroll back up
//   SK4  the row coming unpinned while Hide has the focus: the focus moves out of the hidden button, to a stop that is shown
//   SK5  a section reached by its link lands below the pinned row, not under it (WCAG 2.2 2.4.11)
//   SK6  nothing of the row moves, with reduced motion asked for or not (the prototype draws no movement)
// The same page with scripts off is `../scripts-off/search-ask-bar.spec.ts`.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { openHelpRoles, startGovuk, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { buildPackAssets } from "../framePin.js";
import { focusThenEnter } from "../focusThenEnter.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const ROW = ".app-context-bar[data-search-ask-row]";
const HIDE = 'button[data-search-ask-hide]';

const box = async (l: Locator): Promise<{ top: number; bottom: number }> => {
  const b = await l.boundingBox();
  if (b === null) throw new Error("not drawn");
  return { top: b.y, bottom: b.y + b.height };
};
const scrollTo = async (page: Page, y: number): Promise<void> => {
  await page.evaluate((to) => window.scrollTo(0, to), y);
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(y);
};

async function onHelp(page: Page, run: () => Promise<void>): Promise<void> {
  const s = await startGovuk(assets);
  try {
    // 071: Help's reference, the long page (068, D-272: its own page at /help/roles), so the page scrolls past the row.
    await openHelpRoles(page, s.base);
    await expect(page.locator(ROW)).toHaveAttribute("data-search-ask-pin", "on");
    await run();
  } finally {
    await s.stop();
  }
}

/** The row right under the navigation, in view, the marking strip at the window's top over everything. */
async function expectPinned(page: Page): Promise<void> {
  const strip = page.locator("[role='region'][aria-label='Protective marking']");
  const s = await box(strip);
  const nav = await box(page.locator(".govuk-service-navigation"));
  const row = await box(page.locator(ROW));
  expect(Math.round(s.top), "the marking at the window's top").toBe(0);
  expect(Math.abs(row.top - nav.bottom), "the row right under the navigation").toBeLessThanOrEqual(2);
  await expect(strip).toBeVisible();
  const onTop = await strip.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return at !== null && el.contains(at);
  });
  expect(onTop, "nothing covers the marking").toBe(true);
}

test.describe("the row under the navigation, pinned, by keyboard", () => {
  test("SK1: in its place at the top with no Hide; scrolled, pinned under the navigation with Hide, the marking on top", async ({ page }) => {
    await onHelp(page, async () => {
      await expect(page.locator(HIDE)).toBeHidden();
      await scrollTo(page, 600);
      await expectPinned(page);
      await expect(page.locator(HIDE)).toBeVisible();
      await expect(page.getByRole("button", { name: "Hide this bar until you scroll back up" })).toHaveText("Hide");
    });
  });

  test("SK2: Hide by Tab and Enter tucks the row away; the focus goes to the main landmark, and Tab goes on into the page", async ({ page }) => {
    await onHelp(page, async () => {
      await scrollTo(page, 600);
      const hide = page.locator(HIDE);
      await expect(hide).toBeVisible();
      // From the last stop of the pinned navigation, Sign out: the row's stops, then Hide.
      await page.getByRole("button", { name: "Sign out" }).focus();
      for (let i = 0; i < 6 && !(await hide.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press("Tab");
      await expect(hide).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.locator(ROW)).toHaveAttribute("data-search-ask-pin", "tucked");
      await expect(hide).toBeHidden();
      await expect(page.locator("main#main")).toBeFocused();
      const nav = await box(page.locator(".govuk-service-navigation"));
      expect((await box(page.locator(ROW))).bottom, "the row is out of view").toBeLessThanOrEqual(nav.bottom + 1);
      await page.keyboard.press("Tab");
      const inMain = await page.evaluate(() => document.activeElement?.closest("main") !== null && document.activeElement?.closest("[hidden]") === null);
      expect(inMain).toBe(true);
    });
  });

  test("SK3: tucked, it stays away scrolling down, and returns pinned with Hide scrolling back up", async ({ page }) => {
    await onHelp(page, async () => {
      await scrollTo(page, 600);
      await focusThenEnter(page, page.locator(HIDE));
      await scrollTo(page, 900);
      const nav = await box(page.locator(".govuk-service-navigation"));
      expect((await box(page.locator(ROW))).bottom).toBeLessThanOrEqual(nav.bottom + 1);
      await expect(page.locator(ROW)).toHaveAttribute("data-search-ask-pin", "tucked");
      await scrollTo(page, 800);
      await expect(page.locator(ROW)).toHaveAttribute("data-search-ask-pin", "on");
      await expectPinned(page);
      await expect(page.locator(HIDE)).toBeVisible();
    });
  });

  test("SK4: unpinned while Hide has the focus, the focus moves to a stop that is shown, never left in the hidden button", async ({ page }) => {
    await onHelp(page, async () => {
      await scrollTo(page, 600);
      await expect(page.locator(HIDE)).toBeVisible();
      await page.locator(HIDE).focus();
      await expect(page.locator(HIDE)).toBeFocused();
      await scrollTo(page, 0);
      await expect(page.locator(HIDE)).toBeHidden();
      const lost = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        return el === null || el === document.body || el.closest("[hidden]") !== null || el.getClientRects().length === 0;
      });
      const where = await page.evaluate(() => (document.activeElement?.outerHTML ?? "none").slice(0, 160));
      expect(lost, "the focus is on a stop that is shown: " + where).toBe(false);
    });
  });

  test("SK5: a section reached by its link lands below the pinned row, not under it", async ({ page }) => {
    await onHelp(page, async () => {
      await focusThenEnter(page, page.getByRole("link", { name: "Teams, leads and Authors" }));
      await expect(page).toHaveURL(/#help-teams$/);
      await expect(page.locator(ROW)).toHaveAttribute("data-search-ask-pin", "on");
      const row = await box(page.locator(ROW));
      const target = await box(page.locator("#help-teams"));
      expect(target.top, "the section starts below the pinned row").toBeGreaterThanOrEqual(row.bottom - 1);
    });
  });

  for (const reduce of ["reduce", "no-preference"] as const) {
    test("SK6: nothing of the row moves (" + reduce + ")", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: reduce });
      await onHelp(page, async () => {
        await scrollTo(page, 600);
        const motion = await page.locator(ROW).evaluate((el) => {
          const c = getComputedStyle(el);
          return { transition: c.transitionDuration, animation: c.animationName };
        });
        expect(motion.animation).toBe("none");
        expect(motion.transition.split(",").every((d) => parseFloat(d) === 0)).toBe(true);
      });
    });
  }
});
