/**
 * The fake Conduit's probable-match rules (0.7.6 item P.B; ADR-021 Amendment 1): `GET /v1/datasets/{id}/probable-match-rules` and
 * `PUT …/probable-match-rules/{entity_type}`, as `services/api/app.py`'s `read_probable_match_rules` and `set_probable_match_rules`
 * and `services/api/matching_rules.py` answer them. It refuses what the real routes refuse, in the order they refuse it (rule 15):
 *
 *  1. the right: reading asks Edit domain model (`edit_target_model`), saving Edit matching rules (`edit_matching_rules`): 403
 *     `{"detail": {"error": "right_required", "right": …}}`;
 *  2. on a save, the composite (`NoLoadingAComposite`): 409 `composite_read_only` with its words;
 *  3. the dataset's gate: 404 `{"detail": "not_found"}`, alike for one the person is not for and one that does not exist;
 *  4. the body (`ProbableMatchRulesInput`: 1 to 10 blocking calls, 1 to 20 comparisons, each 3 to 120 characters, a reason of at
 *     most 500, nothing else): 422 with the validation's `detail` list;
 *  5. the store (`RulesRefused`): a type with no probable matches, a function not in the registry for its place, a property not
 *     the type's: 422 `{"detail": {"error": "rules_refused", "message": …}}` in the store's own words.
 *
 * A save is a new version, the type's resolution job queued, and the real route's words. Synthetic throughout (rule 9).
 *
 * Training (0.7.6 item P.C: `services/api/app.py`'s `read_training`, `train_matching`, `training_impact`, `publish_training`): reading asks
 * Edit domain model, the other three Edit matching rules; each asks the dataset's gate (404), then whether the reader may see every record
 * of the type (403 `training_needs_the_whole_dataset` in words, no count); training below the floor is 422 `training_refused` with the
 * counts; publishing a version the person trained is 409 `trainer_cannot_publish`, one published already 409 `not_publishable`.
 */
import type { ServerResponse } from "node:http";

export const MATCH_LIBRARY = "Splink 5.0.0";
export const BLOCKING_FUNCTIONS = ["exact", "soundex", "year"];
export const COMPARISON_FUNCTIONS = ["exact", "jaro_winkler", "levenshtein"];

export interface FakeTypeRules {
  entity_type: string;
  blocking: string[];
  comparisons: string[];
  version?: number;
  set_by?: string | null;
  set_at?: string | null;
  reason?: string | null;
  /** The type's own properties: what a call may name (the dataset's ontology, `with_model_properties`). */
  properties: string[];
  /** Training (P.C): the trained versions kept, how many records the type has, and whether this reader may see every one. */
  trained?: FakeTrained[];
  records?: number;
  whole?: boolean;
}

export interface FakeTrained {
  version: number;
  status: "trained" | "published" | "superseded";
  records: number;
  pairs: number;
  prior: number;
  trained_by: string;
  trained_at: string;
  published_by?: string | null;
  published_at?: string | null;
  fields: { name: string; levels: { label: string; m: number | null; u: number | null }[] }[];
  /** What publishing would change, at the Balanced threshold. */
  adds: number;
  removes: number;
}

export const MIN_RECORDS = 500;
export const MIN_PAIRS = 10_000;
export const NOT_WHOLE =
  "Training needs someone who may see every record of this type in the dataset, and some are marked above your clearance or restricted to another unit.";

interface Ask {
  path: string;
  method: string;
  body: string;
  personId: string | undefined;
  has: (right: string) => boolean;
  visibleDataset: (id: string) => boolean;
  composite: boolean;
  compositeWords: string;
  matchRules: Map<string, FakeTypeRules[]>;
  json: (res: ServerResponse, status: number, body: unknown) => void;
}

const CALL = /^([a-z_][a-z0-9_]*)\(([^()]*)\)$/;

const shown = (dataset: string, r: FakeTypeRules): Record<string, unknown> => ({
  dataset_id: dataset,
  entity_type: r.entity_type,
  blocking: r.blocking,
  comparisons: r.comparisons,
  version: r.version ?? 0,
  set_by: r.set_by ?? null,
  set_at: r.set_at ?? null,
  reason: r.reason ?? null,
  library: MATCH_LIBRARY,
});

/** The body as `ProbableMatchRulesInput` reads it, or the validation's detail list. */
function bodyOf(raw: string): { blocking: string[]; comparisons: string[]; reason: string | null } | { detail: unknown[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { detail: [{ type: "json_invalid", loc: ["body"], msg: "JSON decode error" }] };
  }
  const o = (typeof parsed === "object" && parsed !== null ? parsed : {}) as Record<string, unknown>;
  const problems: unknown[] = [];
  for (const key of Object.keys(o)) if (!["blocking", "comparisons", "reason"].includes(key)) problems.push({ type: "extra_forbidden", loc: ["body", key], msg: "Extra inputs are not permitted" });
  const calls = (key: "blocking" | "comparisons", most: number): string[] => {
    const v = o[key];
    if (!Array.isArray(v) || v.length < 1 || v.length > most || v.some((c) => typeof c !== "string" || c.length < 3 || c.length > 120)) {
      problems.push({ type: "value_error", loc: ["body", key], msg: `${key}: 1 to ${most} calls of 3 to 120 characters` });
      return [];
    }
    return v as string[];
  };
  const blocking = calls("blocking", 10);
  const comparisons = calls("comparisons", 20);
  const reason = o["reason"];
  if (reason !== undefined && reason !== null && (typeof reason !== "string" || reason.length > 500)) problems.push({ type: "string_too_long", loc: ["body", "reason"], msg: "at most 500 characters" });
  return problems.length > 0 ? { detail: problems } : { blocking, comparisons, reason: typeof reason === "string" ? reason : null };
}

/** The store's own refusal, in its words (`matching_rules._check`), or null. */
function refusal(r: FakeTypeRules, blocking: string[], comparisons: string[]): string | null {
  for (const [calls, registry, place] of [[blocking, BLOCKING_FUNCTIONS, "blocking"], [comparisons, COMPARISON_FUNCTIONS, "comparisons"]] as const) {
    for (const expr of calls) {
      const m = CALL.exec(expr);
      if (m === null) return `${expr} is not a call of a registered function.`;
      if (!registry.includes(m[1] as string)) return `${r.entity_type} ${place}: ${m[1]} is not a registered ${place === "blocking" ? "blocking" : "comparison"} function.`;
      for (const arg of (m[2] as string).split(",").map((a) => a.trim())) {
        if (!r.properties.includes(arg)) return `${expr} names ${arg}, which is not a property of ${r.entity_type}.`;
      }
    }
  }
  return null;
}

/** Answers a probable-match rules route and says so; anything else is left to the rest of the fake. */
const versionOf = (dataset: string, r: FakeTypeRules, t: FakeTrained): Record<string, unknown> => ({
  dataset_id: dataset,
  entity_type: r.entity_type,
  version: t.version,
  status: t.status,
  records: t.records,
  pairs: t.pairs,
  prior: t.prior,
  fields: t.fields,
  blocking: r.blocking,
  comparisons: r.comparisons,
  trained_by: t.trained_by,
  trained_at: t.trained_at,
  published_by: t.published_by ?? null,
  published_at: t.published_at ?? null,
  library: MATCH_LIBRARY,
});

/** The training routes (P.C); false when the path is not one of them. */
function answerTraining(res: ServerResponse, ask: Ask): boolean {
  const m = /^\/v1\/datasets\/([^/]+)\/probable-match-rules\/([^/]+)\/training(?:\/(\d+)\/(impact|publish))?$/.exec(ask.path);
  if (m === null) return false;
  const action = m[4];
  const expected = action === undefined ? ["GET", "POST"] : action === "impact" ? ["GET"] : ["POST"];
  if (!expected.includes(ask.method)) return false;
  const reads = action === undefined && ask.method === "GET";
  const right = reads ? "edit_target_model" : "edit_matching_rules";
  if (!ask.has(right)) {
    ask.json(res, 403, { detail: { error: "right_required", right } });
    return true;
  }
  if (ask.method === "POST" && ask.composite) {
    ask.json(res, 409, { detail: { error: "composite_read_only", detail: ask.compositeWords } });
    return true;
  }
  const dataset = decodeURIComponent(m[1] as string);
  const type = decodeURIComponent(m[2] as string);
  if (!ask.visibleDataset(dataset)) {
    ask.json(res, 404, { detail: "not_found" });
    return true;
  }
  const found = (ask.matchRules.get(dataset) ?? []).find((r) => r.entity_type === type);
  if (found === undefined) {
    ask.json(res, 404, { detail: "not_found" });
    return true;
  }
  const trained = (found.trained ??= []);
  const whole = found.whole !== false;
  const records = found.records ?? 800;
  if (reads) {
    const enough = `This dataset has ${records} records of the ${MIN_RECORDS} needed to train: enough records.`;
    const short = `This dataset has ${records} of the ${MIN_RECORDS} records needed to train.`;
    ask.json(res, 200, {
      entity_type: type,
      versions: trained.map((t) => versionOf(dataset, found, t)),
      min_records: MIN_RECORDS,
      min_pairs: MIN_PAIRS,
      library: MATCH_LIBRARY,
      floor: !whole ? NOT_WHOLE : records < MIN_RECORDS ? short : enough,
    });
    return true;
  }
  if (!whole) {
    ask.json(res, 403, { detail: { error: "training_needs_the_whole_dataset", detail: NOT_WHOLE } });
    return true;
  }
  if (action === undefined) {
    if (records < MIN_RECORDS) {
      ask.json(res, 422, { detail: { error: "training_refused", message: `This dataset has ${records} of the ${MIN_RECORDS} records needed to train.` } });
      return true;
    }
    const made: FakeTrained = {
      version: trained.length + 1,
      status: "trained",
      records,
      pairs: 12_400,
      prior: 0.0021,
      trained_by: ask.personId ?? "someone",
      trained_at: "2026-12-20T09:00:00Z",
      fields: [{ name: "family_name", levels: [{ label: "Exact match", m: 0.91, u: 0.004 }, { label: "Else", m: 0.09, u: 0.996 }] }],
      adds: 3,
      removes: 1,
    };
    trained.push(made);
    ask.json(res, 201, versionOf(dataset, found, made));
    return true;
  }
  const version = trained.find((t) => t.version === Number(m[3]));
  if (version === undefined) {
    ask.json(res, 404, { detail: "not_found" });
    return true;
  }
  if (action === "impact") {
    const plural = version.adds === 1 ? "" : "es";
    ask.json(res, 200, {
      version: version.version,
      links_added: version.adds,
      links_removed: version.removes,
      words: `Publishing version ${version.version} would add ${version.adds} probable match${plural} and take away ${version.removes}, at the Balanced threshold, scored with ${MATCH_LIBRARY}.`,
    });
    return true;
  }
  if (version.trained_by === ask.personId) {
    ask.json(res, 409, { detail: { error: "trainer_cannot_publish", detail: "You trained this version, so someone else must publish it." } });
    return true;
  }
  if (version.status === "published") {
    ask.json(res, 409, { detail: { error: "not_publishable", detail: "This version is the one published already." } });
    return true;
  }
  for (const t of trained) if (t.status === "published") t.status = "superseded";
  version.status = "published";
  version.published_by = ask.personId ?? null;
  version.published_at = "2026-12-20T10:00:00Z";
  ask.json(res, 200, {
    version: version.version,
    resolution_job_id: `job-${type}-t${version.version}`,
    words: `Version ${version.version} is published. Probable matches in this dataset are being scored again with its trained weights (${MATCH_LIBRARY}), in the background.`,
  });
  return true;
}

export function answerProbableMatchRules(res: ServerResponse, ask: Ask): boolean {
  if (answerTraining(res, ask)) return true;
  const list = /^\/v1\/datasets\/([^/]+)\/probable-match-rules$/.exec(ask.path);
  const one = /^\/v1\/datasets\/([^/]+)\/probable-match-rules\/([^/]+)$/.exec(ask.path);
  if (!(list && ask.method === "GET") && !(one && ask.method === "PUT")) return false;
  const right = list ? "edit_target_model" : "edit_matching_rules";
  if (!ask.has(right)) {
    ask.json(res, 403, { detail: { error: "right_required", right } });
    return true;
  }
  if (one && ask.composite) {
    ask.json(res, 409, { detail: { error: "composite_read_only", detail: ask.compositeWords } });
    return true;
  }
  const dataset = decodeURIComponent(((list ?? one) as RegExpExecArray)[1] as string);
  if (!ask.visibleDataset(dataset)) {
    ask.json(res, 404, { detail: "not_found" });
    return true;
  }
  const held = ask.matchRules.get(dataset) ?? [];
  if (list) {
    ask.json(res, 200, { rules: held.map((r) => shown(dataset, r)), blocking_functions: BLOCKING_FUNCTIONS, comparison_functions: COMPARISON_FUNCTIONS, library: MATCH_LIBRARY });
    return true;
  }
  const body = bodyOf(ask.body);
  if ("detail" in body) {
    ask.json(res, 422, { detail: body.detail });
    return true;
  }
  const type = decodeURIComponent((one as RegExpExecArray)[2] as string);
  const found = held.find((r) => r.entity_type === type);
  const words = found === undefined ? `${type} has no probable matches to set rules for.` : refusal(found, body.blocking, body.comparisons);
  if (found === undefined || words !== null) {
    ask.json(res, 422, { detail: { error: "rules_refused", message: words } });
    return true;
  }
  found.blocking = body.blocking;
  found.comparisons = body.comparisons;
  found.version = (found.version ?? 0) + 1;
  found.set_by = ask.personId ?? null;
  found.set_at = "2026-12-19T14:00:00Z";
  found.reason = body.reason;
  ask.json(res, 200, {
    rules: shown(dataset, found),
    resolution_job_id: `job-${type}-${found.version}`,
    words: `Version ${found.version} of the probable-match rules for ${type} is saved. Probable matches are being scored again with ${MATCH_LIBRARY}, in the background.`,
  });
  return true;
}
