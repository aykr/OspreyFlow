/**
 * Hand-off sol 014 (p58 Load rules, p60 Test before loading, p62 Deploy and run now): each page's list of the dataset's pipelines is the shared
 * list table (pattern 4) with a row a pipeline: its name and sentence, its state, its version, and the page's one action, not a stack of links
 * with the state tacked on. Which test fails if it is broken (rule 12): a page that goes back to a bare list of links -> PK1 (no table), a column
 * lost -> PK1's head, a state or version missing or tacked on to the name -> PK1's rows, a previous version or another dataset's pipeline listed
 * -> PK1, an action that does not say which pipeline it is for -> PK2. Test before loading and Load rules left the table for the prototype's one
 * Pipeline choice (hand-off dfl 001, p58 and p60; `test-before-loading.test.ts`, `load-rules-list.test.ts`).
 */
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const SENTENCE = "One row per place: the establishments, wings, landings, cells, yards, halls";
const PIPELINES = [
  { recipe_id: "r1", version: 3, status: "published", label: `Establishment plan (estates). ${SENTENCE}`, dataset_id: DATASET },
  { recipe_id: "r2", version: 1, status: "draft", label: "Visits logged", dataset_id: DATASET },
  { recipe_id: "r3", version: 2, status: "flagged", label: "Intelligence reports", dataset_id: DATASET },
  { recipe_id: "r-old", version: 2, status: "superseded", label: "Visits, an older version", dataset_id: DATASET },
  { recipe_id: "r-other", version: 1, status: "draft", label: "Another dataset's pipeline", dataset_id: "second-ds" },
];

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});
async function listOf(path: string): Promise<string> {
  const w = await world(person({ pipelines: PIPELINES, rights: [...ALL_RIGHTS, "verify_pipelines"] }), [], { tree: "govuk" });
  open.push(w);
  const res = await w.get(`${path}?dataset=${DATASET}`);
  expect(res.status).toBe(200);
  return /<div class="studio-place">([\s\S]*)<\/div>\s*<div class="studio-after">/.exec(res.text)?.[1] ?? res.text;
}

const PAGES: { page: string; path: string; action: string }[] = [
  // dfl 001: Load rules and Test before loading left the table for the prototype's one Pipeline choice.
  // sol2 006: Run now and schedules is one page with a Pipeline choice, not a list table (studio-publish.test.ts PB1 holds the choice).
  // So no page lists its pipelines as this table now; PK0 keeps that true; PK1 and PK2 stay for a page that lists them again. (Integrator, merging dfl 004 and sol2 006.)
];

it("PK0: Load rules, Test before loading and Run now no longer list the pipelines as this table (dfl 001, sol2 006)", async () => {
  for (const path of ["/studio/load-rules", "/studio/verify", "/studio/publish"]) {
    const w = await world(person({ pipelines: PIPELINES, rights: [...ALL_RIGHTS, "verify_pipelines"] }), [], { tree: "govuk" });
    open.push(w);
    const res = await w.get(`${path}?dataset=${DATASET}`);
    const head = [...res.text.matchAll(/<th scope="col" class="govuk-table__header[^"]*">([^<]*)<\/th>/g)].map((m) => m[1]);
    expect(head, path).not.toEqual(["Pipeline", "State", "Version", "Action"]);
  }
});

describe.skipIf(PAGES.length === 0).each(PAGES)("$page: the pipelines as a list table", ({ path, action }) => {
  it("PK1: a table of Pipeline, State, Version and Action, a row each, never a previous version nor another dataset's", async () => {
    const html = await listOf(path);
    expect(html).toContain('<div class="app-list-table" role="group" tabindex="0"');
    const head = [...html.matchAll(/<th scope="col" class="govuk-table__header[^"]*">([^<]*)<\/th>/g)].map((m) => m[1]);
    expect(head).toEqual(["Pipeline", "State", "Version", "Action"]);
    const rows = [...html.matchAll(/<tbody[^>]*>([\s\S]*?)<\/tbody>/g)].flatMap((b) => [...(b[1] ?? "").matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => r[1] ?? ""));
    const said = rows.map((r) => [...r.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => textOf(c[1] ?? "")));
    expect(said).toEqual([
      [`Establishment plan (estates) ${SENTENCE}`, "deployed", "v3", `${action} for Establishment plan (estates)`],
      ["Intelligence reports", "needs attention", "v2", `${action} for Intelligence reports`],
      ["Visits logged", "draft", "v1", `${action} for Visits logged`],
    ]);
    expect(html).not.toContain("older version");
    expect(html).not.toContain("Another dataset");
    expect(html).not.toMatch(/<ul class="govuk-list">\s*<li><a/);
  });

  it("PK2: each action is a link to that pipeline's page and says which pipeline it is for", async () => {
    const html = await listOf(path);
    const links = [...html.matchAll(/<a class="govuk-link" href="([^"]*)">([^<]*)<span class="govuk-visually-hidden">([^<]*)<\/span><\/a>/g)].map((m) => [m[1], m[2], m[3]]);
    expect(links).toEqual([
      [`${path}?dataset=${DATASET}&amp;pipeline=r1`, action, " for Establishment plan (estates)"],
      [`${path}?dataset=${DATASET}&amp;pipeline=r3`, action, " for Intelligence reports"],
      [`${path}?dataset=${DATASET}&amp;pipeline=r2`, action, " for Visits logged"],
    ]);
  });
});
