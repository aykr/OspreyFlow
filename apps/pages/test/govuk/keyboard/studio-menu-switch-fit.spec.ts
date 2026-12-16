// sol2 018 (trial 98, p59 at 1440, 1280 and 1024): the Load data side menu's dataset switch ran past the menu: radios of names like
// "Gazetteer: OpenStreetMap (great-britain)" were 199 px in a 130 to 170 px space. The labels wrap inside the menu's width; seven datasets or more (REQ-006: radios for up to six) are a
// select with a "Switch dataset" button that fits the menu. Stylesheet: the deployment's (pages' own with the GOV.UK pack). Which test fails if it
// is broken: any element of the side menu wider than the room it has, at 1024, 1280 or 1440, with three or six datasets (radios) or seven (a select).
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { DATASET } from "../../support/studioWorld.js";
import { buildAssetsWithPack } from "../studioFrameLayoutWalk.js";
import { openStudio, withStudio } from "../studioServer.js";
import { viaProxy } from "../helpServer.js";

const NAMES = [
  "Gazetteer: OpenStreetMap (great-britain)",
  "Subscriber movements between towns (synthetic)",
  "Prison visits and examples_wing_visits_log_2026",
  "Supplier deliveries (synthetic)",
  "Hospital admissions by ward and week (synthetic)",
  "Registered vehicles, annual licensing extract",
  "Border crossings by port and fortnight (synthetic)",
];

test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** Every element inside the page's side menu that is wider than its box, or sticks out of the menu. */
async function spills(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const sw = document.getElementById("studio-switch") as HTMLElement;
    const menu = (sw.closest(".app-side-menu, aside, .app-dataset-bar") ?? (sw.parentElement as HTMLElement)) as HTMLElement;
    const bad: string[] = [];
    const room = menu.getBoundingClientRect();
    for (const el of [menu, ...menu.querySelectorAll<HTMLElement>("*")]) {
      if (el.offsetParent === null && el !== menu) continue;
      const r = el.getBoundingClientRect();
      if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) bad.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}: content ${el.scrollWidth} in ${el.clientWidth}`);
      else if (r.width > 0 && r.right > room.right + 2) bad.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}: right edge ${Math.round(r.right - room.right)} past the menu`);
    }
    return bad;
  });
}

for (const count of [3, 6, 7]) {
  test(`MS${count} (sol2 018): with ${count} datasets named at length, nothing in the Load data side menu is wider than the room it has, at 1440, 1280 and 1024`, async ({ page }) => {
    const pack = await buildAssetsWithPack();
    const unitDatasets = NAMES.slice(0, count).map((name, i) => ({ id: i === 0 ? DATASET : `ds-${i}`, name }));
    await withStudio(
      pack,
      async (base) => {
        for (const width of [1440, 1280, 1024]) {
          await page.setViewportSize({ width, height: 900 });
          await openStudio(page, base, `/studio?dataset=${DATASET}`);
          // The switch is folded behind "Change dataset" (a details) when a dataset is open: open it.
          if (await page.locator("#studio-switch").isHidden()) await page.locator("summary", { hasText: "Change dataset" }).first().click();
          await page.locator("#studio-switch").waitFor({ state: "visible" });
          // The room the trial saw: a side menu 130 to 170 px wide. In this harness the switch sits in the page's wide dataset bar, so the room is
          // made what the trial measured (the switch's own fold at 170 px), and nothing in it may be wider.
          await page.evaluate(() => {
            const room = document.getElementById("studio-switch")?.closest(".app-dataset-bar__change") as HTMLElement;
            room.style.width = "170px";
            room.style.maxWidth = "170px";
          });
          expect(await spills(page), `${width}, ${count} datasets`).toEqual([]);
          if (count > 6) expect(await page.locator("#studio-switch select").count(), "seven or more datasets are a select (REQ-006)").toBe(1);
          else expect(await page.locator("#studio-switch input[type=radio]").count(), "up to six are radios (REQ-006)").toBe(count);
          const button = page.locator("#studio-switch").getByRole("button", { name: "Switch dataset" });
          await expect(button, "the button is there").toHaveCount(1);
        }
      },
      { unitDatasets },
    );
  });
}
