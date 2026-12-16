// The reader's setting for reduced motion (WCAG 2.3.3; izi 026): the graph's and the map's camera moves, which a media query cannot reach,
// take no time when it is on, so the finished state shows at once. One place, so the answer is the same everywhere it is asked.

/** Whether the reader asked for reduced motion. */
export const prefersReducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A camera move's time: `ms`, or 0 when the reader asked for reduced motion. */
export const motionMs = (ms: number): number => (prefersReducedMotion() ? 0 : ms);
