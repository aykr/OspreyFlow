// The shared zoom and full-screen control on the case map (ADR-155 decision 6; hand-off 001 A): the map's own Zoom in and Zoom out buttons
// are replaced by the one control every canvas shares, on the built pages. −, the percentage, +, fit and full screen, each with its spoken
// name; in full screen the marking stays, the side column is hidden and brought back by "Show side column", "Exit full screen (Esc)" leaves
// (Esc leaves too: the map holds no selection to clear first).
//
// Which test fails if it is broken (rule 12):
//  - the map still drawing its own Zoom in / Zoom out beside the shared control, or a button without its spoken name      -> MZ1
//  - the percentage not moving with the map's zoom, or fit not returning it                                               -> MZ2
//  - full screen hiding the protective marking, leaving the service header or footer, or not hiding the side column       -> MZ3
//  - "Show side column" not bringing the panel back, or Esc not leaving full screen                                       -> MZ4
//  - any of it unreachable by keyboard alone (Tab to the control, Enter on each button)                                   -> MZ5
//  - full screen offered with no script (the map is not drawn without one, so neither is the control's button)            -> MZ6
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { READY, TWELVE_PATH, openMap, withCaseMap } from "./caseMapServer.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const DRAWN = '#map[data-layers-state="ready"]';
const zoomGroup = (page: Page) => page.getByRole("group", { name: "Zoom", exact: true });
const percent = async (page: Page): Promise<number> => Number(((await page.locator("[data-zoom-percent]").textContent()) ?? "0").replace("%", ""));

async function drawn(page: Page, base: string): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openMap(page, base, TWELVE_PATH);
  await expect(page.locator(READY)).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator(DRAWN)).toHaveCount(1, { timeout: 30_000 });
}

test("MZ1: the map's zoom is the shared control: − % + fit and full screen, each named; the map's own Zoom in and Zoom out are gone", async ({ page }) => {
  await withCaseMap(assets, async ({ base }) => {
    await drawn(page, base);
    const group = zoomGroup(page);
    for (const name of ["Zoom out", "Zoom in", "Fit to the places", "Full screen"]) await expect(group.getByRole("button", { name, exact: true })).toBeVisible();
    // One pair of zoom buttons on the page, and they are the control's (the old pair drew its words, the control's draw − and +).
    await expect(page.getByRole("button", { name: "Zoom in", exact: true })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Zoom out", exact: true })).toHaveCount(1);
    await expect(page.locator(".case-map__canvas-zoom")).toHaveCount(1);
  });
});

test("MZ2: the percentage follows the map's zoom, and Fit brings it back", async ({ page }) => {
  await withCaseMap(assets, async ({ base }) => {
    await drawn(page, base);
    const group = zoomGroup(page);
    await expect.poll(() => percent(page)).toBe(100);
    await group.getByRole("button", { name: "Zoom in", exact: true }).click();
    await expect.poll(() => percent(page)).toBeGreaterThan(150);
    await group.getByRole("button", { name: "Zoom out", exact: true }).click();
    await group.getByRole("button", { name: "Zoom out", exact: true }).click();
    await expect.poll(() => percent(page)).toBeLessThan(100);
    await group.getByRole("button", { name: "Fit to the places", exact: true }).click();
    await expect.poll(() => percent(page)).toBe(100);
  });
});

test("MZ3: full screen keeps the protective marking, drops the header and footer, and hides the side column", async ({ page }) => {
  await withCaseMap(assets, async ({ base }) => {
    await drawn(page, base);
    const marking = page.locator(".app-marking-pin");
    await expect(marking).toBeVisible();
    await expect(page.locator("#sidecol")).toBeVisible();
    await zoomGroup(page).getByRole("button", { name: "Full screen", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await expect(marking).toBeVisible();
    await expect(page.locator(".app-frame-header")).toBeHidden();
    await expect(page.locator(".govuk-footer")).toBeHidden();
    await expect(page.locator("#sidecol")).toBeHidden();
    // The map fills the window below the marking, less the three lines of status and keys drawn under it.
    const map = (await page.locator("#map").boundingBox())!;
    const pin = (await marking.boundingBox())!;
    expect(map.y).toBeGreaterThanOrEqual(pin.y + pin.height - 1);
    expect(map.y + map.height).toBeGreaterThan(650);
    expect(map.height).toBeGreaterThan(600);
    expect(map.width).toBeGreaterThan(1300);
  });
});

test("MZ4: Show side column brings the panel back over the map, and Exit full screen (Esc), or Esc, leaves", async ({ page }) => {
  await withCaseMap(assets, async ({ base }) => {
    await drawn(page, base);
    await zoomGroup(page).getByRole("button", { name: "Full screen", exact: true }).click();
    await page.getByRole("button", { name: "Show side column" }).click();
    await expect(page.locator("#sidecol")).toBeVisible();
    await page.getByRole("button", { name: "Hide side column" }).click();
    await expect(page.locator("#sidecol")).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
    await expect(page.locator("#sidecol")).toBeVisible();
    await zoomGroup(page).getByRole("button", { name: "Full screen", exact: true }).click();
    await page.getByRole("button", { name: "Exit full screen (Esc)" }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
  });
});

test("MZ5: by keyboard alone: Tab to the control, Enter on Zoom in changes the percentage, on Full screen enters it, Esc leaves", async ({ page }) => {
  await withCaseMap(assets, async ({ base }) => {
    await drawn(page, base);
    const tabTo = async (name: string): Promise<void> => {
      for (let i = 0; i < 120; i += 1) {
        const at = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? "");
        if (at === name) return;
        await page.keyboard.press("Tab");
      }
      throw new Error(`Tab never reached ${name}`);
    };
    await page.locator("body").focus();
    await tabTo("Zoom in");
    const before = await percent(page);
    await page.keyboard.press("Enter");
    await expect.poll(() => percent(page)).toBeGreaterThan(before);
    await tabTo("Full screen");
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
  });
});

test("MZ6: with no script the map is not drawn, and the control's full-screen button is not offered", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  await viaProxy(context);
  const page = await context.newPage();
  await withCaseMap(assets, async ({ base }) => {
    await openMap(page, base, TWELVE_PATH);
    await expect(page.getByRole("button", { name: "Full screen" })).toBeHidden();
    await expect(page.locator("#map")).toBeHidden();
  });
  await context.close();
});
