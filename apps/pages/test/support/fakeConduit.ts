/**
 * A fake Conduit for the Studio pages' tests (slice IS5a): a real HTTP server on a free port that RECORDS every call and
 * REFUSES what the real Conduit refuses (rule 15: a fake that only grants proves the page agrees with our hopes).
 *
 * What it refuses, as `services/api/app.py` does:
 *  - every `/v1` route: no `Authorization: Bearer`, or a bearer it does not know, is 401 `{"detail": ...}`; a token in the
 *    query is ignored, so refused as missing;
 *  - a dataset or a case the person's own cases do not read is 404 `{"detail": "Not Found"}`, whatever the person's rights
 *    (the Conduit answers a thing a person may not see exactly as one that does not exist);
 *  - Load data's pipeline routes are the dataset twins (`/v1/datasets/{id}/ingest/…` and `POST /v1/datasets/{id}/loads`; FC14,
 *    R102): each asks its right first, then the dataset's own gate (`twinCase`: a dataset of the person's unit, `GET /v1/datasets`,
 *    and not in `datasetsDenied`), 404 `{"detail": "not_found"}` for any other dataset exactly as for one that does not exist; no
 *    case level is asked. The case routes they twin are not answered at all: no page asks them;
 *  - the recipe registry (`GET /v1/datasets/{id}/ingest/recipe-registry`) answers only what the dataset reaches, as the
 *    real route's `reach_clause` does (`services/api/dataset_scope.py`): a recipe whose `dataset_id` is the dataset,
 *    or none (made before the datasets were stamped); never another dataset's. `registryScope: "none"` models a Conduit that did
 *    not, to show the page keeps its own filter (slice IS3);
 *  - one pipeline's own read (`GET /v1/datasets/{id}/ingest/recipes/{recipe_id}`, slice IS4a) asks `edit_pipelines`, then
 *    the dataset, then the pipeline: another unit's, one of another dataset and one that does not exist are one 404;
 *    a pipeline kept without a graph is answered as its chain of stages. The registry too holds the person's own unit's alone;
 *  - the readiness strip's three reads need a right each, checked before the case or the dataset (a route's dependency runs
 *    before its handler): the pipelines `edit_pipelines`, a pipeline's runs `run_pipelines`, a dataset's sources
 *    `add_ingest_files`; 403 `{"detail": "Missing right: ..."}`, which the page must never show;
 *  - the release routes need rights: export `edit_target_model` and `publish_pipelines`, import `edit_target_model` and
 *    `edit_pipelines`: 403 `{"detail": ...}` with the right named, which the page must never show;
 *  - the release routes' parameters: `name` and `version` are required (FastAPI's own 422, `detail` a list); the name is a
 *    Kubernetes name; `dry_run` is `true` or `false`; `replace_own_draft` is a whole number; the body is JSON with `files`
 *    an object of text (422, `detail` a list);
 *  - an import into a composite or a drawn dataset is 409 with a string `detail` (`composite_read_only`, `drawn_not_loaded`),
 *    after the rights; the export has no such refusal;
 *  - the export's `name` is 1 to 253 characters and `version` 1 to 64: more or fewer is FastAPI's 422, `detail` a list;
 *  - an import with no `release.yaml` is 422 with the plan's `refused` words, as a refused plan comes back;
 *  - the domain model's routes (`/v1/datasets/{id}/model`, slice IS2a), in the order the real ones run: the right
 *    `edit_target_model` first (403 `{"detail": "Missing right: ..."}`), then the dataset (404 `{"detail": "Not Found"}`, the same
 *    for one the person's cases do not read and one that does not exist), then the body. `PUT` and `DELETE` on the draft need
 *    `expected_version` (a whole number of 1 or more; FastAPI's own 422, `detail` a list), and a body with a field the schema does
 *    not have is refused (`extra=forbid`); then the store's own refusals, 409 `{"error": "model_refused", "detail": words}`: no
 *    draft to save, a draft someone else opened (the words name who holds it and none of its content) and a version the draft is
 *    no longer (the store's words, "read it again"). The creator check runs before the version check, as the store's does;
 *  - a dataset's run order (`/v1/datasets/{id}/run-order`, slice IS6a), in the order the real routes run: the right
 *    `edit_pipelines` first (403 `{"detail": "Missing right: ..."}`), then the dataset (404, the same for one the person's cases do not
 *    read and one that does not exist), then the body: `expected_version` is a whole number of 0 or more (FastAPI's 422, `detail` a
 *    list; a string, a decimal or a flag is not one), `entries` a list, a field the schema does not have refused, a pipeline given
 *    twice refused; then the store's own refusals: a pipeline that is not one of the person's own pipelines of this dataset (or is a
 *    previous version) is 422 `run_order_refused` in one set of words whatever the reason, a cycle among the links is 422
 *    `run_order_cycle` naming the pipelines in it by label, and a number that is not the stored one is 409 `run_order_refused`
 *    (the store's words, "read it again"). A read shows only the links among the pipelines the person may see, and no entry left
 *    with none (the real `view_of`);
 *  - a whole-dataset load (slices IS6b1 and IS6b2), in the order the real routes run. The start
 *    (`POST /v1/datasets/{dataset}/loads`, the twin): `run_pipelines` first (403 `{"detail": {"error": "right_required"}}`),
 *    then the dataset's gate (404 `{"detail": "not_found"}`, the same for one that does not exist), then a composite or drawn
 *    dataset (409), then the body (`expected_order_version`, a whole number of 0
 *    or more and nothing else: FastAPI's 422, `detail` a list), then the stored order's number (409 `run_order_refused`, "read it
 *    again before loading the dataset"), then any refusal a test plants (`nextLoadRefusal`: the one hidden-pipeline sentence, a
 *    cycle, a load already running, as the real start answers them); then 202 `{load_id, status: "running"}`. The reads
 *    (`GET /v1/datasets/{dataset}/loads` and `…/loads/{id}`): `edit_pipelines` first (403), then the dataset (404 `not_found`), then
 *    `limit` (1 to 50, else 422) and `before` (a cursor the list gave, else 422); a load hidden from the reader (`hiddenFrom`) is not
 *    in the list, moves no cursor, and by its id is the same 404 as one that does not exist.
 *
 * One thing it does that the real Conduit should never do, and only when a test asks: `planted` gives one path the answer the test
 * wrote, or no answer at all, in place of the rules above, after the bearer is checked. It shows what a page does with an answer it
 * must not draw (slice IS4a).
 */
import { asTheRouteAnswers } from "./pagedList.js";
import { createServer } from "node:http";
import type { IncomingHttpHeaders, IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { answerDatasetLoadRules, answerLoadRules } from "../govuk/loadRulesConduit.js";
import { answerPublish, seedOf } from "../govuk/publishConduit.js";
import { answerPreview, answerSchedule } from "../govuk/scheduleConduit.js";
import { answerPromotions } from "../govuk/promotionsConduit.js";
import { answerDrawnMerge } from "../govuk/drawnMergeConduit.js";
import { answerRemovedLayers } from "../govuk/removedLayersConduit.js";
import { answerExternal } from "../govuk/externalConduit.js";
import { answerVerify } from "../govuk/verifyConduit.js";
import { answerSources } from "../govuk/studioSourcesConduit.js";
import { SCHEME, answerGovernance, markingChoicesFor } from "../govuk/sourceGovernanceConduit.js";
import { answerRegister } from "../govuk/sourceRegisterConduit.js";
import { answerLists } from "../govuk/screeningConduit.js";
import { answerManage } from "../govuk/screeningManageConduit.js";
import { answerConnect, connectWorldOf } from "../govuk/connectConduit.js";
import { answerLists as answerModelLists, answerMakeLive, freshLists, freshMakeLive } from "./modelLiveConduit.js";
import type { FakeLists, FakeMakeLive } from "./modelLiveConduit.js";
import { answerProposals } from "./modelProposalsConduit.js";
import { answerProbableMatchRules } from "./probableMatchConduit.js";
import type { FakeTypeRules } from "./probableMatchConduit.js";
import type { FakeProposal } from "./modelProposalsConduit.js";

export interface CaseRow {
  id: string;
  name: string;
  level: "viewer" | "editor" | "author";
  created_at: string;
  created_by: string;
  domains?: string[];
  datasets?: string[];
  dataset_ids?: string[];
}

export interface Person {
  /** 080: the types the dataset holds items (or links) of, as this person can see them; a live type among them is not retired. */
  typeItems?: string[];
  /** The bearer this person's sessions carry. */
  token: string;
  /** The principal id the Conduit resolves for them (`GET /v1/me`); a draft's creator is this. */
  id?: string;
  rights: string[];
  /** The role ids the Conduit resolved for this person (`GET /v1/me`). */
  roles?: string[];
  cases: CaseRow[];
  /**
   * The datasets of the person's unit (`GET /v1/datasets`; FC14, R102): Load data's own reach, and the dataset twins' gate. When left
   * out, the first dataset of each of the person's cases, once each, so a test written before FC14 keeps its data.
   */
  unitDatasets?: { id: string; name: string }[];
  /** Hand-off 061 (U-01): the person's own units (`GET /v1/me`'s `org_units`); one, "unit-1", when left out. */
  orgUnits?: string[];
  /** D-208: the units' display names (`GET /v1/units/display-names`); a unit with none is answered as its own key. */
  unitNames?: Record<string, string>;
  /** The proposals the Conduit counts for this person, as it counted them (never above their clearance). */
  proposals?: { dataset_id: string; dataset_name: string; to_decide: number }[];
  pipelines?: Record<string, unknown>[];
  runs?: Record<string, unknown[]>;
  /**
   * 0.7.6 item 8.14p: what `POST /v1/datasets/{d}/runs/{run}/undo` answers for a run, by run id, after the route's own checks (the
   * right, the dataset, the run of the dataset, its markings): the revert's own refusals, which only a real revert can make. When
   * left out, a run that stands is undone: marked with who and when, as the ledger marks it.
   */
  undo?: Record<string, { status: number; json: unknown }>;
  /**
   * 0.7.7 W9: what `POST /v1/datasets/{d}/runs/{run}/allow-size` answers for a run, by run id, after the route's own checks, for the
   * refusals only the real ledger and pipeline can make (`pipeline_changed_since`). When left out, a run that waits and no one has
   * allowed is claimed (who and when marked) and a new run is recorded as the ledger records one, its load answered.
   */
  allowSize?: Record<string, { status: number; json: unknown }>;
  /**
   * 0.7.6 item 8.23p: what `GET /v1/datasets/{d}/runs/{run}/held-rows` answers this person, by run id, after the route's own checks (the
   * right `read_held_rows`, the dataset, a run of the dataset). The real store filters by marking in its own query and says only yes or
   * no for what it left out; here the answer is the person's already. When left out, no row and nothing withheld.
   */
  runHeldRows?: Record<string, { rows: unknown[]; withheld: boolean }>;
  sources?: Record<string, unknown>[];
  /**
   * 0.7.6 item 8.15p: what `GET /v1/datasets/{d}/releases` answers this person, by dataset, after the route's own checks (the right,
   * then the dataset). The real ledger filters by marking in its own query; here the answer is the person's already, with its yes/no
   * `withheld`. When left out, no release and nothing withheld.
   */
  releases?: Record<string, { releases: unknown[]; withheld: boolean }>;
  /** The version of this person's own in-progress model draft: an import refuses to replace it until confirmed. */
  ownDraft?: number;
  /**
   * Datasets the person's cases list but the Conduit will no longer open for them (their access changed since the list was
   * read): its dataset routes answer 404 for these, exactly as for a dataset that does not exist.
   */
  datasetsDenied?: string[];
  /** What `GET /v1/datasets/{id}/provenance` answers this person (FC15), by period (`7d`, `30d`, `all`); an empty report when left out. */
  provenance?: Record<string, unknown>;
  /** FC4's per-item history (`GET /v1/datasets/{dataset}/items/{item}/provenance`, B1's answer of 6 December 2026, 08:20), by the
   * dataset that holds the item, then the item's id. Asked through any other dataset, or for an item not here, the route's one 404. */
  itemHistories?: Record<string, Record<string, unknown>>;
  /**
   * Each dataset's own types (backlog B1; ADR-140 Amendment 24, draft): what `GET /v1/datasets/{id}/ontology` adds to the
   * deployment's ontology for that dataset, as the Conduit composes it from the live model. None when left out.
   */
  ownTypes?: Record<string, { entity_types: Record<string, unknown>[]; edge_types: Record<string, unknown>[] }>;
  /** What `GET …/pipelines/{id}/store-commands` answers this person (ADR-003 Amendment 2): the adapter's commands by default. */
  storeCommands?: { described: boolean; language: string | null; text: string | null };
  /**
   * Cases the person's list names but the Conduit will no longer open for them: the registry answers 404 for these, as
   * for a case that does not exist (slice IS3).
   */
  casesDenied?: string[];
  /**
   * Pipelines the registry lists but whose own read the Conduit refuses (the person's access changed between the two): 404, exactly
   * as for a pipeline that does not exist (slice IS4a).
   */
  recipesDenied?: string[];
  /**
   * Versions written after the list was read: one pipeline's own read answers the newest version it may see, these included, and
   * the registry here does not hold them. The two reads are two requests, so they can disagree (slice IS4a).
   */
  writtenSinceList?: Record<string, unknown>[];
  /** `"none"`: the registry answers every recipe the person holds, whatever the case's datasets (a fault the page must survive). */
  registryScope?: "case" | "none";
  /**
   * `"none"`: the run-order read answers every link it holds, whoever may see its pipelines (a fault the page must survive: it
   * keeps its own filter and names nothing the table does not hold; slice IS6a). The real route answers the reader's own.
   */
  orderScope?: "reader" | "none";
  /** Published pipelines the export left out as marked above what the person may view. */
  leftOut?: number;
  /**
   * What kind of dataset the person's case loads into, when it is not an ordinary one: the real import route refuses a
   * composite (`composite_read_only`) and a drawn dataset (`drawn_not_loaded`) with a 409 whose `detail` is words, after the
   * dataset's own gate and the rights (`refuse_loading_a_composite`, `services/api/app.py`).
   */
  datasetKind?: "composite" | "drawn";
  /** The person's clearance as `GET /v1/me` answers it (slice IS5b3); OFFICIAL when not given. */
  clearance?: string;
  /** UX21 M8: the managed list's retired markings: `GET /v1/markings` offers none, and every write that takes a marking refuses one
   * newly chosen, as the real routes do. */
  retiredMarkings?: string[];
  /** UX21 M8: `GET /v1/markings` answering this in place of the person's choices (a failure, or a body not of the route's shape). */
  markingsAnswer?: { status: number; body: unknown };
  /** The handling codes the person may receive, as `GET /v1/me` answers them (ADR-140 Amendment 28); none when not given. */
  receivableCodes?: string[];
}

/** The words the real Conduit sends with those 409s, as `dataset_scope.py` and `app.py` word them (the composite named: past the gate). */
export const COMPOSITE_WORDS = "This is the composite “Harbour prison extract (synthetic)”, which is read-only for now: do this in a case that reads that dataset.";
export const DRAWN_WORDS =
  "a drawn dataset is drawn on its board, not loaded: nothing is loaded or run into it, and it reaches another dataset by being merged into it";

/** One version of a dataset's domain model, as the Conduit serialises it (`TargetModel`). */
export interface FakeModel {
  dataset_id: string;
  version: number;
  state: "draft" | "live" | "previous";
  packs: Record<string, number>;
  extensions: Record<string, unknown>[];
  reference_lists: string[];
  created_at: string;
  created_by: string;
  made_live_at: string | null;
  made_live_by: string | null;
  /** The display names the real read adds from the directory (`NamedTargetModel`): absent where it knows none. */
  created_by_name?: string | null;
  made_live_by_name?: string | null;
  reverted_from: number | null;
  /** The draft's revision: changes on every save and is never one a draft had before (`TargetModel.revision`). */
  revision: string;
}

/** A dataset's stored run order: the saved version, who and when, and every link, whoever may see it (`StoredRunOrder`). */
export interface FakeOrder {
  version: number;
  saved_by: string;
  saved_at: string;
  runs_after: Record<string, string[]>;
}

/** The words the real store gives (`services/api/dataset_run_order.py`), copied so a change there is a change here. */
export const ORDER_WORDS = {
  stale: (meant: number, now: number, by: string, saved: string) =>
    now === 0
      ? `you meant version ${meant} of the run order, but none has been saved (it is now version 0): read it again before changing it`
      : `you meant version ${meant} of the run order, but it is now version ${now}, saved by ${by} on ${saved}: read it again before changing it`,
  notThisDatasets:
    "This order names a pipeline that is not one of this dataset's pipelines. Reload the page and set the order again.",
  cycle: (labels: string[]) =>
    `This order cannot be saved: each of these pipelines would run after itself, directly or through the others: ${labels.map((l) => `“${l}”`).join(", ")}. Remove one of the links between them.`,
};

/** Every pipeline that is in a cycle of the links (a component of two or more, or one that links to itself). */
export function inACycle(links: Record<string, string[]>): Set<string> {
  const nodes = new Set<string>(Object.keys(links));
  for (const after of Object.values(links)) for (const q of after) nodes.add(q);
  const reach = (from: string): Set<string> => {
    const seen = new Set<string>();
    const todo = [...(links[from] ?? [])];
    while (todo.length > 0) {
      const next = todo.pop() as string;
      if (seen.has(next)) continue;
      seen.add(next);
      todo.push(...(links[next] ?? []));
    }
    return seen;
  };
  return new Set([...nodes].filter((n) => reach(n).has(n)));
}

/** A dataset's live version and open draft, either of which may be none. */
export interface FakeModelState {
  live: FakeModel | null;
  draft: FakeModel | null;
}

/** The deployment's ontology the fake answers (`GET /v1/ontology`): three entity types, as the core has them, and no link. */
export const FAKE_ONTOLOGY = {
  version: 1,
  entity_types: [
    { name: "Person", pole_class: "person", channel: "indigo", shape: "circle", identifiers: [], properties: [] },
    { name: "Vehicle", pole_class: "object", channel: "jade", shape: "triangle", identifiers: [], properties: [] },
    { name: "Location", pole_class: "location", channel: "ochre", shape: "pin", identifiers: [], properties: [] },
  ],
  edge_types: [],
};

/**
 * The store's rule for a new link type's ends (`target_models._refuse_a_link_without_known_ends`; B1): both or neither, each an
 * entity type of the deployment or of the draft; a link type already live is never refused for them. Its words, or null.
 */
function linkEndRefusal(live: Record<string, unknown>[], given: Record<string, unknown>[]): string | null {
  const held = new Set(live.map((e) => String(e["name"])));
  const known = new Set([...FAKE_ONTOLOGY.entity_types.map((t) => t.name), ...given.filter((e) => e["kind"] === "entity_type" && e["retired_in"] == null).map((e) => String(e["name"]))]);
  for (const e of given) {
    if (e["kind"] !== "link_type" || e["retired_in"] != null || held.has(String(e["name"]))) continue;
    const from = e["from_type"] ?? null;
    const to = e["to_type"] ?? null;
    if (from === null && to === null) continue;
    if (from === null || to === null) return `${String(e["name"])} needs both its ends: the entity type it goes from and the one it goes to`;
    for (const [way, end] of [["from", from], ["to", to]] as const) {
      if (!known.has(String(end))) return `${String(e["name"])} goes ${way} ${String(end)}, which is no entity type in the core, the packs or this draft`;
    }
  }
  return null;
}

/**
 * Hand-off 079, as the store refuses it (`target_models._refuse_removing_a_type_in_use`, its words copied): a type the draft held that the
 * save leaves out, while a pipeline of the dataset writes it (the person's own, at their latest version, and the deployed ones: here, every
 * pipeline of the person's not superseded), a link type of the draft in force goes from or to it, or a property is on it.
 */
function typeInUseRefusal(
  before: Record<string, unknown>[],
  given: Record<string, unknown>[],
  pipelines: Record<string, unknown>[],
  version = 0,
  populated: readonly string[] = [],
): { detail: string; reasons: string[] } | null {
  const kept = new Set(given.map((e) => String(e["name"])));
  const removed = before.filter((e) => (e["kind"] === "entity_type" || e["kind"] === "link_type") && !kept.has(String(e["name"]))).map((e) => String(e["name"]));
  // 080: a live type retired in this draft (its removal: ADR-140 decision 4), on the same terms, and not while the dataset holds items of it.
  const was = new Map(before.map((e) => [String(e["name"]), e]));
  const retired = given
    .filter((e) => (e["kind"] === "entity_type" || e["kind"] === "link_type") && e["retired_in"] === version && was.has(String(e["name"])) && was.get(String(e["name"]))?.["retired_in"] == null)
    .map((e) => String(e["name"]));
  const kinds = new Map(before.map((e) => [String(e["name"]), e["kind"]]));
  const gone = [...new Set([...removed, ...retired])].sort();
  const writes = (p: Record<string, unknown>, name: string): boolean => {
    const t = (p["row_template"] ?? {}) as { entities?: { type?: unknown }[]; edges?: { type?: unknown }[] };
    return [...(t.entities ?? []), ...(t.edges ?? [])].some((e) => e.type === name);
  };
  const said: string[] = [];
  const reasons: string[] = [];
  for (const name of gone) {
    const labels = [...new Set(pipelines.filter((p) => p["status"] !== "superseded" && writes(p, name)).map((p) => String(p["label"])))].sort();
    const why = labels.map((label) => `The pipeline "${label}" writes ${name}.`);
    for (const e of given) {
      if (e["retired_in"] != null) continue;
      if (e["kind"] === "link_type" && e["from_type"] === name) why.push(`The link type ${String(e["name"])} goes from ${name}.`);
      else if (e["kind"] === "link_type" && e["to_type"] === name) why.push(`The link type ${String(e["name"])} goes to ${name}.`);
      else if (e["kind"] === "property" && e["on_type"] === name) why.push(`The property ${String(e["name"])} is on ${name}.`);
    }
    if (retired.includes(name) && populated.includes(name)) why.push(`This dataset holds ${kinds.get(name) === "link_type" ? "links" : "items"} of ${name}.`);
    if (why.length > 0) {
      said.push(`${name} cannot be removed while anything depends on it. ${why.join(" ")}`);
      reasons.push(...why);
    }
  }
  return said.length === 0 ? null : { detail: `${said.join(" ")} Remove or change those first.`, reasons };
}

/** The words the store gives (`services/api/target_models.py`), copied so a change there is a change here. */
export const MODEL_WORDS = {
  second: (version: number) => `this dataset already has a draft, version ${version}: save or discard it first`,
  noDraftToSave: "there is no draft to save: open one first",
  noDraftToDiscard: "there is no draft to discard",
  notCreator: (version: number, by: string, opened: string) =>
    `the domain model has an in-progress draft (version ${version}) by ${by}, opened ${opened}: only ${by} can save into, replace or discard it. Ask ${by} to make it live or discard it in Studio › Model, then open your own`,
  stale: (meant: number, now: number, opened: string) =>
    `you meant your draft's version ${meant}, but your draft is now version ${now}, opened ${opened}: read it again before changing it`,
  /** The same version, but the draft was saved again or discarded and opened again since the copy was read. */
  outOfDate: (version: number, opened: string) =>
    `your copy of the draft (version ${version}, opened ${opened}) is out of date: the draft was saved again, or discarded and opened again, since you read it: read it again before changing it`,
};

let revisions = 0;
/** A revision the draft has not had before, as the store makes one (a random token there, a counter here). */
export const freshRevision = (): string => `rev-${++revisions}`;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** `%d %B %Y at %H:%M UTC`, as the store words a draft's opening. */
export function openedWords(iso: string): string {
  const at = new Date(iso);
  const two = (n: number): string => String(n).padStart(2, "0");
  return `${two(at.getUTCDate())} ${MONTHS[at.getUTCMonth()] as string} ${at.getUTCFullYear()} at ${two(at.getUTCHours())}:${two(at.getUTCMinutes())} UTC`;
}

/** A load the fake holds: its dataset, the report the real read would answer, and the people it is hidden from (by token). */
export interface FakeLoad {
  dataset: string;
  report: Record<string, unknown>;
  hiddenFrom: Set<string>;
}

/** IS6b1's refusals of a start, as the real start answers them. */
export const LOAD_REFUSALS = {
  hidden: {
    status: 409,
    error: "dataset_load_refused",
    detail: "This dataset cannot be loaded as a whole by you. Its run order depends on work you cannot start. Ask the people who manage the dataset.",
  },
  cycle: {
    status: 422,
    error: "run_order_cycle",
    detail: "This order cannot be saved: each of these pipelines would run after itself, directly or through the others: “Deliveries”, “Orders”. Remove one of the links between them.",
  },
  running: {
    status: 409,
    error: "dataset_load_running",
    detail: "This dataset is already being loaded: ash started a load of your unit's pipelines on 29 November 2026 at 09:00 UTC. Wait for it to finish, then load it again.",
  },
} as const;

export interface Seen {
  method: string;
  /** The request target as it reached the fake. */
  url: string;
  path: string;
  query: URLSearchParams;
  headers: IncomingHttpHeaders;
  rawHeaders: string[];
  body: string;
}

export interface FakeConduit {
  url: string;
  calls: Seen[];
  /** SE8c's sign-in and sign-out reports (`POST /v1/session-events`): the page service's own, never a page's ask, so kept apart from `calls`. */
  sessionEvents: Seen[];
  /** What the fake wrote as imported (dry_run=false), by dataset. */
  written: { dataset: string; files: Record<string, string>; replace: string | null }[];
  /** A route's path fragment that answers 500, to model a failing read. */
  failing: Set<string>;
  /** A whole path's answer as a test wrote it, or `"dropped"`: the connection ends with no answer (slice IS4a). */
  planted: Map<string, { status: number; body: unknown } | "dropped">;
  /** A next real import answers 422 with these words (a draft someone opened since the check). */
  refuseNextWrite: string[] | undefined;
  /** Each dataset's domain model (slice IS2a), which the model routes read and change: a test seeds it and reads it back. */
  models: Map<string, FakeModelState>;
  /** A model route's next answer is this 409 `model_refused` detail instead of the real rule's (to plant words the page must not trust). */
  nextModelRefusal: string | undefined;
  /** A model route's next answer is a 409 that is not the store's (`error` is another code): words the page must not show. */
  nextOtherConflict: string | undefined;
  /** Each dataset's stored run order (slice IS6a), which the run-order routes read and change: a test seeds it and reads it back. */
  orders: Map<string, FakeOrder>;
  /** The next save of a run order answers 500, once (a failing store). */
  failNextOrderSave: boolean;
  /** Each dataset's proposed link types (slice IS2d), which the proposals routes list and decide: a test seeds them and reads them back. */
  proposals: Map<string, FakeProposal[]>;
  /** 0.7.6 item P.B: each dataset's probable-match rules, by type, which the rules routes read and save (`probableMatchConduit.ts`). */
  matchRules: Map<string, FakeTypeRules[]>;
  /** *Make live* (slice IS2b): each dataset's impact seed, who already has owners, the teams, and each Make live carried out. */
  makeLive: FakeMakeLive;
  /** A dataset's own reference lists, its subscriptions and its files (slice IS2c2). */
  lists: FakeLists;
  /** Each whole-dataset load the fake holds, by id, in the order they were made (IS6b1, IS6b2). */
  loads: Map<string, FakeLoad>;
  /** The next start is refused so (IS6b1's refusals), once. */
  nextLoadRefusal: { status: number; error: string; detail: string } | undefined;
  people: Map<string, Person>;
  stop(): Promise<void>;
}

export const EXPORT_FILES = {
  "release.yaml": "apiVersion: ospreyflow.io/v1\n",
  "model.yaml": "packs: {}\n",
  "pipelines/visits.yaml": "name: visits\n",
};
const K8S_NAME = /^[a-z0-9][a-z0-9.-]*$/;

function read(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

const missing = (where: string[]): unknown => ({
  detail: where.map((field) => ({ type: "missing", loc: ["query", field], msg: "Field required" })),
});

/** A pipeline kept without a graph, as the real read answers it (`services/ingest/pipeline.py`, `pipeline_from_recipe`). */
function canonicalChain(recipe: Record<string, unknown>): unknown {
  const node = (id: string, kind: string, label: unknown, config: Record<string, unknown> = {}) => ({ id, kind, label, config });
  const nodes = [
    node("domain", "domain_model", "Domain model", { pack: "pole" }),
    node("source", "source", recipe["label"], { connector_profile: recipe["connector_profile"] ?? null, source_location: recipe["source_location"] ?? null }),
    node("profile", "profile", "Profile"),
    node("map", "map", "Map"),
    node("load", "load", "Load", { dataset_id: recipe["dataset_id"] ?? null }),
  ];
  return { nodes, edges: nodes.slice(1).map((n, i) => ({ source: (nodes[i] as { id: string }).id, target: n.id })) };
}

/**
 * The datasets of the person's unit, as `GET /v1/datasets` answers them (`DatasetStore.list_for`): by name, and none to a person
 * holding no right. `unitDatasets` when given; else the first dataset of each of the person's cases, once each.
 */
export function unitDatasetsOf(person: Person): { id: string; name: string }[] {
  if (person.rights.length === 0) return [];
  if (person.unitDatasets !== undefined) return [...person.unitDatasets].sort((a, b) => a.name.localeCompare(b.name));
  const seen = new Map<string, { id: string; name: string }>();
  for (const c of person.cases) {
    const id = c.dataset_ids?.[0];
    if (id !== undefined && !seen.has(id)) seen.set(id, { id, name: c.datasets?.[0] ?? id });
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The dataset twins' gate (`require_studio_dataset` on `/v1/datasets/{id}/ingest/…` and `…/loads`; FC14): a dataset of the person's
 * unit, not one denied them. Answered as the case the twin's handler is given in place of one: the dataset alone, at no case level
 * (the twin asks none), so a route's case checks here read it as a case loading into that dataset. `undefined` for any other dataset,
 * which the route answers 404 as one that does not exist, after its right.
 */
export function twinCase(person: Person, dataset: string): CaseRow | undefined {
  if ((person.datasetsDenied ?? []).includes(dataset)) return undefined;
  const held = unitDatasetsOf(person).find((d) => d.id === dataset);
  if (held === undefined) return undefined;
  return { id: dataset, name: held.name, level: "author", created_at: "", created_by: "", datasets: [held.name], dataset_ids: [dataset] };
}

/** Whether a dataset route of the Studio opens this dataset for the person: one of their unit's, or one a case of theirs reads; never one denied. */
export function readsDataset(person: Person, dataset: string): boolean {
  if ((person.datasetsDenied ?? []).includes(dataset)) return false;
  return unitDatasetsOf(person).some((d) => d.id === dataset) || person.cases.some((c) => c.dataset_ids?.includes(dataset));
}

export async function fakeConduit(people: Person[]): Promise<FakeConduit> {
  const fake: FakeConduit = {
    url: "",
    calls: [],
    sessionEvents: [],
    written: [],
    failing: new Set(),
    planted: new Map(),
    refuseNextWrite: undefined,
    models: new Map(),
    nextModelRefusal: undefined,
    nextOtherConflict: undefined,
    orders: new Map(),
    failNextOrderSave: false,
    proposals: new Map(),
    matchRules: new Map(),
    makeLive: freshMakeLive(),
    lists: freshLists(),
    loads: new Map(),
    nextLoadRefusal: undefined,
    people: new Map(people.map((p) => [p.token, p])),
    stop: () => new Promise((resolve) => server.close(() => resolve())),
  };

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const target = new URL(req.url ?? "/", "http://conduit.test");
    const body = await read(req);
    const seen: Seen = {
      method: req.method ?? "GET",
      url: req.url ?? "",
      path: target.pathname,
      query: target.searchParams,
      headers: req.headers,
      rawHeaders: req.rawHeaders,
      body,
    };
    const reported = req.method === "POST" && target.pathname === "/v1/session-events";
    (reported ? fake.sessionEvents : fake.calls).push(seen);
    const header = req.headers["authorization"];
    const bearer = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
    const person = bearer === undefined ? undefined : fake.people.get(bearer);
    if (!person) {
      json(res, 401, { detail: "Not authenticated" });
      return;
    }
    if (reported) {
      res.writeHead(204);
      res.end();
      return;
    }
    const planted = fake.planted.get(target.pathname);
    if (planted !== undefined) {
      if (planted === "dropped") res.destroy();
      else json(res, planted.status, planted.body);
      return;
    }
    for (const fragment of fake.failing) {
      if (target.pathname.includes(fragment)) {
        json(res, 500, { detail: "Internal Server Error" });
        return;
      }
    }
    const path = target.pathname;
    const method = req.method ?? "GET";
    // Load data's pipeline routes are the dataset twins (FC14, R102): `/v1/datasets/{id}/ingest/…`, behind the dataset's gate in place
    // of a case's. The routes below were the case's; each now reads its dataset through `twinCase`, as the real twin hands its handler
    // no case. The case routes themselves are not answered: no page of this app asks them any more, so a page that did fails here.
    const visibleCase = (dataset: string): CaseRow | undefined => twinCase(person, dataset);
    const visibleDataset = (id: string): boolean => readsDataset(person, id);
    const has = (...rights: string[]): boolean => rights.every((r) => person.rights.includes(r));

    // R125, "Who can work on this dataset" (`read_dataset_access`, `services/api/app.py`): Edit pipelines first (403), then the
    // dataset's gate (404, alike for another unit's and none); the answer is the unit and each built-in role's work there, as the real
    // route reads it from `schemas/rights.py`'s bundles (the Analyst works cases and reads reports; the Data engineer loads too; the
    // Reports viewer reads reports), never a person.
    const accessPath = /^\/v1\/datasets\/([^/]+)\/access$/.exec(path);
    if (accessPath && method === "GET") {
      if (!has("edit_pipelines")) return json(res, 403, { detail: { error: "right_required", right: "edit_pipelines" } });
      const dataset = decodeURIComponent(accessPath[1] as string);
      if (!visibleDataset(dataset)) return json(res, 404, { detail: "not_found" });
      return json(res, 200, {
        dataset_id: dataset,
        unit: "unit-1",
        roles: [
          { role: "analyst", works: ["cases", "reports"] },
          { role: "data_engineer", works: ["load", "cases", "reports"] },
          { role: "reports_viewer", works: ["reports"] },
        ],
      });
    }
    if (path === "/v1/me" && method === "GET") {
      const units = person.orgUnits ?? ["unit-1"];
      return json(res, 200, { id: person.id ?? "analyst-1", clearance: person.clearance ?? "OFFICIAL", org_unit: units[0] ?? "unit-1", org_units: units, roles: person.roles ?? [], receivable_handling_codes: person.receivableCodes ?? [] });
    }
    // D-208: the units' display names, each key asked, as itself where none is set (an unnamed deployment answers so).
    if (path === "/v1/units/display-names" && method === "GET") {
      return json(res, 200, { names: Object.fromEntries(target.searchParams.getAll("unit").map((k) => [k, person.unitNames?.[k] ?? k])) });
    }
    // Hand-off 061 (U-01): `create_dataset_route`, refusing as the real route does, in its order (rule 15): the right
    // (`require_right(edit_pipelines)`), the body (a name), the declared unit (R89: none here when the person has no unit), then the unit
    // (`unit_to_choose` for a person in several units who named none, `unit_not_yours` for a unit not theirs); then 201 and the dataset,
    // which the person's unit list holds from then on.
    if (path === "/v1/datasets" && method === "POST") {
      if (!person.rights.includes("edit_pipelines")) return json(res, 403, { detail: "Missing right: edit_pipelines" });
      let sent: { name?: unknown; unit?: unknown } = {};
      try {
        sent = JSON.parse(body) as typeof sent;
      } catch {
        return json(res, 422, { detail: [{ type: "json_invalid", loc: ["body"], msg: "JSON decode error" }] });
      }
      if (typeof sent.name !== "string" || sent.name === "") return json(res, 422, { detail: [{ type: "string_too_short", loc: ["body", "name"], msg: "String should have at least 1 character" }] });
      const units = person.orgUnits ?? ["unit-1"];
      if (units.length === 0) return json(res, 422, { detail: { error: "unit_not_on_the_list", message: "your unit is not on the organisation's list of units" } });
      if (sent.unit === undefined && units.length > 1) return json(res, 422, { detail: { error: "unit_to_choose", message: `choose which of your units the dataset is for: ${units.join(", ")}` } });
      if (sent.unit !== undefined && !units.includes(String(sent.unit))) return json(res, 422, { detail: { error: "unit_not_yours", message: "the dataset's unit must be one of yours" } });
      const made = { id: `ds-new-${(person.unitDatasets ?? unitDatasetsOf(person)).length + 1}`, name: sent.name };
      person.unitDatasets = [...unitDatasetsOf(person), made];
      return json(res, 201, { ...made, owning_unit: typeof sent.unit === "string" ? sent.unit : units[0], created_at: "2026-12-20T00:00:00Z", created_by: person.id ?? "analyst-1", egress: "none", kind: "source", members: [], layer_of: null, highest_marking: null, promotion_policy: "author_promotes" });
    }
    if (path === "/v1/me/rights" && method === "GET") return json(res, 200, { rights: [...person.rights].sort() });
    // The deployment's ontology (`GET /v1/ontology`): any signed-in person, as the real route (batch 1: the Model step's link form).
    if (path === "/v1/ontology" && method === "GET") return json(res, 200, FAKE_ONTOLOGY);
    // The database commands view (ADR-003 Amendment 2): read_store_commands, then the dataset's own gate, then one of the dataset's
    // pipelines in the person's own listing (any other 404 alike), as the real route.
    const commands = /^\/v1\/datasets\/([^/]+)\/pipelines\/([^/]+)\/store-commands$/.exec(path);
    if (commands && method === "GET") {
      const dataset = decodeURIComponent(commands[1] as string);
      const id = decodeURIComponent(commands[2] as string);
      if (!has("read_store_commands")) return json(res, 403, { detail: { error: "right_required", right: "read_store_commands" } });
      if (!visibleDataset(dataset)) return json(res, 404, { detail: "Not Found" });
      const held = (person.pipelines ?? []).find((p) => p["recipe_id"] === id && (p["dataset_id"] ?? dataset) === dataset && (p["owning_unit"] === undefined || p["owning_unit"] === "unit-1"));
      if (held === undefined) return json(res, 404, { detail: "Not Found" });
      return json(res, 200, person.storeCommands ?? { described: true, language: "ArcadeDB SQL for items, Gremlin for links", text: "-- Organisation “org”: a new record, or the one already held, by id\nINSERT INTO mx_Organisation SET id = :id, name = :name" });
    }
    // A dataset's own ontology (B1; `GET /v1/datasets/{id}/ontology`): Edit pipelines, then the dataset's own gate, as the real
    // route; the deployment's ontology with the dataset's own types (`ownTypes`) added.
    const ownOntology = /^\/v1\/datasets\/([^/]+)\/ontology$/.exec(path);
    if (ownOntology && method === "GET") {
      const dataset = decodeURIComponent(ownOntology[1] as string);
      if (!has("edit_pipelines")) return json(res, 403, { detail: { error: "right_required", right: "edit_pipelines" } });
      if (!visibleDataset(dataset)) return json(res, 404, { detail: "Not Found" });
      const own = person.ownTypes?.[dataset];
      return json(res, 200, own === undefined ? FAKE_ONTOLOGY : { ...FAKE_ONTOLOGY, entity_types: [...FAKE_ONTOLOGY.entity_types, ...own.entity_types], edge_types: [...FAKE_ONTOLOGY.edge_types, ...own.edge_types] });
    }
    // D-202: a page when one is asked, as the route pages the person's whole list (`pagedList.ts`).
    if (path === "/v1/investigations" && method === "GET") return json(res, 200, asTheRouteAnswers(path, target.searchParams, 200, person.cases));
    // The datasets of the person's unit (`list_datasets_route`): Load data's list to open on (FC14, R102).
    if (path === "/v1/datasets" && method === "GET") {
      return json(
        res,
        200,
        unitDatasetsOf(person).map((d) => ({ id: d.id, name: d.name, owning_unit: "unit-1", created_at: "2026-11-01T09:00:00Z", created_by: "admin-1", egress: "none", kind: "source", members: [], layer_of: null, highest_marking: null, promotion_policy: "author_promotes" })),
      );
    }
    if (path === "/v1/me/needs-you" && method === "GET") {
      return json(res, 200, {
        promotions_overdue: [],
        proposals: person.proposals ?? [],
        schedule_notices: [],
        schedule_notices_total: 0,
      });
    }
    // `StudioRecipeStore.list_all` and `get_authorized` read the person's own unit's pipelines (`/v1/me`'s), in the query itself.
    const inUnit = (r: Record<string, unknown>): boolean => r["owning_unit"] === undefined || r["owning_unit"] === "unit-1";
    let found = /^\/v1\/datasets\/([^/]+)\/ingest\/recipe-registry$/.exec(path);
    if (found && method === "GET") {
      // The right first: the real route's dependency runs before its handler, so a person without it learns nothing of the case.
      if (!has("edit_pipelines")) return json(res, 403, { detail: "Missing right: edit_pipelines" });
      const opened = visibleCase(decodeURIComponent(found[1] as string));
      if (!opened) return json(res, 404, { detail: "not_found" });
      const reach = new Set(opened.dataset_ids ?? []);
      const recipes = (person.pipelines ?? []).filter(inUnit);
      return json(
        res,
        200,
        (person.registryScope ?? "case") === "none"
          ? recipes
          : recipes.filter((r) => r["dataset_id"] === undefined || r["dataset_id"] === null || reach.has(String(r["dataset_id"]))),
      );
    }
    // 0.7.6 item 8.15 (`list_dataset_releases`), in the real route's order: the right (its dependency), then the dataset's gate.
    found = /^\/v1\/datasets\/([^/]+)\/releases$/.exec(path);
    if (found && method === "GET") {
      if (!has("edit_target_model")) return json(res, 403, { detail: { error: "right_required", right: "edit_target_model" } });
      const dataset = decodeURIComponent(found[1] as string);
      if (!visibleCase(dataset)) return json(res, 404, { detail: "not_found" });
      return json(res, 200, person.releases?.[dataset] ?? { releases: [], withheld: false });
    }
    found = /^\/v1\/datasets\/([^/]+)\/ingest\/recipes\/([^/]+)\/runs$/.exec(path);
    if (found && method === "GET") {
      if (!has("run_pipelines")) return json(res, 403, { detail: "Missing right: run_pipelines" });
      const opened = visibleCase(decodeURIComponent(found[1] as string));
      if (!opened) return json(res, 404, { detail: "not_found" });
      // The pipeline's own gate (`get_authorized_studio_recipe`): none, or another unit's, is refused alike (catch-up, 29 November 2026).
      const pipeline = decodeURIComponent(found[2] as string);
      if (!(person.pipelines ?? []).some((r) => r["recipe_id"] === pipeline)) return json(res, 404, { error: "studio_recipe_not_found" });
      return json(res, 200, person.runs?.[pipeline] ?? []);
    }
    // 0.7.6 item 8.14 (`undo_run`), in the real route's order: the right (its dependency), then the dataset, then the composite, then
    // the run ledger's own query (a run of the dataset and unit, else 404; a run whose counts are withheld, 403 in words).
    // 0.7.6 item 8.23 (`list_run_held_rows`), in the real route's order: the right, the dataset, then a run of the dataset (else 404).
    found = /^\/v1\/datasets\/([^/]+)\/runs\/([^/]+)\/held-rows$/.exec(path);
    if (found && method === "GET") {
      if (!has("read_held_rows")) return json(res, 403, { detail: { error: "right_required", right: "read_held_rows" } });
      const dataset = decodeURIComponent(found[1] as string);
      if (!visibleCase(dataset)) return json(res, 404, { detail: "not_found" });
      const runId = decodeURIComponent(found[2] as string);
      const inDataset = new Set((person.pipelines ?? []).filter(inUnit).filter((r) => r["dataset_id"] === undefined || r["dataset_id"] === dataset).map((r) => String(r["recipe_id"])));
      const known = Object.entries(person.runs ?? {}).filter(([pipeline]) => inDataset.has(pipeline)).flatMap(([, list]) => list as Record<string, unknown>[]).some((r) => r["run_id"] === runId);
      if (!known) return json(res, 404, { detail: "not_found" });
      return json(res, 200, { run_id: runId, ...(person.runHeldRows?.[runId] ?? { rows: [], withheld: false }) });
    }
    found = /^\/v1\/datasets\/([^/]+)\/runs\/([^/]+)\/undo$/.exec(path);
    if (found && method === "POST") {
      if (!has("revert_loads")) return json(res, 403, { detail: { error: "right_required", right: "revert_loads" } });
      const dataset = decodeURIComponent(found[1] as string);
      if (!visibleCase(dataset)) return json(res, 404, { detail: "not_found" });
      const runId = decodeURIComponent(found[2] as string);
      // 077 (D-284): the reason, trimmed, 1 to 500 characters, before the ledger is asked; else one 422 in the route's own words.
      let asked: unknown;
      try {
        asked = JSON.parse(body);
      } catch {
        asked = undefined;
      }
      const given = typeof asked === "object" && asked !== null ? (asked as Record<string, unknown>)["reason"] : undefined;
      const reason = typeof given === "string" ? given.trim() : "";
      if (reason.length < 1 || reason.length > 500) {
        return json(res, 422, { detail: { error: "undo_reason", detail: "Say why you are undoing this run, in 500 characters or fewer." } });
      }
      const inDataset = new Set((person.pipelines ?? []).filter(inUnit).filter((r) => r["dataset_id"] === undefined || r["dataset_id"] === dataset).map((r) => String(r["recipe_id"])));
      const run = Object.entries(person.runs ?? {})
        .filter(([pipeline]) => inDataset.has(pipeline))
        .flatMap(([, list]) => list as Record<string, unknown>[])
        .find((r) => r["run_id"] === runId);
      if (run === undefined) return json(res, 404, { detail: "not_found" });
      if (run["withheld"] === true) {
        return json(res, 403, { detail: { error: "undo_needs_clearance", detail: "This run loaded rows marked above your clearance, or restricted to another unit, so it can be undone only by someone who may read all of them." } });
      }
      const scripted = person.undo?.[runId];
      if (scripted !== undefined) return json(res, scripted.status, scripted.json);
      if (typeof run["undone_at"] === "string") {
        return json(res, 409, { detail: { error: "undo_refused", problems: ["it has already been undone"] } });
      }
      run["undone_by"] = person.id ?? "engineer-1";
      run["undone_at"] = "2026-12-18T10:00:00Z";
      run["undo_reason"] = reason;
      return json(res, 200, { run_id: runId, undone_at: run["undone_at"], words: "The run was undone." });
    }
    // 0.7.7 W9 (`allow_run_size`), in the real route's order: the right (its dependency), the dataset's gate, a composite or drawn
    // dataset, the run ledger's own query (a run of the dataset and unit, else 404; a run whose counts are withheld, 403 in words),
    // the pipeline as it was (409), then the claim: only while the run waits and no one has allowed it (409).
    found = /^\/v1\/datasets\/([^/]+)\/runs\/([^/]+)\/allow-size$/.exec(path);
    if (found && method === "POST") {
      if (!has("run_pipelines")) return json(res, 403, { detail: { error: "right_required", right: "run_pipelines" } });
      const dataset = decodeURIComponent(found[1] as string);
      if (!visibleCase(dataset)) return json(res, 404, { detail: "not_found" });
      if (person.datasetKind === "composite") return json(res, 409, { error: "composite_read_only", detail: COMPOSITE_WORDS });
      if (person.datasetKind === "drawn") return json(res, 409, { error: "drawn_not_loaded", detail: DRAWN_WORDS });
      const runId = decodeURIComponent(found[2] as string);
      const inDataset = new Set((person.pipelines ?? []).filter(inUnit).filter((r) => r["dataset_id"] === undefined || r["dataset_id"] === dataset).map((r) => String(r["recipe_id"])));
      const owner = Object.entries(person.runs ?? {}).find(([pipeline, list]) => inDataset.has(pipeline) && (list as Record<string, unknown>[]).some((r) => r["run_id"] === runId));
      const list = owner?.[1] as Record<string, unknown>[] | undefined;
      const run = list?.find((r) => r["run_id"] === runId);
      if (owner === undefined || list === undefined || run === undefined) return json(res, 404, { detail: "not_found" });
      if (run["withheld"] === true) {
        return json(res, 403, { detail: { error: "allow_size_needs_clearance", detail: "This run read rows marked above your clearance, or restricted to another unit, so it can be started again only by someone who may read all of them." } });
      }
      const scripted = person.allowSize?.[runId];
      if (scripted !== undefined) return json(res, scripted.status, scripted.json);
      if (run["outcome"] !== "waiting" || typeof run["size_allowed_by"] === "string") {
        return json(res, 409, { detail: { error: "run_not_waiting", detail: "This run is not waiting for its size, or someone has already started it again." } });
      }
      run["size_allowed_by"] = person.id ?? "engineer-1";
      run["size_allowed_at"] = "2026-12-22T10:00:00Z";
      const again = runId + "-again";
      list.unshift({ run_id: again, trigger: "manual", slot: null, started_at: "2026-12-22T10:00:00Z", finished_at: "2026-12-22T10:01:00Z", outcome: "succeeded", run_as: person.id ?? "engineer-1", withheld: false, rows_read: 900, nodes_created: 300, nodes_referenced: 0, edges_created: 400, rows_rejected: 0, rows_held: 0, load_id: "load-" + again, failure: null, file: null, metering: null, run_number: Math.max(0, ...list.map((r) => Number(r["run_number"] ?? 0))) + 1 });
      return json(res, 200, { load_id: "load-" + again, recipe_id: owner[0], recipe_version: 2, rows_read: 900 });
    }
    // The dataset's own load rules (0.7.6 item 8.13), read and set, in the real routes' order.
    found = /^\/v1\/datasets\/([^/]+)\/load-rules$/.exec(path);
    if (found && answerDatasetLoadRules(res, { method, caseId: decodeURIComponent(found[1] as string), body, person, has, visibleCase })) return;
    found = /^\/v1\/datasets\/([^/]+)\/ingest\/recipes\/([^/]+)\/checks$/.exec(path);
    // A pipeline's load rules, read and saved, in the real routes' order (slice CK1).
    if (
      found &&
      answerLoadRules(res, {
        method,
        caseId: decodeURIComponent(found[1] as string),
        recipeId: decodeURIComponent(found[2] as string),
        body,
        person,
        has,
        visibleCase,
      })
    )
      return;
    // 0.7.6 item 8.21 (`rename_pipeline`), in the real route's order: the right, the dataset, a pipeline of it the person may see (else
    // 404), a name of one line of 1 to 200 characters (else 422), then a draft (else 409); the label stored.
    found = /^\/v1\/datasets\/([^/]+)\/ingest\/recipes\/([^/]+)\/label$/.exec(path);
    if (found && method === "PUT") {
      if (!has("edit_pipelines")) return json(res, 403, { detail: { error: "right_required", right: "edit_pipelines" } });
      const dataset = decodeURIComponent(found[1] as string);
      if (!visibleCase(dataset)) return json(res, 404, { detail: "not_found" });
      const recipe = (person.pipelines ?? []).find((r) => r["recipe_id"] === decodeURIComponent(found?.[2] as string) && (r["dataset_id"] === undefined || r["dataset_id"] === dataset));
      if (recipe === undefined) return json(res, 404, { detail: "not_found" });
      let sent: unknown;
      try {
        sent = JSON.parse(body);
      } catch {
        sent = undefined;
      }
      const label = typeof (sent as { label?: unknown } | undefined)?.label === "string" ? (sent as { label: string }).label.trim() : "";
      if (label === "" || label.length > 200 || /[\r\n]/.test(label)) return json(res, 422, { detail: [{ loc: ["body", "label"], msg: "not one line" }] });
      if (recipe["status"] !== "draft") return json(res, 409, { detail: { error: "not_a_draft" } });
      recipe["label"] = label;
      return json(res, 200, { recipe_id: recipe["recipe_id"], version: recipe["version"], label });
    }
    // A pipeline's Test, in the real route's order (slice IS5g1).
    found = /^\/v1\/datasets\/([^/]+)\/ingest\/recipes\/([^/]+)\/verify$/.exec(path);
    if (
      found &&
      answerVerify(res, {
        method,
        caseId: decodeURIComponent(found[1] as string),
        recipeId: decodeURIComponent(found[2] as string),
        person,
        has,
        visibleCase,
      })
    )
      return;
    // A deployed pipeline's external orchestration and its dataset's quota, in the real routes' order (slice IS5d5).
    found = /^\/v1\/datasets\/([^/]+)\/ingest\/recipes\/([^/]+)\/(owned-externally|quota)$/.exec(path);
    if (
      found &&
      answerExternal(res, {
        method,
        caseId: decodeURIComponent(found[1] as string),
        recipeId: decodeURIComponent(found[2] as string),
        route: found[3] as string,
        body,
        person,
        has,
        visibleCase,
      })
    )
      return;
    // A deployed pipeline's schedule, its pause and resume, and the schedule's preview, in the real routes' order (slice IS5e2).
    if (path === "/v1/ingest/schedule-preview" && answerPreview(res, method, body, has)) return;
    found = /^\/v1\/datasets\/([^/]+)\/ingest\/recipes\/([^/]+)\/schedule(?:\/(pause|resume))?$/.exec(path);
    if (
      found &&
      answerSchedule(res, {
        method,
        caseId: decodeURIComponent(found[1] as string),
        recipeId: decodeURIComponent(found[2] as string),
        action: found[3] ?? "",
        body,
        person,
        has,
        visibleCase,
        via: target.searchParams.get("via"),
      })
    )
      return;
    found = /^\/v1\/datasets\/([^/]+)\/ingest\/recipes\/([^/]+)$/.exec(path);
    if (found && method === "GET" && seedOf(person).drafts.length === 0 && connectWorldOf(person).drafts[decodeURIComponent(found[2] as string)] === undefined) {
      // (The merge of IS4a and IS5g1: a person seeded with publish drafts, `publishConduit.ts`, is answered by `answerPublish` below;
      // and of IS4a and IS5f1, EDIT1's catch-up of 30 November 2026: a Connect draft, `connectConduit.ts`, by `answerConnect`.)
      // One pipeline's own read (`get_studio_recipe_draft`), in the real order: the right, then the case, then the pipeline, which
      // another unit's, one of a dataset the case does not read and one that does not exist are all 404.
      if (!has("edit_pipelines")) return json(res, 403, { detail: "Missing right: edit_pipelines" });
      const opened = visibleCase(decodeURIComponent(found[1] as string));
      if (!opened) return json(res, 404, { detail: "not_found" });
      const id = decodeURIComponent(found[2] as string);
      const reach = new Set(opened.dataset_ids ?? []);
      const versions = [...(person.pipelines ?? []), ...(person.writtenSinceList ?? [])]
        .filter((r) => r["recipe_id"] === id && inUnit(r))
        .filter((r) => r["dataset_id"] === undefined || r["dataset_id"] === null || reach.has(String(r["dataset_id"])))
        .sort((a, b) => Number(b["version"] ?? 0) - Number(a["version"] ?? 0));
      const latest = versions[0];
      if (!latest || (person.recipesDenied ?? []).includes(id)) return json(res, 404, { detail: "Not Found" });
      return json(res, 200, { ...latest, pipeline: latest["pipeline"] ?? canonicalChain(latest) });
    }
    found = /^\/v1\/datasets\/([^/]+)\/ingest\/recipes\/([^/]+)(?:\/(publish|run|versions))?$/.exec(path);
    // A pipeline's draft read, its deploy, its run (slice IS5e1) and its reopening as a new version (slice IS5e3), in the real routes' order.
    if (
      found &&
      answerPublish(res, {
        method,
        caseId: decodeURIComponent(found[1] as string),
        recipeId: decodeURIComponent(found[2] as string),
        action: found[3] ?? "",
        body,
        person,
        has,
        visibleCase,
        via: target.searchParams.get("via"),
      })
    )
      return;
    // A dataset's removed cases' layers: the list, a merge through its grant, and a delete after its dry run (slice IS5d3b).
    found =
      /^\/v1\/datasets\/([^/]+)\/removed-cases(?:\/([^/]+)\/(merge-sheet|delete\/dry-run|layer))?$/.exec(path) ??
      /^\/v1\/datasets\/([^/]+)\/(layer-merges)\/([^/]+)$/.exec(path);
    if (found) {
      const grant = found[2] === "layer-merges";
      const step = grant ? "grant" : found[3] === undefined ? "list" : found[3] === "merge-sheet" ? "open" : found[3] === "layer" ? "delete" : "dry-run";
      if (
        answerRemovedLayers(res, {
          method,
          datasetId: decodeURIComponent(found[1] as string),
          route: step,
          caseId: grant || found[2] === undefined ? "" : decodeURIComponent(found[2]),
          grantId: grant ? decodeURIComponent(found[3] as string) : "",
          body,
          person,
          has,
          visibleDataset,
        })
      )
        return;
    }
    // A drawn dataset's merge: its targets, its sheet, its dry run and the merge, in the real routes' order (slice IS5d4).
    found = /^\/v1\/datasets\/([^/]+)\/(merge-targets|merge-sheet|merges\/dry-run|merges)$/.exec(path);
    if (
      found &&
      answerDrawnMerge(res, {
        method,
        datasetId: decodeURIComponent(found[1] as string),
        route: found[2] as string,
        query: target.searchParams,
        body,
        person,
        has,
        visibleDataset,
      })
    )
      return;
    // A dataset's analyst promotions, a promotion's details and its decision, in the real routes' order (slice IS5d3a).
    found = /^\/v1\/datasets\/([^/]+)\/promotions(?:\/([^/]+)(?:\/(decision))?)?$/.exec(path);
    if (
      found &&
      answerPromotions(res, {
        method,
        datasetId: decodeURIComponent(found[1] as string),
        promotionId: found[2] === undefined ? "" : decodeURIComponent(found[2]),
        action: found[3] ?? "",
        body,
        person,
        has,
        visibleDataset,
      })
    )
      return;
    // The handling scheme (any signed-in person), and a source's governance edit and default marking, in the real routes' order (IS5b3).
    if (path === "/v1/handling-scheme" && method === "GET") return json(res, 200, SCHEME);
    // `GET /v1/markings` (UX21 M8, `markings_route`): any signed-in person; the list's markings not retired, at or below their clearance.
    if (path === "/v1/markings" && method === "GET") {
      if (person.markingsAnswer !== undefined) return json(res, person.markingsAnswer.status, person.markingsAnswer.body);
      return json(res, 200, { markings: markingChoicesFor(person.clearance ?? "OFFICIAL", person.retiredMarkings ?? []) });
    }
    // 0.7.6 item 8.20 (`add_pipeline_from_source`), in the real route's order: the right, then the dataset, then a source of the dataset
    // the person may read (else 404, as a missing one), then a profiled one (409 in the route's words); a draft's id and label answered.
    found = /^\/v1\/datasets\/([^/]+)\/sources\/([^/]+)\/pipelines$/.exec(path);
    if (found && method === "POST") {
      if (!has("edit_pipelines")) return json(res, 403, { detail: { error: "right_required", right: "edit_pipelines" } });
      const dataset = decodeURIComponent(found[1] as string);
      if (!visibleCase(dataset)) return json(res, 404, { detail: "not_found" });
      const sourceId = decodeURIComponent(found[2] as string);
      const source = (person.sources ?? []).find((s) => s["id"] === sourceId && (s["dataset_id"] === undefined || s["dataset_id"] === dataset));
      if (source === undefined) return json(res, 404, { detail: "not_found" });
      if (typeof source["profiled_at"] !== "string") {
        return json(res, 409, { detail: { error: "source_not_profiled", detail: "Open the source and read its profile, then add a pipeline from it." } });
      }
      // The body is the request's text (hand-off 043: a string is no `{ label }`; `tsc --noEmit` said so): parsed, as 8.21's route does.
      let sent: unknown;
      try {
        sent = JSON.parse(body);
      } catch {
        sent = undefined;
      }
      const given = (sent as { label?: unknown } | undefined)?.label;
      const label = typeof given === "string" ? given : String(source["name"] ?? "New pipeline");
      return json(res, 201, { recipe_id: "r-added", version: 1, label });
    }
    found = /^\/v1\/datasets\/([^/]+)\/sources\/([^/]+)\/(governance|default-marking)$/.exec(path);
    if (
      found &&
      answerGovernance(res, {
        method,
        dataset: decodeURIComponent(found[1] as string),
        sourceId: decodeURIComponent(found[2] as string),
        route: found[3] as string,
        body,
        person,
        clearance: person.clearance ?? "OFFICIAL",
        retired: person.retiredMarkings ?? [],
        has,
        visibleDataset,
        compositeWords: COMPOSITE_WORDS,
      })
    )
      return;
    // Connect: the connectors, the case's files on the server, and a pipeline draft's own settings, in the real routes' order (IS5f1).
    if (answerConnect(res, { method, path, body, query: target.searchParams, person, has, visibleCase: (id) => visibleCase(id) !== undefined, compositeWords: COMPOSITE_WORDS })) return;
    // The Model page's lists fake (IS2c2, below) answers three of the same real routes as IS5c2's and IS5b4's fakes, with the same
    // refusals in the same order: a dataset seeded in it is answered by it, and every other by theirs.
    const listsPath = /^\/v1\/datasets\/([^/]+)\/(?:reference-lists|source-files)/.exec(path);
    const listsId = listsPath ? decodeURIComponent(listsPath[1] as string) : undefined;
    if (listsId !== undefined && (fake.lists.own.has(listsId) || fake.lists.subscribed.has(listsId) || fake.lists.files.has(listsId))) {
      const modelAsked = { path, method, body, personId: person.id, has: (right: string) => has(right), visibleDataset, composite: person.datasetKind === "composite", compositeWords: COMPOSITE_WORDS, proposals: fake.proposals, json };
      if (answerModelLists(res, { ...modelAsked, models: fake.models, live: fake.makeLive, lists: fake.lists })) return;
    }
    // Managing the screening lists, and a dataset's own list rows, in the real routes' order (IS5c2).
    if (answerManage(res, { method, path, body, person, has, visibleDataset, compositeWords: COMPOSITE_WORDS, drawnWords: DRAWN_WORDS })) return;
    // The screening lists and a dataset's subscriptions to them, in the real routes' order (IS5c1).
    if (answerLists(res, { method, path, person, has, query: target.searchParams, visibleDataset, compositeWords: COMPOSITE_WORDS, drawnWords: DRAWN_WORDS })) return;
    // Registering a source, and the connections and files its steps offer, in the real routes' order (IS5b4).
    if (answerRegister(res, { method, path, body, person, has, visibleDataset, compositeWords: COMPOSITE_WORDS, drawnWords: DRAWN_WORDS })) return;
    found = /^\/v1\/datasets\/([^/]+)\/sources((?:\/[^/]+)*)$/.exec(path);
    // A dataset's sources and one source's reads and refresh, in the real routes' order (slices IS5b1 and IS5b2).
    if (
      found &&
      answerSources(res, {
        method,
        rest: found[2] ?? "",
        dataset: decodeURIComponent(found[1] as string),
        body,
        has,
        visibleDataset,
        datasetKind: person.datasetKind,
        compositeWords: COMPOSITE_WORDS,
        drawnWords: DRAWN_WORDS,
        principalId: person.id ?? "analyst-1",
        sources: person.sources,
      })
    )
      return;
    found = /^\/v1\/datasets\/([^/]+)\/release$/.exec(path);
    if (found && method === "GET") {
      const dataset = decodeURIComponent(found[1] as string);
      if (!visibleDataset(dataset)) return json(res, 404, { detail: "Not Found" });
      if (!has("edit_target_model", "publish_pipelines")) {
        return json(res, 403, { detail: "Missing right: edit_target_model, publish_pipelines" });
      }
      const name = target.searchParams.get("name");
      const version = target.searchParams.get("version");
      const absent = [name === null ? "name" : "", version === null ? "version" : ""].filter(Boolean);
      if (absent.length > 0) return json(res, 422, missing(absent));
      if ((name as string).length < 1 || (name as string).length > 253 || (version as string).length < 1 || (version as string).length > 64) {
        return json(res, 422, {
          detail: [{ type: "string_too_long", loc: ["query", (name as string).length > 253 ? "name" : "version"], msg: "String should have at most 253 characters" }],
        });
      }
      if (!K8S_NAME.test(name as string)) {
        return json(res, 422, { error: "release_refused", problems: [`the release name "${name}" is not a name Kubernetes takes`] });
      }
      return json(res, 200, { files: EXPORT_FILES, left_out: person.leftOut ?? 0 });
    }
    found = /^\/v1\/datasets\/([^/]+)\/release\/import$/.exec(path);
    if (found && method === "POST") {
      const dataset = decodeURIComponent(found[1] as string);
      if (!visibleDataset(dataset)) return json(res, 404, { detail: "Not Found" });
      if (!has("edit_target_model", "edit_pipelines")) {
        return json(res, 403, { detail: "Missing right: edit_target_model, edit_pipelines" });
      }
      if (person.datasetKind === "composite") {
        return json(res, 409, { error: "composite_read_only", detail: COMPOSITE_WORDS });
      }
      if (person.datasetKind === "drawn") return json(res, 409, { error: "drawn_not_loaded", detail: DRAWN_WORDS });
      const dry = target.searchParams.get("dry_run");
      if (dry !== "true" && dry !== "false") return json(res, 422, missing(["dry_run"]));
      const replace = target.searchParams.get("replace_own_draft");
      if (replace !== null && !/^\d+$/.test(replace)) {
        return json(res, 422, { detail: [{ type: "int_parsing", loc: ["query", "replace_own_draft"], msg: "not an integer" }] });
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(body);
      } catch {
        parsed = undefined;
      }
      const files = (parsed as { files?: unknown } | undefined)?.files;
      if (
        typeof files !== "object" ||
        files === null ||
        Object.values(files).some((text) => typeof text !== "string")
      ) {
        return json(res, 422, { detail: [{ type: "missing", loc: ["body", "files"], msg: "Field required" }] });
      }
      const bundle = files as Record<string, string>;
      const dryRun = dry === "true";
      if (!("release.yaml" in bundle)) {
        return json(res, 422, { dry_run: dryRun, items: [], refused: ["release.yaml is missing from the folder"], missing_connections: [], notes: [] });
      }
      if (person.ownDraft !== undefined && replace !== String(person.ownDraft)) {
        return json(res, 422, {
          dry_run: dryRun,
          items: [],
          refused: [`the domain model has your own in-progress draft (version ${person.ownDraft}): importing replaces it`],
          missing_connections: [],
          notes: [],
          replaces_own_draft: true,
          own_draft_version: person.ownDraft,
        });
      }
      if (!dryRun && fake.refuseNextWrite) {
        const words = fake.refuseNextWrite;
        fake.refuseNextWrite = undefined;
        return json(res, 422, { dry_run: false, items: [], refused: words, missing_connections: [], notes: [], replaces_own_draft: false });
      }
      if (!dryRun) fake.written.push({ dataset, files: bundle, replace });
      const items: { role: string; name: string; action: string }[] = [
        { role: "pipeline", name: "Wing phone calls", action: person.ownDraft === undefined ? "new_draft" : "replaces_draft" },
      ];
      return json(res, 200, {
        dry_run: dryRun,
        items,
        refused: [],
        missing_connections: dryRun ? ["warehouse-read"] : [],
        notes: dryRun ? ["the release was made for version 1"] : [],
        replaces_own_draft: person.ownDraft !== undefined,
        ...(person.ownDraft === undefined ? {} : { own_draft_version: person.ownDraft }),
      });
    }
    found = /^\/v1\/datasets\/([^/]+)\/model(\/draft)?$/.exec(path);
    if (found && (path.endsWith("/model") ? method === "GET" : ["POST", "PUT", "DELETE"].includes(method))) {
      // The route's own dependencies, in the order the real app runs them: the right, then the dataset.
      if (!has("edit_target_model")) return json(res, 403, { detail: "Missing right: edit_target_model" });
      const dataset = decodeURIComponent(found[1] as string);
      if (!visibleDataset(dataset)) return json(res, 404, { detail: "Not Found" });
      const state = fake.models.get(dataset) ?? { live: null, draft: null };
      fake.models.set(dataset, state);
      const me = person.id ?? "analyst-1";
      if (method === "GET") return json(res, 200, { live: state.live, draft: state.draft });
      const refuse = (detail: string): void => json(res, 409, { error: "model_refused", detail });
      if (method === "POST") {
        if (state.draft) return refuse(MODEL_WORDS.second(state.draft.version));
        state.draft = {
          dataset_id: dataset,
          version: (state.live?.version ?? 0) + 1,
          state: "draft",
          packs: { ...(state.live?.packs ?? {}) },
          extensions: [...(state.live?.extensions ?? [])],
          reference_lists: [...(state.live?.reference_lists ?? [])],
          created_at: new Date().toISOString(),
          created_by: me,
          made_live_at: null,
          made_live_by: null,
          reverted_from: null,
          revision: freshRevision(),
        };
        return json(res, 201, state.draft);
      }
      let expected: number | undefined;
      let expectedRevision: string | undefined;
      let content: { packs?: unknown; extensions?: unknown; reference_lists?: unknown } = {};
      if (method === "PUT") {
        let parsed: unknown;
        try {
          parsed = JSON.parse(body);
        } catch {
          return json(res, 422, { detail: [{ type: "json_invalid", loc: ["body"], msg: "JSON decode error" }] });
        }
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          return json(res, 422, { detail: [{ type: "model_attributes_type", loc: ["body"], msg: "Input should be a valid dictionary" }] });
        }
        const given = parsed as Record<string, unknown>;
        const problems: unknown[] = [];
        for (const key of Object.keys(given)) {
          if (!["packs", "extensions", "reference_lists", "expected_version", "expected_revision"].includes(key)) {
            problems.push({ type: "extra_forbidden", loc: ["body", key], msg: "Extra inputs are not permitted" });
          }
        }
        const version = given["expected_version"];
        if (version === undefined) problems.push({ type: "missing", loc: ["body", "expected_version"], msg: "Field required" });
        else if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
          problems.push({ type: "greater_than_equal", loc: ["body", "expected_version"], msg: "Input should be a valid integer, greater than or equal to 1" });
        }
        const packs = given["packs"] ?? {};
        if (typeof packs !== "object" || packs === null || Array.isArray(packs)) {
          problems.push({ type: "dict_type", loc: ["body", "packs"], msg: "Input should be a valid dictionary" });
        } else {
          for (const [pack, pinned] of Object.entries(packs)) {
            if (!["fibo", "niem", "stix"].includes(pack)) problems.push({ type: "literal_error", loc: ["body", "packs", pack], msg: "Input should be 'fibo', 'niem' or 'stix'" });
            else if (typeof pinned !== "number" || !Number.isInteger(pinned)) problems.push({ type: "int_type", loc: ["body", "packs", pack], msg: "Input should be a valid integer" });
          }
        }
        if (given["extensions"] !== undefined && !Array.isArray(given["extensions"])) {
          problems.push({ type: "list_type", loc: ["body", "extensions"], msg: "Input should be a valid list" });
        }
        const lists = given["reference_lists"];
        if (lists !== undefined && (!Array.isArray(lists) || lists.some((id) => typeof id !== "string"))) {
          problems.push({ type: "list_type", loc: ["body", "reference_lists"], msg: "Input should be a valid list of strings" });
        }
        const revision = given["expected_revision"];
        if (revision !== undefined && revision !== null && (typeof revision !== "string" || revision === "" || revision.length > 64)) {
          problems.push({ type: "string_too_short", loc: ["body", "expected_revision"], msg: "Input should be a string of 1 to 64 characters" });
        }
        if (problems.length > 0) return json(res, 422, { detail: problems });
        expected = version as number;
        if (typeof revision === "string") expectedRevision = revision;
        content = { packs: given["packs"] ?? {}, extensions: given["extensions"] ?? [], reference_lists: given["reference_lists"] ?? [] };
      } else {
        const asked = target.searchParams.get("expected_version");
        if (asked === null) return json(res, 422, missing(["expected_version"]));
        if (!/^\d+$/.test(asked) || Number(asked) < 1) {
          return json(res, 422, { detail: [{ type: "int_parsing", loc: ["query", "expected_version"], msg: "Input should be a valid integer, greater than or equal to 1" }] });
        }
        expected = Number(asked);
        const revision = target.searchParams.get("expected_revision");
        if (revision !== null) {
          if (revision === "" || revision.length > 64) return json(res, 422, { detail: [{ type: "string_too_short", loc: ["query", "expected_revision"], msg: "Input should be a string of 1 to 64 characters" }] });
          expectedRevision = revision;
        }
      }
      const draft = state.draft;
      if (fake.nextOtherConflict !== undefined) {
        const words = fake.nextOtherConflict;
        fake.nextOtherConflict = undefined;
        return json(res, 409, { error: "owner_needed", detail: words });
      }
      if (fake.nextModelRefusal !== undefined) {
        const words = fake.nextModelRefusal;
        fake.nextModelRefusal = undefined;
        return refuse(words);
      }
      if (draft === null) return refuse(method === "PUT" ? MODEL_WORDS.noDraftToSave : MODEL_WORDS.noDraftToDiscard);
      const opened = openedWords(draft.created_at);
      // The creator first, then the version: the store's own order. The words name who holds it and none of what is in it.
      if (draft.created_by !== me) return refuse(MODEL_WORDS.notCreator(draft.version, draft.created_by, opened));
      if (expected !== draft.version) return refuse(MODEL_WORDS.stale(expected, draft.version, opened));
      // The version alone cannot tell two copies of one draft apart (a save keeps it; a discard and a new draft reuse it).
      if (expectedRevision !== undefined && expectedRevision !== draft.revision) return refuse(MODEL_WORDS.outOfDate(draft.version, opened));
      if (method === "DELETE") {
        state.draft = null;
        res.writeHead(204);
        res.end();
        return;
      }
      // Before the ends' check, as the store orders its rules: an entity type removed from under a link type is named as in use.
      const inUse = typeInUseRefusal(draft.extensions, content.extensions as Record<string, unknown>[], (person.pipelines ?? []).filter((p) => p["dataset_id"] === dataset), Number(draft.version), person.typeItems ?? []);
      if (inUse !== null) return json(res, 409, { error: "model_refused", ...inUse });
      const endWords = linkEndRefusal(state.live?.extensions ?? [], content.extensions as Record<string, unknown>[]);
      if (endWords !== null) return refuse(endWords);
      state.draft = { ...draft, revision: freshRevision(), packs: content.packs as Record<string, number>, extensions: content.extensions as Record<string, unknown>[], reference_lists: content.reference_lists as string[] };
      return json(res, 200, state.draft);
    }
    found = /^\/v1\/datasets\/([^/]+)\/run-order$/.exec(path);
    if (found && (method === "GET" || method === "PUT")) {
      // The route's own dependencies, in the order the real app runs them: the right, then the dataset, then the body.
      if (!has("edit_pipelines")) return json(res, 403, { detail: "Missing right: edit_pipelines" });
      const dataset = decodeURIComponent(found[1] as string);
      if (!visibleDataset(dataset)) return json(res, 404, { detail: "Not Found" });
      // The pipelines the person may see in this dataset, as `StudioRecipeStore.list_all` and `pipelines_of` give them.
      const mine = new Map<string, { label: string; deployed: boolean }>();
      for (const r of person.pipelines ?? []) {
        if (r["dataset_id"] !== dataset || r["status"] === "superseded") continue;
        mine.set(String(r["recipe_id"]), { label: String(r["label"] ?? ""), deployed: r["status"] === "published" });
      }
      const stored = fake.orders.get(dataset);
      const view = (order: FakeOrder | undefined): unknown => {
        const entries: { pipeline_id: string; runs_after: string[] }[] = [];
        for (const [pipeline, after] of Object.entries(order?.runs_after ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))) {
          const everything = person.orderScope === "none";
          if (!everything && !mine.has(pipeline)) continue;
          const kept = [...new Set(everything ? after : after.filter((q) => mine.has(q)))];
          if (kept.length > 0) entries.push({ pipeline_id: pipeline, runs_after: kept });
        }
        return order === undefined
          ? { dataset_id: dataset, version: 0, saved_by: null, saved_at: null, entries: [] }
          : { dataset_id: dataset, version: order.version, saved_by: order.saved_by, saved_at: order.saved_at, entries };
      };
      if (method === "GET") return json(res, 200, view(stored));
      if (fake.failNextOrderSave) {
        fake.failNextOrderSave = false;
        return json(res, 500, { detail: "Internal Server Error" });
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(body);
      } catch {
        return json(res, 422, { detail: [{ type: "json_invalid", loc: ["body"], msg: "JSON decode error" }] });
      }
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return json(res, 422, { detail: [{ type: "model_attributes_type", loc: ["body"], msg: "Input should be a valid dictionary" }] });
      }
      const given = parsed as Record<string, unknown>;
      const problems: unknown[] = [];
      for (const key of Object.keys(given)) {
        if (key !== "expected_version" && key !== "entries") problems.push({ type: "extra_forbidden", loc: ["body", key], msg: "Extra inputs are not permitted" });
      }
      const number = given["expected_version"];
      if (number === undefined) problems.push({ type: "missing", loc: ["body", "expected_version"], msg: "Field required" });
      else if (typeof number !== "number" || !Number.isInteger(number) || number < 0) {
        problems.push({ type: "greater_than_equal", loc: ["body", "expected_version"], msg: "Input should be a valid integer, greater than or equal to 0" });
      }
      const entries = given["entries"];
      const links: Record<string, string[]> = {};
      if (!Array.isArray(entries)) problems.push({ type: "list_type", loc: ["body", "entries"], msg: "Input should be a valid list" });
      else {
        for (const [i, entry] of entries.entries()) {
          const e = entry as { pipeline_id?: unknown; runs_after?: unknown } | null;
          const after = e?.runs_after ?? [];
          if (typeof e !== "object" || e === null || typeof e.pipeline_id !== "string" || e.pipeline_id === "" || !Array.isArray(after) || after.some((q) => typeof q !== "string")) {
            problems.push({ type: "value_error", loc: ["body", "entries", i], msg: "Not an entry" });
            continue;
          }
          if (e.pipeline_id in links) problems.push({ type: "value_error", loc: ["body", "entries"], msg: "Value error, entries: each pipeline is given once" });
          links[e.pipeline_id] = [...new Set(after as string[])];
        }
      }
      if (problems.length > 0) return json(res, 422, { detail: problems });
      // The store's own refusals: a name the person may not use (one set of words for every reason), then a cycle among what they see.
      const named = Object.entries(links).flatMap(([p, after]) => [p, ...after]);
      if (named.some((p) => !mine.has(p))) return json(res, 422, { error: "run_order_refused", detail: ORDER_WORDS.notThisDatasets });
      const nonEmpty = Object.fromEntries(Object.entries(links).filter(([, after]) => after.length > 0));
      const cycle = inACycle(nonEmpty);
      if (cycle.size > 0) {
        const labels = [...new Set([...cycle].map((p) => mine.get(p)?.label ?? ""))].sort((a, b) => a.localeCompare(b));
        return json(res, 422, { error: "run_order_cycle", detail: ORDER_WORDS.cycle(labels) });
      }
      const now = stored?.version ?? 0;
      if (number !== now) {
        return json(res, 409, { error: "run_order_refused", detail: ORDER_WORDS.stale(number as number, now, stored?.saved_by ?? "", stored === undefined ? "" : openedWords(stored.saved_at)) });
      }
      // What the person cannot see stays: a stored link naming a pipeline they may not see is kept as it was.
      const kept: Record<string, string[]> = {};
      for (const [p, after] of Object.entries(stored?.runs_after ?? {})) {
        const unseen = after.filter((q) => !mine.has(p) || !mine.has(q));
        if (unseen.length > 0) kept[p] = unseen;
      }
      for (const [p, after] of Object.entries(nonEmpty)) kept[p] = [...new Set([...after, ...(kept[p] ?? [])])];
      const saved: FakeOrder = { version: now + 1, saved_by: person.id ?? "analyst-1", saved_at: new Date().toISOString(), runs_after: kept };
      fake.orders.set(dataset, saved);
      return json(res, 200, view(saved));
    }
    // The proposed link types (slice IS2d), refused in the real routes' order: `modelProposalsConduit.ts`.
    const asked = {
      path,
      method,
      body,
      personId: person.id,
      has: (right: string) => has(right),
      visibleDataset,
      composite: person.datasetKind === "composite",
      compositeWords: COMPOSITE_WORDS,
      proposals: fake.proposals,
      json,
    };
    if (answerProposals(res, asked)) return;
    // 0.7.6 item P.B: the probable-match rules, refused in the real routes' order: `probableMatchConduit.ts`.
    if (answerProbableMatchRules(res, { ...asked, matchRules: fake.matchRules })) return;
    // *Make live* (slice IS2b), refused in the real routes' order: `modelLiveConduit.ts`.
    if (answerMakeLive(res, { ...asked, models: fake.models, live: fake.makeLive })) return;
    // A dataset's reference lists (slice IS2c2), refused in the real routes' order: `modelLiveConduit.ts`.
    if (answerModelLists(res, { ...asked, models: fake.models, live: fake.makeLive, lists: fake.lists })) return;
    // The whole-dataset load's start, as its dataset twin (`POST /v1/datasets/{dataset}/loads`; FC14): `run_pipelines`, then the
    // dataset's own gate (404 `not_found`, another unit's as one that does not exist), then its composite and drawn refusals.
    found = /^\/v1\/datasets\/([^/]+)\/loads$/.exec(path);
    if (found && method === "POST") {
      if (!has("run_pipelines")) return json(res, 403, { detail: { error: "right_required", right: "run_pipelines" } });
      const dataset = decodeURIComponent(found[1] as string);
      if (visibleCase(dataset) === undefined) return json(res, 404, { detail: "not_found" });
      if (person.datasetKind === "composite") return json(res, 409, { error: "composite_read_only", detail: COMPOSITE_WORDS });
      if (person.datasetKind === "drawn") return json(res, 409, { error: "drawn_not_loaded", detail: DRAWN_WORDS });
      let parsed: unknown;
      try {
        parsed = JSON.parse(body);
      } catch {
        return json(res, 422, { detail: [{ type: "json_invalid", loc: ["body"], msg: "JSON decode error" }] });
      }
      const given = (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : {}) as Record<string, unknown>;
      const number = given["expected_order_version"];
      if (Object.keys(given).some((k) => k !== "expected_order_version") || typeof number !== "number" || !Number.isInteger(number) || number < 0) {
        return json(res, 422, { detail: [{ type: "int_type", loc: ["body", "expected_order_version"], msg: "Input should be a valid integer" }] });
      }
      const now = fake.orders.get(dataset)?.version ?? 0;
      if (number !== now) {
        return json(res, 409, {
          error: "run_order_refused",
          detail: `you meant version ${number} of the run order, but it is now version ${now}: read it again before loading the dataset`,
        });
      }
      if (fake.nextLoadRefusal !== undefined) {
        const refusal = fake.nextLoadRefusal;
        fake.nextLoadRefusal = undefined;
        return json(res, refusal.status, { error: refusal.error, detail: refusal.detail });
      }
      const loadId = `load-${fake.loads.size + 1}`;
      fake.loads.set(loadId, {
        dataset,
        hiddenFrom: new Set(),
        report: {
          load_id: loadId,
          dataset_id: dataset,
          started_by: person.id ?? "analyst-1",
          started_at: new Date().toISOString(),
          finished_at: null,
          order_version: now,
          order_stored: now > 0,
          order_words: now > 0 ? `The pipelines ran in version ${now} of the run order.` : "No run order was stored, so the pipelines ran one at a time by name.",
          status: "running",
          status_words: "Running",
          ran: 0,
          failed: 0,
          not_run: 0,
          summary_words: "0 ran, 0 failed, 0 not run",
          where_it_stopped: [],
          steps: [],
        },
      });
      return json(res, 202, { load_id: loadId, status: "running" });
    }
    // FC15: a dataset's provenance report, as `dataset_provenance_route` answers: `edit_pipelines` first (its dependency), then the
    // dataset's gate (404 for another unit's, one denied, or one that does not exist), then the period (FastAPI's 422).
    found = /^\/v1\/datasets\/([^/]+)\/provenance$/.exec(path);
    if (found && method === "GET") {
      if (!has("edit_pipelines")) return json(res, 403, { detail: { error: "right_required", right: "edit_pipelines" } });
      const dataset = decodeURIComponent(found[1] as string);
      if (!visibleDataset(dataset)) return json(res, 404, { detail: "not_found" });
      const period = target.searchParams.get("period") ?? "30d";
      if (!["7d", "30d", "all"].includes(period)) return json(res, 422, { detail: [{ type: "literal_error", loc: ["query", "period"] }] });
      return json(res, 200, person.provenance?.[period] ?? { period, since: null, sources: [], total_items: 0, runs: [] });
    }
    // FC4's per-item history, as the real route answers (0.7.6 item 5.15, `dataset_item_history_route`): `edit_pipelines` first (its
    // dependency), then the dataset's gate (404, as every Load data route's), then the item: one hidden from the reader, one of another
    // dataset and one that does not exist are one 404 no_such_item.
    found = /^\/v1\/datasets\/([^/]+)\/items\/([^/]+)\/provenance$/.exec(path);
    if (found && method === "GET") {
      if (!has("edit_pipelines")) return json(res, 403, { detail: { error: "right_required", right: "edit_pipelines" } });
      const dataset = decodeURIComponent(found[1] as string);
      const item = decodeURIComponent(found[2] as string);
      if (!visibleDataset(dataset)) return json(res, 404, { detail: "not_found" });
      const history = person.itemHistories?.[dataset]?.[item];
      if (history === undefined) return json(res, 404, { detail: "no_such_item" });
      return json(res, 200, history);
    }
    found = /^\/v1\/datasets\/([^/]+)\/loads(?:\/([^/]+))?$/.exec(path);
    if (found && method === "GET") {
      if (!has("edit_pipelines")) return json(res, 403, { detail: { error: "right_required", right: "edit_pipelines" } });
      const dataset = decodeURIComponent(found[1] as string);
      if (!visibleDataset(dataset)) return json(res, 404, { detail: "not_found" });
      const mine = [...fake.loads.entries()].filter(([, l]) => l.dataset === dataset && !l.hiddenFrom.has(person.token));
      const asked = found[2];
      if (asked !== undefined) {
        const held = mine.find(([id]) => id === decodeURIComponent(asked));
        return held ? json(res, 200, held[1].report) : json(res, 404, { detail: "not_found" });
      }
      const limitRaw = target.searchParams.get("limit");
      const limit = limitRaw === null ? 50 : Number(limitRaw);
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        return json(res, 422, { detail: [{ type: "less_than_equal", loc: ["query", "limit"], msg: "Input should be less than or equal to 50" }] });
      }
      const newest = mine.reverse();
      const before = target.searchParams.get("before");
      let from = 0;
      if (before !== null) {
        const at = /^c(\d+)$/.exec(before);
        if (!at) return json(res, 422, { detail: "before is not a cursor this list gave: read the list again from its start" });
        from = Number(at[1]);
      }
      const page = newest.slice(from, from + limit);
      const line = ([, l]: [string, FakeLoad]): unknown => {
        const r = l.report;
        return {
          load_id: r["load_id"],
          started_by: r["started_by"],
          started_at: r["started_at"],
          finished_at: r["finished_at"],
          status: r["status"],
          status_words: r["status_words"],
          ran: r["ran"],
          failed: r["failed"],
          not_run: r["not_run"],
          // R208 (B5 (a)): a demo seed's load carries its seed; a person's carries null, as the real route sends it.
          seed: r["seed"] ?? null,
        };
      };
      return json(res, 200, { loads: page.map(line), next_before: newest.length > from + limit ? `c${from + limit}` : null });
    }
    return json(res, 404, { detail: "Not Found" });
  };

  const server: Server = createServer((req, res) => {
    handle(req, res).catch(() => {
      if (!res.headersSent) json(res, 500, { detail: "fake failed" });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  fake.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return fake;
}
