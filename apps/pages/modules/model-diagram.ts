// The Domain model page's diagram (0.7.5): two enhancements that only save a press. The page does its job with this script never loaded:
// Organise, Back to columns by kind and Inspect the changes in the diagram are GET forms with real buttons, and the diagram scrolls sideways
// in a box a keyboard can focus.
//
//   Inspect   marks the draft's changed types in yellow for a few seconds, then clears the marks, and puts the reader at the diagram
//             (scrolled to it, focus on it): on the page's own load when it was opened with the changes inspected, and in place when the
//             button is pressed (no reload). With no script the marks stay until the next load.
//
// Plain TypeScript, no framework, no inline code.

export {};

const SECONDS = 4;
const section = document.getElementById("model-diagram");

function mark(on: boolean): void {
  if (section === null) return;
  for (const node of Array.from(section.querySelectorAll<SVGGElement>("g[data-changed]"))) {
    const existing = node.querySelector(".model-diagram__mark");
    if (on && existing === null) {
      const box = node.querySelector<SVGRectElement>(".model-diagram__box");
      if (box === null) continue;
      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("class", "model-diagram__mark");
      rect.setAttribute("x", String(Number(box.getAttribute("x")) - 6));
      rect.setAttribute("y", String(Number(box.getAttribute("y")) - 6));
      // Six pixels round the box, whatever its size (a box grows to hold its links to itself: 0.7.6 UX05).
      rect.setAttribute("width", String(Number(box.getAttribute("width")) + 12));
      rect.setAttribute("height", String(Number(box.getAttribute("height")) + 12));
      node.insertBefore(rect, box);
    } else if (!on && existing !== null) {
      existing.remove();
    }
  }
}

let timer: number | undefined;

function inspect(): void {
  if (section === null) return;
  mark(true);
  section.scrollIntoView({ block: "start" });
  section.focus();
  if (timer !== undefined) window.clearTimeout(timer);
  timer = window.setTimeout(() => mark(false), SECONDS * 1000);
}

if (section !== null) {
  if (section.hasAttribute("data-inspect")) inspect();
  const button = document.querySelector<HTMLButtonElement>("button[data-inspect-changes]");
  button?.addEventListener("click", (event) => {
    // In place: no reload, so the reader keeps their place and the marks clear by themselves.
    event.preventDefault();
    inspect();
  });
}
