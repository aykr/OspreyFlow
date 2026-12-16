/**
 * *Build the next pipeline for me* (hand-off 020; ADR-140 Amendment 23a, the narrow exception to Amendment 23 point 7's "no accept all"):
 * one source's pipeline, made from the suggested mapping and tested, never loaded. What it does, in order, each as the signed-in person:
 *
 *  1. reads the dataset's sources and its pipelines, and takes the first source no pipeline reads (one source, never several);
 *  2. reads the dataset's domain model, the source's profile and the adapter catalogue, and works out the suggestions
 *     (`glass-shared`'s `suggestMapping`, which holds only a recognition at the profile's own threshold, 0.6) for each entity type;
 *  3. takes the type with the most suggestions; none at all: nothing is written and the person is told to map it themselves;
 *  4. creates the pipeline (`POST …/ingest/recipes`) with the source's own label, connector, location, marking and legal basis: nothing is
 *     chosen for the person, the source carries what it was registered with;
 *  5. saves the row template (`PUT …/row-template`) with only the suggested fields bound, each through its adapter, and `applied_via`, which
 *     the Conduit puts in the same audit entry a binding made by hand writes (Amendment 23a, c); everything unsuggested stays unmapped;
 *  6. runs Test (`verify`), never Load or Deploy.
 *
 * Every refusal is the Conduit's, said in words; a refusal after the pipeline was made says what was made and what was not. The person
 * confirms or changes each binding afterwards in the pipeline's Map step; they are listed as "suggested, applied by you".
 */
import { suggestedMapping } from "@ospreyflow/glass-shared";

import { ConduitUnreachable, v1 } from "./conduit.js";
import type { Conduit, Reply } from "./conduit.js";
import { catalogueOf, fieldsOf } from "./mapStep.js";
import { modelOf } from "./pipelineTargets.js";
import { testPipeline } from "./verify.js";
import type { Tested } from "./verify.js";
import { STEP_GUIDE_WORDS } from "./views/stepGuide.js";
import { refusalWords } from "./views/studioWords.js";

export interface Applied {
  field: string;
  column: string;
  adapter: string;
  rate: number;
}

export type Built =
  | { kind: "built"; pipelineId: string; label: string; entity: { ref: string; type: string }; applied: Applied[]; tested: Tested }
  | { kind: "refused"; status: number; words: string };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const WHAT = "Building the next pipeline";

async function ask(conduit: Conduit, call: Parameters<Conduit>[0]): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

const stopped = (reply: Reply | undefined): Built => {
  const status = reply === undefined ? 502 : reply.status >= 400 && reply.status < 500 ? reply.status : 502;
  return { kind: "refused", status, words: refusalWords(status, reply?.json, WHAT) };
};

const refusedWords = (reply: Reply | undefined): string => (stopped(reply) as { words: string }).words;

export async function buildNextPipeline(conduit: Conduit, datasetId: string): Promise<Built> {
  const sourcesReply = await ask(conduit, { path: v1("datasets", datasetId, "sources") });
  if (sourcesReply?.status !== 200 || !Array.isArray(sourcesReply.json)) return stopped(sourcesReply);
  const registry = await ask(conduit, { path: v1("datasets", datasetId, "ingest", "recipe-registry") });
  if (registry?.status !== 200 || !Array.isArray(registry.json)) return stopped(registry);
  const read = new Set(
    registry.json.filter(isObject).filter((p) => p["status"] !== "superseded").map((p) => p["source_location"]).filter((l): l is string => typeof l === "string"),
  );
  const source = sourcesReply.json.filter(isObject).find((s) => typeof s["location"] === "string" && !read.has(s["location"] as string));
  if (source === undefined) return { kind: "refused", status: 409, words: STEP_GUIDE_WORDS.everySourceHasOne };
  const name = String(source["name"] ?? source["location"]);
  const profile = await ask(conduit, { path: v1("datasets", datasetId, "sources", String(source["id"]), "profile") });
  if (profile?.status !== 200 || !isObject(profile.json) || !Array.isArray(profile.json["columns"])) return stopped(profile);
  const columns = profile.json["columns"].filter(isObject).map((c) => ({
    name: String(c["name"]),
    matches: (Array.isArray(c["pattern_matches"]) ? c["pattern_matches"] : []).filter(isObject).map((m) => ({ adapter: String(m["adapter"]), rate: typeof m["match_rate"] === "number" ? m["match_rate"] : 0 })),
  }));
  const model = await modelOf(conduit, datasetId);
  if (model === null) return { kind: "refused", status: 502, words: STEP_GUIDE_WORDS.modelUnread };
  const catalogue = await catalogueOf(conduit);
  if (!Array.isArray(catalogue)) return { kind: "refused", status: 502, words: STEP_GUIDE_WORDS.catalogueUnread };
  // The type with the most suggestions, the model's own order breaking a tie. A suggestion is at the profile's threshold or it is not made.
  let best: { type: { name: string; pole_class: string }; applied: Applied[] } | null = null;
  for (const type of model.types) {
    const fields = fieldsOf(model, type.name).map((f) => f.name);
    const applied = suggestedMapping.suggestMapping(fields, columns, new Set<string>(), catalogue).map((s) => ({ field: s.field, column: s.column, adapter: s.adapter, rate: s.rate }));
    if (applied.length > (best?.applied.length ?? 0)) best = { type, applied };
  }
  if (best === null) return { kind: "refused", status: 409, words: STEP_GUIDE_WORDS.nothingSuggested(name) };
  // Nothing is written until here. The pipeline carries the source's own marking and legal basis: nothing is chosen for the person.
  const created = await ask(conduit, {
    method: "POST",
    path: v1("datasets", datasetId, "ingest", "recipes"),
    json: {
      label: name,
      connector_profile: source["connector_profile"],
      source_location: source["location"],
      handling: isObject(source["handling"]) ? source["handling"] : {},
      legal_basis: typeof source["legal_basis"] === "string" ? source["legal_basis"] : null,
    },
  });
  const pipelineId = isObject(created?.json) ? created?.json["recipe_id"] : undefined;
  if (created?.status !== 201 || typeof pipelineId !== "string") return stopped(created);
  const ref = best.type.name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  const properties: Record<string, unknown> = {};
  for (const a of best.applied) properties[a.field] = { field: a.column, transform: a.adapter };
  const template = { entities: [{ ref, pole_class: best.type.pole_class, type: best.type.name, properties }], edges: [] };
  const saved = await ask(conduit, {
    method: "PUT",
    path: v1("datasets", datasetId, "ingest", "recipes", pipelineId, "row-template"),
    json: { row_template: template, unmapped_fields: [], applied_via: "build_next_pipeline" },
  });
  if (saved?.status !== 200) {
    const failed = stopped(saved) as { status: number; words: string };
    return { kind: "refused", status: failed.status, words: STEP_GUIDE_WORDS.madeNotMapped(name, refusedWords(saved)) };
  }
  const tested = await testPipeline(conduit, datasetId, pipelineId);
  return { kind: "built", pipelineId, label: name, entity: { ref, type: best.type.name }, applied: best.applied, tested };
}
