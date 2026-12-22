/**
 * Studio › 1 Domain model › Probable-match rules › Train the weights, on the GOV.UK tree (0.7.6 item P.C p; ADR-021 Amendment 2; D-194: built
 * to the drawn Load data pages' pattern, using only what the merged back end offers). A view of the rules page, the same path:
 *
 *   GET  /studio/model/probable-matches?dataset=<dataset>&type=<type>&train=1                 the floor, the trained versions, what each learned
 *   GET  …&train=1&impact=<version>                                                           the same, and what publishing that version would change
 *   POST /studio/model/probable-matches   action=train | publish (and `version`)               one train call, or one publish call
 *
 * Every read and write is made as the person and the Conduit authorises each (rules 3 and 4): the versions are read behind Edit domain model
 * (`GET …/{type}/training`), a train, an impact read and a publish behind Edit matching rules. The page adds no access rule of its own:
 * Train, the impact link and Publish are drawn only where rights are unknown or hold Edit matching rules (hidden, never disabled: D-225,
 * D-229), and the Conduit answers for itself. A reader who may not see every record is told so in the Conduit's words, with no count. Publish
 * is offered only for a version whose impact has just been shown (the owner's Q2), and never by the person who trained it (the store's own
 * check, said in its words). What a version learned is said in words, not as the library's model; the library is named with its version.
 * No script.
 */
import type { Request, Response } from "express";

import { ConduitUnreachable, v1 } from "./conduit.js";
import type { Conduit, Reply } from "./conduit.js";
import { context, one } from "./studio.js";
import type { Frame } from "./studio.js";
import { STUDIO_WORDS, refusalWords, rightName } from "./views/studioWords.js";
import { TRAINING_WORDS, percent } from "./views/probableTrainingWords.js";
import type { TrainedVersion, TrainingList } from "./views/probableTrainingWords.js";

declare module "express-session" {
  interface SessionData {
    /** A train or a publish just carried out: the view says the Conduit's words once, for that dataset and type (P.C p). */
    probableTrainingDone?: { datasetId: string; type: string; words: string };
  }
}

export const PATH = "/studio/model/probable-matches";
export const trainingHref = (datasetId: string, type: string, impact?: number): string =>
  `${PATH}?${new URLSearchParams({ dataset: datasetId, type, train: "1", ...(impact === undefined ? {} : { impact: String(impact) }) }).toString()}`;

interface RowView {
  version: number;
  status: string;
  records: string;
  pairs: string;
  trained: string;
  published: string;
  learned: string[];
  impactHref: string | null;
  impact: string | null;
}
export type TrainingView =
  | { kind: "refused"; words: string }
  | { kind: "unreadable" }
  | { kind: "training"; type: string; library: string; floor: string; rows: RowView[]; mayTrain: boolean; banner: string | null; problem: string | null; backHref: string };

async function ask(conduit: Conduit, call: Parameters<Conduit>[0]): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

const text = (v: unknown): string | null => (typeof v === "string" ? v : null);
const number = (v: unknown): number | null => (typeof v === "number" ? v : null);

function readTraining(json: unknown): TrainingList | undefined {
  if (typeof json !== "object" || json === null) return undefined;
  const o = json as Record<string, unknown>;
  if (typeof o["entity_type"] !== "string" || !Array.isArray(o["versions"]) || typeof o["floor"] !== "string" || typeof o["library"] !== "string") return undefined;
  const versions: TrainedVersion[] = [];
  for (const raw of o["versions"] as unknown[]) {
    if (typeof raw !== "object" || raw === null) return undefined;
    const v = raw as Record<string, unknown>;
    const status = v["status"];
    if (typeof v["version"] !== "number" || (status !== "trained" && status !== "published" && status !== "superseded")) return undefined;
    const fields = Array.isArray(v["fields"]) ? (v["fields"] as unknown[]).filter((f): f is Record<string, unknown> => typeof f === "object" && f !== null) : [];
    versions.push({
      version: v["version"],
      status,
      records: number(v["records"]) ?? 0,
      pairs: number(v["pairs"]) ?? 0,
      trained_by: text(v["trained_by"]) ?? "",
      trained_at: text(v["trained_at"]),
      published_by: text(v["published_by"]),
      published_at: text(v["published_at"]),
      fields: fields.map((f) => ({
        name: text(f["name"]) ?? "",
        levels: (Array.isArray(f["levels"]) ? (f["levels"] as unknown[]) : [])
          .filter((l): l is Record<string, unknown> => typeof l === "object" && l !== null)
          .map((l) => ({ label: text(l["label"]) ?? "", m: number(l["m"]), u: number(l["u"]) })),
      })),
    });
  }
  return { entity_type: o["entity_type"], versions, floor: o["floor"], library: o["library"] };
}

/** The Conduit's own words for a refusal: its `detail.detail` or `detail.message`, else the page's own for the status. */
function refusedIn(reply: Reply | undefined): string | undefined {
  const detail = (reply?.json as { detail?: unknown } | undefined)?.detail;
  if (typeof detail !== "object" || detail === null) return undefined;
  const d = detail as Record<string, unknown>;
  return typeof d["detail"] === "string" ? d["detail"] : typeof d["message"] === "string" ? d["message"] : undefined;
}

function render(req: Request, res: Response, frame: Frame, view: TrainingView, status = 200): void {
  res.status(status).render("studio/model-probable-training", context(req, frame, { title: TRAINING_WORDS.title, heading: "Probable-match rules", tv: view, tw: TRAINING_WORDS }));
}

export async function showTraining(req: Request, res: Response, frame: Frame, over: { problem?: string | null; status?: number } = {}): Promise<void> {
  const type = one(req.query["type"]) ?? one((req.body as Record<string, unknown> | undefined)?.["type"]);
  if (frame.datasetId === null || frame.conduit === undefined || type === undefined || type === "") {
    res.redirect(303, frame.datasetId === null ? PATH : `${PATH}?${new URLSearchParams({ dataset: frame.datasetId }).toString()}`);
    return;
  }
  const datasetId = frame.datasetId;
  const reply = await ask(frame.conduit, { path: v1("datasets", datasetId, "probable-match-rules", type, "training") });
  if (reply?.status === 401 || reply?.status === 403 || reply?.status === 404) {
    const right = (reply.json as { detail?: { right?: unknown } } | undefined)?.detail?.right;
    const words = reply.status === 403 && typeof right === "string" ? STUDIO_WORDS.readNeeds(TRAINING_WORDS.refusedWhat, rightName(right)) : refusalWords(reply.status, reply.json, TRAINING_WORDS.refusedWhat);
    render(req, res, frame, { kind: "refused", words }, reply.status);
    return;
  }
  const list = reply?.status === 200 ? readTraining(reply.json) : undefined;
  if (list === undefined) {
    render(req, res, frame, { kind: "unreadable" }, 502);
    return;
  }
  const done = req.session.probableTrainingDone;
  if (done !== undefined) delete req.session.probableTrainingDone;
  const banner = done !== undefined && done.datasetId === datasetId && done.type === type ? done.words : null;
  const mayTrain = frame.rights === null || frame.rights.has("edit_matching_rules");
  const asked = Number(one(req.query["impact"]));
  let impact: { version: number; words: string } | null = null;
  let problem = over.problem ?? null;
  // What publishing would change, read only when asked and only for a holder of Edit matching rules (the Conduit answers for itself).
  if (mayTrain && Number.isInteger(asked) && list.versions.some((v) => v.version === asked && v.status === "trained")) {
    const shown = await ask(frame.conduit, { path: v1("datasets", datasetId, "probable-match-rules", type, "training", String(asked), "impact") });
    const words = shown?.status === 200 ? text((shown.json as { words?: unknown } | undefined)?.words) : null;
    if (words !== null) impact = { version: asked, words };
    else problem = refusedIn(shown) ?? TRAINING_WORDS.failed;
  }
  const rows: RowView[] = list.versions.map((v) => ({
    version: v.version,
    status: TRAINING_WORDS.status[v.status],
    records: TRAINING_WORDS.count(v.records),
    pairs: TRAINING_WORDS.count(v.pairs),
    trained: TRAINING_WORDS.trained(v.trained_by, v.trained_at),
    published: TRAINING_WORDS.published(v.published_by, v.published_at),
    learned: v.fields.flatMap((f) => f.levels.map((l) => TRAINING_WORDS.learned(f.name, l.label, percent(l.m), percent(l.u)))),
    impactHref: mayTrain && v.status === "trained" && impact?.version !== v.version ? trainingHref(datasetId, type, v.version) : null,
    impact: impact?.version === v.version ? impact.words : null,
  }));
  render(req, res, frame, { kind: "training", type, library: list.library, floor: list.floor, rows, mayTrain, banner, problem, backHref: `${PATH}?${new URLSearchParams({ dataset: datasetId }).toString()}` }, over.status ?? 200);
}

/** A train or a publish by the form: one call to the Conduit, as the person, then the view again with the Conduit's words. */
export async function postTraining(req: Request, res: Response, frame: Frame, body: Record<string, unknown>): Promise<void> {
  const type = typeof body["type"] === "string" ? body["type"] : "";
  if (frame.datasetId === null || frame.conduit === undefined || type === "") {
    await showTraining(req, res, frame);
    return;
  }
  const datasetId = frame.datasetId;
  const publishing = body["action"] === "publish";
  const version = String(typeof body["version"] === "string" ? body["version"] : "");
  if (publishing && !/^\d+$/.test(version)) {
    await showTraining(req, res, frame, { problem: TRAINING_WORDS.failed, status: 422 });
    return;
  }
  const path = publishing ? v1("datasets", datasetId, "probable-match-rules", type, "training", version, "publish") : v1("datasets", datasetId, "probable-match-rules", type, "training");
  const reply = await ask(frame.conduit, { method: "POST", path });
  if (reply?.status === 200 || reply?.status === 201) {
    const json = reply.json as { words?: unknown; version?: unknown } | undefined;
    const made = typeof json?.version === "number" ? json.version : 0;
    req.session.probableTrainingDone = { datasetId, type, words: text(json?.words) ?? TRAINING_WORDS.trainedBanner(made) };
    if (!publishing) req.session.probableTrainingDone.words = TRAINING_WORDS.trainedBanner(made);
    res.redirect(303, trainingHref(datasetId, type));
    return;
  }
  const status = reply === undefined || reply.status >= 500 ? 502 : reply.status;
  const detail = (reply?.json as { detail?: { right?: unknown } } | undefined)?.detail;
  if (reply !== undefined && (reply.status === 401 || reply.status === 404)) {
    render(req, res, frame, { kind: "refused", words: refusalWords(reply.status, reply.json, TRAINING_WORDS.refusedWhat) }, reply.status);
    return;
  }
  if (reply?.status === 403 && typeof detail?.right === "string") {
    render(req, res, frame, { kind: "refused", words: STUDIO_WORDS.readNeeds(publishing ? "Publishing the trained weights" : "Training the weights", rightName(detail.right)) }, 403);
    return;
  }
  // 403 (not the whole dataset), 409 (the trainer's own, one published already, a composite), 422 (below the floor): the Conduit's words.
  await showTraining(req, res, frame, { problem: refusedIn(reply) ?? TRAINING_WORDS.failed, status });
}
