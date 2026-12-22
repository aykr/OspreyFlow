// How a live graph link is drawn, with no drawing library in it, so a test can read it (083 step 6).

/** R259 (spec 02, "Provenance is stroke"): how each way a link is known is drawn, in screen pixels at every zoom (Sigma 4's `layerDashed` in
 * its pixel mode). Asserted is solid: Sigma reads a dash or a gap of 0 as "use the layer's default", so a solid link is one dash too long
 * to end, with a gap that never shows. Inferred is dashed, 8 on and 4 off (a probable match, a `SAME_AS` no person has confirmed, is one:
 * v9 draws it dashed); unresolved is dotted, 3 on and 4 off. */
export const SOLID_DASH_PX = 100_000;
export const STROKES = {
  asserted: { dashSize: SOLID_DASH_PX, gapSize: 4 },
  inferred: { dashSize: 8, gapSize: 4 },
  unresolved: { dashSize: 3, gapSize: 4 },
} as const;
export type LinkState = keyof typeof STROKES;
/** The dash and the gap a link is drawn with, from the state it came with; asserted for a state not sent or not known. */
export function strokeOf(state?: string): { dashSize: number; gapSize: number } {
  return Object.prototype.hasOwnProperty.call(STROKES, state ?? "") ? STROKES[state as LinkState] : STROKES.asserted;
}

/** A token's value as the page's stylesheet resolves it, or nothing. */
function token(element: Element, name: string): string | undefined {
  const value = getComputedStyle(element).getPropertyValue(name).trim();
  return value === "" ? undefined : value;
}

/** 083 step 6 (v9: links grey, not black): a link's colour, the brand's `--graph-link` (the govuk brand's is v9's grey, 3:1 or more on its
 * canvas), else the border's, as before; nothing when neither is set (Sigma's own default then applies). */
export function linkColour(element: Element): string | undefined {
  return token(element, "--graph-link") ?? token(element, "--border");
}
