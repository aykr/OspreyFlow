/**
 * One rule's page and *Changes*, on the Rules and Monitoring page of the GOV.UK tree (slice RM2a2; ADR-146 decisions 3, 5 and 6; ADR-109
 * ruling 1; ADR-152 decisions 5, 6, 7 and 12; FUNCTIONS row `alert-rules`, whose one page this is a view of; scenario RU from RU14):
 *
 *   GET /rules?case={case id}&rule={rule id}[&from={alert id}]     one rule, read-only
 *   GET /rules?case={case id}&rule={rule id}&export=bpmn|dmn        its standard file, as an attachment
 *   GET /rules?case={case id}&changes=1[&offset={n}]                the case's rule audit, 100 at a time
 *
 * **One rule is picked from the reader's own rules list** (`GET /v1/investigations/{id}/rules`; Q1 (a)): there is no route for one rule,
 * and the list is already as the reader (each rule within their dataset reach, in the store's `WHERE`), so an id not in it is the unknown
 * path's page and nothing more is asked. Its sentence is drawn from the rule the list sent, in React's words (`ruleWords.ts`): the
 * sentence route the brief names reads a drawn pattern back as a sentence, and is not asked. Then, each as the person: their rights
 * (`/v1/me/rights`, only to offer *Changes* to a holder of `read_rule_audit`: presentation, the audit route still decides), the rule's
 * versions, a scheduled rule's runs (never asked for a rule that runs as data loads, which the route refuses in words), and the alert it
 * was opened from (ADR-146 decision 6: its explanation in this case, drawn as the inset only when this rule raised it; an alert the reader
 * cannot see, one that is not there and one another rule raised all draw the page as it is without it).
 *
 * **A download is a link** (Q2 (a)): its file is the route's own, sent as it came, with the route's own file name. The route writes the
 * export ledger and the audit; a reload downloads again and is recorded again, as React's download is. It is offered only for a rule the
 * route keeps files for (written as a sentence, naming one dataset); a hand-made address for any other is the unknown path's page.
 *
 * **Access control is the Conduit's, and this page adds none and takes none away** (rules 3 and 4; decision 5). Every refusal of a read
 * that the page draws from is the unknown path's page, with none of the Conduit's words; a 401 the Studio's words to sign in again; a
 * failure or a body the strict reader cannot read, "could not be read" (502).
 */
import type { Request, Response } from "express";

import { ConduitUnreachable, v1 } from "./conduit.js";
import { SessionEnded, requestContext } from "./door.js";
import type { Call, Conduit, Reply } from "./conduit.js";
import type { ForwardSettings } from "./config.js";
import { identifier } from "./plainName.js";
import { NOT_FOUND } from "./views/notFoundWords.js";
import { answerRefusal } from "./rulesRefused.js";
import { RULES_REFUSED_WORDS } from "./views/rulesRefusedWords.js";
import { RULE_WORDS, readAudit, readRules, readSchedule, readVersions, ruleControls, ruleView } from "./views/ruleWords.js";
import { RULES_PATH, RULES_WORDS, rulesHref } from "./views/rulesWords.js";
import { refusalWords } from "./views/studioWords.js";

interface Settings {
  forward: ForwardSettings | undefined;
  log: (message: string) => void;
}

const KINDS = ["bpmn", "dmn"];

export const ruleHref = (caseId: string, ruleId: string, more = ""): string =>
  `${RULES_PATH}?case=${encodeURIComponent(caseId)}&rule=${encodeURIComponent(ruleId)}${more}`;
export const changesHref = (caseId: string, offset = 0): string =>
  `${RULES_PATH}?case=${encodeURIComponent(caseId)}&changes=1${offset > 0 ? `&offset=${offset}` : ""}`;

const notFound = (res: Response): void => void res.status(404).render("error", { ...NOT_FOUND });

function draw(res: Response, status: number, view: Record<string, unknown>): void {
  const title = typeof view["title"] === "string" ? view["title"] : RULES_WORDS.title;
  res.status(status).render("rule", { title, page: "rules", words: RULE_WORDS, view });
}

function unreadable(res: Response, settings: Settings, what: string, status = 502): void {
  settings.log(`pages: rules: ${what} could not be read (${status})`);
  draw(res, status, { kind: "unreadable", message: what === "the changes" ? RULE_WORDS.auditUnreadable : RULE_WORDS.unreadable });
}

async function ask(conduit: Conduit, call: Call): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

async function open(req: Request, res: Response, settings: Settings): Promise<Conduit | undefined> {
  const door = requestContext(req);
  if (!door.signedIn || !settings.forward) {
    unreadable(res, settings, "the rule", 503);
    return undefined;
  }
  try {
    return await door.conduit({ log: settings.log });
  } catch (error) {
    if (error instanceof SessionEnded) throw error;
    settings.log("pages: rules: the person's access could not be prepared (502)");
    draw(res, 502, { kind: "unreadable", message: RULE_WORDS.unreadable });
    return undefined;
  }
}

const RULES_BACK = "Back to all alert rules";
/** What raises alerts in the case a call is to (every call here is under `/v1/investigations/{case}/`), or Home. */
function rulesOfCall(call: Call): string {
  const parts = call.path.split("/");
  return parts[2] === "investigations" && parts[3] ? RULES_PATH + "?case=" + parts[3] : "/";
}

/** A read the page draws from: its body, or `undefined` once the page's own answer is sent (a refusal, an ending, a failure). */
async function readOrAnswer(conduit: Conduit, call: Call, res: Response, settings: Settings, what: string, doing?: string): Promise<Reply | undefined> {
  const reply = await ask(conduit, call);
  if (reply === undefined || reply.status >= 500) return void unreadable(res, settings, what);
  if (reply.status === 401) return void draw(res, 401, { kind: "ended", ended: refusalWords(401, undefined, "") });
  // Batch 4, REQ-044: a refusal about the person is named; 0.7.6 item 8.27: one for the case's level names the level (`doing`: what the
  // person was doing); any other is the page of a path nothing serves (rule 3).
  if (reply.status >= 400) return void answerRefusal(res, reply.status, reply.json, { text: RULES_BACK, href: rulesOfCall(call) }, doing);
  if (reply.status !== 200) return void unreadable(res, settings, what);
  return reply;
}

/** What a rule's page says after its own action (W14): the action's result, its status, and the turning down's reason as typed. */
interface Said {
  status: number;
  /** What the action did, said as a success (the address's own `done`). */
  success?: string;
  /** Why it was not done. */
  result?: string;
  problem?: string;
  reason?: string;
}

/** `GET /rules?case=…&rule=…`: one rule, or (with `export`) its file. */
export async function ruleGet(req: Request, res: Response, caseId: string): Promise<void> {
  const settings = req.app.locals["studio"] as Settings;
  const ruleId = identifier(req.query["rule"]);
  if (ruleId === undefined) return notFound(res);
  const exporting = req.query["export"];
  if (exporting !== undefined && !(typeof exporting === "string" && KINDS.includes(exporting))) return notFound(res);
  const conduit = await open(req, res, settings);
  if (conduit === undefined) return;
  // W14: after an action, its result (the address's own `done`, one of the page's own words, else nothing).
  const done = typeof req.query["done"] === "string" ? RULE_WORDS.done[req.query["done"]] : undefined;
  return showRule(req, res, caseId, ruleId, conduit, { status: 200, ...(done === undefined ? {} : { success: done }) });
}

/** The rule's page as `ruleGet` draws it (or its file), with what `said` adds after an action. */
async function showRule(req: Request, res: Response, caseId: string, ruleId: string, conduit: Conduit, said: Said): Promise<void> {
  const settings = req.app.locals["studio"] as Settings;
  const exporting = req.method === "GET" ? req.query["export"] : undefined;
  const listed = await readOrAnswer(conduit, { path: v1("investigations", caseId, "rules") }, res, settings, "the rule");
  if (listed === undefined) return;
  const rules = readRules(listed.json);
  if (rules === undefined) return unreadable(res, settings, "the rule");
  const rule = rules.find((r) => r["id"] === ruleId);
  if (rule === undefined) return notFound(res);
  const view = ruleView(rule);

  if (typeof exporting === "string") {
    if (!view.hasFiles) return notFound(res);
    const file = await readOrAnswer(conduit, { path: v1("investigations", caseId, "rules", ruleId, `export.${exporting}`) }, res, settings, "the rule");
    if (file === undefined) return;
    if (file.json !== undefined || !file.text.startsWith("<?xml")) return unreadable(res, settings, "the rule");
    res.status(200);
    res.set("Content-Type", "application/xml; charset=utf-8");
    res.set("Content-Disposition", `attachment; filename="${view.fileName(exporting)}"`);
    res.send(file.text);
    return;
  }

  // Only to offer Changes, as React's place does (`RulesPlace.tsx`: an Author of the case, or the administrator): the person's rights and
  // their level on the case, from the case list every case surface reads. Not a gate: the audit route decides. Anything but each route's
  // answer offers nothing.
  const rights = await ask(conduit, { path: v1("me", "rights") });
  const held = rights?.status === 200 && typeof rights.json === "object" && rights.json !== null ? (rights.json as { rights?: unknown }).rights : undefined;
  const cases = await ask(conduit, { path: v1("investigations") });
  const mine = cases?.status === 200 && Array.isArray(cases.json) ? (cases.json as unknown[]).find((c) => typeof c === "object" && c !== null && (c as Record<string, unknown>)["id"] === caseId) : undefined;
  const level = typeof mine === "object" && mine !== null ? (mine as Record<string, unknown>)["level"] : undefined;
  const mayAudit = Array.isArray(held) && held.includes("read_rule_audit") && (level === "author" || held.includes("administer_system"));

  const versionsReply = await readOrAnswer(conduit, { path: v1("investigations", caseId, "rules", ruleId, "versions") }, res, settings, "the rule");
  if (versionsReply === undefined) return;
  const versions = readVersions(versionsReply.json);
  if (versions === undefined) return unreadable(res, settings, "the rule");

  let schedule: ReturnType<typeof readSchedule>;
  if (view.scheduled) {
    const runs = await ask(conduit, { path: v1("investigations", caseId, "rules", ruleId, "runs") });
    // The route's "not a scheduled rule" (422) removes the section alone; any other refusal is the page's.
    if (runs?.status !== 422) {
      if (runs === undefined || runs.status >= 500) return unreadable(res, settings, "the rule");
      if (runs.status === 401) return draw(res, 401, { kind: "ended", ended: refusalWords(401, undefined, "") });
      if (runs.status >= 400) return notFound(res);
      schedule = readSchedule(runs.json);
      if (schedule === undefined) return unreadable(res, settings, "the rule");
    }
  }

  // ADR-146 decision 6: the inset only for an alert of this case this rule raised; every other answer draws the page without it.
  let from: { title: string; href: string } | undefined;
  const fromId = identifier(req.query["from"]);
  if (fromId !== undefined) {
    const raised = await ask(conduit, { path: v1("investigations", caseId, "alert-queue", fromId) });
    const body = raised?.status === 200 && typeof raised.json === "object" && raised.json !== null ? (raised.json as Record<string, unknown>) : undefined;
    const alert = body !== undefined && typeof body["alert"] === "object" && body["alert"] !== null ? (body["alert"] as Record<string, unknown>) : undefined;
    if (alert?.["rule_id"] === `typology:${ruleId}` && typeof body?.["summary"] === "string") {
      from = { title: body["summary"], href: `/alerts?alert=${encodeURIComponent(fromId)}` };
    }
  }

  // W14: the controls, each on the list's own yes for this reader (`ruleControls`); the confirmation and the turning down's reason are
  // views of the same page (`stop=1`, `turn-down=1`), drawn only where the control is.
  const controls = ruleControls(rule, {
    stop: req.query["stop"] === "1",
    turnDown: req.query["turn-down"] === "1" || said.problem !== undefined,
  });
  draw(res, said.status, {
    kind: "rule",
    title: view.name,
    rule: view,
    controls,
    act: ruleHref(caseId, ruleId),
    stopHref: ruleHref(caseId, ruleId, "&stop=1"),
    turnDownHref: ruleHref(caseId, ruleId, "&turn-down=1"),
    backHref: ruleHref(caseId, ruleId),
    success: said.success,
    result: said.result,
    problem: said.problem,
    reason: said.reason ?? "",
    versions,
    schedule,
    from,
    files: view.hasFiles ? KINDS.map((kind) => ({ text: RULE_WORDS.download(kind), href: ruleHref(caseId, ruleId, `&export=${kind}`) })) : undefined,
    alertsHref: `/alert-queue?case=${encodeURIComponent(caseId)}`,
    changesHref: mayAudit ? changesHref(caseId) : undefined,
    rulesHref: rulesHref(caseId),
    // RULE-ED (R113): a rule with a draft waiting leads to it, where it is previewed, tested and deployed by whoever may.
    draftHref: hasDraft(versionsReply.json, rule["status"]) ? `${rulesHref(caseId)}&draft=${encodeURIComponent(ruleId)}` : undefined,
  });
}

/** W14: each action of a rule's page, the route it calls, and what the page then says (`RULE_WORDS.done`). */
const ACTS: Record<string, { route: string; done: string }> = {
  stop: { route: "retire", done: "stopped" },
  ask: { route: "retire", done: "asked" },
  withdraw: { route: "reject", done: "withdrawn" },
  approve: { route: "approve", done: "approved" },
  "turn-down": { route: "reject", done: "turned-down" },
  "start-again": { route: "resume", done: "started-again" },
};

const formField = (req: Request, name: string): string => {
  const body = req.body as Record<string, unknown> | undefined;
  const value = typeof body === "object" && body !== null ? body[name] : undefined;
  return typeof value === "string" ? value : "";
};

/**
 * `POST /rules?case=…&rule=…` (W14; ADR-146 Amendment 14): one of the rule's controls, as its route: Stop this rule and Ask to stop this
 * rule (`…/retire`), Withdraw the request and Turn down (`…/reject`, with the reason: the route's own words for withdrawing are its
 * rejection by the person who asked), Approve (`…/approve`) and Start it again (`…/resume`). The route decides: a yes is the rule's page
 * again with what happened said (a redirect, so a reload asks nothing again); a refusal in words is the page as it now is, with that said;
 * an ending, the Studio's words to sign in again; a rule not there, the unknown path's page.
 */
export async function ruleAct(req: Request, res: Response, caseId: string): Promise<void> {
  const settings = req.app.locals["studio"] as Settings;
  const ruleId = identifier(req.query["rule"]);
  const act = ACTS[formField(req, "act")];
  if (ruleId === undefined || act === undefined) return notFound(res);
  const conduit = await open(req, res, settings);
  if (conduit === undefined) return;
  let json: Record<string, string> | undefined;
  if (act.route === "reject") {
    const reason = formField(req, "act") === "withdraw" ? RULE_WORDS.withdrawReason : formField(req, "reason").trim();
    if (reason === "" || reason.length > 1000) {
      return showRule(req, res, caseId, ruleId, conduit, { status: 400, problem: reason === "" ? RULE_WORDS.whyMissing : RULE_WORDS.whyTooLong, reason });
    }
    json = { reason };
  }
  // Withdrawing says so (`?withdraw=true`): the Conduit binds it to the person who asked, where it is written, so an old page
  // cannot take back a later request, and a turning down is never recorded as a withdrawal.
  const withdrawing = formField(req, "act") === "withdraw";
  const sent = await ask(conduit, {
    method: "POST",
    path: v1("investigations", caseId, "rules", ruleId, act.route),
    ...(withdrawing ? { query: { withdraw: "true" } } : {}),
    ...(json ? { json } : {}),
  });
  if (sent?.status === 401) return draw(res, 401, { kind: "ended", ended: refusalWords(401, undefined, "") });
  if (sent?.status === 404) return notFound(res);
  if (sent?.status === 200) {
    // A stop of a rule for every case waits for a second administrator: said as asked, whichever control sent it.
    const waits = act.route === "retire" && (sent.json as Record<string, unknown> | null)?.["pending_action"] === "retire";
    return void res.redirect(303, ruleHref(caseId, ruleId, `&done=${waits ? "asked" : act.done}`));
  }
  if (sent !== undefined && sent.status >= 400 && sent.status < 500) return showRule(req, res, caseId, ruleId, conduit, { status: sent.status, result: RULE_WORDS.refusedNow });
  settings.log(`pages: rules: a rule's ${act.route} could not be sent (${sent?.status ?? "unreachable"})`);
  return showRule(req, res, caseId, ruleId, conduit, { status: 502, result: RULE_WORDS.actFailed });
}

/**
 * Whether the page leads to the rule's draft: its versions (`GET …/rules/{id}/versions`, read and checked above) hold one, and the
 * rule is not stopped. W14: a stopped rule's draft stays a draft and never goes live (Make live answers 409), so the way to it would
 * lead nowhere.
 */
export const hasDraft = (versions: unknown, status?: unknown): boolean =>
  status !== "retired" &&
  Array.isArray(versions) &&
  versions.some((v) => typeof v === "object" && v !== null && (v as Record<string, unknown>)["status"] === "draft");

/** `GET /rules?case=…&changes=1[&offset=…]`: the case's rule audit, a page at a time, with its total and the way on. */
export async function changesGet(req: Request, res: Response, caseId: string): Promise<void> {
  const settings = req.app.locals["studio"] as Settings;
  const asked = req.query["offset"];
  if (asked !== undefined && !(typeof asked === "string" && /^\d{1,6}$/.test(asked))) return notFound(res);
  const offset = asked === undefined ? 0 : Number(asked);
  const conduit = await open(req, res, settings);
  if (conduit === undefined) return;
  const call: Call = { path: v1("investigations", caseId, "rules", "audit"), ...(offset > 0 ? { query: { offset } } : {}) };
  const reply = await readOrAnswer(conduit, call, res, settings, "the changes", RULES_REFUSED_WORDS.doing["read_rule_audit"]);
  if (reply === undefined) return;
  const audit = readAudit(reply.json);
  if (audit === undefined) return unreadable(res, settings, "the changes");
  const last = offset + audit.rows.length;
  draw(res, 200, {
    kind: "changes",
    title: RULE_WORDS.changesTitle,
    showing: RULE_WORDS.showing(offset + 1, last, audit.total),
    rows: audit.rows,
    more: last < audit.total && audit.rows.length > 0 ? changesHref(caseId, last) : undefined,
    rulesHref: rulesHref(caseId),
  });
}

