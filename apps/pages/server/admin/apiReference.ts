/**
 * Admin › API register, read-only, a section of the Admin page (0.7.7 item API-6; the owner's D-378 and D-381; it replaces 0.7.6 API-1's API
 * reference at the same address, with the same route and the same right; ADR-152 decisions 5 and 12; rules 3, 4 and 7):
 *
 *   GET  /admin?section=api-reference[&q=<words>&area=<area>&mode=does|who]   the map of every route and the list below it
 *   GET  /admin?section=api-reference&view=out|changed|kept                   ways in for other systems; what changed; routes no page uses
 *   GET  /admin?section=api-reference&route=<METHOD path>                     the page of one route
 *   GET  /admin?section=api-reference&download=json                           the document as the Conduit answered it, as a file
 *
 * For holders of `administer_system`, in "Running the service" after System, Operations and Audit. It reads ONLY `GET /v1/admin/api-reference`,
 * as the person (NO new route: D-378, principle 2): the Conduit's route asks `administer_system` (the RIGHT CHECK is the Conduit's; this page
 * never decides it, and a 403 is the page of the refusal that names the right, `page.ts`). A refusal draws and sends nothing. The register's
 * fields (area, audience, used_by, reason, decision) are read where the document carries them (API-2) and never required.
 *
 * NO WRITE: the section has no `post`, takes no upload, makes no call but that one GET, and sends no request to any route it lists. The
 * filter is a plain GET form done here on the server, the map's squares and every route are plain links, so the page works with scripts off;
 * `modules/api-register-map.ts` only adds the arrow keys and the details panel. A query the page does not take, a value given twice or too
 * long, or a view, route or area the register does not hold is the page of a path nothing serves.
 */
import type { Request } from "express";

import { v1 } from "../conduit.js";
import {
  ADMIN_API_REFERENCE_WORDS as W,
  MODES,
  VIEWS,
  accountsOf,
  changeRows,
  areaChoices,
  hasAudience,
  hasUsedBy,
  keptRoutes,
  kindOf,
  knownArea,
  referenceView,
  routeHref,
  routesOf,
  usedByText,
  versionOf,
  whoReaches,
} from "../views/adminApiReferenceWords.js";
import type { ModeId, RouteView, ViewId } from "../views/adminApiReferenceWords.js";
import { refusalWords } from "../views/studioWords.js";
import { ask, refused } from "./section.js";
import type { Access, AdminSection, SectionOutcome } from "./section.js";

const SECTION_HREF = "/admin?section=api-reference";
const KEYS = new Set(["section", "q", "download", "view", "area", "mode", "route"]);
const MAX_FILTER = 200;
const MAX_ROUTE = 300;
/** A top-level area's list is open when it holds this many routes or fewer (the drawing's own). */
const OPEN_UP_TO = 12;

function page(status: number, view: Record<string, unknown>, frame: boolean, extra: Record<string, unknown> = {}): SectionOutcome {
  const context = { title: W.title, page: "admin-api-register", words: W, view, sectionHref: SECTION_HREF, ...extra };
  return { kind: "page", status, template: "admin/api-reference", context, frame };
}
const unreadable = (status = 502): SectionOutcome => page(status, { kind: "unreadable" }, false);
const ended = (): SectionOutcome => page(401, { kind: "ended" }, false, { ended: refusalWords(401, undefined, "") });

interface Asked {
  q: string;
  area: string;
  mode: ModeId;
  view: ViewId;
  route: string | undefined;
  download: boolean;
}

/** What the query asks, or `undefined` for a query that is no page of this section. */
function askedOf(req: Request): Asked | undefined {
  if (Object.keys(req.query).some((k) => !KEYS.has(k))) return undefined;
  const one = (name: string): string | undefined | null => {
    const v = req.query[name];
    return v === undefined ? undefined : typeof v === "string" ? v : null;
  };
  const [section, q, download, view, area, mode, route] = ["section", "q", "download", "view", "area", "mode", "route"].map(one);
  if ([section, q, download, view, area, mode, route].some((v) => v === null)) return undefined;
  if (typeof q === "string" && q.length > MAX_FILTER) return undefined;
  if (typeof area === "string" && area.length > MAX_FILTER) return undefined;
  if (typeof route === "string" && route.length > MAX_ROUTE) return undefined;
  if (download !== undefined && download !== "json") return undefined;
  if (view !== undefined && !(VIEWS as readonly string[]).includes(view as string)) return undefined;
  if (mode !== undefined && !(MODES as readonly string[]).includes(mode as string)) return undefined;
  return {
    q: (q as string | undefined) ?? "",
    area: (area as string | undefined) ?? "",
    mode: ((mode as ModeId | undefined) ?? "does"),
    view: ((view as ViewId | undefined) ?? "routes"),
    route: route as string | undefined,
    download: download === "json",
  };
}

const tabs = (current: ViewId): { id: ViewId; label: string; href: string; current: boolean }[] =>
  VIEWS.map((id) => ({ id, label: W.tabs[id], href: id === "routes" ? SECTION_HREF : `${SECTION_HREF}&view=${id}`, current: id === current }));

const rowOf = (r: RouteView): Record<string, unknown> => ({
  method: r.method,
  path: r.path,
  href: routeHref(SECTION_HREF, r),
  summary: r.summary,
  right: r.right ?? W.rightNone,
  usedBy: usedByText(r),
  why: [r.reason ?? "", r.decision ?? ""].filter((s) => s !== "").join(" ") || W.noReason,
});

function routesPage(routes: RouteView[], asked: Asked, version: string | undefined): SectionOutcome {
  if (!knownArea(routes, asked.area)) return { kind: "not-found" };
  const v = referenceView(routes, { q: asked.q, area: asked.area }, asked.mode);
  const withRoutes = v.groups.filter((g) => g.routes.length > 0);
  const groups = v.groups.map((g) => ({
    top: g.top,
    summary: g.count,
    open: g.routes.length > 0 && g.routes.length <= OPEN_UP_TO,
    rows: g.routes.map(rowOf),
    drawn: g.routes.length > 0,
    mapCount: g.mapRoutes.length,
    blocks: g.blocks.map((b) => ({
      name: b.name,
      count: b.routes.length,
      squares: b.routes.map((r) => {
        const kind = kindOf(r, asked.mode);
        return {
          href: routeHref(SECTION_HREF, r),
          kind,
          off: !v.matched.has(r.key),
          label: `${r.method} ${r.path}: ${W.kinds[kind] ?? kind}`,
          area: `${r.top}, ${r.area}`,
          summary: r.summary,
          method: r.method,
          path: r.path,
          right: r.right ?? W.rightNone,
          usedBy: usedByText(r),
        };
      }),
    })),
  }));
  const view = {
    kind: "reference",
    tab: "routes",
    tabs: tabs("routes"),
    q: asked.q,
    area: asked.area,
    mode: asked.mode,
    lede: W.lede(version),
    total: v.total,
    shown: v.shown,
    areas: withRoutes.length,
    groups,
    legend: v.legend,
    modes: MODES.map((id) => ({ value: id, text: W.modes[id], selected: id === asked.mode })),
    areaItems: [
      { value: "", text: W.allAreas, selected: asked.area === "" },
      ...areaChoices(routes).map((top) => ({ value: top, text: top, selected: asked.area === top })),
    ],
    downloadHref: `${SECTION_HREF}&download=json`,
  };
  return page(200, view, true, { whereHere: undefined });
}

function otherViews(routes: RouteView[], asked: Asked, version: string | undefined): SectionOutcome {
  const base = { tab: asked.view, tabs: tabs(asked.view), lede: W.lede(version) };
  if (asked.view === "out") {
    const accounts = accountsOf(routes).map((a) => ({
      account: a.account,
      purpose: a.purpose,
      routes: a.routes.map((r) => ({ method: r.method, path: r.path, href: routeHref(SECTION_HREF, r) })),
      decisions: a.decisions.join(", "),
    }));
    return page(200, { kind: "out", ...base, known: hasAudience(routes), accounts }, true);
  }
  if (asked.view === "kept") {
    const kept = keptRoutes(routes).map(rowOf);
    return page(200, { kind: "kept", ...base, known: hasUsedBy(routes), rows: kept }, true);
  }
  const held = new Set(routes.map((r) => r.key));
  const rows = changeRows().map((c) => ({
    change: c.change,
    method: c.method,
    path: c.path,
    // A route still in the register is a link to its page; a gone one is plain words.
    href: held.has(`${c.method} ${c.path}`) ? `${SECTION_HREF}&route=${encodeURIComponent(`${c.method} ${c.path}`)}` : undefined,
    what: c.what,
    use: c.use !== null && held.has(c.use) ? { text: c.use, href: `${SECTION_HREF}&route=${encodeURIComponent(c.use)}` } : undefined,
    decision: c.decision,
  }));
  return page(200, { kind: "changed", ...base, rows }, true);
}

function routePage(routes: RouteView[], key: string): SectionOutcome {
  const r = routes.find((x) => x.key === key);
  if (r === undefined) return { kind: "not-found" };
  const facts: { key: string; html: string | undefined; text: string | undefined }[] = [
    { key: W.facts.for, html: undefined, text: r.audience ?? W.notRecorded },
    { key: W.facts.right, html: undefined, text: r.right === null ? W.rightNone : `${r.right} ${r.rightCode ?? ""}`.trim() },
    { key: W.facts.usedBy, html: undefined, text: r.usedBy === undefined ? W.notRecorded : r.usedBy.length === 0 ? W.noPage : r.usedBy.join(", ") },
  ];
  if (r.usedBy !== undefined && r.usedBy.length === 0) facts.push({ key: W.facts.kept, html: undefined, text: r.reason !== undefined && r.reason !== "" ? r.reason : W.noReason });
  const reaches = whoReaches(r);
  if (reaches !== undefined) facts.splice(2, 0, { key: W.facts.reaches, html: undefined, text: reaches });
  if (r.decision !== undefined && r.decision !== "") facts.push({ key: W.facts.decision, html: undefined, text: r.decision });
  const sends = [
    ...r.params.map((p) => ({ field: `${p.name} (${W.where[p.where] ?? p.where})`, rule: [p.required ? W.needed : W.optional, p.description].filter((s) => s !== "").join(": ") })),
    ...(r.hasBody ? [{ field: W.body, rule: r.bodyRequired ? W.needed : W.optional }] : []),
  ];
  const view = { kind: "route", method: r.method, path: r.path, facts, sends, refusals: r.refusals, backHref: SECTION_HREF };
  const outcome = page(200, view, true);
  if (outcome.kind !== "page") return outcome;
  outcome.context["title"] = `Admin: ${r.summary}`;
  outcome.context["parent"] = { label: W.registerBack, href: SECTION_HREF, caption: r.area };
  return outcome;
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
    return { kind: "file", status: 200, type: "application/json; charset=utf-8", filename: "api-register.json", body: reply.text };
  }
  if (asked.route !== undefined) return routePage(routes, asked.route);
  const version = versionOf(reply.json);
  return asked.view === "routes" ? routesPage(routes, asked, version) : otherViews(routes, asked, version);
}

export const apiReference: AdminSection = {
  id: "api-reference",
  label: "API register",
  group: "Running the service",
  order: 4,
  right: "manage_system",  // S1 (0.7.7): administer_system's part for this section
  get: apiReferenceGet,
};
