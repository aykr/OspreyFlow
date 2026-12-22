/**
 * What the probable-match rules walks share (0.7.6 item P.B p; `CLAUDE.md` rule 13; scenario PM): the person (the Studio's rights and
 * Edit matching rules, the dataset's own Prisoner type with its properties), the rules the fake Conduit holds, and the change made by
 * keyboard alone: Change reached and Enter pressed, a function and a property chosen by typing in their drop-downs, Add another by
 * Enter, and Save by Enter. `keyboard/probable-match-rules.spec.ts` runs it with scripts on, `scripts-off/…` with them off.
 */
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { FakeConduit, Person } from "../support/fakeConduit.js";
import { ALL_RIGHTS, DATASET, caseRow } from "../support/studioWorld.js";
import { openStudio } from "./studioServer.js";
import { focusThenEnter } from "./focusThenEnter.js";

export const PAGE = `/studio/model/probable-matches?dataset=${DATASET}`;
const PROPERTIES = ["family_name", "given_names", "date_of_birth", "prison_number"];
export const RULES_PERSON: Partial<Person> = {
  id: "alice-1",
  cases: [caseRow({ domains: [] })],
  proposals: [],
  rights: [...ALL_RIGHTS, "edit_matching_rules"],
  ownTypes: { [DATASET]: { entity_types: [{ name: "Prisoner", pole_class: "person", channel: "indigo", shape: "circle", identifiers: [], properties: PROPERTIES.map((name) => ({ name, type: "string" })) }], edge_types: [] } },
} as Partial<Person>;

export function seedRules(conduit: FakeConduit): void {
  conduit.matchRules.set(DATASET, [{ entity_type: "Prisoner", blocking: ["soundex(family_name)"], comparisons: ["jaro_winkler(family_name)"], properties: PROPERTIES }]);
}

/** Change by keyboard: Enter on Change, another blocking rule by Enter, "Is the same" and prison_number chosen by typing, Save by Enter. */
export async function changeByKeyboard(page: Page, base: string, conduit: FakeConduit): Promise<void> {
  await openStudio(page, base, PAGE);
  await expect(page.getByRole("heading", { level: 1, name: "Probable-match rules" })).toBeVisible();
  await focusThenEnter(page, page.getByRole("link", { name: "Change the rules for Prisoner…" }));
  await expect(page.getByRole("heading", { name: "Change the rules for Prisoner" })).toBeVisible();
  // The form has one empty row each already; another blocking rule by Enter on its button brings a third.
  await focusThenEnter(page, page.getByRole("button", { name: "Add another blocking rule" }));
  await expect(page.locator('select[name="blocking_fn"]')).toHaveCount(3);
  await page.locator("#blocking-fn-2").focus();
  await page.keyboard.type("Is the same");
  await page.locator("#blocking-property-2").focus();
  await page.keyboard.type("prison_number");
  await expect(page.locator("#blocking-fn-2")).toHaveValue("exact");
  await expect(page.locator("#blocking-property-2")).toHaveValue("prison_number");
  await focusThenEnter(page, page.getByRole("button", { name: "Save as version 1" }));
  await expect(page.getByText("Version 1 of the probable-match rules for Prisoner is saved.", { exact: false })).toBeVisible();
  const saved = conduit.calls.filter((c) => c.method === "PUT" && c.path.endsWith("/probable-match-rules/Prisoner"));
  expect(saved.map((c) => JSON.parse(c.body as string))).toEqual([{ blocking: ["soundex(family_name)", "exact(prison_number)"], comparisons: ["jaro_winkler(family_name)"], reason: null }]);
}
