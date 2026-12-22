/**
 * The Runs and schedules leaves each say their own name as the frame's one h1 (sol2 011; the owner's prototype names each leaf, and trial 92
 * found Run now and schedules still headed "Deploy"). The h1 is the leaf's text in the menu (`server/views/loadDataNav.ts`).
 *
 * Which test fails if the invariant is broken (rule 12): a leaf whose page heads itself with another page's name -> RH1.
 * Synthetic throughout (rule 9).
 */
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const PIPELINES = [{ recipe_id: "r2", version: 2, status: "published", label: "Subscribers", dataset_id: DATASET, schedule_cron: "0 6 * * *", schedule_watch: null, schedule_paused: false }];
const RUNS = { r2: [{ run_id: "u1", trigger: "schedule", slot: null, started_at: "2026-11-18T06:00:00Z", finished_at: null, outcome: "succeeded", run_as: "analyst-1", withheld: false, rows_read: 1, nodes_created: 1, nodes_referenced: 0, edges_created: 0, rows_rejected: 0, rows_held: 0, load_id: null, failure: null, file: null, metering: null }] };

const LEAVES: [string, string][] = [
  ["Runs", `/studio/runs?dataset=${DATASET}`],
  // 088 (D-314; v9 screen 25): this leaf opens on the latest run, and is headed by that run (u1 has no number: its pipeline and time).
  ["Subscribers, Wed 18 Nov, 06:00 UTC", `/studio/runs?dataset=${DATASET}&view=run`],
  ["Run now and schedules", `/studio/publish?dataset=${DATASET}&pipeline=r2`],
  ["Releases", `/studio/releases?dataset=${DATASET}`],
  ["Publish and export", `/studio/publish-export?dataset=${DATASET}`],
];

const open: World[] = [];
afterEach(async () => {
  while (open.pop()?.stop() !== undefined) {
    /* each world stopped */
  }
});

describe("the Runs and schedules leaves' headings (sol2 011)", () => {
  it.each(LEAVES)("RH1: %s is the page's one h1 (a leaf's own name; One run's leaf, the run it opens on)", async (name, path) => {
    const w = await world(person({ pipelines: PIPELINES, runs: RUNS, rights: [...ALL_RIGHTS, "verify_pipelines"] }), [], { tree: "govuk" });
    open.push(w);
    const res = await w.get(path);
    expect(res.status).toBe(200);
    expect([...res.text.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => textOf(m[1] ?? ""))).toEqual([name]);
  });
});
