/**
 * Studio › 1 Domain model › Probable-match rules, on the GOV.UK tree (0.7.6 item P.B p; ADR-021 Amendment 1; D-194: built to the
 * drawn Load data pages' pattern, a table and a form in it as Proposals and versions has, using only what the merged back end offers):
 *
 *   GET  /studio/model/probable-matches?dataset=<dataset>                          each type's rules, in words
 *   GET  /studio/model/probable-matches?dataset=<dataset>&type=<type>&change=1     the same, with that type's form
 *   POST /studio/model/probable-matches                                            the form: `type`, each rule's function and property,
 *                                                                                   `reason`; or `action=more-…` for another row
 *
 * Every read and write is made as the person and the Conduit authorises each (rules 3 and 4): the list is read behind Edit domain
 * model and the dataset's gate (`GET …/probable-match-rules`), a save asked behind Edit matching rules (`PUT …/{type}`). The page adds
 * no access rule of its own: Change is offered by right (where rights are not known it is offered, and the Conduit answers for itself),
 * a refusal is said in words, and nothing of the rules is said to a person the read refused. A rule is a registered function chosen
 * and one of the type's properties chosen (the registry the read carries; the properties the dataset's ontology gives a holder of Edit
 * pipelines, and those the current rules name), never typed (rule 8). The page's own checks come first: a half-chosen rule, or no
 * blocking rule or comparison, is said and nothing is sent. A save is a new version, and its words are the Conduit's, said once on
 * the list; probable matches are scored again in the background, links inferred and never merged (rules 5 and 6). No script.
 */
import type { Request, Response } from "express";

import { ConduitUnreachable, v1 } from "./conduit.js";
import type { Conduit, Reply } from "./conduit.js";
import type { PageModule } from "./pages.js";
import { context, loadFrame, one } from "./studio.js";
import type { Frame } from "./studio.js";
import { FUNCTION_NAMES, PROBABLE_MATCH_WORDS, callOf, callSaid } from "./views/probableMatchWords.js";
import type { RulesList, TypeRules } from "./views/probableMatchWords.js";
import { postTraining, showTraining, trainingHref } from "./probableMatchTraining.js";
import { TRAINING_WORDS } from "./views/probableTrainingWords.js";
import { STUDIO_WORDS, refusalWords, rightName } from "./views/studioWords.js";

declare module "express-session" {
  interface SessionData {
    /** A save just carried out: the list says the Conduit's words once, for that dataset (P.B p). */
    probableMatchSaved?: { datasetId: string; words: string };
  }
}

const PATH = "/studio/model/probable-matches";
const MAX_ROWS = 20;
const MAX_REASON_CHARS = 500;
const listHref = (datasetId: string): string => `${PATH}?${new URLSearchParams({ dataset: datasetId }).toString()}`;

interface Row {
  fn: string;
  property: string;
}
interface Form {
  type: string;
  blocking: Row[];
  comparisons: Row[];
  reason: string;
}
interface Choice {
  value: string;
  text: string;
  selected: boolean;
}
interface FormView {
  type: string;
  heading: string;
  blocking: { fns: Choice[]; properties: Choice[] }[];
  comparisons: { fns: Choice[]; properties: Choice[] }[];
  reason: string;
  save: string;
  cancel: string;
}
interface RowView {
  type: string;
  blocking: string;
  comparisons: string;
  version: string;
  changeHref: string | null;
}
type PageView =
  | { kind: "none" }
  | { kind: "refused"; words: string }
  | { kind: "unreadable" }
  | { kind: "list"; library: string; rows: RowView[]; trainLinks: { text: string; href: string }[]; form: FormView | null; banner: string | null; problem: string | null };

async function ask(conduit: Conduit, call: Parameters<Conduit>[0]): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

function readList(json: unknown): RulesList | undefined {
  if (typeof json !== "object" || json === null) return undefined;
  const o = json as Record<string, unknown>;
  if (!Array.isArray(o["rules"]) || typeof o["library"] !== "string") return undefined;
  const rules = (o["rules"] as unknown[]).filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null && typeof (r as Record<string, unknown>)["entity_type"] === "string").map((r) => ({
    entity_type: r["entity_type"] as string,
    blocking: strings(r["blocking"]),
    comparisons: strings(r["comparisons"]),
    version: typeof r["version"] === "number" ? r["version"] : 0,
    set_by: typeof r["set_by"] === "string" ? r["set_by"] : null,
    set_at: typeof r["set_at"] === "string" ? r["set_at"] : null,
    reason: typeof r["reason"] === "string" ? r["reason"] : null,
    library: typeof r["library"] === "string" ? r["library"] : (o["library"] as string),
  }));
  return { rules, blocking_functions: strings(o["blocking_functions"]), comparison_functions: strings(o["comparison_functions"]), library: o["library"] as string };
}

/** The type's properties a rule may name: the dataset's ontology's (read only by a holder of Edit pipelines, as its route asks), and
 * those the current rules name. Never typed by the person. */
async function propertiesOf(frame: Frame, rules: TypeRules): Promise<string[]> {
  const named = [...rules.blocking, ...rules.comparisons].map((c) => callOf(c)?.property).filter((p): p is string => p !== undefined && p !== "");
  let own: string[] = [];
  if (frame.conduit !== undefined && frame.datasetId !== null && (frame.rights === null || frame.rights.has("edit_pipelines"))) {
    const reply = await ask(frame.conduit, { path: v1("datasets", frame.datasetId, "ontology") });
    const types = reply?.status === 200 ? (reply.json as { entity_types?: unknown } | undefined)?.entity_types : undefined;
    const type = Array.isArray(types) ? (types as Record<string, unknown>[]).find((t) => t["name"] === rules.entity_type) : undefined;
    own = Array.isArray(type?.["properties"]) ? (type["properties"] as Record<string, unknown>[]).map((p) => p["name"]).filter((n): n is string => typeof n === "string") : [];
  }
  return [...new Set([...own, ...named])];
}

const rowsOfCalls = (calls: readonly string[]): Row[] => calls.map((c) => callOf(c) ?? { fn: "", property: "" }).map((c) => ({ fn: c.fn, property: c.property }));

function choicesOf(rows: Row[], fns: readonly string[], properties: readonly string[]): { fns: Choice[]; properties: Choice[] }[] {
  return rows.map((r) => ({
    fns: [{ value: "", text: PROBABLE_MATCH_WORDS.noFunction, selected: r.fn === "" }, ...fns.map((f) => ({ value: f, text: FUNCTION_NAMES[f] ?? f, selected: r.fn === f }))],
    properties: [{ value: "", text: PROBABLE_MATCH_WORDS.noProperty, selected: r.property === "" }, ...properties.map((p) => ({ value: p, text: p, selected: r.property === p }))],
  }));
}

function render(req: Request, res: Response, frame: Frame, view: PageView, status = 200): void {
  res.status(status).render("studio/model-probable-matches", context(req, frame, { title: PROBABLE_MATCH_WORDS.title, heading: PROBABLE_MATCH_WORDS.heading, mv: view, mw: PROBABLE_MATCH_WORDS }));
}

async function show(req: Request, res: Response, frame: Frame, over: { form?: Form | null; problem?: string | null; status?: number } = {}): Promise<void> {
  if (frame.datasetId === null || frame.conduit === undefined) {
    render(req, res, frame, { kind: "none" });
    return;
  }
  const reply = await ask(frame.conduit, { path: v1("datasets", frame.datasetId, "probable-match-rules") });
  if (reply?.status === 401 || reply?.status === 403 || reply?.status === 404) {
    const right = (reply.json as { detail?: { right?: unknown } } | undefined)?.detail?.right;
    const words = reply.status === 403 && typeof right === "string" ? STUDIO_WORDS.readNeeds(PROBABLE_MATCH_WORDS.refusedWhat, rightName(right)) : refusalWords(reply.status, reply.json, PROBABLE_MATCH_WORDS.refusedWhat);
    render(req, res, frame, { kind: "refused", words }, reply.status);
    return;
  }
  const list = reply?.status === 200 ? readList(reply.json) : undefined;
  if (list === undefined) {
    render(req, res, frame, { kind: "unreadable" }, 502);
    return;
  }
  const held = req.session.probableMatchSaved;
  if (held !== undefined) delete req.session.probableMatchSaved;
  const banner = held !== undefined && held.datasetId === frame.datasetId ? held.words : null;
  const mayChange = frame.rights === null || frame.rights.has("edit_matching_rules");
  const datasetId = frame.datasetId;
  const rows: RowView[] = list.rules.map((r) => ({
    type: r.entity_type,
    blocking: r.blocking.map((c) => callSaid(c, "blocking")).join("; "),
    comparisons: r.comparisons.map((c) => callSaid(c, "comparison")).join("; "),
    version: r.version === 0 ? PROBABLE_MATCH_WORDS.ownOntology : PROBABLE_MATCH_WORDS.version(r.version, r.set_by, r.set_at, r.reason),
    changeHref: mayChange ? `${PATH}?${new URLSearchParams({ dataset: datasetId, type: r.entity_type, change: "1" }).toString()}` : null,
  }));
  let form: FormView | null = null;
  const typed = over.form ?? null;
  const asked = typed?.type ?? (one(req.query["change"]) === "1" ? one(req.query["type"]) : undefined);
  const rules = asked === undefined ? undefined : list.rules.find((r) => r.entity_type === asked);
  if (mayChange && rules !== undefined) {
    const properties = await propertiesOf(frame, rules);
    const blocking = typed?.blocking ?? [...rowsOfCalls(rules.blocking), { fn: "", property: "" }];
    const comparisons = typed?.comparisons ?? [...rowsOfCalls(rules.comparisons), { fn: "", property: "" }];
    form = {
      type: rules.entity_type,
      heading: PROBABLE_MATCH_WORDS.formHeading(rules.entity_type),
      blocking: choicesOf(blocking, list.blocking_functions, properties),
      comparisons: choicesOf(comparisons, list.comparison_functions, properties),
      reason: typed?.reason ?? "",
      save: PROBABLE_MATCH_WORDS.save(rules.version + 1),
      cancel: listHref(datasetId),
    };
  }
  // P.C p: each type's training view, a link under the table (Edit domain model reads it; the Conduit answers for itself).
  const trainLinks = list.rules.map((r) => ({ text: TRAINING_WORDS.trainLink(r.entity_type), href: trainingHref(datasetId, r.entity_type) }));
  render(req, res, frame, { kind: "list", library: list.library, rows, trainLinks, form, banner, problem: over.problem ?? null }, over.status ?? 200);
}

/** The rows as the form sent them: each function with the property beside it, at most `MAX_ROWS`. */
function rowsSent(body: Record<string, unknown>, fnKey: string, propertyKey: string): Row[] {
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : typeof v === "string" ? [v] : []);
  const fns = list(body[fnKey]);
  const properties = list(body[propertyKey]);
  return fns.slice(0, MAX_ROWS).map((fn, i) => ({ fn: fn.trim(), property: (properties[i] ?? "").trim() }));
}

async function post(req: Request, res: Response): Promise<void> {
  const body = (typeof req.body === "object" && req.body !== null ? req.body : {}) as Record<string, unknown>;
  const frame = await loadFrame(req, res, { path: PATH, place: "model", dataset: typeof body["dataset"] === "string" ? body["dataset"] : undefined });
  if (frame === "sent") return;
  // P.C p: a train or a publish is the training view's, not the rules form's.
  if (body["action"] === "train" || body["action"] === "publish") {
    await postTraining(req, res, frame, body);
    return;
  }
  const form: Form = {
    type: typeof body["type"] === "string" ? body["type"] : "",
    blocking: rowsSent(body, "blocking_fn", "blocking_property"),
    comparisons: rowsSent(body, "comparison_fn", "comparison_property"),
    reason: (typeof body["reason"] === "string" ? body["reason"] : "").slice(0, MAX_REASON_CHARS),
  };
  // Another row, by a button of the form (no script): the form again with one more, nothing sent.
  if (body["action"] === "more-blocking" || body["action"] === "more-comparison") {
    const more = body["action"] === "more-blocking" ? form.blocking : form.comparisons;
    if (more.length < MAX_ROWS) more.push({ fn: "", property: "" });
    await show(req, res, frame, { form });
    return;
  }
  // The page's own checks, before anything is sent: a half-chosen rule, then a place with no rule.
  const chosen = (rows: Row[]): Row[] => rows.filter((r) => r.fn !== "");
  const problem = [...form.blocking, ...form.comparisons].some((r) => r.fn !== "" && r.property === "")
    ? PROBABLE_MATCH_WORDS.halfChosen
    : chosen(form.blocking).length === 0
      ? PROBABLE_MATCH_WORDS.noBlocking
      : chosen(form.comparisons).length === 0
        ? PROBABLE_MATCH_WORDS.noComparison
        : null;
  if (problem !== null) {
    await show(req, res, frame, { form, problem, status: 422 });
    return;
  }
  if (frame.datasetId === null || frame.conduit === undefined || form.type === "") {
    await show(req, res, frame);
    return;
  }
  const calls = (rows: Row[]): string[] => chosen(rows).map((r) => `${r.fn}(${r.property})`);
  const reply = await ask(frame.conduit, {
    method: "PUT",
    path: v1("datasets", frame.datasetId, "probable-match-rules", form.type),
    json: { blocking: calls(form.blocking), comparisons: calls(form.comparisons), reason: form.reason.trim() === "" ? null : form.reason.trim() },
  });
  const said = reply?.json as { words?: unknown; detail?: unknown } | undefined;
  if (reply?.status === 200) {
    req.session.probableMatchSaved = { datasetId: frame.datasetId, words: typeof said?.words === "string" ? said.words : PROBABLE_MATCH_WORDS.saved };
    res.redirect(303, listHref(frame.datasetId));
    return;
  }
  const detail = said?.detail as { error?: unknown; message?: unknown; detail?: unknown; right?: unknown } | undefined;
  if (reply?.status === 422 && detail?.error === "rules_refused" && typeof detail.message === "string") {
    await show(req, res, frame, { form, problem: detail.message, status: 422 });
    return;
  }
  if (reply?.status === 409 && detail?.error === "composite_read_only" && typeof detail.detail === "string") {
    await show(req, res, frame, { problem: detail.detail, status: 409 });
    return;
  }
  if (reply?.status === 401 || reply?.status === 403 || reply?.status === 404) {
    const words = reply.status === 403 && typeof detail?.right === "string" ? STUDIO_WORDS.readNeeds("Saving the probable-match rules", rightName(detail.right)) : refusalWords(reply.status, reply.json, "Saving the probable-match rules");
    render(req, res, frame, { kind: "refused", words }, reply.status);
    return;
  }
  // A Conduit that failed, or an answer the page cannot read: nothing was saved, and what was chosen is kept.
  await show(req, res, frame, { form, problem: PROBABLE_MATCH_WORDS.failed, status: reply === undefined || reply.status >= 500 ? 502 : reply.status });
}

export const probableMatchRules: PageModule = {
  id: "studio-model-probable-matches",
  path: PATH,
  methods: ["GET", "POST"],
  // The GOV.UK tree's alone, under Model, as Proposals and versions is.
  trees: ["govuk"],
  handler: async (req, res) => {
    if (req.method === "POST") await post(req, res);
    else {
      const frame = await loadFrame(req, res, { path: PATH, place: "model", dataset: one(req.query["dataset"]) });
      if (frame === "sent") return;
      if (one(req.query["train"]) === "1") await showTraining(req, res, frame);
      else await show(req, res, frame);
    }
  },
};
