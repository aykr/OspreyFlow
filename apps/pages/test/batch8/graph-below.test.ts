/**
 * Batch 8 (0.7.5; the owner's R50 (E), sketch 0.3 key E): the sections under the graph (matrix view, match strictness, saved views)
 * each fold, and "Hide these 2 sections" folds them all, so the graph and its side column are the focus. Opened with the kit against
 * recorded Conduit answers (`test/recorded/graph.json`); scripts off is the kit's `follow`.
 *
 * Which test fails if it is broken (rule 12):
 *  - a section under the graph that does not fold, or folds only with a script                                  -> B8E1
 *  - the sections in another order than the sketch's, or one of them inside the side column's frame            -> B8E1
 *  - no "Hide these 2 sections", or one that needs a script                                                         -> B8E2
 *  - "Hide these 2 sections" leaving a section drawn, or taking the graph or its side column with it                -> B8E3
 *  - no way back once hidden                                                                                    -> B8E3
 *  - the matrix view's entry above the canvas no longer reaching the matrix, or the matrix still in the region
 *    that is hidden with scripts off (so its fold could not be reached there)                                   -> B8E4
 *  - hiding the sections losing the span the address shows                                                      -> B8E5
 *  - an address asking for anything else of the sections (a typo, twice) quietly drawn as something            -> B8E6
 * UX09a (v9, hand-off 047): the page opens with the sections hidden behind "Show 2 more sections: Matrix view, Match strictness (…)";
 * `&below=shown` shows them, and an address from before (`&below=hidden`) is still the page with them hidden    -> B8E1 to B8E5
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { closeAll, openPage } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { follow } from "../kit/scriptsOff.js";

afterEach(closeAll);

const GRAPH = "/cases/graph?case=c-harbour";
// G4 GRAPH (d, E): each fold says what it holds.
// FC1 (R96, C-0154 Q1): no saved views section under the graph.
const SECTIONS = ["Matrix view", "Match strictness"];
// UX09a (v9): the page opens with them hidden; `&below=shown` shows them. The button names them, and the strictness as it stands.
const SHOWN = `${GRAPH}&below=shown`;
const SHOW_MORE = "Show 2 more sections: Matrix view, Match strictness (Balanced)";

const docOf = (html: string): Document => new JSDOM(html).window.document;
const summaries = (doc: Document): string[] =>
  Array.from(doc.querySelectorAll("#graph-below details > summary")).map((s) => (s.textContent ?? "").replace(/\s+/g, " ").trim());
const linkNamed = (doc: Document, words: string): HTMLAnchorElement | undefined =>
  Array.from(doc.querySelectorAll("main a")).find((a) => (a.textContent ?? "").trim() === words) as HTMLAnchorElement | undefined;

describe("the sections under the graph fold (R50 E), hidden as the page opens (UX09a, v9)", () => {
  it("B8E1: the page opens with the sections hidden behind v9's 'Show 2 more sections: …'; shown, each folds, open, in order, under the frame", async () => {
    const page = await openPage(GRAPH, { recording: "graph" });
    const doc = docOf(page.html);
    expect(summaries(doc)).toEqual([]);
    expect(doc.querySelector("#live-matrix")).toBeNull();
    const show = linkNamed(doc, SHOW_MORE);
    expect(show?.getAttribute("href")).toBe("/cases/graph?case=c-harbour&below=shown#graph-below");
    expect(show?.getAttribute("role")).toBe("button");
    await checkPage(page);
    const shown = await openPage(SHOWN, { recording: "graph" });
    const open = docOf(shown.html);
    expect(summaries(open)).toEqual(SECTIONS);
    const folds = Array.from(open.querySelectorAll("#graph-below details"));
    expect(folds.every((d) => d.hasAttribute("open"))).toBe(true);
    // Under the frame: the side column's frame holds none of them.
    const below = open.querySelector("#graph-below");
    expect(below?.closest("[hidden]")).toBeNull();
    expect(open.querySelector("[data-panel-frames] #graph-below")).toBeNull();
    await checkPage(shown);
  }, 30_000);

  it("B8E2: shown, 'Hide these 2 sections' is a link drawn as a button, there with scripts off, with the sentence of what it does", async () => {
    const page = await openPage(SHOWN, { recording: "graph" });
    const doc = docOf(page.html);
    const hide = linkNamed(doc, "Hide these 2 sections");
    expect(hide?.getAttribute("href")).toBe("/cases/graph?case=c-harbour#graph-below");
    expect(hide?.getAttribute("role")).toBe("button");
    expect(hide?.getAttribute("data-show-words")).toBe(SHOW_MORE);
    expect(hide?.closest("[hidden]")).toBeNull();
    expect(doc.querySelector("#graph-below")?.textContent).toContain("Each section below also folds on its own.");
  });

  it("B8E3: with scripts off, Show draws both sections and Hide draws none, keeping the graph and its side column each way", async () => {
    const page = await openPage(GRAPH, { recording: "graph" });
    const shown = await follow(page, SHOW_MORE);
    expect(shown.status).toBe(200);
    expect(summaries(docOf(shown.html))).toEqual(SECTIONS);
    const hidden = await follow(shown, "Hide these 2 sections");
    expect(hidden.status).toBe(200);
    const doc = docOf(hidden.html);
    expect(summaries(doc)).toEqual([]);
    expect(doc.querySelector("#live-matrix")).toBeNull();
    expect(doc.querySelector("#match-strictness")).toBeNull();
    // The graph and its side column stay.
    expect(doc.querySelector("#live-graph")).not.toBeNull();
    expect(doc.querySelector("#graph-draw-hint")).not.toBeNull();
    await checkPage(hidden);
    // An address from before UX09a, `&below=hidden`, is still the page with them hidden.
    const old = await openPage(`${GRAPH}&below=hidden`, { recording: "graph" });
    expect(old.status).toBe(200);
    expect(summaries(docOf(old.html))).toEqual([]);
  });

  it("B8E4: the matrix view's entry above the canvas reaches the matrix: in its fold, outside the region hidden with scripts off; hidden, it opens them", async () => {
    const shown = await openPage(SHOWN, { recording: "graph" });
    const doc = docOf(shown.html);
    const matrix = doc.querySelector("#live-matrix");
    expect(matrix?.closest("details")?.querySelector("summary")?.textContent?.trim()).toBe("Matrix view");
    expect(matrix?.closest("#live-graph")).toBeNull();
    // The Preview's graph gaps (item 3): the entry is one of the jumps behind How to use the graph, still above the canvas.
    const entry = Array.from(doc.querySelectorAll("#live-graph-jumps a")).find((a) => a.getAttribute("href") === "#live-matrix");
    expect(entry).toBeDefined();
    // Hidden (the page as it opens): the entry opens the sections at the matrix.
    const closed = docOf((await openPage(GRAPH, { recording: "graph" })).html);
    const opens = Array.from(closed.querySelectorAll("#live-graph-jumps a")).find((a) => (a.getAttribute("href") ?? "").endsWith("#live-matrix"));
    expect(opens?.getAttribute("href")).toBe("/cases/graph?case=c-harbour&below=shown#live-matrix");
  });

  it("B8E5: showing and hiding the sections keeps the span the address shows", async () => {
    const page = await openPage(`${GRAPH}&from=2026-03-01&to=2026-03-31`, { recording: "graph" });
    const show = linkNamed(docOf(page.html), SHOW_MORE);
    expect(show?.getAttribute("href")).toBe("/cases/graph?case=c-harbour&from=2026-03-01&to=2026-03-31&below=shown#graph-below");
    const shown = await openPage(`${GRAPH}&from=2026-03-01&to=2026-03-31&below=shown`, { recording: "graph" });
    const hide = linkNamed(docOf(shown.html), "Hide these 2 sections");
    expect(hide?.getAttribute("href")).toBe("/cases/graph?case=c-harbour&from=2026-03-01&to=2026-03-31#graph-below");
  });

  it("B8E6: any other ask of the sections (a typo, or twice) is the one 404, and nothing is opened", async () => {
    for (const asked of ["&below=hide", "&below=hidden&below=hidden", "&below=shown&below=shown", "&below=open"]) {
      const page = await openPage(`${GRAPH}${asked}`, { recording: { answers: [] } });
      expect(page.status).toBe(404);
      expect(page.calls).toEqual([]);
    }
  });
});
