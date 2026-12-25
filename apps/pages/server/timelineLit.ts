/**
 * The journey from an alert to the timeline (group 5). The graph's hand-off is a form: the alert's event ids travel in it, never in an
 * address, are kept for this person and this case, and the timeline marks those among the events it already reads (ADR-152 decision 5:
 * nothing is left out or moved, only marked; the page asks the Conduit nothing more). An id that is not one of those events marks nothing.
 */
import type { Request, Response } from "express";

import { requestContext } from "./door.js";
import { NOT_FOUND } from "./views/notFoundWords.js";
import { TIMELINE_WORDS, timelineHref, windowOf } from "./views/timelineWords.js";
import type { Body } from "./views/timelineWords.js";

declare module "express-session" {
  interface SessionData {
    /** The alert's event ids, sent by the graph's form, lit on this case's timeline until cleared. */
    litEvents?: { caseId: string; ids: string[] };
  }
}

const MOST_LIT = 200;
const plain = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(value);

function notFound(res: Response): void {
  res.status(404).render("error", NOT_FOUND);
}

/** The form's post: keeps the ids, then the timeline's own list address with the alert's window. */
export function timelineLight(req: Request, res: Response): void {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const caseId = body["case"];
  const view = body["view"] === "lanes" || body["view"] === "time" ? "time" : "list";
  const asked = body["event"];
  const ids = (typeof asked === "string" ? [asked] : Array.isArray(asked) ? asked : []).filter((v): v is string => plain(v));
  if (!plain(caseId) || ids.length === 0 || ids.length > MOST_LIT) return notFound(res);
  const window = windowOf(body["from"], body["to"]);
  if (window !== null && "refused" in window) return notFound(res);
  requestContext(req).pageState.set("litEvents", { caseId, ids: [...new Set(ids)] });
  res.redirect(303, timelineHref(caseId, view, window));
}

/** `?lit=clear`: drops the lit events, then the same address without it. True when it answered. */
export function clearLit(req: Request, res: Response): boolean {
  if (req.query["lit"] !== "clear" || !plain(req.query["case"])) return false;
  requestContext(req).pageState.clear("litEvents");
  const back = new URLSearchParams(req.url.slice(req.url.indexOf("?") + 1));
  back.delete("lit");
  res.redirect(303, "/cases/timeline?" + back.toString());
  return true;
}

/** Marks the alert's events among the rows and marks the page drew; the note over them, or undefined when nothing is kept for this case. */
export function markLit(req: Request, caseId: unknown, body: Body | string | { right: string }): { says: string; clear: string } | undefined {
  const kept = requestContext(req).pageState.get("litEvents");
  if (kept === undefined || kept.caseId !== caseId || typeof body === "string" || "right" in body) return undefined;
  if (body.kind !== "list" && body.kind !== "density") return undefined;
  const ids = new Set(kept.ids);
  let n = 0;
  if (body.kind === "list") {
    for (const row of body.rows) {
      if (ids.has(row.id)) {
        row.lit = true;
        n++;
      }
    }
  }
  if (body.kind === "density") {
    for (const lane of body.chart.lanes) {
      for (const mark of lane.marks) {
        if (ids.has(mark.id)) {
          n++;
          mark.lit = true;
          mark.title = TIMELINE_WORDS.fromTheAlert + ": " + mark.title;
        }
      }
    }
  }
  const keep = new URLSearchParams(req.url.slice(req.url.indexOf("?") + 1));
  keep.set("lit", "clear");
  return { says: TIMELINE_WORDS.litSays(n), clear: "/cases/timeline?" + keep.toString() };
}
