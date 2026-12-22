/**
 * The frame's column, picked once per page by its type (adviser hand-off 054 item 1, D-215; the frozen v9 prototype measured at 1440).
 * v9 centres a page's body in one fixed column, its h1 and intro running the column's width:
 *
 * - **narrow**, 840px: New case (v9 `newcase`);
 * - **standard**, 1040px: Home, Your cases, Needs you, Account, Help and its guides, Admin and every Admin section, Case settings, Case
 *   history, a person's page (v9 `person`'s `.wrap`), the statements, the signed-out pages and the 404 page;
 * - **wide**, 1260px: a case's pages that are not a canvas: search results, dossiers and a dossier, documents and a document, Reports
 *   and its tabs, submitted data, Ask (v9 `ask`: h1 left 90), Find paths, Find connections, the query builder, provenance;
 * - **full**, the window less the frame's gutters: the canvases (graph, map, timeline, sketches, site plans, the report canvas, a saved
 *   view) and the pages with a menu at the page's edge (Load data, Rules and alerts).
 *
 * Below a column's width the body takes the window less the frame's gutters (`plain.css`, `.app-col`). The frame
 * (`packages/themes/govuk/frame.njk`) reads `frameColumn`, which `frameColumnLocals` sets on a page's own render (never a refusal); a page's own `frameWidth:
 * "full"` (a canvas's template) still asks for the window's width. Every page of the layout tracker's list is typed here
 * (`test/kit/frame-columns.test.ts` FC1), so a page added to the tracker fails until it is.
 */
import type { RequestHandler } from "express";

export type FrameColumn = "narrow" | "standard" | "wide" | "full";

/** Paths (and everything under them) drawn the window's width: the canvases, and the places whose menu stands at the page's edge. */
const FULL: readonly string[] = [
  "/studio",
  "/alert-queue",
  "/alerts",
  "/rules",
  "/watches",
  "/cases/graph",
  "/cases/map",
  "/cases/timeline",
  "/cases/boards",
  "/cases/sites",
  "/cases/views",
  "/reports/canvas",
];

/** A page of a case's that is no canvas and no section of the Case menu: v9's 1260px column. */
const WIDE: readonly string[] = [
  "/cases/search",
  "/cases/ask",
  "/cases/dossiers",
  "/cases/dossier",
  "/cases/documents",
  "/cases/document",
  "/cases/submitted",
  "/cases/paths",
  "/cases/connections",
  "/cases/patterns",
  "/cases/provenance",
  "/cases/map/provenance",
  "/cases/assessment",
  "/cases/ownership",
  "/cases/risk",
  "/reports",
  "/connection-strength",
];

const under = (path: string, prefix: string): boolean => path === prefix || path.startsWith(`${prefix}/`);

/** The column for a page at `path` with `query`. The longest matching prefix decides (the map's provenance is wide, the map full). */
export function columnFor(path: string, query: Record<string, unknown>): FrameColumn {
  if (path === "/cases" && query["new"] !== undefined && query["case"] === undefined) return "narrow";
  // Hand-off 088 item 3 (v9 `reports.html`): the Reports tab, the case's list of reports, is a Reports tab like the others; a report
  // itself, read or changed, is the canvas.
  if (path === "/reports/canvas" && query["report"] === undefined) return "wide";
  const wide = WIDE.filter((p) => under(path, p)).reduce((a, p) => Math.max(a, p.length), -1);
  const full = FULL.filter((p) => under(path, p)).reduce((a, p) => Math.max(a, p.length), -1);
  if (wide < 0 && full < 0) return "standard";
  return wide > full ? "wide" : "full";
}

/**
 * Sets the frame's column on a page's render by the page's type. The error view and any 404 keep the standard column, the unknown path's
 * page's own: a refusal answered as a path nothing serves stays that page byte for byte for every reader (AP5's rule, as `places.ts`). A
 * page's own view answered with another status (a read that failed, "You cannot make cases") keeps its type's column.
 */
export function frameColumnLocals(): RequestHandler {
  return (req, res, next) => {
    const render = res.render.bind(res);
    res.render = ((view: string, options?: object | ((err: Error, html: string) => void), callback?: (err: Error, html: string) => void) => {
      const own = view !== "error" && res.statusCode !== 404;
      res.locals["frameColumn"] = own ? columnFor(req.path, req.query as Record<string, unknown>) : "standard";
      if (typeof options === "function") render(view, options);
      else render(view, options as object, callback);
    }) as typeof res.render;
    next();
  };
}
