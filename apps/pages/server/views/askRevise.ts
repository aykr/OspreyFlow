/**
 * Revise, then ask again (0.7.6 P1b; item 3.6, the owner's ruling of 6 December; the frozen v9 prototype's `ask.html`, `revPanel()`,
 * `reask()` and `turnHtml()`'s versions): the form that asks an answer's question again with a change, and the words that say what a
 * revision changed. It is built only from what `POST /v1/investigations/{id}/questions/{question_id}/revise` takes (`RevisionRequest`,
 * ADR-098 Amendment 12): `left_out` (ids), `engine`, `note`, and `scope`, which this page never sends.
 *
 * **What v9 shows that the route cannot take**, and so is not drawn:
 *  - "Also read" (add the vehicles, locations or phones linked to these): the route takes a replacement `scope` (what to read, whole), not a
 *    type to add; it is not drawn.
 *  - "What it read" by name, for every item the answer read: the route sends only counts of what was read (`F6_question.md`), so only what the
 *    answer cites can be offered: the Documents (v9's "Sources") and the records the search found (v9's named items, with `node_ids`). A
 *    graph fact is not offered: it names two items and a link, and leaving a link out is not leaving out "a name".
 *
 * **No id is on the page** (rule 7): a source is a place in the answer (`d1`, `s2`), the same way a marker is; the server reads the
 * conversation again at the post and works the ids out (`reviseItems`).
 */
import { ASK_WORDS } from "./askWords.js";
import type { Answer } from "./askWords.js";

// ---------------------------------------------------------------------------------------------------- words (v9's)

export const REVISE_WORDS = {
  // v9 `revPanel()`.
  heading: "Revise, then ask again",
  lede: (version: number): string => `The earlier answer is kept as version ${version}. What you change is recorded and shown with the new version.`,
  read: "What it read",
  readHelp: "Choose a name to leave it out.",
  sources: "Sources",
  sourcesHelp: "Choose a source to leave it out.",
  kept: "Read",
  leftOut: "Left out",
  flagged: "flagged",
  model: "Model",
  recommended: "Recommended",
  stays: "Stays on this service",
  leaves: "Leaves this service",
  noteLabel: "What was wrong",
  noteHint: "One line, sent with the new question.",
  ask: "Ask again",
  cancel: "Cancel",
  used: (used: number, of: number): string => `A revision is one of your questions: ${used} of ${of} this hour. It can never reach beyond your access.`,
  usedNoCount: "A revision is one of your questions. It can never reach beyond your access.",
  // v9's toast, less "add something" (the route cannot add what it read).
  nothing: "Nothing is changed yet. Leave something out, choose another model or say what was wrong.",
  // Proposed: v9's note is one line with no limit; the route's is 1,000 characters (`MAX_NOTE_CHARS`).
  noteTooLong: "What was wrong must be 1,000 characters or fewer",
} as const;

/** The route's longest note (`MAX_NOTE_CHARS`). */
export const MAX_NOTE = 1_000;

// ---------------------------------------------------------------------------------------------------- the sources an answer can leave out

export interface ReviseItem {
  /** Its place in the answer, `d1` (a cited Document) or `s1` (a record the search found): the field's value; never an id. */
  key: string;
  /** v9's two groups: the Documents are "Sources", the named records "What it read". */
  group: "source" | "read";
  text: string;
  flagged: boolean;
  /** The ids the route takes for it (`left_out`): server-side only. */
  ids: string[];
}

/** What a revision of this answer may leave out: its cited Documents, then the records the search found it by name. */
export function reviseItems(answer: Answer): ReviseItem[] {
  const out: ReviseItem[] = [];
  answer.citations.forEach((c, i) => {
    if (c.document_id === "") return;
    out.push({ key: `d${i + 1}`, group: "source", text: c.title?.trim() ? c.title : ASK_WORDS.untitled, flagged: answer.flagged.some((f) => f.document_id === c.document_id), ids: [c.document_id] });
  });
  answer.search_citations.forEach((s, i) => {
    if (s.node_ids.length === 0) return;
    out.push({ key: `s${i + 1}`, group: "read", text: `${s.name} (${s.type})`, flagged: false, ids: s.node_ids });
  });
  return out;
}

/** The key of a flagged Document among the items, for "Leave it out and ask again". */
export function keyOfDocument(answer: Answer, documentId: string | null): string | undefined {
  let key: string | undefined;
  if (documentId !== null) for (const i of reviseItems(answer)) if (i.group === "source" && i.ids[0] === documentId) key = i.key;
  return key;
}

// ---------------------------------------------------------------------------------------------------- the addresses

/** The page of a conversation with this answer's revise form open (`&revise=<the answer's own id>`), without its anchor. */
export const reviseBase = (conversationHref: string, answerId: string): string => `${conversationHref}&revise=${encodeURIComponent(answerId)}`;
export const reviseHref = (base: string): string => `${base}#revise`;
export const leaveHref = (base: string, key: string): string => `${base}&leave=${key}#revise`;

// ---------------------------------------------------------------------------------------------------- what a revision changed

const listed = (parts: string[]): string => parts.reduce((said, part, i) => (i === 0 ? part : `${said}${i === parts.length - 1 ? " and " : ", "}${part}`), "");

/** "You left out A and B; chose M; noted: "…"." (v9's `reask()`), from the revision the route kept, or `undefined` when it records no change.
 * What was left out is named from the version revised (`from`, when it is among the answers sent), never by an id; what cannot be matched
 * to a name is counted. */
export function changedWords(answer: Answer, from: Answer | undefined, model: string | undefined): string | undefined {
  const r = answer.revision;
  if (r === null || r.changed.length === 0) return undefined;
  const said: string[] = [];
  if (r.changed.includes("read")) said.push("changed what it read");
  if (r.changed.includes("left_out")) {
    const names: string[] = [];
    let unknown = 0;
    for (const id of r.left_out) {
      let item: ReviseItem | undefined;
      if (from !== undefined) for (const i of reviseItems(from)) if (i.ids.includes(id)) item = i;
      if (item === undefined) unknown += 1;
      else if (!names.includes(item.text)) names.push(item.text);
    }
    if (names.length === 0) said.push(`left out ${unknown} ${unknown === 1 ? "source" : "sources"}`);
    else said.push(`left out ${listed(names)}${unknown > 0 ? ` and ${unknown} more` : ""}`);
  }
  if (r.changed.includes("model")) said.push(model === undefined ? "chose another model" : `chose ${model}`);
  if (r.changed.includes("note") && r.note !== null) said.push(`noted: “${r.note}”`);
  return said.length === 0 ? undefined : `You ${said.join("; ")}.`;
}

// ---------------------------------------------------------------------------------------------------- the model radios

/** One radio of `radios`' items. */
export interface ModelRadio {
  value: string;
  text: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
}

interface Engine {
  name: string;
  label: string;
  default_for: string[];
  available: boolean;
  reason: string | null;
}

const isEngine = (e: unknown): e is Engine => {
  if (typeof e !== "object" || e === null) return false;
  const r = e as Record<string, unknown>;
  return typeof r["name"] === "string" && typeof r["label"] === "string" && Array.isArray(r["default_for"]) && typeof r["available"] === "boolean" && (r["reason"] === null || typeof r["reason"] === "string");
};

/** v9's model choices (`M`), from the engines the page has already read for the composer's chip: the one that answered is chosen, an engine the
 * case's data may not reach is disabled with the route's reason. None when the engines were not read or are not the route's: no choice is drawn. */
export function modelRadios(engines: unknown, current: string | null): ModelRadio[] {
  const list = typeof engines === "object" && engines !== null && Array.isArray((engines as { engines?: unknown }).engines) ? (engines as { engines: unknown[] }).engines : [];
  if (!list.every(isEngine)) return [];
  return (list as Engine[]).map((e) => {
    const where = e.name === "local" ? REVISE_WORDS.stays : REVISE_WORDS.leaves;
    return {
      value: e.name,
      text: e.default_for.includes("ask") ? `${e.label} · ${REVISE_WORDS.recommended}` : e.label,
      hint: e.available ? where : `${where}. ${e.reason ?? ""}`.trim(),
      checked: e.name === current,
      disabled: !e.available,
    };
  });
}

// ---------------------------------------------------------------------------------------------------- the form

/** What the form is drawn with. */
export interface ReviseView {
  /** The turn it is drawn under: its first version's place. */
  group: number;
  answerId: string;
  version: number;
  action: string;
  cancel: string;
  items: { key: string; text: string; kept: boolean }[];
  read: { key: string; text: string; kept: boolean }[];
  model: ModelRadio[];
  note: string;
  noteError?: string;
  used: string;
}

/** The form's sources and records as kept or left out: all kept, unless the reader's earlier post (`keep`) or the flag line's address
 * (`leave`) says otherwise. */
export function reviseSections(items: ReviseItem[], keep: string[] | undefined, leave: string | undefined): { sources: ReviseView["items"]; read: ReviseView["read"] } {
  const sources: ReviseView["items"] = [];
  const read: ReviseView["items"] = [];
  // Each item is drawn in the group it belongs to: none is left out.
  for (const i of items) (i.group === "source" ? sources : read).push({ key: i.key, text: i.flagged ? `${i.text} · ${REVISE_WORDS.flagged}` : i.text, kept: keep !== undefined ? keep.includes(i.key) : i.key !== leave });
  return { sources, read };
}
