/**
 * The case's own navigation on every case page, one row (P3 of the 0.7.5 patterns: the owner's R223 and R225, the approved render): the
 * views as tabs (Graph, Map, Timeline, Board, Submitted data), then Reports and Dossiers as tabs (`links`; Reports before Dossiers, R100),
 * the page's own current and said, not linked; then **Case**, a plain disclosure holding the case's own pages (`more`: Where to start,
 * History and restore, Assessment, Site plans, Add items from a list, Case settings). About this case is the Where you are bar's alone (R225).
 * The graph's tools are its toolbar's (`liveGraph.ts`'s `graphTools`, `tree-govuk/live-graph.njk`'s Tools), not this row's.
 *
 * Each link is drawn only where the tree serves its page (`served`): a link to a path nothing serves would be a dead link. Submitted data
 * (FC11) and the case's Dossiers (FS2) join as their pages land. Presentation only, never a gate: each page's own read decides.
 */
import { withParts } from "@ospreyflow/glass-shared";
import type { Right } from "@ospreyflow/glass-shared";

import { atLeast } from "./mayDo.js";
import type { Level } from "./mayDo.js";
import { mayDo } from "./offerRule.js";
import { DOSSIERS_PARTS } from "./views/caseParts.js";

/** A link's or a view's needs as a list. */
const rightsOf = (needs: string | readonly string[]): readonly string[] => (typeof needs === "string" ? [needs] : needs);

export interface CaseTab {
  text: string;
  /** The right(s) the view's page asks (R103, R121; S1-P: the parts its routes ask): not drawn for a reader known not to hold every one. */
  needs?: string | readonly string[];
  /** `null` for the page the person is on: said, not linked. */
  href: string | null;
  current: boolean;
}

export interface CaseLink {
  text: string;
  href: string;
  /** The right(s) the page's own reads ask: a reader without every one is not offered the link (R54: nothing offered leads to Page not
   * found; S1-P: a page that must make several reads asks each read's part). */
  needs?: string | readonly string[];
  /** P7: a second right the link needs as well (Reports' canvas asks write_case_reports as well as read_reports). */
  alsoNeeds?: string;
  /** Hand-off 060: the level on the case the page needs as well (Add items from a list: Editor), for the frame's own check. */
  atLeast?: "editor" | "author";
  /** P7: a right whose holder is offered another link instead (a holder of write_case_reports is sent to the canvas, not to the figures). */
  unless?: string;
  /** Where the reader is, within the page (FC2's Analyse on `&analyse=…`; the review of FC2, S6): still a link, said `aria-current`. */
  current?: boolean;
  /** Pattern 3: the person is on a page of this link's section (a Reports page, the figures or the trends): the tab is marked, and still a link. */
  here?: boolean;
}

export interface CaseTabs {
  views: CaseTab[];
  /** P3 (R225): Reports and Dossiers, tabs of the one row after the views (not views: the heading scale keys on `views` alone). */
  links: CaseLink[];
  /** P3 (R225): the case's own pages, under the row's Case disclosure. About this case is not here: it is the Where you are bar's alone. */
  more: CaseLink[];
  /** uxf 024 (pattern 3): the page is one of the case's own pages that is not an item of the Case menu (Case history, the Query builder; not Ask since 0.7.6 P1, item 7.7): the Case tab is marked current all the same. */
  caseHere?: boolean;
}

/** The views, in the prototype's order: each its path, and the paths that are the same view (the map's near-a-place page is the map's). */
// R121: the graph and its map ask the graph's part (R103: the views and the working set; S1-P: `work_graph`), as do the timeline and the
// submitted list; the boards ask the sketches' part (`work_boards`).
const VIEWS: readonly { text: string; path: string; also?: readonly string[]; tail?: string; needs?: string | readonly string[] }[] = [
  { text: "Graph", path: "/cases/graph", needs: "work_graph" },
  // R68 (option b): the Map tab is the graph's map, the items on the graph now, as the Graph | Map switch was; the tabs replace that switch.
  { text: "Map", path: "/cases/map", also: ["/cases/map/near"], tail: "&graph=now", needs: "work_graph" },
  { text: "Timeline", path: "/cases/timeline", needs: "work_graph" },
  // B6 (0.7.5 group 4): the tab opens the reader's last board in this case (`&tab=1`, `boards.ts`); the list is one link away on the board.
  // UX12 (v9: "Renamed from Board (UX-13); each board is a sketch").
  { text: "Field intelligence", path: "/cases/boards", tail: "&tab=1", needs: "work_boards" },
  // The Conduit's list route asks `work_graph` (`_as_part(_READS_BOARDS, Right.WORK_GRAPH)`): not offered to a reader without it (R54; the
  // sweep's B8S1).
  { text: "Submitted data", path: "/cases/submitted", needs: "work_graph" },
];

/** P3 (R223, R225; the approved render): the case's own pages under Case, in the render's order. "Explore the case's data" went (the same
 * page as Where to start), and the graph's tools went to the graph's toolbar (`liveGraph.ts`'s `graphTools`). */
const CASE_PAGES: readonly { text: string; path: string; hash?: string; tail?: string; needs?: string | readonly string[]; atLeast?: "editor" | "author"; here?: (query: Record<string, unknown>) => boolean }[] = [
  { text: "Where to start", path: "/cases/explore", hash: "#starters", needs: "work_graph" },
  // The render's "Case history" would share its name with the case page's part of that name, the whole case's history
  // (`/cases/case-history`; WCAG 2.4.4, case-parts C1f), so this page keeps its own name, the one the graph's tools gave it.
  { text: "History and restore", path: "/cases/history", needs: "work_graph" },
  // S1-P: the assessment's three lists ask the brief's part (`GET …/judgements`, `…/gaps`, `…/assumptions`: `work_brief`).
  { text: "Assessment", path: "/cases/assessment", needs: "work_brief" },
  { text: "Documents", path: "/cases/documents", needs: "read_documents" },
  // R54: the sites list asks the graph's part (`sitePlans.ts`): a reader known not to hold it is not offered it (the viewer sweep, FV1).
  // The real list route asks `work_graph` (`services/api/app.py`, GET /v1/investigations/{id}/sites): offered to no one it would refuse (R54).
  { text: "Site plans", path: "/cases/sites", needs: "work_graph" },
  { text: "Add items from a list", path: "/cases/graph/add", needs: "work_graph", atLeast: "editor" },
  // The settings must read the case's access history (`GET …/access/history`, `work_graph`); what the case is for and its record are
  // left out on their own refusal.
  { text: "Case settings", path: "/cases", tail: "&settings=1", needs: "work_graph", here: (query) => query["settings"] !== undefined },
];

/** The case's own pages that are not items of the Case menu: on these the Case tab is current (uxf 024). Any other such page says so in its own render (`caseHere: true`). */
// izi 063: Connection strength (reached from the graph's tools) and the case's Search are the case's own pages too, and no tab was current on them.
// 0.7.6 P1 (item 7.7, as the frozen v9 prototype draws it): the Ask page is not one of them. No tab is current there; the context bar's
// "Ask AI about this case" is the current page instead (`caseBar.ts`'s `askHere`, `views/case-bar.njk`).
const CASE_OWN_PATHS: ReadonlySet<string> = new Set(["/cases/case-history", "/connection-strength", "/cases/search"]);

/** A page's own say that it sits under the Case menu (`caseHere: true` in its render): only the boolean `true` counts. */
export function withCaseHere(tabs: CaseTabs, said: unknown): CaseTabs {
  return said === true ? { ...tabs, caseHere: true } : tabs;
}

/** The views that share the dates chosen (G4 GRAPH e, D): the graph's timeline and the map read the same `from` and `to`. */
const DATED = new Set(["/cases/graph", "/cases/map"]);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The dates a page was asked for, as the Graph and Map tabs carry them: both, each a plain day, or none. The page's own read decides
 * whether they are taken; the tabs only pass them on, as the Graph | Map switch did. */
export function datesOf(query: Record<string, unknown> | undefined): { from: string; to: string } | null {
  const from = query?.["from"];
  const to = query?.["to"];
  return typeof from === "string" && typeof to === "string" && DAY.test(from) && DAY.test(to) ? { from, to } : null;
}

/** The case's navigation for a page at `path` in case `caseId`, with the paths the tree serves, and the dates chosen, if any, which the
 * Graph and Map tabs carry (the switch they replaced did: G4 GRAPH e, D). `query` is the page's own, to say which page under Case it is. */
export function caseTabsFor(path: string, caseId: string, served: ReadonlySet<string>, dates?: { from: string; to: string } | null, query: Record<string, unknown> = {}): CaseTabs {
  const q = `?case=${encodeURIComponent(caseId)}`;
  const kept = dates && DAY.test(dates.from) && DAY.test(dates.to) ? `&from=${dates.from}&to=${dates.to}` : "";
  const views = VIEWS.filter((v) => served.has(v.path)).map((v) => {
    const current = path === v.path || (v.also ?? []).includes(path);
    return { text: v.text, href: current ? null : `${v.path}${q}${v.tail ?? ""}${DATED.has(v.path) ? kept : ""}`, current, ...(v.needs ? { needs: v.needs } : {}) };
  });
  const inReports = path === "/reports" || path.startsWith("/reports/");
  const links = [
    // R100: Reports before Dossiers. The case's Dossiers (FS2) read its purpose, its dossiers and its results, each refused the page
    // (S1-P: `DOSSIERS_PARTS`), so offered only to a holder of all three parts (R54).
    // P7 (R223): Reports opens on its list, the report canvas, for a holder of `write_case_reports` (its route asks it); a reader of
    // published reports alone keeps the figures page, which is what they could open before.
    // Pattern 3: on any Reports page (the figures, the canvas, the trends, the feeds, the published list) the Reports tab is marked, and still a link.
    ...(served.has("/reports/canvas") ? [{ text: "Reports", href: `/reports/canvas${q}`, needs: "read_reports", alsoNeeds: "write_case_reports", ...(inReports ? { here: true } : {}) }] : []),
    ...(served.has("/reports") ? [{ text: "Reports", href: `/reports${q}`, needs: "read_reports", ...(served.has("/reports/canvas") ? { unless: "write_case_reports" } : {}), ...(inReports ? { here: true } : {}) }] : []),
    ...(served.has("/cases/dossiers") ? [{ text: "Dossiers", href: `/cases/dossiers${q}`, needs: DOSSIERS_PARTS, ...(path === "/cases/dossiers" ? { current: true } : {}) }] : []),
  ];
  // Case's own pages: the page the reader is on is still a link there, said `aria-current` (the render), so Case can be drawn as here.
  const more = CASE_PAGES.filter((m) => served.has(m.path)).map((m) => {
    const here = path === m.path && (m.here ? m.here(query) : true);
    return { text: m.text, href: `${m.path}${q}${m.tail ?? ""}${m.hash ?? ""}`, ...(m.needs ? { needs: m.needs } : {}), ...(m.atLeast ? { atLeast: m.atLeast } : {}), ...(here ? { current: true } : {}) };
  });
  return { views, links, more, ...(CASE_OWN_PATHS.has(path) ? { caseHere: true } : {}) };
}

/** The navigation for a reader with `rights` (`null`: unread): a link whose page asks a right they do not hold is left out (R54). */
export function caseTabsForRights(tabs: CaseTabs, given: ReadonlySet<string> | null, level?: Level): CaseTabs {
  // S1 (0.7.7): a split whole is read as its parts, as the Conduit reads it (the frame's own read already is).
  const rights: ReadonlySet<string> | null = given === null ? null : new Set(withParts(given));
  // The shared offer rule (`offerRule.ts`): every right a link needs, and the level where it names one; the level unread offers no such link.
  const offered = (l: CaseLink): boolean =>
    (l.needs === undefined || mayDo(rights, ...(rightsOf(l.needs) as Right[]))) &&
    (l.alsoNeeds === undefined || mayDo(rights, l.alsoNeeds as Right)) &&
    (l.unless === undefined || rights?.has(l.unless) !== true) &&
    (l.atLeast === undefined || atLeast(level, l.atLeast));
  // R121: a view is left out only for a reader known not to hold its right; with rights unread, the views stay and each page says.
  const view = (v: CaseTab): boolean => v.current || v.needs === undefined || rights === null || rightsOf(v.needs).every((r) => rights.has(r));
  return { views: tabs.views.filter(view), links: tabs.links.filter(offered), more: tabs.more.filter(offered), ...(tabs.caseHere === true ? { caseHere: true } : {}) };
}
