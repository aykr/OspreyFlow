// Hand-off 024 (uxf's one change for batch 5, and two page fixes), as a browser draws them with the pack's own stylesheet.
//   S24-1  the Pipelines table's caption is left-aligned (it was centred)
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { DATASET, DATASET_NAME, startPipelinesService } from "../pipelinesServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

for (const width of [1440, 1024]) {
  test("S24-1 (" + width + "): the Pipelines table's caption is left-aligned", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const s = await startPipelinesService(assets);
    try {
      await page.goto(s.base + "/session/sign-in");
      await page.goto(s.base + "/studio/pipelines?dataset=" + DATASET + "&view=list");
      const table = page.getByRole("table", { name: "Pipelines loading " + DATASET_NAME });
      await expect(table).toBeVisible();
      const align = await table.locator("caption").evaluate((e) => getComputedStyle(e).textAlign);
      expect(["left", "start"], "the caption is at the left, as the prototype's").toContain(align);
    } finally {
      await s.stop();
    }
  });
}
