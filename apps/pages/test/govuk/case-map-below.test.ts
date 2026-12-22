/**
 * UX11a (v9, hand-off 024 item 2): the case map's tables under the dock hidden as the page opens, behind one button that names them,
 * as the graph's sections under it are (UX09a, `&below=shown`). v9's map screen draws nothing under its timeline dock, so the map's four
 * folds (items, links, find, gazetteers) are not drawn until asked for; they stay in the page, so the control can open them in place.
 *
 * Which test fails if it is broken (rule 12):
 *  - the sections drawn as the page opens; the button missing or not naming them and their counts   -> MB1
 *  - `&below=shown` not showing them, or the address and the page's own links and forms not keeping it -> MB2
 *  - any other `below` value taken                                                                    -> MB3
 *  - a place searched or centred on, said in a hidden fold                                            -> MB4
 *  - a gazetteer change coming back to a page that hides what it says                                 -> map-places.test.ts's MP41 and MP42
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { switchReads } from "../support/analyticsSeam.js";
import { closeAll, openPage } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { MAP } from "../batch7/support/trailWorld.js";

afterEach(async () => {
  switchReads({});
  await closeAll();
});

const doc = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const toggle = (d: Document): HTMLAnchorElement | null => d.getElementById("case-map-below-toggle") as HTMLAnchorElement | null;
const sections = (d: Document): HTMLElement | null => d.getElementById("case-map-below-sections");

describe("the case map's tables hidden as the page opens (UX11a)", () => {
  it("MB1: hidden as the page opens, behind a button that says how many and which, each with its count", async () => {
    switchReads({ heat: true });
    const page = await openPage(MAP, { recording: "map-depots-heat" });
    expect(page.status).toBe(200);
    await checkPage(page);
    const d = doc(page.html);
    const wrapper = sections(d);
    expect(wrapper, "no wrapper for the sections").not.toBeNull();
    expect(wrapper?.hasAttribute("hidden")).toBe(true);
    // The four folds are in the wrapper, so the control can open them in place, and none is outside it.
    expect(Array.from(wrapper?.querySelectorAll(":scope > details") ?? []).map((f) => f.id)).toEqual(["case-map-fold-items", "case-map-fold-links", "case-map-fold-find", "case-map-fold-gazetteers"]);
    expect(d.querySelectorAll("#case-map-below details")).toHaveLength(4);
    const button = toggle(d);
    expect(words(button)).toMatch(/^Show 4 more sections: Items on the graph now \(\d+ items?\), The links between places on the case's graph \(\d+ links?\), Find a place, Gazetteers \(\d+ gazetteers?\)$/);
    expect(button?.getAttribute("href")).toBe(`${MAP}&below=shown#case-map-below`);
    expect(button?.getAttribute("aria-controls")).toBe("case-map-below-sections");
    expect(button?.getAttribute("aria-expanded")).toBe("false");
  }, 30_000);

  it("MB2: &below=shown shows them; the button then hides them, and the tabs and forms keep the choice", async () => {
    switchReads({ heat: true });
    const page = await openPage(`${MAP}&below=shown`, { recording: "map-depots-heat" });
    expect(page.status).toBe(200);
    await checkPage(page);
    const d = doc(page.html);
    expect(sections(d)?.hasAttribute("hidden")).toBe(false);
    const button = toggle(d);
    expect(words(button)).toBe("Hide these 4 sections");
    expect(button?.getAttribute("href")).toBe(`${MAP}#case-map-below`);
    expect(button?.getAttribute("aria-expanded")).toBe("true");
    expect(button?.getAttribute("data-show-words")).toMatch(/^Show 4 more sections: /);
    // The folds are each closed, as they were: shown is the sections, not their folds.
    for (const f of Array.from(d.querySelectorAll("#case-map-below details"))) expect(f.hasAttribute("open"), f.id).toBe(false);
    // The side column's tabs and the page's forms keep it, so a choice made in one does not hide what was asked for.
    for (const a of Array.from(d.querySelectorAll("#case-map-tabs a"))) expect(a.getAttribute("href"), words(a)).toContain("below=shown");
    expect(d.querySelector('#case-map-fold-find form input[name="below"]')?.getAttribute("value")).toBe("shown");
    // Hidden, the tabs and the forms say nothing of it.
    const closed = await openPage(MAP, { recording: "map-depots-heat" });
    const c = doc(closed.html);
    for (const a of Array.from(c.querySelectorAll("#case-map-tabs a"))) expect(a.getAttribute("href"), words(a)).not.toContain("below");
    expect(c.querySelector('#case-map-fold-find form input[name="below"]')).toBeNull();
  }, 30_000);

  it("MB3: only `shown` is a value of below; anything else, or a second one, is the one 404 page", async () => {
    switchReads({ heat: true });
    for (const bad of ["below=hidden", "below=1", "below=", "below=shown&below=shown"]) {
      const page = await openPage(`${MAP}&${bad}`, { recording: "map-depots-heat" });
      expect(page.status, bad).toBe(404);
    }
  }, 60_000);

  it("MB4: a place searched for, or centred on, is said in a fold that is shown, whatever the address says of below", async () => {
    switchReads({ heat: true });
    const found = await openPage(`${MAP}&find=D`, { recording: "map-depots-heat" });
    expect(found.status).toBe(200);
    const d = doc(found.html);
    expect(sections(d)?.hasAttribute("hidden")).toBe(false);
    expect(d.getElementById("case-map-fold-find")?.hasAttribute("open")).toBe(true);
    expect(words(toggle(d))).toBe("Hide these 4 sections");
    // Its Hide goes to the map without the search, which is what hiding the sections means.
    expect(toggle(d)?.getAttribute("href")).toBe(`${MAP}#case-map-below`);
  }, 30_000);
});
