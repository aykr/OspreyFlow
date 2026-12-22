/**
 * The structural check of ADR-161 decision 4 (D-230; hand-off 061, PD-4): each built page against the specification pack made from the
 * frozen prototype v9 (`tools/prototype_spec/pack_v9.json`, found beside the product: `structural.ts`). Structure and words, never
 * pixels or colours: the landmarks and the one h1, the headings and their order (a page's regions are what its headings open), the
 * words of its actions and its case tabs.
 *
 * What it covers today: the pages the kit renders from a recording (`RENDERED` below, the frame row's list). The Load data pages, which
 * are servers of their own, wait for the same check run against a Studio world (named in the report). Where no pack or tracker is found
 * beside the product the per-page cases are skipped, not passed.
 *
 * ADR-161 decision 5: a difference is allowed only by name. `structuralKnown.json` names each one (page and check) with its reason: today
 * "a tracker observation, routed by the adviser"; this check fails on a difference that is not in it, and on an entry whose difference has
 * gone (so the list shrinks as pages are fitted, and a fitted page cannot slip back).
 *
 * Which test fails if the check is broken (rule 15):
 *  - a page with no h1, or two, or no main, banner, navigation or footer               -> SC1
 *  - a heading changed, or two of v9's headings swapped                                  -> SC2
 *  - an action v9 draws (its words) left off the page                                    -> SC3
 *  - one of v9's tabs not in the page's tabs                                             -> SC4
 *  - the check passing a page that is v9's own structure                                 -> SC5
 *  - a page differing from v9 where the list does not name it, or named and now fitted  -> SC6
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { closeAll, openPage } from "./page.js";
import { compare, packFile, readPack, stateOf, structureOf } from "./structural.js";
import type { Finding, PackState, Structure } from "./structural.js";
import { trackerFile } from "./trackerFile.js";

afterEach(closeAll);

const PREVIEW = { phase: "beta" as const, organisation: "Preview organisation", serviceName: "OspreyFlow preview", bannerText: "Preview: synthetic data only" };

/** The tracker's pages the kit renders from a recording: `[path, recording]`, as the frame row's test lists them. */
const RENDERED: Record<string, readonly [string, string]> = {
  home: ["/", "home"],
  "cases-list": ["/cases", "batch8-cases-list"],
  account: ["/account", "account"],
  search: ["/cases/search?case=c-quay&q=harbour", "search-results"],
  ask: ["/cases/ask?case=c-harbour", "ask-editor"],
  "case-settings": ["/cases?case=c-quay", "case-page"],
  boards: ["/cases/boards?case=c-quay", "batch8-boards"],
  rules: ["/rules?case=case-b9", "b9-rules"],
  "alert-queue": ["/alert-queue?case=case-b4", "b4-queue-one-alert"],
  "admin-home": ["/admin", "admin-index"],
  "admin-people": ["/admin?section=people&person=p-alex", "admin-people"],
  reports: ["/reports?case=case-wing", "reports-figures"],
  graph: ["/cases/graph?case=c-harbour", "graph"],
  map: ["/cases/map?case=c-quay&graph=now", "batch8-case-map"],
  timeline: ["/cases/timeline?case=c-quay", "timeline-days"],
};

/** The pack's state for a page where it is not the screen's own first state (the tracker names the screen, not the state). */
const STATE: Record<string, string> = {};

const here = dirname(fileURLToPath(import.meta.url));
const KNOWN_FILE = join(here, "structuralKnown.json");
const known = (): Record<string, string> => JSON.parse(readFileSync(KNOWN_FILE, "utf8")) as Record<string, string>;

const doc = (html: string): Document => new JSDOM(html, { url: "https://pages.test/" }).window.document;

/** A page that is v9's own structure, to plant faults in: built as a document from the state's words. */
const STATE_V9: PackState = {
  h1Count: 1,
  headings: ["h1 Your account", "h2 Signing in", "h2 Your work", "h3 Settings"],
  buttons: ["Search", "AI Ask AI", "Sign out everywhere else"],
  tabs: ["Graph", "Map", "Reports (3)"],
};
const PAGE_V9 = `<body><header>x</header><nav aria-label="Places"><a href="/">Home</a></nav><main><h1>Your account</h1>
<h2>Signing in</h2><h2>Your work</h2><h3>Settings</h3><button>Sign out everywhere else</button></main>
<nav class="app-case-tabs"><a href="#">Graph</a><a href="#">Map</a><a href="#">Reports</a></nav><footer>x</footer></body>`;
const failing = (found: Finding[]): string[] => found.filter((f) => !f.ok).map((f) => f.check);
const planted = (change: (s: string) => string): string[] => failing(compare(STATE_V9, structureOf(doc(change(PAGE_V9)))));

describe("the structural check finds each fault it is for (rule 15)", () => {
  it("SC5: v9's own structure passes", () => {
    expect(failing(compare(STATE_V9, structureOf(doc(PAGE_V9))))).toEqual([]);
  });
  it("SC1: no h1, two h1, no main, no footer", () => {
    expect(planted((s) => s.replace("<h1>Your account</h1>", ""))).toContain("h1");
    expect(planted((s) => s.replace("<h1>Your account</h1>", "<h1>Your account</h1><h1>Again</h1>"))).toContain("h1");
    expect(planted((s) => s.replace("<main>", "<div>").replace("</main>", "</div>"))).toContain("landmarks");
    expect(planted((s) => s.replace("<footer>x</footer>", ""))).toContain("landmarks");
  });
  it("SC2: a heading changed, two swapped, one missing", () => {
    expect(planted((s) => s.replace("<h2>Signing in</h2>", "<h2>Signing on</h2>"))).toContain("headings");
    expect(planted((s) => s.replace("<h2>Signing in</h2><h2>Your work</h2>", "<h2>Your work</h2><h2>Signing in</h2>"))).toContain("headings");
    expect(planted((s) => s.replace("<h3>Settings</h3>", ""))).toContain("headings");
    expect(planted((s) => s.replace("<h1>Your account</h1>", "<h1>Your profile</h1>"))).toContain("h1");
  });
  it("SC3: an action's words changed or left off", () => {
    expect(planted((s) => s.replace("Sign out everywhere else", "Sign out"))).toContain("actions");
    expect(planted((s) => s.replace("<button>Sign out everywhere else</button>", ""))).toContain("actions");
  });
  it("SC4: a tab left off", () => {
    expect(planted((s) => s.replace('<a href="#">Map</a>', ""))).toContain("tabs");
  });
});

const trackerPrototypes = (): Record<string, string> | null => {
  const file = trackerFile();
  if (file === null) return null;
  return Object.fromEntries([...readFileSync(file, "utf8").matchAll(/^\s*- \{id: ([a-z0-9-]+),.*?\bprototype: ([a-z0-9]+),/gm)].map((m) => [m[1] as string, m[2] as string]));
};
const packPath = packFile();
const prototypes = trackerPrototypes();
const ready = packPath !== null && prototypes !== null;

describe.skipIf(!ready)("each built page against v9's pack", () => {
  it("SC6: every difference from v9 is named in structuralKnown.json, and none named is gone", async () => {
    const pack = readPack(packPath as string);
    const seen: Record<string, string> = {};
    const rows: string[] = ["| Page | v9 screen | landmarks | h1 | headings | actions | tabs |", "| --- | --- | --- | --- | --- | --- | --- |"];
    const details: string[] = [];
    for (const [id, [path, recording]] of Object.entries(RENDERED)) {
      const screen = (prototypes as Record<string, string>)[id];
      const state = screen === undefined ? undefined : stateOf(pack, screen, STATE[id]);
      if (state === undefined) {
        rows.push(`| ${id} | ${screen ?? "?"} | no state in the pack | | | | |`);
        seen[`${id}/pack`] = "no state of v9's pack for this page";
        continue;
      }
      const page = await openPage(path, { recording, app: { frame: PREVIEW } });
      const structure: Structure = structureOf(doc(page.html));
      const found = compare(state, structure);
      rows.push(`| ${id} | ${screen} | ${found.map((f) => (f.ok ? "pass" : "FAIL")).join(" | ")} |`);
      for (const f of found) {
        if (!f.ok) {
          seen[`${id}/${f.check}`] = f.detail;
          details.push(`${id}/${f.check}: ${f.detail}`);
        }
      }
    }
    const out = process.env.OSPREY_STRUCTURAL_TABLE;
    if (out !== undefined && out !== "") writeFileSync(out, `${rows.join("\n")}\n\n${details.join("\n")}\n`);
    const named = known();
    expect(Object.keys(seen).filter((k) => !(k in named)).sort(), "differences from v9 that are not named").toEqual([]);
    expect(Object.keys(named).filter((k) => !(k in seen)).sort(), "differences named that are gone: remove them").toEqual([]);
  });
});
