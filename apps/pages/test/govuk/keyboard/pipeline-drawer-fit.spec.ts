// sol2 023 (trial 99's usability pass, p50 and p51): the box settings panel (aside#drawer.pipeline-drawer) held a form 15 px wider than itself.
// Packed assets, the editor's own service, a source with a long file name and a step with long values, at 1440, 1280 and 1024. Which test fails
// if it is broken (rule 12):
//   nothing in the drawer is wider than its own box (scrollWidth over clientWidth by more than 2 px), for a source, a join and a derive ... DF1
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { viaProxy } from "../helpServer.js";
import { buildAssetsWithPack } from "../studioFrameLayoutWalk.js";
import type { Assets } from "../helpServer.js";
import { DATASET, PIPELINE_ID, editor, node, seedPreview, startEditorService, supplierOrders, ORDERS_GRAPH } from "../../support/pipelineEditorConduit.js";

const EDIT = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;
const PROFILE = {
  rows_sampled: 40,
  sample_is_whole_source: true,
  values_masked: false,
  columns: ["order_id", "a_rather_long_column_name_for_a_visit_reference", "quantity"].map((name) => ({ name, inferred_type: "text", null_count: 0, distinct_count: 40, recognised_patterns: [] })),
};
/** A source named as trial 99's was ("examples_wing_visits_log.csv", and longer), so a long value has to fit. */
const LONG = {
  ...ORDERS_GRAPH,
  nodes: ORDERS_GRAPH.nodes.map((n) =>
    n.id === "suppliers" ? node("suppliers", "source", "examples_wing_visits_log_with_a_very_long_name_indeed.csv", { ...n.config, source_location: "examples_wing_visits_log_with_a_very_long_name_indeed.csv" }) : n,
  ),
};

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildAssetsWithPack();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const people = () => seedPreview(editor({ pipelines: [supplierOrders({ pipeline: LONG })] }), { profile: PROFILE });

/** Every element of the drawer (and the drawer) wider than its own box by more than 2 px, said by tag, class and what it holds. */
async function spills(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const drawer = document.querySelector("aside#drawer") as HTMLElement | null;
    if (drawer === null) return ["no drawer"];
    const out: string[] = [];
    // An element whose own box runs past the drawer's content edge is a spill too, whatever it holds (it is what makes its parent scroll).
    const style = getComputedStyle(drawer);
    const edge = drawer.getBoundingClientRect().right - Number.parseFloat(style.paddingRight) - Number.parseFloat(style.borderRightWidth);
    for (const el of drawer.querySelectorAll<HTMLElement>("*")) {
      if (el.closest(".govuk-visually-hidden") !== null) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > edge + 2) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} runs ${Math.round(r.right - edge)} px past the panel "${(el.textContent ?? "").trim().slice(0, 30)}"`);
    }
    for (const el of [drawer, ...drawer.querySelectorAll<HTMLElement>("*")]) {
      if (el.closest(".govuk-visually-hidden") !== null) continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0) continue;
      if (el.scrollWidth > el.clientWidth + 2) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} (${el.scrollWidth} in ${el.clientWidth}) "${(el.textContent ?? "").trim().slice(0, 30)}"`);
    }
    return out;
  });
}

for (const width of [1440, 1280, 1024]) {
  for (const step of ["suppliers", "join_suppliers", "derive_total"]) {
    test(`DF1 (sol2 023): at ${width}, the settings of ${step} fit their panel`, async ({ page }) => {
      const s = await startEditorService(assets, people());
      try {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`${s.base}/session/sign-in`);
        await page.goto(`${s.base}${EDIT}`);
        await page.locator("figure.pipeline-canvas svg").waitFor();
        // The box is chosen as a person does: its settings form is the drawer (the read-only drawer has no form to spill).
        await page.locator(`[data-open="open:${step}"]`).first().click();
        await page.locator("aside#drawer form").waitFor();
        expect(await spills(page)).toEqual([]);
      } finally {
        await s.stop();
      }
    });
  }
}
