/**
 * The proposed link types page's words and the plain logic they read from (slice IS2d; scenario MP), re-expressed from the React
 * block (`apps/workspace/src/linktypes/ModelProposals.tsx`) for the GOV.UK tree's page. Nothing here is a page or a call: a word, or a
 * function from what the Conduit answered to words, so each is a test's to read. Rights are named, never their identifiers.
 */

/** A proposal as `ModelProposalView` (`services/api/link_types.py`) serialises it: the fields the page reads. */
export interface Proposal {
  id: string;
  name: string;
  label: string | null;
  from_types: string[];
  to_types: string[];
  directed: boolean;
  proposed_by: string;
  proposed_at: string | null;
  reason: string;
  status: string | null;
  decided_by: string | null;
  decision_reason: string | null;
  in_model: "live" | "draft" | null;
  withheld: boolean;
  /** 0.7.6 item 8.18r: the submitted data it came from, people by id as `proposed_by` is; null for one with none. */
  submission: { added_by: string; verified_by: string | null } | null;
  /** ET-S (0.7.7): a relationship type's proposal (`link`) or an entity type's (`entity`), with the class it sits under. */
  kind: "link" | "entity";
  pole_class: string | null;
}

export type Decision = "accept" | "decline";
export type Basis = "direct" | "probabilistic";

export const PROPOSAL_WORDS = {
  title: "Load data · Domain model: proposals and versions",
  pageHeading: "Domain model: proposals and versions",
  proposalsCaption: "Proposals",
  columns: { proposal: "Proposal", from: "From", impact: "Impact if made live", actions: "Actions" },
  versionsCaption: "Versions",
  versionColumns: { version: "Version", madeLive: "Made live", changed: "What changed" },
  noVersions: "No version has been made live yet.",
  versionsRefused: "The versions are not shown: reading them needs the right to edit the model.",
  addText: (again: boolean) => (again ? "Add to the draft again…" : "Add to the draft…"),
  turnDownText: "Turn it down…",
  makeLiveText: (next: number | null) => (next === null ? "Make the draft live…" : `Make version ${next} live…`),
  heading: (toDecide: number) => (toDecide > 0 ? `${toDecide} to decide` : "Nothing to decide"),
  intro: (datasetName: string) =>
    `Analysts proposed these in cases reading ${datasetName}. Added to the draft model, a type is made live with the next model version, and its links can then be promoted into the dataset. Declined, its links stay in their case.`,
  noProposals: "No proposals waiting",
  unreadable: "The proposed link types could not be read. Try again in a few minutes.",
  refusedWhat: "Deciding the proposed link types",
  withheldTitle: "A proposed link type above your clearance",
  withheldWhy:
    "It was proposed in a case marked above your clearance, so its words are not shown and a data engineer of the dataset cleared for it decides it.",
  means: (reason: string) => `What it means: “${reason}”`,
  // ET-S (0.7.7, seat 4 004 part 2; the prototype v1.5's Proposals and versions): an entity type's proposal.
  newTypeTitle: (name: string) => `New type: ${name}`,
  whyNew: (reason: string) => `Why: “${reason}”`,
  sitsUnder: (pole: string) => `Sits under ${pole}.`,
  sitsUnderLegend: (name: string) => `${name} sits under`,
  choseIt: (by: string, pole: string) => `${by} chose ${pole}. You can change it.`,
  /** With no submission the proposer has only an account id, never drawn (rule 7): who chose it is said without a name. */
  choseItUnnamed: (pole: string) => `The proposer chose ${pole}. You can change it.`,
  noClass: "Choose what it sits under: Person, Object, Location, Event or Organisation.",
  proposedBy: (by: string, on: string) => `Proposed by ${by} on ${on}.`,
  /** 0.7.6 item 8.18p: v8's From, "Alex Morgan's submission, verified by Priya Shah". */
  fromSubmission: (added: string, verified: string | null) => `${added}'s submission${verified ? `, verified by ${verified}` : ""}.`,
  /** 0.7.6 item 8.18p: an impact the read did not answer: said, never a count (rule 2). */
  impactUnread: "Its impact could not be read just now.",
  proposed: (ends: string, by: string, on: string) => `${ends}. Proposed by ${by} on ${on}.`,
  decided: (by: string | null, reason: string) => `Decided by ${by ?? "someone"}: “${reason}”`,
  addLink: (title: string, again: boolean) => (again ? `Add ${title} to the draft model again…` : `Add ${title} to the draft model…`),
  declineLink: (title: string) => `Decline ${title}…`,
  /** 0.7.6 item 8.18 (D-190, reading 1): v9's one button, "Make version N live", named for a reader of the link alone. */
  liveLink: (text: string, title: string) => `${text.replace(/…$/, "")}, adding ${title} to the draft model first…`,
  /** The accept form's button and its sentence when it goes on to Make live, whose gates still hold. */
  liveVerb: "Add to the draft and go on to Make live",
  liveNext: "Next, Make live shows what changes before anything does, and asks for a second person where this dataset's rule needs one.",
  verb: { accept: "Add to the draft model", decline: "Decline" } as Record<Decision, string>,
  reasonLabel: "Why? (required)",
  basisLegend: "What stands behind its links? (required)",
  bases: [
    { value: "direct", text: "Direct: a loader backs its links, from now on (links drawn before stay probabilistic)" },
    { value: "probabilistic", text: "Probabilistic: declared by an analyst, or statistically derived" },
  ] as { value: Basis; text: string }[],
  cancel: "Cancel",
  noBasis: "Say what stands behind its links: Direct or Probabilistic.",
  noReason: "Say why: a reason is required.",
  gone: "That proposal is no longer there to decide.",
  failed: "Nothing was decided; try again.",
  bannerTitle: "Success",
  added: (title: string) => `${title} added to the draft model: its links can be promoted once that version is made live.`,
  declined: (title: string) => `${title} declined: its links stay in their case and are never promoted.`,
  back: "Back to the model",
} as const;

/** The status tag, in the screen's words: an accepted proposal says where its type stands in the model (`in_model`). */
export function statusOf(p: Proposal): { words: string; tag: string } {
  if (p.status === "accepted") {
    if (p.in_model === "live") return { words: "In the live model", tag: "govuk-tag--green" };
    if (p.in_model === "draft") return { words: "In the draft model", tag: "govuk-tag--blue" };
    return { words: "Accepted, not in the model", tag: "govuk-tag--orange" };
  }
  const named: Record<string, { words: string; tag: string }> = {
    pending: { words: "Proposed", tag: "govuk-tag--yellow" },
    rejected: { words: "Declined", tag: "govuk-tag--red" },
    withdrawn: { words: "Withdrawn", tag: "govuk-tag--grey" },
    merged: { words: "Merged", tag: "govuk-tag--grey" },
  };
  return (p.status ? named[p.status] : undefined) ?? { words: p.status ?? "", tag: "govuk-tag--grey" };
}

/** Pending, or accepted and lost from the model: still to decide (never a withheld one, which is not this reader's). */
export function decidable(p: Proposal): boolean {
  if (p.withheld) return false;
  return p.status === "pending" || (p.status === "accepted" && !p.in_model);
}

/** Whether `decision` may be offered for `p`: Decline only from pending, as the store declines. */
export function offered(p: Proposal, decision: Decision): boolean {
  return decidable(p) && (decision === "accept" || p.status === "pending");
}

export function titleOf(p: Proposal): string {
  return p.label?.trim() || p.name;
}

/** ET-S (0.7.7): the five POLE classes, in the prototype v1.5's order, as the Conduit names them. */
export const POLE_CLASSES = ["person", "object", "location", "event", "organisation"];
/** A class as the page says it: "object" is "Object". */
export const classSaid = (pole: string): string => `${pole.charAt(0).toUpperCase()}${pole.slice(1)}`;

export function endsOf(p: Proposal): string {
  const from = p.from_types.join(" or ");
  const to = p.to_types.join(" or ");
  return p.directed ? `${from} to ${to}, one way` : `${from} and ${to}, either way`;
}

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const optString = (v: unknown): v is string | null | undefined => v === undefined || v === null || typeof v === "string";

/**
 * The list as the page draws it, or `undefined` when the body is not a list the page can read whole: every proposal must carry the
 * fields `ModelProposalView` requires (a partial card is never drawn, rule 2).
 */
/** 8.18r's `submission`: whose it was and who verified it, when the list carries one; anything else is none. */
function submissionOf(value: unknown): Proposal["submission"] {
  if (typeof value !== "object" || value === null) return null;
  const s = value as Record<string, unknown>;
  if (typeof s["added_by"] !== "string" || s["added_by"] === "") return null;
  return { added_by: s["added_by"], verified_by: typeof s["verified_by"] === "string" && s["verified_by"] !== "" ? s["verified_by"] : null };
}

export function readProposals(body: unknown): Proposal[] | undefined {
  const list = (body as { proposals?: unknown } | undefined)?.proposals;
  if (!Array.isArray(list)) return undefined;
  const out: Proposal[] = [];
  for (const raw of list) {
    if (typeof raw !== "object" || raw === null) return undefined;
    const p = raw as Record<string, unknown>;
    if (typeof p["id"] !== "string" || p["id"] === "" || typeof p["name"] !== "string" || !isStrings(p["from_types"]) || !isStrings(p["to_types"])) return undefined;
    if (typeof p["directed"] !== "boolean" || typeof p["proposed_by"] !== "string" || typeof p["reason"] !== "string") return undefined;
    for (const key of ["label", "proposed_at", "status", "decided_by", "decision_reason"]) if (!optString(p[key])) return undefined;
    const kind = p["kind"] ?? "link";
    if (kind !== "link" && kind !== "entity") return undefined;
    if (!optString(p["pole_class"])) return undefined;
    if (kind === "entity" && !p["withheld"] && !POLE_CLASSES.includes(p["pole_class"] as string)) return undefined;
    const inModel = p["in_model"];
    if (inModel !== undefined && inModel !== null && inModel !== "live" && inModel !== "draft") return undefined;
    out.push({
      id: p["id"],
      name: p["name"],
      label: (p["label"] as string | null | undefined) ?? null,
      from_types: p["from_types"],
      to_types: p["to_types"],
      directed: p["directed"],
      proposed_by: p["proposed_by"],
      proposed_at: (p["proposed_at"] as string | null | undefined) ?? null,
      reason: p["reason"],
      status: (p["status"] as string | null | undefined) ?? null,
      decided_by: (p["decided_by"] as string | null | undefined) ?? null,
      decision_reason: (p["decision_reason"] as string | null | undefined) ?? null,
      in_model: (inModel as "live" | "draft" | null | undefined) ?? null,
      submission: submissionOf(p["submission"]),
      withheld: p["withheld"] === true,
      kind,
      pole_class: (p["pole_class"] as string | null | undefined) ?? null,
    });
  }
  return out;
}
