/**
 * The library's `loadingOutline` (UX foundations 1.2.0; 0.7.6 build plan F10, owner D-048): a static outline where a canvas or a panel
 * will be, while its content loads. The server draws it `hidden`, so with scripts off it never shows and the page's own scripts-off view
 * (its table or list) is what the reader has; the page's module shows it with `startLoading` (the region it stands for gets
 * `aria-busy="true"`) and takes it away with `endLoading` when the content has come, or has failed (the outline removed, `aria-busy`
 * cleared). Nothing in it moves, with or without reduced motion. `canvasFrame` carries it as an optional `loading` parameter and draws
 * nothing new for a caller that does not give one. No page adopts it yet.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - scripts off: the outline drawn shown, a region left busy, or the page's own scripts-off view hidden        -> LO1
 *  - start not showing the outline, or not marking its region busy                                             -> LO2
 *  - end leaving the outline in the page, or `aria-busy` on the region                                         -> LO3
 *  - a load that fails leaving the outline or the busy mark                                                    -> LO4
 *  - an outline whose region is not on the page marking something else busy, or showing                       -> LO5
 *  - the outline's style moving anything (an animation or a transition), or no reduced-motion stop             -> LO6 (LO7 proves the check red)
 *  - canvasFrame drawing anything new for a current caller, or not drawing the outline when asked              -> LO8
 *  - the outline, shown, adding a tab stop or an accessibility problem                                        -> LO9
 * The same in a real browser, with the real stylesheets and reduced motion asked for and not: `test/govuk/loading-outline.spec.ts`
 * and `test/govuk/scripts-off/loading-outline.spec.ts`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { packFolder, patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { drawn, scriptsOff, scriptsOn, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "loadingOutline.json"), "utf8")) as { params: Record<string, unknown> }).params;
const TARGET = String(SAMPLE["for"]);
const OUTLINE = String(SAMPLE["id"]);
const load = () => import("../../modules/loading-outline.js");
type Module = Awaited<ReturnType<typeof load>>;

/** A canvas page in small: the region the module shows (with the outline in it), and the page's own scripts-off view, a table. */
const page = (outline: string): string =>
  `<p id="status" role="status">Opening the picture</p><div id="${TARGET}" hidden>${outline}</div>` +
  '<table id="plain-view"><caption>The same items</caption><thead><tr><th scope="col">Item</th></tr></thead><tbody><tr><td>Alpha</td></tr></tbody></table>';

afterEach(() => {
  vi.unstubAllGlobals();
});

async function started(): Promise<{ doc: Document; mod: Module; outline: HTMLElement; region: HTMLElement }> {
  const { doc } = await scriptsOn(page(drawn("loadingOutline", SAMPLE)), load);
  const mod = await load();
  const region = doc.getElementById(TARGET) as HTMLElement;
  const outline = doc.getElementById(OUTLINE) as HTMLElement;
  region.hidden = false;
  mod.startLoading(outline);
  return { doc, mod, outline, region };
}

describe("loadingOutline with scripts off", () => {
  it("LO1: the outline is drawn hidden, nothing is busy, and the page's own scripts-off view stands", () => {
    const doc = scriptsOff(page(drawn("loadingOutline", SAMPLE)));
    const outline = doc.getElementById(OUTLINE);
    expect(outline?.hasAttribute("hidden")).toBe(true);
    expect(outline?.getAttribute("data-loading-outline")).toBe(TARGET);
    expect(doc.querySelectorAll("[aria-busy]")).toHaveLength(0);
    const plain = doc.getElementById("plain-view");
    expect(plain?.closest("[hidden]")).toBeNull();
    expect(outline?.contains(plain ?? null)).toBe(false);
  });
});

describe("loadingOutline with scripts on", () => {
  it("LO2: start shows the outline, with its words, and marks its region busy", async () => {
    const { outline, region } = await started();
    expect(outline.hidden).toBe(false);
    expect(outline.closest("[hidden]")).toBeNull();
    expect(outline.textContent).toContain(String(SAMPLE["words"]));
    expect(region.getAttribute("aria-busy")).toBe("true");
  });

  it("LO3: end takes the outline out of the page and clears the busy mark; the content stands in its place", async () => {
    const { doc, mod, outline, region } = await started();
    region.insertAdjacentHTML("beforeend", '<div id="content">The picture</div>');
    mod.endLoading(outline);
    expect(doc.getElementById(OUTLINE)).toBeNull();
    expect(doc.querySelector("[data-loading-outline]")).toBeNull();
    expect(region.hasAttribute("aria-busy")).toBe(false);
    expect(doc.querySelectorAll("[aria-busy]")).toHaveLength(0);
    expect(doc.getElementById("content")?.textContent).toBe("The picture");
    // A second end changes nothing.
    mod.endLoading(outline);
    expect(region.hasAttribute("aria-busy")).toBe(false);
  });

  it("LO4: loadingWhile ends the outline when the work is done, and when it fails", async () => {
    const { doc } = await scriptsOn(page(drawn("loadingOutline", SAMPLE) + drawn("loadingOutline", { ...SAMPLE, id: "second", for: "other" })) + '<div id="other"></div>', load);
    const mod = await load();
    const first = doc.getElementById(OUTLINE) as HTMLElement;
    let seenBusy: string | null = null;
    const done = await mod.loadingWhile(first, Promise.resolve().then(() => {
      seenBusy = doc.getElementById(TARGET)?.getAttribute("aria-busy") ?? null;
      return 3;
    }));
    expect(done).toBe(3);
    expect(seenBusy).toBe("true");
    expect(doc.getElementById(OUTLINE)).toBeNull();
    expect(doc.getElementById(TARGET)?.hasAttribute("aria-busy")).toBe(false);
    const second = doc.getElementById("second") as HTMLElement;
    await expect(mod.loadingWhile(second, Promise.reject(new Error("refused")))).rejects.toThrow("refused");
    expect(doc.getElementById("second")).toBeNull();
    expect(doc.querySelectorAll("[aria-busy]")).toHaveLength(0);
  });

  it("LO5: an outline whose region is not on the page stays hidden and marks nothing busy", async () => {
    const { doc } = await scriptsOn(drawn("loadingOutline", { ...SAMPLE, for: "nowhere" }), load);
    const mod = await load();
    const outline = doc.getElementById(OUTLINE) as HTMLElement;
    expect(mod.startLoading(outline)).toBeNull();
    expect(outline.hidden).toBe(true);
    expect(doc.querySelectorAll("[aria-busy]")).toHaveLength(0);
    expect(mod.loadingOutlineFor(TARGET, doc)).toBeNull();
  });

  it("LO9: shown, the outline adds no tab stop and the page is accessible", async () => {
    const { doc, mod, outline } = await started();
    expect(outline.querySelectorAll("a, button, input, select, textarea, [tabindex]")).toHaveLength(0);
    expect(outline.querySelector(".app-loading-outline__shape")?.getAttribute("aria-hidden")).toBe("true");
    expect(mod.loadingOutlineFor(TARGET, doc)).toBe(outline);
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});

/** The rules in `css` that name the outline: each one's selector and body. */
function outlineRules(css: string): { selector: string; body: string; reduced: boolean }[] {
  const out: { selector: string; body: string; reduced: boolean }[] = [];
  const reduced = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?\})\s*\}/g;
  const inReduced = new Set<string>();
  for (const m of css.matchAll(reduced)) inReduced.add(m[1] as string);
  const flat = css.replace(/\/\*[\s\S]*?\*\//g, " ");
  for (const m of flat.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    const selector = (m[1] as string).trim();
    if (!selector.includes("app-loading-outline")) continue;
    const body = m[2] as string;
    out.push({ selector, body, reduced: [...inReduced].some((block) => block.includes(body)) });
  }
  return out;
}

/** What in `css` makes the outline move: an animation or a transition other than none, or no stop for reduced motion. */
export function motionProblems(css: string): string[] {
  const rules = outlineRules(css);
  const problems: string[] = [];
  if (rules.length === 0) problems.push("no rule draws the outline");
  for (const r of rules) {
    for (const d of r.body.split(";")) {
      const [prop, value] = d.split(":").map((s) => s.trim().toLowerCase());
      if (prop === undefined || value === undefined) continue;
      if (!/^(animation|transition)(-name|-duration)?$/.test(prop)) continue;
      if (!/^(none|0s?)(\s*!important)?$/.test(value)) problems.push(`${r.selector}: ${prop}: ${value}`);
    }
  }
  const stop = rules.some((r) => r.reduced && /animation:\s*none/.test(r.body) && /transition:\s*none/.test(r.body));
  if (!stop) problems.push("no reduced-motion rule stops the outline's animation and transition");
  return problems;
}

describe("loadingOutline's style", () => {
  const css = readFileSync(join(packFolder("govuk"), "plain.css"), "utf8");

  it("LO6: nothing in the outline moves, and a reduced-motion rule stops anything that could", () => {
    expect(motionProblems(css)).toEqual([]);
  });

  it("LO7: the check is red on planted motion", () => {
    const stop = "@media (prefers-reduced-motion: reduce) { .app-loading-outline, .app-loading-outline * { animation: none !important; transition: none !important; } }";
    expect(motionProblems(`.app-loading-outline { display: block; }\n${stop}`)).toEqual([]);
    expect(motionProblems(`.app-loading-outline__block { animation: pulse 1s infinite; }\n${stop}`)).toEqual([".app-loading-outline__block: animation: pulse 1s infinite"]);
    expect(motionProblems(`.app-loading-outline { transition: opacity 0.2s; }\n${stop}`)).toEqual([".app-loading-outline: transition: opacity 0.2s"]);
    expect(motionProblems(".app-loading-outline { display: block; }")).toEqual(["no reduced-motion rule stops the outline's animation and transition"]);
    expect(motionProblems(".other { display: block; }")).toContain("no rule draws the outline");
  });
});

describe("canvasFrame's loading hook", () => {
  /** What canvasFrame drew before the hook: the zoom control with its words, nothing else. */
  // 0.7.6 UX01: the frame also says the keys' words, once (`modules/canvas-camera.ts` adds them to the canvas's description).
  const KEYS = {
    keysPan: "Arrow keys move the view; plus and minus zoom; F or 0 fits. Hold Ctrl (⌘ on a Mac) and scroll, or pinch, to zoom at the pointer; dragging an empty part moves the view.",
    keysAlt: "Alt (Option on a Mac) and an arrow key move the view; plus and minus zoom; F or 0 fits. Hold Ctrl (⌘ on a Mac) and scroll, or pinch, to zoom at the pointer; dragging an empty part moves the view.",
  };
  // UX-12a (D-190) and D-193: the hint's words, and the zoom-out button's when it can go no lower.
  const WORDS_12A = { hint: "To zoom, pinch, or hold Ctrl (⌘ on a Mac) and scroll.", hintMac: "To zoom, pinch, or hold ⌘ and scroll.", outLeast: "Zoom out (already at the smallest size)" };
  const zoomOnly = (p: Record<string, unknown>): string =>
    drawn("canvasZoom", {
      classes: p["classes"],
      hidden: p["hidden"],
      words: { group: "Zoom", out: "Zoom out", in: "Zoom in", fit: p["fit"] ?? "Fit to view", full: "Full screen", exit: "Exit full screen", exitEsc: "Exit full screen (Esc)", showSide: "Show side column", hideSide: "Hide side column", ...KEYS, ...WORDS_12A },
    });

  // Every call in the service today (`live-graph.njk`, `case-map.njk`, `report-canvas.njk`, `board-picture.njk`, `pipeline-canvas.njk`,
  // `dataset-map-drawing.njk`, `model-diagram.njk`), in its shape.
  const CALLERS: Record<string, unknown>[] = [
    { classes: "live-graph__zoom" },
    { classes: "case-map__canvas-zoom", fit: "Fit to the places" },
    { classes: "canvas-region__zoom" },
    { classes: "pipeline-canvas__zoom", hidden: true },
    { classes: "dataset-map-drawing__zoom", hidden: true },
    { hidden: true, classes: "studio-model-diagram__zoom" },
  ];

  it.each(CALLERS)("LO8: a caller with no `loading` gets the zoom control alone, as before (%o)", (p) => {
    const html = drawn("canvasFrame", p);
    expect(html).toBe(zoomOnly(p));
    expect(html).not.toContain("app-loading-outline");
  });

  it("LO8: given `loading`, canvasFrame draws the outline after the zoom control", () => {
    const html = drawn("canvasFrame", { classes: "live-graph__zoom", loading: SAMPLE });
    expect(html.startsWith(zoomOnly({ classes: "live-graph__zoom" }))).toBe(true);
    expect(html).toContain(drawn("loadingOutline", SAMPLE));
  });
});
