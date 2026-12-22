// Reports › the report canvas, a dossier cited on it and a block changed, by keyboard alone, with scripts on and with scripts off (0.7.5
// group 6; `CLAUDE.md` rule 13). Against the owner's seed: "Wing F visits", a draft of two blocks (`../reportsSeed.ts`). Tab, arrows,
// typing and Enter only.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { withReportCanvas } from "../dossiersServer.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { CASE } from "../dossiersConduit.js";
import { reportsSeed } from "../reportsSeed.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const WING = `/reports/canvas?case=${CASE}&report=r-wing&edit=1`;

async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Tab never reached the target");
}

/** With the editing script a block's forms are folded away: open them from their summary by keyboard (scripts off: already open). */
async function openActions(page: Page, block: string): Promise<void> {
  const summary = page.locator("details.report-actions > summary", { hasText: `Change ${block}` });
  if (await summary.evaluate((s) => (s.parentElement as HTMLDetailsElement).open)) return;
  await tabTo(page, summary);
  await page.keyboard.press("Enter");
  await expect(summary.locator("xpath=..")).toHaveJSProperty("open", true);
}

for (const scripts of [true, false]) {
  test.describe(scripts ? "with scripts" : "with scripts off", () => {
    test.use({ javaScriptEnabled: scripts });

    test(`RCD1: a dossier chosen by arrows and put on the canvas (${scripts ? "on" : "off"})`, async ({ page }) => {
      await withReportCanvas(assets, async (base) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}${WING}`);
        await tabTo(page, page.locator('input[name="dossier"][type="radio"]:checked'));
        await page.keyboard.press("ArrowDown");
        await expect(page.locator('input[name="dossier"][type="radio"][value="d-callum"]')).toBeChecked();
        await tabTo(page, page.getByRole("button", { name: "Add the dossier" }));
        await page.keyboard.press("Enter");
        await expect(page.getByText("The block is on the report.")).toBeVisible();
        await expect(page.locator("main section.report-block h2")).toHaveText(["VISITED: over time, by week", "Callum Vance throws the packages himself", "VISITED: a table"]);
      }, "alex", reportsSeed());
    });

    test(`RCD3: Throw-over weeks read on the grid, then opened for editing from its own Edit link (${scripts ? "on" : "off"})`, async ({ page }) => {
      await withReportCanvas(assets, async (base) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}/reports/canvas?case=${CASE}&report=r-throw`);
        await expect(page.locator("main section.report-block h2")).toHaveText([
          "THROWOVER: over time, by week", "CALLED: over time, by week", "VISITED: by day and hour", "Ryan Vance runs the handset supply on Wing F",
        ]);
        // The read has no form and, with the script, no gesture: the blocks are not focusable.
        await expect(page.locator("main form")).toHaveCount(0);
        await expect(page.locator("section.report-block[tabindex]")).toHaveCount(0);
        // Hand-off 112 (RCE1): the read view's Edit is v9's button in the title row (a link drawn as a button).
        await tabTo(page, page.getByRole("button", { name: "Edit Throw-over weeks" }));
        await page.keyboard.press("Enter");
        await expect(page.getByRole("button", { name: "Tidy", exact: true })).toBeVisible();
      }, "alex", reportsSeed());
    });

    test(`RCD2: a block's view changed with its own form, by keyboard (${scripts ? "on" : "off"})`, async ({ page }) => {
      await withReportCanvas(assets, async (base) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}${WING}`);
        await openActions(page, "VISITED: a table");
        // The block's view radios: its own, by id; Count is the first, checked by the arrow from the table's.
        const mine = page.locator('section[data-block="b-vtable"] input[name="view"]:checked');
        await tabTo(page, mine);
        await page.keyboard.press("ArrowUp");
        await expect(page.locator('section[data-block="b-vtable"] input[name="view"][value="count"]')).toBeChecked();
        await tabTo(page, page.getByRole("button", { name: "Save how VISITED: a table shows" }));
        await page.keyboard.press("Enter");
        await expect(page.getByText("The block now shows what you chose.")).toBeVisible();
        await expect(page.locator("main section.report-block h2")).toHaveText(["VISITED: over time, by week", "VISITED: a count"]);
      }, "alex", reportsSeed());
    });
  });
}
