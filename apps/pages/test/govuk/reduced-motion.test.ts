// izi 026, check 2 (reduced motion): the graph's and the map's camera moves take no time for a reader who asked for reduced motion, so the
// finished state shows at once (WCAG 2.3.3). The CSS has nothing animating; the motion is in the modules' own `animate`/`easeTo`/`zoomTo`
// calls, which a media query cannot reach. Which test fails if a camera move ignores the setting (rule 12): RM1 reads each module for a
// bare number as a move's duration; RM2 proves the helper returns 0 under the setting and the number otherwise.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import { motionMs } from "../../modules/reducedMotion.js";

const MODULES = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "modules");

const FILES = ["graph/live-graph.page.ts", "graph/liveMetricsUi.ts", "graph/saved-view.page.ts", "map/case-map.page.ts", "map/caseMapTrail.ts"];

describe("reduced motion on the graph's and the map's camera moves (izi 026)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("RM1: no camera move in the graph or the map names a bare duration; each goes through motionMs", () => {
    for (const file of FILES) {
      const source = readFileSync(join(MODULES, file), "utf8");
      const bare = source.split("\n").filter((line) => /\b(animate|easeTo|zoomTo|rotateTo|fitBounds)\(/.test(line) && /duration:\s*[1-9]\d*/.test(line));
      expect(bare, `${file}: ${bare.join(" | ")}`).toEqual([]);
    }
  });

  it("RM2: motionMs is the given time, and 0 when the reader asked for reduced motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    expect(motionMs(150)).toBe(150);
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("prefers-reduced-motion: reduce") }));
    expect(motionMs(150)).toBe(0);
  });
});
