/**
 * Admin › Ask safeguards, a section of the Admin page (0.7.6 item 4.1, "six tabs"; the owner's ruling D-177: the prototype does not draw
 * it, so it is built to the pattern of the drawn Admin pages, Models and Dashboards; ADR-158 Amendments 2, 3 and 5; ADR-112 Amendment 17):
 *
 *   GET   /admin?section=ask-safeguards[&tab=overview]       the safeguards' register and each one's state here (the report's `safeguards`)
 *   GET   …&tab=report[&start=…&end=…&names=yes]             the assurance report for a period: what each did, the models, the alerts by
 *                                                            watch, the people only when asked, what the safeguards do not do
 *   GET   …&tab=alerts                                       every alert, open and closed, each open one with *Close*
 *   GET   …&tab=watches                                      the six watches, each with *Change*
 *   GET   …&tab=words                                        the word list, each word with *Remove*, and *Add to the list*
 *   GET   …&tab=changes                                      every change to a watch, a threshold or the list
 *   GET   …&close=<alert id>                                 an open alert's close, with its reason (one level down)
 *   GET   …&watch=<watch>                                    a watch's on or off and threshold (one level down)
 *   POST  /admin?section=ask-safeguards                      action=close, watch, add-word, remove-word-ask (the question; it writes
 *                                                            nothing) or remove-word
 *
 * Each tab reads its own route as the person (`GET /v1/admin/ask-watch/…`), through the door a script's call takes (`conduit.ts`). Every
 * route asks `watch_ask` (ADR-112 Amendment 17: held by no built-in role, the Administrator's included), and the Ask watch's store asks it
 * again of every reader (rule 3; `ask_watch.holder`): this section checks no right itself and adds no rule. Its own read decides first,
 * so a person without the right gets the Admin refusal page every section gives (`page.ts`, naming the right) and learns nothing of the
 * page: no alert, no count, no name. Every refusal of any other kind is the page of a path nothing serves.
 *
 * A listed word is never put in an address: a word's removal is asked by a form, whose question is its own page. What a write did is said
 * once by the next page in fixed words, never with the word. There is no key on this page (the owner's key rules have nothing to hold).
 */
import type { Request } from "express";

import { ConduitUnreachable, v1 } from "../conduit.js";
import type { Call, Conduit, Reply } from "../conduit.js";
import { ADMIN_ASK_SAFEGUARDS_WORDS as W, TABS, alertsOf, changesOf, reportOf, watchName, watchesOf, when, windowWords, wordsOf, WATCH_NAMES } from "../views/adminAskSafeguardsWords.js";
import type { Alert, Report, Tab, WatchRow, WordRow } from "../views/adminAskSafeguardsWords.js";
import { refusalWords } from "../views/studioWords.js";
import { ask, refused } from "./section.js";
import type { Access, AdminSection, SectionOutcome } from "./section.js";

declare module "express-session" {
  interface SessionData {
    /** What a write did, said once by the tab it went back to. Fixed words only: never a listed word or a reason. */
    askSafeguardsSaid?: string;
  }
}

export const ASK_SAFEGUARDS_HREF = "/admin?section=ask-safeguards";
/** Admin › Audit filtered to the kind the watch's own work is recorded under (offered to a holder of read_audit; the Audit page's own query). */
export const ASK_SAFEGUARDS_AUDIT_HREF = "/admin?section=audit&kind=ask_safeguards";
const tabHref = (tab: Tab): string => (tab === "overview" ? ASK_SAFEGUARDS_HREF : `${ASK_SAFEGUARDS_HREF}&tab=${tab}`);
const QUERY_KEYS = new Set(["section", "tab", "start", "end", "names", "close", "watch"]);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ALERT_ID = /^[A-Za-z0-9._:-]{1,128}$/;
const REASON_MAX = 500;
const WORD_MAX = 100;
const THRESHOLD_MAX = 100_000;

type Errors = { field: string; words: string }[];

/** The six tabs, as links; the current one said, not linked (the cases list's tabs, `views/cases.njk`). */
const tabsFor = (current: Tab | null): { text: string; href: string; current: boolean }[] =>
  TABS.map((t) => ({ text: W.tabs[t], href: tabHref(t), current: t === current }));

function page(status: number, view: Record<string, unknown>, frame: boolean, extra: { title?: string; parent?: Tab } = {}): SectionOutcome {
  // One level down (a close, a watch's change, a word's removal): the way back is to its tab, the section's name the caption.
  const parent = extra.parent === undefined ? undefined : { label: W.tabs[extra.parent], href: tabHref(extra.parent), caption: W.label };
  const context = { title: extra.title ?? W.title, page: "admin-ask-safeguards", words: W, view, action: ASK_SAFEGUARDS_HREF, parent };
  return { kind: "page", status, template: "admin/ask-safeguards", context, frame };
}
const message = (status: number, words: string): SectionOutcome => page(status, { kind: "message", words }, false);
const unreadable = (status = 502): SectionOutcome => message(status, W.unreadable);
const notDone = (status = 502): SectionOutcome => message(status, W.notDone);
const ended = (): SectionOutcome => message(401, refusalWords(401, undefined, ""));
const stops = (r: unknown): r is SectionOutcome => typeof r === "object" && r !== null && "kind" in r && typeof (r as { kind: unknown }).kind === "string";

async function write(conduit: Conduit, call: Call): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

/** One read of a tab's route, as the person: its answer read strictly, or the outcome that stops the page. */
async function read<T>(conduit: Conduit, path: string, reader: (raw: unknown) => T | undefined, query?: Record<string, string | number>): Promise<SectionOutcome | { got: T }> {
  const reply = await ask(conduit, path, query);
  if (reply === undefined) return unreadable();
  if (reply.status === 401) return ended();
  if (refused(reply)) return { kind: "not-found" };
  const got = reply.status === 200 ? reader(reply.json) : undefined;
  return got === undefined ? unreadable() : { got };
}

/** The Conduit's own words for a refusal it gives in words (`{"detail": {"error", "message"}}`), or none. */
function wordsOf422(reply: Reply): { error: string; message: string } | undefined {
  const detail = (reply.json as { detail?: unknown } | null)?.detail as { error?: unknown; message?: unknown } | undefined;
  return typeof detail === "object" && detail !== null && typeof detail.error === "string" && typeof detail.message === "string" && detail.error !== "right_required"
    ? { error: detail.error, message: detail.message.endsWith(".") ? detail.message : `${detail.message}.` }
    : undefined;
}

function said(req: Request): string | null {
  const words = req.session.askSafeguardsSaid;
  if (words === undefined) return null;
  delete req.session.askSafeguardsSaid;
  return words;
}

const tabbed = (tab: Tab, view: Record<string, unknown>, status = 200): SectionOutcome => {
  const errors = (view["errors"] as Errors | undefined) ?? [];
  return page(status, { errorOn: Object.fromEntries(errors.map((e) => [e.field, e.words])), ...view, tab, tabs: tabsFor(tab) }, true);
};

// ------------------------------------------------------------------------------------------------ Overview and Report

const REPORT = v1("admin", "ask-watch", "assurance-report");

async function overview(req: Request, conduit: Conduit): Promise<SectionOutcome> {
  const got = await read(conduit, REPORT, reportOf);
  if (stops(got)) return got;
  const rows = got.got.safeguards.map((s) => ({ id: s.id, name: s.name, statement: s.statement, state: s.says, fixed: s.fixed }));
  return tabbed("overview", { kind: "overview", said: said(req), rows, reportHref: tabHref("report"), auditHref: ASK_SAFEGUARDS_AUDIT_HREF });
}

const isDay = (d: string): boolean => DAY.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

function reportView(r: Report): Record<string, unknown> {
  return {
    heading: W.reportHeading(r.start, r.end),
    madeAt: W.madeAt(when(r.madeAt)),
    activity: (Object.keys(W.activityRows) as (keyof Report["activity"])[]).map((k) => ({ key: W.activityRows[k], value: r.activity[k].toLocaleString("en-GB") })),
    models: r.models.map((m) => [m.engine ?? W.unnamed, m.model ?? W.unnamed, m.answered.toLocaleString("en-GB")]),
    alerts: r.alerts.map((a) => [watchName(a.watch), String(a.raised), String(a.closed), String(a.open)]),
    people: r.people === null ? null : r.people.map((p) => ({ who: p.name ?? p.person, raw: p.name === null, counts: p.alerts.map((c) => `${watchName(c.watch)}: ${c.alerts}`).join(", ") })),
    doesNotDo: r.doesNotDo,
  };
}

async function report(req: Request, conduit: Conduit): Promise<SectionOutcome> {
  const start = (req.query["start"] as string | undefined) ?? "";
  const end = (req.query["end"] as string | undefined) ?? "";
  const names = req.query["names"] as string | undefined;
  if (names !== undefined && names !== "yes") return { kind: "not-found" };
  const form = { start, end, names: names === "yes" };
  if ((start !== "" && !isDay(start)) || (end !== "" && !isDay(end))) {
    // A day the page can tell is no day: its own words, and nothing asked, after the right is asked first (a refusal decides).
    const first = await read(conduit, v1("admin", "ask-watch", "watches"), watchesOf);
    if (stops(first)) return first;
    return tabbed("report", { kind: "report", form, errors: [{ field: start !== "" && !isDay(start) ? "start" : "end", words: W.dateWrong }], report: null }, 422);
  }
  const query: Record<string, string> = {};
  if (start !== "") query["start"] = start;
  if (end !== "") query["end"] = end;
  if (form.names) query["names"] = "true";
  const reply = await ask(conduit, REPORT, Object.keys(query).length > 0 ? query : undefined);
  if (reply === undefined) return unreadable();
  if (reply.status === 401) return ended();
  const refusal = reply.status === 422 ? wordsOf422(reply) : undefined;
  if (refusal !== undefined) return tabbed("report", { kind: "report", form, errors: [{ field: "start", words: refusal.message }], report: null }, 422);
  if (refused(reply)) return { kind: "not-found" };
  const r = reply.status === 200 ? reportOf(reply.json) : undefined;
  if (r === undefined) return unreadable();
  return tabbed("report", { kind: "report", form: { start: start || r.start, end: end || r.end, names: form.names }, errors: [], report: reportView(r) });
}

// ------------------------------------------------------------------------------------------------ Alerts

const ALERTS = v1("admin", "ask-watch", "alerts");
const personOf = (a: Alert): { who: string; raw: boolean } => (a.personName !== null ? { who: a.personName, raw: false } : { who: a.person, raw: true });

async function alertsTab(req: Request, conduit: Conduit): Promise<SectionOutcome> {
  const got = await read(conduit, ALERTS, alertsOf);
  if (stops(got)) return got;
  const rows = got.got.map((a) => {
    const person = personOf(a);
    const raised = when(a.raisedAt);
    return {
      raised,
      watch: watchName(a.watch),
      person,
      figure: W.figure(a.figure, a.threshold, windowWords(a.windowHours)),
      word: a.word !== null && a.foundIn !== null ? W.wordFound(a.word, a.foundIn) : null,
      cases: a.caseIds,
      state: a.closedAt === null ? W.open : W.closedBy(a.closedByName ?? a.closedBy ?? "", when(a.closedAt), a.closeReason ?? ""),
      close: a.closedAt === null ? { href: `${ASK_SAFEGUARDS_HREF}&close=${encodeURIComponent(a.id)}`, words: W.closeLink(raised, person.who) } : null,
    };
  });
  return tabbed("alerts", { kind: "alerts", said: said(req), rows });
}

function closePage(status: number, a: Alert, reason: string, errors: Errors): SectionOutcome {
  const view = { kind: "close", id: a.id, about: W.closeAbout(watchName(a.watch), personOf(a).who, when(a.raisedAt)), reason, errors, errorOn: Object.fromEntries(errors.map((e) => [e.field, e.words])) };
  return page(status, view, true, { title: errors.length ? `${W.errorPrefix} ${W.closeTitle}` : W.closeTitle, parent: "alerts" });
}

/** The alert itself, from the list as the person reads it: an open one by that id, or the page of a path nothing serves. */
async function openAlert(conduit: Conduit, id: string): Promise<SectionOutcome | { alert: Alert }> {
  const got = await read(conduit, ALERTS, alertsOf);
  if (stops(got)) return got;
  const alert = got.got.find((a) => a.id === id && a.closedAt === null);
  return alert === undefined ? { kind: "not-found" } : { alert };
}

async function closeGet(conduit: Conduit, id: string): Promise<SectionOutcome> {
  const found = await openAlert(conduit, id);
  return stops(found) ? found : closePage(200, found.alert, "", []);
}

async function closePost(req: Request, conduit: Conduit, body: Record<string, unknown>): Promise<SectionOutcome> {
  const id = body["alert"];
  if (typeof id !== "string" || !ALERT_ID.test(id)) return { kind: "not-found" };
  const reason = typeof body["reason"] === "string" ? body["reason"].trim() : "";
  // The page's own checks first (`CloseAlertBody`: 1 to 500 characters): nothing is sent, but the list is read first, so a
  // person without the right is refused before any form is drawn back.
  if (reason === "" || reason.length > REASON_MAX) {
    const found = await openAlert(conduit, id);
    return stops(found) ? found : closePage(422, found.alert, reason, [{ field: "reason", words: reason === "" ? W.reasonMissing : W.reasonLong }]);
  }
  const reply = await write(conduit, { method: "POST", path: v1("admin", "ask-watch", "alerts", id, "close"), json: { reason } });
  if (reply === undefined) return notDone();
  if (reply.status === 401) return ended();
  if (reply.status === 200) {
    req.session.askSafeguardsSaid = W.closed;
    return { kind: "see-other", location: tabHref("alerts") };
  }
  // In words: an alert about yourself (403 `alert_about_yourself`), one already closed (409). Drawn back on the alert's own page.
  const refusal = wordsOf422(reply);
  if (refusal !== undefined && refusal.error !== "alert_not_found") {
    const found = await openAlert(conduit, id);
    return stops(found) ? (found.kind === "not-found" ? message(reply.status, refusal.message) : found) : closePage(reply.status, found.alert, reason, [{ field: "form", words: refusal.message }]);
  }
  if (reply.status === 403 || reply.status === 404) return { kind: "not-found" };
  return notDone();
}

// ------------------------------------------------------------------------------------------------ Watches

const WATCHES = v1("admin", "ask-watch", "watches");

async function watchesTab(req: Request, conduit: Conduit): Promise<SectionOutcome> {
  const got = await read(conduit, WATCHES, watchesOf);
  if (stops(got)) return got;
  const rows = got.got.map((w) => ({
    name: watchName(w.watch),
    says: w.says,
    on: w.active ? W.on : W.off,
    active: w.active,
    threshold: w.threshold.toLocaleString("en-GB"),
    window: windowWords(w.windowHours),
    changed: w.changedAt === null ? W.neverChanged : when(w.changedAt),
    change: { href: `${ASK_SAFEGUARDS_HREF}&watch=${encodeURIComponent(w.watch)}`, words: W.changeLink(watchName(w.watch)) },
  }));
  return tabbed("watches", { kind: "watches", said: said(req), rows });
}

interface WatchKept {
  active: string;
  threshold: string;
}

function watchPage(status: number, w: WatchRow, kept: WatchKept, errors: Errors): SectionOutcome {
  const name = watchName(w.watch);
  const view = {
    kind: "watch",
    watch: w.watch,
    name,
    says: w.says,
    active: [{ value: "on", text: W.on, checked: kept.active === "on" }, { value: "off", text: W.off, checked: kept.active === "off" }],
    threshold: kept.threshold,
    thresholdHint: W.thresholdHint(windowWords(w.windowHours)),
    errors,
    errorOn: Object.fromEntries(errors.map((e) => [e.field, e.words])),
  };
  return page(status, view, true, { title: errors.length ? `${W.errorPrefix} ${W.watchTitle(name)}` : W.watchTitle(name), parent: "watches" });
}

async function oneWatch(conduit: Conduit, watch: string): Promise<SectionOutcome | { watch: WatchRow }> {
  const got = await read(conduit, WATCHES, watchesOf);
  if (stops(got)) return got;
  const found = got.got.find((w) => w.watch === watch);
  return found === undefined ? { kind: "not-found" } : { watch: found };
}

async function watchGet(conduit: Conduit, watch: string): Promise<SectionOutcome> {
  const found = await oneWatch(conduit, watch);
  return stops(found) ? found : watchPage(200, found.watch, { active: found.watch.active ? "on" : "off", threshold: String(found.watch.threshold) }, []);
}

async function watchPost(req: Request, conduit: Conduit, body: Record<string, unknown>): Promise<SectionOutcome> {
  const watch = body["watch"];
  if (typeof watch !== "string" || !(watch in WATCH_NAMES)) return { kind: "not-found" };
  const kept: WatchKept = { active: typeof body["active"] === "string" ? body["active"] : "", threshold: typeof body["threshold"] === "string" ? body["threshold"].trim() : "" };
  const errors: Errors = [];
  if (kept.active !== "on" && kept.active !== "off") errors.push({ field: "active", words: W.activeMissing });
  const threshold = /^\d{1,6}$/.test(kept.threshold) ? Number(kept.threshold) : NaN;
  if (!(threshold >= 0 && threshold <= THRESHOLD_MAX)) errors.push({ field: "threshold", words: W.thresholdWrong });
  if (errors.length > 0) {
    const found = await oneWatch(conduit, watch);
    return stops(found) ? found : watchPage(422, found.watch, kept, errors);
  }
  const reply = await write(conduit, { method: "PUT", path: v1("admin", "ask-watch", "watches", watch), json: { active: kept.active === "on", threshold } });
  if (reply === undefined) return notDone();
  if (reply.status === 401) return ended();
  if (reply.status === 200) {
    req.session.askSafeguardsSaid = W.watchSaved(watchName(watch));
    return { kind: "see-other", location: tabHref("watches") };
  }
  const refusal = wordsOf422(reply);
  if (refusal !== undefined) {
    const found = await oneWatch(conduit, watch);
    return stops(found) ? found : watchPage(reply.status, found.watch, kept, [{ field: "threshold", words: refusal.message }]);
  }
  if (reply.status === 403 || reply.status === 404) return { kind: "not-found" };
  return notDone();
}

// ------------------------------------------------------------------------------------------------ Words

const WORDS = v1("admin", "ask-watch", "words");

function wordsView(rows: WordRow[], extra: Record<string, unknown>): Record<string, unknown> {
  return { kind: "words", rows: rows.map((w) => ({ word: w.word, added: when(w.addedAt), remove: W.removeWordButton(w.word) })), typed: "", errors: [], errorOn: {}, ...extra };
}

async function wordsTab(req: Request, conduit: Conduit): Promise<SectionOutcome> {
  const got = await read(conduit, WORDS, wordsOf);
  if (stops(got)) return got;
  return tabbed("words", wordsView(got.got, { said: said(req) }));
}

async function wordsAgain(conduit: Conduit, status: number, typed: string, errors: Errors): Promise<SectionOutcome> {
  const got = await read(conduit, WORDS, wordsOf);
  if (stops(got)) return got;
  return tabbed("words", wordsView(got.got, { said: null, typed, errors, errorOn: Object.fromEntries(errors.map((e) => [e.field, e.words])) }), status);
}

async function addWordPost(req: Request, conduit: Conduit, body: Record<string, unknown>): Promise<SectionOutcome> {
  const word = typeof body["word"] === "string" ? body["word"].trim() : "";
  if (word === "") return wordsAgain(conduit, 422, word, [{ field: "word", words: W.wordMissing }]);
  if (word.length > WORD_MAX) return wordsAgain(conduit, 422, word.slice(0, WORD_MAX * 2), [{ field: "word", words: W.wordLong }]);
  const reply = await write(conduit, { method: "POST", path: WORDS, json: { word } });
  if (reply === undefined) return notDone();
  if (reply.status === 401) return ended();
  if (reply.status === 200) {
    req.session.askSafeguardsSaid = W.wordAdded;
    return { kind: "see-other", location: tabHref("words") };
  }
  // In words: no letter or digit (422 `watch_value_refused`), listed already (409 `word_already_listed`).
  const refusal = wordsOf422(reply);
  if (refusal !== undefined) return wordsAgain(conduit, reply.status, word, [{ field: "word", words: refusal.message }]);
  if (reply.status === 403 || reply.status === 404) return { kind: "not-found" };
  return notDone();
}

function removeWordPage(status: number, word: string, errors: Errors): SectionOutcome {
  return page(status, { kind: "remove-word", word, says: W.removeWordSays(word), button: W.removeWordButton(word), errors }, true, { title: W.removeWordTitle, parent: "words" });
}

/** The question first, as its own page, sending nothing: drawn only for a word the list holds, read as the person. */
async function removeWordAsk(conduit: Conduit, body: Record<string, unknown>): Promise<SectionOutcome> {
  const word = body["word"];
  if (typeof word !== "string" || word === "" || word.length > WORD_MAX) return { kind: "not-found" };
  const got = await read(conduit, WORDS, wordsOf);
  if (stops(got)) return got;
  return got.got.some((w) => w.word === word) ? removeWordPage(200, word, []) : { kind: "not-found" };
}

async function removeWordPost(req: Request, conduit: Conduit, body: Record<string, unknown>): Promise<SectionOutcome> {
  const word = body["word"];
  if (typeof word !== "string" || word === "" || word.length > WORD_MAX) return { kind: "not-found" };
  const reply = await write(conduit, { method: "POST", path: v1("admin", "ask-watch", "words", "remove"), json: { word } });
  if (reply === undefined) return notDone();
  if (reply.status === 401) return ended();
  if (reply.status === 200) {
    req.session.askSafeguardsSaid = W.wordRemoved;
    return { kind: "see-other", location: tabHref("words") };
  }
  if (reply.status === 403 || reply.status === 404) return { kind: "not-found" };
  return notDone();
}

// ------------------------------------------------------------------------------------------------ Changes

async function changesTab(conduit: Conduit): Promise<SectionOutcome> {
  const got = await read(conduit, v1("admin", "ask-watch", "changes"), changesOf);
  if (stops(got)) return got;
  return tabbed("changes", { kind: "changes", rows: got.got.map((c) => [when(c.changedAt), c.who, c.what]), auditHref: ASK_SAFEGUARDS_AUDIT_HREF });
}

// ------------------------------------------------------------------------------------------------ the section

async function askSafeguardsGet(req: Request, access: Access): Promise<SectionOutcome> {
  const keys = Object.keys(req.query);
  if (keys.some((k) => !QUERY_KEYS.has(k)) || keys.some((k) => typeof req.query[k] !== "string")) return { kind: "not-found" };
  const tab = req.query["tab"] as string | undefined;
  const close = req.query["close"] as string | undefined;
  const watch = req.query["watch"] as string | undefined;
  const periodKeys = ["start", "end", "names"].some((k) => k in req.query);
  if (tab !== undefined && !(TABS as readonly string[]).includes(tab)) return { kind: "not-found" };
  if ([tab, close, watch].filter((v) => v !== undefined).length > 1) return { kind: "not-found" };
  if (periodKeys && tab !== "report") return { kind: "not-found" };
  if (close !== undefined && !ALERT_ID.test(close)) return { kind: "not-found" };
  if (watch !== undefined && !(watch in WATCH_NAMES)) return { kind: "not-found" };
  if ("failed" in access) return unreadable(access.failed);
  const conduit = access.conduit;
  if (close !== undefined) return closeGet(conduit, close);
  if (watch !== undefined) return watchGet(conduit, watch);
  switch ((tab ?? "overview") as Tab) {
    case "report":
      return report(req, conduit);
    case "alerts":
      return alertsTab(req, conduit);
    case "watches":
      return watchesTab(req, conduit);
    case "words":
      return wordsTab(req, conduit);
    case "changes":
      return changesTab(conduit);
    default:
      return overview(req, conduit);
  }
}

async function askSafeguardsPost(req: Request, access: Access): Promise<SectionOutcome> {
  if (Object.keys(req.query).some((k) => k !== "section")) return { kind: "not-found" };
  const body = (typeof req.body === "object" && req.body !== null ? req.body : {}) as Record<string, unknown>;
  const action = body["action"];
  if (action !== "close" && action !== "watch" && action !== "add-word" && action !== "remove-word-ask" && action !== "remove-word") return { kind: "not-found" };
  if ("failed" in access) return notDone(access.failed);
  const conduit = access.conduit;
  if (action === "close") return closePost(req, conduit, body);
  if (action === "watch") return watchPost(req, conduit, body);
  if (action === "add-word") return addWordPost(req, conduit, body);
  if (action === "remove-word-ask") return removeWordAsk(conduit, body);
  return removeWordPost(req, conduit, body);
}

export const askSafeguards: AdminSection = {
  id: "ask-safeguards",
  label: "Ask safeguards",
  group: "Running the service",
  order: 4.5,
  right: "watch_ask",
  get: askSafeguardsGet,
  post: askSafeguardsPost,
};
