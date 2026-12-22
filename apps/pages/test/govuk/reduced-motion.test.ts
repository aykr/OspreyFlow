// izi 026, check 2 (reduced motion), widened by 0.7.6 item 6.1 (motion on the graph, the map and the panels): every animated move of a
// camera or a layout in the page modules goes through one rule, `modules/reducedMotion.ts`, which names each duration once and makes it 0
// for a reader who asked for reduced motion (WCAG 2.3.3). The CSS reaches its own transitions; these moves are the modules' own
// `animate`/`easeTo`/`fitBounds`/… calls and the engines' own settings, which a media query cannot reach.
//
// Which test fails if it is broken (rule 12):
//  - a camera move anywhere under `modules/` naming a bare duration (`duration: 300`, `duration: animate ? 300 : 0`, `motionMs(200)`),
//    or a move call with no duration through the rule (MapLibre's and Sigma's defaults are 500 and 150 ms)                    -> RM1
//  - RM1's reader itself passing a planted leak in the shapes the modules write (rule 15)                                       -> RM1-P
//  - the rule giving a duration under reduced motion, or 0 without it                                                         -> RM2
//  - a MapLibre map or a Sigma renderer made without the rule's settings (MapLibre's inertia and label fade, Sigma's wheel,
//    inertia and double-click animations)                                                                                      -> RM3
//  - the rule's durations or easing drifting from the design tokens (`--dur-graph`, `--ease-graph`) or from the frozen v9 map    -> RM4
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import { MOTION_MS, ease, mapMotion, motion, motionMs, sigmaMotion } from "../../modules/reducedMotion.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const MODULES = join(HERE, "..", "..", "modules");
const TOKENS = join(HERE, "..", "..", "..", "..", "packages", "design", "tokens.css");

/** Every TypeScript module under `modules/`, tests and declarations aside. */
function modules(dir = MODULES): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return modules(path);
    return name.endsWith(".ts") && !name.endsWith(".test.ts") && !name.endsWith(".d.ts") ? [path] : [];
  });
}

/** The code alone: block comments, whole-line comments and a comment after code are dropped (a word about `easeTo(` is not a move). */
export function codeOf(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
    .split("\n")
    .map((line) => (/^\s*\/\//.test(line) ? "" : line.replace(/\s\/\/\s.*$/, "")))
    .join("\n");
}

/** The text between a call's own brackets, from the index just after its `(`. */
function argumentsAt(code: string, start: number): string {
  let depth = 1;
  for (let i = start; i < code.length; i++) {
    const c = code[i];
    if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return code.slice(start, i);
  }
  return code.slice(start);
}

/** Moves that animate on every engine the pages use (MapLibre, Sigma, the Web Animations API). */
const MOVES = /\.(easeTo|flyTo|animate|rotateTo|fitBounds|panTo|resetNorth|resetNorthPitch|snapToNorth|zoomIn|zoomOut|animatedZoom|animatedUnzoom|animatedReset)\(/g;
/** MapLibre's too; on `canvas-camera.ts`'s own camera they are the shared, instant moves, so that one file's are not engine moves. */
const MAP_MOVES = /\.(zoomTo|panBy)\(/g;
/** The rule's own: `motion(…)` or `motionMs(…)`, or no move at all. */
const THROUGH_RULE = /\bmotion(Ms)?\(|duration:\s*0\b|animate:\s*false/;

/** What a module writes that the rule refuses, line by line (`file:line: text`). */
export function leaksIn(file: string, source: string): string[] {
  const code = codeOf(source);
  const lineOf = (index: number): number => code.slice(0, index).split("\n").length;
  const out: string[] = [];
  const say = (index: number, why: string): void => {
    out.push(`${file}:${lineOf(index)}: ${why}: ${(code.split("\n")[lineOf(index) - 1] ?? "").trim()}`);
  };
  if (file.endsWith("reducedMotion.ts")) return out;
  // A duration written as a number (or a choice of numbers) rather than one of the rule's names.
  for (const m of code.matchAll(/\b(duration|Duration)\s*:\s*([^,}\n]+)/g)) {
    const value = (m[2] ?? "").trim();
    if (/^(number|0)\b/.test(value) || value.startsWith("?")) continue;
    if (/\d/.test(value) || !/\bmotion/.test(value)) say(m.index ?? 0, "a duration not through the rule");
  }
  // `motionMs(200)`: through the setting, but a number of its own rather than a named duration.
  for (const m of code.matchAll(/\bmotionMs\(\s*\d/g)) say(m.index ?? 0, "a bare number given to motionMs");
  // A move with no duration through the rule (the engine's default would run whatever the reader asked).
  const calls = [...code.matchAll(MOVES), ...(file.endsWith("canvas-camera.ts") ? [] : [...code.matchAll(MAP_MOVES)])];
  for (const m of calls) {
    const args = argumentsAt(code, (m.index ?? 0) + m[0].length);
    if (!THROUGH_RULE.test(args)) say(m.index ?? 0, `a ${m[1]} move not through the rule`);
  }
  // A transition or animation written into a style with a time of its own.
  for (const m of code.matchAll(/\b(transition|animation)[A-Za-z]*\b[^;\n]*?\b\d+(\.\d+)?m?s\b/gi)) say(m.index ?? 0, "a CSS time written in a module");
  return out;
}

/** What a module does not ask of an engine it makes: MapLibre's motion options, Sigma's motion settings. */
export function enginesIn(file: string, source: string): string[] {
  const code = codeOf(source);
  const out: string[] = [];
  for (const m of code.matchAll(/new MapLibreMap\(/g)) {
    if (!/\bmapMotion\(\)/.test(argumentsAt(code, (m.index ?? 0) + m[0].length))) out.push(`${file}: a MapLibre map made without mapMotion()`);
  }
  if (/new Sigma\(/.test(code) && !/\.\.\.sigmaMotion\(\)/.test(code)) out.push(`${file}: a Sigma renderer made without sigmaMotion()`);
  return out;
}

describe("motion on the graph, the map and the panels, and reduced motion (izi 026; 0.7.6 item 6.1)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("RM1: no module under modules/ moves a camera or a layout with a duration of its own; each goes through the rule", () => {
    const files = modules();
    expect(files.length, "the reader found the modules").toBeGreaterThan(50);
    const leaks = files.flatMap((path) => leaksIn(relative(MODULES, path), readFileSync(path, "utf8")));
    expect(leaks).toEqual([]);
  });

  it("RM1-P: the reader finds a planted leak in each shape the modules write (rule 15)", () => {
    const planted: [string, string][] = [
      ["map/caseMapRespond.ts", "    if (how.move === \"ease\") map.easeTo({ center: [place.lng, place.lat], duration: 300 });"],
      ["map/case-map.page.ts", "    else if (box) map.fitBounds(box, { padding, maxZoom: FIT_MAX_ZOOM, duration: animate ? 300 : 0 });"],
      ["map/caseMapRespond.ts", "        .then((zoom) => map.easeTo({\n          center: group.at,\n          zoom: zoom + 0.01,\n          duration: 400,\n        }))"],
      ["map/map-camera.ts", "    map.zoomTo(goal, { duration: motionMs(200) });"],
      ["map/case-map.page.ts", "    map.easeTo({ center: [place.lng, place.lat] });"],
      ["graph/sigma-camera.ts", "  const move = (state) => void camera.animate(state);"],
      ["graph/live-graph.page.ts", "    void h.renderer.getCamera().animatedReset();"],
      ["graph/liveRegions.ts", "  chip.style.transition = \"opacity 200ms ease\";"],
    ];
    for (const [file, line] of planted) expect(leaksIn(file, line), line).not.toEqual([]);
    // What the rule's own calls look like is no leak, nor is a word about a move in a comment.
    const clean = [
      "    map.easeTo({ center: [place.lng, place.lat], ...motion(\"mapSelect\") });",
      "    map.panBy([-dx, -dy], { duration: 0 });",
      "  zoomTo(zoom: number, options: { duration: number }): unknown;",
      "  // MapLibre's easeTo({ duration: 300 }) was the leak here.",
      "    void camera.animate(clearFit(h), motion(\"graphCamera\"));",
    ];
    for (const line of clean) expect(leaksIn("map/case-map.page.ts", line), line).toEqual([]);
    // canvas-camera.ts's own camera is the shared, instant one; the same call elsewhere is MapLibre's.
    expect(leaksIn("canvas-camera.ts", "    camera.zoomTo(stepFrom(camera.percent(), direction), at);")).toEqual([]);
    expect(leaksIn("map/site-plan.page.ts", "    map.zoomTo(14);")).not.toEqual([]);
  });

  it("RM2: the rule's durations are the named times, and 0 when the reader asked for reduced motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    expect(motionMs(150)).toBe(150);
    expect(motion("mapFit").duration).toBe(MOTION_MS.mapFit);
    expect(motion("graphLayout").duration).toBe(MOTION_MS.graphLayout);
    expect(motion("mapFit").easing).toBe(ease);
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("prefers-reduced-motion: reduce") }));
    expect(motionMs(150)).toBe(0);
    for (const kind of Object.keys(MOTION_MS) as (keyof typeof MOTION_MS)[]) expect(motion(kind).duration, kind).toBe(0);
  });

  it("RM3: every MapLibre map and Sigma renderer is made with the rule's settings, which stop their own motion under reduced motion", () => {
    const missing = modules().flatMap((path) => enginesIn(relative(MODULES, path), readFileSync(path, "utf8")));
    expect(missing).toEqual([]);
    // Planted (rule 15): a map made as the three modules made theirs before 6.1, and a Sigma made with no motion settings.
    expect(enginesIn("map/index.ts", "  const map = new MapLibreMap({ container, style: styleInput, attributionControl: false });")).toHaveLength(1);
    expect(enginesIn("graph/index.ts", "  const settings = { hideEdgesOnMove: true };\n  const renderer = new Sigma(graph, container, { settings });")).toHaveLength(1);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    expect(mapMotion(), "with motion allowed MapLibre keeps its own reading and defaults").toEqual({});
    expect(sigmaMotion(), "with motion allowed Sigma keeps its own defaults").toEqual({});
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("prefers-reduced-motion: reduce") }));
    expect(mapMotion()).toEqual({ reduceMotion: true, fadeDuration: 0 });
    expect(sigmaMotion()).toEqual({ zoomDuration: 0, inertiaDuration: 0, inertiaRatio: 0, doubleClickZoomingDuration: 0 });
  });

  it("RM4: the durations and the easing are the tokens' and the frozen v9 map's", () => {
    const tokens = readFileSync(TOKENS, "utf8");
    expect(`${MOTION_MS.graphLayout}ms`).toBe(/--dur-graph:\s*([^;]+);/.exec(tokens)?.[1]?.trim());
    const curve = /--ease-graph:\s*cubic-bezier\(([^)]+)\)/.exec(tokens)?.[1]?.split(",").map(Number) ?? [];
    expect(curve).toHaveLength(4);
    // The easing is that curve: CSS's cubic-bezier, solved for x (its ends, and its middle against a value worked out by hand).
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.8024, 3);
    for (let t = 0.05; t < 1; t += 0.05) expect(ease(t + 0.05)).toBeGreaterThanOrEqual(ease(t));
    // v9's `map.html`: fit 500, a place or a group 450, North 350, tilt 450, a turn 250, the zoom row 200.
    expect([MOTION_MS.mapFit, MOTION_MS.mapSelect, MOTION_MS.mapNorth, MOTION_MS.mapTilt, MOTION_MS.mapTurn, MOTION_MS.mapStep]).toEqual([500, 450, 350, 450, 250, 200]);
  });
});
