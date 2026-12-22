/**
 * Admin › Sign-in and access, a section of the Admin page (sol2 019 and 020; the owner's go of 15 December 2026, for 0.7.5; dfl 023 and 024 build
 * the routes; the words and the flow are the refrozen prototype's): where each person's clearance, unit and handling codes come from at sign-in
 * (Entra, or set in OspreyFlow), and what a person with no clearance or no unit gets.
 *
 *   GET   /admin?section=sign-in-access                  GET /v1/admin/access-sources: the two tables, a Change on each
 *   GET   …&change=clearance|org_unit|handling_codes     "Where X comes from" (only where the sources are editable: Entra)
 *   GET   …&change=defaults                              "If someone has no clearance or no unit" (on either sign-in)
 *   POST  action=check                                   POST /v1/admin/access-sources/preview (writes nothing): "Check the change", with the
 *                                                        lock-out error in the prototype's words and no Save when it is refused
 *   POST  action=save                                    PUT /v1/admin/access-sources with the `expected_version` the person looked at: a 303 and
 *                                                        a banner said once; 409 `stale` and the 422 refusals are said in an error summary
 *
 * Every route is under the right that manages people; a refusal is the page that says which right (rule 4). Nothing is cut or counted here:
 * every number on the check is the Conduit's. Works with scripts off.
 */
import type { Request } from "express";

import { ConduitUnreachable, v1 } from "../conduit.js";
import type { Call, Conduit, Reply } from "../conduit.js";
import { ACCESS_AUDIT_HREF, ACCESS_SECTION_HREF, ADMIN_ACCESS_WORDS as W, FIELD_NAMES, accessOf, bodyOf, checkLines, previewOf, proposalOf, summaryOf } from "../views/adminAccessWords.js";
import type { AccessView, FieldName, Proposal } from "../views/adminAccessWords.js";
import { refusalWords } from "../views/studioWords.js";
import { unitNamesFor } from "../unitNames.js";
import { ask, refused } from "./section.js";
import type { Access, AdminSection, SectionOutcome } from "./section.js";

declare module "express-session" {
  interface SessionData {
    /** What a save did: said once, by the section's next view. */
    accessSaid?: true;
  }
}

const ROUTE = v1("admin", "access-sources");
const PREVIEW = v1("admin", "access-sources", "preview");

function page(status: number, view: Record<string, unknown>, frame: boolean, over: Record<string, unknown> = {}): SectionOutcome {
  return { kind: "page", status, template: "admin/sign-in-access", context: { title: W.title, caption: W.caption, page: "admin-sign-in-access", words: W, view, sectionHref: ACCESS_SECTION_HREF, auditHref: ACCESS_AUDIT_HREF, ...over }, frame };
}
const message = (status: number, words: string): SectionOutcome => page(status, { kind: "message", words }, false);
const ended = (): SectionOutcome => ({ kind: "page", status: 401, template: "admin/sign-in-access", context: { title: W.title, page: "admin-sign-in-access", words: W, view: { kind: "ended" }, ended: refusalWords(401, undefined, "") }, frame: false });

async function write(conduit: Conduit, call: Call): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

type Read = { view: AccessView } | { outcome: SectionOutcome };

async function read(access: Access, failed: string): Promise<Read> {
  if ("failed" in access) return { outcome: message(access.failed, failed) };
  const reply = await ask(access.conduit, ROUTE);
  if (reply === undefined) return { outcome: message(502, failed) };
  if (reply.status === 401) return { outcome: ended() };
  if (refused(reply)) return { outcome: { kind: "not-found" } };
  const view = reply.status === 200 ? accessOf(reply.json) : undefined;
  if (view === undefined) return { outcome: message(502, failed) };
  // D-208: the units by their display names, one read for the units the page names; the radios and the saved default stay the key.
  const units = await unitNamesFor(access.conduit, [...view.units.map((u) => u.name), view.defaultUnit]);
  return { view: { ...view, unitShown: (unit) => units.shown(unit) } };
}

type Problem = { words: string; href: string } | null;

/** "Where X comes from", or the defaults' page: what is chosen now, or what the person chose on a refused save. */
function form(status: number, view: AccessView, change: string, kept: Proposal | null, problem: Problem): SectionOutcome {
  const field = (FIELD_NAMES as readonly string[]).includes(change) ? (change as FieldName) : null;
  const now = field === null ? null : view.fields[field];
  const entraNow = now !== null && (now.source === "entra_claim" || now.source === "entra_group");
  const source = kept?.source ?? (entraNow ? "entra" : "administrator");
  const dc = kept?.defaultClearance ?? view.defaultClearance ?? "";
  const du = kept?.defaultUnit ?? view.defaultUnit ?? "";
  return page(
    status,
    {
      kind: "change",
      change,
      problem,
      defaults: field === null,
      heading: field === null ? W.defaultsHeading : W.changeHeading(field),
      source,
      groups: now?.source === "entra_group",
      claim: now?.claim ?? null,
      copy: kept?.copy ?? false,
      levels: [{ value: "", text: W.noneRefuse }, ...view.levels.map((l) => ({ value: l, text: l }))].map((i) => ({ ...i, checked: i.value === dc })),
      units: [{ value: "", text: W.noneRefuse }, ...view.units.map((u) => ({ value: u.name, text: view.unitShown ? view.unitShown(u.name) : u.name }))].map((i) => ({ ...i, checked: i.value === du })),
      highest: view.levels.at(-1) ?? "",
      version: view.version,
    },
    true,
  );
}

async function accessGet(req: Request, access: Access): Promise<SectionOutcome> {
  if (Object.keys(req.query).some((k) => k !== "section" && k !== "change")) return { kind: "not-found" };
  const held = await read(access, W.unreadable);
  if ("outcome" in held) return held.outcome;
  const view = held.view;
  const change = req.query["change"];
  if (change !== undefined) {
    if (typeof change !== "string" || (change !== "defaults" && !(FIELD_NAMES as readonly string[]).includes(change))) return { kind: "not-found" };
    // A value's source is changed on Entra alone: on the product's own sign-in every value is set on each person's page.
    if (change !== "defaults" && !view.editable) return { kind: "not-found" };
    return form(200, view, change, null, null);
  }
  const said = req.session.accessSaid === true;
  if (said) delete req.session.accessSaid;
  return page(200, { kind: "summary", ...summaryOf(view), lockedReason: view.provider === "entra" && !view.editable ? view.lockedReason : null, said }, true);
}

/** The problem a refusal says, linked to the field it is about; the Conduit's own words where it gives them. */
function refusalOf(reply: Reply, change: string): { words: string; href: string } {
  const body = reply.json as { error?: unknown; detail?: unknown } | null;
  const code = typeof body?.error === "string" ? body.error : typeof body?.detail === "string" ? body.detail : (body?.detail as { error?: unknown } | null)?.error;
  const detail = typeof body?.detail === "string" && body.error !== undefined ? body.detail : (body?.detail as { message?: unknown } | null)?.message;
  const href = change === "defaults" ? "#default_clearance" : "#source";
  if (code === "stale") return { words: W.stale, href };
  if (code === "would_lock_out_administrators") return { words: W.lockedOut, href };
  return { words: typeof detail === "string" && detail !== "" ? detail : W.notDone, href };
}

async function accessPost(req: Request, access: Access): Promise<SectionOutcome> {
  if (Object.keys(req.query).some((k) => k !== "section")) return { kind: "not-found" };
  const body = (req.body ?? {}) as Record<string, unknown>;
  const action = body["action"];
  if (action !== "check" && action !== "save") return { kind: "not-found" };
  const held = await read(access, W.notDone);
  if ("outcome" in held) return held.outcome;
  const view = held.view;
  const proposal = proposalOf(body);
  if (proposal === undefined || (proposal.change !== "defaults" && !view.editable)) return { kind: "not-found" };
  // The choice has to be one of the answers the page offers; the Conduit decides the rest.
  if (proposal.change !== "defaults") {
    if (proposal.source === null) return form(400, view, proposal.change, proposal, { words: W.badChoice, href: "#source" });
  } else {
    if (proposal.defaultClearance !== "" && !view.levels.includes(proposal.defaultClearance)) return form(400, view, "defaults", proposal, { words: W.badChoice, href: "#default_clearance" });
    if (proposal.defaultUnit !== "" && !view.units.some((u) => u.name === proposal.defaultUnit)) return form(400, view, "defaults", proposal, { words: W.badChoice, href: "#default_unit" });
  }
  const conduit = (access as { conduit: Conduit }).conduit;
  // The version the person looked at, not the one read now: that is what `expected_version` is for.
  const seen = Number(body["expected_version"]);
  if (!Number.isInteger(seen) || seen < 0) return { kind: "not-found" };
  const proposed = bodyOf(view, proposal, seen);
  if (action === "check") {
    const reply = await write(conduit, { method: "POST", path: PREVIEW, json: proposed });
    if (reply === undefined) return message(502, W.notDone);
    if (reply.status === 401) return ended();
    if (reply.status === 403) return { kind: "not-found" };
    if (reply.status === 422) return form(400, view, proposal.change, proposal, refusalOf(reply, proposal.change));
    const preview = reply.status === 200 ? previewOf(reply.json) : undefined;
    if (preview === undefined) return message(502, W.notDone);
    // "Check the change": a refusal is the problem, in the Conduit's words, with no Save and a way back.
    return page(preview.refused === null ? 200 : 400, { kind: "check", lines: checkLines(preview, view, proposal), problem: preview.refused === null ? null : preview.refusedError === "would_lock_out_administrators" ? W.lockedOut : preview.refused, back: `${ACCESS_SECTION_HREF}&change=${proposal.change}`, proposal, version: seen }, true, {
      // One level down (025 items 5 and 8): its own heading, the way back to the section, and the crumb Admin › Sign-in and access › Check the change.
      title: W.checkHeading,
      parent: { label: W.title, href: ACCESS_SECTION_HREF, caption: W.caption },
      whereHere: `${W.title} › ${W.checkHeading}`,
    });
  }
  const reply = await write(conduit, { method: "PUT", path: ROUTE, json: proposed });
  if (reply === undefined) return message(502, W.notDone);
  if (reply.status === 401) return ended();
  if (reply.status === 403) return { kind: "not-found" };
  if (reply.status === 409 || reply.status === 422) return form(400, view, proposal.change, proposal, refusalOf(reply, proposal.change));
  if (reply.status !== 200) return message(502, W.notDone);
  req.session.accessSaid = true;
  return { kind: "see-other", location: ACCESS_SECTION_HREF };
}

// Beside People and Units (order 1.5: after People, before Roles, so the others keep their places): where a person's access comes from.
export const accessSources: AdminSection = {
  id: "sign-in-access",
  label: "Sign-in and access",
  group: "People and access",
  order: 1.5,
  right: "manage_people",
  get: accessGet,
  post: accessPost,
};
