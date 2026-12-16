// Hand-off 021 (the small items from runner 66), as a browser draws it, with the pack's stylesheet and the fake Conduit (rule 14: no dev stack).
//   S21-1  p61: the provenance report's nine-column runs table scrolls inside its own named region at 1024, never the page
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { PROVENANCE_PERSON } from "../studioProvenanceWalk.js";
import { openStudio, withStudio } from "../studioServer.js";
import { DATASET } from "../../support/studioWorld.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const at = (n: number): string => new Date(Date.now() - n * 86_400_000).toISOString();
const run = (id: string, pipeline: string, n: number) => ({
  pipeline,
  run: { run_id: id, trigger: "schedule", started_at: at(n), finished_at: at(n), outcome: "succeeded", run_as: "eng-1", withheld: false, rows_read: 10, nodes_created: 12, nodes_referenced: 29, edges_created: 3, edges_updated: 1, rows_withdrawn: 0 },
});
const PERSON = {
  ...PROVENANCE_PERSON,
  provenance: {
    ...PROVENANCE_PERSON.provenance,
    "30d": { ...(PROVENANCE_PERSON.provenance as Record<string, Record<string, unknown>>)["30d"], runs: [run("run-2", "Visit bookings and prison visits register, weekly refresh from the booking system", 1), run("run-1", "PIN phone calls", 2), run("run-0", "Visit bookings and prison visits register, weekly refresh from the booking system", 9)] },
  },
};

for (const width of [1440, 1024]) {
  test("S21-1 (" + width + "): the runs table keeps its nine columns and scrolls inside its own named region, never the page", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(
      assets,
      async (base) => {
        await openStudio(page, base, "/studio/provenance?dataset=" + DATASET + "&period=30d");
        expect(await page.locator("table").last().locator("thead th").count(), "every column is kept").toBe(9);
        expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), "the page does not scroll sideways").toBe(false);
        const region = page.getByRole("group", { name: "Pipeline runs" });
        await expect(region, "the scroll frame is a named group").toBeVisible();
        const box = await region.boundingBox();
        expect((box?.x ?? 0) + (box?.width ?? 0), "the region ends inside the window").toBeLessThanOrEqual(width);
        // A table wider than its column (the runner's 757 px in 716) scrolls here, and a keyboard reaches it: the region is a stop.
        expect(await region.getAttribute("tabindex"), "the region is a keyboard stop").toBe("0");
      },
      PERSON as typeof PROVENANCE_PERSON,
    );
  });
}
