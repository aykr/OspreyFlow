/**
 * The library's `toolsPanel` pattern (UX foundations 1.7.0; 0.7.6 item S.8, owner decision D-112: "toolsPanel (Word-style)"): a canvas's
 * tools in labelled groups, in one slim row under the bar, after the frozen v8 prototype's ribbon (`graph.html`'s `.toolsm .menu.ribbon`:
 * Show, Arrange, Links, Files, Graph, each group's name before its buttons). Drawn by the GOV.UK pack as a native disclosure (`details`):
 * its links work with scripts off; its actions and toggles, which need a script, are drawn hidden. `modules/tools-panel.ts` makes the row
 * a toolbar (`role="toolbar"`) with one tab stop, moved by the arrow keys.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - scripts off: a link missing, an action or toggle shown that cannot work, a group of actions only shown, a panel of actions only shown -> TP1
 *  - a group without its name (its label not naming it), or the row not named by the summary                                           -> TP2
 *  - scripts on: the row not a toolbar, the actions not shown, more than one tab stop                                                   -> TP3
 *  - ArrowRight/ArrowLeft/Home/End not moving among the tools (wrapping, across groups)                                                 -> TP4
 *  - Esc not closing the panel and returning the focus to its button                                                                     -> TP5
 *  - a toggle not flipping aria-pressed, or an action not reaching the page                                                             -> TP6
 *  - the closed and the open panel not accessible                                                                                        -> TP7
 *  - any movement outside `prefers-reduced-motion: no-preference`                                                                        -> TP8
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { click, drawn, key, scriptsOff, scriptsOn, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "toolsPanel.json"), "utf8")) as { params: Record<string, unknown> }).params;
const load = () => import("../../modules/tools-panel.js");
const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

afterEach(() => {
  vi.unstubAllGlobals();
});

const shown = (el: Element): boolean => el.closest("[hidden]") === null;

async function panel(body = drawn("toolsPanel", SAMPLE)) {
  const { doc, win } = await scriptsOn(body, load);
  const details = doc.querySelector<HTMLDetailsElement>("details[data-tools-panel]");
  const bar = doc.querySelector<HTMLElement>("[role=toolbar]");
  if (details === null || bar === null) throw new Error("no panel or no toolbar");
  const summary = details.querySelector("summary") as HTMLElement;
  const tools = (): HTMLElement[] => Array.from(bar.querySelectorAll<HTMLElement>(".app-tools-panel__item")).filter(shown);
  return { doc, win, details, summary, bar, tools };
}

describe("toolsPanel with scripts off", () => {
  it("TP1: the links are shown in their groups; the actions and toggles, which need a script, are not; a panel of actions only is not shown", () => {
    const doc = scriptsOff(drawn("toolsPanel", SAMPLE));
    const details = doc.querySelector("details");
    expect(details?.hasAttribute("hidden")).toBe(false);
    expect(details?.hasAttribute("open")).toBe(false);
    expect(details?.querySelector("summary")?.textContent?.trim()).toBe("Tools");
    const links = Array.from(doc.querySelectorAll("a.app-tools-panel__item")).filter(shown).map((a) => [a.textContent?.trim(), a.getAttribute("href")]);
    expect(links).toEqual([["Add files", "/sample/add-files"]]);
    const buttons = Array.from(doc.querySelectorAll("button.app-tools-panel__item"));
    expect(buttons.length).toBe(8);
    for (const b of buttons) expect(shown(b), b.textContent ?? "").toBe(false);
    const groups = Array.from(doc.querySelectorAll(".app-tools-panel__group")).filter(shown).map((g) => g.querySelector(".app-tools-panel__label")?.textContent?.trim());
    expect(groups).toEqual(["Files"]);
    expect(doc.querySelector("[role=toolbar]")).toBeNull();
    const onlyActions = scriptsOff(drawn("toolsPanel", { ...SAMPLE, groups: [{ label: "Graph", items: [{ text: "Clear the graph", action: "clear-graph" }] }] }));
    expect(onlyActions.querySelector("details")?.hasAttribute("hidden")).toBe(true);
    const open = scriptsOff(drawn("toolsPanel", { ...SAMPLE, open: true }));
    expect(open.querySelector("details")?.hasAttribute("open")).toBe(true);
  });

  it("TP2: each group is named by its own label, and the row by the panel's button", () => {
    const doc = scriptsOff(drawn("toolsPanel", SAMPLE));
    const groups = Array.from(doc.querySelectorAll(".app-tools-panel__group"));
    expect(groups.length).toBe(5);
    for (const g of groups) {
      expect(g.getAttribute("role")).toBe("group");
      const label = doc.getElementById(g.getAttribute("aria-labelledby") ?? "");
      expect(label).not.toBeNull();
      expect(g.contains(label)).toBe(true);
    }
    expect(groups.map((g) => doc.getElementById(g.getAttribute("aria-labelledby") ?? "")?.textContent?.trim())).toEqual(["Show", "Arrange", "Links", "Files", "Graph"]);
    const row = doc.querySelector(".app-tools-panel__ribbon");
    expect(doc.getElementById(row?.getAttribute("aria-labelledby") ?? "")?.textContent?.trim()).toBe("Tools");
  });
});

describe("toolsPanel with scripts on", () => {
  it("TP3: the row is a toolbar named Tools; every tool shown; one tab stop, the first tool", async () => {
    const { doc, bar, tools } = await panel();
    expect(doc.getElementById(bar.getAttribute("aria-labelledby") ?? "")?.textContent?.trim()).toBe("Tools");
    expect(tools().map((t) => t.textContent?.trim())).toEqual([
      "Communities", "Ranking", "Labels", "Icons", "Grid", "Show links among all", "Add files", "Export the chart", "Clear the graph",
    ]);
    expect(bar.querySelectorAll(".app-tools-panel__group[hidden]").length).toBe(0);
    expect(tools().filter((t) => t.tabIndex === 0).map((t) => t.textContent?.trim())).toEqual(["Communities"]);
    expect(tools().filter((t) => t.tabIndex !== 0).every((t) => t.tabIndex === -1)).toBe(true);
    expect(doc.querySelector("details[data-tools-panel]")?.hasAttribute("hidden")).toBe(false);
  });

  it("TP4: ArrowRight, ArrowLeft, Home and End move among the tools across the groups, wrapping, carrying the one tab stop", async () => {
    const { doc, details, tools } = await panel();
    details.open = true;
    tools()[0]?.focus();
    const at = (): string => doc.activeElement?.textContent?.trim() ?? "";
    expect(key(doc, "ArrowRight").defaultPrevented).toBe(true);
    expect(at()).toBe("Ranking");
    key(doc, "ArrowRight");
    key(doc, "ArrowRight");
    key(doc, "ArrowRight");
    expect(at()).toBe("Grid");
    key(doc, "End");
    expect(at()).toBe("Clear the graph");
    key(doc, "ArrowRight");
    expect(at()).toBe("Communities");
    key(doc, "ArrowLeft");
    expect(at()).toBe("Clear the graph");
    key(doc, "Home");
    expect(at()).toBe("Communities");
    key(doc, "ArrowLeft");
    key(doc, "ArrowLeft");
    expect(at()).toBe("Export the chart");
    expect(tools().filter((t) => t.tabIndex === 0)).toEqual([doc.activeElement]);
    // Up and Down are left to the page (a horizontal toolbar).
    expect(key(doc, "ArrowDown").defaultPrevented).toBe(false);
  });

  it("TP5: Esc in the toolbar closes the panel and returns the focus to its button", async () => {
    const { doc, details, summary, tools } = await panel();
    details.open = true;
    tools()[3]?.focus();
    expect(key(doc, "Escape").defaultPrevented).toBe(true);
    expect(details.open).toBe(false);
    expect(doc.activeElement).toBe(summary);
  });

  it("TP6: a toggle flips aria-pressed when pressed; an action reaches the page's own listener by its data-action", async () => {
    const { doc, bar, tools } = await panel();
    const labels = tools().find((t) => t.textContent?.trim() === "Labels") as HTMLElement;
    const ranking = tools().find((t) => t.textContent?.trim() === "Ranking") as HTMLElement;
    expect(labels.getAttribute("aria-pressed")).toBe("true");
    expect(ranking.getAttribute("aria-pressed")).toBe("false");
    click(doc, labels);
    click(doc, ranking);
    expect(labels.getAttribute("aria-pressed")).toBe("false");
    expect(ranking.getAttribute("aria-pressed")).toBe("true");
    const grid = tools().find((t) => t.textContent?.trim() === "Grid") as HTMLElement;
    expect(grid.hasAttribute("aria-pressed")).toBe(false);
    const heard: string[] = [];
    bar.addEventListener("click", (e) => heard.push((e.target as HTMLElement).getAttribute("data-action") ?? ""));
    click(doc, grid);
    expect(heard).toEqual(["grid"]);
    expect(grid.hasAttribute("aria-pressed")).toBe(false);
  });

  it("TP7: the closed and the open panel are accessible", async () => {
    const { doc, details } = await panel();
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
    details.open = true;
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});

describe("toolsPanel's look", () => {
  it("TP8: nothing of the panel moves outside (prefers-reduced-motion: no-preference); a pressed toggle is drawn filled, not by colour of text alone", () => {
    const rules = [...CSS.matchAll(/([^{}]*app-tools-panel[^{}]*)\{([^{}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(/\b(transition|animation)[a-z-]*\s*:/.test(r[2] ?? ""), r[0]).toBe(false);
    const pressed = rules.find((r) => (r[1] ?? "").includes('[aria-pressed="true"]'));
    expect(pressed?.[2]).toMatch(/background:\s*#0b0c0c/);
  });
});
