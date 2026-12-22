/**
 * What the dataset map's v9.1 walks share (hand-off 080; the owner's D-263): a data engineer (every Load data right, the persona v9.1
 * assumes) on a synthetic dataset with files, a database table and a cloud folder, four pipelines and a stored order of three stages.
 * Used by `keyboard/studio-dataset-map-v91.spec.ts` (scripts on) and `scripts-off/studio-dataset-map-v91.spec.ts`.
 */
import type { Page } from "@playwright/test";

import type { FakeConduit, Person } from "../support/fakeConduit.js";
import { ALL_RIGHTS, DATASET, caseRow } from "../support/studioWorld.js";
import { openStudio } from "./studioServer.js";

export const V91_PATH = `/studio/dataset-map?dataset=${DATASET}`;

const node = (id: string, kind: string, file?: string) => ({ id, kind, label: id, config: file ? { source_location: file } : {} });
const item = (ref: string, type: string, pole: string) => ({ ref, type, pole_class: pole, match_on: null, on_match: "create", properties: {} });
const recipe = (id: string, label: string, status: string, files: string[], entities: unknown[], edges: unknown[]): Record<string, unknown> => ({
  recipe_id: id,
  version: 2,
  status,
  label,
  dataset_id: DATASET,
  owning_unit: "unit-1",
  created_by: "analyst-1",
  created_at: "2026-11-20T10:00:00Z",
  source_location: files[0],
  pipeline: { nodes: [...files.map((f, i) => node(`s${i}`, "source", f)), node("map", "map"), node("load", "load")], edges: [] },
  row_template: { entities, edges },
});

/** A data engineer: every Load data right (the rights v9.1's page assumes). */
export const V91_PERSON: Partial<Person> = {
  rights: ALL_RIGHTS,
  roles: ["data_engineer"],
  cases: [caseRow({ domains: [] })],
  proposals: [],
  sources: [
    { id: "src-plan", dataset_id: DATASET, name: "Establishment plan", location: "pid_establishment_plan.csv", connector_profile: "generic-csv", handling: { classification: "OFFICIAL" }, column_count: 5 },
    { id: "src-cams", dataset_id: DATASET, name: "Cameras", location: "pid_anpr_cameras.csv", connector_profile: "generic-csv", handling: { classification: "OFFICIAL" }, column_count: 4 },
    { id: "src-nomis", dataset_id: DATASET, name: "NOMIS extract", location: "nomis_people", connector_profile: "generic-csv", handling: { classification: "OFFICIAL" }, read: { kind: "sql", table: "nomis.people", columns: [] }, column_count: 9 },
    { id: "src-reads", dataset_id: DATASET, name: "Number-plate reads", location: "anpr_reads", connector_profile: "generic-csv", handling: { classification: "OFFICIAL" }, read: { kind: "s3", folder: "anpr/", format: "csv" } },
  ],
  runs: { "r-plan": [{ run_id: "x1", started_at: "2026-12-20T01:17:00Z", outcome: "succeeded" }], "r-cams": [{ run_id: "x2", started_at: "2026-12-20T01:17:00Z", outcome: "succeeded" }], "r-people": [{ run_id: "x3", started_at: "2026-12-20T01:18:00Z", outcome: "succeeded" }] },
  pipelines: [
    recipe("r-plan", "Establishment plan", "published", ["pid_establishment_plan.csv"], [item("l", "Location", "location"), item("e", "Establishment", "location")], []),
    recipe("r-cams", "Cameras", "published", ["pid_anpr_cameras.csv"], [item("c", "Camera", "object"), item("l", "Location", "location")], []),
    recipe("r-people", "Prisoners (NOMIS)", "published", ["nomis_people"], [item("p", "Person", "person"), item("v", "Vehicle", "object")], []),
    recipe("r-reads", "Number-plate reads", "draft", ["anpr_reads"], [item("v", "Vehicle", "object"), item("c", "Camera", "object")], [{ type: "SEEN_AT", from: "v", to: "c", properties: {} }]),
  ],
};

/** Stage 1: Cameras, Establishment plan; stage 2: Prisoners (NOMIS); stage 3: Number-plate reads (after Cameras and Prisoners). */
export function storeTheOrder(conduit: FakeConduit): void {
  conduit.orders.set(DATASET, { version: 1, saved_by: "analyst-1", saved_at: "2026-12-20T09:00:00Z", runs_after: { "r-people": ["r-plan"], "r-reads": ["r-cams", "r-people"] } });
}

export async function openV91(page: Page, base: string, conduit: FakeConduit, path = V91_PATH): Promise<void> {
  storeTheOrder(conduit);
  await openStudio(page, base, path);
}

/** The pipelines' keys in the map's middle column, in the order drawn. */
export async function middleKeys(page: Page): Promise<string[]> {
  return page.locator('[data-col="pipelines"] [data-key^="pipeline:"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-key") ?? ""));
}
