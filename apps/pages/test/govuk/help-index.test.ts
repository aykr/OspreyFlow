/**
 * The help index (0.7.6 item S.7; D-112; ADR-160 decision 5): each area supplies its help topics as a data file, the shell reads them
 * all, and the case search page shows the guides that match the words searched, as the prototype's `helpBlock` does.
 *
 * Which test fails if it is broken (rule 12):
 *  - an area's file not read, a topic missing, or a file read as code                                                  -> HI1
 *  - a bad topic (no slug, title, audience, keywords, summary or a link that is not a path; a repeated slug) passing    -> HI2
 *  - the match wrong: the whole phrase, or any word of more than 2 letters, in the title and keywords; 2 letters never   -> HI3
 *  - the page drawing the block with nothing matched, or not drawing it, or the prototype's words wrong                 -> HI4
 *  - the audience tag missing, or the block asking the Conduit, or the Ask line drawn with no general Ask page          -> HI4
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { findHelp, loadHelpTopics } from "../../areas/shell/server/helpIndex.js";
import { AREAS_FOLDER, AREA_IDS } from "../../server/areaFolders.js";
import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { searchConduit } from "./searchConduit.js";
import type { Reader, SearchCase, SearchConduit } from "./searchConduit.js";

const made: string[] = [];
const conduits: SearchConduit[] = [];
afterEach(async () => {
  while (made.length > 0) rmSync(made.pop() as string, { recursive: true, force: true });
  while (conduits.length > 0) await conduits.pop()?.stop();
});

const topic = (n: number, over: Record<string, unknown> = {}): Record<string, unknown> => ({
  slug: `topic-${n}`,
  title: `Topic ${n}`,
  audience: "Analysts",
  keywords: "alpha beta",
  summary: "One sentence.",
  link: "/help",
  ...over,
});

/** A scratch areas folder: each area's file, with the topics given (an area not named has none). */
function scratch(topics: Record<string, unknown[]>): string {
  const dir = mkdtempSync(join(tmpdir(), "help-index-"));
  made.push(dir);
  for (const area of AREA_IDS) {
    mkdirSync(join(dir, area));
    writeFileSync(join(dir, area, "help-topics.json"), JSON.stringify({ area, topics: topics[area] ?? [] }));
  }
  return dir;
}

describe("the help index (S.7)", () => {
  it("HI1: reads every area's file as data, in the area list's order, and the shipped files hold the prototype's 18 guides less Choose what a dashboard shows (dashboard accounts removed, 0.7.7 item 8.3)", () => {
    const dir = scratch({ shell: [topic(1)], admin: [topic(2)], "case-workspace": [topic(3)] });
    expect(loadHelpTopics(dir).map((t) => t.slug)).toEqual(["topic-3", "topic-2", "topic-1"]);
    const shipped = loadHelpTopics(AREAS_FOLDER);
    expect(shipped).toHaveLength(17);
    expect(shipped.map((t) => t.slug)).not.toContain("choose-what-a-dashboard-shows");
    for (const area of AREA_IDS) {
      const file = JSON.parse(readFileSync(join(AREAS_FOLDER, area, "help-topics.json"), "utf8")) as { topics: { slug: string }[] };
      for (const t of file.topics) expect(shipped.map((s) => s.slug)).toContain(t.slug);
    }
    expect(shipped.map((t) => t.title)).toContain("Undo a run");
    expect(shipped.map((t) => t.title)).toContain("Work the alert queue");
  });

  it("HI2: a bad file or topic fails loudly, naming the area and the topic", () => {
    const bad = (area: string, topics: unknown[]): (() => unknown) => () => loadHelpTopics(scratch({ [area]: topics }));
    expect(bad("admin", [topic(1, { slug: "" })])).toThrow(/admin.*topic 1.*slug/);
    expect(bad("admin", [topic(1, { title: 4 })])).toThrow(/admin.*topic 1.*title/);
    expect(bad("reports", [topic(1, { audience: " " })])).toThrow(/reports.*audience/);
    expect(bad("reports", [topic(1, { keywords: undefined })])).toThrow(/reports.*keywords/);
    expect(bad("load-data", [topic(1, { summary: "" })])).toThrow(/load-data.*summary/);
    expect(bad("load-data", [topic(1, { link: "help" })])).toThrow(/load-data.*link/);
    expect(bad("shell", [topic(1), topic(2, { slug: "topic-1" })])).toThrow(/slug "topic-1" is repeated/);
    const dir = scratch({});
    writeFileSync(join(dir, "reports", "help-topics.json"), JSON.stringify({ area: "admin", topics: [] }));
    expect(() => loadHelpTopics(dir)).toThrow(/reports.*names the area/);
    writeFileSync(join(dir, "reports", "help-topics.json"), "{ not json");
    expect(() => loadHelpTopics(dir)).toThrow(/reports/);
    rmSync(join(dir, "reports", "help-topics.json"));
    expect(() => loadHelpTopics(dir)).toThrow(/reports.*help-topics\.json/);
  });

  it("HI3: the whole phrase in title and keywords, or any word of more than 2 letters; nothing otherwise; 2 letters never", () => {
    const topics = loadHelpTopics(scratch({ admin: [topic(1, { title: "Manage markings", keywords: "marking grading" }), topic(2, { title: "Undo a run", keywords: "undo rollback" })] }));
    expect(findHelp("manage markings", topics).map((t) => t.slug)).toEqual(["topic-1"]);
    expect(findHelp("MARKING", topics).map((t) => t.slug)).toEqual(["topic-1"]);
    expect(findHelp("please rollback now", topics).map((t) => t.slug)).toEqual(["topic-2"]);
    expect(findHelp("grading undo", topics).map((t) => t.slug)).toEqual(["topic-1", "topic-2"]);
    // The whole phrase counts even when it has no word of more than 2 letters ("a r" is in "undo a run"? no: "a ru" is).
    expect(findHelp("o a", topics).map((t) => t.slug)).toEqual(["topic-2"]);
    // Words of 2 letters are never matched on their own, though "ma", "un" and "ro" are all in the titles.
    expect(findHelp("zz ma un ro", topics)).toEqual([]);
    expect(findHelp("", topics)).toEqual([]);
    expect(findHelp("zebra", topics)).toEqual([]);
    expect(findHelp("probable match")).not.toEqual([]);
    expect(findHelp("Vance")).toEqual([]);
  });
});

const CASES: SearchCase[] = [{ id: "c-harbour", owning_unit: "harbour-unit", datasets: [{ id: "ds-ledger", name: "Harbour ledger" }], unnamed: [], hits: [] }];

async function world(): Promise<{ app: Express; cookie: string; conduit: SearchConduit }> {
  const token = bearer();
  const reader: Reader = { token, unit: "harbour-unit", rights: ["investigate"], levels: { "c-harbour": "author" }, clearance: 1 };
  const conduit = await searchConduit({ readers: [reader], cases: CASES });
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
  return { app, cookie: cookieFrom(res), conduit };
}
const pageAt = async (w: { app: Express; cookie: string }, path: string): Promise<Document> =>
  new JSDOM((await request(w.app).get(path).set("Cookie", w.cookie)).text).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

describe("the help guides on the case search page (S.7)", () => {
  it("HI4: matching guides are drawn after the results with the prototype's words, a grey audience tag and a link each", async () => {
    const w = await world();
    const d = await pageAt(w, "/cases/search?case=c-harbour&q=probable+match");
    const block = d.querySelector("main [data-help-guides]") as Element;
    expect(block).not.toBeNull();
    const hits = findHelp("probable match");
    expect(words(block.querySelector("h2"))).toBe(`Help guides (${hits.length})`);
    expect(words(block.querySelector("[data-help-hint]"))).toBe("How to use OspreyFlow, for analysts, data engineers and administrators.");
    const items = Array.from(block.querySelectorAll("[data-help-guide]"));
    expect(items).toHaveLength(hits.length);
    const first = items[0] as Element;
    expect(words(first.querySelector("p"))).toBe("Guide · For analysts");
    expect(first.querySelector(".govuk-tag--grey")?.textContent?.trim()).toBe("For analysts");
    expect(words(first.querySelector("a"))).toBe(hits[0]?.title);
    expect(first.querySelector("a")?.getAttribute("href")).toBe(hits[0]?.link);
    expect(words(first)).toContain(hits[0]?.summary);
    // After the results layout, not inside it.
    const layout = d.querySelector("main .search-layout") as Element;
    expect(layout.contains(block)).toBe(false);
    expect(layout.compareDocumentPosition(block) & 4).toBe(4);
    // No general Ask page exists (Ask is /cases/ask?case=…), so the prototype's closing line is not drawn.
    expect(words(block)).not.toContain("Ask AI");
    // A tag and links, never a hand-written govuk class in the page's own words.
    expect(block.innerHTML).not.toContain("style=");
  });

  it("HI4: nothing matched draws no block, and a search with nothing found still shows the guides that match", async () => {
    const w = await world();
    const none = await pageAt(w, "/cases/search?case=c-harbour&q=Kestrel");
    expect(none.querySelector("[data-help-guides]")).toBeNull();
    expect(words(none.querySelector("main"))).not.toContain("Help guides");
    const empty = await pageAt(w, "/cases/search?case=c-harbour&q=alert+queue");
    expect(words(empty.querySelector("main [data-help-guides] h2"))).toBe(`Help guides (${findHelp("alert queue").length})`);
    expect(empty.querySelector("main [data-help-guides]")).not.toBeNull();
  });

  it("HI4: the block asks the Conduit nothing and is the same for every reader", async () => {
    const w = await world();
    const a = await pageAt(w, "/cases/search?case=c-harbour&q=dossier");
    const callsWithBlock = w.conduit.calls.length;
    const b = await pageAt(w, "/cases/search?case=c-harbour&q=dossier");
    const perPageWithBlock = w.conduit.calls.length - callsWithBlock;
    await pageAt(w, "/cases/search?case=c-harbour&q=Kestrel");
    const perPageWithout = w.conduit.calls.length - callsWithBlock - perPageWithBlock;
    expect(words(a.querySelector("[data-help-guides]"))).toBe(words(b.querySelector("[data-help-guides]")));
    expect(words(a.querySelector("[data-help-guides]"))).toContain("Build a dossier or a report");
    expect(words(a.querySelector("[data-help-guides]"))).not.toMatch(/c-harbour|harbour-unit/);
    // One page, one search of the Conduit's (and the case list for the level): the block adds no call of its own.
    expect(perPageWithBlock).toBe(perPageWithout);
  });
});
