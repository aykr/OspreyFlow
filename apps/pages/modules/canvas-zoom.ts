// The shared zoom and full-screen control's behaviour (ADR-155 decision 6): one module for every canvas, so a specialist learns it once.
//
//   the percentage    `setPercent(n)` writes it ("125%"); the canvas's own code calls it whenever its zoom changes.
//   full screen       the last button. Pressed, the canvas's region takes the window below the protective marking (`html[data-canvas-full]`,
//                     `plain.css`): the service header, case tabs, breadcrumb and footer go, the MARKING STAYS (a canvas never hides one),
//                     and the side column is hidden, shown on request over the canvas's right edge by "Show side column". "Exit full
//                     screen (Esc)" leaves it. Esc first clears a selection (the canvas says whether it had one: `clearSelection`
//                     returns true), and leaves full screen only when there was nothing to clear. The button's spoken name follows its
//                     state ("Full screen", "Exit full screen"), and the focus stays on the canvas.
//   no scripts        the button is drawn hidden by the server; this module shows it, so it is not offered without scripts.
//
// Its words come from the markup (`data-label-*` on the group, `ui/canvasZoom.njk`), with the English below only as a fallback. It reads and
// writes no storage.

export interface CanvasZoomOptions {
  /** The group the server drew (`ui/canvasZoom.njk`). */
  group: HTMLElement;
  /** The canvas's region: what takes the window in full screen. */
  region: HTMLElement;
  /** The canvas element: the focus returns to it and stays there. */
  canvas: HTMLElement;
  /** Clears the selection if there is one; true when it did. */
  clearSelection: () => boolean;
  /** The side column, which full screen hides and "Show side column" brings over the canvas. */
  sideColumn?: HTMLElement | null;
  /** True for a canvas with no side column of its own (the board, the report): full screen then offers no "Show side column". */
  noSideColumn?: boolean;
  /** Said just before the full screen changes, while the page is still laid out as it was: the canvas reads what it keeps (its zoom and
   * middle: `canvas-camera.ts`, 0.7.6 UX01). */
  onBeforeChange?: (full: boolean) => void;
  /** Said when the full screen changes, so the canvas can keep its view at its new size. */
  onChange?: (full: boolean) => void;
}

export interface CanvasZoom {
  setPercent: (percent: number) => void;
  isFull: () => boolean;
  exit: () => void;
}

/** The one style write of this module (ADR-152 decision 3, listed in `glass-shared/src/PATTERNS.md`): the marking's bottom edge, in pixels, as the
 * custom property `plain.css` reads for where the full-screen canvas starts; none takes the property away. */
function setCanvasFullTop(root: HTMLElement, pixels: number | null): void {
  if (pixels === null) root.style.removeProperty("--canvas-full-top");
  else root.style.setProperty("--canvas-full-top", `${pixels}px`);
}

const FALLBACK: Record<string, string> = {
  full: "Full screen",
  exit: "Exit full screen",
  "exit-esc": "Exit full screen (Esc)",
  "show-side": "Show side column",
  "hide-side": "Hide side column",
};

export function mountCanvasZoom(options: CanvasZoomOptions): CanvasZoom {
  const { group, region, canvas } = options;
  const doc = group.ownerDocument;
  const root = doc.documentElement;
  const percent = group.querySelector<HTMLElement>("[data-zoom-percent]");
  const button = group.querySelector<HTMLButtonElement>('[data-action="full-screen"]');
  const say = (key: string): string => group.getAttribute("data-label-" + key) ?? FALLBACK[key] ?? key;

  let bar: HTMLElement | null = null;
  let sideShown = false;

  const isFull = (): boolean => root.hasAttribute("data-canvas-full");

  const name = (full: boolean): void => {
    if (!button) return;
    const text = full ? say("exit") : say("full");
    button.setAttribute("aria-label", text);
    button.setAttribute("title", text);
    button.setAttribute("aria-pressed", String(full));
  };

  const setSide = (on: boolean): void => {
    sideShown = on;
    if (on) root.setAttribute("data-canvas-full-side", "");
    else root.removeAttribute("data-canvas-full-side");
    const side = bar?.querySelector<HTMLButtonElement>('[data-action="full-side"]');
    if (side) {
      side.setAttribute("aria-pressed", String(on));
      side.textContent = on ? say("hide-side") : say("show-side");
    }
  };

  function leave(): void {
    if (!isFull()) return;
    options.onBeforeChange?.(false);
    setSide(false);
    root.removeAttribute("data-canvas-full");
    setCanvasFullTop(root, null);
    region.removeAttribute("data-canvas-region-full");
    options.sideColumn?.removeAttribute("data-canvas-full-side-column");
    bar?.remove();
    bar = null;
    name(false);
    canvas.focus({ preventScroll: true });
    options.onChange?.(false);
  }

  const makeBar = (): HTMLElement => {
    const el = doc.createElement("div");
    el.className = "canvas-full-bar";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", say("full"));
    const side = doc.createElement("button");
    side.type = "button";
    side.className = "canvas-full-bar__button";
    side.setAttribute("data-action", "full-side");
    side.setAttribute("aria-pressed", "false");
    side.textContent = say("show-side");
    const exit = doc.createElement("button");
    exit.type = "button";
    exit.className = "canvas-full-bar__button";
    exit.setAttribute("data-action", "full-exit");
    exit.textContent = say("exit-esc");
    side.addEventListener("click", () => setSide(!sideShown));
    exit.addEventListener("click", () => leave());
    if (options.noSideColumn === true) el.append(exit);
    else el.append(side, exit);
    return el;
  };

  const enter = (): void => {
    if (isFull()) return;
    options.onBeforeChange?.(true);
    // The marking's bottom edge, where the canvas's frame starts (read before the page is rearranged).
    const pin = doc.querySelector<HTMLElement>(".app-marking-pin");
    setCanvasFullTop(root, Math.ceil(pin ? pin.getBoundingClientRect().bottom : 0));
    root.setAttribute("data-canvas-full", "");
    region.setAttribute("data-canvas-region-full", "");
    options.sideColumn?.setAttribute("data-canvas-full-side-column", "");
    bar = makeBar();
    region.prepend(bar);
    name(true);
    canvas.focus({ preventScroll: true });
    options.onChange?.(true);
  };

  if (button) {
    button.hidden = false;
    button.addEventListener("click", () => {
      if (isFull()) leave();
      else enter();
    });
  }

  // Esc: a selection first, then full screen. A menu of the canvas that has its own Esc closes itself first and prevents the default.
  doc.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented || !isFull()) return;
    event.preventDefault();
    if (options.clearSelection()) return;
    leave();
  });

  return {
    setPercent(n: number): void {
      if (percent) percent.textContent = Math.round(n) + "%";
    },
    isFull,
    exit: leave,
  };
}
