// izi 071 (p44, p45; the owner): the Domain model page's top is tight as v9's (about 10px between its lines, h1 gap 20px), Entity types and
// Link types are two separate boxes side by side at 1440, and the Proposals and versions page's two tables have no resize grip drawn on the
// last column's right edge (the stray column border), with v9's gaps (h1 20px, the table 14px under its heading).
//
// Which test fails if it is broken (rule 12): the model's lines loose -> MS1; one box for entity and link types -> MS2; a grip drawn at rest on a
// any column at rest, or not shown when its header is pointed at -> MS3; the h1 or caption gaps loose -> MS4; the empty Proposals drawn as a table -> MS5; the boxes drawn blue, not white (v9), or the type boxes blue -> MS8.
import { expect, test } from "@playwright/test";

import { DATASET } from "../support/studioWorld.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { MODEL_PERSON, seedModel } from "./studioModelWalk.js";
import { openStudio, withStudio } from "./studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const ONE = { id: "p-drone", name: "FLOWN_OVER", label: "Flown over", from_types: ["Drone"], to_types: ["Site"], directed: true, proposed_by: "bob-2", proposed_at: "2026-11-20T09:00:00Z", reason: "Drones overfly sites", status: "pending", decided_by: null, decision_reason: null, in_model: null, withheld: false };

for (const width of [1440, 1024]) {
  test(`MS1: the model's top lines are tight at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(assets, async (base, conduit) => {
      seedModel(conduit);
      await openStudio(page, base, `/studio/model?dataset=${DATASET}`);
      const gaps = await page.evaluate(() => {
        const kids = Array.from(document.querySelector(".studio-model")!.children).slice(0, 5) as HTMLElement[];
        return kids.slice(1).map((e, i) => Math.round(e.getBoundingClientRect().top - kids[i]!.getBoundingClientRect().bottom));
      });
      for (const g of gaps) expect(g).toBeLessThanOrEqual(12);
      const h1 = await page.evaluate(() => getComputedStyle(document.querySelector("main h1")!).marginBottom);
      expect(h1).toBe("20px");
    }, MODEL_PERSON);
  });
}

test("MS2: Entity types and Link types are two boxes side by side at 1440", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(assets, async (base, conduit) => {
    seedModel(conduit);
    await openStudio(page, base, `/studio/model?dataset=${DATASET}`);
    const box = async (name: string) => page.locator(".studio-model-panels > section", { has: page.getByRole("heading", { name, exact: true }) }).boundingBox();
    const e = await box("Entity types");
    const l = await box("Link types");
    expect(e).not.toBeNull();
    expect(l).not.toBeNull();
    expect(Math.abs(e!.y - l!.y)).toBeLessThanOrEqual(1);
    expect(l!.x).toBeGreaterThanOrEqual(e!.x + e!.width);
  }, MODEL_PERSON);
});

for (const width of [1440, 1024]) {
  test(`MS3 and MS4: no grip drawn at rest (v9 draws no column borders), one shown when its header is pointed at, and v9's gaps, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(assets, async (base, conduit) => {
      seedModel(conduit);
      conduit.proposals.set(DATASET, [ONE] as never);
      await openStudio(page, base, `/studio/model/proposals?dataset=${DATASET}`);
      await expect(page.locator(".app-list-table__sash").first()).toBeAttached();
      const grips = await page.evaluate(() =>
        Array.from(document.querySelectorAll("main .app-list-table table")).map((t) => {
          const ths = Array.from(t.querySelectorAll("thead th"));
          return ths.map((th) => getComputedStyle(th.querySelector(".app-list-table__sash")!, "::after").backgroundColor);
        }),
      );
      expect(grips).toHaveLength(2);
      for (const row of grips) expect(row.every((colour) => colour === "rgba(0, 0, 0, 0)"), String(row)).toBe(true);
      // The grip is still there for the mouse (D-239): pointing at its header shows it.
      await page.locator("main .app-list-table thead th").first().hover();
      const shown = await page.evaluate(() => getComputedStyle(document.querySelector("main .app-list-table thead th .app-list-table__sash")!, "::after").backgroundColor);
      expect(shown).not.toBe("rgba(0, 0, 0, 0)");
      const gaps = await page.evaluate(() => ({
        h1: getComputedStyle(document.querySelector("main h1")!).marginBottom,
        caption: getComputedStyle(document.querySelector("main caption")!).marginBottom,
      }));
      expect(gaps).toEqual({ h1: "20px", caption: "14px" });
    }, MODEL_PERSON);
  });
}

test("MS5: with no proposal, the library's empty state stands in place of the table, and Versions still show", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(assets, async (base, conduit) => {
    seedModel(conduit);
    await openStudio(page, base, `/studio/model/proposals?dataset=${DATASET}`);
    await expect(page.locator("main .app-empty")).toHaveText("No proposals waiting");
    await expect(page.locator("main #proposals-caption")).toHaveCount(0);
    await expect(page.locator("main caption")).toHaveCount(1);
  }, MODEL_PERSON);
});

// Hand-off 079 (the owner still sees gaps at the top): v9's model.html, measured in the browser from its heading to the first box:
// at 1440 the tags 8px under the heading, the intro 8px, the buttons 10px, the changes band 10px (50px tall), Built on
// 12px (one row, the packs beside "Built on:", the hint under them), the first box 12px; the heading's foot to the first box 238px at 1440 and
// 278px at 1024. What the page draws beyond v9, and is allowed for, no more: the h1's 20px foot (izi 071's, against v9's 8px: 12px), the
// packs' tick boxes at the GOV.UK pack's 44px touch height (v9's row is 22px: 22px), and the starting point's Save with the pins' disclosure
// on one line (v9 ticks a pack with a script and has no save: 40px); 74px at 1440, and at 1024 a second row of packs (44px) as well. (The
// red run allowed 64px for both widths, an under-count that left out the h1's foot and the touch height; corrected with the build.)
//
// Which test fails if it is broken (rule 12): a gap over v9's 12px, the changes band taller than v9's, "Built on:" on a line of its own, or
// the boxes pushed down past v9's distance and that allowance -> MS6.
const V9_HEADING_FOOT_TO_FIRST_BOX: Record<number, number> = { 1440: 238, 1024: 278 };
const ALLOWED: Record<number, number> = { 1440: 74, 1024: 74 + 44 };

for (const width of [1440, 1024]) {
  test(`MS6: from the heading to the first box as v9 draws it, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(assets, async (base, conduit) => {
      seedModel(conduit);
      await openStudio(page, base, `/studio/model?dataset=${DATASET}`);
      const m = await page.evaluate(() => {
        const box = (e: Element | null) => e!.getBoundingClientRect();
        const kids = Array.from(document.querySelector(".studio-model")!.children).filter((e) => e.getBoundingClientRect().height > 0);
        const panels = document.querySelector(".studio-model-panels")!;
        const top = kids.slice(0, kids.indexOf(panels) + 1);
        return {
          gaps: top.slice(1).map((e, i) => Math.round(box(e).top - box(top[i]!).bottom)),
          band: Math.round(box(document.querySelector(".studio-model-changes")).height),
          legend: Math.round(box(document.querySelector(".studio-model-built-on legend")).top),
          firstPack: Math.round(box(document.querySelector(".studio-model-built-on .govuk-checkboxes__item")).top),
          legendHeight: Math.round(box(document.querySelector(".studio-model-built-on legend")).height),
          footToBox: Math.round(box(panels).top - box(document.querySelector("main h1")).bottom),
        };
      });
      for (const g of m.gaps) expect(g, JSON.stringify(m)).toBeLessThanOrEqual(12);
      expect(m.band, JSON.stringify(m)).toBeLessThanOrEqual(56);
      // "Built on:" and the first pack on one row (their tops within the row's height).
      expect(Math.abs(m.legend - m.firstPack), JSON.stringify(m)).toBeLessThan(m.legendHeight);
      expect(m.footToBox, JSON.stringify(m)).toBeLessThanOrEqual(V9_HEADING_FOOT_TO_FIRST_BOX[width]! + ALLOWED[width]!);
    }, MODEL_PERSON);
  });
}

// 0.7.7 item 0.11 (p44; the owner, 21 December: "white in place of blue"): the boxes of the model page (Entity types, Link types, Reference
// lists, the diagram, Versions) and the diagram's type boxes are not the theme's pale blue (`--surface-raised`, #f4f8fb); v9 draws the boxes on
// white and the type boxes in the grey band.
for (const width of [1440, 1024]) {
  test(`MS8: the model's boxes are white, not blue, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(assets, async (base, conduit) => {
      seedModel(conduit);
      await openStudio(page, base, `/studio/model?dataset=${DATASET}`);
      const seen = await page.evaluate(() => ({
        boxes: Array.from(document.querySelectorAll(".studio-model-box")).map((e) => getComputedStyle(e).backgroundColor),
        nodes: Array.from(document.querySelectorAll(".model-diagram__box")).map((e) => getComputedStyle(e).fill),
      }));
      expect(seen.boxes.length).toBeGreaterThan(3);
      for (const c of seen.boxes) expect(c).toBe("rgb(255, 255, 255)");
      expect(seen.nodes.length).toBeGreaterThan(0);
      for (const c of seen.nodes) expect(c).toBe("rgb(243, 242, 241)");
    }, MODEL_PERSON);
  });
}
