/**
 * Load data's four-step tracker (0.7.5 group 1; the binding prototype's `studio` screen, "Sources and pipelines": the steps, one
 * guide for the step to do next, and its button). Drawn on Load data's own page for the open dataset, under the dataset's state line.
 *
 * **What the button does.** The prototype's *Do this step for me* does the step at once. Here it opens the step's one action, filled
 * in with the defaults its own page already offers, for the person to confirm: a link to that page, never a write. It writes nothing
 * and reads nothing: every fact is one the frame's own strip read already made (`studio.ts`, `readStrip`), so no new read is added and
 * the access control is the strip's own (rules 3 and 4). A fact the strip could not read is said as "Not known", never as "Not
 * started" (rule 2). A step whose page the person's own rights say they cannot act on carries no button, only the right in words; the
 * Conduit still authorises the page it would have opened (presentation, never a gate).
 *
 *   1 Domain model     the draft open: its impact and *Make live* (`/studio/model?view=make-live`); none open: the Model page
 *   2 Sources          the files loaded but not registered, registered in one step (`/studio/sources?register=files`)
 *   3 Dataset map      the next registered source with no pipeline: a new pipeline's Connect form with its file chosen
 *   4 Pipeline editor  no button: a pipeline is built on its own canvas (the prototype draws none either)
 */
import { STEP_STATUS } from "./loadDataNav.js";
import type { StepStatus } from "./loadDataNav.js";
import { readModel } from "./modelWords.js";
import { STUDIO_WORDS, isDeployed, rightName } from "./studioWords.js";
import type { Pipeline } from "./studioWords.js";

export const TRACKER_WORDS = {
  label: "Load data, the four steps",
  heading: "Where this dataset stands",
  /** The status a step is in when some of it is done: more sources than pipelines, a draft model open. */
  inProgress: "In progress",
  doThis: "Do this step for me",
  buildNext: "Build the next pipeline for me",
  /** What the button does, in words: it opens, for the person to confirm. */
  opens: {
    makeLive: "Opens the draft's impact and Make live, for you to confirm.",
    model: "Opens the Model page, where a draft is started and made live.",
    sources: "Opens the files loaded but not registered, ticked and marked as the page offers, for you to confirm.",
    connect: (file: string): string => `Opens a new pipeline's Connect form with ${file} chosen, for you to confirm.`,
  },
  needs: (right: string): string => STUDIO_WORDS.readNeeds("Doing this step", right),
  allDone: "All four steps are done. Runs, Releases and the lists are in the steps above.",
  guide: [
    "Declare what the dataset may hold: its entity types, link types and reference lists. Then make the model live.",
    "Register the sources this dataset will read. Each carries its marking and how often it refreshes.",
    "The dataset map: sources on the left, the domain model on the right. Pipelines fill the middle as you build them. Select anything to see its detail on the right.",
    "Develop one pipeline on its canvas, left to right: sources, then transformations, then targets. A pipeline must finish in at least one target item or link from the domain model.",
  ],
} as const;

export type TrackerStatus = StepStatus | typeof TRACKER_WORDS.inProgress;

export interface TrackerStep {
  n: number;
  name: string;
  /** The step's own page on this dataset; null when this tree does not serve it. */
  href: string | null;
  status: TrackerStatus;
  done: boolean;
  /** The step to do next: its guide and button are drawn. */
  next: boolean;
}

export interface Tracker {
  steps: TrackerStep[];
  /** The next step's guide: "Step 2. …"; null when all four are done. */
  guide: { text: string; action: { text: string; href: string; hint: string } | null; needs: string | null } | null;
  allDone: string | null;
}

/** What the frame's strip read, taken whole: nothing here is read again. */
export interface TrackerInput {
  datasetId: string;
  /** The tree's pages by FUNCTIONS id (`pagePathsById`). */
  pathOf: (id: string) => string | undefined;
  /** The person's rights, or null where they were not read (the Conduit decides all the same). */
  rights: ReadonlySet<string> | null;
  /** `GET …/model` as the strip answered it; absent when not read. */
  modelRead: { status: number; json: unknown } | undefined;
  /** The registered sources' locations; null where the read was refused or failed. */
  sources: ReadonlyMap<string, string> | null;
  /** The dataset's pipelines (the registry's list, not superseded); null where not read. */
  pipelines: readonly Pipeline[] | null;
}

const on = (path: string, datasetId: string, extra: Record<string, string> = {}): string =>
  `${path}?${new URLSearchParams({ dataset: datasetId, ...extra }).toString()}`;

/** The first registered source that no pipeline of the dataset reads, by its location; undefined when every one has one. */
export function nextUnmapped(sources: ReadonlyMap<string, string>, pipelines: readonly Pipeline[], datasetId: string): string | undefined {
  const read = new Set(pipelines.filter((p) => p.dataset_id === datasetId).map((p) => p.source_location ?? ""));
  return [...sources.keys()].find((location) => !read.has(location));
}

export function trackerOf(input: TrackerInput): Tracker {
  const { datasetId, rights } = input;
  const may = (right: string): boolean => rights === null || rights.has(right);
  const model = input.modelRead !== undefined && input.modelRead.status === 200 ? readModel(input.modelRead.json) : undefined;
  const mine = input.pipelines === null ? null : input.pipelines.filter((p) => p.dataset_id === datasetId);
  const unmapped = input.sources === null || mine === null ? undefined : nextUnmapped(input.sources, mine, datasetId);

  const modelStatus: TrackerStatus =
    model === undefined ? STEP_STATUS.notKnown : model.live !== null ? STEP_STATUS.done : model.draft !== null ? TRACKER_WORDS.inProgress : STEP_STATUS.notStarted;
  const sourcesStatus: TrackerStatus = input.sources === null ? STEP_STATUS.notKnown : input.sources.size > 0 ? STEP_STATUS.done : STEP_STATUS.notStarted;
  const mapStatus: TrackerStatus =
    mine === null || input.sources === null
      ? STEP_STATUS.notKnown
      : mine.length === 0
        ? STEP_STATUS.notStarted
        : unmapped === undefined
          ? STEP_STATUS.done
          : TRACKER_WORDS.inProgress;
  const editorStatus: TrackerStatus = mine === null ? STEP_STATUS.notKnown : mine.some(isDeployed) ? STEP_STATUS.done : STEP_STATUS.notStarted;

  const place = (id: string): string | null => {
    const path = input.pathOf(id);
    return path === undefined ? null : on(path, datasetId);
  };
  const statuses = [modelStatus, sourcesStatus, mapStatus, editorStatus];
  const names = ["Domain model", "Sources", "Dataset map", "Pipeline editor"];
  const hrefs = [place("studio-model-text"), place("studio-sources"), place("studio-dataset-map"), place("studio-pipelines-place")];
  const dones = statuses.map((s) => s === STEP_STATUS.done);
  // The step to do next: the first not done. A step that is not known is still the next to look at, never skipped as if done.
  const nextAt = dones.indexOf(false);
  const steps: TrackerStep[] = names.map((name, i) => ({ n: i + 1, name, href: hrefs[i] ?? null, status: statuses[i] as TrackerStatus, done: dones[i] as boolean, next: i === nextAt }));

  if (nextAt < 0) return { steps, guide: null, allDone: TRACKER_WORDS.allDone };

  const text = `Step ${nextAt + 1}. ${TRACKER_WORDS.guide[nextAt] as string}`;
  let action: { text: string; href: string; hint: string } | null = null;
  let right: string | null = null;
  if (nextAt === 0) {
    right = "edit_target_model";
    const modelPath = input.pathOf("studio-model-text");
    if (modelPath !== undefined && may(right)) {
      action =
        model?.draft != null
          ? { text: TRACKER_WORDS.doThis, href: on(modelPath, datasetId, { view: "make-live" }), hint: TRACKER_WORDS.opens.makeLive }
          : { text: TRACKER_WORDS.doThis, href: on(modelPath, datasetId), hint: TRACKER_WORDS.opens.model };
    }
  } else if (nextAt === 1) {
    right = "add_ingest_files";
    const sourcesPath = input.pathOf("studio-sources");
    if (sourcesPath !== undefined && may(right)) {
      action = { text: TRACKER_WORDS.doThis, href: on(sourcesPath, datasetId, { register: "files" }), hint: TRACKER_WORDS.opens.sources };
    }
  } else if (nextAt === 2) {
    right = "edit_pipelines";
    const connectPath = input.pathOf("studio-connect");
    // Only with a source to build it from: a dataset with none is told by step 2, never sent to an empty form.
    if (connectPath !== undefined && may(right) && unmapped !== undefined && input.sources !== null) {
      const name = input.sources.get(unmapped) ?? unmapped;
      action = { text: TRACKER_WORDS.buildNext, href: on(connectPath, datasetId, { source: unmapped }), hint: TRACKER_WORDS.opens.connect(name) };
    }
  }
  const needs = action === null && right !== null && !may(right) ? TRACKER_WORDS.needs(rightName(right)) : null;
  return { steps, guide: { text, action, needs }, allDone: null };
}
