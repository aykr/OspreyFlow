// The dataset map to draft v9.1 in a browser, scripts on (hand-off 080; the owner's D-263; `CLAUDE.md` rule 13): the lines drawn from
// each source to its pipelines and from each pipeline to its types, a group and a stage folded and unfolded by keyboard (a folded group's
// lines end at its heading), "Fold every group" and "Fold every stage", a run-order row selected by mouse and by keyboard lighting its
// pipeline, and the layout at 1024 and 1440. `../scripts-off/studio-dataset-map-v91.spec.ts` is the same page with scripts off.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withStudio } from "../studioServer.js";
import { focusThenEnter } from "../focusThenEnter.js";
import { V91_PATH, V91_PERSON, middleKeys, openV91 } from "../studioDatasetMapV91Walk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** Each wire's two ends, read from its drawn path ("M x1 y1 C … x2 y2"), in the page's coordinates. */
async function wireEnds(page: Page): Promise<{ from: string; to: string; d: string; start: { x: number; y: number }; end: { x: number; y: number }; stroke: string }[]> {
  return page.locator("svg.dataset-map-wires path").evaluateAll((paths) =>
    paths.map((p) => {
      const path = p as SVGPathElement;
      const svg = path.ownerSVGElement as SVGSVGElement;
      const box = svg.getBoundingClientRect();
      const d = path.getAttribute("d") ?? "";
      const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      return {
        from: path.getAttribute("data-from") ?? "",
        to: path.getAttribute("data-to") ?? "",
        d,
        start: { x: box.left + (n[0] ?? NaN), y: box.top + (n[1] ?? NaN) },
        end: { x: box.left + (n[n.length - 2] ?? NaN), y: box.top + (n[n.length - 1] ?? NaN) },
        stroke: getComputedStyle(path).stroke,
      };
    }),
  );
}

test.describe("the dataset map to draft v9.1, scripts on", () => {
  test("V91-K1: the lines are drawn, a source's from its right edge to its pipeline's left; a group folded by keyboard takes its lines to its heading", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await openV91(page, base, conduit);
        await expect(page.locator("svg.dataset-map-wires path").first()).toBeAttached();
        const wires = await wireEnds(page);
        expect(wires.length).toBeGreaterThanOrEqual(10);
        for (const w of wires) expect(w.d, `${w.from} -> ${w.to} is drawn`).toMatch(/^M\s*-?\d/);
        const plan = wires.find((w) => w.from === "source:pid_establishment_plan.csv" && w.to === "pipeline:r-plan");
        const source = (await page.locator('[data-key="source:pid_establishment_plan.csv"]').boundingBox())!;
        const pipe = (await page.locator('[data-key="pipeline:r-plan"]').boundingBox())!;
        expect(Math.abs((plan?.start.x ?? 0) - (source.x + source.width))).toBeLessThan(3);
        expect(Math.abs((plan?.end.x ?? 0) - pipe.x)).toBeLessThan(10);
        // Fold the files group by keyboard: its fold button (v9.2, hand-off 097), Enter; its boxes go, its lines end at its title.
        const summary = page.getByRole("button", { name: /^Files \(CSV\) 2$/ });
        await focusThenEnter(page, summary);
        await expect(summary).toHaveAttribute("aria-expanded", "false");
        await expect(page.locator('[data-key="source:pid_establishment_plan.csv"]')).toBeHidden();
        const head = (await summary.boundingBox())!;
        await expect.poll(async () => {
          const folded = (await wireEnds(page)).find((w) => w.from === "source:pid_establishment_plan.csv");
          return folded !== undefined && Math.abs(folded.start.y - (head.y + head.height / 2)) < 3 && Math.abs(folded.start.x - (head.x + head.width)) < 3;
        }).toBe(true);
        // Enter again unfolds it.
        await page.keyboard.press("Enter");
        await expect(summary).toHaveAttribute("aria-expanded", "true");
        await expect(page.locator('[data-key="source:pid_establishment_plan.csv"]')).toBeVisible();
      },
      V91_PERSON,
    );
  });

  test("V91-K2: a stage folds and unfolds by keyboard from its heading button; Fold every stage and Fold every group fold them all", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        await openV91(page, base, conduit);
        // Prototype v9.2 (hand-off 097): a stage with nothing needing you starts folded; its button names its line.
        const stage = page.getByRole("button", { name: "Stage 1 — runs first — 2 pipelines, all deployed" });
        await expect(stage).toHaveAttribute("aria-expanded", "false");
        // A row by its own pipeline's link (another row may name it in its "after:" line).
        const rowOf = (name: string) => page.locator("tr.dataset-map-run__row").filter({ has: page.getByRole("link", { name, exact: true }) });
        await expect(rowOf("Cameras")).toBeHidden();
        await focusThenEnter(page, stage);
        await expect(stage).toHaveAttribute("aria-expanded", "true");
        await expect(rowOf("Cameras")).toBeVisible();
        await expect(rowOf("Number-plate reads")).toBeVisible();
        await page.keyboard.press("Enter");
        await expect(stage).toHaveAttribute("aria-expanded", "false");
        await expect(rowOf("Cameras")).toBeHidden();
        const every = page.getByRole("button", { name: "Fold every stage" });
        await focusThenEnter(page, every);
        for (const name of [/^Stage 1 /, /^Stage 2 /, /^Stage 3 /]) await expect(page.getByRole("button", { name })).toHaveAttribute("aria-expanded", "false");
        await expect(page.getByRole("button", { name: "Open every stage" })).toBeFocused();
        const groups = page.getByRole("button", { name: "Fold every group" });
        await focusThenEnter(page, groups);
        expect(await page.locator('button.dataset-map-group__fold[aria-expanded="true"]').count()).toBe(0);
        await expect(page.getByRole("button", { name: "Open every group" })).toBeVisible();
      },
      V91_PERSON,
    );
  });

  test("V91-K3: a run-order row selected by mouse, and by keyboard, lights its pipeline: its box chosen, its lines blue, the rest faded", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        // Every stage open (v9.2: stages with nothing needing you start folded).
        await openV91(page, base, conduit, `${V91_PATH}&stages=1,2,3`);
        const row = page.locator("tr.dataset-map-run__row", { hasText: "Prisoners (NOMIS)" });
        await row.getByRole("link", { name: "Prisoners (NOMIS)" }).click();
        await expect(page).toHaveURL(/chosen=pipeline:r-people#detail$/);
        await expect(page.locator("tr.dataset-map-run__row--chosen")).toHaveText(/Prisoners \(NOMIS\)/);
        await expect(page.locator('[data-key="pipeline:r-people"]')).toHaveClass(/dataset-map-drawing__box--chosen/);
        await expect(page.getByRole("complementary", { name: "Prisoners (NOMIS)" })).toBeVisible();
        const wires = await wireEnds(page);
        const blue = "rgb(29, 112, 184)";
        for (const w of wires) {
          const touches = w.from === "pipeline:r-people" || w.to === "pipeline:r-people";
          if (touches) expect(w.stroke, `${w.from} -> ${w.to}`).toBe(blue);
          else expect(w.stroke, `${w.from} -> ${w.to}`).not.toBe(blue);
        }
        // By keyboard: back to the map, Tab to Cameras' row link, Enter.
        await page.goto(`${base}/studio/dataset-map?dataset=harbour-extract&stages=1,2,3`);
        await focusThenEnter(page, page.locator("tr.dataset-map-run__row").getByRole("link", { name: "Cameras", exact: true }));
        await expect(page).toHaveURL(/chosen=pipeline:r-cams#detail$/);
        await expect(page.locator('[data-key="pipeline:r-cams"]')).toHaveClass(/dataset-map-drawing__box--chosen/);
      },
      V91_PERSON,
    );
  });

  test("V91-K4: at 1440 and 1024 the three columns sit side by side, each pipeline once in run order, the Detail panel right of the run order", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        for (const width of [1440, 1024]) {
          await page.setViewportSize({ width, height: 900 });
          await openV91(page, base, conduit);
          expect(await middleKeys(page)).toEqual(["pipeline:r-cams", "pipeline:r-plan", "pipeline:r-people", "pipeline:r-reads"]);
          const [s, p, m] = await Promise.all(["sources", "pipelines", "model"].map(async (c) => (await page.locator(`[data-col="${c}"]`).boundingBox())!));
          expect(s!.x + s!.width, `${width}: sources left of pipelines`).toBeLessThanOrEqual(p!.x);
          expect(p!.x + p!.width, `${width}: pipelines left of the model`).toBeLessThanOrEqual(m!.x);
          const run = (await page.locator("#dataset-map-run").boundingBox())!;
          const detail = (await page.locator("aside.dataset-map-panel").boundingBox())!;
          expect(detail.x, `${width}: Detail right of the run order`).toBeGreaterThanOrEqual(run.x + run.width);
          expect(Math.abs(detail.y - run.y), `${width}: Detail level with the run order`).toBeLessThan(40);
          // Hand-off 088 item 4: v9.1's Detail column is 300 px at both widths.
          expect(Math.round(detail.width), `${width}: Detail is v9.1's 300 px`).toBe(300);
        }
      },
      V91_PERSON,
    );
  });
});
