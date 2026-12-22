/**
 * The case bar (0.7.5 batch 8, R50 B) is the frame's, as the sign-out form is: since group 4 (FRAME_SKETCH_v3, layer 5) it is the case's
 * half of the frame's context bar (`views/context-bar.njk`, `views/case-bar.njk`, drawn from `server/caseBar.ts`), which every page draws
 * between the phase banner and the main landmark: "Where you are", and Search (inside a case, the case's search and "Ask AI about this
 * case"). A page family's own checks of its structure, its forms and its stops are about the page's own content, so they take the whole
 * context bar out first, as they allow the sign-out form; the bar's own tests are `test/batch8/case-bar.test.ts` and
 * `test/kit/frame-layers.test.ts`.
 */
/** Where the context bar starts; it ends at the `</div>` that closes it. */
const BAR_START = /<div class="app-context-bar"[^>]*>/;

/** The bar's Ask link's description, which the frame says at the start of the main landmark where no Ask panel says it (the owner's
 * answer of 5 December 2026, 12:21, point 2): the bar's, not the page's. */
const ASK_SAID = /<p class="app-ask-said govuk-visually-hidden" id="ask-ai-said">[^<]*<\/p>\s*/;

/** Where the case's own navigation starts (FE2: the frame's, at the top of a case page's main landmark); it ends at its closing `</div>`. */
const CASE_HEADER_START = /<div class="app-case-header"[^>]*>/;
/** The band the case's navigation stands in since the last UX round (item 6): the frame's too, taken out whole. */
const CASE_BAND_START = /<div class="app-case-band"[^>]*>/;

/** `html` without the `<div>` that `start` opens, closed at the same depth; `html` itself when there is none. */
function withoutDiv(html: string, start: RegExp): string {
  const found = start.exec(html);
  if (found === null) return html;
  const tags = /<\/?div\b[^>]*>/g;
  tags.lastIndex = found.index;
  let depth = 0;
  for (let tag = tags.exec(html); tag !== null; tag = tags.exec(html)) {
    depth += tag[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return html.slice(0, found.index) + html.slice(tags.lastIndex).replace(/^\s*/, "");
  }
  return html;
}

/** The page as served, without the frame's context bar (and so without the case bar inside it), the bar's Ask description, and the case's
 * own navigation (FE2): each the frame's, not the page's. */
export function withoutCaseBar(served: string): string {
  return withoutDiv(withoutDiv(withoutDiv(served.replace(ASK_SAID, "").replace(NAV_SEARCH, ""), BAR_START), CASE_BAND_START), CASE_HEADER_START).replace(ZOOM_TOOLS, "");
}

/** The shared zoom and full-screen control on the board's picture and the report canvas (ADR-155 decision 6): drawn hidden by the server and
 * shown by a script (`modules/canvas-zoom-steps.ts`), so with no script it is not on the page. A read-only page's "no control" checks are of
 * what a reader without a script is offered; `scripts-off/canvas-zoom-pages.spec.ts` (CZ6) proves that none of it is. */
export const ZOOM_TOOLS = /<div class="canvas-region__tools" hidden>[\s\S]*?<\/div><\/div>/g;

/** The frame's Search (`views/frame-search.njk`), in the row under the navigation since UX foundations 3.0.0 (v9; adviser 045 item 2), the
 * frame's as the context bar is. (`withoutCaseBar` takes the whole row out, so it goes with it; this is kept for a page served before.) */
const NAV_SEARCH = /<form class="app-search-ask__search" data-frame-search[\s\S]*?<\/form>\s*/;

/** The context bar's first stop on a case's page: "Where you are"'s parent crumb, the place, a link to its first page (FRAME_SKETCH_v3). */
export const CRUMB_STOP = "a: Analyse networks";
/**
 * The service navigation row's Search stops: none since UX foundations 3.0.0. The frozen v9 prototype draws the Search in the row under
 * the navigation (adviser hand-off 045 item 2, settling seat 1's S.8a question), so the walks that spread these between the places and
 * Your account now spread nothing there, and meet the Search in the row's stops below (`CASE_BAR_STOPS*`, `FRAME_SEARCH_STOPS*`). Until
 * 3.0.0 they were FE1's (R96) and R223's plain Search link, the box and its button.
 */
export const NAV_SEARCH_STOPS: string[] = [];
/** The same, as the cases pages' walk says a field (its id, then its label). */
export const NAV_SEARCH_STOPS_BY_ID: string[] = [];
/** The same, as the cases pages' step-by-step walk names a field (by its label). */
export const NAV_SEARCH_STOPS_BY_LABEL: string[] = [];
/** The same, as the document pages' walk past their controls says a field (its id alone). */
export const NAV_SEARCH_STOPS_BY_ID_ONLY: string[] = [];

/** The row's Search outside a case (the search of your cases), as a walk that names a field by its aria-label or text (so empty) says it:
 * after "Where you are" (and its crumb's link, where it has one), before the page's own stops. */
export const FRAME_SEARCH_STOPS = ["input: ", "button: Search"];
/** The same, as a walk that names a field by its label. */
export const FRAME_SEARCH_STOPS_BY_LABEL = ["input: Search your cases", "button: Search"];
/** The row's Search inside a case (the case's search), by each walk's way of saying a field. */
const CASE_SEARCH = ["input: ", "button: Search"];
const CASE_SEARCH_BY_ID = ["input#case-bar-q: Search this case", "button: Search"];
const CASE_SEARCH_BY_LABEL = ["input: Search this case", "button: Search"];
const CASE_SEARCH_BY_ID_ONLY = ["input#case-bar-q", "button: Search"];
/** Ask AI alone: the Ask safeguards guide left the row (adviser hand-off 051 item 4: v9's row has none; the Ask page's composer links
 * "How Ask AI is kept safe" to the guide, `ask-page.test.ts` P2). */
const ASK_STOPS = ["a: AI Ask AI about this case"];
/**
 * The context bar's tab stops on a case's page, after the frame's "Sign out" and before the page's own, in the frozen v9 prototype's order
 * (UX foundations 3.0.0): the crumb's place link, About this case (R54), the row's Search (the case's: its box, then Search), then Ask
 * (its text: the AI mark, then its words). No Ask safeguards guide (0.7.6 F4 drew it here; adviser 051 item 4 took it out of the row).
 */
export const CASE_BAR_STOPS = [CRUMB_STOP, "a: About this case", ...CASE_SEARCH, ...ASK_STOPS];
/** The same, for the walks that say the frame's search by its id. */
export const CASE_BAR_STOPS_BY_ID = [CRUMB_STOP, "a: About this case", ...CASE_SEARCH_BY_ID, ...ASK_STOPS];
/** The same, for the walks that say the frame's search by its label. */
export const CASE_BAR_STOPS_BY_LABEL = [CRUMB_STOP, "a: About this case", ...CASE_SEARCH_BY_LABEL, ...ASK_STOPS];
/** The same, for the walks that say the frame's search by its id alone. */
export const CASE_BAR_STOPS_BY_ID_ONLY = [CRUMB_STOP, "a: About this case", ...CASE_SEARCH_BY_ID_ONLY, ...ASK_STOPS];
/** On the search page the row's box is the search (the page has no words box of its own, and holds the words searched): the crumb, the box,
 * Search, then the bar's Ask. The search page is answered on the case's level alone before its words, so its bar offers no About this case
 * (the R54 review's M1, `server/caseBar.ts` `holderOnly`). Its walk names a field by its label. */
export const SEARCH_PAGE_BAR_STOPS = [CRUMB_STOP, ...CASE_SEARCH_BY_LABEL, ...ASK_STOPS];
/** The bar on a page the Conduit answers on the case's level alone, which reads no rights: no About this case (the R54 review's M1). */
export const CASE_BAR_STOPS_LEVEL_ALONE = [CRUMB_STOP, ...CASE_SEARCH, "a: AI Ask AI about this case"];
/** The same, for the walks that say the frame's search by its id alone. */
export const CASE_BAR_STOPS_BY_ID_ONLY_LEVEL_ALONE = [CRUMB_STOP, ...CASE_SEARCH_BY_ID_ONLY, "a: AI Ask AI about this case"];

/**
 * The case's own navigation's stops (FE2; P3, R225: one row, the frame's, at the top of a case page's main landmark, after the case bar's):
 * the views' tabs but the page's own (`current`, said and not linked), then Reports and Dossiers as tabs where the reader's rights open them
 * (Reports read_reports, Dossiers investigate: R54, R100), then Case's summary, closed (its pages are not stops until it is opened). Case
 * is drawn while it holds a page the reader may open: Site plans asks no right, so always where the sites' page is served.
 */
export function caseNavStops(current: "Graph" | "Map" | "Timeline" | "Field intelligence" | null, rights: { investigate?: boolean; reports?: boolean; analyse?: boolean; submitted?: boolean } = {}): string[] {
  // `analyse` is kept for the callers' shapes: Analyse left the row for the graph toolbar's Tools (P3).
  const { investigate = true, reports = false } = rights;
  return [
    ...["Graph", "Map", "Timeline", "Field intelligence"].filter((v) => v !== current).map((v) => `a: ${v}`),
    // C3: the case's Submitted data tab, after the views, offered with `investigate` as its list route asks; a fixture whose reader
    // holds it and whose tree serves the page passes `submitted: true`.
    ...(rights.submitted === true ? ["a: Submitted data"] : []),
    ...(reports ? ["a: Reports"] : []),
    ...(investigate ? ["a: Dossiers"] : []),
    // Every page of the Case menu asks investigate (`server/caseTabs.ts` CASE_PAGES; the sites list too, R54), so a reader without it has no Case.
    ...(investigate ? ["summary: Case"] : []),
  ];
}
