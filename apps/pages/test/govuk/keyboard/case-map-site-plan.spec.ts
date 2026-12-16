// The site plan as a layer of the case map, by keyboard (0.7.5 group 3; rule 13): scenario SP10. The Layers pane offers a Site plan switch, on
// at first for a person who has chosen no map (the owner, 13 December 2026); Tab and Space switch it off and on again, the map says it is drawn (`data-shown-layers`) and the plan's picture is fetched from the plan
// page's own address; a reader whose clearance is below the site's marking is offered no switch at all and the picture is never asked for.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { CASE, READY, TWELVE_PATH, openMap, withCaseMap } from "../caseMapServer.js";
import type { SiteFixture } from "../caseMapConduit.js";

const DRAWN = '#map[data-layers-state="ready"]';
const POINTS = [
  { px: 0, py: 0, lon: -1.1621, lat: 51.4361 },
  { px: 600, py: 0, lon: -1.1361, lat: 51.4361 },
  { px: 600, py: 320, lon: -1.1361, lat: 51.4241 },
  { px: 0, py: 320, lon: -1.1621, lat: 51.4241 },
];
const FENWICK: SiteFixture = { id: "s-fenwick", caseId: CASE, label: "Fenwick Moor Prison", marking: "OFFICIAL", points: POINTS };
const ANNEXE: SiteFixture = { id: "s-annexe", caseId: CASE, label: "Secret annexe", marking: "SECRET", points: POINTS };

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

async function tabTo(page: Page, selector: string, limit = 120): Promise<void> {
  await page.locator("body").focus();
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await page.locator(selector).first().evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("Tab never reached " + selector);
}

const shown = async (page: Page): Promise<string[]> => ((await page.locator("#map").getAttribute("data-shown-layers")) ?? "").split(",");

test.describe("the site plan layer by keyboard", () => {
  test("SP10: the plan is drawn at first with no map chosen; Tab reaches the Site plan switch in the Layers pane, Space takes it away, Space again draws it", async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await withCaseMap(
      assets,
      async ({ base, calls }) => {
        await openMap(page, base, TWELVE_PATH);
        await expect(page.locator(READY)).toHaveCount(1, { timeout: 30_000 });
        await expect(page.locator(DRAWN)).toHaveCount(1, { timeout: 30_000 });
        await tabTo(page, '#case-map-tabs a[data-tab="layers"]');
        await page.keyboard.press("Enter");
        await expect(page.locator('#case-map-side input[value="siteplan"]')).toBeChecked();
        await expect.poll(async () => shown(page)).toContain("siteplan");
        await expect(page.locator("#case-map-layers-shown")).toContainText("Site plan");
        // The picture is the plan page's own address, asked for by the map once the layer is drawn.
        await expect.poll(() => calls().some((c) => c.url.startsWith(`/v1/investigations/${CASE}/sites/s-fenwick/image`))).toBe(true);
        await tabTo(page, '#case-map-side input[value="siteplan"]');
        await page.keyboard.press("Space");
        await expect.poll(async () => shown(page)).not.toContain("siteplan");
        await expect(page.locator("#case-map-layers-shown")).not.toContainText("Site plan");
        await page.keyboard.press("Space");
        await expect.poll(async () => shown(page)).toContain("siteplan");
      },
      { sites: [FENWICK] },
    );
  });

  test("SP11: a site above the reader's clearance is no switch, and its picture is never asked for", async ({ page }) => {
    await withCaseMap(
      assets,
      async ({ base, calls }) => {
        await openMap(page, base, `${TWELVE_PATH}&site=s-annexe&tab=layers`);
        await expect(page.locator(DRAWN)).toHaveCount(1, { timeout: 30_000 });
        await expect(page.locator('#case-map-side input[value="siteplan"]')).toHaveCount(0);
        expect(await page.content()).not.toContain("Secret annexe");
        expect(await page.content()).not.toContain("s-annexe");
        expect(calls().filter((c) => c.url.includes("s-annexe"))).toEqual([]);
      },
      { sites: [ANNEXE] },
    );
  });
});
