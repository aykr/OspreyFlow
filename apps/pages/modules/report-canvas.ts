// The report canvas's editing script (0.7.5 group 6; the prototype's `reportcanvas` screen: blocks dragged and resized on a grid; R99:
// every action is also a button). Loaded in the editor alone, drawn only where the Conduit would let the person change the report, so a
// Viewer and the published read load no script. Plain TypeScript, no framework, no inline code.
//
//   the blocks            drawn where the grid puts them (twelve columns, a row is ROW pixels), each block its own section
//   a block's heading     dragged: the block moves, snapped to the grid
//   a block's corner      dragged: the block is resized, snapped to the grid
//   a block focused       the arrow keys move it one column or row; Shift with an arrow resizes it by one
//
// **It sends no request of its own.** Each gesture fills the block's own Place and size form and submits it, as a person pressing that
// form's button would, so the anti-forgery field, the route's limits, the rights and the refusals are the form's: the page is drawn
// again by the server, which says the outcome. After a keyboard move the same block is focused again (`sessionStorage`). Without this
// script the page is the stacked list with its forms (`report-canvas.njk`).

export {};

const ROW = 60;
const COLUMNS = 12;
const FOCUS_KEY = "ospreyflow.report-canvas.focus";

interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

function placeOf(block: HTMLElement): Place {
  const read = (name: string): number => Number(block.dataset[name] ?? "0");
  return { x: read("x"), y: read("y"), w: read("w"), h: read("h") };
}

/** A place kept inside the route's own limits: a column from 0, a width to the twelfth column, a row to 999, a height to 12. */
function kept(p: Place): Place {
  const w = clamp(p.w, 1, COLUMNS);
  const x = clamp(p.x, 0, COLUMNS - w);
  return { x, y: clamp(p.y, 0, 999), w, h: clamp(p.h, 1, 12) };
}

/** A block's box, as the four custom properties `plain.css` reads for its left, width, top and height (ADR-152 decision 3, listed in
 * `glass-shared/src/PATTERNS.md`): this function and `setReportCanvasHeight` are the module's only style writes. */
function setReportBlockBox(block: HTMLElement, box: { left: string; width: string; top: string; height: string }): void {
  block.style.setProperty("--report-block-left", box.left);
  block.style.setProperty("--report-block-width", box.width);
  block.style.setProperty("--report-block-top", box.top);
  block.style.setProperty("--report-block-height", box.height);
}

/** The canvas's height, one custom property `plain.css` reads. */
function setReportCanvasHeight(canvas: HTMLElement, height: string): void {
  canvas.style.setProperty("--report-canvas-height", height);
}

function draw(block: HTMLElement, p: Place): void {
  setReportBlockBox(block, { left: `${(p.x / COLUMNS) * 100}%`, width: `${(p.w / COLUMNS) * 100}%`, top: `${p.y * ROW}px`, height: `${p.h * ROW}px` });
}

function fit(canvas: HTMLElement, blocks: HTMLElement[]): void {
  const bottom = blocks.reduce((max, b) => {
    const p = placeOf(b);
    return Math.max(max, p.y + p.h);
  }, 0);
  setReportCanvasHeight(canvas, `${(bottom + 1) * ROW}px`);
}

/** Fills the block's own Place and size form and submits it. */
function send(block: HTMLElement, p: Place): void {
  const form = document.querySelector<HTMLFormElement>(`form[data-place-form="${CSS.escape(block.dataset["block"] ?? "")}"]`);
  if (!form) return;
  for (const name of ["x", "y", "w", "h"] as const) {
    const input = form.querySelector<HTMLInputElement>(`input[name="${name}"]`);
    if (input) input.value = String(p[name]);
  }
  try {
    sessionStorage.setItem(FOCUS_KEY, block.dataset["block"] ?? "");
  } catch {
    // A browser that keeps nothing: the page is drawn again, focus at its top.
  }
  form.requestSubmit();
}

function start(): void {
  const canvas = document.getElementById("report-canvas");
  if (!canvas) return;
  const blocks = Array.from(canvas.querySelectorAll<HTMLElement>("section.report-block[data-block]"));
  if (blocks.length === 0) return;
  canvas.dataset["canvas"] = "on";
  // A read is laid out on the grid and no more; the gestures are an editor's.
  const editing = canvas.dataset["editing"] === "yes";
  if (editing) document.getElementById("report-canvas-hint")?.removeAttribute("hidden");

  for (const block of blocks) {
    draw(block, placeOf(block));
    // The block's own content scrolls inside it, so the corner stays at the corner.
    const body = document.createElement("div");
    body.className = "report-block-body";
    while (block.firstChild) body.appendChild(block.firstChild);
    block.appendChild(body);
    if (!editing) continue;
    block.tabIndex = 0;
    // The block's forms are folded away on the canvas (open in the page's own markup, so a browser without this script has them);
    // the summary, by keyboard, opens them again.
    block.querySelector<HTMLDetailsElement>("details.report-actions")?.removeAttribute("open");
    const handle = document.createElement("span");
    handle.className = "report-resize";
    handle.setAttribute("aria-hidden", "true");
    block.appendChild(handle);

    const heading = block.querySelector<HTMLElement>("h2");
    const gesture = (target: HTMLElement, resizing: boolean): void => {
      target.addEventListener("pointerdown", (down: PointerEvent) => {
        if (down.button !== 0) return;
        down.preventDefault();
        target.setPointerCapture(down.pointerId);
        const from = placeOf(block);
        const unit = canvas.clientWidth / COLUMNS;
        let now = from;
        const move = (e: PointerEvent): void => {
          const dx = Math.round((e.clientX - down.clientX) / unit);
          const dy = Math.round((e.clientY - down.clientY) / ROW);
          now = kept(resizing ? { ...from, w: from.w + dx, h: from.h + dy } : { ...from, x: from.x + dx, y: from.y + dy });
          draw(block, now);
        };
        const up = (): void => {
          target.removeEventListener("pointermove", move);
          target.removeEventListener("pointerup", up);
          if (now.x !== from.x || now.y !== from.y || now.w !== from.w || now.h !== from.h) send(block, now);
        };
        target.addEventListener("pointermove", move);
        target.addEventListener("pointerup", up);
      });
    };
    if (heading) gesture(heading, false);
    gesture(handle, true);

    block.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.target !== block) return;
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!step) return;
      e.preventDefault();
      const from = placeOf(block);
      const next = kept(e.shiftKey ? { ...from, w: from.w + step[0]!, h: from.h + step[1]! } : { ...from, x: from.x + step[0]!, y: from.y + step[1]! });
      if (next.x !== from.x || next.y !== from.y || next.w !== from.w || next.h !== from.h) send(block, next);
    });
  }
  fit(canvas, blocks);

  let again: string | null = null;
  try {
    again = sessionStorage.getItem(FOCUS_KEY);
    sessionStorage.removeItem(FOCUS_KEY);
  } catch {
    again = null;
  }
  if (again) blocks.find((b) => b.dataset["block"] === again)?.focus();
}

start();
