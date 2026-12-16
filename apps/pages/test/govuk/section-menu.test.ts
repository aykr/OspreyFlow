/**
 * The section menu, one component for every place (UX foundations, pattern 7; uxf 004; the full comparison report of 13 December 2026: "a
 * different menu per section"). The menu on Load data, Rules and alerts and the Reports pages is the pack's `ui/sideNav.njk`, fed by
 * `server/views/loadDataNav.ts`, `rulesAndAlertsNav.ts` and `reportsNav.ts`; the current leaf is said and marked, not linked. The Admin
 * sections have no side menu by the 6 December prototype's ruling (the way back and the group's caption; the sections are listed on the
 * index alone), so they are not a case of this pattern.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a page template draws a side menu of its own (the pack's class, or a navigation of its own named for a side menu)  -> SM1
 *  - the scan passing on a template that does                                                                          -> SM2 (red on planted templates)
 *  - a place's menu without its current leaf marked `aria-current="page"` and not linked                               -> SM3
 *
 * Findings left for the pages' owners, which this pattern cannot fix without their pages (see outbox/004_pattern7_done.md): the alert
 * queue with no case chosen draws only its own two leaves, because the rules, watches and Reports pages answer 404 with no case; and
 * the in-page tab rows (search, Cases, Maps and sites, the timeline's views) are drawn by their own templates (pattern 9's ground).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

import { RULES_AND_ALERTS_LABEL } from "../../server/views/rulesAndAlertsNav.js";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** A template (outside the pack) that draws the side menu's own markup: its class, or a `<nav>` named for a side menu/section menu. */
export function ownSideMenus(source: string): string[] {
  return source.split("\n").filter((line) => /app-side-nav|<nav[^>]*class="[^"]*(side|section)-?(nav|menu)/.test(line)).map((line) => line.trim().slice(0, 120));
}

function njkFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? njkFiles(path) : path.endsWith(".njk") ? [path] : [];
  });
}

/** The current leaves of a menu in a page: the marked ones, and whether each is a link. */
export function currentLeaves(html: string): { text: string; linked: boolean }[] {
  const doc = new JSDOM(html).window.document;
  return Array.from(doc.querySelectorAll(".app-side-nav [aria-current='page']")).map((el) => ({ text: (el.textContent ?? "").trim(), linked: el.tagName === "A" }));
}

describe("the section menu", () => {
  it("SM1: no page template draws a side menu of its own: the pack's sideNav is the one", () => {
    const files = [...njkFiles(join(PAGES, "tree-govuk")), ...njkFiles(join(PAGES, "views"))];
    expect(files.flatMap((f) => ownSideMenus(readFileSync(f, "utf8")).map((l) => `${f.replace(PAGES, "")}: ${l}`))).toEqual([]);
  });

  it("SM2: the scan is red on planted templates", () => {
    expect(ownSideMenus('<nav class="app-side-nav" aria-label="Menu">')).toHaveLength(1);
    expect(ownSideMenus('<nav class="admin-side-menu">')).toHaveLength(1);
    expect(ownSideMenus('{% call sideNav(placeTree) %}')).toHaveLength(0);
  });

  it("SM3: the current leaf is said, marked and not linked (the check is red on a linked current leaf)", () => {
    const menu = (current: string): string => `<nav class="app-side-nav" aria-label="${RULES_AND_ALERTS_LABEL}"><ul><li>${current}</li><li><a href="/x">Other</a></li></ul></nav>`;
    expect(currentLeaves(menu('<strong aria-current="page">Open alerts</strong>'))).toEqual([{ text: "Open alerts", linked: false }]);
    expect(currentLeaves(menu('<a aria-current="page" href="/alert-queue">Open alerts</a>'))).toEqual([{ text: "Open alerts", linked: true }]);
  });
});
