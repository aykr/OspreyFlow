/**
 * Let a stopped run carry on (0.7.7 W9; the owner's drawing "8. Let a stopped run carry on", `prototype_controls_077.html`), a control on
 * one run's page. The route (`POST /v1/datasets/{d}/runs/{run}/allow-size`, under `run_pipelines`) decides who may; the page draws the
 * control only where it would answer, sends only a run of the list the person reads now, and says each refusal in its own words.
 * Complete without a script: the confirmation is a page of its own (`allow=1`), not a panel a script opens.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the control not drawn for a holder of Run pipelines on a waiting run no one has allowed, or drawn for anyone else, a run that
 *    does not wait, one already allowed or one whose counts were withheld                                              -> RL21
 *  - the confirmation not asked before anything is sent; the post not reaching the route once, as the person; the page not
 *    saying what it did, and linking the new run                                                                      -> RL22
 *  - a forged, another dataset's or a not-waiting run sent to the Conduit                                             -> RL23
 *  - a refusal of the route drawn in its own words, or not said at all                                                -> RL24
 *  - a post without the anti-forgery token carried out                                                                -> RL25
 * Synthetic throughout (rule 9). The fake Conduit's route refuses in the real route's order.
 */
import { afterEach, describe, expect, it } from "vitest";

import type { RunRow } from "../../server/views/runsWords.js";
import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const WAITING_WORDS = "This run would change more rows than the dataset's load rules allow one run (500), so it stopped before anything was saved. Someone who may run pipelines can start it again from its Runs, allowing its size, once.";
const run = (over: Partial<RunRow> & Pick<RunRow, "run_id" | "started_at" | "outcome">): RunRow => ({
  trigger: "manual", slot: null, finished_at: null, run_as: "analyst-1", withheld: false, rows_read: null, nodes_created: null, nodes_referenced: null,
  edges_created: null, rows_rejected: null, rows_held: null, load_id: null, failure: null, file: null, metering: null, ...over,
});

const PIPELINES = [
  { recipe_id: "r2", version: 2, status: "published", label: "Visit bookings", dataset_id: DATASET, schedule_cron: null },
  { recipe_id: "r-other", version: 1, status: "published", label: "Another dataset's", dataset_id: "second-ds" },
];
const runs = (): Record<string, RunRow[]> => ({
  r2: [
    run({ run_id: "w1", started_at: "2026-12-21T07:00:00Z", outcome: "waiting", failure: WAITING_WORDS, run_number: 461 }),
    run({ run_id: "w2", started_at: "2026-12-21T06:00:00Z", outcome: "waiting", failure: WAITING_WORDS, run_number: 460, size_allowed_by: "engineer-2", size_allowed_at: "2026-12-21T09:00:00Z" }),
    run({ run_id: "w3", started_at: "2026-12-21T05:00:00Z", outcome: "waiting", failure: WAITING_WORDS, run_number: 459, withheld: true }),
    run({ run_id: "s1", started_at: "2026-12-21T04:00:00Z", outcome: "succeeded", rows_read: 12, nodes_created: 4, edges_created: 3, load_id: "load-1", run_number: 458 }),
  ],
  "r-other": [run({ run_id: "o1", started_at: "2026-12-21T06:00:00Z", outcome: "waiting", failure: WAITING_WORDS })],
});
const HOLDER = [...ALL_RIGHTS, "run_pipelines"];
const WITHOUT = ALL_RIGHTS.filter((r) => r !== "run_pipelines");

const open: World[] = [];
async function make(over: Parameters<typeof person>[0] = {}): Promise<World> {
  const w = await world(person({ id: "engineer-1", pipelines: PIPELINES, runs: runs(), rights: HOLDER, ...over }), [], { tree: "govuk" });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PAGE = `/studio/runs?dataset=${DATASET}`;
const one = (pipeline: string, runId: string): string => `${PAGE}&pipeline=${pipeline}&run=${runId}`;
const calls = (w: World) => w.conduit.calls.filter((c) => /\/runs\/[^/]+\/allow-size$/.test(c.path));
const form = (html: string): string => /<form method="post" action="\/studio\/runs"[^>]*>(?:(?!<\/form>)[\s\S])*name="do" value="allow-size"[\s\S]*?<\/form>/.exec(html)?.[0] ?? "";
const START = "Allow its size and run it again";
const GO = "Allow it and run";

describe("Let a stopped run carry on (0.7.7 W9; Scenario RL)", () => {
  it("RL21: the control is drawn for a holder of Run pipelines on a waiting run no one has allowed, and for no one and nothing else", async () => {
    const holder = await make();
    const html = (await holder.get(one("r2", "w1"))).text;
    const text = textOf(html);
    expect(text).toContain("Waiting for someone to allow its size");
    expect(text).toContain("This run would change more rows than the dataset's load rules allow one run (500), so it stopped before anything was saved.");
    // The button is a link to the question, which works with scripts off and from the keyboard.
    expect(html).toMatch(/<a href="[^"]*allow=1[^"]*#allow-size" role="button" draggable="false" class="govuk-button" data-module="govuk-button">Allow its size and run it again<\/a>/);
    expect(text).toContain("Change the load rules instead");
    expect(html).toContain(`href="/studio/load-rules?dataset=${DATASET}&amp;pipeline=r2"`);
    expect(form(html)).toBe("");
    // Not a run that waits no more, one already allowed, one with its counts withheld, one that succeeded.
    const allowed = (await holder.get(one("r2", "w2"))).text;
    expect(textOf(allowed)).toContain("Its size was allowed by engineer-2, ");
    expect(allowed).not.toContain(START);
    const withheld = (await holder.get(one("r2", "w3"))).text;
    expect(withheld).not.toContain(START);
    expect(textOf(withheld)).toContain("so it can be started again only by someone who may read all of them");
    const done = (await holder.get(one("r2", "s1"))).text;
    expect(done).not.toContain(START);
    expect(textOf(done)).not.toContain("Waiting for someone to allow its size");
    // Without the right the runs are not read at all (the route that lists them asks it too): no run page, no control, nothing sent.
    const without = await make({ rights: WITHOUT });
    const none = (await without.get(one("r2", "w1"))).text;
    expect(none).not.toContain(START);
    expect(none).not.toContain(GO);
    expect(calls(without)).toEqual([]);
    expect(calls(holder)).toEqual([]);
  });

  it("RL22: the button asks first; the confirmation posts the route once, as the person; the page says it and links the new run", async () => {
    const w = await make();
    const asked = (await w.get(`${one("r2", "w1")}&allow=1`)).text;
    expect(textOf(asked)).toContain("Run it again, allowing its size this once?");
    expect(textOf(asked)).toContain("It reads the same file again and starts as a new run, in your name. The limit stays at 500 for every other run. You can undo the new run from its page.");
    const f = form(asked);
    expect(f).toContain(`>${GO}</button>`);
    expect(f).toContain('<input type="hidden" name="_csrf" value="');
    for (const [name, value] of [["dataset", DATASET], ["pipeline", "r2"], ["run", "w1"]]) expect(f).toContain(`<input type="hidden" name="${name}" value="${value}">`);
    expect(textOf(asked)).toContain("Cancel");
    expect(calls(w)).toEqual([]);
    const res = await w.post("/studio/runs", { do: "allow-size", dataset: DATASET, pipeline: "r2", run: "w1" });
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(`/studio/runs?dataset=${DATASET}&pipeline=r2&run=w1&done=allowed&again=w1-again`);
    expect(calls(w).map((c) => [c.method, c.path])).toEqual([["POST", `/v1/datasets/${DATASET}/runs/w1/allow-size`]]);
    const after = (await w.get(res.headers["location"] as string)).text;
    expect(textOf(after)).toContain("Its size was allowed by you");
    expect(textOf(after)).toContain("Started again as run 462");
    expect(after).toContain(`href="/studio/runs?dataset=${DATASET}&amp;pipeline=r2&amp;run=w1-again"`);
    expect(after).not.toContain(START);
    // A second ask is the route's: said, not sent twice by the page.
    const twice = await w.post("/studio/runs", { do: "allow-size", dataset: DATASET, pipeline: "r2", run: "w1" });
    expect(twice.headers["location"]).toContain("problem=sizeMoved");
  });

  it("RL23: only a run of the list the person reads now, that waits, is sent: a forged, another dataset's, a succeeded or an allowed run is not", async () => {
    const w = await make();
    expect((await w.post("/studio/runs", { do: "allow-size", dataset: DATASET, pipeline: "r2", run: "../../admin" })).status).toBe(404);
    expect((await w.post("/studio/runs", { do: "allow-size", dataset: DATASET, pipeline: "r-other", run: "o1" })).status).toBe(404);
    for (const runId of ["s1", "w2", "no-such-run"]) {
      const res = await w.post("/studio/runs", { do: "allow-size", dataset: DATASET, pipeline: "r2", run: runId });
      expect(res.status).toBe(303);
      expect(res.headers["location"]).toContain("problem=sizeMoved");
    }
    expect(calls(w)).toEqual([]);
    expect(textOf((await w.get(`${one("r2", "s1")}&problem=sizeMoved`)).text)).toContain("That run is not waiting for its size any more, or is no longer in the list, so nothing was started.");
    // The question is asked only where the control would be drawn.
    expect((await w.get(`${one("r2", "s1")}&allow=1`)).text).not.toContain(GO);
  });

  it("RL24: each refusal of the route is said in the page's words, never the route's own", async () => {
    const changed = { status: 409, json: { detail: { error: "pipeline_changed_since", detail: "ROUTE WORDS" } } };
    const cases: [Parameters<typeof person>[0], string, string][] = [
      [{ allowSize: { w1: changed } }, "sizeChanged", "The pipeline has changed since this run stopped, or is no longer published, or its source is above your clearance. Run it again from its pipeline."],
      [{ allowSize: { w1: { status: 409, json: { detail: { error: "run_not_waiting", detail: "ROUTE WORDS" } } } } }, "sizeMoved", "That run is not waiting for its size any more"],
      [{ allowSize: { w1: { status: 403, json: { detail: { error: "allow_size_needs_clearance", detail: "ROUTE WORDS" } } } } }, "sizeClearance", "so it can be started again only by someone who may read all of them"],
      [{ allowSize: { w1: { status: 404, json: { detail: "not_found" } } } }, "sizeMoved", "That run is not waiting for its size any more"],
      [{ datasetKind: "composite" }, "sizeComposite", "This dataset is a composite or a drawn dataset, which is not loaded: a run can't be started again here."],
      [{ datasetKind: "drawn" }, "sizeComposite", "This dataset is a composite or a drawn dataset, which is not loaded: a run can't be started again here."],
      [{ allowSize: { w1: { status: 500, json: { detail: "ROUTE WORDS" } } } }, "sizeNotConfirmed", "Starting the run again could not be confirmed."],
    ];
    for (const [over, key, words] of cases) {
      const w = await make(over);
      const res = await w.post("/studio/runs", { do: "allow-size", dataset: DATASET, pipeline: "r2", run: "w1" });
      expect(res.status).toBe(303);
      expect(res.headers["location"]).toBe(`/studio/runs?dataset=${DATASET}&pipeline=r2&run=w1&problem=${key}`);
      const page = (await w.get(res.headers["location"] as string)).text;
      expect(textOf(page)).toContain(words);
      expect(page).not.toContain("ROUTE WORDS");
      expect(page).toContain('class="govuk-error-summary"');
    }
    // The route's own refusal of the right (it was taken away after the page was drawn) is said in the same way.
    const right = await make({ allowSize: { w1: { status: 403, json: { detail: { error: "right_required", right: "run_pipelines" } } } } });
    const refused = await right.post("/studio/runs", { do: "allow-size", dataset: DATASET, pipeline: "r2", run: "w1" });
    expect(refused.headers["location"]).toContain("problem=sizeRight");
    expect(textOf((await right.get(refused.headers["location"] as string)).text)).toContain("You need the Run pipelines right to allow a run's size.");
    // A person without the right, who posts a form anyway, reads no runs, so nothing is sent.
    const without = await make({ rights: WITHOUT });
    const forged = await without.post("/studio/runs", { do: "allow-size", dataset: DATASET, pipeline: "r2", run: "w1" });
    expect(forged.headers["location"]).toContain("problem=sizeMoved");
    expect(calls(without)).toEqual([]);
    // A problem the page does not know is drawn as nothing.
    const w = await make();
    expect((await w.get(`${one("r2", "w1")}&problem=%3Cscript%3E`)).text).not.toContain("govuk-error-summary");
  });

  it("RL25: a post without the anti-forgery token is not carried out", async () => {
    const w = await make();
    const res = await w.post("/studio/runs", { do: "allow-size", dataset: DATASET, pipeline: "r2", run: "w1" }, false);
    expect(res.status).toBe(403);
    expect(calls(w)).toEqual([]);
  });
});
