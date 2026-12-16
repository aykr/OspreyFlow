/**
 * Load data's four-step tracker and its button (0.7.5 group 1; the binding prototype's `studio` screen, "Sources and pipelines": the
 * steps, one guide for the step to do next, and *Do this step for me*; scenario TK, TK1 to TK6). The tracker is on Load data's own page
 * (`/studio`), from what the frame's strip read, and its button opens the step's one action with the page's own defaults, for the
 * person to confirm: a link, never a write, and no read of its own.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the next step is not the first that is not done (a step not known skipped as if it were done)          -> TK1
 *  - a step's status said as Not started where its read was refused or failed (rule 2)                     -> TK1, TK2
 *  - the button writes, or the page reads something the strip did not                                      -> TK3
 *  - the button drawn for a person whose rights say it will be refused (and no word of why)                 -> TK4
 *  - the button's link not reaching the action it names (the page it opens refusing or empty)              -> TK5
 *  - the tracker drawn on any page but Load data's own                                                     -> TK6
 * The fake Conduit is the Studio tests' (`test/support/fakeConduit.ts`). Synthetic throughout (rule 9).
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { TRACKER_WORDS, nextUnmapped, trackerOf } from "../../server/views/studioTracker.js";
import type { TrackerInput } from "../../server/views/studioTracker.js";
import type { FakeModel } from "../support/fakeConduit.js";
import { DATASET, person, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const open: World[] = [];
async function make(me = person()): Promise<World> {
  const w = await world(me, [], { tree: "govuk" });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

// ------------------------------------------------------------------------------------------------ the pure tracker

const PATHS: Record<string, string> = {
  "studio-model-text": "/studio/model",
  "studio-sources": "/studio/sources",
  "studio-dataset-map": "/studio/dataset-map",
  "studio-pipelines-place": "/studio/pipelines",
  "studio-connect": "/studio/connect",
};
const version = (state: "live" | "draft", v: number) => ({
  dataset_id: "ds", version: v, state, packs: {}, extensions: [], reference_lists: [], created_at: "2026-11-01T09:00:00Z", created_by: "a", made_live_at: null, made_live_by: null, reverted_from: null, revision: "r1",
});
const modelRead = (live: boolean, draft: boolean): TrackerInput["modelRead"] => ({ status: 200, json: { live: live ? version("live", 1) : null, draft: draft ? version("draft", 2) : null } });
const base = (over: Partial<TrackerInput> = {}): TrackerInput => ({
  datasetId: "ds",
  pathOf: (id) => PATHS[id],
  rights: null,
  modelRead: modelRead(true, false),
  sources: new Map([["calls.csv", "Calls"], ["visits.csv", "Visits"]]),
  pipelines: [],
  ...over,
});
const pipe = (location: string, status = "draft") => ({ recipe_id: `r-${location}`, dataset_id: "ds", source_location: location, status });
const statuses = (input: TrackerInput): string[] => trackerOf(input).steps.map((s) => s.status);

describe("Load data's tracker, as a function of what the strip read", () => {
  it("TK1: the next step is the first not done; each state names its own action, with the page's defaults", () => {
    // A draft open: the next is step 1, and its button opens the draft's impact and Make live.
    const draft = trackerOf(base({ modelRead: modelRead(false, true) }));
    expect(draft.steps.map((s) => s.next)).toEqual([true, false, false, false]);
    expect(draft.steps[0]?.status).toBe("In progress");
    expect(draft.guide?.action).toEqual({ text: "Do this step for me", href: "/studio/model?dataset=ds&view=make-live", hint: TRACKER_WORDS.opens.makeLive });
    expect(draft.guide?.text).toBe("Step 1. " + TRACKER_WORDS.guide[0]);
    // No model and no draft: the Model page.
    const none = trackerOf(base({ modelRead: modelRead(false, false) }));
    expect(none.steps[0]?.status).toBe("Not started");
    expect(none.guide?.action?.href).toBe("/studio/model?dataset=ds");
    // A live model, no source: step 2, the files loaded but not registered.
    const noSources = trackerOf(base({ sources: new Map() }));
    expect(statuses(base({ sources: new Map() }))).toEqual(["Done", "Not started", "Not started", "Not started"]);
    expect(noSources.guide?.action).toEqual({ text: "Do this step for me", href: "/studio/sources?dataset=ds&register=files", hint: TRACKER_WORDS.opens.sources });
    // Two sources, one with a pipeline: step 3 In progress, and the button builds the other's, its file chosen.
    const half = trackerOf(base({ pipelines: [pipe("calls.csv")] }));
    expect(half.steps.map((s) => s.status)).toEqual(["Done", "Done", "In progress", "Not started"]);
    expect(half.guide?.action).toEqual({ text: "Build the next pipeline for me", href: "/studio/connect?dataset=ds&source=visits.csv", hint: TRACKER_WORDS.opens.connect("Visits") });
    // Every source has a pipeline, none deployed: step 4, a guide and no button (the prototype draws none).
    const four = trackerOf(base({ pipelines: [pipe("calls.csv"), pipe("visits.csv")] }));
    expect(four.steps.map((s) => s.next)).toEqual([false, false, false, true]);
    expect(four.guide?.text.startsWith("Step 4. ")).toBe(true);
    expect(four.guide?.action).toBeNull();
    // One deployed: all four done.
    const all = trackerOf(base({ pipelines: [pipe("calls.csv", "published"), pipe("visits.csv")] }));
    expect(all.steps.every((s) => s.done)).toBe(true);
    expect(all.guide).toBeNull();
    expect(all.allDone).toBe(TRACKER_WORDS.allDone);
  });

  it("TK2: a read that was refused or failed is Not known, never Not started; a step not known is still the one to look at next", () => {
    const blind = base({ modelRead: undefined, sources: null, pipelines: null });
    expect(statuses(blind)).toEqual(["Not known", "Not known", "Not known", "Not known"]);
    expect(trackerOf(blind).steps[0]?.next).toBe(true);
    // A refused model read (the Conduit said no) is not "no model".
    expect(trackerOf(base({ modelRead: { status: 403, json: undefined } })).steps[0]?.status).toBe("Not known");
    // Sources read, pipelines not: step 3 cannot be said.
    expect(statuses(base({ pipelines: null }))).toEqual(["Done", "Done", "Not known", "Not known"]);
    // A pipeline of another dataset is not this dataset's.
    expect(statuses(base({ pipelines: [{ recipe_id: "x", dataset_id: "other", source_location: "calls.csv", status: "published" }] }))).toEqual(["Done", "Done", "Not started", "Not started"]);
    expect(nextUnmapped(new Map([["a", "A"]]), [{ dataset_id: "other", source_location: "a" }], "ds")).toBe("a");
  });

  it("TK4: a person whose rights say they cannot do the step is not given the button, and is told which right", () => {
    const cannot = trackerOf(base({ rights: new Set(["edit_pipelines"]), modelRead: modelRead(false, true) }));
    expect(cannot.guide?.action).toBeNull();
    expect(cannot.guide?.needs).toBe("Doing this step needs Edit domain model. Ask an administrator to give it to you.");
    // Step 3 asks for Edit pipelines; a holder of the others is told so.
    const step3 = trackerOf(base({ rights: new Set(["edit_target_model", "add_ingest_files"]), pipelines: [pipe("calls.csv")] }));
    expect(step3.guide?.action).toBeNull();
    expect(step3.guide?.needs).toContain("Edit pipelines");
    // Rights not read: the button is offered and the Conduit decides.
    expect(trackerOf(base({ rights: null, modelRead: modelRead(false, true) })).guide?.action).not.toBeNull();
  });
});

// ------------------------------------------------------------------------------------------------ the page

const docOf = (html: string): Document => new JSDOM(html).window.document;
const FRAME = `/studio?dataset=${DATASET}`;

const DRAFT: FakeModel = { dataset_id: DATASET, version: 2, state: "draft", packs: {}, extensions: [], reference_lists: [], created_at: "2026-12-01T09:00:00Z", created_by: "acct-tom", made_live_at: null, made_live_by: null, reverted_from: null, revision: "rev-1" };

describe("Load data's tracker on the page", () => {
  it("TK3: the page draws the steps, the next step's guide and its button; the button is a link, and nothing is written or read that the strip did not", async () => {
    const w = await make(person({ id: "acct-tom", pipelines: [], sources: [{ id: "s1", location: "calls.csv", name: "Calls" }] }));
    w.conduit.models.set(DATASET, { live: null, draft: DRAFT });
    const before = w.conduit.calls.length;
    const res = await w.get(FRAME);
    expect(res.status).toBe(200);
    const doc = docOf(res.text);
    // Amendment 29: the strip is the only step sequence in Load data; the four-step tracker nested in the page is gone.
    expect(doc.querySelector("section.studio-tracker ol")).toBeNull();
    expect(doc.querySelectorAll("ol")).toHaveLength(1);
    expect(doc.querySelector(".studio-tracker__guide p")?.textContent).toBe("Step 1. " + TRACKER_WORDS.guide[0]);
    const button = doc.querySelector("section.studio-tracker a.govuk-button");
    expect(button?.textContent?.trim()).toBe("Do this step for me");
    expect(button?.getAttribute("href")).toBe(`/studio/model?dataset=${DATASET}&view=make-live`);
    // Nothing is written; every read is one the frame's strip makes (the same set as any other Load data page's).
    const calls = w.conduit.calls.slice(before);
    expect(calls.filter((c) => c.method !== "GET")).toEqual([]);
    const other = await make(person({ id: "acct-tom", pipelines: [], sources: [{ id: "s1", location: "calls.csv", name: "Calls" }] }));
    other.conduit.models.set(DATASET, { live: null, draft: DRAFT });
    const otherBefore = other.conduit.calls.length;
    await other.get(`/studio/runs?dataset=${DATASET}`);
    const stripReads = (c: typeof calls): string[] => [...new Set(c.map((x) => x.path))].sort();
    expect(stripReads(calls)).toEqual(stripReads(other.conduit.calls.slice(otherBefore)));
  });

  it("TK4b: a reader without the right to do the step sees the step in words and no button", async () => {
    const w = await make(person({ rights: ["edit_pipelines"], pipelines: [] }));
    const doc = docOf((await w.get(FRAME)).text);
    expect(doc.querySelector("section.studio-tracker a.govuk-button")).toBeNull();
    expect(doc.querySelector(".studio-tracker__guide")?.textContent).toContain("Doing this step needs Edit domain model.");
  });

  it("TK5: each button opens the action it names: the draft's Make live, the files to register, the new pipeline's Connect form", async () => {
    // Step 1: the make-live page for the draft.
    const one = await make(person({ id: "acct-tom", pipelines: [], sources: [] }));
    one.conduit.models.set(DATASET, { live: null, draft: DRAFT });
    const href1 = docOf((await one.get(FRAME)).text).querySelector("a.govuk-button")?.getAttribute("href") ?? "";
    const made = await one.get(href1);
    expect(made.status).toBe(200);
    expect(made.text).toContain("Make version 2 live");
    // Step 2: the files loaded but not registered.
    const two = await make(person({ pipelines: [], sources: [] }));
    two.conduit.models.set(DATASET, { live: { ...DRAFT, state: "live", version: 1 }, draft: null });
    const href2 = docOf((await two.get(FRAME)).text).querySelector("a.govuk-button")?.getAttribute("href") ?? "";
    expect(href2).toBe(`/studio/sources?dataset=${DATASET}&register=files`);
    const files = await two.get(href2);
    expect(files.status).toBe(200);
    expect(files.text).toContain("Files loaded but not registered");
    // Step 3: a new pipeline's Connect form, the source's file named in the address.
    const three = await make(person({ pipelines: [], sources: [{ id: "s1", location: "calls.csv", name: "Calls" }] }));
    three.conduit.models.set(DATASET, { live: { ...DRAFT, state: "live", version: 1 }, draft: null });
    const page3 = docOf((await three.get(FRAME)).text);
    expect(page3.querySelector("a.govuk-button")?.textContent?.trim()).toBe("Build the next pipeline for me");
    const href3 = page3.querySelector("a.govuk-button")?.getAttribute("href") ?? "";
    expect(href3).toBe(`/studio/connect?dataset=${DATASET}&source=calls.csv`);
    expect((await three.get(href3)).status).toBe(200);
  });

  it("TK6: the tracker is Load data's own page's alone", async () => {
    const w = await make();
    const frame = docOf((await w.get(FRAME)).text);
    expect(frame.querySelector("main section.studio-tracker")).not.toBeNull();
    // izi 060: the state block is gone from the frame; the tracker is the page's one summary of where the dataset stands.
    expect(frame.querySelector("main #studio-state")).toBeNull();
    for (const elsewhere of ["/studio/runs", "/studio/model", "/studio/sources", "/studio/pipelines", "/studio/review-submitted"]) {
      expect(docOf((await w.get(elsewhere + "?dataset=" + DATASET)).text).querySelector("section.studio-tracker"), elsewhere).toBeNull();
    }
  });
});
