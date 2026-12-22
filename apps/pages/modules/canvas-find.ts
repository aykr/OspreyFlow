// The library's canvas find (UX foundations 1.7.0, 0.7.6 item S.8, owner decision D-112; `packages/themes/govuk/ui/canvasFind.njk`): find an
// item on a canvas, after the frozen v8 prototype's `graph.html` `.gfind` and its script (~1285).
//
//   closed          the server's GET form is hidden behind the open button ("Find on the graph", `aria-expanded`, `aria-controls` the form)
//   open            the button opens the form and goes, the focus in the box; Close and Previous/Next are shown with it
//   asking          Find (or Enter) sends `canvas-find` on the root, `detail.query` and `detail.answer(labels)`, the page answering with the
//                   matches' labels in order, at once; the first is shown (`canvas-find-show`: `detail.index`, `detail.label`) and the result
//                   is said in the status line, in the page's words: none ({q}), one ({label}), many ({n}, {i}, {label}); an empty box is
//                   told what to type. No page answering: the form goes to the server as it does with scripts off.
//   stepping        Enter again with the same words, or Next, goes to the next match; Shift+Enter or Previous to the one before; wrapping.
//                   Previous and Next are shown only with more than one match.
//   Esc             anywhere in the form, or Close: the form closes and is cleared, the button comes back with the focus on it. The Esc is
//                   taken (it does not also reach the canvas, as the prototype's `stopPropagation`).
// Nothing moves. A page with no `[data-canvas-find]` gets nothing. It makes no request of its own.

interface Asked {
  query: string;
  answer: (labels: string[]) => void;
}

const fill = (words: string, values: Record<string, string | number>): string => words.replace(/\{(\w+)\}/g, (all, k: string) => (k in values ? String(values[k]) : all));

/** Turns one server-drawn find into its scripted form. */
export function mountCanvasFind(root: HTMLElement): void {
  const open = root.querySelector<HTMLButtonElement>(".app-canvas-find__open");
  const form = root.querySelector<HTMLFormElement>("form");
  const box = form?.querySelector<HTMLInputElement>("input[type=search]") ?? null;
  const status = form?.querySelector<HTMLElement>("[role=status]") ?? null;
  const close = form?.querySelector<HTMLButtonElement>(".app-canvas-find__close") ?? null;
  if (open === null || form === null || box === null || status === null || close === null || root.hasAttribute("data-canvas-find-mounted")) return;
  root.setAttribute("data-canvas-find-mounted", "");
  const steps = Array.from(form.querySelectorAll<HTMLButtonElement>(".app-canvas-find__step"));
  const word = (name: string): string => root.getAttribute(`data-word-${name}`) ?? "";

  let asked = "";
  let found: string[] = [];
  let at = 0;

  const say = (text: string): void => {
    status.textContent = text;
  };
  const showSteps = (): void => {
    for (const s of steps) s.hidden = found.length < 2;
  };
  const show = (index: number): void => {
    at = (index + found.length) % found.length;
    const label = found[at] ?? "";
    root.dispatchEvent(new CustomEvent("canvas-find-show", { detail: { index: at, label } }));
    say(found.length === 1 ? fill(word("one"), { label }) : fill(word("many"), { n: found.length, i: at + 1, label }));
  };
  const reset = (): void => {
    asked = "";
    found = [];
    at = 0;
    showSteps();
  };
  const setOpen = (on: boolean): void => {
    form.hidden = !on;
    open.hidden = on;
    open.setAttribute("aria-expanded", String(on));
    if (on) box.focus();
    else {
      box.value = "";
      say("");
      reset();
      open.focus();
    }
  };

  form.hidden = true;
  open.hidden = false;
  close.hidden = false;
  open.addEventListener("click", () => setOpen(true));
  close.addEventListener("click", () => setOpen(false));
  for (const s of steps) s.addEventListener("click", () => found.length > 0 && show(at + Number(s.getAttribute("data-step"))));

  form.addEventListener("submit", (event) => {
    const query = box.value.trim();
    if (query !== "" && query === asked && found.length > 0) {
      event.preventDefault();
      show(at + 1);
      return;
    }
    if (query === "") {
      event.preventDefault();
      reset();
      say(word("empty"));
      return;
    }
    const reply: { labels: string[] | null } = { labels: null };
    const detail: Asked = {
      query,
      answer: (given) => {
        reply.labels = given.slice();
      },
    };
    root.dispatchEvent(new CustomEvent("canvas-find", { detail }));
    if (reply.labels === null) return; // No page answered: the form goes to the server.
    event.preventDefault();
    asked = query;
    found = reply.labels;
    showSteps();
    if (found.length === 0) say(fill(word("none"), { q: query }));
    else show(0);
  });
  box.addEventListener("input", () => {
    if (box.value.trim() !== asked) reset();
  });
  form.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === "Enter" && event.shiftKey && event.target === box && found.length > 0 && box.value.trim() === asked) {
      event.preventDefault();
      show(at - 1);
    }
  });
}

/** Every canvas find on the page. */
export function mountCanvasFinds(within: ParentNode = document): void {
  for (const root of Array.from(within.querySelectorAll<HTMLElement>("[data-canvas-find]"))) mountCanvasFind(root);
}

mountCanvasFinds();
