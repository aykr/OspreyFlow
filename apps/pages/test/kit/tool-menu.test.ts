/**
 * The library's `toolMenu` pattern (0.7.6 F12, ADR-155 decision 2: "menus for the rest"; owner decision D-048): the one menu on a canvas's
 * toolbar that holds its less-used tools, opened from its own button. Drawn by the GOV.UK pack as a native disclosure (`details`) holding a
 * list: its links work with scripts off, and its action buttons (which need a script) are drawn hidden. `modules/tool-menu.ts` replaces the
 * disclosure with a button (`aria-haspopup="menu"`, `aria-expanded`, `aria-controls`) and the same list as a menu.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - scripts off: the links not all there as a plain list, an action shown that cannot work, a menu with only actions shown     -> TM1
 *  - scripts on: the disclosure left beside the button, the button without its three attributes, the menu not hidden at first    -> TM2
 *  - opening not setting `aria-expanded` and showing the menu, nor putting the focus on its first item                           -> TM3
 *  - ArrowDown/ArrowUp/Home/End not moving among the items (hidden ones skipped, wrapping)                                       -> TM4
 *  - Esc not closing it, or the focus not returned to the button                                                                 -> TM5
 *  - Tab out, a press outside, or the button pressed again not closing it, or `aria-expanded` not following                      -> TM6
 *  - choosing an item not closing it with the focus on the button (unless the item moved it)                                     -> TM7
 *  - the closed and the open menu not accessible                                                                                 -> TM8
 *  - any movement of the menu outside `prefers-reduced-motion: no-preference`, or a movement longer than 200 ms                  -> TM9
 *  - two menus on a page interfering (one open closes the other)                                                                 -> TM10
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { click, drawn, key, scriptsOff, scriptsOn, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "toolMenu.json"), "utf8")) as { params: Record<string, unknown> }).params;
const load = () => import("../../modules/tool-menu.js");
const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

afterEach(() => {
  vi.unstubAllGlobals();
});

async function menu(body = drawn("toolMenu", SAMPLE)) {
  const { doc, win } = await scriptsOn(body, load);
  const button = doc.querySelector<HTMLButtonElement>("button[aria-haspopup=menu]");
  const list = doc.querySelector<HTMLElement>("[role=menu]");
  if (button === null || list === null) throw new Error("no button or no menu");
  const items = (): HTMLElement[] => Array.from(list.querySelectorAll<HTMLElement>("[role=menuitem]")).filter((i) => i.closest("[hidden]") === null);
  const open = (): void => click(doc, button);
  return { doc, win, button, list, items, open };
}

describe("toolMenu with scripts off", () => {
  it("TM1: the links are a plain list in a disclosure; the actions, which need a script, are not shown; a menu of actions only is not shown", () => {
    const doc = scriptsOff(drawn("toolMenu", SAMPLE));
    const details = doc.querySelector("details");
    expect(details).not.toBeNull();
    expect(details?.hasAttribute("hidden")).toBe(false);
    expect(details?.querySelector("summary")?.textContent?.trim()).toBe("Tools");
    const links = Array.from(doc.querySelectorAll("li:not([hidden]) a")).map((a) => [a.textContent?.trim(), a.getAttribute("href")]);
    expect(links).toEqual([
      ["The same figures as tables, on the Timeline page", "/sample/timeline"],
      ["Provenance", "/sample/provenance"],
    ]);
    const actions = Array.from(doc.querySelectorAll("button[data-action]"));
    expect(actions.map((b) => b.textContent?.trim())).toEqual(["Export the chart", "Clear the graph"]);
    for (const a of actions) expect(a.closest("li")?.hasAttribute("hidden")).toBe(true);
    expect(doc.querySelector("button[aria-haspopup]")).toBeNull();
    const onlyActions = scriptsOff(drawn("toolMenu", { ...SAMPLE, items: [{ text: "Clear the graph", action: "clear-graph" }] }));
    expect(onlyActions.querySelector("details")?.hasAttribute("hidden")).toBe(true);
  });
});

describe("toolMenu with scripts on", () => {
  it("TM2: a button with aria-haspopup, aria-expanded false and aria-controls the menu replaces the disclosure; the menu is hidden; the actions are shown", async () => {
    const { doc, button, list } = await menu();
    expect(doc.querySelector("details")).toBeNull();
    expect(doc.querySelector("summary")).toBeNull();
    expect(button.getAttribute("type")).toBe("button");
    expect(button.textContent).toContain("Tools");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe(list.id);
    expect(doc.getElementById(list.id)).toBe(list);
    expect(list.hidden).toBe(true);
    expect(list.getAttribute("aria-labelledby")).toBe(button.id);
    const all = Array.from(list.querySelectorAll("[role=menuitem]")).map((i) => i.textContent?.trim());
    expect(all).toEqual(["The same figures as tables, on the Timeline page", "Provenance", "Export the chart", "Clear the graph"]);
    expect(list.querySelectorAll("li:not([role=none])").length).toBe(0);
    expect(list.querySelector("[hidden]")).toBeNull();
  });

  it("TM3: pressing the button sets aria-expanded, shows the menu and puts the focus on its first item", async () => {
    const { doc, button, list, items, open } = await menu();
    button.focus();
    open();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(list.hidden).toBe(false);
    expect(doc.activeElement).toBe(items()[0]);
  });

  it("TM4: the arrows, Home and End move among the items, wrapping; ArrowDown on the closed button opens it on the first, ArrowUp on the last", async () => {
    const { doc, button, items, open } = await menu();
    open();
    const names = (): string => doc.activeElement?.textContent?.trim() ?? "";
    expect(key(doc, "ArrowDown").defaultPrevented).toBe(true);
    expect(names()).toBe("Provenance");
    key(doc, "End");
    expect(names()).toBe("Clear the graph");
    key(doc, "ArrowDown");
    expect(names()).toBe("The same figures as tables, on the Timeline page");
    key(doc, "ArrowUp");
    expect(names()).toBe("Clear the graph");
    key(doc, "Home");
    expect(doc.activeElement).toBe(items()[0]);
    // A hidden item is skipped.
    (items()[1] as HTMLElement).closest("li")?.setAttribute("hidden", "");
    key(doc, "ArrowDown");
    expect(names()).toBe("Export the chart");
    key(doc, "Escape");
    expect(doc.activeElement).toBe(button);
    key(doc, "ArrowDown");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(doc.activeElement).toBe(items()[0]);
    key(doc, "Escape");
    key(doc, "ArrowUp");
    expect(doc.activeElement).toBe(items()[items().length - 1]);
  });

  it("TM5: Esc closes the menu and the focus returns to the button", async () => {
    const { doc, button, list, open } = await menu();
    open();
    expect(key(doc, "Escape").defaultPrevented).toBe(true);
    expect(list.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(doc.activeElement).toBe(button);
    // Esc with the menu closed is the page's own (it must not be taken).
    expect(key(doc, "Escape").defaultPrevented).toBe(false);
  });

  it("TM6: Tab out, a press outside and the button pressed again close it, and aria-expanded follows", async () => {
    const { doc, win, button, list, open } = await menu();
    open();
    expect(key(doc, "Tab").defaultPrevented).toBe(false);
    expect(list.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(doc.activeElement).toBe(button);
    open();
    // A press outside (the focus not yet moved, as a pointer's press comes before it) closes it, and does not take the focus.
    doc.getElementById("after")?.dispatchEvent(new win.Event("pointerdown", { bubbles: true }));
    expect(list.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(doc.activeElement).not.toBe(button);
    open();
    open();
    expect(list.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    // A press inside it does not close it.
    open();
    list.dispatchEvent(new win.Event("pointerdown", { bubbles: true }));
    expect(list.hidden).toBe(false);
  });

  it("TM7: choosing an item closes the menu with the focus on the button; an item that moved the focus keeps it there", async () => {
    const { doc, button, list, items, open } = await menu();
    open();
    const act = items().find((i) => i.textContent?.trim() === "Export the chart") as HTMLElement;
    let done = 0;
    act.addEventListener("click", () => {
      done += 1;
    });
    act.focus();
    click(doc, act);
    expect(done).toBe(1);
    expect(list.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(doc.activeElement).toBe(button);
    open();
    const clear = items().find((i) => i.textContent?.trim() === "Clear the graph") as HTMLElement;
    clear.addEventListener("click", () => (doc.getElementById("after") as HTMLElement).focus());
    clear.focus();
    click(doc, clear);
    expect(list.hidden).toBe(true);
    expect(doc.activeElement?.id).toBe("after");
    // Space on a link item chooses it, as on a menu item.
    open();
    const link = items()[0] as HTMLElement;
    let spaced = 0;
    link.addEventListener("click", (e) => {
      e.preventDefault();
      spaced += 1;
    });
    key(doc, " ");
    expect(spaced).toBe(1);
  });

  it("TM8: the closed and the open menu are accessible", async () => {
    const { doc, open } = await menu();
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
    open();
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });

  it("TM10: two menus on a page: opening one closes the other, and each keeps its own button and list", async () => {
    const second = { ...SAMPLE, id: "other-tools", label: "More" };
    const { doc } = await scriptsOn(drawn("toolMenu", SAMPLE) + drawn("toolMenu", second), load);
    const buttons = Array.from(doc.querySelectorAll<HTMLButtonElement>("button[aria-haspopup=menu]"));
    expect(buttons.length).toBe(2);
    click(doc, buttons[0] as HTMLElement);
    click(doc, buttons[1] as HTMLElement);
    expect(buttons[0]?.getAttribute("aria-expanded")).toBe("false");
    expect(buttons[1]?.getAttribute("aria-expanded")).toBe("true");
    expect(buttons[0]?.getAttribute("aria-controls")).not.toBe(buttons[1]?.getAttribute("aria-controls"));
  });
});

describe("toolMenu's movement", () => {
  /** The rules of `plain.css` that name `.app-tool-menu` and move something, with the at-rule each sits in. */
  const moving = (css: string): { rule: string; media: string | null }[] => {
    const found: { rule: string; media: string | null }[] = [];
    const walk = (text: string, media: string | null): void => {
      let i = 0;
      while (i < text.length) {
        const open = text.indexOf("{", i);
        if (open < 0) return;
        const head = text.slice(i, open).replace(/\/\*[\s\S]*?\*\//g, "").trim();
        let depth = 1;
        let j = open + 1;
        while (j < text.length && depth > 0) {
          if (text[j] === "{") depth += 1;
          if (text[j] === "}") depth -= 1;
          j += 1;
        }
        const body = text.slice(open + 1, j - 1);
        if (head.startsWith("@media")) walk(body, head);
        else if (head.startsWith("@keyframes")) {
          // The keyframes only say what the movement is; a rule that uses them is what moves, and is the one checked.
        } else if (head.includes("app-tool-menu") && /\b(transition|animation)[a-z-]*\s*:/.test(body)) found.push({ rule: `${head} { ${body} }`, media });
        i = j;
      }
    };
    walk(css, null);
    return found;
  };

  it("TM9: the menu moves only under (prefers-reduced-motion: no-preference), and for no more than 200 ms", () => {
    const found = moving(CSS);
    expect(found.length).toBeGreaterThan(0);
    expect(CSS).toContain("@keyframes app-tool-menu-in");
    for (const f of found) expect(f.media, f.rule).toContain("prefers-reduced-motion: no-preference");
    for (const f of found) for (const m of f.rule.matchAll(/(\d+(?:\.\d+)?)(m?s)\b/g)) expect((m[2] === "s" ? 1000 : 1) * Number(m[1]), f.rule).toBeLessThanOrEqual(200);
  });

  it("TM9b: the check finds a movement outside the media query", () => {
    const bad = ".app-tool-menu__list { animation: app-tool-menu-in 120ms; }";
    expect(moving(bad).every((f) => f.media === null)).toBe(true);
    const ok = "@media (prefers-reduced-motion: no-preference) { .app-tool-menu__list { animation: x 120ms; } }";
    expect(moving(ok)[0]?.media).toContain("no-preference");
  });
});
