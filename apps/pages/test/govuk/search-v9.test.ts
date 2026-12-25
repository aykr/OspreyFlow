/**
 * The case's search page against the frozen v9 prototype's Search results (adviser hand-off 052; D-151; the owner's tracker line on p24:
 * "checkboxes vs radio buttons and the text on the top of the page is malformed"). v9 draws, in order: "For “…”. To search again, use the
 * search bar at the top of the page.", the two tabs (In this case, Everything you can open), the results line across the whole width, then
 * the filters beside the results: Show, a small tick box for each kind with its count, and Where from, a drop-down. No fold and no Filter
 * button: the list updates when a choice changes. Here, with scripts off, the Filter button is the way to apply them and is shown; with
 * scripts on, `modules/search-filters.ts` sends the form when a choice changes and hides the button until it is focused.
 *
 * Which test fails if it is broken (rule 12):
 *  - Show's tick boxes drawn large, without their counts, or out of the route's order                                    -> SV1
 *  - Where from drawn as radios, or a drop-down without its three choices, the chosen one not selected                     -> SV2
 *  - the filters inside a fold again ("Filter the results"), or the no-script Filter button gone or hidden in the markup     -> SV3
 *  - the words that a choice updates the results missing, not first, or shown with scripts off (WCAG 3.2.2)              -> SV3
 *  - the results line held in the narrow measure or inside the two columns; the dated line back                            -> SV4
 *  - the page saying clearance or codes (D-213, D-214: markings are dormant in 0.7.6), on results or on none               -> SV4
 *  - the second tab not v9's "Everything you can open", or not the everything search (W15)                                -> SV5
 *  - the pager not the library's pagination with its name and "Showing F to L of N"; Next from anything but `more`        -> SV6
 *  - an inexact count said as an exact "of N", or pages numbered from it                                                   -> SV7
 *  - a page past the end losing its words or its way back                                                                  -> SV8
 */
import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { pageRuleProblems } from "../kit/pageRules.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { searchConduit } from "./searchConduit.js";
import type { Hit, Reader, SearchCase, SearchConduit } from "./searchConduit.js";

const UNIT = "vance-unit";
const DATASETS = [
  { id: "ds-prison", name: "Prison records" },
  { id: "ds-phones", name: "Phone subscriber records" },
];
const org = (i: number): Hit => ({
  records: [{ id: `n-vance-org-${i}`, type: "Organisation", properties: { name: `Vance haulage ${i}` } }],
  type: "Organisation",
  band: "name_words",
  why: "Every word of the name",
  field: "Name",
  date: "2026-12-17",
  datasets: ["ds-prison"],
  clearance: 1,
  terms: ["vance"],
});
const HITS: Hit[] = [
  ...Array.from({ length: 22 }, (_, i) => org(i + 1)),
  {
    records: [{ id: "n-vance-ryan", type: "Person", properties: { family_name: "Vance", given_names: "Ryan" } }],
    type: "Person",
    band: "name_words",
    why: "Every word of the name",
    field: "Family name",
    date: "2026-12-17",
    datasets: ["ds-phones"],
    clearance: 1,
    terms: ["vance"],
  },
];
const CASES: SearchCase[] = [{ id: "c-fenwick", owning_unit: UNIT, datasets: DATASETS, unnamed: [], hits: HITS }];

const conduits: SearchConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

async function world(inexact = false): Promise<{ app: Express; cookie: string }> {
  const token = bearer();
  const reader: Reader = { token, unit: UNIT, rights: ["investigate"], levels: { "c-fenwick": "author" }, clearance: 1 };
  const conduit = await searchConduit({ readers: [reader], cases: CASES, inexact });
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const res = await request(app).get("/session/sign-in");
  return { app, cookie: cookieFrom(res) };
}

const htmlAt = async (w: { app: Express; cookie: string }, path: string): Promise<string> => (await request(w.app).get(path).set("Cookie", w.cookie)).text;
const docOf = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const PAGE = "/cases/search?case=c-fenwick&q=Vance";
const NEW_LINE = "You see only what your unit and role allow; nothing hints at the rest.";

describe("the case's search page against the frozen v9 prototype (hand-off 052)", () => {
  it("SV1: Show is a small tick box for each kind, with its count, in the route's order, all ticked", async () => {
    const d = docOf(await htmlAt(await world(), PAGE));
    const side = d.querySelector("main .search-layout__side form.search-filters") as Element;
    const show = side.querySelector("input[name='type']")?.closest("fieldset");
    expect(words(show?.querySelector("legend"))).toBe("Show");
    // GOV.UK's small checkboxes, through the library's `small` (v9's 22px boxes; the pack's own size is 24px).
    expect(show?.querySelector(".govuk-checkboxes")?.classList.contains("govuk-checkboxes--small")).toBe(true);
    const boxes = Array.from(show?.querySelectorAll<HTMLInputElement>("input[type='checkbox'][name='type']") ?? []);
    expect(boxes.map((b) => [b.value, b.checked, words(d.querySelector(`label[for='${b.id}']`))])).toEqual([
      ["Organisation", true, "Organisations (22)"],
      ["Person", true, "People (1)"],
    ]);
  });

  it("SV2: Where from is a drop-down of v9's three choices, the chosen one selected; no radios, and the page's rules allow it", async () => {
    const w = await world();
    for (const [path, chosen] of [
      [PAGE, "everything"],
      [`${PAGE}&where=added`, "added"],
    ] as const) {
      const html = await htmlAt(w, path);
      const d = docOf(html);
      const side = d.querySelector("main .search-layout__side form.search-filters") as Element;
      expect(side.querySelectorAll("input[type='radio']")).toHaveLength(0);
      const select = side.querySelector<HTMLSelectElement>("select[name='where']");
      expect(select).not.toBeNull();
      expect(words(d.querySelector(`label[for='${select?.id ?? ""}']`))).toBe("Where from");
      expect(Array.from(select?.options ?? []).map((o) => [o.value, o.textContent?.trim(), o.selected])).toEqual([
        ["everything", "Everything", chosen === "everything"],
        ["dataset", "The dataset only", false],
        ["added", "Added in this case only", chosen === "added"],
      ]);
      // REQ-006 keeps a short list as radios on every other page; the library's filter drop-down (`select`'s `filter`) is the one let through.
      expect(select?.hasAttribute("data-filter-select")).toBe(true);
      expect(pageRuleProblems(html).filter((p) => p.rule === "REQ-006")).toEqual([]);
    }
  });

  it("SV3: no fold round the filters; the no-script Filter button is in the form and shown in the markup", async () => {
    const html = await htmlAt(await world(), PAGE);
    const d = docOf(html);
    expect(d.querySelector("main details.app-filters")).toBeNull();
    expect(words(d.querySelector("main"))).not.toContain("Filter the results");
    const form = d.querySelector("main .search-layout__side form.search-filters") as Element;
    expect(form.parentElement?.classList.contains("search-layout__side")).toBe(true);
    const apply = form.querySelector("[data-search-apply]");
    const button = apply?.querySelector("button");
    expect(words(button)).toBe("Filter");
    expect(button?.getAttribute("type") ?? "submit").toBe("submit");
    // Shown with scripts off: nothing in the markup hides it; only the module, once it runs, marks the form (`search-filters--auto`).
    for (const el of [apply, button]) {
      expect(el?.hasAttribute("hidden")).toBe(false);
      expect(el?.className ?? "").not.toMatch(/visually-hidden|hidden/);
    }
    expect(form.classList.contains("search-filters--auto")).toBe(false);
    // WCAG 3.2.2 (advised beforehand): the words that a choice updates the results are the side column's first line, drawn hidden;
    // only the module shows them, since with scripts off nothing updates by itself.
    const hint = form.querySelector("[data-search-auto-hint]");
    expect(words(hint)).toBe("The results update as you choose.");
    expect(hint?.hasAttribute("hidden")).toBe(true);
    expect(form.querySelector("input:not([type='hidden']), select")?.compareDocumentPosition(hint as Element) ?? 0).toBe(2);
    // The module that applies a change (`modules/search-filters.ts`) is drawn only where assets are built: the keyboard walk proves it.
  });

  it("SV4: the words at the top are v9's: where to search again, the tabs, then the results line across the page, with no dated line and no clearance or codes", async () => {
    const w = await world();
    const d = docOf(await htmlAt(w, PAGE));
    const main = d.querySelector("main") as Element;
    const again = main.querySelector("[data-search-again]") as Element;
    const tabs = main.querySelector("[data-search-tabs]") as Element;
    const summary = main.querySelector("[data-search-summary]") as Element;
    const layout = main.querySelector(".search-layout") as Element;
    expect(words(again)).toBe("For “Vance”. To search again, use the search bar at the top of the page.");
    expect(again.compareDocumentPosition(tabs) & 4).toBe(4);
    expect(tabs.compareDocumentPosition(summary) & 4).toBe(4);
    expect(summary.compareDocumentPosition(layout) & 4).toBe(4);
    // Full width, as v9: not in either column, and not held to the reading measure (which broke it into four ragged lines at 1024).
    expect(layout.contains(summary)).toBe(false);
    expect(summary.closest(".app-measure")).toBeNull();
    expect(words(summary)).toBe(`23 results for “Vance” in Case fenwick, from Prison records and Phone subscriber records and what has been added in this case. ${NEW_LINE}`);
    expect(words(main)).not.toContain("The matches are dated");
    expect(words(main)).not.toMatch(/clearance|codes allow/);
    // No results: the same words for what the reader does not see.
    const none = docOf(await htmlAt(w, "/cases/search?case=c-fenwick&q=zzzz"));
    expect(words(none.querySelector("main"))).toContain("No results for “zzzz” in this case. Check the spelling, try part of a name or number, or look across your cases. You see only what your unit and role allow.");
    expect(words(none.querySelector("main"))).not.toMatch(/clearance|codes allow/);
  });

  it("SV5: the second tab is v9's Everything you can open, a link to the everything search for the same words, which keeps the case for the way back", async () => {
    // Changed by W15 (hand-off 024, 23 December 2026): the tab linked to the cases page's search (`/cases?q=…`, R93), which finds cases
    // by their names alone. 0.7.6's S.1 route (`POST /v1/search`) finds people, phones, vehicles, places and cases across every case the
    // reader may open, and the tab now opens this page's `everything` scope, which asks it (`search-everything.test.ts`, SP19 to SP25).
    // The case goes with it only so that its In this case tab can come back here; the search itself asks nothing of the case.
    const d = docOf(await htmlAt(await world(), PAGE));
    const tabs = d.querySelector("main [data-search-tabs]") as Element;
    expect(Array.from(tabs.querySelectorAll("li")).map(words)).toEqual(["In this case", "Everything you can open"]);
    expect(tabs.querySelector("a")?.getAttribute("href")).toBe("/cases/search?scope=everything&q=Vance&case=c-fenwick");
  });

  it("SV6: the pager is the library's pagination, named, under the line Showing 1 to 20 of 23; Next goes to the second page, which shows 21 to 23", async () => {
    const w = await world();
    const d = docOf(await htmlAt(w, PAGE));
    const results = d.querySelector("main .search-layout__results") as Element;
    expect(words(results.querySelector("[data-list-showing]"))).toBe("Showing 1 to 20 of 23");
    const nav = results.querySelector("nav.govuk-pagination");
    expect(nav?.getAttribute("aria-label")).toBe("Pages of results");
    expect(Array.from(nav?.querySelectorAll(".govuk-pagination__item") ?? []).map((li) => [words(li), li.querySelector("[aria-current='page']") !== null])).toEqual([
      ["1", true],
      ["2", false],
    ]);
    expect(nav?.querySelector(".govuk-pagination__prev")).toBeNull();
    const next = nav?.querySelector<HTMLAnchorElement>(".govuk-pagination__next a");
    expect(words(next)).toBe("Next page");
    const href = next?.getAttribute("href") ?? "";
    expect(Object.fromEntries(new URL(href, "https://osprey.test").searchParams)).toEqual({ case: "c-fenwick", q: "Vance", page: "2" });
    const second = docOf(await htmlAt(w, href));
    expect(words(second.querySelector("main [data-list-showing]"))).toBe("Showing 21 to 23 of 23");
    expect(second.querySelector("main nav.govuk-pagination .govuk-pagination__next")).toBeNull();
    expect(words(second.querySelector("main nav.govuk-pagination .govuk-pagination__prev a"))).toBe("Previous page");
    // The old pager's words are gone: no bare "Page 1".
    expect(words(d.querySelector("main"))).not.toMatch(/\bPage 1\b/);
    // Ticked kinds: the line counts what the ticked kinds hold, as the results line does.
    const people = docOf(await htmlAt(w, `${PAGE}&type=Person`));
    expect(words(people.querySelector("main [data-list-showing]"))).toBe("Showing 1 to 1 of 1");
    expect(people.querySelector("main nav.govuk-pagination")).toBeNull();
  });

  it("SV7: an inexact count is said as about N in the pager's line too, never as an exact of N, and no page is numbered from it", async () => {
    const w = await world(true);
    const d = docOf(await htmlAt(w, PAGE));
    const line = words(d.querySelector("main [data-list-showing]"));
    expect(line).toBe("Showing 1 to 20 of about 23");
    const nav = d.querySelector("main nav.govuk-pagination");
    expect(nav?.getAttribute("aria-label")).toBe("Pages of results");
    expect(nav?.querySelectorAll(".govuk-pagination__item")).toHaveLength(0);
    expect(words(nav?.querySelector(".govuk-pagination__next a"))).toBe("Next page");
  });

  it("SV8: a page past the end says there are none on it, with no Showing line, and keeps the way back", async () => {
    const d = docOf(await htmlAt(await world(), `${PAGE}&page=5`));
    expect(words(d.querySelector("main"))).toContain("There are no results on this page.");
    expect(d.querySelector("main [data-list-showing]")).toBeNull();
    const back = d.querySelector<HTMLAnchorElement>("main nav.govuk-pagination .govuk-pagination__prev a");
    expect(words(back)).toBe("Previous page");
    expect(new URL(back?.getAttribute("href") ?? "", "https://osprey.test").searchParams.get("page")).toBe("4");
  });
});
