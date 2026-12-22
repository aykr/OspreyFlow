/**
 * Every canvas wears the shared frame and mounts the shared camera (0.7.6 item 5.25; ADR-155 decision 6, and its "Tests that would fail":
 * "a check that every canvas uses the shared toolbar, zoom, legend and side-column components"; UX01's `modules/canvas-camera.ts`). Read from
 * the templates and the page modules, so it needs no browser:
 *
 *  - each canvas decision 1 lists (and the Domain model's diagram, Amendment 1), and each canvas 5.25 brought in (the saved view, Studio
 *    Verify's graph, the pipeline's Preview graph and Map step's template, the site plans' maps, the rule's area map, the Timeline page's
 *    chart, and 0.7.6 WM-1b's System map explorer), has a template that draws `canvasFrame` and a module that mounts `canvas-camera`'s `mountCanvasCamera`, directly or through the
 *    module it imports (`svg-zoom.ts`, `canvas-zoom-steps.ts`, `graph/sigma-camera.ts`, `map/map-camera.ts`);
 *  - no canvas is missed: every page module that draws with a drawing library (`mountGraph`, `mountMap`, MapLibre's or Sigma's own
 *    constructor), and every template that loads one, is on the list below;
 *  - no page draws zoom buttons of its own: `data-action="zoom-in"`, `zoom-out` or `fit` belong to the frame's row (`ui/canvasZoom.njk`).
 *    `pattern-guards.test.ts` PG4 holds the row's class; this holds its buttons, which the saved view and Verify drew as text buttons.
 *
 * The timeline dock is not on the list: it is a dock of the live graph and the case map, inside their frame, and their full screen takes it
 * with them (decision 6: "the canvas and its own tools (toolbar, legend, selection bar, docks)").
 *
 * Which test fails if it is broken (rule 12):
 *  - a canvas drawn without the frame (no zoom row, no full screen)                         -> CF1
 *  - a canvas whose module skips the shared camera (no wheel rule, no keys, a refitting full screen) -> CF1
 *  - a new canvas page or module left off the list                                          -> CF2
 *  - a page drawing its own zoom buttons                                                    -> CF3
 * CF4 shows each red on planted files taken from the real ones (rule 15: the shape the scan really meets).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Every template and module of the pages, by its path from `apps/pages` (forward slashes). */
function filesUnder(dir: string, ends: readonly string[]): [string, string][] {
  const out: [string, string][] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...filesUnder(path, ends));
    else if (ends.some((end) => name.endsWith(end))) out.push([relative(PAGES, path).split("\\").join("/"), readFileSync(path, "utf8")]);
  }
  return out;
}
const TREE: ReadonlyMap<string, string> = new Map([
  ...filesUnder(join(PAGES, "views"), [".njk"]),
  ...filesUnder(join(PAGES, "tree-govuk"), [".njk"]),
  ...filesUnder(join(PAGES, "modules"), [".ts"]),
]);

interface Canvas {
  name: string;
  /** The templates that load the canvas's module. */
  pages: string[];
  /** The template that draws the canvas's frame (the page itself, or a part it includes). */
  frame: string;
  /** The modules that draw the canvas. */
  modules: string[];
}

/** ADR-155 decision 1's canvases, Amendment 1's diagram, and 5.25's. */
export const CANVASES: readonly Canvas[] = [
  { name: "the live graph", pages: ["tree-govuk/live-graph.njk"], frame: "tree-govuk/live-graph.njk", modules: ["modules/graph/live-graph.page.ts"] },
  { name: "the case map", pages: ["views/case-map.njk"], frame: "views/case-map.njk", modules: ["modules/map/case-map.page.ts"] },
  { name: "a site plan's map", pages: ["views/site-plans.njk"], frame: "views/site-plans.njk", modules: ["modules/map/site-plan.page.ts"] },
  { name: "Add a site's pinning and check maps", pages: ["views/maps-sites.njk"], frame: "views/maps-sites.njk", modules: ["modules/map/site-plan.page.ts"] },
  { name: "the Timeline page's chart and swimlanes", pages: ["views/timeline.njk"], frame: "views/timeline.njk", modules: ["modules/timeline.ts"] },
  { name: "the drawing board", pages: ["views/boards.njk"], frame: "views/board-picture.njk", modules: ["modules/board-zoom.ts"] },
  { name: "the report canvas", pages: ["views/report-canvas.njk"], frame: "views/report-canvas.njk", modules: ["modules/report-zoom.ts"] },
  { name: "the dataset map", pages: ["tree-govuk/studio/dataset-map.njk"], frame: "tree-govuk/studio/dataset-map-drawing.njk", modules: ["modules/dataset-map.ts"] },
  { name: "the pipeline editor", pages: ["views/studio/pipeline-canvas-module.njk"], frame: "views/studio/pipeline-canvas.njk", modules: ["modules/svg-zoom.ts"] },
  { name: "the Domain model's diagram", pages: ["tree-govuk/studio/model.njk"], frame: "views/studio/model-diagram.njk", modules: ["modules/svg-zoom.ts"] },
  { name: "a saved view", pages: ["tree-govuk/saved-view.njk"], frame: "tree-govuk/saved-view.njk", modules: ["modules/graph/saved-view.page.ts"] },
  { name: "Studio Verify's graph", pages: ["tree-govuk/studio/verify.njk"], frame: "tree-govuk/studio/verify.njk", modules: ["modules/graph/studio-verify.page.ts"] },
  { name: "the pipeline's Preview graph", pages: ["views/studio/pipeline-canvas-module.njk"], frame: "tree-govuk/studio/pipeline-drawer.njk", modules: ["modules/graph/preview-graph.page.ts"] },
  { name: "the Map step's template graph", pages: ["views/studio/pipeline-canvas-module.njk"], frame: "tree-govuk/studio/map-step.njk", modules: ["modules/graph/map-template.page.ts"] },
  { name: "a rule's area map", pages: ["views/rule-draft.njk"], frame: "views/rule-draft.njk", modules: ["modules/map/rule-area.page.ts"] },
  // 0.7.6 WM-1b (D-197): Admin > System map's explorer, a Sankey or a matrix drawn with d3, in the frame, on the shared scroll-box camera.
  { name: "the System map's explorer", pages: ["views/admin/system-map.njk"], frame: "views/admin/system-map.njk", modules: ["modules/system-map/system-map.page.ts"] },
];

/** A module's own imports within `modules/`, by path. */
function importsOf(path: string, text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/from\s+"(\.{1,2}\/[^"]+)\.js"/g)) found.push(posix.normalize(posix.join(posix.dirname(path), `${m[1] as string}.ts`)));
  return found;
}

/** Whether `path` mounts the shared camera itself, or through a module it imports (any depth). */
function mountsCamera(files: ReadonlyMap<string, string>, path: string, seen = new Set<string>()): boolean {
  if (seen.has(path)) return false;
  seen.add(path);
  const text = files.get(path);
  if (text === undefined) return false;
  if (path !== "modules/canvas-camera.ts" && /\bmountCanvasCamera\(/.test(text) && importsOf(path, text).includes("modules/canvas-camera.ts")) return true;
  return importsOf(path, text).some((next) => mountsCamera(files, next, seen));
}

const ENGINE = /\bmountGraph\(|\bmountMap\(|new MapLibreMap\(|new Sigma\(/;
/** A page module of a drawing folder (`modules/<folder>/<page>.page.ts`), which the build makes a page entry. */
const isPageEntry = (path: string): boolean => /^modules\/[^/]+\/[^/]+\.page\.ts$/.test(path);
/** The zoom row's own buttons, drawn by hand. */
const OWN_BUTTONS = /data-action="(zoom-in|zoom-out|fit)"/g;

/** What is wrong, by canvas and by file: empty when every canvas wears the frame and mounts the camera, and nothing is missed. */
export function canvasFindings(files: ReadonlyMap<string, string>, canvases: readonly Canvas[] = CANVASES): string[] {
  const found: string[] = [];
  for (const c of canvases) {
    const frame = files.get(c.frame);
    if (frame === undefined) found.push(`${c.name}: ${c.frame} is gone`);
    else if (!/\{\{-?\s*canvasFrame\(/.test(frame)) found.push(`${c.name}: ${c.frame} does not draw canvasFrame`);
    for (const page of c.pages) if (!files.has(page)) found.push(`${c.name}: ${page} is gone`);
    for (const m of c.modules) {
      if (!files.has(m)) found.push(`${c.name}: ${m} is gone`);
      else if (!mountsCamera(files, m)) found.push(`${c.name}: ${m} does not mount canvas-camera`);
      const loader = m.replace(/^modules\//, "");
      if (!c.pages.some((page) => (files.get(page) ?? "").includes(`assetIfBuilt('modules/${loader}')`))) found.push(`${c.name}: none of ${c.pages.join(", ")} loads ${m}`);
    }
  }
  // CF2: nothing missed.
  const listedModules = new Set(canvases.flatMap((c) => c.modules));
  const listedPages = new Set(canvases.flatMap((c) => c.pages));
  const canvasModules = new Set<string>();
  for (const [path, text] of files) {
    if (!path.startsWith("modules/")) continue;
    if ((isPageEntry(path) && ENGINE.test(text)) || (path !== "modules/canvas-camera.ts" && mountsCamera(files, path))) canvasModules.add(path);
  }
  for (const path of canvasModules) {
    // A helper a canvas module mounts the camera through is not a page entry of its own (it is never loaded by a page).
    const loaded = [...files].some(([page, text]) => page.endsWith(".njk") && text.includes(`assetIfBuilt('${path}')`));
    if (loaded && !listedModules.has(path)) found.push(`${path} draws a canvas and is not on the list`);
  }
  for (const [page, text] of files) {
    if (!page.endsWith(".njk")) continue;
    for (const m of text.matchAll(/assetIfBuilt\('(modules\/[^']+)'\)/g)) {
      if (canvasModules.has(m[1] as string) && !listedPages.has(page)) found.push(`${page} loads the canvas module ${m[1] as string} and is not on the list`);
    }
    // CF3: the row's buttons are the frame's.
    const own = [...text.matchAll(OWN_BUTTONS)].map((m) => m[1] as string);
    if (own.length > 0) found.push(`${page} draws its own zoom buttons (${own.join(", ")})`);
  }
  return found;
}

describe("every canvas wears the shared frame and mounts the shared camera (ADR-155 decision 6)", () => {
  it("CF1: each canvas on the list draws canvasFrame and its module mounts canvas-camera", () => {
    expect(canvasFindings(TREE).filter((f) => !/not on the list|its own zoom buttons/.test(f))).toEqual([]);
  });

  it("CF2: every page module that draws with a drawing library, and every template that loads one, is on the list", () => {
    expect(canvasFindings(TREE).filter((f) => /not on the list/.test(f))).toEqual([]);
  });

  it("CF3: no page draws zoom buttons of its own: they are the frame's row", () => {
    expect(canvasFindings(TREE).filter((f) => /its own zoom buttons/.test(f))).toEqual([]);
  });

  it("CF4: each is shown red on planted files taken from the real ones", () => {
    const planted = (changes: Record<string, (text: string) => string>): Map<string, string> => {
      const files = new Map(TREE);
      for (const [path, change] of Object.entries(changes)) files.set(path, change(files.get(path) ?? ""));
      return files;
    };
    // A canvas that draws its own zoom buttons: the saved view's row as it was before 5.25, in place of the frame.
    const ownButtons = planted({
      "tree-govuk/saved-view.njk": (t) =>
        t.replace(/\{\{\s*canvasFrame\([^}]*\}\)\s*\}\}/, '<div class="saved-view__zoom" role="group" aria-label="Zoom">\n<button type="button" class="govuk-button govuk-button--secondary" data-action="zoom-in">{{ words.zoomIn }}</button>\n<button type="button" class="govuk-button govuk-button--secondary" data-action="zoom-out">{{ words.zoomOut }}</button>\n<button type="button" class="govuk-button govuk-button--secondary" data-action="fit">{{ words.fit }}</button>\n</div>'),
    });
    expect(canvasFindings(ownButtons)).toEqual(["a saved view: tree-govuk/saved-view.njk does not draw canvasFrame", "tree-govuk/saved-view.njk draws its own zoom buttons (zoom-in, zoom-out, fit)"]);
    // A canvas that skips the camera: the Preview graph's module with the shared camera's import and mount taken out.
    const noCamera = planted({
      "modules/graph/preview-graph.page.ts": (t) => t.replace(/^import \{ mountSigmaCamera \}[^\n]*\n/m, "").replace(/mountSigmaCamera\(/g, "void ("),
    });
    expect(canvasFindings(noCamera)).toEqual(["the pipeline's Preview graph: modules/graph/preview-graph.page.ts does not mount canvas-camera"]);
    // A shared helper that stops mounting the camera takes every canvas through it red (the saved view, Verify, Preview, the Map step).
    const helperOff = planted({ "modules/graph/sigma-camera.ts": (t) => t.replace(/mountCanvasCamera\(/g, "void (") });
    expect(canvasFindings(helperOff).filter((f) => /does not mount/.test(f))).toHaveLength(4);
    // A new canvas page left off the list: a page that loads a drawing module no canvas names.
    const newPage = planted({ "views/new-canvas.njk": () => "{% block scripts %}{% set m = assetIfBuilt('modules/graph/saved-view.page.ts') %}{% endblock %}" });
    expect(canvasFindings(newPage)).toEqual(["views/new-canvas.njk loads the canvas module modules/graph/saved-view.page.ts and is not on the list"]);
    // A new drawing module left off the list, loaded by a page.
    const newModule = planted({
      "modules/graph/new-canvas.page.ts": () => 'import { mountGraph } from "./index.js";\nmountGraph(document.body, { nodes: [], edges: [] });\n',
      "views/new-canvas.njk": () => "{% set m = assetIfBuilt('modules/graph/new-canvas.page.ts') %}",
    });
    expect(canvasFindings(newModule)).toEqual(["modules/graph/new-canvas.page.ts draws a canvas and is not on the list", "views/new-canvas.njk loads the canvas module modules/graph/new-canvas.page.ts and is not on the list"]);
  });
});
