/**
 * Seat 5, tracker run 3 (scored against v9's timeline): Over time's lanes stand in the shared canvas box (5.25), which is held within the
 * window (`[data-canvas-scroll]`, at most 80vh). With ten kinds, the lanes below the seventh were cut off at the box's foot at the page's
 * opening zoom, and v9 draws every lane. Which test fails (rule 12): the lanes' box held to the window again -> TLB1; every other canvas
 * box let go of its hold -> TLB2.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");
const rules = (selector: RegExp): string[] => CSS.split("}").filter((r) => selector.test(r.split("{")[0] ?? ""));

describe("Over time's lanes are drawn whole in their box", () => {
  it("TLB1: the lanes' box (the density canvas) is not held to the window's height, so every lane shows at the opening zoom", () => {
    const own = rules(/\.timeline-canvas--density\s+\.timeline-canvas__scroll\[data-canvas-scroll\]/);
    expect(own.some((r) => /max-height:\s*none/.test(r))).toBe(true);
  });
  it("TLB2: every other canvas box is still held within the window", () => {
    const held = rules(/(^|\n)\.govuk-template \[data-canvas-scroll\]\s*$/);
    expect(held.some((r) => /max-height:\s*max\(320px,\s*80vh\)/.test(r))).toBe(true);
  });
});
