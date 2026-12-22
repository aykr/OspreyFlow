/**
 * p62 Run now and schedules, fitted to the frozen prototype v9 (`loaddata.html`'s `load` page, "Pattern: confirm", the leaf the owner
 * named; hand-off 055; ADR-161). The tracker row pictured `/studio/publish-export`, the Publish and export page, instead of this one
 * (`/studio/publish`, the leaf "Run now and schedules" of the menu); `tools/layout_tracker/pages.yaml` now says so. v9 draws: its intro,
 * "Runs the pipeline outside its schedule. It is tested first; if the test finds more than 500 changes, it stops and asks you."; the
 * Pipeline choice; and one button, "Test, then load". The number is the dataset's own limit on a run's changes (item 8.13), said as
 * the dataset has it. The rest of the page (the pipeline's name and status, Deploy, Reopen, the schedule, the watch and the link to
 * External orchestration) is the page's own, and named in the report as additions.
 *
 * Which test fails if it is broken (rule 12):
 *  - v9's intro not the first words under the heading, or its number not the dataset's limit           -> RN1
 *  - no limit set: the intro claiming one                                                              -> RN2
 *  - the Pipeline choice before its intro, or the button not "Test, then load" after the choice         -> RN3
 *  - the tracker row naming the Publish and export page for Run now and schedules                       -> RN4
 */
import { readFileSync } from "node:fs";

import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { seedDatasetRules } from "./loadRulesConduit.js";
import type { FakeDatasetRules } from "./loadRulesConduit.js";
import { draft, seedPublish } from "./publishConduit.js";
import { trackerFile } from "../kit/trackerFile.js";

const PIPELINES = [{ recipe_id: "r2", version: 2, status: "published", label: "Subscribers", dataset_id: DATASET }];
const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});
async function make(rules: Partial<FakeDatasetRules> | null): Promise<World> {
  const w = await world(person({ pipelines: PIPELINES, rights: [...ALL_RIGHTS, "verify_pipelines", "schedule_pipelines"], clearance: "SECRET" }), [], { tree: "govuk" });
  seedPublish(w.me, { drafts: [draft({ recipe_id: "r2", label: "Subscribers", version: 2, status: "published", git_path: "recipes/r2/v2.yaml", published_by: "dave-4" })] });
  if (rules !== null) seedDatasetRules(w.me, rules);
  open.push(w);
  return w;
}
const PAGE = `/studio/publish?dataset=${DATASET}&pipeline=r2`;
const doc = (html: string): Document => new JSDOM(html).window.document;
const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const V9 = "Runs the pipeline outside its schedule. It is tested first; if the test finds more than 500 changes, it stops and asks you.";

describe("Run now and schedules as v9 draws it (p62)", () => {
  it("RN1: v9's intro first, with the dataset's own limit in it", async () => {
    const w = await make({ change_limit: 500 });
    const d = doc((await w.get(PAGE)).text);
    expect(text(d.querySelector(".studio-place"))?.startsWith(V9)).toBe(true);
    const other = await make({ change_limit: 2500 });
    expect(text(doc((await other.get(PAGE)).text).querySelector(".studio-place"))).toContain("if the test finds more than 2,500 changes, it stops and asks you.");
  });

  it("RN2: with no limit set the intro makes no claim of one", async () => {
    const w = await make({ change_limit: null });
    const place = text(doc((await w.get(PAGE)).text).querySelector(".studio-place"));
    expect(place.startsWith("Runs the pipeline outside its schedule. It is tested first.")).toBe(true);
    expect(place).not.toContain("more than");
  });

  it("RN3: the intro, then the Pipeline choice, then Test, then load", async () => {
    const w = await make({ change_limit: 500 });
    const d = doc((await w.get(PAGE)).text);
    const html = d.querySelector(".studio-place")?.innerHTML ?? "";
    const at = (needle: string): number => html.indexOf(needle);
    expect(at("Runs the pipeline outside its schedule")).toBeGreaterThan(-1);
    expect(at("Runs the pipeline outside its schedule")).toBeLessThan(at('name="pipeline"'));
    expect(at('name="pipeline"')).toBeLessThan(at("Test, then load"));
    expect(text(d.querySelector('label[for="run-pipeline"]'))).toBe("Pipeline");
    expect(Array.from(d.querySelectorAll("h1")).map(text)).toEqual(["Run now and schedules"]);
  });

  // 076 (p62, moved from seat 3's 066): v9 draws Test, then load straight under the Pipeline choice. The page's own additions (the
  // pipeline's name, its status, what deploying and running mean) come after the button, not between the choice and it.
  it("RN5: Test, then load straight after the Pipeline choice; the name, status and notes after the button", async () => {
    const w = await make({ change_limit: 500 });
    const d = doc((await w.get(PAGE)).text);
    const place = d.querySelector(".studio-place");
    const button = Array.from(place?.querySelectorAll("button") ?? []).find((b) => text(b) === "Test, then load");
    const choice = place?.querySelector('select[name="pipeline"]')?.closest("form");
    expect(button, "the button").toBeDefined();
    expect(choice, "the choice").toBeDefined();
    const testForm = button?.closest("form");
    // The next element after the choice's form is the button's form: nothing drawn between them.
    expect(choice?.nextElementSibling).toBe(testForm);
    const after = (el: Element | null | undefined): boolean => el !== null && el !== undefined && testForm !== null && testForm !== undefined && Boolean(testForm.compareDocumentPosition(el) & 4);
    expect(after(Array.from(place?.querySelectorAll("h2") ?? []).find((h) => text(h) === "Subscribers")), "the name after").toBe(true);
    expect(after(place?.querySelector(".govuk-tag")), "the status after").toBe(true);
  });

  it("RN4: the tracker's row for this page is this page, and Publish and export has its own row", () => {
    const file = trackerFile();
    if (file === null) return; // the product alone has no tracker (see `kit/trackerFile.ts`)
    const rows = readFileSync(file, "utf8");
    expect(rows).toMatch(/\{id: studio-publish, [^}]*path: "\/studio\/publish\?dataset=\{ds\}"[^}]*note: "Run now and schedules"/);
    expect(rows).toMatch(/\{id: studio-publish-export, [^}]*path: "\/studio\/publish-export\?dataset=\{ds\}"[^}]*note: "Publish and export"/);
  });
});
