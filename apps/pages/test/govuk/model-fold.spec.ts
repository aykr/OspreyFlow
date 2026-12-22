// izi 074 (p44): the Domain model's entity form folds behind "Add an entity type" (a details), by keyboard and with scripts off; Built on
// is one row at 1024 and 1440.
//
// Which test fails if it is broken (rule 12): the full form open at rest, or the summary not a stop that Enter opens -> FD7;
// the fold not a details element with scripts off -> FD9; Built on wrapping into a column, or the core not first on the row -> FD10.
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
const URL_PATH = `/studio/model?dataset=${DATASET}`;

test("FD7: the full entity form is closed at rest, its summary is a stop, Enter opens it in place and the next Tab is its first field", async ({ page }) => {
  await withStudio(assets, async (base, conduit) => {
    seedModel(conduit);
    await openStudio(page, base, URL_PATH);
    const full = page.getByLabel("Name of the entity type");
    await expect(full).toBeHidden();
    const summary = page.locator(".studio-model-panels details > summary", { hasText: "Add an entity type" });
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(full).toBeVisible();
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => (document.activeElement as HTMLInputElement).name)).toBe("type_name");
    await page.keyboard.type("Berth");
    await page.getByRole("radio", { name: "Location" }).first().check();
    await page.getByRole("button", { name: "Add the entity type" }).click();
    await expect(page.locator(".govuk-inset-text[role=status]")).toContainText("Berth is added to the draft");
  }, MODEL_PERSON);
});

test("FD9: with scripts off the fold is a details element that opens by its summary", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  await viaProxy(context);
  const page = await context.newPage();
  await withStudio(assets, async (base, conduit) => {
    seedModel(conduit);
    await openStudio(page, base, URL_PATH);
    expect(await page.locator(".studio-model-panels details").first().getAttribute("open")).toBeNull();
    await page.locator(".studio-model-panels details > summary", { hasText: "Add an entity type" }).click();
    await expect(page.getByLabel("Name of the entity type")).toBeVisible();
  }, MODEL_PERSON);
  await context.close();
});

for (const width of [1024, 1440]) {
  test(`FD10: Built on is one row, the core first, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(assets, async (base, conduit) => {
      seedModel(conduit);
      await openStudio(page, base, URL_PATH);
      const boxes = page.locator(".studio-model-built-on__row input[type=checkbox]");
      const tops = await boxes.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      expect(tops).toHaveLength(4);
      // A row: v9's short pack names fit one line; ours are longer and may take a second, never a column (three lines would be one).
      expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(60);
      await expect(boxes.first()).toBeDisabled();
    }, MODEL_PERSON);
  });
}
