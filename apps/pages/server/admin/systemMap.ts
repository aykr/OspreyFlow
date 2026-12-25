/**
 * Admin › System map, read-only, a section of the Admin page (0.7.6 item WM-1; the owner's rulings D-185 and D-186; ADR-152 decisions 5
 * and 12; rules 3, 4 and 7):
 *
 *   GET  /admin?section=system-map[&level=0..4&profile=lite|cluster&offset=…]
 *
 * The map of the code the release shipped, for holders of `administer_system`, in "Running the service" after System, Operations and
 * Audit. It reads as the person: `GET /v1/admin/system-map` (the release, the counts and the stories, each as a table), then
 * `GET /v1/admin/system-map/links` (one level and one installation's links, a hundred at a time, with the level's whole total), both
 * behind `administer_system`; the Conduit decides, and a refusal of either is the page of a path nothing serves, with nothing more asked.
 * The map's file is the Conduit's alone: the page service never serves it.
 *
 * The links table is the map's keyboard and screen-reader route, and the whole of it with scripts off: the level and the installation are
 * a plain `GET` form, and Earlier and Later are links that carry them. A build with no map says so in words ("There is no map in this
 * build"). A query the page does not take, a value given twice or out of its range is the page of a path nothing serves, with nothing
 * asked. The drawn explorer (WM-1b: a Sankey or a matrix of the links the table shows, path trees, and "Download this view" as a PNG; d3 and
 * d3-sankey vendored into `modules/system-map/`'s own bundle) draws from data this page writes from those same two answers, read as the person:
 * the explorer asks the Conduit nothing of its own, so a refusal or an unreadable answer is the page above, with nothing drawn.
 */
import type { Request } from "express";

import { v1 } from "../conduit.js";
import { ADMIN_SYSTEM_MAP_WORDS, LEVELS, PROFILES, linksView, mapView } from "../views/adminSystemMapWords.js";
import { refusalWords } from "../views/studioWords.js";
import { ask, refused } from "./section.js";
import type { Access, AdminSection, SectionOutcome } from "./section.js";

const SECTION_HREF = "/admin?section=system-map";
const KEYS = new Set(["section", "level", "profile", "offset"]);
/** The Conduit's own page of links (`system_map.PAGE`). */
const PAGE = 100;

function page(status: number, view: Record<string, unknown>, frame: boolean, extra: Record<string, unknown> = {}): SectionOutcome {
  const context = { title: ADMIN_SYSTEM_MAP_WORDS.title, page: "admin-system-map", words: ADMIN_SYSTEM_MAP_WORDS, levels: LEVELS, profiles: PROFILES, view, sectionHref: SECTION_HREF, ...extra };
  return { kind: "page", status, template: "admin/system-map", context, frame };
}
/** The explorer's data as JSON for `<script type="application/json">`: `<`, `>`, `&` and the line separators are written as escapes. */
export function explorerJson(data: unknown): string {
  return JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

const unreadable = (status = 502): SectionOutcome => page(status, { kind: "unreadable" }, false);
const ended = (): SectionOutcome => page(401, { kind: "ended" }, false, { ended: refusalWords(401, undefined, "") });

interface Asked {
  level: number;
  profile: "lite" | "cluster";
  offset: number;
}

/** The level, installation and offset the query names, or `undefined` for a query that is no page of this section. */
function askedOf(req: Request): Asked | undefined {
  if (Object.keys(req.query).some((k) => !KEYS.has(k))) return undefined;
  const one = (name: string, fallback: string): string | undefined => {
    const v = req.query[name];
    return v === undefined ? fallback : typeof v === "string" ? v : undefined;
  };
  const level = one("level", "1");
  const profile = one("profile", "lite");
  const offset = one("offset", "0");
  if (level === undefined || profile === undefined || offset === undefined) return undefined;
  if (!/^[0-4]$/.test(level) || (profile !== "lite" && profile !== "cluster") || !/^\d{1,7}$/.test(offset)) return undefined;
  return { level: Number(level), profile, offset: Number(offset) };
}

const hrefOf = (asked: Asked, offset: number): string =>
  `/admin?${new URLSearchParams({ section: "system-map", level: String(asked.level), profile: asked.profile, offset: String(offset) }).toString()}`;

async function systemMapGet(req: Request, access: Access): Promise<SectionOutcome> {
  const asked = askedOf(req);
  if (asked === undefined) return { kind: "not-found" };
  if ("failed" in access) return unreadable(access.failed);
  const reply = await ask(access.conduit, v1("admin", "system-map"));
  if (reply === undefined) return unreadable();
  if (reply.status === 401) return ended();
  if (refused(reply)) return { kind: "not-found" };
  if (reply.status !== 200) return unreadable();
  const map = mapView(reply.json);
  if (map === undefined) return unreadable();
  if (!map.shipped) return page(200, { kind: "none" }, true);
  const linksReply = await ask(access.conduit, v1("admin", "system-map", "links"), { level: asked.level, profile: asked.profile, offset: asked.offset });
  if (linksReply === undefined) return unreadable();
  if (linksReply.status === 401) return ended();
  if (refused(linksReply)) return { kind: "not-found" };
  if (linksReply.status !== 200) return unreadable();
  const links = linksView(linksReply.json);
  if (links === undefined) return unreadable();
  const shownTo = links.offset + links.rows.length;
  const levelText = LEVELS[asked.level]?.text ?? "";
  const profileText = PROFILES.find((p) => p.value === asked.profile)?.text ?? "";
  const explorer = links.edges.length === 0 ? null : explorerJson({ release: map.release, level: asked.level, profile: asked.profile, total: links.total, offset: links.offset, edges: links.edges, words: ADMIN_SYSTEM_MAP_WORDS.explorerWords });
  return page(200, {
    kind: "map",
    ...map,
    asked: { level: String(asked.level), profile: asked.profile },
    // The map's own count of links, kept apart from this page's rows (`links` below), which would otherwise replace it (086 n04).
    linkCount: map.links,
    links: links.rows,
    linksCaption: ADMIN_SYSTEM_MAP_WORDS.linksCaption(levelText, profileText),
    shown: links.rows.length === 0 ? null : ADMIN_SYSTEM_MAP_WORDS.shown(links.offset + 1, shownTo, links.total),
    earlier: links.offset > 0 ? hrefOf(asked, Math.max(0, links.offset - PAGE)) : null,
    later: shownTo < links.total ? hrefOf(asked, links.offset + PAGE) : null,
    drawing: links.edges.length === 0 ? null : { lede: ADMIN_SYSTEM_MAP_WORDS.drawingLede(links.rows.length, links.total), label: ADMIN_SYSTEM_MAP_WORDS.drawingLabel(ADMIN_SYSTEM_MAP_WORDS.linksCaption(levelText, profileText)) },
  }, true, explorer === null ? {} : { pageData: explorer });
}

export const systemMap: AdminSection = {
  id: "system-map",
  label: "System map",
  group: "Running the service",
  order: 3,
  right: "manage_system",  // S1 (0.7.7): administer_system's part for this section
  get: systemMapGet,
};
