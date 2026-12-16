// Hand-off 026: the method's reflow and reduced-motion checks on Open alerts (p65), Rules (p91), Watches (p89) and one Alert (p92), over the golden
// Conduit with the pack's own stylesheet. At 320 css pixels wide no page scrolls sideways (WCAG 1.4.10), and with reduced motion asked for nothing
// is animating. (Keyboard and scripts-off are the pages' own specs: alert-queue QK1 to QK9, rules, watches, alert.)
import { expect, test } from "@playwright/test";

import { goldenConduit, goldenReaders } from "../../support/goldenConduit.js";
import { startQueueService } from "../alertQueueServer.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const PAGES: { name: string; routes: string[]; reader: string; path: string }[] = [
  { name: "Open alerts (p65)", routes: ["alert-queue-route", "case-list-route", "alert-address-route", "alert-explain-route"], reader: "official-analyst", path: "/alert-queue?case=case-wing" },
  { name: "Rules (p91)", routes: ["rules-routes"], reader: "rules-official", path: "/rules?case=case-rules" },
  { name: "Watches, several items (p89)", routes: ["watches-routes"], reader: "watch-owner", path: "/watches?case=case-watching&part=several" },
  { name: "An alert (p92)", routes: ["alert-address-route", "alert-explain-route", "alert-queue-route", "case-list-route", "me-route", "alert-work-route"], reader: "official-analyst", path: "/alerts/alert-wing-1" },
];

for (const p of PAGES) {
  test("RF1 " + p.name + ": at 320 the page does not scroll sideways, and with reduced motion nothing animates", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const conduit = await goldenConduit(p.routes, Object.fromEntries(goldenReaders(p.routes).map((r, n) => ["" + r, "tok-reflow-" + n + "-" + r])));
    const service = await startQueueService(assets, conduit.url, conduit.tokens[p.reader] as string);
    try {
      await page.goto(service.base + "/session/sign-in");
      await page.goto(service.base + p.path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const wide = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
      expect(wide.scroll, "the page is no wider than the window").toBeLessThanOrEqual(wide.client);
      const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
      expect(running, "no animation runs under reduced motion").toBe(0);
    } finally {
      await service.stop();
      await conduit.stop();
    }
  });
}

// Hand-off 028 item 2: Open alerts at 1440x900 shows its table on the first screen, the filters being a closed fold (the prototype's step 7).
test("S28-1: at 1440x900 the alert queue's first row is on the first screen and the filters are a closed fold", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const p = PAGES[0] as (typeof PAGES)[number];
  const conduit = await goldenConduit(p.routes, Object.fromEntries(goldenReaders(p.routes).map((r, n) => ["" + r, "tok-s28-" + n + "-" + r])));
  const service = await startQueueService(assets, conduit.url, conduit.tokens[p.reader] as string);
  try {
    await page.goto(service.base + "/session/sign-in");
    await page.goto(service.base + p.path);
    await expect(page.locator("details.app-filters")).not.toHaveAttribute("open", "");
    const row = page.locator("main table tbody tr").first();
    await expect(row).toBeVisible();
    const box = await row.boundingBox();
    expect((box?.y ?? 9999) + (box?.height ?? 0), "the first alert ends above the fold at 900").toBeLessThanOrEqual(900);
  } finally {
    await service.stop();
    await conduit.stop();
  }
});
