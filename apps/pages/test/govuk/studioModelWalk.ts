/**
 * What the GOV.UK tree's Model walks share (slice GS1): the person (the draft's creator, one case, no proposals), the draft and the
 * live model the fake Conduit holds, the page's stops, the tables proved, a pin saved and the draft discarded, and a stale save. The
 * same tasks as the Default tree's walk (`apps/pages/keyboard/studio-model.spec.ts`), on the GOV.UK service of `studioServer.ts`.
 */
import { FOOTER_TAB_STOPS } from "../support/footerStops.js";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { FakeConduit, FakeModel, Person } from "../support/fakeConduit.js";
import { CASE_ID, DATASET, DATASET_NAME, caseRow } from "../support/studioWorld.js";
import { STRIP_STOPS, leafStopsBut, openStudio } from "./studioServer.js";

const ME = "alice-1";
export const PATH = `/studio/model?dataset=${DATASET}`;
const DRAFT_TABLE = `Types in the draft of ${DATASET_NAME}`;

export const VESSEL = {
  name: "Vessel",
  kind: "entity_type",
  on_type: null,
  added_in: 1,
  retired_in: null,
  pole_class: "object",
  identifiers: ["imo_number"],
  matching: { match_on: "imo_number", on_match: "reference" },
  value_type: null,
  indexed: false,
};

export const draft = (over: Partial<FakeModel> = {}): FakeModel => ({
  dataset_id: DATASET,
  version: 2,
  state: "draft",
  packs: { niem: 3 },
  extensions: [VESSEL],
  reference_lists: [],
  created_at: "2026-11-20T09:30:00Z",
  created_by: ME,
  made_live_at: null,
  made_live_by: null,
  reverted_from: null,
  revision: "rev-seed",
  ...over,
});

/** The draft's creator, with one case and nothing waiting. */
export const MODEL_PERSON: Partial<Person> = { id: ME, cases: [caseRow({ domains: [] })], proposals: [] };

/** The model the fake Conduit holds: a live version 1 and the person's own draft, version 2. */
export function seedModel(conduit: FakeConduit): void {
  conduit.models.set(DATASET, {
    live: draft({ version: 1, state: "live", packs: {}, extensions: [], made_live_at: "2026-11-01T10:00:00Z", made_live_by: "sys-1" }),
    draft: draft(),
  });
}

/** What the focused element is called: its accessible name, its label or its text. */
export async function focusedName(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return "(page)";
    const label = el.getAttribute("aria-label") ?? (el as HTMLInputElement).labels?.[0]?.textContent ?? el.textContent ?? "";
    return `${el.tagName.toLowerCase()}: ${label.replace(/\s+/g, " ").trim()}`;
  });
}

export async function modelTabOrder(page: Page): Promise<string[]> {
  const seen: string[] = [];
  // 80: R125's three leaves added three stops to the side navigation.
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press("Tab");
    const name = await focusedName(page);
    // The page wrapped round to its first stop, or left: two stops may share a name (the link form's two ends both start with
    // the same entity type: batch 1), so a repeat alone is not the end.
    if (name === "(page)" || name === seen[0]) break;
    seen.push(name);
  }
  return seen;
}

const PIN = (label: string): string => `input: Version of the ${label} pack (leave blank to leave it out)`;

/** The page's stops in its own order. The tables are not among them: reading a table is not an action. */
/** What only a script adds to the diagram's stops. */
// The diagram opens fitted, at the least size, so its Zoom out says so (the shared zoom control's label when it can go no smaller).
export const DIAGRAM_SCRIPT_STOPS = ["button: Zoom out (already at the smallest size)", "button: Zoom in", "button: Fit to view", "button: Full screen", "div: The diagram: the arrow keys move it, and so does dragging"];

export const MODEL_TAB_ORDER: string[] = [
  "a: Skip to main content",
  "a: Home",
  // The frame (FRM1): the reader's place, the Ingest Studio (HM2), and the account link (SI1); the footer last.
  "a: Load data",
  "a: Your account", "button: Sign out", "a: Load data", "input: Search your cases", "button: Search",
  // The strip (FE9), first in the main landmark.
  ...STRIP_STOPS,
  // The step guide under the strip (sol 017): this dataset has a live model, so step 1 says Done and the way on is a link.
  "a: Go to Data sources",
  // One dataset: named in the heading, no switch (batch 1, slice 14).
  // "Who can work on it", in the dataset line (option B), and New dataset under it (061 U-01).
  "a: Who can work on it",
  "a: New dataset",
  // The side navigation (FE9), this page its open leaf.
  ...leafStopsBut("The model"),
  // 0.7.5 (the prototype's Domain model screen): the actions at the top, then the boxes in order.
  "a: See the impact",
  "a: Make live",
  "button: Discard draft",
  "summary: Show YAML",
  // The draft changes the model (the Vessel type): the line under the actions offers Inspect, a button (0.7.5).
  "button: Inspect the changes in the diagram",
  // Built on (v9's row, izi 074): the core is ticked and disabled, so not a stop; the packs as tick boxes and their save; the pins' versions folded away.
  "input: Financial fraud and AML (FIBO)",
  "input: Crime case analysis (NIEM)",
  "input: Cyber threat analytics (STIX 2.1)",
  "button: Save the starting point",
  "summary: Pin the packs' versions",
  // Entity types: the draft's own new type (Vessel) has its Remove link, the draft's holder's alone (hand-off 079; not live, so removable).
  "a: Remove Vessel",
  // Then v9's line (name, Sits under, Add), then the full form folded behind its summary (its fields are not stops until it is opened).
  "input: New entity type",
  "select: Sits under",
  "button: Add entity type",
  "summary: Add an entity type",
  // Link types: v9's line (name, From, To, Add).
  "input: New link type",
  "select: From",
  "select: To",
  "button: Add link type",
  // Reference lists: the way to the lists' page; then the types in detail, folded away; then the Versions box's history.
  "a: Add a list from CSV",
  // The diagram's Organise (a button of a GET form), before the types' detail (0.7.5).
  "button: Organise",
  // The diagram's zoom and full-screen control and the box that scrolls it: a script draws them and makes the box a stop (ADR-155 Amendment 1).
  ...DIAGRAM_SCRIPT_STOPS,
  // The diagram's text alternative made visible: one stop (hand-off 003), with a script or without.
  "summary: Links as a list",
  "summary: Each type in detail: its class, identifiers and matching rule", "div: Types in the draft of Harbour prison extract (synthetic)",
  "a: See the version history",
  // izi 060: the help is on Who can work on it alone; the frame's own parts after the content are the Needs-you note, if any.
  ...FOOTER_TAB_STOPS,
];

export async function openModel(page: Page, base: string): Promise<void> {
  await openStudio(page, base, PATH);
  await expect(page.getByRole("heading", { name: `Domain model for ${DATASET_NAME}` })).toBeVisible();
}

/** Opens the Pin the packs' versions disclosure by keyboard (the summary is a stop; Enter opens it). */
async function openPins(page: Page): Promise<void> {
  const summary = page.locator(".studio-model-pins > summary");
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".studio-model-pins")).toHaveAttribute("open", "");
}

export async function proveTheTables(page: Page): Promise<void> {
  // The types in detail are folded away under the boxes (the prototype's screen): opened here to read the table.
  await page.locator(".studio-model-detail").evaluate((d) => ((d as HTMLDetailsElement).open = true));
  const table = page.getByRole("table", { name: DRAFT_TABLE });
  await expect(table.getByRole("columnheader")).toHaveText(["Type", "Class", "Identifiers", "Matching rule", "Properties"]);
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table.getByRole("rowheader")).toHaveText("Vessel");
  await expect(table.getByRole("cell")).toHaveText(["Object", "imo_number", "Matches on imo_number: an existing record is used", "None"]);
}

/** A pin typed and saved, then the draft discarded, by keyboard alone: the Conduit carries out what the keys asked for. */
export async function saveThenDiscard(page: Page, conduit: FakeConduit): Promise<void> {
  // The pins' disclosure opened by keyboard, then Tab on into the three pins.
  await openPins(page);
  await page.keyboard.press("Tab"); // FIBO
  await page.keyboard.press("Tab"); // NIEM
  expect(await focusedName(page)).toBe(PIN("Crime case analysis (NIEM)"));
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("7");
  await page.keyboard.press("Tab"); // STIX
  await page.keyboard.press("Tab"); // Save draft
  expect(await focusedName(page)).toBe("button: Save draft");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasNotText: /%$/ }).filter({ hasText: /\S/ })).toHaveText("Draft saved as version 2. Nothing that runs has changed.");
  expect(conduit.models.get(DATASET)?.draft?.packs).toEqual({ niem: 7 });
  expect(conduit.models.get(DATASET)?.draft?.extensions).toEqual([VESSEL]);
  await proveTheTables(page);
  // Discard draft is among the actions at the top (the prototype).
  await page.getByRole("button", { name: "Make live", exact: true }).focus();
  await page.keyboard.press("Tab");
  expect(await focusedName(page)).toBe("button: Discard draft");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasNotText: /%$/ }).filter({ hasText: /\S/ })).toHaveText("Draft discarded. Nothing that runs has changed.");
  expect(conduit.models.get(DATASET)?.draft).toBeNull();
  await expect(page.getByRole("button", { name: "Open a draft" })).toBeVisible();
  // Open, by keyboard too (rule 13; the brief's case 9 names open, edit, save and discard; catch-up, 29 November 2026): Tab on
  // from the side navigation's last link (FE9) to the form's button, Enter, and the Conduit holds a new draft.
  await page.locator("a.app-dataset-bar__access").focus();
  for (let i = 0; i < 30 && (await focusedName(page)) !== "button: Open a draft"; i += 1) await page.keyboard.press("Tab");
  expect(await focusedName(page)).toBe("button: Open a draft");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasNotText: /%$/ }).filter({ hasText: /\S/ })).toHaveText(/^Draft opened as version \d+\.$/);
  expect(conduit.models.get(DATASET)?.draft).not.toBeNull();
}

/** A stale save: the draft changed after the page was read; Enter on Save draft is refused, and what was typed is still there. */
export async function staleSave(page: Page, conduit: FakeConduit): Promise<void> {
  const current = conduit.models.get(DATASET);
  if (!current) throw new Error("no model seeded");
  await openPins(page);
  await page.keyboard.press("Tab"); // FIBO
  await page.keyboard.press("Tab"); // NIEM
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("9");
  conduit.models.set(DATASET, { live: current.draft, draft: draft({ version: 3 }) });
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab"); // Save draft
  await page.keyboard.press("Enter");
  await expect(page.locator(".govuk-error-summary")).toContainText("Your copy of the draft was out of date: it is now version 3. Nothing was saved.");
  await expect(page.getByLabel("Version of the Crime case analysis (NIEM) pack (leave blank to leave it out)", { exact: true })).toHaveValue("9");
  expect(conduit.models.get(DATASET)?.draft?.packs).toEqual({ niem: 3 });
}

/** Presses `key` on the focused element reached by Tab alone (rule 13): the control's own name is checked first. */
async function tabToName(page: Page, name: string): Promise<void> {
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press("Tab");
    if ((await focusedName(page)) === name) return;
  }
  throw new Error(`Tab never reached ${name}`);
}

/**
 * Organise and Back to columns by kind by keyboard alone (the owner's addition of 13 December 2026; rule 13): Tab to Organise, Space
 * presses it, and the diagram is organised (the most-linked type first, at the left); the button then says Back to columns by kind,
 * and Enter on it returns to the columns by kind. The same walk with scripts on or off: the control is a GET form's button.
 */
export async function organiseWalk(page: Page): Promise<void> {
  const columns = page.locator(".model-diagram__column");
  await expect(columns).not.toHaveCount(0);
  await tabToName(page, "button: Organise");
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(/organise=1/);
  await expect(page.getByRole("button", { name: "Back to columns by kind" })).toBeVisible();
  await expect(columns).toHaveCount(0);
  await page.locator("#model-diagram form button").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/organise=0/);
  await expect(page.getByRole("button", { name: "Organise" })).toBeVisible();
  await expect(columns).not.toHaveCount(0);
}

/**
 * Inspect the changes in the diagram by keyboard alone: Tab to the button and press Enter. The changed type is marked and the diagram has
 * the focus; with scripts on the mark clears itself after a few seconds, with no script it stays until the page is loaded again.
 */
export async function inspectWalk(page: Page, scripts: boolean): Promise<void> {
  await expect(page.locator(".model-diagram__mark")).toHaveCount(0);
  await tabToName(page, "button: Inspect the changes in the diagram");
  await page.keyboard.press("Enter");
  await expect(page.locator(".model-diagram__mark")).toHaveCount(1);
  await expect(page.locator("#model-diagram")).toBeFocused();
  if (scripts) await expect(page.locator(".model-diagram__mark")).toHaveCount(0, { timeout: 8000 });
  else await expect(page).toHaveURL(/inspect=1.*#model-diagram$/);
}

/**
 * Removing a type by keyboard alone (hand-off 079; rule 13): Tab to Remove Vessel and press Enter; the confirm step says nothing depends on
 * it; Tab to its Remove Vessel button and press Enter; the Conduit holds the draft without it and the page says so. The same walk with
 * scripts on or off: a link and a form's button.
 */
export async function removeWalk(page: Page, conduit: FakeConduit): Promise<void> {
  await tabToName(page, "a: Remove Vessel");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/remove=Vessel#remove-type$/);
  await expect(page.getByRole("heading", { name: "Remove Vessel from the draft?" })).toBeVisible();
  await expect(page.locator("#remove-type")).toContainText("Nothing depends on Vessel");
  await page.locator("a.app-dataset-bar__access").focus();
  await tabToName(page, "button: Remove Vessel");
  await page.keyboard.press("Enter");
  // The notice by its words: with a script the diagram's empty wheel hint is a status too.
  await expect(page.getByRole("status").filter({ hasText: "removed from the draft" })).toHaveText("Vessel is removed from the draft, version 2. Nothing that runs changes until the draft is made live.");
  expect(conduit.models.get(DATASET)?.draft?.extensions).toEqual([]);
  await expect(page.getByRole("link", { name: "Remove Vessel" })).toHaveCount(0);
}
