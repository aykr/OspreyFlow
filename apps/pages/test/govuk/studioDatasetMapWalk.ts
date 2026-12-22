/**
 * What the GOV.UK tree's dataset map walks share (slice GS2): the person (one case, two pipelines, no order stored), the page's
 * stops, the table proved, the order set by keyboard and a cycle refused. The same tasks as the Default tree's walk
 * (`apps/pages/keyboard/studio-dataset-map.spec.ts`), on the GOV.UK service of `studioServer.ts`.
 */
import { FOOTER_TAB_STOPS } from "../support/footerStops.js";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { FakeConduit, Person } from "../support/fakeConduit.js";
import { CASE_ID, DATASET, DATASET_NAME, caseRow } from "../support/studioWorld.js";
// (A control is named by its label here, so the dataset select is "Dataset".)
import { STRIP_STOPS, leafStopsBut, openStudio, textStops } from "./studioServer.js";
import { focusThenEnter } from "./focusThenEnter.js";

export const PATH = `/studio/dataset-map?dataset=${DATASET}`;

const graph = (kinds: string[]): { nodes: { id: string; kind: string }[]; edges: { source: string; target: string }[] } => ({
  nodes: kinds.map((kind, i) => ({ id: `n${i}`, kind })),
  edges: kinds.slice(1).map((_, i) => ({ source: `n${i}`, target: `n${i + 1}` })),
});

/** One case, no proposals, two pipelines of the dataset: Calls (a draft) and Visits (deployed). */
export const MAP_PERSON: Partial<Person> = {
  cases: [caseRow({ domains: [] })],
  proposals: [],
  pipelines: [
    { recipe_id: "r2", version: 1, status: "draft", label: "Calls", dataset_id: DATASET, pipeline: graph(["source", "map", "load"]) },
    { recipe_id: "r1", version: 3, status: "published", label: "Visits", dataset_id: DATASET, pipeline: graph(["source", "profile", "map", "load"]) },
  ],
};

/** The run order table's column resize handles (`list-table-columns.ts`, the library's, one a column, scripts on): named by their text. */
export const RESIZE_STOPS: readonly string[] = ["span: ", "span: ", "span: ", "span: "];
/** Prototype v9.2 (hand-off 097): the run order's one stage, its fold named by its line (it holds a draft and one never run: open). */
const STAGE_1 = "Stage 1 — runs first — 2 pipelines, 1 draft, 1 not run";
/** The folds that are the module's buttons with scripts on and the server's links with scripts off (hand-off 097: each works either way). */
const FOLDS: readonly string[] = ["Fold every group", "Files 2", "People and groups 1", "Places 1", "Objects 1", STAGE_1, "Fold every stage"];

/** The page's stops in its own order: the frame's (skip link, sign-out, switch, help, the places), then the form's. */
export const MAP_TAB_ORDER = [
  "a: Skip to main content",
  "a: Home",
  // The frame (FRM1): the reader's place, the Ingest Studio (HM2), and the account link (SI1); the footer last.
  "a: Load data",
  "a: Your account", "button: Sign out", "a: Load data", "input: Search your cases", "button: Search",
  // The strip (FE9), first in the main landmark.
  ...STRIP_STOPS,
  // One dataset: named in the heading, no switch (batch 1, slice 14).
  // "Who can work on it", in the dataset line (option B).
  "a: Who can work on it",
  // New dataset, under the dataset line (061 U-01).
  "a: New dataset",
  // The side navigation (FE9), this page its open leaf.
  ...textStops(leafStopsBut("Dataset map")),
  // Data mappings' two tabs: the other tab is a link, the open one is said (Amendment 29).
  "a: Pipeline editor",
  // The drawing leads the map (batch 1, slice 4; dfl 001, p59: the prototype's map first, the filter folded after it): each box a
  // stop, column by column (named here by its text: the box's title, then its drawn words, which are hidden from assistive
  // technology). Calls and Visits record no file for their sources. Add a pipeline closes the pipelines' column (slice 3), then the
  // model's types, each not mapped yet (slice 2).
  // Draft v9.1 (hand-off 080, D-263): the count's "N not mapped yet" link, in the sentence over the map, lands on its closed section; then
  // "Group sources by Type / None" and "Group the model by Kind / None" (links, so they work with no script) and "Fold every group"
  // (the module's).
  "a: 3 not mapped yet",
  "a: Type", "a: None", "a: Kind", "a: None",
  "button: Fold every group",
  // The shared zoom control (ADR-155 decision 6), named here by its text: −, +, fit, full screen.
  // The zoom controls are icons (v9's) called by their labels; Zoom out says when it can go no smaller (a canvas opens fitted, at its floor).
  "button: Zoom out (already at the smallest size)", "button: Zoom in", "button: Fit to view", "button: Full screen",
  // The map's own scrolling frame, a named tab stop (hand-off 074), before what it holds: each group's summary (its name and count), then
  // its boxes, column by column; the pipelines in run order, each with its number (one stage: no order is stored). Calls and Visits record
  // no file for their sources. Add a pipeline closes the pipelines' column (slice 3), then the model's types by kind, each not mapped yet.
  "div: The dataset map, scrolling",
  // Prototype v9.2 (hand-off 097 point 1): each group's fold, a button with aria-expanded (a link with no script), then its boxes.
  "button: Files 2",
  "a: Source: File not recorded feeds 1 pipeline",
  "a: Source: File not recorded feeds 1 pipeline",
  "a: Pipeline: 1 Calls draft, not run · writes nothing yet",
  "a: Pipeline: 2 Visits writes nothing yet · not run yet",
  "a: Add a pipeline",
  "button: People and groups 1",
  "a: Type: Person item · not mapped yet",
  "button: Places 1",
  "a: Type: Location item · not mapped yet",
  "button: Objects 1",
  "a: Type: Vehicle item · not mapped yet",
  // The drawing's twin link to Add a pipeline, with scripts off and for a screen reader.
  "a: Add a pipeline: start by connecting its source",
  // The run order under the map (hand-off 080 item 4): its table's named frame, the library's column resize handles (one a column), the
  // stage's fold button (the module's), each pipeline's link (it selects the pipeline on the map), and "Fold every stage". Then the two
  // closed sections, "Not mapped yet (3)" and "The map in tables" (D-255), and the filter, folded after them (pattern 9).
  // Prototype v9.2 (hand-off 097 point 2): Show (All, Needs you, Deployed), Find a pipeline, the Needs you links and Jump to, then
  // the table: its named frame, the resize handles, the stage's fold (open: it holds what needs you), its rows.
  "a: All 2", "a: Needs you 2", "a: Deployed 0",
  "input: Find a pipeline",
  "a: 1 Calls", "a: 2 Visits",
  "a: Stage 1",
  "div: Run order",
  ...RESIZE_STOPS,
  "button: " + STAGE_1,
  "a: Calls",
  "a: Visits",
  "button: Fold every stage",
  "summary: Not mapped yet (3)",
  "summary: The map in tables",
  "summary: Show the pipelines whose name holds",
  // GS2's section after it: the dataset's model, a link to the Model page of this tree (DM10, since slice GS1), then its table's region.
  "a: The model: draft and make live",
  // 0.7.6 item 8.22: the pipelines list folded closed under its caption (v8 draws no separate list), so its summary is the stop.
  "summary: Pipelines loading Harbour prison extract (synthetic)",
  // Hand-off 080: the form that sets the order, folded closed under "Change the run order" (v9.1 draws the run order once, as its table).
  "summary: Change the run order",
  // Load this dataset (slice IS6b3): its button, for a person who may run pipelines, and the link to the dataset's loads.
  "button: Load the dataset",
  "a: Loads of this dataset",
  // izi 060: the help is on Who can work on it alone; the frame's own parts after the content are the Needs-you note, if any.
  ...FOOTER_TAB_STOPS,
];

/**
 * The same stops with scripts off (hand-off 097): no zoom row, no resize handles, and every fold the server's link rather than the
 * module's button, in the same place.
 */
export const MAP_TAB_ORDER_OFF: readonly string[] = MAP_TAB_ORDER.filter(
  (stop) => stop !== "button: Hide" && stop !== "span: " && !["button: Zoom out (already at the smallest size)", "button: Zoom in", "button: Fit to view", "button: Full screen"].includes(stop),
).map((stop) => (FOLDS.some((f) => stop === "button: " + f) ? stop.replace(/^button: /, "a: ") : stop));

/** What the focused element is called: a control by its label, anything else by its text. */
export async function focusedName(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement as (HTMLElement & { labels?: NodeListOf<HTMLLabelElement> | null }) | null;
    if (!el || el === document.body) return "(page)";
    // izi 042: a scrolling table's frame is a named group (cowork 060): its name is its label, not the whole table's text.
    // The canvas's zoom controls are icons (+, −, a fit mark, a full-screen mark, v9's): a button with no letters in it is called by its label.
    const iconOnly = el.tagName === "BUTTON" && el.hasAttribute("aria-label") && !/\p{L}/u.test(el.textContent ?? "");
    const name = (el.getAttribute("role") === "group" || iconOnly) && el.hasAttribute("aria-label") ? (el.getAttribute("aria-label") ?? "") : el.labels?.[0]?.textContent ?? el.textContent ?? "";
    return `${el.tagName.toLowerCase()}: ${name.replace(/\s+/g, " ").trim()}`;
  });
}

/** Tab through the page once, naming each stop by its label, until focus leaves the last. */
export async function mapTabOrder(page: Page): Promise<string[]> {
  const seen: string[] = [];
  for (let i = 0; i < 120; i += 1) {
    await page.keyboard.press("Tab");
    // Two stops may share a name (the Model tab and the model's link): the walk ends when focus leaves the page or comes back
    // round to its first stop.
    const name = await focusedName(page);
    if (name === "(page)" || (seen.length > 0 && name === seen[0])) break;
    seen.push(name);
  }
  return seen;
}

export async function openMap(page: Page, base: string): Promise<void> {
  await openStudio(page, base, PATH);
  // 0.7.6 item 8.22: the pipelines list is folded closed under its caption, after the map (v8 draws no separate list).
  await expect(page.locator("#dataset-map-pipelines > summary")).toBeVisible();
}

export async function proveTheMap(page: Page): Promise<void> {
  // The folded list opened by its summary, read, and closed again, so the page's stops are as it opens (8.22).
  const folded = page.locator("#dataset-map-pipelines > summary");
  await folded.click();
  const table = page.getByRole("table", { name: `Pipelines loading ${DATASET_NAME}` });
  await expect(table).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveText(["Pipeline", "Status", "Version", "Stages"]);
  const rows = table.getByRole("row");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1).getByRole("rowheader")).toHaveText("Calls");
  await expect(rows.nth(1).getByRole("cell")).toHaveText(["draft", "v1", "Source, Map, Load"]);
  await expect(rows.nth(2).getByRole("rowheader")).toHaveText("Visits");
  await expect(rows.nth(2).getByRole("cell")).toHaveText(["deployed", "v3", "Source, Profile, Map, Load"]);
  await expect(table.getByText(/runs after/i)).toHaveCount(0);
  // Opened afresh, as the walk of its stops expects: the list folded and focus at the top (a click moves the browser's starting point).
  await page.reload();
  await expect(folded).toBeVisible();
  await expect(table).toBeHidden();
}

/** 0.7.6 item 8.22: the folded pipelines list opened by its summary, by keyboard, to read it after a save. */
async function openTheList(page: Page): Promise<void> {
  const folded = page.locator("#dataset-map-pipelines");
  if ((await folded.getAttribute("open")) === null) {
    await folded.locator("> summary").focus();
    await page.keyboard.press("Enter");
  }
}

const box = (page: Page, pipeline: string, after: string) =>
  page.getByRole("group", { name: `${pipeline} runs after` }).getByRole("checkbox", { name: after });

/** Calls runs after Visits, ticked with Space; Tab to the last box and the button; Enter saves it. */
export async function setTheOrder(page: Page, base: string, conduit: FakeConduit): Promise<void> {
  await openMap(page, base);
  // Hand-off 080 (draft v9.1): the form is folded closed under "Change the run order"; Enter on its summary opens it, by keyboard.
  await focusThenEnter(page, page.locator("#dataset-map-order > summary"));
  await expect(page.locator("#dataset-map-order")).toHaveAttribute("open", "");
  await box(page, "Calls", "Visits").focus();
  await page.keyboard.press("Space");
  await expect(box(page, "Calls", "Visits")).toBeChecked();
  await page.keyboard.press("Tab");
  expect(await focusedName(page)).toBe("input: Calls (not deployed)");
  await page.keyboard.press("Tab");
  expect(await focusedName(page)).toBe("button: Save the run order");
  await page.keyboard.press("Enter");
  await expect(page.getByText("The run order is saved as version 1.")).toBeVisible();
  await openTheList(page);
  const table = page.getByRole("table", { name: `Pipelines loading ${DATASET_NAME}` });
  await expect(table.getByRole("columnheader")).toHaveText(["Pipeline", "Status", "Version", "Stages", "Runs after"]);
  const rows = table.getByRole("row");
  await expect(rows.nth(1).getByRole("cell")).toHaveText(["draft", "v1", "Source, Map, Load", "Visits"]);
  await expect(rows.nth(2).getByRole("cell")).toHaveText(["deployed", "v3", "Source, Profile, Map, Load", "Nothing"]);
  expect(conduit.orders.get(DATASET)).toMatchObject({ version: 1, runs_after: { r2: ["r1"] } });
}

/** A cycle saved from the keyboard: an error summary naming its pipelines, the tick kept, nothing saved. */
export async function refuseTheCycle(page: Page, conduit: FakeConduit): Promise<void> {
  await box(page, "Visits", "Calls (not deployed)").focus();
  await page.keyboard.press("Space");
  await expect(box(page, "Visits", "Calls (not deployed)")).toBeChecked();
  await page.keyboard.press("Tab");
  expect(await focusedName(page)).toBe("button: Save the run order");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "would run after itself" })).toContainText("“Calls”, “Visits”");
  await expect(box(page, "Visits", "Calls (not deployed)")).toBeChecked();
  expect(conduit.orders.get(DATASET)).toMatchObject({ version: 1, runs_after: { r2: ["r1"] } });
}

/**
 * The drawn map by keyboard (slice DM1; scenario DM37; `CLAUDE.md` rule 13): Tab reaches each box of the drawing, column by column
 * (the sources, then the pipelines, then the domain model's types), and Enter on a box follows its link to the map with it chosen.
 */
export async function drawnBoxesWalk(page: Page, base: string): Promise<void> {
  await openMap(page, base);
  await expect(page.locator("figure.dataset-map-drawing")).toBeVisible();
  const reached: string[] = [];
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press("Tab");
    // Draft v9.1 (hand-off 080): a group's summary is a stop between its boxes; the walk ends when the focus leaves the figure.
    const at = await page.evaluate(() => ({ key: document.activeElement?.getAttribute("data-key") ?? null, inside: document.activeElement?.closest("figure.dataset-map-drawing") !== null }));
    if (at.key !== null) reached.push(at.key);
    else if (reached.length > 0 && !at.inside) break;
  }
  const drawn = await page.locator("figure.dataset-map-drawing [data-key]").evaluateAll((els) => els.map((e) => e.getAttribute("data-key") ?? ""));
  expect(reached).toEqual(drawn);
  const column = (key: string): number => (key.startsWith("source:") ? 0 : key.startsWith("pipeline:") || key.startsWith("add:") ? 1 : 2);
  expect(reached.map(column)).toEqual([...reached.map(column)].sort((a, b) => a - b));
  // Enter on the first pipeline's box follows its link.
  const first = page.locator("figure.dataset-map-drawing [data-key^='pipeline:']").first();
  await focusThenEnter(page, first);
  await expect(page).toHaveURL(/[?&]chosen=pipeline%3A|[?&]chosen=pipeline:/);
}

/** A map taller than the window (hand-off 071 item 4, D-255): MAP_PERSON with fourteen more types in the dataset's model, so the
 * domain model's column runs to some 1,200 px, past the 80% of the window a canvas's box was once held to. */
export const TALL_PERSON: Partial<Person> = {
  ...MAP_PERSON,
  ownTypes: {
    [DATASET]: {
      entity_types: Array.from({ length: 14 }, (_, n) => ({ name: `Kind${String(n).padStart(2, "0")}`, pole_class: n % 2 === 0 ? "object" : "event", identifiers: [], properties: [] })),
      edge_types: [],
    },
  },
};

/**
 * "N not mapped" lands on the list (hand-off 072 item 4, D-255): "The map in tables" is closed as the page opens; Enter on the link opens it
 * at the list of the types not mapped yet, with the table above it. The same with scripts on and off.
 */
export async function notMappedWalk(page: Page, base: string): Promise<void> {
  await openMap(page, base);
  // Draft v9.1 (hand-off 080 item 5): the list is its own closed section, "Not mapped yet (3)", before "The map in tables".
  const section = page.locator("#dataset-map-unmapped");
  expect(await section.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await focusThenEnter(page, page.getByRole("link", { name: "3 not mapped yet", exact: true }));
  await expect(page).toHaveURL(/#dataset-map-not-mapped$/);
  await expect.poll(() => section.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(true);
  const list = page.locator("#dataset-map-not-mapped");
  await expect(list).toBeVisible();
  await expect(list).toBeInViewport();
  await expect(list).toHaveText("Location, Vehicle, Person");
  // "The map in tables", closed, opened by keyboard: one table, a row a pipeline.
  const tables = page.locator("#dataset-map-tables");
  expect(await tables.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await focusThenEnter(page, tables.locator("> summary"));
  const table = page.getByRole("table", { name: "What each pipeline reads and writes" });
  await expect(table).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveText(["Pipeline", "Reads", "Writes", "State", "Last run"]);
  await expect(table.getByRole("rowheader")).toHaveText(["Calls", "Visits"]);
}

/** A person for the panel's walk (slice DM2): "Supplier orders", a draft whose template writes an Organisation, and Test's right. */
export const PANEL_PERSON: Partial<Person> = {
  cases: [caseRow({ domains: [] })],
  proposals: [],
  rights: ["edit_pipelines", "verify_pipelines", "publish_pipelines", "run_pipelines", "edit_target_model", "accept_types"],
  pipelines: [
    {
      recipe_id: "r-supplier-orders",
      version: 2,
      status: "draft",
      label: "Supplier orders",
      dataset_id: DATASET,
      source_location: "orders.csv",
      pipeline: graph(["source", "map", "load"]),
      row_template: { entities: [{ ref: "org", type: "Organisation", pole_class: "Organisation", on_match: "create", properties: {} }], edges: [] },
    },
  ],
};

/**
 * The detail panel by keyboard (slice DM2; scenarios DM48 and DM49): Enter on a pipeline's box opens its panel, which takes the
 * focus; Tab reaches Test; Enter on it draws the outcome in the panel; Clear (v9.1's word, hand-off 088) takes the person back to the box.
 */
export async function panelWalk(page: Page, base: string): Promise<void> {
  await openMap(page, base);
  const box = page.locator("figure.dataset-map-drawing [data-key='pipeline:r-supplier-orders']");
  for (let i = 0; i < 60 && !(await box.evaluate((b) => b === document.activeElement)); i += 1) await page.keyboard.press("Tab");
  await expect(box).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/chosen=pipeline:r-supplier-orders#detail$/);
  const panel = page.getByRole("complementary", { name: "Supplier orders" });
  await expect(panel).toBeVisible();
  await expect(page.locator(":target")).toBeFocused();
  const test = panel.getByRole("button", { name: "Test", exact: true });
  for (let i = 0; i < 20 && !(await test.evaluate((b) => b === document.activeElement)); i += 1) await page.keyboard.press("Tab");
  await expect(test).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("complementary", { name: "Supplier orders" })).toContainText("What happened");
  const close = page.getByRole("complementary", { name: "Supplier orders" }).getByRole("link", { name: "Clear", exact: true });
  for (let i = 0; i < 80 && !(await close.evaluate((b) => b === document.activeElement)); i += 1) await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("complementary", { name: "Supplier orders" })).toHaveCount(0);
  await expect(page.locator(":target")).toBeFocused();
  expect(await page.locator(":target").getAttribute("data-key")).toBe("pipeline:r-supplier-orders");
}
