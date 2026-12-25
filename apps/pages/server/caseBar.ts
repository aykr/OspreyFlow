/**
 * The case bar (0.7.5 batch 8; the owner's ruling R50 B; the approved sketch, `graph_page_sketch_v0.3.html`, key B): "Search this case",
 * with "Ask AI about this case" beside it, at the top of every case page, above the page's own heading. The frame draws it
 * (`views/case-bar.njk`, included inside the main landmark before the page's content) from `caseBar`, which this wrapper adds to the
 * render's options, as `places.ts` adds the places.
 *
 * - **A case page** is a path that is `/cases` or under it, or one of the pages outside `/cases` that is a case's when a case is chosen
 *   (`carriesTheCase`: Reports, Connection strength, Rules and alerts' pages; R223 P2), whose case is a plain value: not empty, not `.`
 *   or `..`, holding no slash (the pages' own check of a case id, `cases.ts`'s `plain`). The case is the query's `case`, except on a page
 *   outside `/cases` whose render set `frameCase` (an alert's page: the alert's own case, read as the person), which wins over the
 *   address's (the P2 review). The case list (`/cases` with no case) is not one.
 * - **Only a page's own render**, below 400 and not the error view, as the places are drawn: the 404 page and every refusal are drawn
 *   with no bar, so they are the same for every reader. The bar itself reads nothing: it is the case's id, from the address or the
 *   page's own render, and addresses made from it. The case's name in Where you are is the places' (`places.ts`), from the person's own
 *   case list, so a case they hold no level on is never named. Whether the person may search or ask is each page's own to say, and the
 *   Conduit's to decide.
 * - **The Ask address** is the case's Ask page, unless the page's own render passes `caseBar.askHref` (the graph page opens Ask beside
 *   the graph): that is kept.
 * - **On the search page** (`/cases/search`) the bar carries the words searched for (`q`) and `searchHere`: the frame's Search, in the
 *   service navigation row, holds them, and says a refusal of them, and the page has no words box of its own (the governing prototype,
 *   6 December 2026). The page's own refusal of what was asked keeps the bar (`keepCaseBar`), so the words can be put right where they
 *   were typed.
 *
 * - **About this case** (the owner's ruling R54): opening a case opens its graph, so the case's own page (`/cases?case=<id>`) is linked
 *   from the bar; on that page itself (the case named and nothing else asked) it is marked as the current page.
 * - **Only to a holder of every part it asks** (the R54 review's M1; S1-P): About this case reads the case's brief (`work_brief`) and its
 *   history (`work_graph`), and its page answers a reader refused either with the 404 page (CS7, the owner's no-oracle rule). So the link
 *   is drawn only where the bar knows the reader holds both (`ABOUT_PARTS`):
 *   - a page that read the person's rights passes `caseBar.about` (the graph, whose gate is the case's level and the graph's part; the
 *     case's settings; the case list): `true` draws the link; `false` draws, in its place, which right is needed (REQ-044); rights that
 *     could not be read (`undefined`), that it is not offered;
 *   - else About's own page (`showsAbout`: its render shows the reader holds both) draws the link;
 *   - else the frame decides from the rights it read for its places (`aboutFromFrame`, marked `aboutPending` here); rights it could not
 *     read draw nothing for About this case. A page answered to a holder of one part alone (Documents, Sketches) vouches for nothing.
 *   `holderOnly` and its tests (`open-case.test.ts`, B8O11) are where a page moves between these.
 *
 * Nothing is drawn for a session that is not signed in.
 */
import { caseTabsFor, withCaseHere, datesOf } from "./caseTabs.js";
import { requestContext } from "./door.js";
import type { RequestHandler } from "express";
import { withParts } from "@ospreyflow/glass-shared";

import { CASE_BAR_WORDS } from "./views/caseBarWords.js";
import { CASES_WORDS } from "./views/casesWords.js";
import { ABOUT_PARTS, holdsAll } from "./views/caseParts.js";

export interface CaseBar {
  caseId: string;
  words: typeof CASE_BAR_WORDS;
  /** The case's search page (the bar's form is a GET to `/cases/search` with the case in a hidden field). */
  searchHref: string;
  askHref: string;
  /** The case's own page, About this case (R54), and whether this is it. */
  aboutHref: string;
  aboutHere: boolean;
  /** 0.7.6 P1 (item 7.7): the person is on the case's Ask page, so the bar's Ask AI is the current page (v9: `aria-current`). */
  askHere: boolean;
  /** Whether About this case is linked: only where the reader is known to hold every part it asks (M1; S1-P: `ABOUT_PARTS`). */
  aboutOffered: boolean;
  /** In the link's place, why About this case is not offered: the right needed, or rights that could not be read (M1). */
  aboutSays?: string;
  /** Set where neither the page nor a path rule says whether About this case is offered; the frame's rights reading decides (`aboutFromFrame`). */
  aboutPending?: boolean;
  /** The words searched for, on the search page; empty elsewhere. */
  q: string;
  /** Whether this is the search page, whose own form is the case's search. */
  searchHere: boolean;
}

const SEARCH_PATH = "/cases/search";
const plain = (value: unknown): value is string => typeof value === "string" && value !== "" && value !== "." && value !== ".." && !value.includes("/");

/**
 * The pages outside `/cases` that are a case's when their address names one (R109; the owner's R223, P2): Reports, Connection strength,
 * and Rules and alerts' pages. They draw the case bar (the case in Where you are, Ask AI) but not the case's own navigation (P3's).
 * Load data (`/studio`) is not here: it is keyed by the unit's datasets, never a case (FC14; ADR-146 Amendment 8).
 */
const CASE_PREFIXES: readonly string[] = ["/reports", "/connection-strength", "/alert-queue", "/alerts", "/rules", "/watches"];

/** Whether `path` is one of the pages outside `/cases` that is a case's when its address names one. */
export const carriesTheCase = (path: string): boolean => CASE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

/** The bar for a request to `path` with `query`, or `undefined` when it is not a case page. */
export function caseBarFor(path: string, query: Record<string, unknown>): CaseBar | undefined {
  if (path !== "/cases" && !path.startsWith("/cases/") && !carriesTheCase(path)) return undefined;
  const caseId = query["case"];
  if (!plain(caseId)) return undefined;
  const id = encodeURIComponent(caseId);
  const searchHere = path === SEARCH_PATH;
  const q = searchHere && typeof query["q"] === "string" ? query["q"] : "";
  const aboutHere = path === "/cases" && Object.keys(query).length === 1;
  const aboutOffered = showsAbout(path, query);
  return { caseId, words: CASE_BAR_WORDS, searchHref: `${SEARCH_PATH}?case=${id}`, askHref: `/cases/ask?case=${id}`, aboutHref: `/cases?case=${id}`, aboutHere, askHere: path === "/cases/ask", aboutOffered, q, searchHere };
}

/** Why About this case is not offered, when a page read the rights (M1): the right needed, or that they could not be read. */
const aboutSaid = (about: unknown): string => (about === false ? CASES_WORDS.aboutNeedsRight : CASES_WORDS.aboutUnread);

/**
 * The case pages the Conduit answers only for a holder of some part of the case's work, by path and the query that picks the page (the
 * review's audit, from `services/api/app.py`'s gates), each with the part(s) its own reads ask (S1-P: the parts of `investigate`, 015):
 * their own render shows the reader holds those. Left out: the graph and its add and batch pages, the views and a saved view, the map, the
 * settings, the sites' list and add form, Search, Risk, Ownership, the pathfinder and Find connections (kept off whole, so a page's bar is
 * the same at every step of it), Define a link type, and Add a file: each answered on the case's level or another right alone, at least
 * at its first step; and the dossier, answered to no one.
 */
const HOLDER_ONLY: Readonly<Record<string, (query: Record<string, unknown>) => readonly string[] | undefined>> = {
  // The case's own page, its brief, and the page that asks before a view is deleted (they read the brief and the history); not its settings.
  "/cases": (query) => (query["settings"] === undefined ? ABOUT_PARTS : undefined),
  // Its one read, `GET …/questions`, asks the brief's part.
  "/cases/ask": () => ["work_brief"],
  "/cases/timeline": () => ["work_graph"],
  "/cases/history": () => ["work_graph"],
  "/cases/explore": () => ["work_graph"],
  "/cases/patterns": () => ["watch_in_case"],
  "/cases/assessment": () => ["work_brief"],
  "/cases/boards": () => ["work_boards"],
  // Its one read, `GET …/submissions`, asks `work_graph` (`_as_part(_READS_BOARDS, Right.WORK_GRAPH)`), and its refusal is the 404 page
  // (the land-r sweep's B8S1).
  "/cases/submitted": () => ["work_graph"],
  // Its own read, `GET …/documents`, asks `read_documents`: a holder's alone (0.7.5 group 4).
  "/cases/documents": () => ["read_documents"],
  "/cases/document": (query) => (query["add"] === undefined ? ["read_documents"] : undefined),
  // W2 (0.7.7): its one read, `GET …/people/{node}`, asks `work_graph` before the case (`CASE_GRAPH_READS`): a holder's alone.
  "/cases/person": () => ["work_graph"],
  "/cases/sites": (query) => (query["site"] !== undefined && query["add"] === undefined ? ["work_graph"] : undefined),
};

/** The parts a page at `path` with `query` shows the reader holds, being drawn only for a holder of them; `undefined` for none. */
export function partsShown(path: string, query: Record<string, unknown>): readonly string[] | undefined {
  return HOLDER_ONLY[path]?.(query);
}

/** Whether a page at `path` with `query` is drawn only for a holder of some part of the case's work. */
export function holderOnly(path: string, query: Record<string, unknown>): boolean {
  return partsShown(path, query) !== undefined;
}

/** Whether the page's own render already shows the reader holds every part About this case asks (S1-P: only About's own page does). */
export function showsAbout(path: string, query: Record<string, unknown>): boolean {
  const shown = partsShown(path, query);
  return shown !== undefined && holdsAll(shown, ABOUT_PARTS) === true;
}

/**
 * About this case where the page itself said nothing and its path cannot vouch for it (izi 030: Risk, and the case's full History, are
 * answered on the case's level; S1-P: a page answered to a holder of one part, Documents or Sketches, shows nothing of the two About needs).
 * The frame reads the person's rights once a request for its places menu (`res.locals.rightsRead`): the bar uses that reading, so no page
 * and no route asks for more. About is offered for a holder of every part it asks (`ABOUT_PARTS`: the brief's and the history's). A page's
 * own reading (`about`) and About's own page keep their rules; rights that could not be read (null) say nothing either way (M1).
 */
export function aboutFromFrame(own: { about?: unknown }, path: string, query: Record<string, unknown>, rightsRead: unknown): { aboutOffered?: boolean; aboutSays?: string } {
  if ("about" in own || showsAbout(path, query) || !(rightsRead instanceof Set)) return {};
  // S1 (0.7.7): a split whole is read as its parts, as the Conduit reads it (the frame's own read already is).
  const holds = holdsAll(withParts(rightsRead as ReadonlySet<string>), ABOUT_PARTS) === true;
  return holds ? { aboutOffered: true } : { aboutOffered: false, aboutSays: aboutSaid(false) };
}

/** 020: the pages whose own refusal of a form (`keepCaseBar` in the render) keeps the whole frame, the bar and the places: the person
 * page's Bring form, drawn only after its person read. The search page keeps its bar alone (above). */
export const keepsFrameOnRefusal = (path: string): boolean => path === "/cases/person";

/** Wraps `res.render`: a page's own render of a case page, below 400 and not the error view, is handed `caseBar`. */
export function caseBarInFrame(): RequestHandler {
  return (req, res, next) => {
    const render = res.render.bind(res);
    res.render = ((view: string, options?: object | ((err: Error, html: string) => void), callback?: (err: Error, html: string) => void) => {
      const opts = (typeof options === "function" ? {} : (options ?? {})) as Record<string, unknown>;
      const cb = (typeof options === "function" ? options : callback) as ((err: Error, html: string) => void) | undefined;
      // A page's own refusal of what was asked on it (the search page's, `keepCaseBar`) keeps the bar: the words are searched from the
      // frame there. The person page's Bring form keeps its whole frame on a refusal (020: a failed form keeps the page it was on; its
      // render comes only after the person read, so the reader can see the case). Every other answer of 400 or more has none.
      const kept = opts["keepCaseBar"] === true && (req.path === SEARCH_PATH || keepsFrameOnRefusal(req.path));
      // An alert's page names the alert in its address and the case in the render's `frameCase` (`chosenCaseOf`, R109). The page's own
      // case wins over the address's (the P2 review): an alert of case A opened with `&case=B` names A, and Ask AI is A's.
      const asked = req.query as Record<string, unknown>;
      const frameCase = (res.locals as Record<string, unknown> | undefined)?.["frameCase"];
      const named = carriesTheCase(req.path) && typeof frameCase === "string" ? { ...asked, case: frameCase } : asked;
      const bar = view === "error" || (res.statusCode >= 400 && !kept) || !requestContext(req).signedIn ? undefined : caseBarFor(req.path, named);
      if (bar === undefined) {
        render(view, opts, cb);
        return;
      }
      const own = (opts["caseBar"] ?? {}) as { askHref?: unknown; about?: unknown };
      const askHref = typeof own.askHref === "string" && own.askHref !== "" ? own.askHref : bar.askHref;
      // A page that read the person's rights says whether About this case is theirs to open; else the bar's own reading stands.
      // Where it says nothing and no path rule vouches for it (Risk, the full History), the frame decides once it has read the rights
      // (`aboutFromFrame`, in `places.ts`'s render, which reads them after this wrapper hands over): marked pending here.
      const about = "about" in own
        ? { aboutOffered: own.about === true, ...(own.about === true ? {} : { aboutSays: aboutSaid(own.about) }) }
        : showsAbout(req.path, named) ? {} : { aboutPending: true };
      // The Ask panel is open on this page where the live graph's view carries its read (`liveGraph.ts`, `&ask=open`): the panel then says
      // the sentence the Ask link is described by, and the frame does not say it again (the owner's answer of 12:21, point 2).
      const shown = opts["view"] as { kind?: unknown; ask?: unknown } | undefined;
      const askPanelOpen = shown?.kind === "live" && shown.ask !== undefined && shown.ask !== null;
      // FE2, P3 (R225): the case's own navigation, one row of tabs and Case, on the same pages as the bar, drawn by the frame.
      const served = (req.app?.locals["pagePaths"] as ReadonlySet<string> | undefined) ?? new Set<string>();
      // Pattern 3 (uxf 004): the case's pages outside /cases that belong to Analyse networks, Reports and Connection strength, carry the case's
      // navigation too, so a person keeps their place in the case. Rules and alerts' pages (alerts, rules, watches) are another place's: the bar alone.
      const inCases = req.path === "/cases" || req.path.startsWith("/cases/") || req.path === "/reports" || req.path.startsWith("/reports/") || req.path === "/connection-strength";
      const query = (req.query ?? {}) as Record<string, unknown>;
      const tabs = !inCases ? undefined : withCaseHere(caseTabsFor(req.path, bar.caseId, served, datesOf(query), query), opts["caseHere"]);
      // FE1 (the owner's ruling (b) of 6 December 2026): on a view's own page (its render says `caseHeading`) whose tab is current, the
      // case's name is the page's one h1 and the page's own name an h2; every other case page keeps its own h1. The title is the page's.
      const caseHeading = tabs !== undefined && opts["caseHeading"] === true && tabs.views.some((v) => v.current);
      render(view, { ...opts, caseBar: { ...bar, askHref, askPanelOpen, tabs, caseHeading, ...about } }, cb);
    }) as typeof res.render;
    next();
  };
}
