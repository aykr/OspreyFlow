// Admin › API register's map (0.7.7 item API-6; D-381): a little help on top of a page that already works with no script. Every square is a link
// to its route's page, and the list below the map holds every route. With a script, the squares take one Tab stop (a roving tab index), the
// arrow keys, Home and End move between the squares not dimmed, Enter follows the link (the browser's own), and the panel beside the map shows the
// details of the square under the pointer or in focus. It asks nothing of anyone, and reads only the attributes the page wrote on the squares.
const SQUARE = "a[data-api=square]";

function mount(): void {
  const map = document.querySelector<HTMLElement>("[data-api=map]");
  const panel = map?.querySelector<HTMLElement>("[data-api=panel]");
  if (!map || !panel) return;
  const all = [...map.querySelectorAll<HTMLAnchorElement>(SQUARE)];
  const live = (): HTMLAnchorElement[] => all.filter((a) => !a.classList.contains("app-api-sq--off"));
  let held = false;

  const line = (strong: string, text: string): HTMLParagraphElement => {
    const p = document.createElement("p");
    const b = document.createElement("strong");
    b.textContent = strong;
    p.append(b, ` ${text}`);
    return p;
  };
  const show = (a: HTMLAnchorElement | undefined): void => {
    panel.replaceChildren();
    if (!a) {
      const h = document.createElement("h3");
      h.textContent = panel.getAttribute("data-empty") ?? "";
      panel.append(h);
      return;
    }
    const where = document.createElement("p");
    where.className = "govuk-body-s";
    where.textContent = a.dataset["area"] ?? "";
    const h = document.createElement("h3");
    h.textContent = a.dataset["summary"] ?? "";
    const way = document.createElement("p");
    const m = document.createElement("strong");
    m.textContent = a.dataset["method"] ?? "";
    const code = document.createElement("code");
    code.textContent = a.dataset["path"] ?? "";
    way.append(m, " ", code);
    const more = document.createElement("p");
    const link = document.createElement("a");
    link.href = a.href;
    link.textContent = "See everything about this route";
    more.append(link);
    panel.append(where, h, way, line("Right needed:", a.dataset["right"] ?? ""), line("Used by:", a.dataset["used"] ?? ""), more);
  };
  const pick = (a: HTMLAnchorElement, focus: boolean): void => {
    for (const s of all) s.classList.remove("app-api-sq--on");
    a.classList.add("app-api-sq--on");
    show(a);
    if (focus) {
      for (const s of all) s.tabIndex = -1;
      a.tabIndex = 0;
      a.focus();
    }
  };

  const first = live()[0];
  for (const s of all) s.tabIndex = s === first ? 0 : -1;
  panel.hidden = false;
  show(undefined);

  map.addEventListener("mouseover", (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>(SQUARE);
    if (a && !held) pick(a, false);
  });
  map.addEventListener("focusin", (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>(SQUARE);
    if (a) pick(a, false);
  });
  document.addEventListener("click", (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>(SQUARE);
    held = a !== null;
  });
  map.addEventListener("keydown", (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>(SQUARE);
    if (!a) return;
    const squares = live();
    const at = squares.indexOf(a);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const dir = e.key === "ArrowDown" ? 1 : -1;
      const r = a.getBoundingClientRect();
      let best: HTMLAnchorElement | undefined;
      let bestScore = Infinity;
      for (const b of squares) {
        const q = b.getBoundingClientRect();
        const dy = (q.top - r.top) * dir;
        if (dy < 6) continue;
        const score = dy * 4 + Math.abs(q.left - r.left);
        if (score < bestScore) {
          bestScore = score;
          best = b;
        }
      }
      if (best) {
        e.preventDefault();
        pick(best, true);
      }
      return;
    }
    const target = e.key === "ArrowRight" ? squares[Math.min(squares.length - 1, at + 1)] : e.key === "ArrowLeft" ? squares[Math.max(0, at - 1)] : e.key === "Home" ? squares[0] : e.key === "End" ? squares[squares.length - 1] : undefined;
    if (target) {
      e.preventDefault();
      pick(target, true);
    }
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
else mount();
