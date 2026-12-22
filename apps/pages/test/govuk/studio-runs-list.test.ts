/**
 * Runs as a list, a run opened, and how to undo it (0.7.5 group 1; the binding prototype's `Runs` and "One run, and undoing it"; scenario
 * RL, beside the Runs place's own RN: `studio-runs.test.ts`). The list is built from the runs the frame's strip already read, so it adds no
 * read; a run is drawn only if it is one of the list; undo is the operator's command, as it is on the day's list, because the Conduit has
 * no route that reverts a load (ADR-140 decision 16): the page says so and shows the command to a holder of Revert loads alone.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - runs not newest first, a draft's or another dataset's run listed, a withheld count said as a number           -> RL1
 *  - a pipeline whose runs could not be read dropped from the list as though it had none (rule 2)                  -> RL2
 *  - a run's page missing its counts, its held rows' way in, or its undo; a run with no load offered an undo      -> RL3
 *  - the revert command or a load id shown to a reader without the right, or with rights unknown                  -> RL4
 *  - a forged run or pipeline id echoed, told apart from an unknown one, or sent to the Conduit                   -> RL5
 *  - a second read of any pipeline's runs for the list                                                           -> RL6
 *  - the by-day table lost or changed by the list (its own tests are RN1 to RN9)                                  -> RL7
 * Synthetic throughout (rule 9). The fake Conduit refuses the runs route as the real one does.
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";

import { listOf } from "../../server/views/runsWords.js";
import type { RunRow } from "../../server/views/runsWords.js";
import { ALL_RIGHTS, DATASET, DATASET_NAME, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const run = (over: Partial<RunRow> & Pick<RunRow, "run_id" | "started_at" | "outcome">): RunRow => ({
  trigger: "schedule", slot: null, finished_at: null, run_as: "analyst-1", withheld: false, rows_read: null, nodes_created: null, nodes_referenced: null,
  edges_created: null, rows_rejected: null, rows_held: null, load_id: null, failure: null, file: null, metering: null, ...over,
});

const PIPELINES = [
  { recipe_id: "r1", version: 3, status: "draft", label: "Calls into events", dataset_id: DATASET },
  { recipe_id: "r2", version: 2, status: "published", label: "Subscribers", dataset_id: DATASET, schedule_cron: "0 6 * * *", schedule_watch: null, schedule_paused: false },
  { recipe_id: "r3", version: 4, status: "flagged", label: "Cell moves", dataset_id: DATASET, schedule_cron: null, schedule_watch: null, schedule_paused: false },
  { recipe_id: "r-other", version: 1, status: "published", label: "Another dataset's", dataset_id: "second-ds" },
];
const RUNS: Record<string, RunRow[]> = {
  r2: [
    run({ run_id: "u3", run_number: 3, trigger: "manual", started_at: "2026-11-18T07:00:00Z", finished_at: "2026-11-18T07:02:00Z", outcome: "succeeded", rows_read: 120, nodes_created: 40, nodes_referenced: 12, edges_created: 55, rows_rejected: 1, rows_held: 2, load_id: "load-9", items_added: 95, items_changed: 12, items_removed: 0 }),
    run({ run_id: "u2", run_number: 2, started_at: "2026-11-18T06:00:00Z", outcome: "failed", failure: "the file was not there" }),
    run({ run_id: "u1", run_number: 1, started_at: "2026-11-17T06:00:00Z", outcome: "succeeded", rows_read: 80, nodes_created: 10, nodes_referenced: 3, edges_created: 9, rows_rejected: 0, load_id: "load-8", items_added: 19, items_changed: 3, items_removed: 0 }),
  ],
  r3: [
    run({ run_id: "m1", run_number: 2, items_added: 7, items_changed: 1, items_removed: 4, trigger: "watch", file: "moves_15.csv", started_at: "2026-11-15T23:30:00Z", outcome: "succeeded", withheld: true, load_id: "load-7" }),
    run({ run_id: "m0", run_number: 1, started_at: "2026-11-14T06:00:00Z", outcome: "skipped" }),
  ],
  "r-other": [run({ run_id: "o1", started_at: "2026-11-19T06:00:00Z", outcome: "succeeded", load_id: "load-other" })],
};

const open: World[] = [];
async function make(over: Parameters<typeof person>[0] = {}): Promise<World> {
  const w = await world(person({ pipelines: PIPELINES, runs: RUNS, ...over }), [], { tree: "govuk" });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PAGE = `/studio/runs?dataset=${DATASET}`;
const one = (pipeline: string, runId: string): string => `${PAGE}&pipeline=${pipeline}&run=${runId}`;
const listOfHtml = (html: string): string => /<table class="govuk-table studio-runs-list"[\s\S]*?<\/table>/.exec(html)?.[0] ?? "";
const rowsOf = (html: string): string[][] =>
  [...(/<tbody[\s\S]*?<\/tbody>/.exec(listOfHtml(html))?.[0] ?? "").matchAll(/<tr class="govuk-table__row">([\s\S]*?)<\/tr>/g)].map((m) =>
    [...(m[1] as string).replace(/<span class="govuk-visually-hidden">\. [^<]*<\/span>/g, "").matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => textOf(c[1] as string).replace(/\s+/g, " ").trim()),
  );
// 088 (D-314): the run's own part of the page, from its summary to Technical details (the h1 is the frame's).
const oneOf = (html: string): string =>
  textOf(/<dl class="govuk-summary-list studio-run-summary">[\s\S]*?<details class="govuk-details studio-run-technical"[\s\S]*?<\/details>/.exec(html)?.[0] ?? (/<dl class="govuk-summary-list studio-run-summary">[\s\S]*?<section class="studio-run-undo"[\s\S]*?<\/section>/.exec(html)?.[0] ?? "")).replace(/&#39;/g, "'").replace(/\s+/g, " ");
const runsCalls = (w: World) => w.conduit.calls.filter((c) => /\/ingest\/recipes\/[^/]+\/runs$/.test(c.path));

describe("Runs as a list (0.7.5 group 1; Scenario RL)", () => {
  it("RL1: every run of the deployed pipelines, newest first, with its counts, its held rows and its result in words", async () => {
    const w = await make();
    const res = await w.get(PAGE);
    expect(res.status).toBe(200);
    expect([...listOfHtml(res.text).matchAll(/<th scope="col" class="govuk-table__header">([^<]*)<\/th>/g)].map((m) => m[1])).toEqual([
      "Run", "Pipeline", "When", "Added", "Changed", "Removed", "Started by", "Result",
    ]);
    // 0.7.6 item 8.12 (v8's Runs; p53 obs 1, 3 and 5): a run is its pipeline's numbered run, and its counts are v8's three. A count
    // not recorded (a run from before them) is said so, never 0; a withheld one is withheld, never a number.
    expect(rowsOf(res.text)).toEqual([
      ["Run 3 , Subscribers", "Subscribers", "Wed 18 Nov, 07:00 UTC", "95", "12", "0", "manual", "Succeeded, rows held"],
      ["Run 2 , Subscribers", "Subscribers", "Wed 18 Nov, 06:00 UTC", "Not recorded", "Not recorded", "Not recorded", "schedule", "Failed"],
      ["Run 1 , Subscribers", "Subscribers", "Tue 17 Nov, 06:00 UTC", "19", "3", "0", "schedule", "Succeeded"],
      ["Run 2 , Cell moves", "Cell moves", "Sun 15 Nov, 23:30 UTC", "Withheld", "Withheld", "Withheld", "watch, moves_15.csv", "Succeeded"],
      ["Run 1 , Cell moves", "Cell moves", "Sat 14 Nov, 06:00 UTC", "Not recorded", "Not recorded", "Not recorded", "schedule", "Skipped"],
    ]);
    // v8's intro line.
    expect(textOf(res.text)).toContain(`Every load into ${DATASET_NAME}, newest first.`);
    // A run's link names its pipeline to a screen reader, as the number is the pipeline's own.
    expect(listOfHtml(res.text)).toContain('Run 3<span class="govuk-visually-hidden">, Subscribers</span>');
    // sol2 007: never the run's id (the id is on the run's own page), nor the withheld run's counts.
    expect(textOf(listOfHtml(res.text))).not.toMatch(/\bu[123]\b|\bm[01]\b/);
    expect(rowsOf(res.text)[3]?.slice(3, 6)).not.toContain("7");
    // A draft's runs and another dataset's pipeline are not in it.
    const text = textOf(listOfHtml(res.text));
    for (const gone of ["Calls into events", "Another dataset's", "load-other"]) expect(text).not.toContain(gone);
    // The result is a word, not a colour alone.
    expect(listOfHtml(res.text)).toContain('<strong class="govuk-tag govuk-tag--red">Failed</strong>');
    expect(listOfHtml(res.text)).toContain('<strong class="govuk-tag govuk-tag--yellow">Succeeded, rows held</strong>');
    // v8 draws no held rows column: a run's held rows are reached from the run itself (RL3); its result says rows are held.
    expect(listOfHtml(res.text)).not.toContain("/studio/runs/held");
    // The order does not depend on how the Conduit listed them: ties break on the run's id.
    const same = listOf([{ pipeline: { id: "p", name: "P" }, runs: [run({ run_id: "a", started_at: "2026-11-18T06:00:00Z", outcome: "succeeded" }), run({ run_id: "b", started_at: "2026-11-18T06:00:00Z", outcome: "succeeded" })] }]);
    expect(same.map((r) => r.runId)).toEqual(["b", "a"]);
  });

  it("RL2: a pipeline whose runs could not be read is named, not listed as having none; the others are listed", async () => {
    const w = await make();
    w.conduit.failing.add("/recipes/r3/runs");
    const res = await w.get(PAGE);
    expect(textOf(res.text)).toContain("The runs of Cell moves could not be read just now, so they are not in this list.");
    expect(rowsOf(res.text).map((r) => r[1])).toEqual(["Subscribers", "Subscribers", "Subscribers"]);
    // Every pipeline's runs unreadable: no list rows and no "no run has been recorded".
    w.conduit.failing.add("/recipes/r2/runs");
    const none = (await w.get(PAGE)).text;
    expect(rowsOf(none)).toEqual([]);
    expect(textOf(none)).not.toContain("No run has been recorded yet");
  });

  it("RL3: a run opened says what it did, leads to its held rows, and says how to undo it; a run with no load has nothing to undo", async () => {
    const w = await make();
    const res = await w.get(one("r2", "u3"));
    expect(res.status).toBe(200);
    expect(rowsOf(res.text)).toEqual([]);
    const said = oneOf(res.text);
    for (const part of [
      "Added 95 items, changed 12 and removed 0.", "Added 95", "Changed 12", "Removed 0", "Pipeline Subscribers", "Reference u3", "Started Wed 18 Nov, 07:00 UTC", "Finished Wed 18 Nov, 07:02 UTC", "Started by manual", "Rows read 120", "Items added 40",
      "Links added 55", "Items already there 12", "Rows rejected 1", "Rows held 2", "Undo this run",
      "This takes the run's 40 items and 55 links out of the dataset.", "The run stays in this list as Undone",
    ]) expect(said, part).toContain(part);
    expect(res.text).toContain(`<a class="govuk-link" href="/studio/runs/held?dataset=${DATASET}">Review its held rows</a>`);
    expect(res.text).toContain(`<a href="/studio/runs?dataset=${DATASET}" class="govuk-back-link">All runs</a>`);
    // A failed run made no load.
    const failed = oneOf((await w.get(one("r2", "u2"))).text);
    expect(failed).toContain("This run made no load, so there is nothing in the dataset to undo.");
    expect(failed).not.toContain("This takes the run's");
    // A watched run's counts withheld are said so, never a number.
    expect(oneOf((await w.get(one("r3", "m1"))).text)).toContain("Items added Withheld");
  });

  it("RL5 (085): a run's held-rows link names the run to a holder of Revert loads (the load's id is theirs alone, RL4); anyone else's is the dataset's page", async () => {
    const holder = await make({ rights: [...ALL_RIGHTS, "revert_loads"] });
    const run = `/studio/runs/held?dataset=${DATASET}&amp;load=load-9&amp;pipeline=r2&amp;run=u3`;
    expect((await holder.get(one("r2", "u3"))).text).toContain(`<a class="govuk-link" href="${run}">Review its held rows</a>`);
    const without = await make({ rights: ALL_RIGHTS.filter((r) => r !== "revert_loads") });
    expect((await without.get(one("r2", "u3"))).text).toContain(`<a class="govuk-link" href="/studio/runs/held?dataset=${DATASET}">Review its held rows</a>`);
  });

  it("RL4: the revert command and its load are shown to a holder of Revert loads alone; anyone else is told which right; unknown rights show none", async () => {
    const command = "python -m scripts.seed_internal ledger --revert-load load-9 --reverted-by <your username> --stop-api";
    const holder = await make({ rights: [...ALL_RIGHTS, "revert_loads"] });
    const shown = (await holder.get(one("r2", "u3"))).text;
    expect(textOf(shown)).toContain(command);
    expect(textOf(shown)).toContain("Load load-9");
    expect(textOf(shown)).toContain("A revert is the operator's command, not a button");
    const without = await make({ rights: ALL_RIGHTS.filter((r) => r !== "revert_loads") });
    const refused = (await without.get(one("r2", "u3"))).text;
    expect(refused).not.toContain("--revert-load");
    // No load id anywhere for a person without the right, in the list or on the run's page (as RN13 holds of the by-day grid).
    for (const page of [refused, (await without.get(PAGE)).text]) for (const id of ["load-9", "load-8", "load-7"]) expect(page, id).not.toContain(id);
    // D-229 (hand-off 053): the undo is left out, and with it the sentence naming the right; the run itself stays readable.
    expect(refused).not.toContain("data-why-not");
    expect(refused).not.toContain("You need Revert loads");
    // The list never carries the command, whoever reads it.
    expect((await holder.get(PAGE)).text).not.toContain("--revert-load");
  });

  it("RL8 (sol2 012): both lists say, in a hint, that a run opened shows how to undo it; each run link says so in its title and in its hidden text", async () => {
    const HINT = "Open a run to see what it did and how to undo it.";
    const w = await make();
    for (const path of [PAGE, `${PAGE}&view=run&choose=1`]) {
      const html = (await w.get(path)).text;
      expect(html, `${path}: the hint, in the GOV.UK hint style`).toContain(`<div class="govuk-hint">${HINT}</div>`);
      const links = [...listOfHtml(html).matchAll(/<th scope="row" class="govuk-table__header"><a class="govuk-link(?: studio-run-number)?"([^>]*)>([\s\S]*?)<\/a>/g)];
      expect(links.length, path).toBe(5);
      for (const m of links) {
        expect(m[1], `${path}: the tooltip`).toContain(`title="${HINT}"`);
        expect(m[2], `${path}: heard by a screen reader too`).toContain(`<span class="govuk-visually-hidden">. ${HINT}</span>`);
      }
    }
  });

  it("RL9 (sol2 012; 088): how to undo a run is near the top, Undo this run straight after the summary; a person without the right is told in one line who can undo a run", async () => {
    const holder = await make({ rights: [...ALL_RIGHTS, "revert_loads"] });
    const html = (await holder.get(one("r2", "u3"))).text;
    expect(html).toMatch(/<\/dl>\s*<section class="studio-run-undo" id="undo"/);
    const without = await make({ rights: ALL_RIGHTS.filter((r) => r !== "revert_loads") });
    const refused = (await without.get(one("r2", "u3"))).text;
    expect(refused).toMatch(/<\/dl>\s*<section class="studio-run-undo" id="undo"/);
    expect(oneOf(refused)).toContain("Only a person with the Revert loads right can undo a run.");
    // No button is promised: the page says how to undo it, never "Undo button".
    expect(textOf(refused) + textOf(html)).not.toMatch(/undo button|click undo/i);
  });

  it("RL5: a forged run or pipeline id is drawn as nothing, the same page as an unknown one, and is never sent to the Conduit", async () => {
    const w = await make();
    const plain = (html: string): string => html.replace(/nonce="[^"]*"/g, "").replace(/<meta name="csrf-token" content="[^"]*">/, "").replace(/name="_csrf" value="[^"]*"/g, "");
    const unknown = await w.get(one("r2", "no-such-run"));
    expect(unknown.status).toBe(200);
    for (const [pipeline, id] of [["r1", "u3"], ["r-other", "o1"], ["r3", "u3"], ["r-elsewhere", "u3"]] as const) {
      const res = await w.get(one(pipeline, id));
      expect(res.status, `${pipeline}/${id}`).toBe(200);
      expect(oneOf(res.text), `${pipeline}/${id}`).toBe("");
      // (the list's own links name real runs: u3 under r2; the forged pair is not echoed anywhere)
      expect(res.text, `${pipeline}/${id}`).not.toContain(`pipeline=${pipeline}&amp;run=${id}`);
      expect(plain(res.text), `${pipeline}/${id}`).toBe(plain(unknown.text));
    }
    for (const forged of ["r1", "r-other", "r-elsewhere"]) expect(runsCalls(w).map((c) => c.path).join(" "), forged).not.toContain(`/recipes/${forged}/runs`);
  });

  it("RL6: the list is made from the reads the frame already made: each deployed pipeline's runs once", async () => {
    const w = await make();
    await w.get(PAGE);
    await w.get(one("r2", "u3"));
    const once = (calls: ReturnType<typeof runsCalls>): string[] => calls.map((c) => c.path).sort();
    expect(once(runsCalls(w))).toEqual([
      `/v1/datasets/${DATASET}/ingest/recipes/r2/runs`,
      `/v1/datasets/${DATASET}/ingest/recipes/r2/runs`,
      `/v1/datasets/${DATASET}/ingest/recipes/r3/runs`,
      `/v1/datasets/${DATASET}/ingest/recipes/r3/runs`,
    ]);
    expect(w.conduit.calls.filter((c) => c.method !== "GET")).toEqual([]);
  });

  it("RL7: the by-day table is still under the list, and the list is not the table", async () => {
    const w = await make();
    const html = (await w.get(PAGE)).text;
    expect(html).toContain("<h2 class=\"govuk-heading-m\">By day</h2>");
    expect(/<table class="govuk-table"[\s\S]*?<\/table>/.exec(html)?.[0]).toContain("Wed 18 Nov");
    expect(html.indexOf("studio-runs-list")).toBeLessThan(html.indexOf("By day"));
    // No deployed pipeline: no list and no table, the sentence only.
    const none = await make({ pipelines: [PIPELINES[0] as (typeof PIPELINES)[number]] });
    expect(listOfHtml((await none.get(PAGE)).text)).toBe("");
  });
});

describe("One run as v9 draws it (088, D-314; v9 screen 25, \"One run, and undoing it\")", () => {
  const h1sOf = (html: string): string[] => [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => textOf(m[1] ?? "").trim());
  const foldOf = (html: string): string => /<details class="govuk-details studio-run-technical"[\s\S]*?<\/details>/.exec(html)?.[0] ?? "";
  const summaryOf = (html: string): [string, string][] =>
    [...(/<dl class="govuk-summary-list studio-run-summary">([\s\S]*?)<\/dl>/.exec(html)?.[1] ?? "").matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)].map(
      (m) => [textOf(m[1] ?? "").trim(), textOf(m[2] ?? "").replace(/\s+/g, " ").trim()],
    );

  it("RL10: the page's one h1 is the run itself, its number and pipeline; All runs is the back link above it", async () => {
    const html = (await (await make()).get(one("r2", "u3"))).text;
    expect(h1sOf(html)).toEqual(["Run 3: Subscribers"]);
    const back = html.indexOf(`<a href="/studio/runs?dataset=${DATASET}" class="govuk-back-link">All runs</a>`);
    expect(back).toBeGreaterThan(-1);
    expect(back).toBeLessThan(html.indexOf("<h1"));
  });

  it("RL11: When, What and Pipeline in words, then Undo this run with v9's warning and Why, then the held rows, then Technical details folded", async () => {
    const html = (await (await make({ rights: [...ALL_RIGHTS, "revert_loads"] })).get(one("r2", "u3"))).text;
    expect(summaryOf(html)).toEqual([
      ["When", "Wed 18 Nov, 07:02 UTC, started by hand"],
      ["What", "Added 95 items, changed 12 and removed 0."],
      ["Pipeline", "Subscribers"],
    ]);
    const at = (needle: string): number => {
      const i = html.indexOf(needle);
      expect(i, needle).toBeGreaterThan(-1);
      return i;
    };
    const order = [at('<dl class="govuk-summary-list studio-run-summary">'), at('<section class="studio-run-undo" id="undo"'), at('<section class="studio-run-held"'), at('<details class="govuk-details studio-run-technical"')];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // v9's warning, in a red-ruled inset, its first sentence the strong one; then Why, then the red button.
    const undo = (/<section class="studio-run-undo"[\s\S]*?<\/section>/.exec(html)?.[0] ?? "").replace(/&#39;/g, "'");
    expect(undo).toMatch(/<div class="govuk-inset-text studio-run-warning"><strong>This takes the run's 40 items and 55 links out of the dataset\.<\/strong> Cases that use them will show them as removed\. The run stays in this list as Undone, and the analysts' submitted data shows it as reverted\. It can't itself be undone: load again instead\.<\/div>/);
    expect(undo.indexOf("studio-run-warning")).toBeLessThan(undo.indexOf('for="undo-reason"'));
    expect(undo.indexOf('for="undo-reason"')).toBeLessThan(undo.indexOf("govuk-button--warning"));
    // The fold: Technical details, closed, holding the reference, Ran as and the raw result.
    const fold = foldOf(html);
    expect(fold).not.toMatch(/<details[^>]*\bopen\b/);
    expect(textOf(fold)).toContain("Technical details");
    for (const part of ["Reference", "u3", "Ran as", "analyst-1", "Result", "Succeeded: 120 rows read"]) expect(textOf(fold), part).toContain(part);
  });

  it("RL13 (INT's red note on 088): the One run leaf's page title is its words, not the h1's maker; the h1 is the run", async () => {
    const html = (await (await make()).get(`${PAGE}&view=run&pipeline=r2&run=u3`)).text;
    expect(/<title>([\s\S]*?)<\/title>/.exec(html)?.[1]?.trim()).toMatch(/^Load data · One run, and undoing it\b/);
    expect(h1sOf(html)).toEqual(["Run 3: Subscribers"]);
  });

  it("RL12: no account id outside Technical details, for a run that stands or one undone (who ran it, who undid it)", async () => {
    const undone = { ...RUNS, r2: [{ ...(RUNS["r2"] as RunRow[])[0]!, undone_by: "acct-undoer-77", undone_at: "2026-11-19T09:00:00Z", undo_reason: "Loaded twice" }, ...(RUNS["r2"] as RunRow[]).slice(1)] };
    for (const w of [await make({ rights: [...ALL_RIGHTS, "revert_loads"] }), await make({ rights: [...ALL_RIGHTS, "revert_loads"], runs: undone })]) {
      const html = (await w.get(one("r2", "u3"))).text;
      const open = textOf(html.replace(foldOf(html), ""));
      for (const id of ["analyst-1", "acct-undoer-77"]) expect(open, id).not.toMatch(new RegExp(`\\b${id}\\b`));
      expect(textOf(foldOf(html))).toContain("analyst-1");
    }
  });
});

describe("the Runs list at 1024 (the adviser's note of 13 December 2026, uxf 007)", () => {
  const LONG = "01M9QYQER16597CRDVM08RWEF4";
  const longWorld = (): Promise<World> => make({ runs: { r2: [run({ run_id: LONG, started_at: "2026-11-18T07:00:00Z", outcome: "succeeded", rows_read: 120, nodes_created: 40, load_id: "load-8" })] } });

  it("RS1: a long run id is not in the list (a run is named by its pipeline and time, sol2 007); it is on the run's own page", async () => {
    const w = await longWorld();
    const list = listOfHtml((await w.get(PAGE)).text);
    expect(textOf(list)).not.toContain(LONG.slice(0, 12));
    expect(list).toContain("Wed 18 Nov, 07:00 UTC");
    const one = await w.get(`${PAGE}&pipeline=r2&run=${LONG}`);
    expect(one.status).toBe(200);
    expect(one.text).toContain(LONG);
  });

  it("RS3 (hand-off 041, p53; sol2 011): no fixed width holds Pipeline or When, so the table fits its frame at 1024 (RF1 measures it); the Result badge is never wrapped", () => {
    // Integrator, trial 95: 041's min-widths (12rem, 11rem) made the table 843px in a 716px frame at 1024 (trial 94's RF1); sol2 011 lets the
    // other columns give way instead.
    const css = readFileSync(new URL("../../../../packages/themes/govuk/plain.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const widths = (text: string): string[] => [...text.matchAll(/\.studio-runs-list (?:td|th):nth-child\((\d)\)\s*\{[^}]*min-width:\s*(\d+)rem/g)].map((m) => `${m[1]}:${m[2]}`);
    expect(widths(css)).toEqual([]);
    expect(widths(css + "\n.studio-runs-list td:nth-child(2) { min-width: 12rem; }")).toEqual(["2:12"]);
    expect(css).toMatch(/\.studio-runs-list \.govuk-tag\s*\{[^}]*white-space:\s*nowrap/);
  });

  it("RS2: the list sits in the list frame, so a table too wide for its column scrolls in the frame and nothing is cut off", async () => {
    const res = await (await longWorld()).get(PAGE);
    expect(/<div class="app-list-table"[^>]*>\s*<table class="govuk-table studio-runs-list"/.test(res.text)).toBe(true);
  });
});
