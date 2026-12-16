/**
 * Welcome back's "Since your last visit: N changes" (izi 033; the owner's word of 14 December 2026; the frozen prototype's Welcome back card).
 *
 * One read, the case's own History (`GET /v1/investigations/{id}/case-history`) as the person, and a count of the entries it sent that are
 * newer than the time this browser last opened the case. Nothing is written to the server: the time is kept in a cookie of the person's own
 * browser, one for each case. Rule 3 holds because the Conduit decides what the person may read and this page counts only what it was sent: it
 * never uses the route's `counts` (a total the page cannot show to this reader), and a refusal, a failure or a body that is not a History says
 * nothing (never "0 changes", rule 2). A first visit has no time kept, so it asks nothing.
 */
import { ConduitUnreachable, v1 } from "./conduit.js";
import type { Conduit } from "./conduit.js";

/** The cookie that keeps when this browser last opened the case. Its name carries the case; its value is a time. */
export function lastVisitCookie(caseId: string): { name: string; maxAgeSeconds: number } {
  return { name: `ofx-visit-${encodeURIComponent(caseId)}`, maxAgeSeconds: 60 * 60 * 24 * 365 };
}

const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;

/** The time kept for this case, when the cookie header holds one and it is a time; otherwise `undefined`. */
export function visitedAt(cookieHeader: string | undefined, caseId: string): string | undefined {
  if (cookieHeader === undefined) return undefined;
  const wanted = lastVisitCookie(caseId).name;
  for (const part of cookieHeader.split(";")) {
    const at = part.indexOf("=");
    if (at < 0 || part.slice(0, at).trim() !== wanted) continue;
    let value: string;
    try {
      value = decodeURIComponent(part.slice(at + 1).trim());
    } catch {
      return undefined;
    }
    return validTime(value) ? value : undefined;
  }
  return undefined;
}

function validTime(value: string): boolean {
  return value.length <= 40 && TIME.test(value) && !Number.isNaN(Date.parse(value));
}

/** How many of the entries the Conduit sent this person are newer than `since`; `undefined` where nothing true can be said. */
export async function changesSince(conduit: Conduit, caseId: string, since: string | undefined): Promise<{ changes: number } | undefined> {
  if (since === undefined || !validTime(since)) return undefined;
  let reply;
  try {
    reply = await conduit({ path: v1("investigations", caseId, "case-history") });
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
  if (reply.status !== 200) return undefined;
  const json = reply.json;
  if (typeof json !== "object" || json === null) return undefined;
  const entries = (json as { entries?: unknown }).entries;
  if (!Array.isArray(entries)) return undefined;
  const floor = Date.parse(since);
  let changes = 0;
  for (const entry of entries) {
    const at = typeof entry === "object" && entry !== null ? (entry as { at?: unknown }).at : undefined;
    if (typeof at !== "string" || Number.isNaN(Date.parse(at))) return undefined;
    if (Date.parse(at) > floor) changes += 1;
  }
  return { changes };
}
