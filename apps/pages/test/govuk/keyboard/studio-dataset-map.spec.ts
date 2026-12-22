// The dataset map on the GOV.UK tree by keyboard, with scripts on (slice GS2; `CLAUDE.md` rule 13; scenario DM12, DM17 to DM19): the
// Default tree's walk (`apps/pages/keyboard/studio-dataset-map.spec.ts`) on the GOV.UK service, OSPREY_PAGES_TREE: "govuk", started by
// `../studioServer.ts`. Tab reaches every stop in the page's order; Space ticks a box; Enter on Save the run order saves it; a cycle is
// refused in an error summary. `../scripts-off/studio-dataset-map.spec.ts` is the same with scripts off.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withStudio } from "../studioServer.js";
import { MAP_PERSON, MAP_TAB_ORDER, PANEL_PERSON, TALL_PERSON, drawnBoxesWalk, mapTabOrder, notMappedWalk, openMap, panelWalk, proveTheMap, refuseTheCycle, setTheOrder } from "../studioDatasetMapWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("the dataset map on the GOV.UK tree by keyboard", () => {
  test("GD1 (DM12, DM60): every stop is a native one, in the page's own order, and a filter typed and sent by Enter comes back to the map", async ({ page }) => {
    await withStudio(
      assets,
      async (base) => {
        await openMap(page, base);
        await proveTheMap(page);
        expect(await mapTabOrder(page)).toEqual(MAP_TAB_ORDER);
        // One dataset offers no switch (batch 1, slice 14); the map's own GET form is its filter (slice 4).
        // The filter is folded after the map (dfl 001, p59): Enter on its summary opens it, by keyboard.
        await page.locator("#dataset-map-filters > summary").focus();
        await page.keyboard.press("Enter");
        await page.getByLabel("Show the pipelines whose name holds").focus();
        await page.keyboard.type("Visits");
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/studio\/dataset-map\?dataset=harbour-extract.*pipelines=Visits/);
        await expect(page.getByText("Showing 1 of the 2 pipelines you can see")).toBeVisible();
        await page.getByRole("link", { name: "Show every pipeline" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/studio\/dataset-map\?dataset=harbour-extract/);
        await proveTheMap(page);
      },
      MAP_PERSON,
    );
  });

  test("GD2 (DM17, DM18): Space ticks a box, Tab reaches Save the run order, Enter saves it", async ({ page }) => {
    await withStudio(assets, async (base, conduit) => setTheOrder(page, base, conduit), MAP_PERSON);
  });

  test("GD3 (DM19): a cycle saved by keyboard is refused in an error summary naming its pipelines, the tick kept", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        await setTheOrder(page, base, conduit);
        await refuseTheCycle(page, conduit);
      },
      MAP_PERSON,
    );
  });

  test("DM78: the map's three columns sit inside its frame, every Domain model box fully visible, at 1440; at 1024 the frame scrolls as v9.1's does; at 390 it scrolls in a named frame that is a tab stop", async ({ page }) => {
    // Draft v9.1 (hand-off 080; the owner's D-263): the columns are HTML in the frame (v9.1's `.canvas`), which scrolls sideways only
    // where the window is narrower than v9.1's 780 px of columns. The pack's own stylesheet joined in, so the page's width is a deployment's.
    await withStudio(
      await buildPackedAssets(),
      async (base) => {
        for (const [width, height] of [[1440, 900], [1024, 768]] as const) {
          await page.setViewportSize({ width, height });
          await openMap(page, base);
          const frame = page.locator(".dataset-map-drawing__scroll");
          // At 1440 nothing scrolls; at 1024 the frame is narrower than v9.1's 780 px of columns and scrolls sideways inside itself, as
          // v9.1's own canvas does at 1024 (its `overflow-x: auto`), the page not.
          if (width === 1440) expect(await frame.evaluate((el) => el.scrollWidth <= el.clientWidth), width + ": nothing to scroll to").toBe(true);
          else expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), width + ": the page itself does not scroll sideways").toBe(true);
          if (width === 1024) continue;
          const room = (await frame.boundingBox()) as { x: number; width: number };
          const types = page.locator('.dataset-map-drawing a[data-key^="type:"], .dataset-map-drawing a[data-key^="link:"]');
          expect(await types.count()).toBeGreaterThan(0);
          for (const box of await types.all()) {
            const at = (await box.boundingBox()) as { x: number; width: number };
            expect(at.x, width + ": a Domain model box starts inside the frame").toBeGreaterThanOrEqual(room.x - 0.5);
            expect(at.x + at.width, width + ": a Domain model box ends inside the frame").toBeLessThanOrEqual(room.x + room.width + 0.5);
          }
        }
        await page.setViewportSize({ width: 390, height: 800 });
        await openMap(page, base);
        const narrow = page.getByRole("group", { name: "The dataset map, scrolling" });
        await expect(narrow).toHaveAttribute("tabindex", "0");
        expect(await narrow.evaluate((el) => el.scrollWidth > el.clientWidth), "390: the drawing scrolls inside its own frame").toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "390: the page itself does not scroll sideways").toBe(true);
      },
      MAP_PERSON,
    );
  });

  test("DM86: no text sits outside its box (8 px in from each edge) at 1440 and 1024, a long name wraps whole, and line 2 is not underlined", async ({ page }) => {
    // Draft v9.1 (hand-off 080): a box is v9.1's, its padding 6 px by 8 px, its words wrapping in it (never clipped), so boxes differ in
    // height as their words do. Names as long as the real seed's ("Number-plate reads, one row per pass"), so an overflow would show.
    const long = {
      ...MAP_PERSON,
      pipelines: [
        ...(MAP_PERSON.pipelines ?? []),
        { recipe_id: "r9", version: 2, status: "flagged", label: "Number-plate reads from the roadside cameras, one row per pass", dataset_id: "harbour-extract", source_location: "/var/lib/osprey/ingest/uploads/pid_anpr_cameras_with_a_very_long_name.csv", pipeline: { nodes: [{ id: "s", kind: "source", label: "S", config: { source_location: "/var/lib/osprey/ingest/uploads/pid_anpr_cameras_with_a_very_long_name.csv" } }], edges: [] }, row_template: { entities: [{ ref: "a", type: "Organisation_with_a_very_long_type_name", pole_class: "organisation" }], edges: [] } },
      ],
    };
    await withStudio(
      await buildPackedAssets(),
      async (base) => {
        for (const [width, height] of [[1440, 900], [1024, 768]] as const) {
          await page.setViewportSize({ width, height });
          await openMap(page, base);
          const found = await page.evaluate(() => {
            const out: { key: string; left: number; right: number; line2: string; whole: boolean }[] = [];
            for (const box of Array.from(document.querySelectorAll<HTMLElement>(".dataset-map-drawing a[data-key]"))) {
              const r = box.getBoundingClientRect();
              const spans = Array.from(box.querySelectorAll<HTMLElement>(".dataset-map-drawing__name, .dataset-map-drawing__kind"));
              const range = document.createRange();
              const rects = spans.flatMap((sp) => {
                range.selectNodeContents(sp);
                return Array.from(range.getClientRects());
              });
              const sub = box.querySelector<HTMLElement>(".dataset-map-drawing__kind");
              out.push({
                key: box.getAttribute("data-key") ?? "",
                left: Math.min(...rects.map((b) => b.left)) - r.left,
                right: r.right - Math.max(...rects.map((b) => b.right)),
                line2: getComputedStyle(box).textDecorationLine + "/" + (sub ? getComputedStyle(sub).textDecorationLine : "none"),
                whole: box.scrollWidth <= box.clientWidth + 1,
              });
            }
            return out;
          });
          expect(found.length).toBeGreaterThan(5);
          for (const f of found) {
            expect(f.left, width + " " + f.key + ": text starts 8 px in").toBeGreaterThanOrEqual(7.5);
            expect(f.right, width + " " + f.key + ": text ends inside the box").toBeGreaterThanOrEqual(0);
            expect(f.whole, width + " " + f.key + ": nothing runs past the box").toBe(true);
            expect(f.line2, width + " " + f.key + ": line 2 is not underlined").toBe("none/none");
          }
          await expect(page.locator('[data-key="pipeline:r9"] .dataset-map-drawing__name')).toHaveText("Number-plate reads from the roadside cameras, one row per pass");
        }
      },
      long,
    );
  });

  test("DM87: at 1440 and 1024 the map's frame holds the whole map: nothing runs past its foot, nothing scrolls inside it, the text under it starts below it", async ({ page }) => {
    // Hand-off 071 item 4 (a), D-255, and draft v9.1 (hand-off 080): the frame grows with its columns; a map taller than the window makes
    // the page longer, and the run order and the Detail panel start below it.
    await withStudio(
      await buildPackedAssets(),
      async (base) => {
        for (const [width, height] of [[1440, 900], [1024, 768]] as const) {
          await page.setViewportSize({ width, height });
          await openMap(page, base);
          await expect(page.locator("[data-canvas-zoom]")).toBeVisible();
          const frame = page.locator(".dataset-map-drawing__scroll");
          const at = await frame.evaluate((el) => {
            const cols = el.querySelector(".dataset-map-cols") as HTMLElement;
            const below = document.querySelector(".dataset-map-below") as HTMLElement;
            return { frame: el.getBoundingClientRect().bottom, cols: cols.getBoundingClientRect().bottom, colsHeight: cols.getBoundingClientRect().height, below: below.getBoundingClientRect().top, scrolls: el.scrollHeight - el.clientHeight };
          });
          expect(at.colsHeight, width + ": the map is taller than the window, so the case is real").toBeGreaterThan(height * 0.8);
          expect(at.cols, width + ": the columns end inside their frame").toBeLessThanOrEqual(at.frame + 0.5);
          expect(at.scrolls, width + ": nothing scrolls up and down inside the frame").toBeLessThanOrEqual(1);
          expect(at.below, width + ": what is under the map starts below it").toBeGreaterThanOrEqual(at.frame);
        }
      },
      TALL_PERSON,
    );
  });

  test("GD4 (DM93): Enter on \"3 not mapped yet\" opens \"Not mapped yet (3)\" at the list of the types not mapped yet; The map in tables holds the table", async ({ page }) => {
    await withStudio(assets, async (base) => notMappedWalk(page, base), MAP_PERSON);
  });

  test("DM37: Tab reaches each box of the drawing, column by column, and Enter on one follows its link", async ({ page }) => {
    await withStudio(assets, async (base) => drawnBoxesWalk(page, base), MAP_PERSON);
  });

  test("DM48: Enter on a box opens its panel, Tab reaches Test, Enter draws the outcome, Clear returns to the box", async ({ page }) => {
    await withStudio(assets, async (base) => panelWalk(page, base), PANEL_PERSON);
  });
});
