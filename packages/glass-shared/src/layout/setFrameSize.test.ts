// `setFrameSize` is the one CSSOM write of the server-rendered pages' panel frame (slice PL8b; ADR-152 decision 3: "a
// CSSOM write is allowed only through a named helper the pattern note lists"). Two things are held here:
//
//   what it writes          one custom property of three, in whole pixels, or nothing at all
//   that it alone writes    no other source file of this folder or of `apps/pages/modules/` writes an element's style, or a
//                           style rule, in any of the shapes below, but for the two other helpers `src/PATTERNS.md` lists,
//                           the graph pages' `setCanvasHeight` and the map pages' `setMapHeight`, each as written, once, in
//                           its two modules; and the note names each helper and its file
//
// Each shape is planted as the line a module would really write (rule 15).
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import * as shared from "../index";
import { findInlineStyle } from "./panelFrameStore";
import { FRAME_SIZE_PROPERTIES, setFrameSize } from "./setFrameSize";

const HERE = dirname(fileURLToPath(import.meta.url));
const MODULES = join(HERE, "..", "..", "..", "..", "apps", "pages", "modules");
const HELPER = "setFrameSize.ts";

function element() {
  const written: string[] = [];
  const values = new Map<string, string>();
  return {
    written,
    values,
    style: {
      setProperty(name: string, value: string) {
        written.push(`set ${name} ${value}`);
        values.set(name, value);
      },
      removeProperty(name: string) {
        written.push(`remove ${name}`);
        values.delete(name);
        return "";
      },
    },
  };
}

describe("setFrameSize", () => {
  it.each([
    ["side-width", "--panel-frame-side-width"],
    ["timeline-height", "--panel-frame-timeline-height"],
    ["panel-height", "--panel-frame-panel-height"],
  ] as const)("writes the %s as its own custom property, in whole pixels", (axis, property) => {
    const target = element();
    setFrameSize(target, axis, 371.6);
    expect(target.written).toEqual([`set ${property} 372px`]);
    expect(FRAME_SIZE_PROPERTIES[axis]).toBe(property);
  });

  it("takes the property away for no size, so the stylesheet's own default applies", () => {
    const target = element();
    setFrameSize(target, "panel-height", 120);
    setFrameSize(target, "panel-height", null);
    expect(target.values.size).toBe(0);
    expect(target.written.at(-1)).toBe("remove --panel-frame-panel-height");
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -1])("takes the property away rather than write %s", (px) => {
    const target = element();
    setFrameSize(target, "side-width", px);
    expect(target.written).toEqual(["remove --panel-frame-side-width"]);
  });

  it("is exported from the shared package, which is where a page's module takes it from", () => {
    expect(shared.setFrameSize).toBe(setFrameSize);
  });
});

// -------------------------------------------------------------------------------------------------- the only writer

/** Ways to write a style that `findInlineStyle` does not name: through a name taken from the element, or as a rule. */
const OTHER_SHAPES: readonly RegExp[] = [
  /\{[^}]*\bstyle\b[^}]*\}\s*=\s*[A-Za-z_$]/, // const { style } = element;
  /\battributeStyleMap\b/,
  /\b(insertRule|replaceSync|adoptedStyleSheets)\b/,
  /createElement\(\s*["'`]style["'`]/,
  /\.cssText\b/,
];

function styleWrites(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, " ").split("\n").map((line) => line.replace(/(^|\s)\/\/.*$/, ""));
  const other = code.flatMap((line, index) => (OTHER_SHAPES.some((shape) => shape.test(line)) ? [`${index + 1}: ${line.trim()}`] : []));
  return [...new Set([...findInlineStyle(source), ...other])];
}

const sources = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.(ts|tsx|mts|cts|js|mjs)$/.test(name) && !/\.(test|spec)\./.test(name))
    .map((name) => ({ name: join(folder, name), source: readFileSync(join(folder, name), "utf8") }));

/** The note's other writes: a graph page's canvas height and a map page's map height. Each is excused only as this exact text, once
 * in each of its modules (Verify's graph, slice IS5g2, the canvas's third since the ASM1 merge). */
const CANVAS_MODULES = ["live-graph.page.ts", "saved-view.page.ts", "studio-verify.page.ts"].map((name) => join(MODULES, "graph", name));
const CANVAS_HELPER = "function setCanvasHeight(element: HTMLElement, pixels: number): void {\n  element.style.height = `${pixels}px`;\n}\n";
// The site plan's map alone: the case map writes no style (its size and floor are the stylesheet's, `packages/design/caseMap.css`).
const MAP_MODULES = ["site-plan.page.ts"].map((name) => join(MODULES, "map", name));
const MAP_HELPER = "function setMapHeight(element: HTMLElement, pixels: number): void {\n  element.style.height = `${pixels}px`;\n}\n";
// The selection bar's height on the live graph alone (the owner's look at 17:08 on 6 December 2026, item 2, review S2).
const SELECTION_MODULES = ["live-graph.page.ts"].map((name) => join(MODULES, "graph", name));
const SELECTION_HELPER = 'function setSelectionHeight(element: HTMLElement, pixels: number): void {\n  element.style.setProperty("--selection-height", `${pixels}px`);\n}\n';
// Probe 2's four (hand-off 029): the full-screen canvas's top edge, the report canvas's block box and height, a live-graph region chip's place.
// Each is a computed value put in custom properties the stylesheet reads; the fixed styles (pointer-events, the overlays' position) are the stylesheet's own.
const FULL_TOP_MODULES = ["canvas-zoom.ts"].map((name) => join(MODULES, name));
const FULL_TOP_HELPER =
  'function setCanvasFullTop(root: HTMLElement, pixels: number | null): void {\n  if (pixels === null) root.style.removeProperty("--canvas-full-top");\n  else root.style.setProperty("--canvas-full-top", `${pixels}px`);\n}\n';
const REPORT_MODULES = ["report-canvas.ts"].map((name) => join(MODULES, name));
const REPORT_BOX_HELPER =
  'function setReportBlockBox(block: HTMLElement, box: { left: string; width: string; top: string; height: string }): void {\n  block.style.setProperty("--report-block-left", box.left);\n  block.style.setProperty("--report-block-width", box.width);\n  block.style.setProperty("--report-block-top", box.top);\n  block.style.setProperty("--report-block-height", box.height);\n}\n';
const REPORT_HEIGHT_HELPER = 'function setReportCanvasHeight(canvas: HTMLElement, height: string): void {\n  canvas.style.setProperty("--report-canvas-height", height);\n}\n';
const CHIP_MODULES = ["liveRegions.ts"].map((name) => join(MODULES, "graph", name));
const CHIP_HELPER =
  'function setRegionChipPlace(chip: HTMLElement, x: number, y: number): void {\n  chip.style.pointerEvents = "auto";\n  chip.style.setProperty("--region-chip-x", `${x}px`);\n  chip.style.setProperty("--region-chip-y", `${y}px`);\n}\n';
// Hand-off 030: the regions' two layers (the drawing and the chips' layer) cover the canvas and let the pointer through by one listed helper,
// as before 029; the stylesheet's own rule is scoped under `.govuk-template` and did not reach the live graph's layers on Linux (LF1b).
const LAYER_HELPER = 'function setRegionLayerBox(layer: Element): void {\n  (layer as HTMLElement | SVGElement).style.cssText = "position:absolute;inset:0;pointer-events:none";\n}\n';

// Hand-off 095: the dataset map's zoom (080), the table pattern's column widths (059) and the side panel's width (S.8), each in its one module.
// The system map's pointer over a box is an attribute of its drawing (`cursor`), not a write: none is listed for it.
const DATASET_MAP_MODULES = ["dataset-map.ts"].map((name) => join(MODULES, name));
const DATASET_MAP_HELPER =
  'function setDatasetMapZoom(cols: HTMLElement, scale: number, width: number | null): void {\n  cols.style.setProperty("zoom", String(scale));\n  if (width === null) cols.style.removeProperty("width");\n  else cols.style.setProperty("width", `${width}px`);\n}\n';
const COLUMN_MODULES = ["list-table-columns.ts"].map((name) => join(MODULES, name));
const COLUMN_HELPER =
  'function setColumnWidths(table: HTMLElement, heads: readonly HTMLElement[], widths: readonly number[] | null): void {\n  if (widths === null) {\n    for (const th of heads) th.style.removeProperty("width");\n    table.style.removeProperty("width");\n  } else {\n    heads.forEach((th, i) => th.style.setProperty("width", `${widths[i]}px`));\n    // As wide as its columns, each at least the width said: a column whose words cannot break never squeezes another below its own.\n    table.style.setProperty("width", "max-content");\n  }\n}\n';
const SIDE_PANEL_MODULES = ["resizable-side-panel.ts"].map((name) => join(MODULES, name));
const SIDE_PANEL_HELPER = 'function setSidePanelWidth(side: HTMLElement, pixels: number): void {\n  side.style.setProperty("--app-side-panel-width", `${pixels}px`);\n}\n';
// Hand-off 115: the trail player's height on the case map, for the scale bar lifted clear of it (the owner's R225/R231).
const TRAIL_MODULES = ["caseMapTrail.ts"].map((name) => join(MODULES, "map", name));
const TRAIL_HELPER = 'function setTrailPlayerHeight(element: HTMLElement, pixels: number): void {\n  element.style.setProperty("--case-map-player-height", `${pixels}px`);\n}\n';

const LISTED = [
  { modules: CANVAS_MODULES, helper: CANVAS_HELPER },
  { modules: MAP_MODULES, helper: MAP_HELPER },
  { modules: SELECTION_MODULES, helper: SELECTION_HELPER },
  { modules: TRAIL_MODULES, helper: TRAIL_HELPER },
  { modules: FULL_TOP_MODULES, helper: FULL_TOP_HELPER },
  { modules: REPORT_MODULES, helper: REPORT_BOX_HELPER },
  { modules: REPORT_MODULES, helper: REPORT_HEIGHT_HELPER },
  { modules: CHIP_MODULES, helper: CHIP_HELPER },
  { modules: CHIP_MODULES, helper: LAYER_HELPER },
  { modules: DATASET_MAP_MODULES, helper: DATASET_MAP_HELPER },
  { modules: COLUMN_MODULES, helper: COLUMN_HELPER },
  { modules: SIDE_PANEL_MODULES, helper: SIDE_PANEL_HELPER },
];

const unlisted = (file: { name: string; source: string }) =>
  styleWrites(LISTED.reduce((source, { modules, helper }) => (modules.includes(file.name) ? source.replace(helper, "") : source), file.source));

describe("the CSSOM writes the pattern note lists", () => {
  it("are setFrameSize.ts, the graph pages' setCanvasHeight and the map pages' setMapHeight, and no other source file of this folder or of the pages' modules writes", () => {
    const files = [...sources(HERE), ...sources(MODULES)];
    // The walk sees both folders: a walk that read nothing would find nothing.
    expect(files.map((file) => file.name)).toEqual(
      expect.arrayContaining([join(HERE, HELPER), join(HERE, "panelFrameAttach.ts"), join(MODULES, "panel-frame.ts")]),
    );
    const writers = files.filter((file) => unlisted(file).length > 0).map((file) => file.name);
    expect(writers).toEqual([join(HERE, HELPER)]);
    // The list is not stale: each module holds the helper it is excused for.
    for (const { modules, helper } of LISTED) for (const name of modules) expect(files.find((file) => file.name === name)?.source).toContain(helper);
  });

  it.each([
    ["a second write in a map module, outside the helper", "case-map.page.ts", (s: string) => `${s}\nexport const wide = (c: HTMLElement) => { c.style.width = "9px"; };\n`],
    ["the map helper writing more than the height", "site-plan.page.ts", (s: string) => s.replace("  element.style.height = `${pixels}px`;\n", "  element.style.height = `${pixels}px`;\n  element.style.width = `${pixels}px`;\n")],
    ["the map helper copied twice", "site-plan.page.ts", (s: string) => `${s}\n${MAP_HELPER}`],
    ["the graph pages' helper in a map module", "case-map.page.ts", (s: string) => `${s}\n${CANVAS_HELPER}`],
  ])("would name %s", (_name, module, plant) => {
    const name = join(MODULES, "map", module);
    const real = readFileSync(name, "utf8");
    expect(unlisted({ name, source: real })).toEqual([]);
    const source = plant(real);
    expect(source).not.toBe(real);
    expect(unlisted({ name, source }).length).toBeGreaterThan(0);
  });

  it("would name the map helper in a module the note does not list it for", () => {
    const name = join(MODULES, "panel-frame.ts");
    const real = readFileSync(name, "utf8");
    expect(unlisted({ name, source: real })).toEqual([]);
    expect(unlisted({ name, source: `${real}\n${MAP_HELPER}` }).length).toBeGreaterThan(0);
  });

  it.each([
    ["a second write in a graph module, outside the helper", "saved-view.page.ts", (s: string) => `${s}\nexport const wide = (c: HTMLElement) => { c.style.width = "9px"; };\n`],
    ["the helper writing more than the height", "live-graph.page.ts", (s: string) => s.replace("  element.style.height = `${pixels}px`;\n", "  element.style.height = `${pixels}px`;\n  element.style.width = `${pixels}px`;\n")],
    ["the helper copied twice", "live-graph.page.ts", (s: string) => `${s}\n${CANVAS_HELPER}`],
  ])("would name %s", (_name, module, plant) => {
    const name = join(MODULES, "graph", module);
    const real = readFileSync(name, "utf8");
    expect(unlisted({ name, source: real })).toEqual([]);
    const source = plant(real);
    expect(source).not.toBe(real);
    expect(unlisted({ name, source }).length).toBeGreaterThan(0);
  });

  it.each([
    ["the selection helper writing another property", (s: string) => s.replace('  element.style.setProperty("--selection-height", `${pixels}px`);\n', '  element.style.setProperty("--selection-height", `${pixels}px`);\n  element.style.setProperty("--panel-frame-side-width", `${pixels}px`);\n')],
    ["the selection helper copied twice", (s: string) => `${s}\n${SELECTION_HELPER}`],
    ["the bar's height written outside the helper, as it was before it", (s: string) => `${s}\nexport const tall = (c: HTMLElement) => { c.style.setProperty("--selection-height", "9px"); };\n`],
  ])("would name %s", (_name, plant) => {
    const name = join(MODULES, "graph", "live-graph.page.ts");
    const real = readFileSync(name, "utf8");
    expect(unlisted({ name, source: real })).toEqual([]);
    const source = plant(real);
    expect(source).not.toBe(real);
    expect(unlisted({ name, source }).length).toBeGreaterThan(0);
  });

  it("would name the selection helper in a graph module the note does not list it for", () => {
    const name = join(MODULES, "graph", "saved-view.page.ts");
    const real = readFileSync(name, "utf8");
    expect(unlisted({ name, source: real })).toEqual([]);
    expect(unlisted({ name, source: `${real}\n${SELECTION_HELPER}` }).length).toBeGreaterThan(0);
  });

  it("would name the canvas helper in a module the note does not list it for", () => {
    const name = join(MODULES, "panel-frame.ts");
    const real = readFileSync(name, "utf8");
    expect(unlisted({ name, source: real })).toEqual([]);
    expect(unlisted({ name, source: `${real}\n${CANVAS_HELPER}` }).length).toBeGreaterThan(0);
  });

  it.each([
    ["the full-screen top written outside its helper", join(MODULES, "canvas-zoom.ts"), (s: string) => `${s}\nexport const top = (r: HTMLElement) => { r.style.setProperty("--canvas-full-top", "9px"); };\n`],
    ["the full-screen helper writing more than the custom property", join(MODULES, "canvas-zoom.ts"), (s: string) => s.replace('  if (pixels === null) root.style.removeProperty("--canvas-full-top");\n', '  if (pixels === null) root.style.removeProperty("--canvas-full-top");\n  root.style.top = "0";\n')],
    ["the full-screen helper copied twice", join(MODULES, "canvas-zoom.ts"), (s: string) => `${s}\n${FULL_TOP_HELPER}`],
    ["a report block's box written outside its helper", join(MODULES, "report-canvas.ts"), (s: string) => `${s}\nexport const left = (b: HTMLElement) => { b.style.left = "9%"; };\n`],
    ["the report box helper writing a plain left as well", join(MODULES, "report-canvas.ts"), (s: string) => s.replace('  block.style.setProperty("--report-block-left", box.left);\n', '  block.style.setProperty("--report-block-left", box.left);\n  block.style.left = box.left;\n')],
    ["the report box helper copied twice", join(MODULES, "report-canvas.ts"), (s: string) => `${s}\n${REPORT_BOX_HELPER}`],
    ["the report canvas's height written outside its helper", join(MODULES, "report-canvas.ts"), (s: string) => `${s}\nexport const tall = (c: HTMLElement) => { c.style.height = "9px"; };\n`],
    ["the report height helper writing the plain height", join(MODULES, "report-canvas.ts"), (s: string) => s.replace('  canvas.style.setProperty("--report-canvas-height", height);\n', '  canvas.style.height = height;\n')],
    ["a region chip's place written outside its helper", join(MODULES, "graph", "liveRegions.ts"), (s: string) => `${s}\nexport const place = (c: HTMLElement) => { c.style.left = "9px"; };\n`],
    ["the chip helper writing the plain top as well", join(MODULES, "graph", "liveRegions.ts"), (s: string) => s.replace('  chip.style.setProperty("--region-chip-y", `${y}px`);\n', '  chip.style.setProperty("--region-chip-y", `${y}px`);\n  chip.style.top = `${y}px`;\n')],
    ["the chip helper copied twice", join(MODULES, "graph", "liveRegions.ts"), (s: string) => `${s}\n${CHIP_HELPER}`],
    ["the layer helper writing more than the layer box", join(MODULES, "graph", "liveRegions.ts"), (s: string) => s.replace('pointer-events:none";\n}\n', 'pointer-events:none";\n  (layer as HTMLElement).style.zIndex = "5";\n}\n')],
    ["the layer helper copied twice", join(MODULES, "graph", "liveRegions.ts"), (s: string) => `${s}\n${LAYER_HELPER}`],
    ["the chip helper writing the pointer by cssText as well", join(MODULES, "graph", "liveRegions.ts"), (s: string) => s.replace('  chip.style.pointerEvents = "auto";\n', '  chip.style.pointerEvents = "auto";\n  chip.style.cssText = "margin:0";\n')],
    ["a chip given the pointer by style outside its helper", join(MODULES, "graph", "liveRegions.ts"), (s: string) => `${s}\nexport const grab = (c: HTMLElement) => { c.style.pointerEvents = "auto"; };\n`],
    ["an overlay given its position by cssText outside the layer helper", join(MODULES, "graph", "liveRegions.ts"), (s: string) => `${s}\nexport const lay = (c: HTMLElement) => { c.style.cssText = "position:absolute;inset:0;pointer-events:none"; };\n`],
    ["the pipeline canvas's pending line given no pointer by style again, as before", join(MODULES, "pipeline-canvas.ts"), (s: string) => `${s}\nexport const none = (p: SVGElement) => { p.style.pointerEvents = "none"; };\n`],
    ["the dataset map's zoom written outside its helper, as before it", join(MODULES, "dataset-map.ts"), (s: string) => s.replace("    setDatasetMapZoom(cols, percent / 100, percent === 100 ? null : natural.width);\n", '    cols.style.setProperty("zoom", String(percent / 100));\n')],
    ["the dataset map's helper writing more than the zoom and the width", join(MODULES, "dataset-map.ts"), (s: string) => s.replace('  cols.style.setProperty("zoom", String(scale));\n', '  cols.style.setProperty("zoom", String(scale));\n  cols.style.height = "9px";\n')],
    ["the dataset map's helper copied twice", join(MODULES, "dataset-map.ts"), (s: string) => `${s}\n${DATASET_MAP_HELPER}`],
    ["a column's width written outside its helper, as before it", join(MODULES, "list-table-columns.ts"), (s: string) => s.replace("    setColumnWidths(table, heads, widths);\n", '    for (const th of heads) th.style.removeProperty("width");\n')],
    ["the column helper writing more than the widths", join(MODULES, "list-table-columns.ts"), (s: string) => s.replace('    table.style.setProperty("width", "max-content");\n', '    table.style.setProperty("width", "max-content");\n    table.style.tableLayout = "fixed";\n')],
    ["the column helper copied twice", join(MODULES, "list-table-columns.ts"), (s: string) => `${s}\n${COLUMN_HELPER}`],
    ["the side panel's width written outside its helper, as before it", join(MODULES, "resizable-side-panel.ts"), (s: string) => s.replace("    setSidePanelWidth(side, width);\n", '    side.style.setProperty("--app-side-panel-width", `${width}px`);\n')],
    ["the side panel helper writing a plain width as well", join(MODULES, "resizable-side-panel.ts"), (s: string) => s.replace('  side.style.setProperty("--app-side-panel-width", `${pixels}px`);\n', '  side.style.setProperty("--app-side-panel-width", `${pixels}px`);\n  side.style.width = `${pixels}px`;\n')],
    ["the side panel helper copied twice", join(MODULES, "resizable-side-panel.ts"), (s: string) => `${s}\n${SIDE_PANEL_HELPER}`],
    ["a system map box given its cursor by style again, as before", join(MODULES, "system-map", "explorer.ts"), (s: string) => s.replace('    .attr("cursor", o.onChoose ? "pointer" : null)\n', '    .style("cursor", o.onChoose ? "pointer" : null)\n')],
  ])("would name %s", (_name, name, plant) => {
    const real = readFileSync(name, "utf8");
    expect(unlisted({ name, source: real })).toEqual([]);
    const source = plant(real);
    expect(source).not.toBe(real);
    expect(unlisted({ name, source }).length).toBeGreaterThan(0);
  });

  it.each([
    ["the dataset map's", DATASET_MAP_HELPER],
    ["the column", COLUMN_HELPER],
    ["the side panel's", SIDE_PANEL_HELPER],
  ])("would name %s helper in a module the note does not list it for", (_name, helper) => {
    const name = join(MODULES, "panel-frame.ts");
    const real = readFileSync(name, "utf8");
    expect(unlisted({ name, source: real })).toEqual([]);
    expect(unlisted({ name, source: `${real}\n${helper}` }).length).toBeGreaterThan(0);
  });

  it("would name the full-screen helper in a module the note does not list it for", () => {
    const name = join(MODULES, "panel-frame.ts");
    const real = readFileSync(name, "utf8");
    expect(unlisted({ name, source: real })).toEqual([]);
    expect(unlisted({ name, source: `${real}\n${FULL_TOP_HELPER}` }).length).toBeGreaterThan(0);
  });

  it.each([
    ["a module setting a width", "  side.style.width = `${px}px`;"],
    ["a module setting a custom property itself", '  side.style.setProperty("--panel-frame-side-width", "340px");'],
    ["a module hiding by style", '  control.style.display = "none";'],
    ["a style attribute", '  control.setAttribute("style", "display: none");'],
    ["a name taken from the element", "  const { style } = side;"],
    ["a typed style map", '  side.attributeStyleMap.set("width", CSS.px(340));'],
    ["a rule added to a sheet", "  sheet.insertRule(`.panel { width: ${px}px }`);"],
    ["a sheet made in script", '  const sheet = document.createElement("style");'],
  ])("would name %s", (_name, line) => {
    const real = readFileSync(join(MODULES, "panel-frame.ts"), "utf8");
    expect(styleWrites(`${real}\nexport function planted(side: any, control: any, sheet: any, px: number) {\n${line}\n}\n`).length).toBeGreaterThan(0);
  });

  it("are listed in the pattern note, each with its file", () => {
    const note = readFileSync(join(HERE, "..", "PATTERNS.md"), "utf8");
    expect(note).toContain("`setFrameSize(element, axis, px)`");
    expect(note).toContain("`layout/setFrameSize.ts`");
    expect(note).toContain("`setCanvasHeight(element, pixels)`");
    for (const module of ["live-graph", "saved-view", "studio-verify"]) expect(note).toContain(`\`apps/pages/modules/graph/${module}.page.ts\``);
    expect(note).toContain("`setMapHeight(element, pixels)`");
    expect(note).toContain("`setSelectionHeight(element, pixels)`");
    expect(note).toContain("`setTrailPlayerHeight(element, pixels)`");
    expect(note).toContain("`--selection-height`");
    for (const helper of ["setCanvasFullTop(root, pixels)", "setReportBlockBox(block, box)", "setReportCanvasHeight(canvas, height)", "setRegionChipPlace(chip, x, y)", "setRegionLayerBox(layer)"]) expect(note).toContain(`\`${helper}\``);
    for (const property of ["--canvas-full-top", "--report-block-left", "--report-canvas-height", "--region-chip-x"]) expect(note).toContain(`\`${property}`);
    for (const module of ["canvas-zoom.ts", "report-canvas.ts", "graph/liveRegions.ts"]) expect(note).toContain(`\`apps/pages/modules/${module}\``);
    for (const module of ["case-map", "site-plan"]) expect(note).toContain(`\`apps/pages/modules/map/${module}.page.ts\``);
    for (const property of Object.values(FRAME_SIZE_PROPERTIES)) expect(note).toContain(`\`${property}\``);
    for (const helper of ["setDatasetMapZoom(cols, scale, width)", "setColumnWidths(table, heads, widths)", "setSidePanelWidth(side, pixels)"]) expect(note).toContain(`\`${helper}\``);
    for (const module of ["dataset-map.ts", "list-table-columns.ts", "resizable-side-panel.ts", "system-map/explorer.ts"]) expect(note).toContain(`\`apps/pages/modules/${module}\``);
    expect(note).toContain("`--app-side-panel-width`");
  });
});
