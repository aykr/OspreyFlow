/**
 * 0.7.6 item 8.23p (hand-off 022 item 5; p54 obs 1 and 3: "held rows belong inside One run, and undoing it"): a run's page shows the rows
 * it held, to everyone who may read the dataset's held rows, from 8.23's read of that run (`GET /v1/datasets/{d}/runs/{run}/held-rows`),
 * never the load's id. What each reader may see (opus):
 *  - only the rows the Conduit answered, which its store filtered by marking and unit; that it left some out is one sentence, never a
 *    count                                                                                                           -> RH1, RH2
 *  - a reader without `read_held_rows` is told which right, and the read is never asked                                -> RH3
 *  - a refusal, a failure or an answer that is not the route's is one sentence, nothing of the route's words drawn      -> RH4
 *  - a run that held nothing asks nothing                                                                              -> RH5
 * Synthetic throughout (rule 9). The fake Conduit refuses the route as the real one does.
 */
import { afterEach, describe, expect, it } from "vitest";

import type { RunRow } from "../../server/views/runsWords.js";
import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const run = (over: Partial<RunRow> & Pick<RunRow, "run_id" | "started_at" | "outcome">): RunRow => ({
  trigger: "schedule", slot: null, finished_at: null, run_as: "analyst-1", withheld: false, rows_read: null, nodes_created: null, nodes_referenced: null,
  edges_created: null, rows_rejected: null, rows_held: null, load_id: null, failure: null, file: null, metering: null, ...over,
});
const PIPELINES = [{ recipe_id: "r2", version: 2, status: "published", label: "Subscribers", dataset_id: DATASET, schedule_cron: "0 6 * * *", schedule_watch: null, schedule_paused: false }];
const RUNS = {
  r2: [
    run({ run_id: "u3", run_number: 3, started_at: "2026-11-18T07:00:00Z", outcome: "succeeded", rows_read: 120, nodes_created: 40, edges_created: 55, rows_held: 2, load_id: "load-9" }),
    run({ run_id: "u1", run_number: 1, started_at: "2026-11-17T06:00:00Z", outcome: "succeeded", rows_read: 80, nodes_created: 10, edges_created: 9, rows_held: 0, load_id: "load-8" }),
  ],
};
const handling = { classification: "OFFICIAL", handling_code: "P", originator: "unit-1", owning_unit: "unit-1" };
const ROWS = [
  { id: "h1", recipe_id: "r2", recipe_version: 2, file: "subscribers_18.csv", row_index: 4, row: { msisdn: "07700900123", town: "Harbour" }, rule_id: "rule-a", reason: "a check could not judge it before the load", handling, status: "held", held_at: "2026-11-18T07:01:00Z" },
  { id: "h2", recipe_id: "r2", recipe_version: 2, file: "subscribers_18.csv", row_index: 9, row: { msisdn: "07700900456", town: "Quay" }, rule_id: "rule-a", reason: "a check could not judge it before the load", handling, status: "released", held_at: "2026-11-18T07:01:00Z", decided_by: "engineer-2", decided_at: "2026-11-18T09:00:00Z" },
];
const READ_ONLY = [...ALL_RIGHTS.filter((r) => r !== "revert_loads" && r !== "decide_held_rows"), "read_held_rows"];

const open: World[] = [];
async function make(over: Parameters<typeof person>[0] = {}): Promise<World> {
  const w = await world(person({ pipelines: PIPELINES, runs: RUNS, rights: READ_ONLY, ...over }), [], { tree: "govuk" });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const ONE = (runId: string): string => `/studio/runs?dataset=${DATASET}&pipeline=r2&run=${runId}`;
const heldOf = (html: string): string => textOf(/<section class="studio-run-held"[\s\S]*?<\/section>/.exec(html)?.[0] ?? "").replace(/\s+/g, " ");
const heldCalls = (w: World) => w.conduit.calls.filter((c) => /\/runs\/[^/]+\/held-rows$/.test(c.path));

describe("A run's held rows, inside the run (0.7.6 item 8.23p; Scenario RH)", () => {
  it("RH1: a reader of held rows, without Revert loads, sees the rows the run held, each with its file, why and what became of it", async () => {
    const w = await make({ runHeldRows: { u3: { rows: ROWS, withheld: false } } });
    const res = await w.get(ONE("u3"));
    expect(res.status).toBe(200);
    const held = heldOf(res.text);
    for (const part of [
      "Rows this run held", "Row 5: msisdn 07700900123 · town Harbour", "subscribers_18.csv", "a check could not judge it before the load",
      "Waiting for a decision", "Row 10: msisdn 07700900456 · town Quay", "Released and loaded",
    ]) expect(held, part).toContain(part);
    // Asked once, of this run, by its run id: never by the load's id, which is a Revert loads holder's alone.
    expect(heldCalls(w).map((c) => c.path)).toEqual([`/v1/datasets/${DATASET}/runs/u3/held-rows`]);
    expect(res.text).not.toContain("load-9");
    expect(held).not.toMatch(/withheld|not listed/i);
  });

  it("RH2: rows the Conduit left out are said in one sentence, never counted; a run whose every row is left out says only that", async () => {
    const some = await make({ runHeldRows: { u3: { rows: [ROWS[0]], withheld: true } } });
    const said = heldOf((await some.get(ONE("u3"))).text);
    expect(said).toContain("This run held other rows that are marked above your clearance or restricted to another unit, so they are not listed.");
    expect(said).not.toMatch(/\b1 (more|other)|\b2 rows/);
    const none = await make({ runHeldRows: { u3: { rows: [], withheld: true } } });
    const only = heldOf((await none.get(ONE("u3"))).text);
    expect(only).toContain("This run held rows that are marked above your clearance or restricted to another unit, so they are not listed.");
    expect(only).not.toContain("Row ");
  });

  it("RH3: without the right to read held rows, the page says which right and never asks", async () => {
    const w = await make({ rights: ALL_RIGHTS.filter((r) => r !== "read_held_rows" && r !== "revert_loads") });
    const held = heldOf((await w.get(ONE("u3"))).text);
    expect(held).toContain("Rows this run held");
    expect(held).toMatch(/Read held rows/);
    expect(held).not.toContain("Row 5");
    expect(heldCalls(w)).toEqual([]);
  });

  it("RH4: a refusal or a failure of the read is one sentence, and nothing of the route's words or rows is drawn", async () => {
    const failing = await make({ runHeldRows: { u3: { rows: ROWS, withheld: false } } });
    failing.conduit.failing.add("/runs/u3/held-rows");
    const said = heldOf((await failing.get(ONE("u3"))).text);
    expect(said).toContain("The rows this run held could not be read just now. Try again in a few minutes.");
    expect(said).not.toContain("Row 5");
    // The rest of the run's page is still drawn.
    // 088 (D-314): its h1 is the run, "Run 3: Subscribers".
    expect(textOf((await failing.get(ONE("u3"))).text)).toContain("Run 3: Subscribers");
  });

  it("RH5: a run that held no rows asks nothing and draws no held rows section", async () => {
    const w = await make();
    const res = await w.get(ONE("u1"));
    expect(res.status).toBe(200);
    expect(res.text).not.toContain('class="studio-run-held"');
    expect(heldCalls(w)).toEqual([]);
  });
});
