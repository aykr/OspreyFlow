// The keyboard walk of the pipeline canvas on the GOV.UK tree (slice IS4g1; scenarios PC11 and PC12), which
// `keyboard/pipeline-canvas.spec.ts` makes with scripts on and `scripts-off/pipeline-canvas.spec.ts` with scripts off.
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { CASE_ID, DATASET, PIPELINE_ID } from "../support/pipelineEditorConduit.js";
import { tabOrder } from "./helpServer.js";
import { focusThenEnter } from "./focusThenEnter.js";

/** The drawing shows, adds no tab stop, the steps' stops come in the drawing's order, and Enter on one opens its drawer. */
/**
 * dfl 021: in Expert the editor's forms below the canvas are folded into one details ("Change the pipeline by form"; UX06: drawn open, closed by the canvas script),
 * opened here as a keyboard user opens it: its summary focused, then Enter. A page with no fold (Guided) is left as it is.
 */
export async function openForms(page: Page): Promise<void> {
  const fold = page.locator("details#pipeline-forms");
  if ((await fold.count()) === 0 || (await fold.getAttribute("open")) !== null) return;
  await fold.locator(":scope > summary").focus(); // the fold's own summary: each box's entry is a details of its own since PEB5, with a summary (062)
  await page.keyboard.press("Enter");
  await expect(fold).toHaveAttribute("open", "");
}

/**
 * The words saying what a posted change did. With the canvas running, the forms under the editor are folded (UX06: closed unless a person opened
 * them or the page holds the Map step or the words in Guided), and in Expert the words are in that fold: a keyboard user opens it to read them, as
 * the walks do (062: they once read the words with the fold open, as it was drawn before UX06). With scripts off the fold is open and this opens nothing.
 */
export async function editorSays(page: Page) {
  // Opened without moving the focus (the walk goes on from the box the change gave it): the fold's own `open`, as pressing its summary sets.
  // A change that posts draws the page again with the fold closed, so the opening is tried until the words are there to read.
  const says = page.locator("#editor").getByRole("status");
  for (let i = 0; i < 20; i += 1) {
    await page.locator("details#pipeline-forms").evaluate((el) => {
      (el as HTMLDetailsElement).open = true;
    }).catch(() => undefined);
    if ((await says.count()) > 0 && (await says.first().isVisible().catch(() => false))) break;
    await page.waitForTimeout(250);
  }
  return says;
}

export async function canvasWalk(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}`);
  const drawing = page.getByRole("group", { name: /^The pipeline, drawn left to right/ });
  await expect(drawing).toBeVisible();
  const stops = await tabOrder(page);
  // No stop is one of the drawing's boxes (each a link with tabindex -1): every step stop is the list's.
  const steps = stops.filter((s) => /^a: Step \d+ /.test(s));
  expect(steps.length).toBeGreaterThan(10);
  expect(await page.locator("figure.pipeline-canvas a[tabindex='-1']").count()).toBeGreaterThan(10);
  // The list's order is the drawing's (left to right): the Join before the Filter.
  const at = (name: RegExp): number => steps.findIndex((s) => name.test(s));
  expect(at(/ Orders with suppliers Join$/)).toBeLessThan(at(/ Open orders Filter$/));
  // Enter on the list's step opens its drawer, and the drawing outlines the chosen box.
  await focusThenEnter(page, page.getByRole("link", { name: /^Step \d+ Orders with suppliers Join$/ }));
  await expect(page).toHaveURL(/&step=join_suppliers#drawer$/);
  await expect(page.locator("figure.pipeline-canvas a.pipeline-canvas__box--chosen")).toHaveAttribute("data-key", "step:join_suppliers");
  // A box of the drawing opens its drawer too (its link, given focus and Enter). The landing-A brief (21:59): the page Enter
  // opened is settled first (loaded, its drawing drawn), so the focus lands on this page's box and not on the last page's.
  await page.waitForLoadState("load");
  const item = page.locator("figure.pipeline-canvas a[data-key='item:1']");
  await expect(item).toBeVisible();
  await focusThenEnter(page, item);
  await expect(page).toHaveURL(/&item=1#drawer$/);
  await expect(page.getByRole("complementary", { name: "The drawer of Organisation" })).toBeVisible();
  // The boxes are not tab stops (`tabindex="-1"`), so a keyboard user with scripts off reaches every one of them another way: a
  // step by the list of steps (above), an item or a link by the list of what the pipeline makes, each a link to its drawer. Proved
  // from a fresh page by Tab and Enter alone.
  await page.goto(`${base}/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}`);
  await page.waitForLoadState("load");
  // Held for every box, not sampled (the A review's S3): each item and link box of the drawing has one link in that list to the
  // same drawer, and the list has no link the drawing lacks.
  const hrefs = (sel: string): Promise<string[]> => page.locator(sel).evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? "").sort());
  const boxHrefs = await hrefs("figure.pipeline-canvas a[data-key^='item:'], figure.pipeline-canvas a[data-key^='link:']");
  expect(boxHrefs.length, "the drawing has item and link boxes").toBeGreaterThan(1);
  expect(await page.locator("figure.pipeline-canvas a[data-key^='link:']").count(), "the drawing has a link box").toBeGreaterThan(0);
  expect(await hrefs("ol.pipeline-made a"), "the list of what the pipeline makes has one link for each item and link box").toEqual(boxHrefs);
  const madeItem = page.locator("ol.pipeline-made a").filter({ hasText: "Organisation" }).first();
  let reached = false;
  await page.locator("body").focus();
  for (let i = 0; i < 160 && !reached; i += 1) {
    await page.keyboard.press("Tab");
    reached = await madeItem.evaluate((el) => el === document.activeElement).catch(() => false);
  }
  expect(reached, "the list of what the pipeline makes is reached by Tab").toBe(true);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/&item=1#drawer$/);
  await expect(page.getByRole("complementary", { name: "The drawer of Organisation" })).toBeVisible();
}

const EDIT_PATH = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`; // expert mode: the canvas as the editor (0.7.5 group 1)
const focusedKey = (page: Page): Promise<string | null> => page.evaluate(() => document.activeElement?.getAttribute("data-key") ?? null);

/** The Tab presses a walk has made (izi 064): a walk that joins boxes asserts a ceiling on them. */
let tabsPressed = 0;

/** Arrow keys from the focused box to the box whose list button is `open` (e.g. `open:lookup_depot`), said by `data-open`. */
async function arrowTo(page: Page, open: string): Promise<void> {
  const at = (): Promise<string> => page.evaluate(() => document.activeElement?.getAttribute("data-open") ?? "");
  for (let i = 0; i < 40; i += 1) {
    if ((await at()) === open) return;
    await page.keyboard.press("ArrowRight");
  }
  // Past the last box: Home, then forward again (the boxes' order is the editor's list: steps, then items).
  await page.keyboard.press("Home");
  for (let i = 0; i < 40; i += 1) {
    if ((await at()) === open) return;
    await page.keyboard.press("ArrowRight");
  }
  throw new Error(`the arrow keys never reached ${open}`);
}

/** Tab from the top until the drawing's one stop has the focus; its key. */
async function tabToCanvas(page: Page): Promise<string> {
  for (let i = 0; i < 200; i += 1) {
    tabsPressed += 1;
    await page.keyboard.press("Tab");
    const key = await focusedKey(page);
    if (key !== null) return key;
  }
  throw new Error("the drawing has no tab stop in the editor");
}

/**
 * The editor's canvas by keyboard alone (slice IS4g2a; scenario PC22; `CLAUDE.md` rule 13): the arrow keys choose the Join; Tab
 * back to the palette and Enter adds a Filter reading it, said in the status region, the new box focused; Delete removes it, said;
 * then Enter on a box opens its drawer.
 */
export async function canvasEditWalk(page: Page, base: string, opening: "address" | "menu" = "address"): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  if (opening === "menu") {
    // dfl 006: from another Load data page, the side menu's Pipeline editor leaf by Enter lands on the editing canvas (Expert, named by
    // the menu and not kept as the person's choice), then the same walk.
    await page.goto(`${base}/studio/dataset-map?dataset=${DATASET}`);
    await focusThenEnter(page, page.getByRole("link", { name: "Pipeline editor", exact: true }).first());
    await expect(page).toHaveURL(new RegExp(`/studio/pipelines\\?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert&from=menu$`));
    await expect(page.locator("figure.pipeline-canvas[data-editing]")).toBeVisible();
  } else {
    await page.goto(`${base}${EDIT_PATH}`);
  }
  // The drawing adds one stop, and the arrow keys move along the boxes from it.
  let key = await tabToCanvas(page);
  for (let i = 0; i < 20 && key !== "step:join_suppliers"; i += 1) {
    await page.keyboard.press("ArrowRight");
    key = (await focusedKey(page)) ?? "";
  }
  expect(key).toBe("step:join_suppliers");
  // Back to the palette, which says what Enter will do.
  const filter = page.locator(".pipeline-palette").getByRole("button", { name: "Filter", exact: true });
  for (let i = 0; i < 80 && !(await filter.evaluate((b) => b === document.activeElement)); i += 1) await page.keyboard.press("Shift+Tab");
  await expect(filter).toBeFocused();
  // Its tooltip (batch 1, slice 9; PC48): shown on focus, read as its description before what Enter will do; Escape puts it away.
  const tip = filter.locator("xpath=following-sibling::*[@role='tooltip']");
  await expect(tip).toBeVisible();
  await expect(filter).toHaveAccessibleDescription(/^Filter: keeps the rows that pass every test you set, and says how many of how many it kept\. Adds a Filter reading Orders with suppliers$/);
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  await page.keyboard.press("Enter");
  await expect(await editorSays(page)).toHaveText("Added a Filter reading Orders with suppliers.");
  const added = (await focusedKey(page)) ?? "";
  expect(added).toMatch(/^step:/);
  expect(added).not.toBe("step:filter_open");
  // Delete removes the chosen box, by the editor's own Remove.
  await page.keyboard.press("Delete");
  await expect(await editorSays(page)).toHaveText(/^Removed Filter\.$/);
  expect(await page.locator(`figure.pipeline-canvas [data-key="${added}"]`).count()).toBe(0);
  // Enter on a box opens its drawer.
  key = await tabToCanvas(page);
  for (let i = 0; i < 20 && key !== "step:filter_open"; i += 1) {
    await page.keyboard.press("ArrowRight");
    key = (await focusedKey(page)) ?? "";
  }
  await page.keyboard.press("Enter");
  await expect(page.getByRole("complementary", { name: "Settings of Open orders" })).toBeVisible();
}

/**
 * The editor with scripts off (scenario PC23): no palette and no stop in the drawing, and the editor's own Add form still adds a
 * step, by keyboard.
 */
export async function canvasEditScriptsOffWalk(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${EDIT_PATH}`);
  await expect(page.locator("figure.pipeline-canvas")).toBeVisible();
  expect(await page.locator(".pipeline-palette").count()).toBe(0);
  expect(await page.locator("figure.pipeline-canvas a:not([tabindex='-1'])").count()).toBe(0);
  const stops = await tabOrder(page);
  expect(stops.some((s) => s.startsWith("a: ") && s.includes("Orders with suppliers") && !s.includes("Step"))).toBe(false);
  await openForms(page);
  await page.getByLabel("What to add").selectOption("step:filter");
  await page.getByLabel("Reads", { exact: true }).selectOption("join_suppliers");
  await focusThenEnter(page, page.getByRole("button", { name: "Add", exact: true }));
  await expect(await editorSays(page)).toHaveText("Added a Filter reading Orders with suppliers.");
}

/** Tab forward until the focused element's accessible label is `label`. */
async function tabTo(page: Page, label: string): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    await page.keyboard.press("Tab");
    if ((await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? "")) === label) return;
  }
  throw new Error(`no tab stop labelled ${label}`);
}

/**
 * The editor's dots by keyboard alone (slice IS4g2b, izi 064; scenario PC33; `CLAUDE.md` rule 13): the dots are not tab stops (the
 * drawing is one); on the box Suppliers J holds its output, the arrow keys go to Depot names, and Enter joins them, said; then, with
 * Depot names chosen, L says its line and Delete removes it, said. The whole walk is under a ceiling of Tab presses (it was 188 for
 * one join).
 */
export async function canvasDotsWalk(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${EDIT_PATH}`);
  const dots = page.locator("figure.pipeline-canvas [data-dot]");
  expect(await dots.count()).toBeGreaterThan(10);
  expect(await page.locator("figure.pipeline-canvas [data-dot]:not([tabindex='-1'])").count(), "no dot is a tab stop").toBe(0);
  tabsPressed = 0;
  await tabToCanvas(page);
  const tabsToTheCanvas = tabsPressed;
  await arrowTo(page, "open:suppliers");
  await page.keyboard.press("j");
  await expect(page.locator("figure.pipeline-canvas").getByRole("status").filter({ hasNotText: /%$/ }).filter({ hasText: /\S/ })).toHaveText("Output of Suppliers chosen: now choose an input, or press Escape.");
  await arrowTo(page, "open:lookup_depot");
  await page.keyboard.press("Enter");
  await expect(await editorSays(page)).toHaveText("Depot names read Open orders; it now reads Suppliers.");
  // The box the line went into has the focus; L says its line, and Delete removes it.
  expect(await focusedKey(page)).toBe("step:lookup_depot");
  await page.keyboard.press("l");
  await expect(page.locator("figure.pipeline-canvas").getByRole("status").filter({ hasNotText: /%$/ }).filter({ hasText: /\S/ })).toHaveText("Line 1 of 1 into Depot names, from Suppliers. Press L for the next, Delete to remove it, or Escape.");
  await page.keyboard.press("Delete");
  await expect(await editorSays(page)).toHaveText("Removed the line from Suppliers to Depot names.");
  expect(tabsPressed - tabsToTheCanvas, "once on the drawing, one join takes no Tab at all (it took 188)").toBe(0);
  expect(tabsPressed, "and the way to the drawing is not longer than the page above it").toBeLessThanOrEqual(80);
}

/** The editor with scripts off (scenario PC34): no dots, and Join two boxes still joins two boxes, by keyboard. */
export async function canvasDotsScriptsOffWalk(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${EDIT_PATH}`);
  await expect(page.locator("figure.pipeline-canvas")).toBeVisible();
  expect(await page.locator("figure.pipeline-canvas [data-dot]").count()).toBe(0);
  await openForms(page);
  await page.getByLabel("From", { exact: true }).selectOption("suppliers");
  await page.getByLabel("To", { exact: true }).selectOption("lookup_depot");
  await focusThenEnter(page, page.getByRole("button", { name: "Add the line", exact: true }));
  await expect(await editorSays(page)).toHaveText("Depot names read Open orders; it now reads Suppliers.");
}

/** Tab forward until a palette item with these words has the focus. */
async function tabToItem(page: Page, words: string): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => ({ add: document.activeElement?.getAttribute("data-add") ?? null, text: document.activeElement?.textContent?.trim() ?? "" }));
    if (at.add !== null && at.text === words) return;
  }
  throw new Error(`no palette item ${words}`);
}

/**
 * Items and links on the canvas by keyboard alone (slice IS4g2c; scenario PC43; `CLAUDE.md` rule 13): Organisation added from
 * the palette, its drawer open; its choice set and applied; then a link drawn from it to the Depot by their link dots, the one
 * type the domain model allows between them taken, said.
 */
export async function canvasTargetsWalk(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${EDIT_PATH}`);
  await tabToItem(page, "Organisation");
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("complementary", { name: /^Settings of / });
  await expect(drawer).toBeVisible();
  const ref = ((await drawer.getAttribute("aria-label")) ?? "").replace(/^Settings of /, "");
  expect(await focusedKey(page)).toBe("item:3");
  // Its choice, by keyboard: the radio focused and Space, then Apply.
  await drawer.getByLabel("Create", { exact: true }).focus();
  await page.keyboard.press("Space");
  await focusThenEnter(page, drawer.getByRole("button", { name: "Apply step settings", exact: true }));
  await expect(page.locator("figure.pipeline-canvas a[data-key='item:3']")).not.toHaveClass(/pipeline-canvas__box--unchosen/);
  // A link drawn from the item's own box: K holds its link dot, the arrow keys go to the other item, Enter links them (izi 064).
  await tabToCanvas(page);
  await arrowTo(page, `open:item:${ref}`);
  await page.keyboard.press("k");
  await expect(page.locator("figure.pipeline-canvas").getByRole("status").filter({ hasNotText: /%$/ }).filter({ hasText: /\S/ })).toHaveText(`Link dot of ${ref} chosen: now choose another item's link dot, or press Escape.`);
  await arrowTo(page, "open:item:depot");
  await page.keyboard.press("Enter");
  await expect(await editorSays(page)).toHaveText(`Added the link SUPPLIES from ${ref} to depot.`);
}

/** Items and links with scripts off (scenario PC44): no palette and no dots; the editor's own forms add the item and the link. */
export async function canvasTargetsScriptsOffWalk(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${EDIT_PATH}`);
  expect(await page.locator(".pipeline-palette").count()).toBe(0);
  expect(await page.locator("figure.pipeline-canvas [data-dot]").count()).toBe(0);
  await openForms(page);
  await page.getByLabel("What to add").selectOption("item:Organisation");
  await focusThenEnter(page, page.getByRole("button", { name: "Add", exact: true }));
  await expect(page.getByRole("complementary", { name: /^Settings of / })).toBeVisible();
  await expect(await editorSays(page)).toHaveText("Added an Organisation.");
  await openForms(page);
  await page.getByLabel("What to add").selectOption("link");
  // A choice among few is radios (REQ-006; batch 1, slice 17).
  await page.getByRole("group", { name: "From item" }).locator("input[value='org']").check();
  await page.getByRole("group", { name: "To item" }).locator("input[value='depot']").check();
  await focusThenEnter(page, page.getByRole("button", { name: "Add", exact: true }));
  const link = page.getByRole("complementary", { name: "A link between two items" });
  await link.getByLabel("SUPPLIES", { exact: true }).focus();
  await page.keyboard.press("Space");
  await focusThenEnter(page, link.getByRole("button", { name: "Add the link", exact: true }));
  await expect(await editorSays(page)).toHaveText("Added the link SUPPLIES from org to depot.");
}

/** D-254 (p50), rule 13: by keyboard alone a box is folded to its title row and opened again: the arrows choose it, C folds it (the list's own
 * Collapse button, pressed), and the same button, a tab stop with aria-expanded, opens it. */
export async function canvasFoldWalk(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${EDIT_PATH}`);
  let key = await tabToCanvas(page);
  for (let i = 0; i < 20 && key !== "step:join_suppliers"; i += 1) {
    await page.keyboard.press("ArrowRight");
    key = (await focusedKey(page)) ?? "";
  }
  expect(key).toBe("step:join_suppliers");
  const box = page.locator("a.pipeline-canvas__box[data-key='step:join_suppliers']");
  await expect(box).toHaveAttribute("data-collapsed", "false");
  await page.keyboard.press("c");
  await expect(box).toHaveAttribute("data-collapsed", "true");
  const toggle = page.locator("#editor button[name='action'][value='toggle:step:join_suppliers']") // the list's (v9.2's drawing has its own, hand-off 097);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await openForms(page); // the toggle is in the forms' fold, closed again by the canvas when the page is drawn after the post
  await toggle.focus();
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(box).toHaveAttribute("data-collapsed", "false");
}

