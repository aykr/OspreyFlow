// Reports › Reports, the report canvas, by keyboard alone, with scripts on and with scripts off (FS6, FC12; R99: every drag of the
// prototype is a button; `CLAUDE.md` rule 13; ADR-152 decision 6 and I4). Each case proves its actions end to end: a report started from
// the list, a block added and another, one moved up and down again, one removed, the blocks tidied and the version published; and an
// existing report opened by Edit from the list and its title changed. No `page.mouse`, no `.click()`, no script's focus on a field: Tab,
// arrows, typing and Enter only. The first block is added from the palette beside the empty canvas (Add CALLED; hand-off 071 item 3). The service is started for the `govuk` tree against `reportCanvasConduit.ts`, which refuses what the
// real `…/canvas-reports` routes refuse and keeps what a form changes. `../scripts-off/report-canvas.spec.ts` is the same walk followed
// by links and forms alone.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { REPORT_CANVAS_PAGE, withReportCanvas } from "../dossiersServer.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** Tab, from wherever the focus is, until the target holds it: by the keyboard alone. */
async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 160; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Tab never reached the target");
}

async function press(page: Page, target: Locator): Promise<void> {
  await tabTo(page, target);
  await page.keyboard.press("Enter");
}

/** With the editing script a block's forms are folded away: open them from their summary by keyboard (scripts off: already open). */
async function openActions(page: Page, block: string): Promise<void> {
  const summary = page.locator("details.report-actions > summary", { hasText: `Change ${block}` });
  if (await summary.evaluate((s) => (s.parentElement as HTMLDetailsElement).open)) return;
  await press(page, summary);
  await expect(summary.locator("xpath=..")).toHaveJSProperty("open", true);
}

const blockHeadings = (page: Page): Locator => page.locator("main section.report-block h2");

/** Create a report, name it, add two blocks, move one up and down again, remove one, tidy and publish. */
async function startToPublish(page: Page, base: string, scripts: boolean): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${REPORT_CANVAS_PAGE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Reports");
  await press(page, page.getByRole("button", { name: "Create a new report" }));
  await expect(page.getByText("The report is started.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Untitled report");
  await tabTo(page, page.locator("#title"));
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Weekend calls");
  await press(page, page.getByRole("button", { name: "Change the title" }));
  await expect(page.getByText("The title is changed.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Weekend calls");
  // v9's empty canvas (hand-off 071 item 3), and its palette's Add (hand-off 090): v9's question for the kind, a dialog with scripts and
  // the same question on the page without; its first view chosen, Count chosen by arrows, then Put it on the canvas.
  await expect(page.getByText("Drag a kind of item or event here to start.")).toBeVisible();
  await expect(page.locator(".report-palette__item", { hasText: "CALLED" }).locator(".report-palette__count")).toHaveText("4");
  await press(page, page.getByRole(scripts ? "button" : "link", { name: "Add CALLED" }));
  await expect(page.getByRole("heading", { name: "How should CALLED show?" })).toBeVisible();
  const chooser = page.locator(".report-chooser:visible");
  await expect(chooser.locator('input[name="view"]:checked')).toHaveValue("over_time");
  await tabTo(page, chooser.locator('input[name="view"]:checked'));
  for (let i = 0; i < 2; i += 1) await page.keyboard.press("ArrowDown");
  await expect(chooser.locator('input[name="view"][value="count"]')).toBeChecked();
  await press(page, page.getByRole("button", { name: "Put it on the canvas" }));
  await expect(page.getByText("The block is on the report.")).toBeVisible();
  await expect(blockHeadings(page)).toHaveText(["CALLED: a count"]);

  // Another: the view chosen by arrows, Count to Over time, by week.
  await tabTo(page, page.locator("#kind"));
  await page.keyboard.type("CALLED");
  await tabTo(page, page.locator('form:has(#kind) input[name="view"]:checked'));
  for (let i = 0; i < 3; i += 1) await page.keyboard.press("ArrowDown");
  await expect(page.locator('form:has(#kind) input[name="view"][value="over_time"]')).toBeChecked();
  await press(page, page.getByRole("button", { name: "Add the block" }));
  await expect(page.getByText("The block is on the report.")).toBeVisible();
  await expect(blockHeadings(page)).toHaveText(["CALLED: a count", "CALLED: over time, by week"]);

  // Every drag a button (R99): up, then down again.
  await openActions(page, "CALLED: over time, by week");
  await press(page, page.getByRole("button", { name: "Move CALLED: over time, by week up" }));
  await expect(page.getByText("The block is moved.")).toBeVisible();
  await expect(blockHeadings(page)).toHaveText(["CALLED: over time, by week", "CALLED: a count"]);
  await openActions(page, "CALLED: over time, by week");
  await press(page, page.getByRole("button", { name: "Move CALLED: over time, by week down" }));
  await expect(page.getByText("The block is moved.")).toBeVisible();
  await expect(blockHeadings(page)).toHaveText(["CALLED: a count", "CALLED: over time, by week"]);

  await openActions(page, "CALLED: a count");
  await press(page, page.getByRole("button", { name: "Remove CALLED: a count" }));
  await expect(page.getByText("The block is removed.")).toBeVisible();
  await expect(blockHeadings(page)).toHaveText(["CALLED: over time, by week"]);
  await press(page, page.getByRole("button", { name: "Tidy", exact: true }));
  await expect(page.getByText("The blocks are laid out again.")).toBeVisible();
  await press(page, page.getByRole("button", { name: "Publish this version" }));
  await expect(page.getByText("This version is published and frozen. Reports viewers can read it in Reports, Published.")).toBeVisible();

  // Done, back to the list: the report is there, published.
  await press(page, page.getByRole("link", { name: "Back to the case's reports" }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Reports");
  await expect(page.getByRole("link", { name: "Weekend calls", exact: true })).toBeVisible();
}

/** An existing report opened by Edit from the list, its title changed, then Done to read it. */
async function editFromTheList(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${REPORT_CANVAS_PAGE}`);
  await press(page, page.getByRole("link", { name: "Edit Calls around the throw-overs" }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Calls around the throw-overs");
  await tabTo(page, page.locator("#title"));
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Calls around the March throw-overs");
  await press(page, page.getByRole("button", { name: "Change the title" }));
  await expect(page.getByText("The title is changed.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Calls around the March throw-overs");
  // Hand-off 112 (RCE2): Done is v9's button in the Edit title row (a link drawn as a button).
  await press(page, page.getByRole("button", { name: "Done", exact: true }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Calls around the March throw-overs");
  await expect(page.getByRole("button", { name: "Tidy", exact: true })).toHaveCount(0);
}

test.describe("the report canvas with scripts", () => {
  test("RCK1: a report started, two blocks added, one moved up and down, one removed, tidied and published, by keyboard alone", async ({ page }) => {
    await withReportCanvas(assets, (base) => startToPublish(page, base, true));
  });
  test("RCK2: a report opened by Edit from the list and its title changed, by keyboard alone", async ({ page }) => {
    await withReportCanvas(assets, (base) => editFromTheList(page, base));
  });
  test("RCK5: v9's question by keyboard (hand-off 090): its focus kept inside, Esc and Cancel close it and give the focus back; a breakdown by a property; a dossier's Add", async ({ page }) => {
    await withReportCanvas(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${REPORT_CANVAS_PAGE}&report=r-calls&edit=1`);
      const opener = page.getByRole("button", { name: "Add Person" });
      await press(page, opener);
      const dialog = page.getByRole("dialog", { name: "How should Person show?" });
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('input[name="view"][value="count"]')).toBeFocused();
      // Round the dialog and back: the focus never leaves it.
      for (let i = 0; i < 8; i += 1) {
        await page.keyboard.press("Tab");
        expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(dialog).toBeVisible();
      await press(page, dialog.getByRole("button", { name: "Cancel" }));
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();

      // Breakdown by a property: Count to Breakdown by arrows, then the property Role.
      await page.keyboard.press("Enter");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await expect(dialog.locator('input[name="view"][value="breakdown"]')).toBeChecked();
      await tabTo(page, dialog.locator('input[name="property"]').first());
      await page.keyboard.press("ArrowDown");
      await expect(dialog.locator('input[name="property"][value="Role"]')).toBeChecked();
      await press(page, dialog.getByRole("button", { name: "Put it on the canvas" }));
      await expect(page.getByText("The block is on the report.")).toBeVisible();
      await expect(blockHeadings(page).filter({ hasText: "Person: breakdown by Role" })).toHaveCount(1);

      // A dossier's Add puts it on the canvas at once, as v9.
      await press(page, page.getByRole("button", { name: "Add Dossier d-open" }));
      await expect(page.getByText("The block is on the report.")).toBeVisible();
      await expect(blockHeadings(page).filter({ hasText: "Dossier d-open" })).toHaveCount(1);
    });
  });
});

test.describe("the report canvas with scripts off", () => {
  test.use({ javaScriptEnabled: false });
  test("RCK3: with scripts off, the same start-to-publish walk by keyboard", async ({ page }) => {
    await withReportCanvas(assets, (base) => startToPublish(page, base, false));
  });
  test("RCK4: with scripts off, Edit from the list and the title changed by keyboard", async ({ page }) => {
    await withReportCanvas(assets, (base) => editFromTheList(page, base));
  });
});
