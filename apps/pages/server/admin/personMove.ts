/**
 * Admin › People › a person › "What moving <name> would change" (0.7.7 W12; ADR-145 Amendment 8; prototype_admin_077, `R.movesee`):
 *
 *   GET /admin?section=people&person=<id>&move=see[&to=<unit>[&to=<unit>…]]     GET /v1/admin/people/{id}/move?to=…
 *
 * A page of its own that changes nothing: GET alone, no form posts here, and the Conduit's read writes only its audit line. With no `to` it is
 * the chooser (a plain GET form of the organisation's units the person is not in, from the units list the Save access form already reads);
 * with a unit chosen it is the route's table. The route asks Manage the organisation (not Manage people), checked before the query is read, so
 * the chooser asks it once with no `to`: a holder is answered 422 (`to` is required), anyone else 403, which the page says as it says every
 * missing right. The section never checks a right itself (the Conduit decides; the link is only an offer). The page counts, cuts and filters
 * nothing: Loses, Gains and Needs a new owner first are the route's own numbers. A refusal (404 `person_not_found`, 422
 * `unit_not_on_the_list`) is the page of a path nothing serves, as People says it.
 */
import type { Request } from "express";

import { ConduitUnreachable, v1 } from "../conduit.js";
import type { Conduit, Reply } from "../conduit.js";
import { ADMIN_PERSON_OWNS_WORDS as W, firstNameOf, moveViewOf } from "../views/adminPersonOwnsWords.js";
import { unitChoicesOf } from "../views/adminPersonWords.js";
import type { Person } from "../views/adminPersonWords.js";
import { refusalWords } from "../views/studioWords.js";
import { unitNamesFromList } from "../unitNames.js";
import { ask, refused } from "./section.js";
import type { SectionOutcome } from "./section.js";

const PEOPLE_HREF = "/admin?section=people";
export const personHref = (id: string): string => `${PEOPLE_HREF}&person=${encodeURIComponent(id)}`;
export const moveHref = (id: string): string => `${personHref(id)}&move=see`;

/** The units asked for: none (the chooser), or every `to` the query holds, each a non-empty word; `undefined` for anything else. */
export function movesAsked(req: Request): string[] | undefined {
  const raw = req.query["to"];
  if (raw === undefined) return [];
  const list = Array.isArray(raw) ? raw : [raw];
  return list.length > 0 && list.length <= 20 && list.every((u) => typeof u === "string" && u.trim() !== "" && u.length <= 60) ? (list as string[]) : undefined;
}

function page(status: number, person: Person, view: Record<string, unknown>, frame: boolean): SectionOutcome {
  const context = {
    title: W.moveTitle(person.name),
    page: "admin-people",
    words: W,
    view,
    parent: { label: person.name, href: personHref(person.id), caption: "People" },
  };
  return { kind: "page", status, template: "admin/person-move", context, frame };
}

async function read(conduit: Conduit, person: Person, to: string[]): Promise<Reply | undefined> {
  try {
    return await conduit({ path: v1("admin", "people", person.id, "move"), query: to.length === 0 ? {} : { to } });
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

export async function moveGet(conduit: Conduit, person: Person, to: string[]): Promise<SectionOutcome> {
  const first = firstNameOf(person.name);
  const unread = (status = 502): SectionOutcome => page(status, person, { kind: "message", words: W.moveUnread }, false);
  const unitsReply = await ask(conduit, v1("admin", "units"));
  if (unitsReply?.status === 401) return page(401, person, { kind: "message", words: refusalWords(401, unitsReply.json, "") }, false);
  if (unitsReply !== undefined && refused(unitsReply)) return { kind: "not-found" };
  const choices = unitsReply?.status === 200 ? unitChoicesOf(unitsReply.json, "") : undefined;
  if (choices === undefined) return unread();
  const units = unitNamesFromList(unitsReply?.json);
  // The units the person is not in, in the list's own order: the choice offered (the route refuses the rest).
  const others = choices.filter((c) => !person.units.includes(c.value)).map((c) => ({ value: c.value, text: c.text, checked: to.includes(c.value) }));
  const reply = await read(conduit, person, to);
  if (reply === undefined) return unread();
  if (reply.status === 401) return page(401, person, { kind: "message", words: refusalWords(401, reply.json, "") }, false);
  if (to.length === 0) {
    // The probe for the right: a holder is told `to` is missing (422); the chooser is drawn only then.
    if (refused(reply) && reply.status !== 422) return { kind: "not-found" };
    if (reply.status !== 422) return unread();
    return page(200, person, { kind: "choose", person: { id: person.id }, name: person.name, first, others, noUnits: others.length === 0 ? W.moveNoUnits(first) : null, form: { action: "/admin" } }, true);
  }
  if (refused(reply)) return { kind: "not-found" };
  const table = reply.status === 200 ? moveViewOf(reply.json, first, (u) => units.shown(u)) : undefined;
  if (table === undefined) return unread();
  return page(200, person, { kind: "choose", person: { id: person.id }, name: person.name, first, others, noUnits: others.length === 0 ? W.moveNoUnits(first) : null, table, form: { action: "/admin" } }, true);
}
