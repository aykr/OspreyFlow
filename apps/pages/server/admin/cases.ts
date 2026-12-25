/**
 * Admin › Cases, a section of the Admin page in the Data group (the owner's ruling R90 of 5 December 2026; ADR-052 Amendment 13; the
 * prototype's screen, wave 2f; Change Author moved here from People's "cases with no Author" offer):
 *
 *   GET   /admin?section=cases                  GET /v1/admin/cases: every case of the unit, its dataset, unit and Author, No Author flagged
 *   GET   /admin?section=cases&case=<id>        the same read, then GET /v1/investigations/{case}/author-candidates?as=administrator: the case's page with
 *                                               Change Author, the people who may be its Author as radios, each sending the account id
 *   POST  /admin?section=cases  action=author   PUT /v1/investigations/{case}/author/{account}?as=administrator, then a 303 and a banner said once
 *
 * Removing a case (ADR-052 Amendment 15, the owner's ruling D-151 of 18 December 2026; the words and the list of removed cases proposed,
 * after v8's "Remove a site plan"):
 *
 *   GET   /admin?section=cases                  also GET /v1/admin/cases/removed: the cases removed in the last 30 days, each with
 *                                               Restore, shown only when there is one (the route answers them to the unit's administrator)
 *   GET   /admin?section=cases&case=<id>&action=remove   the question "Remove <name>?", offered to a holder of remove_case (GET /v1/me/rights)
 *   POST  /admin?section=cases  action=remove confirm=yes   DELETE /v1/investigations/{case}, the soft remove (Amendment 7) behind remove_case, then a 303
 *   POST  /admin?section=cases  action=restore  POST /v1/admin/cases/{case}/restore, then a 303 and a banner said once
 *
 * The routes are behind `administer_system` (`test_admin_cases_and_reach_route_store.py`, `test_case_author_routes_store.py`); a refusal
 * for want of it is the page of a path nothing serves. An administrator sees a case's name, dataset and Author, never what is in it.
 */
import type { Request } from "express";

import { ConduitUnreachable, v1 } from "../conduit.js";
import type { Call, Conduit, Reply } from "../conduit.js";
import { ADMIN_CASES_WORDS as W, CASES_SECTION_HREF, adminCaseHref, adminCasesOf, removeCaseHref, removedCasesOf } from "../views/adminCasesWords.js";
import type { RemovedCaseRow } from "../views/adminCasesWords.js";
import { authorCandidatesOf } from "../views/caseSettingsWords.js";
import { refusalWords } from "../views/studioWords.js";
import { unitNamesFor } from "../unitNames.js";
import { ask, refused } from "./section.js";
import type { Access, AdminSection, SectionOutcome } from "./section.js";
import { mayDo } from "./mayDo.js";
import { privateRulesGet, privateRulesPost } from "./privateRules.js";
import { PRIVATE_RULES_HREF, PRIVATE_RULES_WORDS } from "../views/adminPrivateRulesWords.js";

declare module "express-session" {
  interface SessionData {
    /** What a Change Author did: said once, by the section's next view. Words only. */
    casesSaid?: string;
  }
}

/** P1 (0.7.7; ADR-145 Amendment 30 point 4): the case's own routes, asked as an administrator of its unit, never guessed. */
export const AS_ADMINISTRATOR = { as: "administrator" } as const;
const ROUTE = v1("admin", "cases");
const REMOVED = v1("admin", "cases", "removed");
const REMOVE_CASE = "remove_case";
/** S1 (0.7.7; 015): the private rules' routes ask `manage_private_rules`, administer_system's part for them, beside the
 * section's `manage_cases`: the way to them is drawn only to a holder (D-225, D-228: hidden, not disabled; `mayDo`), as the
 * Menu's moves are drawn only to a holder of `manage_appearance`. */
const PRIVATE_RULES_NEEDS = ["manage_private_rules"] as const;

function page(status: number, view: Record<string, unknown>, frame: boolean, extra: Record<string, unknown> = {}): SectionOutcome {
  return { kind: "page", status, template: "admin/cases", context: { title: W.title, page: "admin-cases", words: W, view, sectionHref: CASES_SECTION_HREF, privateRulesNeeds: PRIVATE_RULES_NEEDS, ...extra }, frame };
}
const message = (status: number, words: string): SectionOutcome => page(status, { kind: "message", words }, false);
const ended = (): SectionOutcome => page(401, { kind: "ended" }, false, { ended: refusalWords(401, undefined, "") });

async function write(conduit: Conduit, call: Call): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

/** The cases of the unit removed in the last 30 days (ADR-052 Amendment 15): `undefined` when they could not be read (said in their
 * place, never as none); the route answers none to anyone but the unit's administrator. */
async function removedRows(conduit: Conduit): Promise<RemovedCaseRow[] | undefined> {
  const reply = await ask(conduit, REMOVED);
  return reply?.status === 200 ? removedCasesOf(reply.json) : undefined;
}

/** `GET /v1/me/rights`: whether the person holds Remove a case, the right `DELETE /v1/investigations/{id}` needs, as `DELETE /v1/investigations/{id}` does. Rights that cannot
 * be read offer no removal. */
async function mayRemove(conduit: Conduit): Promise<boolean> {
  const mine = await ask(conduit, v1("me", "rights"));
  const rights = (mine?.status === 200 ? (mine.json as { rights?: unknown } | null | undefined)?.rights : undefined) as unknown;
  return mayDo(Array.isArray(rights) && rights.every((r): r is string => typeof r === "string") ? rights : undefined, REMOVE_CASE);
}

async function draw(req: Request, conduit: Conduit, caseId: string | undefined, over?: { status: number; problem: string; typed?: string }, removing = false): Promise<SectionOutcome> {
  const reply = await ask(conduit, ROUTE);
  if (reply === undefined) return message(502, W.unreadable);
  if (reply.status === 401) return ended();
  if (refused(reply)) return { kind: "not-found" };
  const read = reply.status === 200 ? adminCasesOf(reply.json) : undefined;
  if (read === undefined) return message(502, W.unreadable);
  // D-208: each case's unit by its display name, one read for the units the list names; a row's unit is only ever shown.
  const units = await unitNamesFor(conduit, read.map((r) => r.unit));
  const rows = read.map((r) => ({ ...r, unit: units.shown(r.unit) }));
  const said = over === undefined ? req.session.casesSaid : undefined;
  if (said !== undefined) delete req.session.casesSaid;
  if (caseId === undefined) {
    const removed = await removedRows(conduit);
    return page(200, { kind: "list", rows, said, removed, removedUnreadable: removed === undefined }, true);
  }
  const row = rows.find((r) => r.id === caseId);
  if (row === undefined) return { kind: "not-found" };
  // ADR-052 Amendment 15: the removal's question, one page down; offered only to a holder of Remove a case.
  if (removing) {
    if (!(await mayRemove(conduit))) return { kind: "not-found" };
    const problem = over?.problem;
    return page(over?.status ?? 200, { kind: "remove", row, action: CASES_SECTION_HREF, back: adminCaseHref(row.id), problem }, true, { title: problem ? `${W.errorPrefix} ${W.removeTitle(row.name)}` : W.removeTitle(row.name) });
  }
  const problem = over?.problem === "cannot" ? W.cannot(row.unit) : over?.problem;
  // Change Author's choice (the access pages review M1): the people who may be the Author, by account id, from the route.
  // P1 (0.7.7; ADR-145 Amendment 30): the case's own routes, as an administrator of its unit, who reads nothing of it.
  const offered = await ask(conduit, v1("investigations", caseId, "author-candidates"), AS_ADMINISTRATOR);
  if (offered === undefined) return message(502, W.unreadable);
  if (offered.status === 401) return ended();
  if (offered.status === 404) return { kind: "not-found" };
  const people = offered.status === 200 ? authorCandidatesOf(offered.json) : undefined;
  if (people === undefined) return message(502, W.unreadable);
  const candidates = people.map((p) => ({ value: p.id, text: p.name, checked: p.id === over?.typed }));
  const removeHref = (await mayRemove(conduit)) ? removeCaseHref(row.id) : undefined;
  return page(over?.status ?? 200, { kind: "case", row, candidates, typed: over?.typed ?? "", problem, removeHref }, true, { title: over ? `${W.errorPrefix} ${row.name}` : row.name });
}

async function casesGet(req: Request, access: Access): Promise<SectionOutcome> {
  // W11 (0.7.7): the private rules, a page of their own under Cases (`privateRules.ts`).
  if (req.query["private-rules"] !== undefined) return "failed" in access ? message(access.failed, W.unreadable) : privateRulesGet(req, access.conduit);
  const caseId = req.query["case"];
  const action = req.query["action"];
  if (Object.keys(req.query).some((k) => k !== "section" && k !== "case" && k !== "action")) return { kind: "not-found" };
  if (caseId !== undefined && (typeof caseId !== "string" || caseId === "" || caseId.includes("/"))) return { kind: "not-found" };
  if (action !== undefined && (action !== "remove" || caseId === undefined)) return { kind: "not-found" };
  if ("failed" in access) return message(access.failed, W.unreadable);
  return draw(req, access.conduit, caseId, undefined, action === "remove");
}

/** ADR-052 Amendment 15 (D-151): the case's removal, after its question, through the soft remove every case has
 * (`DELETE /v1/investigations/{id}`, `InvestigationStore.remove` of ADR-052 Amendment 7: the unit's administrator). */
async function removeCase(req: Request, conduit: Conduit, caseId: string, confirm: unknown): Promise<SectionOutcome> {
  if (confirm !== "yes") return { kind: "not-found" };
  const list = await ask(conduit, ROUTE);
  if (list === undefined) return message(502, W.removeNotDone);
  if (list.status === 401) return ended();
  if (refused(list)) return { kind: "not-found" };
  const row = list.status === 200 ? adminCasesOf(list.json)?.find((r) => r.id === caseId) : undefined;
  if (row === undefined) return { kind: "not-found" };
  const reply = await write(conduit, { method: "DELETE", path: v1("investigations", caseId) });
  if (reply === undefined || reply.status >= 500) return message(502, W.removeNotDone);
  if (reply.status === 401) return ended();
  if (reply.status === 204) {
    req.session.casesSaid = W.removed(row.name);
    return { kind: "see-other", location: CASES_SECTION_HREF };
  }
  const code = (reply.json as { detail?: { error?: unknown } } | null | undefined)?.detail?.error;
  if (reply.status === 409 && code === "home_case_kept") return draw(req, conduit, caseId, { status: 409, problem: W.removeHomeCase }, true);
  return { kind: "not-found" };
}

/** ADR-052 Amendment 15: a case removed in the last 30 days brought back (`POST /v1/admin/cases/{case}/restore`). */
async function restoreCase(req: Request, conduit: Conduit, caseId: string): Promise<SectionOutcome> {
  const removed = await removedRows(conduit);
  if (removed === undefined) return message(502, W.restoreNotDone);
  const row = removed.find((r) => r.id === caseId);
  if (row === undefined) return { kind: "not-found" };
  const reply = await write(conduit, { method: "POST", path: v1("admin", "cases", caseId, "restore") });
  if (reply === undefined || reply.status >= 500) return message(502, W.restoreNotDone);
  if (reply.status === 401) return ended();
  if (reply.status !== 204) return { kind: "not-found" };
  req.session.casesSaid = W.restored(row.name);
  return { kind: "see-other", location: CASES_SECTION_HREF };
}

async function casesPost(req: Request, access: Access): Promise<SectionOutcome> {
  if (Object.keys(req.query).some((k) => k !== "section")) return { kind: "not-found" };
  const body = req.body as Record<string, unknown> | undefined;
  const caseId = body?.["case"];
  const action = body?.["action"];
  if (action === "pause-rule" || action === "resume-rule") return "failed" in access ? message(access.failed, W.notDone) : privateRulesPost(req, access.conduit, body ?? {});
  if ((action !== "author" && action !== "remove" && action !== "restore") || typeof caseId !== "string" || caseId === "" || caseId.includes("/")) return { kind: "not-found" };
  if ("failed" in access) return message(access.failed, action === "author" ? W.notDone : action === "remove" ? W.removeNotDone : W.restoreNotDone);
  if (action === "remove") return removeCase(req, access.conduit, caseId, body?.["confirm"]);
  if (action === "restore") return restoreCase(req, access.conduit, caseId);
  const typed = body?.["account"];
  if (typed !== undefined && typeof typed !== "string") return { kind: "not-found" };
  const account = (typed ?? "").trim();
  if (account === "" || account.includes("/") || account === "." || account === "..") return draw(req, access.conduit, caseId, { status: 422, problem: W.choose, typed: typed ?? "" });
  // The case's name, for the banner: the list, read first, holds it (and a case not of the unit is not there).
  const list = await ask(access.conduit, ROUTE);
  if (list === undefined) return message(502, W.notDone);
  if (list.status === 401) return ended();
  if (refused(list)) return { kind: "not-found" };
  const row = list.status === 200 ? adminCasesOf(list.json)?.find((r) => r.id === caseId) : undefined;
  if (row === undefined) return { kind: "not-found" };
  // The chosen person's name, for the banner, from the same list the page offered.
  const listed = await ask(access.conduit, v1("investigations", caseId, "author-candidates"), AS_ADMINISTRATOR);
  const named = listed?.status === 200 ? authorCandidatesOf(listed.json)?.find((p) => p.id === account)?.name : undefined;
  const reply = await write(access.conduit, { method: "PUT", path: v1("investigations", caseId, "author", account), query: AS_ADMINISTRATOR });
  if (reply === undefined || reply.status >= 500) return message(502, W.notDone);
  if (reply.status === 401) return ended();
  if (reply.status === 204) {
    req.session.casesSaid = W.changed(named ?? account, row.name);
    return { kind: "see-other", location: CASES_SECTION_HREF };
  }
  const code = (reply.json as { detail?: { error?: unknown } } | null | undefined)?.detail?.error;
  if (reply.status === 409 && code === "cannot_be_the_author") return draw(req, access.conduit, caseId, { status: 409, problem: "cannot", typed: account });
  if (reply.status === 409 && code === "home_case_kept") return draw(req, access.conduit, caseId, { status: 409, problem: W.homeCase, typed: account });
  return { kind: "not-found" };
}

export const cases: AdminSection = {
  id: "cases",
  label: "Cases",
  group: "Data",
  order: 1,
  right: "manage_cases",  // S1 (0.7.7): administer_system's part for this section
  // S1 (adviser 030 row 2): the private rules, a page of this section, offered alone to a holder of their part without Cases'.
  also: { right: PRIVATE_RULES_NEEDS[0], label: PRIVATE_RULES_WORDS.title, href: PRIVATE_RULES_HREF },
  get: casesGet,
  post: casesPost,
};

export { adminCaseHref };
