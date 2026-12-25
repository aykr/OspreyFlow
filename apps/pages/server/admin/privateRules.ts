/**
 * Admin › Cases › Private rules (0.7.7 W11; ADR-146 Amendment 10; the owner's D-176; prototype_admin_077):
 *
 *   GET   /admin?section=cases&private-rules=1                        GET /v1/admin/private-rules
 *   GET   …&private-rules=1&rule=<id>&action=pause                    the question "Pause <owner>'s private rule in <case>?", on its own page
 *   POST  /admin?section=cases  action=pause-rule | resume-rule       POST /v1/admin/private-rules/{rule}/pause | resume, a 303 and a banner said once
 *
 * The routes are behind `manage_private_rules` (S1: administer_system's part for them, beside Cases' `manage_cases`); the Conduit decides who sees which rule (its own unit's, by the store's query), and a
 * refusal is the page of a path nothing serves. An administrator sees whose a rule is and the case it runs in, never its name or what it looks
 * for (rule 7): only seven fields of `PrivateRuleToPause` are read: the rule's id, its case's name, its owner's id and `owner_name`, its state, when it was paused and `paused_by_name`. A rule the list does not hold is not there to pause. Each write reads the
 * list first, so the banner names the owner and the case; the form is never passed on.
 */
import type { Request } from "express";

import { ConduitUnreachable, v1 } from "../conduit.js";
import type { Call, Conduit, Reply } from "../conduit.js";
import { CASES_SECTION_HREF } from "../views/adminCasesWords.js";
import { PRIVATE_RULES_HREF, PRIVATE_RULES_WORDS as W, pausePrivateRuleHref, privateRuleOf, privateRulesOf } from "../views/adminPrivateRulesWords.js";
import type { PrivateRuleRow } from "../views/adminPrivateRulesWords.js";
import { refusalWords } from "../views/studioWords.js";
import { ask, refused } from "./section.js";
import type { SectionOutcome } from "./section.js";

declare module "express-session" {
  interface SessionData {
    /** What a pause or a resume did: said once, by the private rules' next view. Words only (never a rule's name: the page never has it). */
    privateRulesSaid?: string;
  }
}

const RULES = v1("admin", "private-rules");

function page(status: number, view: Record<string, unknown>, frame: boolean, title: string = W.title): SectionOutcome {
  return { kind: "page", status, template: "admin/private-rules", context: { title, page: "admin-cases", words: W, view, sectionHref: CASES_SECTION_HREF, listHref: PRIVATE_RULES_HREF }, frame };
}
const message = (status: number, words: string): SectionOutcome => page(status, { kind: "message", words }, false);
const ended = (): SectionOutcome => page(401, { kind: "ended", words: refusalWords(401, undefined, "") }, false);

async function write(conduit: Conduit, call: Call): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

interface Read {
  rules: PrivateRuleRow[];
  name: (ownerId: string) => string;
}

/** The list, read as the person, or the outcome that stops the page. */
async function read(conduit: Conduit): Promise<Read | SectionOutcome> {
  const reply = await ask(conduit, RULES);
  if (reply === undefined) return message(502, W.unreadable);
  if (reply.status === 401) return ended();
  if (refused(reply)) return { kind: "not-found" };
  const rules = reply.status === 200 ? privateRulesOf(reply.json) : undefined;
  if (rules === undefined) return message(502, W.unreadable);
  // The route answers the rule's owner by account id alone, and no route an Administer-the-system holder may read names an account (People's
  // list is behind Manage people, which the admin-sections check holds Cases from reading): so the owner is drawn as the Conduit names them.
  // The owner's name, where the route sends one (`owner_name`, 0.7.7 seat 5 004), is drawn in the id's place.
  return { rules, name: (id) => rules.find((r) => r.ownerId === id)?.ownerName ?? id };
}
const stops = (r: Read | SectionOutcome): r is SectionOutcome => "kind" in r;

export async function privateRulesGet(req: Request, conduit: Conduit): Promise<SectionOutcome> {
  const allowed = new Set(["section", "private-rules", "rule", "action"]);
  if (Object.keys(req.query).some((k) => !allowed.has(k))) return { kind: "not-found" };
  if (req.query["private-rules"] !== "1") return { kind: "not-found" };
  const rule = req.query["rule"];
  const action = req.query["action"];
  if ((rule === undefined) !== (action === undefined)) return { kind: "not-found" };
  // A rule query that is no rule id is the page of a path nothing serves before anything is read.
  if (rule !== undefined && (typeof rule !== "string" || rule === "" || rule.includes("/") || action !== "pause")) return { kind: "not-found" };
  const got = await read(conduit);
  if (stops(got)) return got;
  if (rule === undefined) {
    const said = req.session.privateRulesSaid;
    if (said !== undefined) delete req.session.privateRulesSaid;
    const rows = got.rules.map((r) => {
      const owner = got.name(r.ownerId);
      return { id: r.id, owner, caseName: r.caseName, paused: r.paused, pausedOn: r.pausedOn, pausedBy: r.pausedByName === null ? null : W.pausedBy(r.pausedByName), of: W.of(owner, r.caseName), pauseHref: pausePrivateRuleHref(r.id) };
    });
    return page(200, { kind: "list", rows, said }, true);
  }
  const one = got.rules.find((r) => r.id === rule && !r.paused);
  if (one === undefined) return { kind: "not-found" };
  const owner = got.name(one.ownerId);
  return page(200, { kind: "ask", id: one.id, owner, caseName: one.caseName, said: W.askSaid(owner) }, true, W.askTitle(owner, one.caseName));
}

export async function privateRulesPost(req: Request, conduit: Conduit, body: Record<string, unknown>): Promise<SectionOutcome> {
  const action = body["action"];
  const id = body["rule"];
  if ((action !== "pause-rule" && action !== "resume-rule") || typeof id !== "string" || id === "" || id.includes("/")) return { kind: "not-found" };
  const got = await read(conduit);
  if (stops(got)) return got;
  const one = got.rules.find((r) => r.id === id);
  if (one === undefined || one.paused === (action === "pause-rule")) return { kind: "not-found" };
  // One call of `v1`, its ternary inside it: `test_admin_sections.py`'s walk reads a section's paths by a regex over `v1(` arguments.
  const reply = await write(conduit, { method: "POST", path: v1("admin", "private-rules", id, action === "pause-rule" ? "pause" : "resume") });
  if (reply === undefined || reply.status >= 500) return message(502, W.notDone);
  if (reply.status === 401) return ended();
  if (reply.status === 409) return page(409, { kind: "message", words: W.already }, true);
  const done = reply.status === 200 ? privateRuleOf(reply.json) : undefined;
  if (done === undefined) return reply.status === 200 ? message(502, W.notDone) : { kind: "not-found" };
  const owner = got.name(one.ownerId);
  req.session.privateRulesSaid = action === "pause-rule" ? W.didPause(owner, one.caseName) : W.didResume(owner, one.caseName);
  return { kind: "see-other", location: PRIVATE_RULES_HREF };
}
