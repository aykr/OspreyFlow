/**
 * Framing a graph whose every item is at one place (cd412d9a5; 099, D-349). Such a graph has no extent for Sigma to frame, and Sigma draws the
 * item as large as the canvas: so it is framed on a box `SINGLE_PLACE_SPAN` across round that place, and any other graph on its own items.
 *
 * The page asks after each frame what to do. The answer is "nothing" once the place it wants is the place it last framed: compared with that
 * place itself, never with the box's centre recomputed (`((x - h) + (x + h)) / 2` is not `x` in floating point for most places, so that
 * check never settled and the page reframed and redrew forever; GW60). Pure, so it is tested without WebGL (`graph-frame-place.test.ts`).
 */

/** The width and height of the box a graph at one place is framed on, in graph units. */
export const SINGLE_PLACE_SPAN = 100;

export interface Place {
  x: number;
  y: number;
}

/**
 * What to do after a frame: `null` for nothing; `{ frame: place }` to frame that place; `{ frame: null }` to unframe (the graph left its one
 * place). `wanted` is the graph's one place, or `undefined` if its items are apart (or there are none); `framed` is the place last framed.
 */
export function frameStep(wanted: Place | undefined, framed: Place | undefined): { frame: Place | null } | null {
  if (wanted === undefined) return framed === undefined ? null : { frame: null };
  if (framed !== undefined && framed.x === wanted.x && framed.y === wanted.y) return null;
  return { frame: { x: wanted.x, y: wanted.y } };
}

/** The box round `place`, as Sigma's custom bounding box takes it. */
export function boxRound(place: Place): { x: [number, number]; y: [number, number] } {
  const half = SINGLE_PLACE_SPAN / 2;
  return { x: [place.x - half, place.x + half], y: [place.y - half, place.y + half] };
}
