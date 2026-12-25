/**
 * What a page offers a person, by their rights and their level on the case (adviser hand-off 057, RR-1 F4; the owner's D-225 and D-228):
 * "Pages show an action only to people whose rights allow it (hidden, not disabled), the same way Search and Ask AI follow their
 * rights". One place for the check, so no page decides by anything else, and never by a role's name (D-228: "Guard each action with a
 * right, never with a role name"; `test/kit/no-role-ids.test.ts` fails when a page module names a role id).
 *
 * - **Rights** are the person's own `GET /v1/me/rights`, as the frame reads them (`places.ts`): read once a request, the request's own
 *   read reused where a page of this request already made it (`requestReads.ts`), so no page asks twice.
 * - **The level** (Viewer, Editor, Author) is the case's own access, from the person's own case list (`GET /v1/investigations`, its
 *   `level`), the read the frame names the case from, reused the same way.
 * - **Unread offers nothing**: rights or a level that could not be read hide every action that needs them, as the frame offers no place
 *   and no Ask AI with the rights unread.
 *
 * Presentation only: the Conduit refuses whatever a route needs all the same, and stays the control (rules 3 and 4).
 */

import { ConduitUnreachable, v1 } from "./conduit.js";
import type { Conduit, Reply } from "./conduit.js";
import { withParts } from "@ospreyflow/glass-shared";

import { caseListRead, rightsReadAlready } from "./requestReads.js";

import type { Held } from "./offerRule.js";

export type { Held } from "./offerRule.js";
/** The rule itself lives in `offerRule.ts`, with no Conduit read, so Admin shares it (RR-1 F4). */
export { mayDo } from "./offerRule.js";

/** A person's level on a case, as their case list gives it. */
export type Level = "viewer" | "editor" | "author";

/** The rights in a `GET /v1/me/rights` body, or `null` when it is not the route's shape. */
export function heldOf(body: unknown): Set<string> | null {
  const rights = typeof body === "object" && body !== null ? (body as { rights?: unknown }).rights : undefined;
  // S1 (0.7.7): a split whole is read as its parts, as the Conduit reads it.
  return Array.isArray(rights) && rights.every((r) => typeof r === "string") ? new Set(withParts(rights as string[])) : null;
}


/** The person's level on `caseId` in their case list's body, or `undefined` when the case is not in it or the body is not a list. */
export function levelIn(list: unknown, caseId: string): Level | undefined {
  const rows = Array.isArray(list) ? list : Array.isArray((list as { items?: unknown } | null)?.items) ? (list as { items: unknown[] }).items : undefined;
  const row = rows?.find((r) => typeof r === "object" && r !== null && (r as Record<string, unknown>)["id"] === caseId) as Record<string, unknown> | undefined;
  const level = row?.["level"];
  return level === "viewer" || level === "editor" || level === "author" ? level : undefined;
}

/** Whether a level reaches `needed`: an Author is an Editor too. Unread (`undefined`): no. */
export function atLeast(level: Level | undefined, needed: "editor" | "author"): boolean {
  return needed === "author" ? level === "author" : level === "editor" || level === "author";
}

async function read(conduit: Conduit, path: string): Promise<Reply | undefined> {
  try {
    return await conduit({ path });
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

/** The person's own rights, this request's read where one was made, else one `GET /v1/me/rights`. `"ended"` on a 401. */
export async function rightsOfPerson(conduit: Conduit): Promise<Held | "ended"> {
  const reply = rightsReadAlready() ?? (await read(conduit, v1("me", "rights")));
  if (reply?.status === 401) return "ended";
  return reply?.status === 200 ? heldOf(reply.json) : null;
}

/** The person's level on `caseId`, from this request's read of their case list where one was made, else one read of it. */
export async function levelOfPerson(conduit: Conduit, caseId: string): Promise<Level | undefined | "ended"> {
  const reply = caseListRead() ?? (await read(conduit, v1("investigations")));
  if (reply?.status === 401) return "ended";
  return reply?.status === 200 ? levelIn(reply.json, caseId) : undefined;
}
