// 080 (the owner's p44: "needs a bit of tidy up in terms of the spacing between lines"): the Domain model's Entity types and Link types
// set as v9's Domain model screen sets them (`model.html`): each class's name in bold straight over its types, the types in plain 16px
// lines with no bullets and no gap between them, the classes two to a row; a link type's line in the same 16px. Measured on the page as
// drawn with the pack's stylesheet.
//
// Which test fails if it is broken (rule 12): a gap opened again under a class's name, or between its types, or bullets drawn -> MS1;
// the classes in one long row or one column -> MS1; a link type's line larger than v9's -> MS2.
import { expect, test } from "@playwright/test";

import { viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { buildPackAssets } from "./framePin.js";
import { withStudio } from "./studioServer.js";
import { MODEL_PERSON, openModel, seedModel } from "./studioModelWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test("MS1: each class's types sit straight under its name, in 16px lines, no bullets, the classes two to a row", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(
    assets,
    async (base, conduit) => {
      seedModel(conduit);
      await openModel(page, base);
      const measured = await page.evaluate(() =>
        Array.from(document.querySelectorAll(".studio-model-class")).map((c) => {
          const h = c.querySelector("h3") as HTMLElement;
          const items = Array.from(c.querySelectorAll("li")) as HTMLElement[];
          const hb = h.getBoundingClientRect();
          const first = items[0]?.getBoundingClientRect();
          const gaps = items.slice(1).map((li, i) => li.getBoundingClientRect().top - (items[i] as HTMLElement).getBoundingClientRect().bottom);
          return {
            name: (h.textContent ?? "").trim(),
            left: Math.round(c.getBoundingClientRect().left),
            under: first === undefined ? 0 : first.top - hb.bottom,
            gaps,
            sizes: items.map((li) => getComputedStyle(li).fontSize),
            bullets: items.map((li) => getComputedStyle(li).listStyleType),
          };
        }),
      );
      expect(measured.length).toBeGreaterThan(2);
      for (const m of measured) {
        expect(m.under, `${m.name}: the gap under its name`).toBeLessThanOrEqual(6);
        for (const g of m.gaps) expect(g, `${m.name}: a gap between its types`).toBeLessThanOrEqual(2);
        for (const s of m.sizes) expect(s, m.name).toBe("16px");
        for (const b of m.bullets) expect(b, m.name).toBe("none");
      }
      // Two to a row, as v9: the classes start at two places across the panel.
      expect(new Set(measured.map((m) => m.left)).size).toBe(2);
    },
    MODEL_PERSON,
  );
});

test("MS2: a link type's line is v9's 16px", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(
    assets,
    async (base, conduit) => {
      seedModel(conduit);
      await openModel(page, base);
      const sizes = await page.evaluate(() =>
        Array.from(document.querySelectorAll(".studio-model-links td, .studio-model-links th[scope='row'], .studio-model-box p")).map((el) => getComputedStyle(el).fontSize),
      );
      expect(sizes.length).toBeGreaterThan(0);
      for (const s of sizes) expect(s).toBe("16px");
    },
    MODEL_PERSON,
  );
});
