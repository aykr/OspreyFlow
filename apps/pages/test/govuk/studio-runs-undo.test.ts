/**
 * Undo this run, a button on one run's page (0.7.6 item 8.14p; ADR-127 Amendment 50; the prototype's "One run, and undoing it";
 * scenario RL, rows RL10 to RL15). The route (`POST /v1/datasets/{d}/runs/{run}/undo`, under `revert_loads`) decides who may; the
 * page draws the button only where it would be allowed, sends only a run of the list the person reads now, and says what came back in
 * its own words (the revert's reasons, which are words with no count and no id, listed as they are).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the button not drawn for a holder of Revert loads on a run that stands, or drawn for anyone else, an undone run, a run with no
 *    load, or a run whose counts were withheld                                                                  -> RL10
 *  - the button not posting the undo route, or the page not saying it was done; the run not shown as Undone after   -> RL11
 *  - a forged, another dataset's, a failed or an undone run sent to the Conduit                                      -> RL12
 *  - a refusal of the route drawn in its own words, or not said at all                                               -> RL13
 *  - the revert's reasons not listed, or nothing said of them                                                        -> RL14
 *  - a post without the anti-forgery token carried out                                                               -> RL15
 * Synthetic throughout (rule 9). The fake Conduit's undo route refuses in the real route's order.
 */
import { afterEach, describe, expect, it } from "vitest";

import type { RunRow } from "../../server/views/runsWords.js";
import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const run = (over: Partial<RunRow> & Pick<RunRow, "run_id" | "started_at" | "outcome">): RunRow => ({
  trigger: "schedule", slot: null, finished_at: null, run_as: "analyst-1", withheld: false, rows_read: null, nodes_created: null, nodes_referenced: null,
  edges_created: null, rows_rejected: null, rows_held: null, load_id: null, failure: null, file: null, metering: null, ...over,
});

const PIPELINES = [
  { recipe_id: "r2", version: 2, status: "published", label: "Subscribers", dataset_id: DATASET, schedule_cron: null },
  { recipe_id: "r3", version: 4, status: "published", label: "Cell moves", dataset_id: DATASET, schedule_cron: null },
  { recipe_id: "r-other", version: 1, status: "published", label: "Another dataset's", dataset_id: "second-ds" },
];
// Fresh for every test: an undo marks the fake's run, as the ledger does.
const runs = (): Record<string, RunRow[]> => ({
  r2: [
    run({ run_id: "u3", trigger: "manual", started_at: "2026-11-18T07:00:00Z", outcome: "succeeded", rows_read: 120, nodes_created: 40, edges_created: 55, load_id: "load-9" }),
    run({ run_id: "u2", started_at: "2026-11-18T06:00:00Z", outcome: "failed", failure: "the file was not there" }),
    run({ run_id: "u1", started_at: "2026-11-17T06:00:00Z", outcome: "succeeded", nodes_created: 10, edges_created: 9, load_id: "load-8", undone_by: "engineer-2", undone_at: "2026-11-17T09:30:00Z" }),
  ],
  r3: [run({ run_id: "m1", started_at: "2026-11-15T23:30:00Z", outcome: "succeeded", withheld: true, load_id: "load-7" })],
  "r-other": [run({ run_id: "o1", started_at: "2026-11-19T06:00:00Z", outcome: "succeeded", load_id: "load-other" })],
});
const HOLDER = [...ALL_RIGHTS, "revert_loads"];

const open: World[] = [];
async function make(over: Parameters<typeof person>[0] = {}): Promise<World> {
  const w = await world(person({ pipelines: PIPELINES, runs: runs(), rights: HOLDER, ...over }), [], { tree: "govuk" });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PAGE = `/studio/runs?dataset=${DATASET}`;
const one = (pipeline: string, runId: string): string => `${PAGE}&pipeline=${pipeline}&run=${runId}`;
const undoCalls = (w: World) => w.conduit.calls.filter((c) => /\/runs\/[^/]+\/undo$/.test(c.path));
const form = (html: string): string => /<form method="post" action="\/studio\/runs"[\s\S]*?<\/form>/.exec(html)?.[0] ?? "";
const BUTTON = '<button type="submit" class="govuk-button govuk-button--warning" data-module="govuk-button">Undo this run</button>';
const DONE = "The run was undone: what it loaded was taken out of the dataset, its held rows were discarded, and every open case was told.";

describe("Undo this run, a button (0.7.6 item 8.14p; Scenario RL)", () => {
  it("RL10: the button is drawn for a holder of Revert loads on a run that made a load and stands, and for no one and nothing else", async () => {
    const holder = await make();
    const html = (await holder.get(one("r2", "u3"))).text;
    expect(form(html)).toContain(BUTTON);
    for (const [name, value] of [["dataset", DATASET], ["pipeline", "r2"], ["run", "u3"]]) expect(form(html)).toContain(`<input type="hidden" name="${name}" value="${value}">`);
    expect(form(html)).toContain('<input type="hidden" name="_csrf" value="');
    // The operator's command stays, folded under the button, for operators.
    expect(textOf(html)).toContain("The operator's command, instead");
    expect(html.indexOf(BUTTON)).toBeLessThan(html.indexOf("--revert-load load-9"));
    // A run with no load, an undone run, a run whose counts were withheld: no button.
    expect(form((await holder.get(one("r2", "u2"))).text)).toBe("");
    const undone = (await holder.get(one("r2", "u1"))).text;
    expect(form(undone)).toBe("");
    expect(undone).not.toContain("--revert-load");
    expect(textOf(undone)).toContain("This run has been undone. It can't itself be undone: load again instead.");
    expect(textOf(undone)).toContain("Undone Tue 17 Nov, 09:30 UTC, by engineer-2");
    const withheld = (await holder.get(one("r3", "m1"))).text;
    expect(form(withheld)).toBe("");
    expect(textOf(withheld)).toContain("so it can be undone only by someone who may read all of them");
    // Without the right, or with rights unknown: no button, as no command.
    const without = await make({ rights: ALL_RIGHTS });
    expect(form((await without.get(one("r2", "u3"))).text)).toBe("");
    // The list tags an undone run as the prototype does.
    expect((await holder.get(PAGE)).text).toContain('<strong class="govuk-tag govuk-tag--grey">Undone</strong>');
    expect(undoCalls(holder)).toEqual([]);
  });

  it("RL11: the button posts the undo route once, as the person, then the run's page says it was done and shows the run as undone", async () => {
    const w = await make();
    const res = await w.post("/studio/runs", { dataset: DATASET, pipeline: "r2", run: "u3", view: "run", reason: "Loaded the wrong file." });
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(`/studio/runs?dataset=${DATASET}&view=run&pipeline=r2&run=u3&done=undone`);
    expect(undoCalls(w).map((c) => [c.method, c.path])).toEqual([["POST", `/v1/datasets/${DATASET}/runs/u3/undo`]]);
    const after = (await w.get(res.headers["location"] as string)).text;
    expect(textOf(after)).toContain(DONE);
    expect(after).toContain('class="govuk-notification-banner govuk-notification-banner--success"');
    expect(form(after)).toBe("");
    expect(textOf(after)).toContain("This run has been undone.");
  });

  it("RL12: only a run of the list the person reads now is sent: a forged, another dataset's, a failed or an undone run is not", async () => {
    const w = await make();
    const forged = await w.post("/studio/runs", { dataset: DATASET, pipeline: "r2", run: "../../admin" });
    expect(forged.status).toBe(404);
    const other = await w.post("/studio/runs", { dataset: DATASET, pipeline: "r-other", run: "o1" });
    expect(other.status).toBe(404);
    for (const runId of ["u2", "u1", "no-such-run"]) {
      const res = await w.post("/studio/runs", { dataset: DATASET, pipeline: "r2", run: runId });
      expect(res.status).toBe(303);
      expect(res.headers["location"]).toContain("problem=moved");
    }
    expect(undoCalls(w)).toEqual([]);
    expect(textOf((await w.get(`${one("r2", "u2")}&problem=moved`)).text)).toContain("That run is no longer in the list, or has already been undone, so nothing was undone.");
    // A problem the page does not know is drawn as nothing.
    expect((await w.get(`${one("r2", "u3")}&problem=%3Cscript%3E`)).text).not.toContain("govuk-error-summary");
  });

  it("RL13: each refusal of the route is said in the page's words, never the route's own", async () => {
    const cases: [number, unknown, string, string][] = [
      [409, { detail: { error: "undo_while_running", detail: "ROUTE WORDS" } }, "busy", "A run of this dataset is running, or another undo of it is under way."],
      [503, { detail: { error: "undo_incomplete", detail: "ROUTE WORDS" } }, "incomplete", "The undo stopped part way. Nothing it did is lost: undo the run again to complete it."],
      [409, { detail: { error: "composite_read_only", detail: "ROUTE WORDS" } }, "composite", "This dataset is a composite, which is read-only"],
      [500, { detail: "ROUTE WORDS" }, "notConfirmed", "The undo could not be confirmed."],
    ];
    for (const [status, json, key, words] of cases) {
      const w = await make({ undo: { u3: { status, json } } });
      const res = await w.post("/studio/runs", { dataset: DATASET, pipeline: "r2", run: "u3", reason: "Loaded the wrong file." });
      expect(res.status).toBe(303);
      expect(res.headers["location"]).toBe(`/studio/runs?dataset=${DATASET}&pipeline=r2&run=u3&problem=${key}`);
      const page = (await w.get(res.headers["location"] as string)).text;
      expect(textOf(page)).toContain(words);
      expect(page).not.toContain("ROUTE WORDS");
    }
    // The right's refusal (the fake's, as the real dependency answers) and the clearance's.
    const without = await make({ rights: ALL_RIGHTS });
    // A person without the right is never shown the button, but a form posted anyway is refused by the route and said so.
    const refused = await without.post("/studio/runs", { dataset: DATASET, pipeline: "r2", run: "u3", reason: "Loaded the wrong file." });
    expect(refused.headers["location"]).toContain("problem=right");
    expect(textOf((await without.get(refused.headers["location"] as string)).text)).toContain("You need the Revert loads right to undo a run.");
    const holder = await make();
    const above = await holder.post("/studio/runs", { dataset: DATASET, pipeline: "r3", run: "m1", reason: "Loaded the wrong file." });
    expect(above.headers["location"]).toContain("problem=clearance");
  });

  it("RL14: the revert's own refusal lists its reasons on the run's page, and nothing is undone", async () => {
    const reasons = ["it merged into links that were already in the dataset", "a later run merged into items it made; undo that run first"];
    const w = await make({ undo: { u3: { status: 409, json: { detail: { error: "undo_refused", problems: reasons } } } } });
    const res = await w.post("/studio/runs", { dataset: DATASET, pipeline: "r2", run: "u3", reason: "Loaded the wrong file." });
    expect(res.status).toBe(409);
    const text = textOf(res.text);
    expect(text).toContain("There is a problem This run can't be undone, because:");
    for (const r of reasons) expect(text).toContain(r);
    // The run's page as it stands: the button is still there to try again once the reason is dealt with.
    expect(form(res.text)).toContain(BUTTON);
  });

  // 077 (D-284; v9's "One run, and undoing it"): "Why are you undoing it?" above the red button, one textarea, its hint; the reason is
  // sent with the undo, kept on the run and said with who undid it; a missing or overlong one is said on the page and nothing is sent.
  it("RL16 (077): the undo asks why, above the red button, in v9's words", async () => {
    const w = await make();
    const f = form((await w.get(`${one("r2", "u3")}&view=run`)).text);
    expect(f).toMatch(/<label class="govuk-label govuk-label--s" for="undo-reason">\s*Why are you undoing it\?\s*<\/label>/);
    expect(f).toContain('<div id="undo-reason-hint" class="govuk-hint">Recorded in the audit and shown to the analysts.</div>');
    expect(f).toMatch(/<textarea class="govuk-textarea" id="undo-reason" name="reason" rows="3" aria-describedby="undo-reason-hint"><\/textarea>/);
    expect(f.indexOf('name="reason"')).toBeLessThan(f.indexOf(BUTTON));
  });

  it("RL17 (077): the reason is sent with the undo, and the undone run says it with who undid it and when", async () => {
    const w = await make();
    const res = await w.post("/studio/runs", { dataset: DATASET, pipeline: "r2", run: "u3", view: "run", reason: "Loaded the wrong week's file." });
    expect(res.status).toBe(303);
    const sent = undoCalls(w);
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0]?.body ?? "{}")).toEqual({ reason: "Loaded the wrong week's file." });
    const after = textOf((await w.get(res.headers["location"] as string)).text);
    expect(after).toMatch(/Undone .+, by [^:]+: Loaded the wrong week's file\./);
  });

  it("RL18 (077): no reason, or one longer than 500 characters, is said on the run's page with the box kept, and nothing is sent", async () => {
    const w = await make();
    for (const reason of ["", "   ", "x".repeat(501)]) {
      const res = await w.post("/studio/runs", { dataset: DATASET, pipeline: "r2", run: "u3", view: "run", reason });
      expect(res.status).toBe(422);
      expect(textOf(res.text)).toContain("Say why you are undoing this run, in 500 characters or fewer.");
      expect(res.text).toContain('<a href="#undo-reason">Say why you are undoing this run, in 500 characters or fewer.</a>');
      expect(res.text).toContain('class="govuk-textarea govuk-textarea--error" id="undo-reason"');
      if (reason.trim() !== "") expect(res.text).toContain(reason);
    }
    expect(undoCalls(w)).toEqual([]);
    // The route's own refusal of the reason is said in the same words.
    const routed = await make({ undo: { u3: { status: 422, json: { detail: { error: "undo_reason", detail: "ROUTE WORDS" } } } } });
    const res = await routed.post("/studio/runs", { dataset: DATASET, pipeline: "r2", run: "u3", view: "run", reason: "fine" });
    expect(res.status).toBe(422);
    expect(textOf(res.text)).toContain("Say why you are undoing this run, in 500 characters or fewer.");
    expect(res.text).not.toContain("ROUTE WORDS");
  });

  it("RL15: a post without the anti-forgery token is not carried out", async () => {
    const w = await make();
    const res = await w.post("/studio/runs", { dataset: DATASET, pipeline: "r2", run: "u3", reason: "Loaded the wrong file." }, false);
    expect(res.status).toBe(403);
    expect(undoCalls(w)).toEqual([]);
  });
});
