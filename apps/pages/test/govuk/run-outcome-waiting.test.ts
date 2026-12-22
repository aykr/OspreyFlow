/**
 * A run that waits for its size (ADR-140 Amendment 31, 0.7.6 item 8.13; INT-014's red, hand-off 010): the ledger's outcome
 * `waiting`, read and said wherever a run's outcome is, never dropped as unreadable.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the outcome missing from the shared words (tsc, and here)                                     -> W1
 *  - Load data's Runs reading a waiting run as one it cannot read, or not saying it needs a person -> W2
 *  - Admin › Operations' list refusing the whole list for one waiting run                          -> W3
 */
import { describe, expect, it } from "vitest";
import { RUN_OUTCOME_WORDS, runInWords as sharedRunInWords } from "../../../../packages/glass-shared/src/admin/operationsWords";
import { runsView } from "../../server/views/adminOperationsWords";
import { readRun, runInWords } from "../../server/views/runsWords";

const WORDS =
  "This run would change more rows than the dataset's load rules allow one run (500), so it stopped before anything was saved.";
const waiting = {
  run_id: "w1",
  trigger: "schedule",
  started_at: "2026-12-18T06:00:00Z",
  finished_at: "2026-12-18T06:00:05Z",
  outcome: "waiting",
  run_as: "eng-1",
  failure: WORDS,
};

describe("a run waiting for its size", () => {
  it("W1: has its own words", () => {
    expect(RUN_OUTCOME_WORDS.waiting).toBe("Waiting: past its change limit, so nothing was saved");
    expect(sharedRunInWords(waiting as never)).toContain("Waiting: past its change limit");
  });

  it("W2: is read on Load data's Runs, and said with its reason", () => {
    const run = readRun(waiting);
    expect(run).toBeDefined();
    expect(runInWords(run!)).toBe(`Waiting: past its change limit, so nothing was saved: ${WORDS}`);
  });

  it("W3: is listed in Admin › Operations", () => {
    const view = runsView([waiting]);
    expect(view).toBeDefined();
    expect(view!.rows[0]![2]).toContain("Waiting: past its change limit");
  });
});
