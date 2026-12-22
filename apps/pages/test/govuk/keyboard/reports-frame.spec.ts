// The Reports frame (hand-off 088 item 3; v9 `reports.html`), by layout, by keyboard alone and with scripts off (`CLAUDE.md` rule 13),
// over `publishedConduit.ts` (the dossiers' and the canvas's doubles, which refuse what the real routes refuse):
//  - RFL1: on Published, at 1024 and 1440, the case's name over the h1 "Reports", "Create a new report" on the right of the h1's row (its
//    right edge the tab row's), the tabs under both, and the tab's h2 "Published" under the tabs;
//  - RFK1: by keyboard, "Create a new report" is the stop after the case's own navigation and before the tabs, and Enter on it starts a
//    report (the existing create form) and opens it;
//  - RFS1: with scripts off the same form starts a report;
//  - RFL2: a Reports viewer gets the same head with no Create.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { CASE, publishedWorld } from "../dossiersConduit.js";
import { withPublished } from "../dossiersServer.js";
import { buildPackedAssets, tabOrder, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const LIST = `/reports/published?case=${CASE}`;

async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 120; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Tab never reached the target");
}

const box = async (l: Locator): Promise<{ x: number; y: number; width: number; height: number }> => {
  const b = await l.boundingBox();
  if (b === null) throw new Error("not drawn");
  return b;
};

test.describe("The Reports frame", () => {
  for (const width of [1024, 1440]) {
    test(`RFL1 (${width}): the case's name, the h1 Reports with Create on its right, the tabs, then the tab's h2`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await withPublished(assets, async (base) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}${LIST}`);
        const main = page.getByRole("main");
        const caption = main.locator(".app-reports-head").getByText("Fenwick Moor throw-overs", { exact: true });
        const h1 = main.getByRole("heading", { level: 1 });
        const create = main.getByRole("button", { name: "Create a new report" });
        const tabs = main.getByRole("navigation", { name: "Reports" });
        const h2 = main.getByRole("heading", { level: 2, name: "Published" });
        await expect(h1).toHaveText("Reports");
        const [c, h, b, t, s] = [await box(caption), await box(h1), await box(create), await box(tabs), await box(h2)];
        expect(c.y + c.height, "the caption over the h1").toBeLessThanOrEqual(h.y + 2);
        expect(Math.abs(b.y + b.height / 2 - (h.y + h.height / 2)), "Create on the h1's row").toBeLessThan(12);
        expect(Math.abs(b.x + b.width - (t.x + t.width)), "Create at the right, its edge the tab row's").toBeLessThan(3);
        expect(b.x, "Create to the right of the h1").toBeGreaterThan(h.x + h.width);
        expect(t.y, "the tabs under the h1 and Create").toBeGreaterThanOrEqual(Math.max(h.y + h.height, b.y + b.height));
        expect(s.y, "the tab's h2 under the tabs").toBeGreaterThan(t.y + t.height);
        // v9's spacing: the tabs 16px over the tab's h2 (v9 `.ofx-tabs` margin 0 0 16px, h2 margin-top 0); within a few pixels.
        expect(s.y - (t.y + t.height), "the gap between the tabs and the h2").toBeLessThan(30);
      }, "alex", publishedWorld());
    });
  }

  test("RFL2: a Reports viewer has the same head with no Create a new report", async ({ page }) => {
    await withPublished(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${LIST}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Reports");
      await expect(page.getByRole("heading", { level: 2, name: "Published" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Create a new report" })).toHaveCount(0);
    }, "reports", publishedWorld());
  });

  test("RFK1: Create a new report is the stop before the tabs, and Enter on it starts a report and opens it", async ({ page }) => {
    await withPublished(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${LIST}`);
      const order = await tabOrder(page);
      const at = order.indexOf("button: Create a new report");
      expect(at, order.join("\n")).toBeGreaterThan(-1);
      expect(order.slice(at, at + 3)).toEqual(["button: Create a new report", "a: Reports", "a: Figures"]);
      await page.goto(`${base}${LIST}`);
      await tabTo(page, page.getByRole("button", { name: "Create a new report" }));
      await page.keyboard.press("Enter");
      await expect(page.getByText("The report is started.")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Untitled report");
    }, "alex", publishedWorld());
  });
});

test.describe("The Reports frame with scripts off", () => {
  test.use({ javaScriptEnabled: false });
  test("RFS1: Create a new report, from the Published tab, starts a report with no script", async ({ page }) => {
    await withPublished(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${LIST}`);
      await page.getByRole("button", { name: "Create a new report" }).click();
      await expect(page.getByText("The report is started.")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Untitled report");
    }, "alex", publishedWorld());
  });
});
