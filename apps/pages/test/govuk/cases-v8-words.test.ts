/**
 * 0.7.6 items 7.2 and 7.3 (hand-off 038; the frozen v8 prototype's New case and Submitted data): the words each page says, as v8 draws them.
 * Which test fails if they are broken (rule 12): V7.2 for New case's dataset question and hint; V7.3 for Submitted data's columns, whose
 * last (the row's action) the template draws for a screen reader alone, as v8 leaves it unheaded. How they are drawn is held by
 * `cases-new.test.ts` (CS40, CS44) and `submitted.test.ts`.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { CASES_WORDS } from "../../server/views/casesWords.js";
import { SUBMITTED_WORDS } from "../../server/views/submittedWords.js";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

describe("v8's words on New case and Submitted data (0.7.6 items 7.2, 7.3)", () => {
  it("V7.2: New case asks which dataset the case is about, and says how to use other data", () => {
    expect(CASES_WORDS.dataQuestion).toBe("Which dataset is this case about?");
    expect(CASES_WORDS.datasetHint).toContain("To use other data, ask a data engineer to load it.");
  });

  it("V7.3: Submitted data's columns are What, Added by and State, the action's header for a screen reader alone", () => {
    expect(SUBMITTED_WORDS.columns).toEqual(["What", "Added by", "State", "Action"]);
    const template = readFileSync(join(PAGES, "tree-govuk", "submitted.njk"), "utf8");
    expect(template).toContain("hidden: loop.last");
  });
});
