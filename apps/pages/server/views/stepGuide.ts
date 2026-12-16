/**
 * Load data's step guide (hand-off sol 017; the frozen prototype of 14 December 2026): one line under the steps on the three pages where a
 * step is done (the Domain model, Data sources, and the Dataset map), naming what the step is for, with *Do this step for me* where the
 * person may do it for them. The words are the prototype's. The line is drawn by the shared frame (`ui/loadDataFrame.njk`, `loadDataGuide`);
 * no page draws its own.
 *
 * Which steps have a button: step 1 only (the owner's answers, hand-off 019). Step 2 is the sentence and a link to Register a source: a default
 * marking, handling code, originator, owning unit and legal basis a button could use is 0.7.6. Step 3's *Build the next pipeline for me* waits for
 * the owner's approval of an amendment to ADR-140 Amendment 23 point 7.
 */
import { STUDIO_WORDS, rightName } from "./studioWords.js";

export type GuideStep = "model" | "sources" | "map";

export const STEP_GUIDE_WORDS = {
  label: "Guide to this step",
  action: "Do this step for me",
  done: "Done",
  model: { lead: "Step 1.", text: "Declare what the dataset may hold: its entity types, link types and reference lists. Then make the model live." },
  sources: { lead: "Step 2.", text: "Register the sources this dataset will read. Each carries its marking and how often it refreshes." },
  map: { lead: "Step 3 and step 5.", text: "The dataset map: sources on the left, the domain model on the right. Pipelines fill the middle as you build them. Select anything to see its detail on the right." },
  registerLink: "Register a source",
  mapAction: "Build the next pipeline for me",
  everySourceHasOne: "Every source already has a pipeline: nothing was changed.",
  nothingSuggested: (source: string): string =>
    "No column of \u201c" + source + "\u201d is recognised well enough (at 0.6 or more) to suggest a mapping, so no pipeline was made: map it yourself.",
  madeNotMapped: (pipeline: string, why: string): string => "The pipeline \u201c" + pipeline + "\u201d was made but its mapping was not saved, and it was not tested. " + why,
  modelUnread: "The domain model could not be read, so no pipeline was made. Nothing was changed.",
  catalogueUnread: "The list of adapters could not be read, so no pipeline was made. Nothing was changed.",
  builtTitle: "Built for you",
  built: (pipeline: string): string => "Pipeline \u201c" + pipeline + "\u201d is tested, not loaded.",
  testFailed: (pipeline: string, why: string): string => "Pipeline \u201c" + pipeline + "\u201d was made and mapped from the suggestions, but its test did not pass: " + why + " It is not loaded.",
  appliedHeading: "Suggested, applied by you",
  appliedLede: "These bindings were suggested from the profile and applied when you pressed Build the next pipeline for me. Change or remove any of them in the Map step; anything not suggested is still unmapped.",
  next: (label: string): string => "Go to " + label,
  /** What was done, said once on the next step's page. */
  modelLive: (version: number): string => "Model version " + String(version) + " is live.",
  alreadyDone: "That step is already done: nothing was changed.",
  noRightToBuild: "Building a pipeline needs the rights to edit pipelines and to test them, which you do not both hold. Nothing was changed.",
  noRight: "Making the model live needs the right to edit the domain model, which you do not hold. Nothing was changed.",
  notUnderstood: "That was not understood: nothing was changed.",
} as const;

/** The page, and the query that marks a different view of it, that carries each step's guide. */
const PAGES: Record<string, { step: GuideStep; views: readonly string[] }> = {
  "/studio/model": { step: "model", views: ["view"] },
  "/studio/sources": { step: "sources", views: ["view", "register", "schedule"] },
  "/studio/dataset-map": { step: "map", views: ["view"] },
};

export interface GuideDrawn {
  label: string;
  lead: string;
  text: string;
  /** "Done" with the way on, where the step is done. */
  done: { status: string; next: { text: string; href: string } | null } | null;
  /** A link in place of a button (step 2: Register a source; nothing in 0.7.5 chooses a marking or a legal basis for a person). */
  link: { text: string; href: string } | null;
  /** One neutral line in place of a link or button the person's rights do not allow (the tracker's own words: the right, and who gives it). */
  note: string | null;
  /** The button, as a POST form to the step's route. */
  action: { text: string; action: string; fields: Record<string, string>; csrf: string } | null;
}

export interface GuideInput {
  path: string;
  /** The query's names the request carries (a view of the page, not the page). */
  query: ReadonlySet<string>;
  datasetId: string;
  csrf: string;
  rights: ReadonlySet<string> | null;
  /** What the frame read of the model: whether a live version stands; `null` when it was not read. */
  model: { live: boolean; draft: boolean } | null;
  /** The sources no pipeline reads, and all the sources; `null` when either was not read. */
  sources: { waiting: number; total: number } | null;
  /** The next step's page. */
  steps: { n: number; label: string; href: string | null }[];
}

export const STEP_ROUTE = "/studio/step-guide";

/** The step a path's guide belongs to, or `null`: the guide is on these pages and no other. */
export function guideStepOf(path: string, query: ReadonlySet<string>): GuideStep | null {
  const page = PAGES[path];
  if (page === undefined || page.views.some((v) => query.has(v))) return null;
  return page.step;
}

export function stepGuideOf(input: GuideInput): GuideDrawn | null {
  const step = guideStepOf(input.path, input.query);
  if (step === null) return null;
  const words = STEP_GUIDE_WORDS[step];
  const base = { label: STEP_GUIDE_WORDS.label, lead: words.lead, text: words.text };
  if (step === "sources") {
    // Done once any source is registered (the strip's own rule). The register link stays only where nothing is registered: a person who
    // may add more has the page's own Register a source.
    if (input.sources !== null && input.sources.total > 0) {
      const toMap = input.steps.find((s) => s.n === 3);
      return { ...base, done: { status: STEP_GUIDE_WORDS.done, next: toMap?.href ? { text: STEP_GUIDE_WORDS.next(toMap.label), href: toMap.href } : null }, action: null, link: null, note: null };
    }
    // Rights read and lacking add_ingest_files: the sources were not read, so "register a source" is not their next step; say the right.
    if (input.rights !== null && !input.rights.has("add_ingest_files")) {
      return { ...base, done: null, action: null, link: null, note: STUDIO_WORDS.readNeeds("Registering a source", rightName("add_ingest_files")) };
    }
    return { ...base, done: null, action: null, note: null, link: { text: STEP_GUIDE_WORDS.registerLink, href: "/studio/sources?" + new URLSearchParams({ dataset: input.datasetId, register: "1" }).toString() } };
  }
  if (step === "map") {
    const next = input.steps.find((s) => s.n === 5);
    if (input.sources === null || input.sources.total === 0) return { ...base, done: null, action: null, link: null, note: null };
    if (input.sources.waiting === 0) {
      return { ...base, done: { status: STEP_GUIDE_WORDS.done, next: next?.href ? { text: STEP_GUIDE_WORDS.next(next.label), href: next.href } : null }, action: null, link: null, note: null };
    }
    // The rights are the manual path's: to edit pipelines and to test them (the route checks again, and the Conduit on every write).
    const may = input.rights !== null && input.rights.has("edit_pipelines") && input.rights.has("verify_pipelines");
    return { ...base, done: null, link: null, note: null, action: may ? { text: STEP_GUIDE_WORDS.mapAction, action: STEP_ROUTE, fields: { dataset: input.datasetId, step }, csrf: input.csrf } : null };
  }
  const next = input.steps.find((s) => s.n === 2);
  if (input.model?.live === true) {
    return { ...base, done: { status: STEP_GUIDE_WORDS.done, next: next?.href ? { text: STEP_GUIDE_WORDS.next(next.label), href: next.href } : null }, action: null, link: null, note: null };
  }
  // The right is the model's: a person without it, or whose rights were not read, is told the step and offered nothing (the route checks again).
  const may = input.rights !== null && input.rights.has("edit_target_model") && input.model !== null;
  return { ...base, done: null, link: null, note: null, action: may ? { text: STEP_GUIDE_WORDS.action, action: STEP_ROUTE, fields: { dataset: input.datasetId, step }, csrf: input.csrf } : null };
}
