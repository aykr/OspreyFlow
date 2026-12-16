/**
 * A pipeline's label as the demo holds it is its name, a full stop and a sentence about it ("Establishment plan (estates). One row per place:
 * …"). Lists draw the name as the link and the sentence as plain text under it (hand-off 007, p49, p52, p58, p60, p62: "the whole description inside the
 * link"). A label with no such stop is the name alone. Display only: nothing is stored or sent back,.
 */
export interface PipelineParts {
  /** The name: what the link says. */
  title: string;
  /** The sentence after it, or "". */
  blurb: string;
}

export function pipelineParts(label: string): PipelineParts {
  // dfl 029: split at the first stop wherever it falls. Before this, a stop past the 60th character left the whole description in the
  // link, which is what trial 99's long links were.
  const at = label.indexOf(". ");
  if (at < 3) return { title: label, blurb: "" };
  return { title: label.slice(0, at), blurb: label.slice(at + 2) };
}
