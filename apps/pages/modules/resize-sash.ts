// The one way the pages resize a part by an edge (UX foundations; first `resizableSidePanel`, 0.7.6 S.8, D-112; since hand-off 059, D-239,
// the table pattern's columns too, `list-table-columns.ts`): a `separator` the reader focuses and moves with the arrow keys (by `step` px),
// Home and End (to the limits), or drags with a pointer; and the size kept in this browser's storage under a named key. Each part says which
// way its edge grows (`grows`): the side column's left edge grows to the left, a column's right edge to the right. Nothing here moves on
// its own: a resize is written at once, so there is nothing to animate (and nothing for reduced motion to stop). It makes no request.

function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** What this browser kept under `key` (an object), or `{}`: no key, no store, or a value that is not an object. */
export function readKept<T extends object>(key: string | null): Partial<T> {
  if (key === null) return {};
  try {
    const value = JSON.parse(store()?.getItem(key) ?? "{}") as unknown;
    return value !== null && typeof value === "object" ? (value as Partial<T>) : {};
  } catch {
    return {};
  }
}

/** Keeps `kept` under `key`, or forgets the key (`null`); a store that refuses (private mode, full) keeps the choice for this page only. */
export function writeKept(key: string | null, kept: object | null): void {
  if (key === null) return;
  try {
    if (kept === null) store()?.removeItem(key);
    else store()?.setItem(key, JSON.stringify(kept));
  } catch {
    // Refused: the page goes on with the choice in memory.
  }
}

/** An element made with its attributes and words. */
export function made<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Record<string, string>, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.textContent = text;
  return node;
}

export interface Sash {
  /** The size now, in px. */
  width(): number;
  /** Asked to be `to` px (the caller holds it to its limits and draws it). */
  resize(to: number): void;
  step: number;
  min(): number;
  max(): number;
  /** The way the edge grows: "left" (ArrowLeft and a drag to the left widen) or "right". */
  grows: "left" | "right";
  /** Called once before the first change of a key press or a drag. */
  start?(): void;
}

/** Makes `sash` move its part by keyboard and by pointer. */
export function bindSash(sash: HTMLElement, s: Sash): void {
  const sign = s.grows === "right" ? 1 : -1;
  sash.addEventListener("keydown", (event) => {
    const wider: Record<string, number> = { ArrowRight: sign * s.step, ArrowLeft: -sign * s.step };
    let to: number | undefined;
    if (event.key === "Home") to = s.min();
    else if (event.key === "End") to = s.max();
    else if (wider[event.key] !== undefined) to = NaN;
    if (to === undefined) return;
    event.preventDefault();
    s.start?.();
    s.resize(Number.isNaN(to) ? s.width() + (wider[event.key] as number) : to);
  });
  let drag: { x: number; width: number } | null = null;
  sash.addEventListener("pointerdown", (event) => {
    s.start?.();
    drag = { x: event.clientX, width: s.width() };
    const id = (event as PointerEvent).pointerId;
    if (typeof id === "number" && typeof sash.setPointerCapture === "function") sash.setPointerCapture(id);
    event.preventDefault();
  });
  sash.addEventListener("pointermove", (event) => {
    if (drag !== null) s.resize(drag.width + sign * (event.clientX - drag.x));
  });
  const stop = (): void => {
    drag = null;
  };
  sash.addEventListener("pointerup", stop);
  sash.addEventListener("pointercancel", stop);
}
