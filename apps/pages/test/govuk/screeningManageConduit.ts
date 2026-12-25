/**
 * The fake Conduit's answer to managing the screening lists (slice IS5c2; scenario SL, rows SL13 to SL25), as `services/api/app.py`
 * answers them:
 *
 *   POST /v1/screening-lists                                         `add_screening_list` (D1's kept routes)
 *   POST /v1/screening-lists/{id}/refresh                            `refresh_screening_list_kept`
 *   PUT  /v1/screening-lists/{id}/schedule                           `set_screening_list_schedule_kept`
 *   (A Rules list's id, `screening:<name>`, and an id nothing holds are one 404: ADR-133 Amendment 15.)
 *   GET  /v1/datasets/{d}/reference-lists/offered                    `offered_reference_lists`
 *   POST /v1/datasets/{d}/reference-lists/{list_id}/import           `import_dataset_own_list`
 *
 * It refuses as the real routes do, in their order (rule 15):
 *
 *  1. the right: `load_screening_lists` for the deployment's three, `edit_pipelines` for the offered lists, `add_ingest_files` for an
 *     own list's rows: 403 `{"detail": {"error": "right_required", "right": …}}`;
 *  2. for the own rows, `NoLoadingAComposite` (the gate, then a composite or drawn dataset), then the dataset's gate and the Source
 *     author role; for the offered lists, the dataset's gate;
 *  3. the body, each `extra="forbid"` as its model is: `DeploymentListInput` (`name` of the list-name pattern, a known `template`,
 *     `location` of 1 to 400 characters, `mapping` for the blank template only, and `dataset` and `use` allowed by the model but never
 *     sent by React), `ListScheduleInput` (`schedule`, or left out), `DatasetOwnListImportInput` (`location`, `name`, `key_column`),
 *     FastAPI's own 422 with a list;
 *  4. the handler: a location outside the ingest folder is 422 `list_refused`, in words that do not say whether anything is there; a
 *     weekly schedule with no day, or a daily one with a day, is 422 `schedule_refused` (`check_list_schedule`'s words), checked before
 *     the list is looked up; an unknown list is 404 `_list_not_found`; an own list's file not offered is 422 `source_not_offered`.
 *
 * A refresh answers `ListImport`, its words as `import_list` words them. Everything is synthetic (rule 9).
 */
import type { ServerResponse } from "node:http";

import type { Person } from "../support/fakeConduit.js";
import { ROLE_WORDS, deploymentList, listsWorldOf } from "./screeningConduit.js";

export const OUTSIDE_WORDS = "the list's location is outside the ingest folder; nothing was read";
export const WEEKLY_WORDS = "a weekly schedule names the day of the week it runs on";
export const NOT_OFFERED_WORDS = "That file is not one of this dataset's files in the ingest folder. Choose it from the dataset's files, or upload it.";
const TEMPLATES = ["ofac_sdn", "uk_sanctions_list", "ofsi_consolidated", "un_consolidated", "eu_consolidated", "opensanctions", "blank"];
const LIST_NAME = /^[A-Za-z0-9][A-Za-z0-9 ()_.,'-]{0,119}$/;
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const json = (res: ServerResponse, status: number, body: unknown): true => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
  return true;
};
const rightRequired = (right: string): unknown => ({ detail: { error: "right_required", right } });
const pydantic = (res: ServerResponse, loc: (string | number)[], msg: string, type = "value_error"): true => json(res, 422, { detail: [{ type, loc, msg }] });
/** D1: the kept routes' one answer for a list that is not there, a Rules list's id, and a list the person may not read. */
export const NO_SCREENING_LIST = "There is no screening list with that id.";
/** `add_screening_list`'s words for a person cleared only to PUBLIC (D1, the review's finding 3). */
export const CLEARANCE_WORDS = "A screening list is read at OFFICIAL, which your clearance does not reach: nothing was added.";
const notFound = (res: ServerResponse): true => json(res, 404, { detail: { error: "not_found", message: NO_SCREENING_LIST } });

function parse(body: string): Record<string, unknown> | null {
  if (body === "") return {};
  try {
    const v: unknown = JSON.parse(body);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** `schedule_words`, as `rule_schedule.schedule_words` says a list's schedule. */
const scheduleWords = (s: { every: string; hour: number; weekday: number | null }): string =>
  `every ${s.every === "weekly" ? WEEKDAY_NAMES[(s.weekday ?? 1) - 1] : "day"} at ${String(s.hour).padStart(2, "0")}:00 (Europe/London)`;

export interface ManageAsked {
  method: string;
  path: string;
  body: string;
  person: Person;
  has: (...rights: string[]) => boolean;
  visibleDataset: (id: string) => boolean;
  compositeWords: string;
  drawnWords: string;
}

/** Answers the five routes in their order; false for any other path or method. */
export function answerManage(res: ServerResponse, asked: ManageAsked): boolean {
  const { method, path, person } = asked;
  const world = listsWorldOf(person);
  if (path === "/v1/screening-lists" && method === "POST") {
    if (!asked.has("load_screening_lists")) return json(res, 403, rightRequired("load_screening_lists"));
    const sent = parse(asked.body);
    // FastAPI reads the body first; the handler then refuses a person cleared only to PUBLIC, whatever the name (D1, rule 3).
    const refusedByClearance = (person.clearance ?? "OFFICIAL") === "PUBLIC";
    if (sent === null) return pydantic(res, ["body"], "Input should be a valid dictionary", "model_attributes_type");
    const extra = Object.keys(sent).filter((k) => !["name", "template", "location", "mapping", "dataset", "use"].includes(k));
    if (extra.length > 0) return pydantic(res, ["body", extra[0] as string], "Extra inputs are not permitted", "extra_forbidden");
    if (typeof sent["name"] !== "string" || !LIST_NAME.test(sent["name"])) return pydantic(res, ["body", "name"], "String should match pattern", "string_pattern_mismatch");
    if (typeof sent["template"] !== "string" || !TEMPLATES.includes(sent["template"])) return pydantic(res, ["body", "template"], "Input should be a known template", "literal_error");
    const location = sent["location"];
    if (typeof location !== "string" || location.length < 1 || location.length > 400) return pydantic(res, ["body", "location"], "String should have at least 1 character", "string_too_short");
    const mapping = sent["mapping"] ?? null;
    if (sent["template"] === "blank" && mapping === null) return pydantic(res, ["body"], "Value error, the blank template needs the list's own mapping, field by field");
    if (sent["template"] !== "blank" && mapping !== null) return pydantic(res, ["body"], "Value error, only the blank template takes a mapping; a format's template is fixed");
    if (mapping !== null) {
      const m = mapping as Record<string, unknown>;
      if ((m["entity_type"] === null || m["entity_type"] === undefined) === (m["entity_type_column"] === null || m["entity_type_column"] === undefined)) {
        return pydantic(res, ["body", "mapping"], "Value error, say either that every row is a person or an organisation, or the column that says");
      }
    }
    if (refusedByClearance) return json(res, 403, { detail: { error: "clearance_required", message: CLEARANCE_WORDS } });
    if (location.startsWith("/") || location.split("/").includes("..")) return json(res, 422, { detail: { error: "list_refused", detail: OUTSIDE_WORDS } });
    const made = deploymentList({
      id: `list-${world.lists.length + 1}`,
      name: sent["name"],
      template: sent["template"],
      location,
      mapping,
      version: 0,
      entries: 0,
      updated_at: null,
      attempted_at: null,
      failure: null,
      schedule_words: null,
      created_by: person.id ?? "analyst-1",
    });
    world.lists.push(made);
    return json(res, 201, made);
  }
  let found = /^\/v1\/screening-lists\/([^/]+)\/(refresh|schedule)$/.exec(path);
  if (found && ((found[2] === "refresh" && method === "POST") || (found[2] === "schedule" && method === "PUT"))) {
    if (!asked.has("load_screening_lists")) return json(res, 403, rightRequired("load_screening_lists"));
    const id = decodeURIComponent(found[1] as string);
    // `_load_data_list`: a Rules list's id, a list read as OFFICIAL, P by a person cleared only to PUBLIC, and an id nothing holds
    // are one 404, before anything is read.
    const hidden = id.startsWith("screening:") || (person.clearance ?? "OFFICIAL") === "PUBLIC";
    const list = hidden ? undefined : world.lists.find((l) => l["id"] === id);
    if (found[2] === "refresh") {
      if (list === undefined) return notFound(res);
      // A refused or failed import is still a 200, with its outcome and words (`ListImportOutcome`), and nothing changed.
      if (world.importOutcome !== undefined) return json(res, 200, { list_id: id, outcome: world.importOutcome.outcome, trigger: "manual", words: world.importOutcome.words });
      const version = (list["version"] as number) + 1;
      const entries = (world.entriesOnImport ?? 12) as number;
      list["version"] = version;
      list["entries"] = entries;
      list["failure"] = null;
      list["updated_at"] = "2026-11-29T10:00:00Z";
      return json(res, 200, {
        list_id: id,
        outcome: "updated",
        version,
        previous_version: version - 1 || null,
        added: entries,
        changed: 0,
        delisted: 0,
        trigger: "manual",
        words: `${String(list["name"])} is now version ${version}: ${entries} entries; ${entries} added, 0 changed, 0 delisted`,
      });
    }
    const sent = parse(asked.body);
    if (sent === null) return pydantic(res, ["body"], "Input should be a valid dictionary", "model_attributes_type");
    if (Object.keys(sent).some((k) => k !== "schedule")) return pydantic(res, ["body"], "Extra inputs are not permitted", "extra_forbidden");
    const s = (sent["schedule"] ?? null) as Record<string, unknown> | null;
    if (s !== null) {
      if (Object.keys(s).some((k) => !["every", "hour", "weekday"].includes(k))) return pydantic(res, ["body", "schedule"], "Extra inputs are not permitted", "extra_forbidden");
      if (s["every"] !== "daily" && s["every"] !== "weekly") return pydantic(res, ["body", "schedule", "every"], "Input should be 'daily' or 'weekly'", "literal_error");
      if (typeof s["hour"] !== "number" || s["hour"] < 0 || s["hour"] > 23) return pydantic(res, ["body", "schedule", "hour"], "Input should be less than or equal to 23");
    }
    // The body is FastAPI's (above); the list is the handler's first act, before `check_list_schedule` (D1).
    if (list === undefined) return notFound(res);
    if (s !== null && s["every"] === "weekly" && (s["weekday"] === null || s["weekday"] === undefined)) return json(res, 422, { detail: { error: "schedule_refused", detail: WEEKLY_WORDS } });
    list["schedule"] = s;
    list["schedule_words"] = s === null ? null : scheduleWords(s as { every: string; hour: number; weekday: number | null });
    return json(res, 200, list);
  }
  found = /^\/v1\/datasets\/([^/]+)\/reference-lists\/offered$/.exec(path);
  if (found && method === "GET") {
    if (!asked.has("edit_pipelines")) return json(res, 403, rightRequired("edit_pipelines"));
    if (!asked.visibleDataset(decodeURIComponent(found[1] as string))) return json(res, 404, { detail: "not_found" });
    return json(res, 200, world.offered ?? []);
  }
  found = /^\/v1\/datasets\/([^/]+)\/reference-lists\/([^/]+)\/import$/.exec(path);
  if (found && method === "POST") {
    const dataset = decodeURIComponent(found[1] as string);
    if (!asked.has("add_ingest_files")) return json(res, 403, rightRequired("add_ingest_files"));
    if (!asked.visibleDataset(dataset)) return json(res, 404, { detail: "not_found" });
    if (person.datasetKind === "composite") return json(res, 409, { error: "composite_read_only", detail: asked.compositeWords });
    if (person.datasetKind === "drawn") return json(res, 409, { error: "drawn_not_loaded", detail: asked.drawnWords });
    if (!asked.has("edit_pipelines")) return json(res, 403, { detail: ROLE_WORDS });
    const sent = parse(asked.body);
    if (sent === null) return pydantic(res, ["body"], "Input should be a valid dictionary", "model_attributes_type");
    if (Object.keys(sent).some((k) => !["location", "name", "key_column"].includes(k))) return pydantic(res, ["body"], "Extra inputs are not permitted", "extra_forbidden");
    for (const k of ["name", "key_column"]) {
      const v = sent[k];
      if (!(v === null || v === undefined || (typeof v === "string" && v.length >= 1 && v.length <= 120))) return pydantic(res, ["body", k], "String should have at least 1 character", "string_too_short");
    }
    if (typeof sent["location"] !== "string" || sent["location"] === "") return pydantic(res, ["body", "location"], "String should have at least 1 character", "string_too_short");
    const offered = (world.files?.[dataset] ?? []).map((f) => f.source_location);
    if (!offered.includes(sent["location"])) return json(res, 422, { detail: { error: "source_not_offered", detail: NOT_OFFERED_WORDS } });
    const listId = decodeURIComponent(found[2] as string);
    const name = typeof sent["name"] === "string" ? sent["name"] : listId;
    return json(res, 200, { list_id: listId, outcome: "new_version", version: 1, previous_version: null, added: 3, changed: 0, delisted: 0, trigger: "manual", words: `${name} is now version 1` });
  }
  return false;
}
