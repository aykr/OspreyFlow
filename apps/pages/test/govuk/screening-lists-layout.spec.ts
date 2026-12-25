// 0.7.7 item 0.11 (p48; the owner's notes left from 0.7.6): Screening lists beside v9's drawing (`prototype_loaddata_077.html`, the Lists screen's empty
// state; `loaddata.html`): the heading, then the grey-edged note 20px under it (the page had 40px), the green Add a screening list inside the note.
//
// Which test fails if it is broken (rule 12):
//  - the note (or the table) more than 20px under the heading, at 1440 or at 1024                 -> SLL1
//  - Add a screening list not a green primary button inside the note                              -> SLL2
import { expect, test } from "@playwright/test";

import { ALL_RIGHTS, DATASET } from "../support/studioWorld.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { seedLists } from "./screeningConduit.js";
import { listsPerson } from "./screeningListsWalk.js";
import { openStudio, withStudio } from "./studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const MANAGER = { ...listsPerson(), rights: [...ALL_RIGHTS, "load_screening_lists"] };

for (const width of [1440, 1024]) {
  test(`SLL1 and SLL2 at ${width}: the empty Screening lists page is as v9 draws it`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(
      assets,
      async (base, conduit) => {
        for (const person of conduit.people.values()) seedLists(person, { lists: [], subscribed: {} });
        await openStudio(page, base, `/studio/screening-lists?dataset=${DATASET}`);
        const seen = await page.evaluate(() => {
          const h1 = document.querySelector("main h1")!.getBoundingClientRect();
          const note = document.querySelector(".studio-place .govuk-inset-text")!;
          const button = note.querySelector("a.govuk-button");
          return {
            gap: Math.round(note.getBoundingClientRect().top - h1.bottom),
            inside: button !== null,
            green: button === null ? "" : getComputedStyle(button).backgroundColor,
          };
        });
        expect(seen.gap, JSON.stringify(seen)).toBeLessThanOrEqual(20);
        expect(seen.inside).toBe(true);
        expect(seen.green).not.toBe("rgb(243, 242, 241)");
      },
      MANAGER,
    );
  });

  test(`SLL1 at ${width}: with lists, the table's intro is 20px under the heading`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(
      assets,
      async (base, conduit) => {
        const { seed } = await import("./screeningListsWalk.js");
        seed(conduit);
        await openStudio(page, base, `/studio/screening-lists?dataset=${DATASET}`);
        const gap = await page.evaluate(() => {
          const h1 = document.querySelector("main h1")!.getBoundingClientRect();
          const next = document.querySelector(".studio-place > p, .studio-place > div")!;
          return Math.round(next.getBoundingClientRect().top - h1.bottom);
        });
        expect(gap).toBeLessThanOrEqual(20);
      },
      MANAGER,
    );
  });
}
