/**
 * The library's `sideNav`, an item's second line (UX foundations 1.14.0; 0.7.6 F5; the frozen v9 prototype's side column of
 * conversations, "when · N questions" under each title): an item may carry `line`, a second line of words drawn under its own words, in
 * the item (a link, the current item or words alone). It is words in the page, never a colour or a drawn mark alone, so it is read as the
 * item is. The Ask page's use of it is `test/govuk/ask-page.test.ts` P5.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - an item's `line` not drawn, drawn outside its item, or drawn for an item that has none                      -> SN1
 *  - the line drawn by a style alone (generated content) or by a title attribute, so not read as words           -> SN2
 *  - the line inside the link or the current item's words a link text changes (the link goes on being the title) -> SN3
 *  - the sample's contract (`components/sideNav.json`) not showing the line                                      -> SN4
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

import { contractFolder } from "../../server/pack.js";
import { drawn } from "./atomDom.js";

const THEME = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk");
const CSS = readFileSync(join(THEME, "plain.css"), "utf8");

const NAV = {
  label: "Your conversations",
  groups: [
    {
      heading: "Your conversations",
      items: [
        { text: "Which berths does the ledger name?", href: "/c/1", line: "Today · 2 questions" },
        { text: "What did the debrief say?", line: "Yesterday · 1 question", current: true },
        { text: "Who is Vance linked to?", href: "/c/3" },
      ],
    },
  ],
};

const doc = (params: unknown): Document => new JSDOM(`<nav>${drawn("sideNav", params)}</nav>`).window.document;

describe("sideNav: an item's second line (F5)", () => {
  it("SN1: a line is drawn in its item, under the item's words, and an item with none draws none", () => {
    const items = Array.from(doc(NAV).querySelectorAll(".app-side-nav li"));
    expect(items).toHaveLength(3);
    expect(items[0]?.querySelector("[data-side-nav-line]")?.textContent).toBe("Today · 2 questions");
    expect(items[1]?.querySelector("[data-side-nav-line]")?.textContent).toBe("Yesterday · 1 question");
    expect(items[2]?.querySelector("[data-side-nav-line]")).toBeNull();
    // Under the words: the line follows the title in the item's own text.
    expect(items[0]?.textContent?.replace(/\s+/g, " ").trim()).toBe("Which berths does the ledger name? Today · 2 questions");
    // The current item is still said and not linked; the line is in it.
    expect(items[1]?.querySelector("strong[aria-current=page]")?.textContent).toContain("Yesterday · 1 question");
    expect(items[1]?.querySelector("a")).toBeNull();
  });

  it("SN2: the line is words in the page (not generated content, a title attribute or hidden from a screen reader)", () => {
    const line = doc(NAV).querySelector("[data-side-nav-line]");
    expect(line?.getAttribute("aria-hidden")).toBeNull();
    expect(line?.getAttribute("title")).toBeNull();
    const rule = /\.app-side-nav__line[^{]*\{([^}]*)\}/.exec(CSS)?.[1] ?? "";
    expect(rule).not.toBe("");
    expect(rule).toMatch(/display:\s*block/);
    expect(CSS).not.toMatch(/\.app-side-nav__line[^{]*::?(?:before|after)/);
    expect(rule).not.toMatch(/content:/);
  });

  it("SN3: the link goes on being the title, and the line is its own element after it, in the link's words", () => {
    const link = doc(NAV).querySelector(".app-side-nav li a");
    expect(link?.textContent?.replace(/\s+/g, " ").trim()).toBe("Which berths does the ledger name? Today · 2 questions");
    expect(link?.querySelector("[data-side-nav-line]")?.previousSibling?.textContent).toContain("Which berths does the ledger name?");
  });

  it("SN4: the contract's sample draws a line, and shows its words", () => {
    const sample = JSON.parse(readFileSync(join(contractFolder(), "sideNav.json"), "utf8")) as { params: unknown; shows: string[] };
    const line = doc(sample.params).querySelector("[data-side-nav-line]");
    expect(line).not.toBeNull();
    expect(sample.shows).toContain(line?.textContent);
  });
});
