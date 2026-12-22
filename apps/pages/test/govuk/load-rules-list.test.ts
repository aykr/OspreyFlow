/**
 * Hand-off dfl 001 (p58; the frozen prototype's Load rules, `p:rules`, "Pattern: list with settings"): one Pipeline choice, then that
 * pipeline's rules as a settings list, each rule a row of what it does here with Change, not a table of pipeline links. The prototype's
 * four rules are dataset-wide and no such setting exists (the question is with the owner: `outbox/001_question_load_rules.md`), so the
 * list is of the per-pipeline rules the Conduit holds (`…/recipes/{r}/checks`). Which test fails if it is broken (rule 12):
 *  - the bare page a table of links again, or another dataset's or a previous version offered in the choice              -> LR1
 *  - a rule left out of the list, or its setting not said in words (on or off, before or after commit, alert or hold)   -> LR2
 *  - a Change that does not open the rule's setting, or does not say which rule it changes                              -> LR3
 *  - a save that does not come back to the list with its banner                                                          -> LR4
 *  - the choice not a GET form that works without scripts, or a long list as radios (REQ-006)                            -> LR5
 *  - a rule shown to someone the Conduit refused (rule 4: the list is a read made as the person)                         -> LR6
 */
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { RULES, seedLoadRules } from "./loadRulesConduit.js";

const PIPELINES = [
  { recipe_id: "r1", version: 3, status: "published", label: "Calls into events", dataset_id: DATASET },
  { recipe_id: "r2", version: 1, status: "draft", label: "Subscribers", dataset_id: DATASET },
  { recipe_id: "r-old", version: 2, status: "superseded", label: "Calls, an older version", dataset_id: DATASET },
  { recipe_id: "r-other", version: 1, status: "draft", label: "Another dataset's pipeline", dataset_id: "second-ds" },
];
const MANY = Array.from({ length: 8 }, (_, i) => ({ recipe_id: `m${i}`, version: 1, status: "draft", label: `Pipeline number ${i}`, dataset_id: DATASET }));

const open: World[] = [];
async function make(pipelines: typeof PIPELINES = PIPELINES, rights: string[] = ALL_RIGHTS, record: Parameters<typeof seedLoadRules>[3] = null): Promise<World> {
  const w = await world(person({ pipelines, rights }), [], { tree: "govuk" });
  seedLoadRules(w.me, "r1", RULES(), record);
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const BARE = `/studio/load-rules?dataset=${DATASET}`;
const PAGE = `${BARE}&pipeline=r1`;
const placeOf = (html: string): string => /<div class="studio-place">([\s\S]*)<\/div>\s*<div class="studio-after">/.exec(html)?.[1] ?? html;
const choiceOf = (html: string): string => /<form method="get" action="\/studio\/load-rules"[\s\S]*?<\/form>/.exec(html)?.[0] ?? "";
// The pipeline's rules: not the dataset's own four settings above them (p58, `#dataset-load-rules`).
const listOf = (html: string): string => /<dl class="govuk-summary-list"[^>]*id="load-rules-list"[\s\S]*?<\/dl>/.exec(html)?.[0] ?? "";
function rowsOf(html: string): { key: string; value: string; change: string; href: string }[] {
  return [...listOf(html).matchAll(/<div class="govuk-summary-list__row[^"]*">([\s\S]*?)<\/div>\s*(?=<div class="govuk-summary-list__row|<\/dl>)/g)].map((m) => {
    const row = m[1] as string;
    return {
      key: textOf(/<dt class="govuk-summary-list__key">([\s\S]*?)<\/dt>/.exec(row)?.[1] ?? ""),
      value: textOf(/<dd class="govuk-summary-list__value">([\s\S]*?)<\/dd>/.exec(row)?.[1] ?? ""),
      change: textOf(/<dd class="govuk-summary-list__actions">([\s\S]*?)<\/dd>/.exec(row)?.[1] ?? ""),
      href: (/<a class="govuk-link" href="([^"]*)"/.exec(row)?.[1] ?? "").replace(/&amp;/g, "&"),
    };
  });
}

describe("Load rules: one Pipeline choice, then its rules as a list with Change (dfl 001, p58)", () => {
  it("LR1: the bare page chooses the first pipeline and lists its rules; the choice holds this dataset's current pipelines only; no table of links", async () => {
    const w = await make();
    const res = await w.get(BARE);
    expect(res.status).toBe(200);
    const place = placeOf(res.text);
    const choice = choiceOf(place);
    expect(choice, "a GET form to choose the pipeline").not.toBe("");
    expect(textOf(choice)).toContain("Pipeline");
    expect(textOf(choice)).toContain("Calls into events");
    expect(textOf(choice)).toContain("Subscribers");
    expect(textOf(choice)).not.toContain("older version");
    expect(textOf(choice)).not.toContain("Another dataset");
    expect(choice).toMatch(/<input[^>]*value="r1"[^>]*checked|<input[^>]*checked[^>]*value="r1"/);
    expect(rowsOf(place).map((r) => r.key)).toEqual(["Repeated caller", "Late-night calls", "Blocked numbers"]);
    expect(place).not.toContain("<table");
    expect(textOf(place)).not.toContain("Set rules for");
    // The list is this pipeline's rules. The dataset-wide settings dfl 002 said read-only are the dataset's own load rules now (p58,
    // `studio-load-rules-dataset.test.ts`): four settings above this list, each with a Change, never among the pipeline's rules.
    expect(place).toMatch(/<h2 class="govuk-heading-m">This pipeline(?:'|&#39;)s rules: Calls into events<\/h2>/);
    expect(textOf(place)).not.toContain("Rows that don't fit are refused and listed in the run.");
    expect(place).toContain('id="dataset-load-rules"');
  });

  it("LR2: each rule's setting is said in words: whether it judges these loads, when it runs, what a hit does, and its scope", async () => {
    const w = await make(PIPELINES, ALL_RIGHTS, { checks: [{ rule_id: "rule-dupe", on_hit: "hold" }], set_by: "dave-4", set_at: "2026-11-20T09:00:00Z" });
    const rows = rowsOf(placeOf((await w.get(PAGE)).text));
    expect(rows[0]?.value).toBe("Judges these loads before each load commits: a hit holds the rows for review. A case reading this dataset · medium severity");
    expect(rows[1]?.value).toBe("Does not judge these loads. A case reading this dataset · low severity");
    expect(rows[2]?.value).toBe(
      "Judges these loads before each load commits: a hit loads with an alert. Whole deployment · applies to every pipeline · high severity · waiting for a second person's approval: it does not run yet",
    );
  });

  it("LR3: each Change opens that rule's setting in the pipeline's form, and says which rule it changes", async () => {
    const w = await make();
    const rows = rowsOf(placeOf((await w.get(PAGE)).text));
    expect(rows.map((r) => r.change)).toEqual(["Change Repeated caller", "Change Late-night calls", "Change Blocked numbers"]);
    expect(rows[0]?.href).toBe(`${PAGE}&view=change#rule-rule-dupe`);
    const form = placeOf((await w.get((rows[0]?.href ?? "").split("#")[0] as string)).text);
    expect(form).toContain('<tr class="govuk-table__row" id="rule-rule-dupe">');
    expect(form).toContain('id="apply-rule-dupe"');
    expect(form).toMatch(/<form method="post" action="\/studio\/load-rules"/);
    expect(textOf(form)).toContain("Save the load rules");
    expect(textOf(form)).toContain("Back to the load rules");
  });

  it("LR4: a save comes back to the list, with its banner, the rule's new setting said", async () => {
    const w = await make();
    const done = await w.postPairs("/studio/load-rules", [["dataset", DATASET], ["pipeline", "r1"], ["apply", "rule-dupe"], ["hit-rule-dupe", "hold"]]);
    expect(done.status).toBe(303);
    expect(done.headers["location"]).toBe(PAGE);
    const after = placeOf((await w.get(PAGE)).text);
    expect(textOf(after)).toContain("Saved: 1 rule(s) attached to this pipeline.");
    expect(rowsOf(after)[0]?.value).toContain("a hit holds the rows for review");
    expect(rowsOf(after)[1]?.value).toContain("Does not judge these loads");
  });

  it("LR5: the choice is a GET form with its own button, radios for a short list and a select for a long one", async () => {
    const short = choiceOf(placeOf((await (await make()).get(BARE)).text));
    expect(short).toMatch(/type="radio"/);
    expect(short).toMatch(/<button[^>]*>\s*Show its rules\s*<\/button>/);
    expect(short).toContain(`name="dataset" value="${DATASET}"`);
    const long = choiceOf(placeOf((await (await make(MANY)).get(BARE)).text));
    expect(long).toMatch(/<select[^>]*name="pipeline"/);
  });

  it("LR6: a person the Conduit refuses sees one sentence and no rule, on the bare page as on the pipeline's", async () => {
    const w = await make(PIPELINES, ALL_RIGHTS.filter((r) => r !== "edit_pipelines"));
    for (const path of [BARE, PAGE]) {
      const res = await w.get(path);
      const place = placeOf(res.text);
      expect(rowsOf(place), path).toEqual([]);
      expect(textOf(place), path).not.toContain("Repeated caller");
    }
  });
  it("LR7: (dfl 005, trial 90 note 3) the side menu names Dataset map and Pipeline editor with no arrow mark, on the list and the change form alike", async () => {
    const w = await make();
    for (const path of [BARE, PAGE, `${PAGE}&view=change`]) {
      const html = (await w.get(path)).text;
      expect(textOf(html), path).toContain("Dataset map");
      expect(textOf(html), path).toContain("Pipeline editor");
      expect(html, path).not.toContain("\u2197");
    }
  });
});

// 0.7.6 item 5.12p (the owner's rule of 18 December, ADR-133 Amendment 12): a case's rule is shown to the dataset's editor by its name and
// what it checks, never by its case. "This case" said one on a dataset's page, where no case is open; the place's name is Rules and alerts.
describe("Load rules' words (0.7.6 item 5.12p)", () => {
  it("LR5.12p: no rule is said to be of \"This case\", and the place where rules are written is Rules and alerts", async () => {
    const { LOAD_RULES_WORDS } = await import("../../server/views/loadRulesWords.js");
    const all = JSON.stringify(LOAD_RULES_WORDS);
    expect(all).not.toContain("This case");
    expect(all).not.toContain("in Monitoring");
    expect(all).toContain("in Rules and alerts");
  });
});
