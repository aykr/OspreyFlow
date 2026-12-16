/**
 * The Load data frame, built once (UX foundations uxf 003, patterns 1 and 2; the full comparison report of 13 December 2026).
 * One shared piece draws the dataset bar and the one row of numbered steps on every Load data page, in
 * `packages/themes/<pack>/ui/loadDataFrame.njk`; a scripted control that is hidden stays hidden.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the Pipeline editor drawing its own bar with the dataset's name and Change dataset missing  -> LF1
 *  - a scripted control hidden by its `hidden` attribute that a stylesheet shows again (the loose "Show")  -> LF2
 *  - the steps drawn as a tall two-line block rather than one row of numbered steps             -> LF3
 *  - the checks above passing on a stylesheet that breaks them                                    -> LF4 (red on planted CSS)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { DATASET, DATASET_NAME, person, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const PLAIN_CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

/** True when the stylesheet makes the `hidden` attribute always win (a rule on `[hidden]` with `display: none !important`). */
export function hiddenAlwaysWins(css: string): boolean {
  return /(^|[\s,}])(\.govuk-template\s+)?\[hidden\]\s*\{[^}]*display:\s*none\s*!important/m.test(css);
}

/** True when the steps' caption is taken out of the visible row (the row is the number and the name, not a second line of words). */
export function stepsAreOneRow(css: string): boolean {
  return /\.app-steps__caption\s*\{[^}]*(position:\s*absolute|clip)/.test(css) && !/\.app-steps__step\s*\{[^}]*flex-direction:\s*column/.test(css);
}

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

describe("the Load data frame, built once", () => {
  it("LF1: the Pipeline editor's page draws the dataset's name in the same bar as every other Load data page", async () => {
    const w = await world(person(), [], { tree: "govuk" });
    open.push(w);
    const doc = new JSDOM((await w.get(`/studio/pipelines?dataset=${DATASET}`)).text).window.document;
    expect(doc.querySelector(".app-dataset-bar__one")?.textContent?.replace(/\s+/g, " ").trim()).toBe(`Dataset ${DATASET_NAME}`);
    expect(doc.querySelectorAll(".app-dataset-bar").length).toBe(1);
  });

  it("LF1b (uxf 007): the Pipeline editor's bar offers Change dataset, a link to the page that lists the unit's datasets", async () => {
    const w = await world(person(), [], { tree: "govuk" });
    open.push(w);
    const doc = new JSDOM((await w.get(`/studio/pipelines?dataset=${DATASET}`)).text).window.document;
    const change = doc.querySelector(".app-dataset-bar a.app-dataset-bar__changelink");
    expect(change?.textContent?.trim()).toBe("Change dataset");
    expect(change?.getAttribute("href")).toBe("/studio/pipelines");
  });

  it("LF2: a control hidden by its `hidden` attribute stays hidden (pattern 2: the scripted Show is not left loose)", () => {
    expect(hiddenAlwaysWins(PLAIN_CSS)).toBe(true);
  });

  it("LF3: the steps are one row of numbered steps", () => {
    expect(stepsAreOneRow(PLAIN_CSS)).toBe(true);
  });

  it("LF4: the checks are red on planted stylesheets, in the shape plain.css has", () => {
    expect(hiddenAlwaysWins(".govuk-template .side-nav__show { margin-bottom: 1px; }")).toBe(false);
    expect(hiddenAlwaysWins(".govuk-template [hidden] { display: none; }")).toBe(false);
    expect(hiddenAlwaysWins(".govuk-template [hidden] { display: none !important; }")).toBe(true);
    expect(stepsAreOneRow(".app-steps__step { display: flex; flex-direction: column; }")).toBe(false);
    expect(stepsAreOneRow(".app-steps__caption { font-size: 14px; }")).toBe(false);
    expect(stepsAreOneRow(".app-steps__caption { position: absolute; width: 1px; } .app-steps__step { display: flex; }")).toBe(true);
  });
});
