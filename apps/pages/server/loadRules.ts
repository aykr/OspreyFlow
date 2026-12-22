/**
 * Load rules (the Checks step), as a page of the GOV.UK tree (slice CK1; ADR-133 decision 6, stage (d); ADR-152 decisions 6, 7 and 12;
 * FUNCTIONS row `studio-checks`; scenario CH). The route, and what it draws:
 *
 *   GET  /studio/load-rules?dataset=<dataset>[&pipeline=<id>]      one Pipeline choice (the one asked for, else the first) and that
 *                                                                  pipeline's rules as a settings list, each with Change
 *   GET  /studio/load-rules?dataset=<dataset>&pipeline=<id>&view=change   the rules' form: a table of the rules offered, ticked and held
 *   POST /studio/load-rules                                  the choice saved: `dataset`, `pipeline`, each `apply` ticked, each `hit-<rule>`
 *
 * In the Studio's frame with Pipelines as the open place. It is not the Pipelines place, which IS4a's page names (F1). Every read and
 * write is made as the person (`conduit.ts`) and the Conduit authorises each (rules 3 and 4): the right to edit pipelines, the case's
 * gate at the editor's level and the recipe's gate. A refusal by any of them is one sentence (`refusalWords`), with nothing of a rule.
 * A save reads the step again and sends React's `checksToSend` for it, exactly `{"checks": [...]}`: the ticked rules the step offers
 * and their hits, never the anti-forgery token, the case or a rule the step does not offer. Its outcome is said once in a banner held
 * in the session for the page's next view, never in the address. A step the page cannot read whole is said in words, never drawn in
 * part (rule 2). The rules are written by analysts in Rules and alerts; nothing here writes one.
 */
import type { Request, Response } from "express";

import { ConduitUnreachable, v1 } from "./conduit.js";
import type { Conduit, Reply } from "./conduit.js";
import type { PageModule } from "./pages.js";
import { context, loadFrame, one } from "./studio.js";
import type { Frame } from "./studio.js";
import { mapRows } from "./views/datasetMapWords.js";
import { choiceRows } from "./views/pipelineChoice.js";
import type { ChoiceRow } from "./views/pipelineChoice.js";
import { LOAD_RULES_WORDS, aboutRule, checksToSend, choiceOf, holdFixed, initialChoice, readChecks, runsWords } from "./views/loadRulesWords.js";
import type { ChecksView, Choice } from "./views/loadRulesWords.js";
import { refusalWords, whyNot, type Why } from "./views/studioWords.js";

declare module "express-session" {
  interface SessionData {
    /** A choice just saved: the page says so once, at its next view of that pipeline (slice CK1). */
    loadRulesSaved?: { datasetId: string; pipeline: string; words: string };
    /** The dataset's own load rules just saved (p58): said once at the list's next view. */
    datasetRulesSaved?: { datasetId: string; words: string };
  }
}

const PATH = "/studio/load-rules";
const MAX_ID_CHARS = 200;
const SAVE_NEEDS = ["edit_pipelines"] as const;

interface RuleRow {
  id: string;
  name: string;
  about: string;
  words: string;
  runs: string;
  on: boolean;
  fixedOn: boolean;
  canHold: boolean;
  holdFixed: boolean;
  onHit: string;
}

/** A rule as the settings list says it (the prototype's `p:rules`; hand-off dfl 001, p58): `ui/summaryList.njk`'s row. */
interface ListRow {
  key: string;
  value: string;
  action: { href: string; text: string; hidden: string };
}

/** The dataset's own load rules as the Conduit holds them (`DatasetLoadRules`), the fields the page draws. */
interface DatasetRules {
  unfit_rows: string;
  match_strictness: string;
  vanished_rows: string;
  change_limit: number | null;
  version: number;
}

/** The form's values: the stored ones, or what was posted and refused. */
interface SettingsForm {
  unfit: string;
  strict: string;
  vanished: string;
  limit: string;
  reason: string;
}

interface PageView {
  /** `list`: the choice and the settings list; `rules`: the form, opened by a rule's Change or redrawn after a refused save;
   *  `settings`: the dataset's own load rules' form (p58). */
  kind: "none" | "pipelines" | "refused" | "unreadable" | "rules" | "list" | "settings";
  /** The dataset's own four settings as a settings list (p58); null where they could not be read or are not the person's to read. */
  settings: ListRow[] | null;
  settingsProblem: string | null;
  /** The dataset's own rules just saved (p58), said once above the list. */
  datasetBanner: string | null;
  form: SettingsForm | null;
  problem: string | null;
  banner: string | null;
  choices: ChoiceRow[];
  list: ListRow[];
  pipelineId: string | null;
  pipelineName: string | null;
  notChosen: boolean;
  rows: RuleRow[];
  whySave: Why;
  back: string;
}

const listHref = (datasetId: string): string => `${PATH}?dataset=${encodeURIComponent(datasetId)}`;
const pipelineHref = (datasetId: string, pipeline: string): string => `${PATH}?${new URLSearchParams({ dataset: datasetId, pipeline }).toString()}`;
const changeHref = (datasetId: string, pipeline: string): string => `${pipelineHref(datasetId, pipeline)}&view=change`;
const plainId = (value: string | undefined): string | null =>
  value !== undefined && value !== "" && value.length <= MAX_ID_CHARS && /^[A-Za-z0-9._:-]+$/.test(value) && !/^\.+$/.test(value) ? value : null;

async function ask(conduit: Conduit, call: Parameters<Conduit>[0]): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

const refusedStatus = (reply: Reply | undefined): number | null =>
  reply?.status === 401 || reply?.status === 403 || reply?.status === 404 ? reply.status : null;

function bare(frame: Frame, kind: PageView["kind"], problem: string | null = null): PageView {
  return {
    kind,
    settings: null,
    settingsProblem: null,
    datasetBanner: null,
    form: null,
    problem,
    banner: null,
    choices: [],
    list: [],
    pipelineId: null,
    pipelineName: null,
    notChosen: false,
    rows: [],
    whySave: null,
    back: listHref(frame.datasetId ?? ""),
  };
}

/** A rule's setting in words: whether it judges these loads, when, and what a hit does; then its scope, severity and status. */
function listOf(rows: RuleRow[], datasetId: string, pipeline: string): ListRow[] {
  return rows.map((r) => {
    const hit = r.canHold && r.onHit === "hold" ? LOAD_RULES_WORDS.hits[1]?.text : LOAD_RULES_WORDS.hits[0]?.text;
    const setting = r.on ? LOAD_RULES_WORDS.settingOn(r.runs, hit ?? "") : LOAD_RULES_WORDS.settingOff;
    return {
      key: r.name,
      value: `${setting}. ${r.about}`,
      action: { href: `${changeHref(datasetId, pipeline)}#rule-${r.id}`, text: LOAD_RULES_WORDS.change, hidden: ` ${r.name}` },
    };
  });
}

const DR = LOAD_RULES_WORDS.datasetRules;
const settingsHref = (datasetId: string): string => `${listHref(datasetId)}&view=settings`;

/** The dataset's load rules, whole, or undefined (unreadable, refused, or not the shape the Conduit says). */
function readDatasetRules(value: unknown): DatasetRules | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const v = value as Record<string, unknown>;
  const limit = v["change_limit"];
  if (typeof v["unfit_rows"] !== "string" || typeof v["match_strictness"] !== "string" || typeof v["vanished_rows"] !== "string") return undefined;
  if (limit !== null && typeof limit !== "number") return undefined;
  return { unfit_rows: v["unfit_rows"], match_strictness: v["match_strictness"], vanished_rows: v["vanished_rows"], change_limit: limit, version: typeof v["version"] === "number" ? v["version"] : 0 };
}

const wordsIn = (table: Record<string, string>, key: string): string => table[key] ?? key;

/** The four settings as v9 says them (p58): each a row with its words and a Change to the one form. */
function settingsOf(rules: DatasetRules, datasetId: string): ListRow[] {
  const change = (hidden: string): ListRow["action"] => ({ href: settingsHref(datasetId), text: LOAD_RULES_WORDS.change, hidden: ` ${hidden}` });
  return [
    { key: DR.unfitKey, value: wordsIn(DR.unfit, rules.unfit_rows), action: change(DR.unfitKey) },
    { key: DR.strictKey, value: DR.strict(wordsIn(DR.levels, rules.match_strictness)), action: change(DR.strictKey) },
    { key: DR.vanishedKey, value: wordsIn(DR.vanished, rules.vanished_rows), action: change(DR.vanishedKey) },
    { key: DR.limitKey, value: rules.change_limit === null ? DR.noLimit : DR.limit(rules.change_limit), action: change(DR.limitKey) },
  ];
}

async function readRulesOf(frame: Frame): Promise<{ reply: Reply | undefined; rules: DatasetRules | undefined }> {
  if (frame.datasetId === null || frame.conduit === undefined) return { reply: undefined, rules: undefined };
  const reply = await ask(frame.conduit, { path: v1("datasets", frame.datasetId, "load-rules") });
  return { reply, rules: reply?.status === 200 ? readDatasetRules(reply.json) : undefined };
}

/**
 * The dataset's own load rules for the list. A refusal draws nothing of them (the Conduit decides who may read, rule 3: the
 * pipeline's rules below ask the same right); a read that fails says so in one sentence, never a part.
 */
async function withSettings(frame: Frame, view: PageView): Promise<PageView> {
  if (frame.datasetId === null) return view;
  const { reply, rules } = await readRulesOf(frame);
  if (reply === undefined || reply.status >= 500) return { ...view, settingsProblem: DR.unreadable };
  return rules === undefined ? view : { ...view, settings: settingsOf(rules, frame.datasetId) };
}

const formOfRules = (rules: DatasetRules): SettingsForm => ({
  unfit: rules.unfit_rows,
  strict: rules.match_strictness,
  vanished: rules.vanished_rows,
  limit: rules.change_limit === null ? "" : String(rules.change_limit),
  reason: "",
});

/** The form for the dataset's own load rules, from what is stored, or from what was posted and refused. */
async function showSettings(
  req: Request,
  res: Response,
  frame: Frame,
  over: { problem?: string | null; posted?: SettingsForm; status?: number } = {},
): Promise<void> {
  if (frame.datasetId === null || frame.conduit === undefined) {
    render(req, res, frame, bare(frame, "none"));
    return;
  }
  const { reply, rules } = await readRulesOf(frame);
  const refused = refusedStatus(reply);
  if (refused !== null) {
    render(req, res, frame, bare(frame, "refused", refusalWords(refused, undefined, LOAD_RULES_WORDS.refusedWhat)), refused);
    return;
  }
  if (rules === undefined) {
    render(req, res, frame, bare(frame, "unreadable", DR.unreadable), 502);
    return;
  }
  render(
    req,
    res,
    frame,
    { ...bare(frame, "settings", over.problem ?? null), form: over.posted ?? formOfRules(rules), whySave: whyNot(frame.rights, SAVE_NEEDS) },
    over.status ?? 200,
  );
}

function render(req: Request, res: Response, frame: Frame, view: PageView, status = 200): void {
  res.status(status).render("studio/load-rules", context(req, frame, { title: LOAD_RULES_WORDS.title, lv: view, lw: LOAD_RULES_WORDS }));
}

/** The pipeline's name as the registry the frame read gives it, or null when the registry does not hold it. */
function nameOf(frame: Frame, pipeline: string): string | null {
  const found = frame.registry?.list?.find((p) => String(p.recipe_id) === pipeline);
  return found?.label && found.label.trim() !== "" ? found.label : null;
}

function rowsOf(view: ChecksView, choice: Choice): RuleRow[] {
  return view.available.map((rule) => ({
    id: rule.rule_id,
    name: rule.name,
    about: aboutRule(rule),
    words: rule.words,
    runs: runsWords(rule.trigger, rule.kind),
    on: choice[rule.rule_id]?.on ?? false,
    fixedOn: rule.always_applies,
    canHold: rule.can_hold,
    holdFixed: holdFixed(rule),
    onHit: choice[rule.rule_id]?.onHit ?? "alert",
  }));
}

/**
 * The dataset's pipelines, from the registry the frame read: the same filter as the dataset map (DM7). With none, the page says so;
 * else the first is chosen and its rules drawn (the prototype opens on the list, with no step to pick from a table).
 */
async function showPipelines(req: Request, res: Response, frame: Frame): Promise<void> {
  if (frame.datasetId === null) {
    render(req, res, frame, bare(frame, "none"));
    return;
  }
  if (frame.datasetId === null) {
    render(req, res, frame, bare(frame, "none", LOAD_RULES_WORDS.noDataset));
    return;
  }
  const registry = frame.registry;
  if (registry === null || registry.list === undefined) {
    const refused = registry !== null && registry.status >= 400 && registry.status < 500;
    render(
      req,
      res,
      frame,
      bare(frame, refused ? "refused" : "unreadable", refused ? refusalWords(registry.status, undefined, LOAD_RULES_WORDS.refusedWhat) : LOAD_RULES_WORDS.pipelinesUnreadable),
      refused ? registry.status : 502,
    );
    return;
  }
  const first = mapRows(registry.list, frame.datasetId)[0];
  if (first === undefined) {
    render(req, res, frame, await withSettings(frame, bare(frame, "pipelines")));
    return;
  }
  await showRules(req, res, frame, first.id, { list: true });
}

/**
 * Reads the pipeline's step once and draws it: the rules with the choice in force (or, after a refused save, the choice posted), the
 * banner of a save just made, a problem above them. A refused or unreadable step draws none of it.
 */
async function showRules(
  req: Request,
  res: Response,
  frame: Frame,
  pipeline: string | null,
  over: { problem?: string | null; posted?: { ticked: ReadonlySet<string>; hits: ReadonlyMap<string, string> }; status?: number; read?: Reply | undefined; list?: boolean } = {},
): Promise<void> {
  if (frame.datasetId === null || frame.conduit === undefined) {
    render(req, res, frame, bare(frame, "none"));
    return;
  }
  if (pipeline === null) {
    render(req, res, frame, bare(frame, "refused", refusalWords(404, undefined, LOAD_RULES_WORDS.refusedWhat)), 404);
    return;
  }
  const reply = over.read ?? (await ask(frame.conduit, { path: v1("datasets", frame.datasetId, "ingest", "recipes", pipeline, "checks") }));
  const refused = refusedStatus(reply);
  if (refused !== null) {
    render(req, res, frame, bare(frame, "refused", refusalWords(refused, undefined, LOAD_RULES_WORDS.refusedWhat)), refused);
    return;
  }
  const view = reply?.status === 200 ? readChecks(reply.json) : undefined;
  if (view === undefined) {
    render(req, res, frame, bare(frame, "unreadable", LOAD_RULES_WORDS.unreadable), 502);
    return;
  }
  const held = req.session.loadRulesSaved;
  if (held !== undefined) delete req.session.loadRulesSaved;
  const banner = held !== undefined && held.datasetId === frame.datasetId && held.pipeline === pipeline ? held.words : null;
  const choice = over.posted === undefined ? initialChoice(view) : choiceOf(view, over.posted.ticked, over.posted.hits);
  const rows = rowsOf(view, choice);
  const pipelines = frame.registry?.list === undefined ? [] : mapRows(frame.registry.list, frame.datasetId);
  const savedRules = req.session.datasetRulesSaved;
  if (savedRules !== undefined && over.list === true) delete req.session.datasetRulesSaved;
  const base = bare(frame, over.list === true ? "list" : "rules", over.problem ?? null);
  const withRules = over.list === true ? await withSettings(frame, base) : base;
  render(
    req,
    res,
    frame,
    {
      ...withRules,
      banner,
      datasetBanner: savedRules !== undefined && savedRules.datasetId === frame.datasetId && over.list === true ? savedRules.words : null,
      choices: choiceRows(pipelines, pipeline),
      list: listOf(rows, frame.datasetId, pipeline),
      pipelineId: pipeline,
      pipelineName: nameOf(frame, pipeline),
      notChosen: !view.chosen,
      rows,
      whySave: whyNot(frame.rights, SAVE_NEEDS),
      back: pipelineHref(frame.datasetId, pipeline),
    },
    over.status ?? 200,
  );
}

async function loadRulesGet(req: Request, res: Response): Promise<void> {
  const frame = await loadFrame(req, res, {
    path: PATH,
    place: "pipelines",
    dataset: one(req.query["dataset"]),
  });
  if (frame === "sent") return;
  if (one(req.query["view"]) === "settings") {
    await showSettings(req, res, frame);
    return;
  }
  const asked = req.query["pipeline"];
  if (asked === undefined) {
    await showPipelines(req, res, frame);
    return;
  }
  // The settings list, unless a rule's Change opened the form.
  await showRules(req, res, frame, plainId(one(asked)), { list: one(req.query["view"]) !== "change" });
}

/** The form's fields: each one string, or every string of a field the form repeats (the ticked boxes). */
function formOf(req: Request): { one: (key: string) => string | undefined; all: (key: string) => string[]; keys: string[] } {
  const body: unknown = req.body;
  const fields = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const all = (key: string): string[] => {
    const value = fields[key];
    if (typeof value === "string") return [value];
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  };
  return { one: (key) => (typeof fields[key] === "string" ? fields[key] : undefined), all, keys: Object.keys(fields) };
}

const LIMIT_MAX = 10_000_000;

/** A save of the dataset's own load rules (p58): exactly the Conduit's `DatasetLoadRulesInput`, as the person; its outcome said once. */
async function datasetRulesPost(req: Request, res: Response, frame: Frame, form: ReturnType<typeof formOf>): Promise<void> {
  const posted: SettingsForm = {
    unfit: form.one("unfit_rows") ?? "",
    strict: form.one("match_strictness") ?? "",
    vanished: form.one("vanished_rows") ?? "",
    limit: (form.one("change_limit") ?? "").trim(),
    reason: (form.one("reason") ?? "").trim(),
  };
  if (frame.datasetId === null || frame.conduit === undefined) {
    await showSettings(req, res, frame);
    return;
  }
  const limit = posted.limit === "" ? null : /^\d{1,8}$/.test(posted.limit) ? Number(posted.limit) : Number.NaN;
  if (limit !== null && (Number.isNaN(limit) || limit < 1 || limit > LIMIT_MAX)) {
    await showSettings(req, res, frame, { problem: DR.limitRefused, posted, status: 422 });
    return;
  }
  if (posted.reason.length > 500) {
    await showSettings(req, res, frame, { problem: DR.reasonRefused, posted, status: 422 });
    return;
  }
  const json = {
    unfit_rows: posted.unfit,
    match_strictness: posted.strict,
    vanished_rows: posted.vanished,
    change_limit: limit,
    ...(posted.reason === "" ? {} : { reason: posted.reason }),
  };
  const reply = await ask(frame.conduit, { method: "PUT", path: v1("datasets", frame.datasetId, "load-rules"), json });
  const saved = reply?.status === 200 ? readDatasetRules(reply.json) : undefined;
  if (saved !== undefined) {
    req.session.datasetRulesSaved = { datasetId: frame.datasetId, words: DR.saved(saved.version) };
    res.redirect(303, listHref(frame.datasetId));
    return;
  }
  const refused = refusedStatus(reply);
  if (refused !== null) {
    render(req, res, frame, bare(frame, "refused", refusalWords(refused, undefined, LOAD_RULES_WORDS.failedWhat)), refused);
    return;
  }
  const status = reply === undefined || reply.status >= 500 ? 502 : reply.status;
  const words = reply !== undefined && reply.status >= 400 && reply.status < 500 ? refusalWords(reply.status, reply.json, LOAD_RULES_WORDS.failedWhat) : refusalWords(502, undefined, LOAD_RULES_WORDS.failedWhat);
  if (status === 409) {
    render(req, res, frame, bare(frame, "refused", words), 409);
    return;
  }
  await showSettings(req, res, frame, { problem: words, posted, status });
}

async function loadRulesPost(req: Request, res: Response): Promise<void> {
  const form = formOf(req);
  const frame = await loadFrame(req, res, { path: PATH, place: "pipelines", dataset: form.one("dataset") });
  if (frame === "sent") return;
  if (form.one("scope") === "dataset") {
    await datasetRulesPost(req, res, frame, form);
    return;
  }
  const pipeline = plainId(form.one("pipeline"));
  if (frame.datasetId === null || frame.conduit === undefined || pipeline === null) {
    await showRules(req, res, frame, pipeline);
    return;
  }
  const ticked = new Set(form.all("apply"));
  const hits = new Map<string, string>();
  for (const key of form.keys) if (key.startsWith("hit-")) hits.set(key.slice(4), form.one(key) ?? "");
  const posted = { ticked, hits };
  // The step is read again, so what is sent is against the rules it offers now, never a rule the form names that it does not.
  const path = v1("datasets", frame.datasetId, "ingest", "recipes", pipeline, "checks");
  const read = await ask(frame.conduit, { path });
  const view = read?.status === 200 ? readChecks(read.json) : undefined;
  if (view === undefined) {
    await showRules(req, res, frame, pipeline, { read });
    return;
  }
  const reply = await ask(frame.conduit, { method: "PUT", path, json: { checks: checksToSend(view, choiceOf(view, ticked, hits)) } });
  if (reply?.status === 200) {
    const saved = readChecks(reply.json);
    req.session.loadRulesSaved = { datasetId: frame.datasetId, pipeline, words: LOAD_RULES_WORDS.saved(saved?.checks.length ?? 0) };
    res.redirect(303, pipelineHref(frame.datasetId, pipeline));
    return;
  }
  const refused = refusedStatus(reply);
  if (refused !== null) {
    render(req, res, frame, bare(frame, "refused", refusalWords(refused, undefined, LOAD_RULES_WORDS.failedWhat)), refused);
    return;
  }
  const said = reply?.json as { detail?: unknown } | undefined;
  const inner = said?.detail as { error?: unknown; message?: unknown } | undefined;
  const words =
    // `checks_refused`: the store's words, in `message`.
    typeof inner === "object" && inner !== null && inner.error === "checks_refused" && typeof inner.message === "string"
      ? inner.message
      : reply !== undefined && reply.status >= 400 && reply.status < 500
        ? refusalWords(reply.status, reply.json, LOAD_RULES_WORDS.failedWhat)
        : refusalWords(502, undefined, LOAD_RULES_WORDS.failedWhat);
  // The page is drawn from the step read for this save, with what was ticked and chosen kept.
  await showRules(req, res, frame, pipeline, { problem: words, posted, status: reply === undefined || reply.status >= 500 ? 502 : reply.status, read });
}

export const loadRules: PageModule = {
  id: "studio-checks",
  path: "/studio/load-rules",
  methods: ["GET", "POST"],
  // The GOV.UK tree's alone (slice CK1; the Default twin is owed for 0.7.5). Opened with Pipelines as the open place, it names no place
  // of its own: the Pipelines place is IS4a's page.
  trees: ["govuk"],
  handler: async (req, res) => {
    if (req.method === "POST") await loadRulesPost(req, res);
    else await loadRulesGet(req, res);
  },
};
