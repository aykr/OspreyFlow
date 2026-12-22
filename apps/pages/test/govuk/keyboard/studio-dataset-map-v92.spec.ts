// The dataset map to prototype v9.2 in a browser, scripts on (hand-off 097 points 1 and 2; the owner's D-288; `CLAUDE.md` rule 13): each
// group's fold is a real button with `aria-expanded`, its folded boxes out of the Tab order and its wires drawn to its title; "Fold every
// group" by keyboard; each stage's fold a real button, its folded rows out of the Tab order; the run order's Show switch, Find a pipeline,
// the Needs you links and the Jump to links by keyboard. `../scripts-off/studio-dataset-map-v92.spec.ts` is the same page with scripts off.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withStudio } from "../studioServer.js";
import { focusThenEnter } from "../focusThenEnter.js";
import { V91_PERSON, openV91 } from "../studioDatasetMapV91Walk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** A wire's first point, in the page's coordinates. */
async function wireStart(page: Page, from: string): Promise<{ x: number; y: number } | null> {
  return page.locator(`svg.dataset-map-wires path[data-from="${from}"]`).first().evaluate((p) => {
    const svg = (p as SVGPathElement).ownerSVGElement as SVGSVGElement;
    const box = svg.getBoundingClientRect();
    const n = ((p.getAttribute("d") ?? "").match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    return n.length < 2 ? null : { x: box.left + (n[0] as number), y: box.top + (n[1] as number) };
  });
}
const rowOf = (page: Page, name: string) => page.locator("tr.dataset-map-run__row").filter({ has: page.getByRole("link", { name, exact: true }) });
const focusedText = (page: Page): Promise<string> => page.evaluate(() => (document.activeElement?.textContent ?? "").replace(/\s+/g, " ").trim());

test.describe("the dataset map to prototype v9.2, scripts on", () => {
  test("V92-K1: a group's fold is a button with aria-expanded; folded, its boxes leave the Tab order and its wires end at its title", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await openV91(page, base, conduit);
        const files = page.getByRole("button", { name: /^Files \(CSV\) 2$/ });
        await expect(files).toHaveAttribute("aria-expanded", "true");
        await expect(page.locator("a.dataset-map-group__fold")).toHaveCount(0);
        await focusThenEnter(page, files);
        await expect(files).toHaveAttribute("aria-expanded", "false");
        await expect(page.locator('[data-key="source:pid_establishment_plan.csv"]')).toBeHidden();
        // Tab from the fold goes on to the next group's fold: nothing folded is reachable.
        await page.keyboard.press("Tab");
        expect(await focusedText(page)).toMatch(/^Databases 1$/);
        // Its wires are kept, drawn from the group's title.
        const head = (await files.boundingBox())!;
        await expect
          .poll(async () => {
            const at = await wireStart(page, "source:pid_establishment_plan.csv");
            return at !== null && Math.abs(at.x - (head.x + head.width)) < 3 && Math.abs(at.y - (head.y + head.height / 2)) < 3;
          })
          .toBe(true);
        await files.focus();
        await page.keyboard.press("Enter");
        await expect(files).toHaveAttribute("aria-expanded", "true");
        await expect(page.locator('[data-key="source:pid_establishment_plan.csv"]')).toBeVisible();
        // Fold every group, by keyboard: every fold false, the button now "Open every group".
        await focusThenEnter(page, page.getByRole("button", { name: "Fold every group" }));
        expect(await page.locator('button.dataset-map-group__fold[aria-expanded="true"]').count()).toBe(0);
        expect(await page.locator("button.dataset-map-group__fold").count()).toBeGreaterThanOrEqual(5);
        await expect(page.getByRole("button", { name: "Open every group" })).toBeFocused();
        await expect(page.getByRole("link", { name: "Fold every group" })).toHaveCount(0);
      },
      V91_PERSON,
    );
  });

  test("V92-K2: a stage's fold is a button; stages with nothing needing you start folded and their rows are not in the Tab order", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        await openV91(page, base, conduit);
        const one = page.getByRole("button", { name: /^Stage 1 — runs first — 2 pipelines, all deployed$/ });
        const three = page.getByRole("button", { name: /^Stage 3 — after stage 2 — 1 pipeline, 1 draft$/ });
        await expect(one).toHaveAttribute("aria-expanded", "false");
        await expect(three).toHaveAttribute("aria-expanded", "true");
        await expect(rowOf(page, "Cameras")).toBeHidden();
        // Tab from stage 1's fold skips its folded rows to stage 2's fold.
        await one.focus();
        await page.keyboard.press("Tab");
        expect(await focusedText(page)).toMatch(/^Stage 2 /);
        await focusThenEnter(page, one);
        await expect(one).toHaveAttribute("aria-expanded", "true");
        await expect(rowOf(page, "Cameras")).toBeVisible();
        await page.keyboard.press("Tab");
        expect(await focusedText(page)).toBe("Cameras");
        await focusThenEnter(page, page.getByRole("button", { name: "Fold every stage" }));
        expect(await page.locator('button.dataset-map-run__stage-button[aria-expanded="true"]').count()).toBe(0);
        await expect(page.getByRole("button", { name: "Open every stage" })).toBeFocused();
      },
      V91_PERSON,
    );
  });

  test("V92-K3: Show, Find a pipeline, Jump to and a Needs you link, each by keyboard", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        await openV91(page, base, conduit);
        const shown = () => page.locator("tr.dataset-map-run__row:visible td:nth-child(2) a").allTextContents();
        await focusThenEnter(page, page.getByRole("link", { name: "Needs you 1" }));
        await expect(page.getByRole("link", { name: "Needs you 1" })).toHaveAttribute("aria-current", "true");
        await expect.poll(shown).toEqual(["Number-plate reads"]);
        await focusThenEnter(page, page.getByRole("link", { name: "Deployed 3" }));
        await expect.poll(shown).toEqual(["Cameras", "Establishment plan", "Prisoners (NOMIS)"]);
        await focusThenEnter(page, page.getByRole("link", { name: "All 4" }));
        const find = page.getByLabel("Find a pipeline");
        await find.focus();
        await page.keyboard.type("prison");
        await expect.poll(shown).toEqual(["Prisoners (NOMIS)"]);
        await page.keyboard.press("Enter");
        await expect(page).not.toHaveURL(/find=/);
        await find.fill("");
        await expect.poll(async () => (await shown()).includes("Number-plate reads")).toBe(true);
        await focusThenEnter(page, page.locator(".dataset-map-run__jump").getByRole("link", { name: "Stage 2" }));
        await expect(page).toHaveURL(/#dataset-map-stage-2$/);
        await expect(page.locator("#dataset-map-stage-2")).toBeInViewport();
        await focusThenEnter(page, page.locator(".dataset-map-needs").getByRole("link", { name: "4 Number-plate reads" }));
        await expect(page).toHaveURL(/chosen=pipeline:r-reads#dataset-map-row-r-reads$/);
        await expect(page.locator('[data-key="pipeline:r-reads"]')).toHaveClass(/dataset-map-drawing__box--chosen/);
        await expect(rowOf(page, "Number-plate reads")).toHaveClass(/dataset-map-run__row--chosen/);
        await expect(rowOf(page, "Number-plate reads")).toBeVisible();
      },
      V91_PERSON,
    );
  });
});
