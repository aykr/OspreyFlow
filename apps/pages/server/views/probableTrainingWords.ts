/**
 * Training a dataset's probable-match weights: the words (0.7.6 item P.C p; ADR-021 Amendment 2; D-194). A view of the Probable-match
 * rules page (`probableMatchRules.ts`). The weights a version learned are said in words, for each field and each agreement level, never as
 * the matching library's own model; the library is named with its version (the owner, 18 December 2026).
 */

/** One trained version as `GET …/probable-match-rules/{type}/training` answers it. */
export interface TrainedVersion {
  version: number;
  status: "trained" | "published" | "superseded";
  records: number;
  pairs: number;
  trained_by: string;
  trained_at: string | null;
  published_by: string | null;
  published_at: string | null;
  fields: { name: string; levels: { label: string; m: number | null; u: number | null }[] }[];
}

export interface TrainingList {
  entity_type: string;
  versions: TrainedVersion[];
  floor: string;
  library: string;
}

/** A share as a person reads it: `0.91` is "91%"; a small one keeps one decimal ("0.4%"); none known is said so. */
export function percent(share: number | null): string {
  if (share === null) return "an unknown share";
  const p = share * 100;
  return `${p >= 10 || Number.isInteger(p) ? Math.round(p) : Math.round(p * 10) / 10}%`;
}

const date = (at: string | null): string => (at === null ? "" : at.slice(0, 10));
const by = (who: string, at: string | null): string => (date(at) === "" ? who : `${who}, ${date(at)}`);

export const TRAINING_WORDS = {
  title: "Load data · Train probable-match weights",
  heading: (type: string) => `Train the weights for ${type}`,
  intro:
    "Training learns, from the records already in this dataset, how much each agreement counts towards two records being the same thing. A trained version is kept for a second person to publish; publishing scores the dataset's probable matches again with it. Links stay inferred and are never merged.",
  library: (library: string) => `Probable matches are scored with ${library}.`,
  back: "Back to the probable-match rules",
  trainLink: (type: string) => `Train the weights for ${type}…`,
  caption: (type: string) => `Trained versions for ${type}`,
  columns: ["Version", "Status", "Records", "Compared pairs", "Trained", "Published"],
  status: { trained: "Trained, not yet published", published: "Published", superseded: "Replaced by a later version" },
  trained: (who: string, at: string | null) => by(who, at),
  published: (who: string | null, at: string | null) => (who === null ? "Not published" : by(who, at)),
  count: (n: number) => n.toLocaleString("en-GB"),
  empty: (type: string) => `No weights have been trained for ${type} yet.`,
  learnedHeading: (version: number) => `What version ${version} learned`,
  learned: (field: string, label: string, same: string, random: string) =>
    `${field}: ${label} is found in ${same} of records that are the same thing and ${random} of random pairs.`,
  train: (type: string) => `Train new weights for ${type}`,
  trainHint: "Uses every record of the type in this dataset, so it needs someone who may see them all. It can take a few minutes.",
  impactLink: (version: number) => `See what publishing version ${version} would change`,
  publish: (version: number) => `Publish version ${version}`,
  publishHint: "Someone other than the person who trained it must publish it. Probable matches are scored again in the background.",
  trainedBanner: (version: number) => `Version ${version} is trained. Look at what it learned, then someone else can publish it.`,
  bannerTitle: "Done",
  refusedWhat: "Reading the trained weights",
  unreadable: "The trained weights could not be read just now. Try again in a few minutes.",
  failed: "That could not be done just now. Nothing was changed. Try again in a few minutes.",
  problemTitle: "There is a problem",
} as const;
