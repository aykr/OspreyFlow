// @vitest-environment jsdom
/**
 * 083 step 6 (D-294; the owner's p26, the frozen v9 prototype's `graph.html`): the live graph's links are v9's grey, not black, at least 3:1
 * against the canvas, and a probable match (a `SAME_AS` the resolution scored and no person has confirmed: `inferred`, rule 5) is dashed.
 *
 * Which test fails if it is broken (rule 12):
 *  - the govuk brand's link colour not v9's grey, or under 3:1 against the canvas; the default theme's under 3:1                -> GW181
 *  - the renderer not reading the link colour's token (black again), or not falling back to the border's where none is set       -> GW182
 *  - a probable match drawn solid, or an asserted link dashed                                                                  -> GW183
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { linkColour, strokeOf, SOLID_DASH_PX } from "../../modules/graph/linkStyle.js";

const TOKENS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "design", "tokens.css"), "utf8");

/** The value of `name` in the block opened by `selector` in tokens.css, a var() followed once. */
function tokenIn(selector: string, name: string): string {
  const at = TOKENS.indexOf(`${selector} {`);
  const block = TOKENS.slice(at, TOKENS.indexOf("}", at));
  const value = new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim() ?? "";
  const ref = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
  return ref === undefined ? value : tokenIn(":root", ref);
}
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};

describe("the live graph's links, as v9 draws them (083 step 6)", () => {
  it("GW181: the govuk brand's link colour is v9's grey, at least 3:1 against its white canvas; no other theme is given one (GL2's fallback)", () => {
    expect(tokenIn('[data-brand="govuk"]', "--graph-link").toLowerCase()).toBe("#6f777b");
    expect(contrast("#6f777b", "#ffffff")).toBeGreaterThanOrEqual(3);
    // The default theme is dark: a light canvas's grey would be wrong there, so it keeps the border's colour, as before.
    expect(tokenIn(":root", "--graph-link")).toBe("");
  });

  it("GW182: a link takes the link colour's token, and the border's where the page sets none", () => {
    const set = document.createElement("div");
    set.style.setProperty("--graph-link", "#6f777b");
    set.style.setProperty("--border", "#0b0c0c");
    document.body.append(set);
    expect(linkColour(set)).toBe("#6f777b");
    const unset = document.createElement("div");
    unset.style.setProperty("--border", "#0b0c0c");
    document.body.append(unset);
    expect(linkColour(unset)).toBe("#0b0c0c");
  });

  it("GW183: a probable match (inferred) is dashed, as v9 draws it; an asserted link is solid", () => {
    expect(strokeOf("inferred").dashSize).toBeLessThan(SOLID_DASH_PX);
    expect(strokeOf("inferred").gapSize).toBeGreaterThan(0);
    expect(strokeOf("asserted").dashSize).toBe(SOLID_DASH_PX);
    expect(strokeOf(undefined).dashSize).toBe(SOLID_DASH_PX);
  });
});
