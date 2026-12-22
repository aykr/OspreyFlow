/**
 * Admin › API reference, read-only, a section of the Admin page (0.7.6 item API-1; the owner's rulings D-184 and D-186; ADR-152
 * decisions 5 and 12; rules 3, 4 and 7):
 *
 *   GET  /admin?section=api-reference[&q=<filter>]        every route, grouped by its tag, collapsed
 *   GET  /admin?section=api-reference&download=json       the document as the Conduit answered it, as a file
 *
 * For holders of `administer_system`, in "Running the service" after System, Operations, Audit and System map. It reads ONLY
 * `GET /v1/admin/api-reference`, as the person: the Conduit's route asks `administer_system` (the RIGHT CHECK is the Conduit's; this
 * page never decides it, and a 403 is the page of the refusal that names the right, `page.ts`). A refusal draws and sends nothing.
 *
 * NO WRITE: the section has no `post`, takes no upload, makes no call but that one GET, and sends no request to any route it lists. The
 * filter is a plain GET form (works with scripts off) done here on the server. The download is the Conduit's own answer, byte for byte,
 * served as a file by the same section and so behind the same right. A query the page does not take, a value given twice or too long is
 * the page of a path nothing serves, with nothing asked.
 */
import type { Request } from "express";

import { v1 } from "../conduit.js";
import { ADMIN_API_REFERENCE_WORDS, referenceView, routesOf, versionOf } from "../views/adminApiReferenceWords.js";
import { refusalWords } from "../views/studioWords.js";
import { ask, refused } from "./section.js";
import type { Access, AdminSection, SectionOutcome } from "./section.js";

const SECTION_HREF = "/admin?section=api-reference";
const KEYS = new Set(["section", "q", "download"]);
const MAX_FILTER = 200;

function page(status: number, view: Record<string, unknown>, frame: boolean, extra: Record<string, unknown> = {}): SectionOutcome {
  const context = { title: ADMIN_API_REFERENCE_WORDS.title, page: "admin-api-reference", words: ADMIN_API_REFERENCE_WORDS, view, sectionHref: SECTION_HREF, ...extra };
  return { kind: "page", status, template: "admin/api-reference", context, frame };
}
const unreadable = (status = 502): SectionOutcome => page(status, { kind: "unreadable" }, false);
const ended = (): SectionOutcome => page(401, { kind: "ended" }, false, { ended: refusalWords(401, undefined, "") });

interface Asked {
  q: string;
  download: boolean;
}

/** The filter and whether the file is asked, or `undefined` for a query that is no page of this section. */
function askedOf(req: Request): Asked | undefined {
  if (Object.keys(req.query).some((k) => !KEYS.has(k))) return undefined;
  const one = (name: string): string | undefined | null => {
    const v = req.query[name];
    return v === undefined ? undefined : typeof v === "string" ? v : null;
  };
  const section = one("section");
  const q = one("q");
  const download = one("download");
  if (section === null || q === null || download === null) return undefined;
  if (q !== undefined && q.length > MAX_FILTER) return undefined;
  if (download !== undefined && download !== "json") return undefined;
  return { q: q ?? "", download: download === "json" };
}

async function apiReferenceGet(req: Request, access: Access): Promise<SectionOutcome> {
  const asked = askedOf(req);
  if (asked === undefined) return { kind: "not-found" };
  if ("failed" in access) return unreadable(access.failed);
  const reply = await ask(access.conduit, v1("admin", "api-reference"));
  if (reply === undefined) return unreadable();
  if (reply.status === 401) return ended();
  if (refused(reply)) return { kind: "not-found" };
  if (reply.status !== 200) return unreadable();
  const routes = routesOf(reply.json);
  if (routes === undefined) return unreadable();
  if (asked.download) {
    return { kind: "file", status: 200, type: "application/json; charset=utf-8", filename: "api-reference.json", body: reply.text };
  }
  const view = referenceView(routes, asked.q);
  const lede = ADMIN_API_REFERENCE_WORDS.lede(versionOf(reply.json));
  return page(200, { kind: "reference", ...view, areas: view.groups.length, q: asked.q, downloadHref: `${SECTION_HREF}&download=json`, lede }, true);
}

export const apiReference: AdminSection = {
  id: "api-reference",
  label: "API reference",
  group: "Running the service",
  order: 4,
  right: "administer_system",
  get: apiReferenceGet,
};
