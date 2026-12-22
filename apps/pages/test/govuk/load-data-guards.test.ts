/**
 * izi 052 A0 / 054: two guards on the Load data frame, each shown red on a planted violation (rule 15) before it was trusted.
 *
 *  - LG1: the product's side menu, section by section, is the frozen prototype's `LD.M` (2026-12-14): a leaf missing, extra or renamed
 *    fails, unless it is on the allowed list below with its reason (the owner's deferred or added leaves).
 *  - LG2: every Load data page draws exactly one h1 in its main landmark (the heading is said once).
 *  - LG3/LG4: the two checks themselves fail on a planted violation, with the shape the real call site produces.
 */
import { afterEach, describe, expect, it } from "vitest";

import { GROUPS } from "../../server/views/loadDataNav.js";
import { ALL_RIGHTS, DATASET, person, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

/** `LD.M` of OspreyFlow_prototype_0.7.5_frozen_2026-12-14.html, section by section, the leaves' words. */
const PROTOTYPE: Record<string, string[]> = {
  "Domain model": ["The model", "Proposals and versions"],
  "Data sources": ["Sources", "Connect a source", "Cloud storage and other services", "A source and its settings", "Profile of a source", "Markings and handling codes"],
  "Data mappings": ["Dataset map", "Pipeline editor", "Test before loading", "Load rules"],
  Lists: ["Reference lists", "Screening lists"],
  "Runs and schedules": ["Runs", "One run, and undoing it", "Run now and schedules", "Releases", "Promote to live", "Publish and export"],
  "Data submissions": ["Review submitted data"],
  "Provenance reports": ["Provenance report"],
};

/** Differences the owner has accepted, each with its reason. A leaf listed here may be missing or extra; anything else may not. */
const ALLOWED: Record<string, { missing: string[]; extra: string[] }> = {
  "Domain model": { missing: [], extra: ["Probable-match rules"] }, // 0.7.6 item P.B p: D-194, built though no prototype draws it
  "Data sources": { missing: ["A source and its settings", "Profile of a source"], extra: [] }, // reached from a source's row (owner, 13 Dec)
  "Runs and schedules": {
    missing: ["One run, and undoing it", "Run now and schedules", "Promote to live", "Publish and export"], // a run's page; renamed and folded in 0.7.5
    extra: ["Held rows", "Deploy and run now"],
  },
  "Data submissions": { missing: [], extra: ["Promotions from cases", "Drawn merges"] }, // the owner's option B
};

export function menuProblems(product: Record<string, string[]>): string[] {
  const out: string[] = [];
  for (const [section, leaves] of Object.entries(PROTOTYPE)) {
    const have = product[section];
    if (have === undefined) { out.push(`section missing: ${section}`); continue; }
    const allowed = ALLOWED[section] ?? { missing: [], extra: [] };
    for (const l of leaves) if (!have.includes(l) && !allowed.missing.includes(l)) out.push(`${section}: missing "${l}"`);
    for (const l of have) if (!leaves.includes(l) && !allowed.extra.includes(l)) out.push(`${section}: extra or renamed "${l}"`);
  }
  for (const section of Object.keys(product)) if (!(section in PROTOTYPE)) out.push(`section extra: ${section}`);
  return out;
}

export function h1Count(html: string): number {
  const main = /<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? html;
  return (main.match(/<h1[\s>]/g) ?? []).length;
}

const productMenu = (): Record<string, string[]> => Object.fromEntries(GROUPS.map((g) => [g.heading, g.leaves.map((l) => l.text)]));

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PAGES = [
  "/studio/model", "/studio/model/proposals", "/studio/model?view=lists", "/studio/sources", "/studio/connect", "/studio/dataset-map",
  "/studio/pipelines?view=list", "/studio/verify", "/studio/load-rules", "/studio/screening-lists", "/studio/runs", "/studio/runs/external",
  "/studio/publish", "/studio/releases",
];

describe("the Load data frame's guards (izi 052 A0)", () => {
  it("LG1: the product's menu is the prototype's leaves, apart from the accepted differences", () => {
    expect(menuProblems(productMenu())).toEqual([]);
  });

  it("LG2: every Load data page draws exactly one h1", async () => {
    const w = await world(person({ rights: ALL_RIGHTS }), [], { tree: "govuk" });
    open.push(w);
    for (const p of PAGES) {
      const res = await w.get(`${p}${p.includes("?") ? "&" : "?"}dataset=${DATASET}`);
      expect(res.status, p).toBe(200);
      expect(h1Count(res.text), p).toBe(1);
    }
  });

  it("LG5 (izi 060): the menu is headed Load data, its sections are numbered 1 to 7 as the strip's, and Provenance report is a leaf (LG1)", async () => {
    const w = await world(person({ rights: ALL_RIGHTS }), [], { tree: "govuk" });
    open.push(w);
    const res = await w.get(`/studio/model?dataset=${DATASET}`);
    const nav = /<nav class="app-side-nav"[\s\S]*?<\/nav>/.exec(res.text)?.[0] ?? "";
    expect(res.text).toMatch(/data-label-title="Load data"/);
    const heads = [...nav.matchAll(/id="side-nav-group-\d+">([\s\S]*?)<\/div>/g)].map((m) => (m[1] as string).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim());
    expect(heads).toEqual(["1 Domain model", "2 Data sources", "3 Data mappings", "4 Lists", "5 Runs and schedules", "6 Data submissions", "7 Provenance reports"]);
  });

  it("LG6 (izi 060): no page draws the This dataset: block, the collapsed Roles, teams and Authors row or the unit's-datasets hint, except Who can work on it, which keeps the roles", async () => {
    const w = await world(person({ rights: ALL_RIGHTS }), [], { tree: "govuk" });
    open.push(w);
    for (const p of PAGES) {
      const res = await w.get(`${p}${p.includes("?") ? "&" : "?"}dataset=${DATASET}`);
      expect(res.text, p).not.toContain("This dataset:");
      expect(res.text, p).not.toContain("Roles, teams and Authors");
      expect(res.text, p).not.toContain("Your unit's datasets.");
    }
    const access = await w.get(`/studio?dataset=${DATASET}&view=access`);
    expect(access.text).toContain("Roles, teams and Authors");
    expect(access.text).not.toContain("This dataset:");
  });

  it("LG3: the menu check fails for a leaf removed, renamed or added (planted, in the shape the page's menu gives)", () => {
    const base = productMenu();
    expect(menuProblems({ ...base, "Domain model": ["The model"] })).toContain('Domain model: missing "Proposals and versions"');
    expect(menuProblems({ ...base, Lists: ["Reference list", "Screening lists"] })).toEqual(['Lists: missing "Reference lists"', 'Lists: extra or renamed "Reference list"']);
    expect(menuProblems({ ...base, "Data mappings": [...(base["Data mappings"] ?? []), "Patterns"] })).toEqual(['Data mappings: extra or renamed "Patterns"']);
    const { Lists: _gone, ...without } = base;
    expect(menuProblems(without)).toEqual(["section missing: Lists"]);
  });

  it("LG4: the h1 check fails for a heading said twice and for none", () => {
    expect(h1Count("<main><h1>Connect</h1><h1>Connect</h1></main>")).toBe(2);
    expect(h1Count("<main><h2>Connect</h2></main>")).toBe(0);
    expect(h1Count("<h1>nav</h1><main><h1>One</h1></main>")).toBe(1);
  });
});
