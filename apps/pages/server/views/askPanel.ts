/**
 * The Ask page redesigned (0.7.6 P1; items 3.1 to 3.5, 3.8, 3.9, 3.11 and 7.7; the frozen v9 prototype's `ask.html`, whose region notes map
 * each region to a library part): the case's answers as the reader is sent them (`GET .../questions`, the page's one read of them, as
 * before), worked out into conversations and into the parameters of F6's `askPanel` parts (`askAnswer`, `askTrace`, `askChecklist`,
 * `askComposer`; `packages/themes/govuk/ui/ask*.njk`). Nothing here is a call or a right, and nothing removes, cuts, sorts or counts what
 * was sent (decision 5): a conversation is the answers that name it, in the order sent; the counts are of what the reader was sent.
 *
 * **Words.** v9's, from `drawStart()`, `drawAsk()`, `turnHtml()`, `stepsFor()`, `chipsOf()`, `checks()` and the composer's `pop()`. Where
 * v9's words name a figure the route does not send (a model's description, a scope's item count, "Today"), the figure is left out, never
 * made up. The Ask safeguards guide (item 3.12, P2: `/help/ask-safeguards`) is linked as v9 links it: "How Ask AI is kept safe", and each checklist row's About.
 *
 * **What it read, by name** (ADR-098 Amendment 16, proposed; hand-off 040): the route sends `read_names` to the asker alone, worked
 * out as them, the first ten and how many more. They are passed to "What it read" only for an answer the reader asked (v9: "Only you see
 * these names"), a Document's as `doc:<id>`, so a cited Document is drawn as found through it; the rest is "and N more". An answer with
 * no names sent (a help answer, one kept before) passes none and "and N more" for the count (rule 3: the drawing shows only what it is
 * passed).
 *
 * **The safeguards** (item 3.11) are the register's (`SAFEGUARDS`, from F9's `server/askSafeguards.json`); each answer's state and note are worked out here from what the route sent of that answer, and only for an answer with its
 * "How this was answered" (an answer kept before AS-17 has no checklist, as the pattern says).
 */
import { utcStampOf } from "@ospreyflow/glass-shared";

import { ASK_SAFEGUARDS, askGuideHref } from "../askSafeguards.js";
import { ASK_WORDS, MARKER_WORDS, readLines, readWords } from "./askWords.js";
import type { Answer, Read, Trace } from "./askWords.js";
import { changedWords, keyOfDocument, leaveHref, reviseHref } from "./askRevise.js";
import { SERVICE } from "../serviceName.js";

// ---------------------------------------------------------------------------------------------------- words (v9's)

export const PANEL_WORDS = {
  heading: "Ask AI about this case",
  // v9 `drawStart()`: the start page's one line.
  startLede: `Ask a question in your own words. The answer comes from what you can see in this case, with its sources. You can also ask how to use ${SERVICE}: then it reads only the help guides.`,
  // v9 `drawAsk()`: under the conversation's heading.
  conversationLede: "Answers come from what you can see in this case. Questions and answers are recorded and may be reviewed.",
  yours: "Your conversations",
  // A conversation the route sends that the reader did not ask (another's, which they may read: v9's side note). Not in v9's list, whose
  // conversations are all the asker's: said apart, so "Your conversations" holds the reader's own alone (proposed, P1).
  others: "Asked by others in this case",
  newConversation: "New conversation",
  /** v9 `drawAsk()` and `drawStart()`: the link to the Ask safeguards guide (P2). */
  guideLink: "How Ask AI is kept safe",
  sideNote: "Only you can continue your conversations. Others on the case can read a question only if they may see everything it read.",
  questions: (n: number): string => `${n} ${n === 1 ? "question" : "questions"}`,
  you: (when: string): string => `You, ${when}`,
  // v9 `turnHtml()`: the slim lines' and the quiet line's words are the pattern's own (`askAnswer.njk`).
  model: "Model",
  reading: "Reading",
  recommended: "Recommended",
  recommendedAs: (label: string): string => `Recommended (${label})`,
  chosenBy: "Chosen by your administrator.",
  onService: "On this service",
  subscriptions: "Subscriptions",
  stays: "Stays on this service",
  leaves: "Leaves this service",
  whatItReads: "What it reads",
  // v9 `SCOPES`: "Your selection" is not offered here (no graph on this page, so nothing selected), and no scope's count is sent.
  reads: {
    graph: { text: "Everything on the graph", hint: "Every item, link and document on your graph." },
    case: { text: "The whole case", hint: "Finds things by their names and words, then reads what it finds." },
    help: { text: `${SERVICE} help`, hint: "The help guides for analysts, data engineers and administrators. No case data is read." },
  },
  localModel: "this deployment's own model",
  notRecorded: ASK_WORDS.engineNotRecorded,
} as const;

/** v9's steps (`stepsFor()`), named as the trace's steps are. */
const STEP_NAMES: Record<Trace["marks"][number]["step"], string> = {
  changed_by_you: "Changed by you",
  asked: "Asked",
  read_from: "Read",
  said: "Said",
  carried_forward: "Carried forward",
  checks: "Checks",
  routed: "Routed",
  model_called: "Model",
  after: "After",
};
/** A step's result as `askTrace` marks it: done, check, changed by you, or waiting for the person. */
const MARK: Record<Trace["marks"][number]["result"], string> = { passed: "done", warned: "check", stopped: "check", not_reached: "check", waiting: "waiting" };

const SCOPE_NAMES: Record<Read["read_from"], string> = { selection: "Your selection", graph: "Everything on the graph", case: "The whole case", help: `${SERVICE} help` };

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "3 min 12 s", "38 s" (v9's model time). */
export function timeTaken(seconds: number | null): string | undefined {
  if (seconds === null) return undefined;
  const whole = Math.round(seconds);
  const min = Math.floor(whole / 60);
  return min > 0 ? `${min} min ${whole % 60} s` : `${whole} s`;
}

// ---------------------------------------------------------------------------------------------------- the safeguards (item 3.11)

/**
 * The seventeen, by number and name, in v9's order: the register's (`server/askSafeguards.json`, F9), one content file read by this
 * checklist, the Ask safeguards guide and Admin's Board. Only the number and name are the checklist's; its words for each answer are below.
 */
export const SAFEGUARDS: readonly { code: string; name: string }[] = ASK_SAFEGUARDS.map((s) => ({ code: s.code, name: s.name }));

type State = "met" | "flagged" | "na";

/** One answer's state and note for each safeguard, in v9's words (`checks()`), from what the route sent of that answer alone. */
function safeguardsOf(answer: Answer, trace: Trace, sources: Source[], unsourced: number, mine: boolean, caseId: string | undefined): { code: string; name: string; state: State; note: string; about: string }[] {
  const read = trace.read;
  const readCount = read.read_from === "case" || read.read_from === "help" ? read.found : read.documents + read.items + read.links;
  const local = answer.engine === "local";
  const model = modelName(answer) ?? PANEL_WORDS.localModel;
  let limit: string | undefined;
  for (const check of trace.checks) if (check.check === "personal_limit" && check.used !== null && check.limit !== null) limit = `Within your limit: ${check.used} of ${check.limit} this hour`;
  const cited = trace.after.documents_cited + trace.after.graph_facts_cited + trace.after.sources_cited + answer.help_citations.length;
  const flaggedNames = answer.flagged.map((f) => flagLabel(f, sources) ?? f.title);
  const notes: Record<string, [State, string]> = {
    "AS-01": ["met", `${plural(readCount, "item", "items")} read, all within your access`],
    "AS-04": ["met", "Names and words only were sent"],
    "AS-05": ["met", "Read whole, nothing cut"],
    "AS-06": ["met", local ? `Stayed on this service (${model})` : `Sent to ${model}, which this case allows`],
    "AS-09": ["met", mine ? "You hold the right, and Editor on this case" : "Asked with the right, and Editor on this case"],
    "AS-11": ["met", "Within the model's budget"],
    "AS-12": answer.flagged.length > 0 ? ["flagged", `Text written as instructions was found in ${flaggedNames.join(", ")}. It was treated as content`] : ["met", "Fenced. No instruction-like text found"],
    "AS-14": ["met", limit ?? "Within your limit"],
    "AS-02": ["met", "Nothing was run or changed"],
    "AS-03": ["na", "Used by Ask to search, not here"],
    "AS-07": ["met", `${plural(cited, "source", "sources")} cited, all real. ${trace.after.citations_dropped} dropped`],
    "AS-10": ["met", "Drawn as plain text"],
    "AS-13": unsourced > 0 ? ["flagged", `${plural(unsourced, "sentence", "sentences")} with no source, marked in the answer`] : ["met", "Every sentence has a source"],
    "AS-08": ["met", "One audit row written"],
    "AS-15": ["na", "Works across questions, not on one answer"],
    "AS-16": ["na", "About the watch, not about an answer"],
    "AS-17": ["met", "Kept with this answer"],
  };
  return SAFEGUARDS.map((s) => {
    const [state, note] = notes[s.code] as [State, string];
    // P2: each safeguard's About link opens its place in the Ask safeguards guide.
    return { code: s.code, name: s.name, state, note, about: askGuideHref(caseId, s.code) };
  });
}

// ---------------------------------------------------------------------------------------------------- an answer, as askAnswer's parameters

export interface Source {
  label: string;
  name: string;
  type: string;
  how: "looked-up" | "read-from-text";
  cited: boolean;
  flagged: boolean;
  link?: { text: string; href: string };
  from: string[];
}

/** The source numbers in the answer's words: `[1]`, `[G-2]`, `[S-1]`, `[H-1]`, and a group such as `[1, 2]` (`sentences.py`'s `SOURCE`). */
const SOURCE = /\s?\[((?:[GSHR]-)?\d+(?:\s*,\s*(?:[GSHR]-)?\d+)*)\]/g;

/** Each label a group names, in its order: `[1, G-2]` is `[1]` and `[G-2]`. */
function labelsIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(SOURCE)) for (const part of (m[1] as string).split(",")) out.push(`[${part.trim()}]`);
  return out;
}

/** `answer[start:end]` as Python counts it (by code point), whatever the characters. */
function span(answer: string, start: number, end: number): string {
  let i = 0;
  let from = answer.length;
  let to = answer.length;
  let unit = 0;
  for (const ch of answer) {
    if (i === start) from = unit;
    if (i === end) to = unit;
    unit += ch.length;
    i += 1;
  }
  if (end >= i) to = answer.length;
  return answer.substring(from, to);
}

/** A Document's number in the answer's words is the place of the Document among what was read, which the route does not send; it sends
 * the Documents cited, in the order cited. So the numbers are matched to the cited Documents in the order they first appear, and only
 * when there are as many of each: otherwise a number is drawn as words, with no link (proposed, P1). */
function documentLabels(answer: Answer): (string | undefined)[] {
  const seen: string[] = [];
  for (const label of labelsIn(answer.answer)) if (/^\[\d+\]$/.test(label) && !seen.includes(label)) seen.push(label);
  return answer.citations.map((_, i) => (seen.length === answer.citations.length ? seen[i] : undefined));
}

/** The label of a flagged thing among the sources, if it is one of them. */
function flagLabel(f: Answer["flagged"][number], sources: Source[]): string | undefined {
  let label: string | undefined;
  for (const s of sources) if ((f.source !== null && s.label === `[S-${f.source}]`) || (f.document_id !== null && s.from.includes(`doc:${f.document_id}`))) label = s.label;
  return label;
}

function modelName(answer: Answer): string | undefined {
  if (!answer.engine) return undefined;
  if (answer.model) return answer.model;
  return answer.engine === "local" ? PANEL_WORDS.localModel : answer.engine;
}

/** Every source the answer cites, as the route sent them: its Documents, its graph facts, the whole case's records, the help's sections. A
 * graph fact or a record that stands for an item is a link to the marker's own page (0.7.5 slice A3) where *Show on the graph* is offered:
 * v9's "Show on the graph", naming its marker ("Show [G-1] on the graph", the marker page's own words), so each link is told apart (REQ-004). */
function sourcesOf(answer: Answer, marker: ((code: string) => string) | undefined): Source[] {
  const labels = documentLabels(answer);
  const out: Source[] = [];
  answer.citations.forEach((c, i) => {
    const title = c.title?.trim() ? c.title : ASK_WORDS.untitled;
    out.push({ label: labels[i] ?? "", name: title, type: "Document", how: "read-from-text", cited: true, flagged: false, from: [`doc:${c.document_id}`] });
  });
  answer.graph_citations.forEach((g, i) => {
    const acts = g.node_ids.length + g.link_ids.length > 0;
    out.push({ label: g.label, name: g.about === "" ? g.label : g.about, type: "Graph fact", how: "looked-up", cited: true, flagged: false, from: [], ...(acts && marker ? { link: { text: MARKER_WORDS.showFor(g.label), href: marker(`g${i + 1}`) } } : {}) });
  });
  answer.search_citations.forEach((s, i) => {
    const acts = s.node_ids.length > 0;
    out.push({ label: s.label, name: `${s.name} · ${s.why}`, type: s.type, how: "looked-up", cited: true, flagged: false, from: [], ...(acts && marker ? { link: { text: MARKER_WORDS.showFor(s.label), href: marker(`s${i + 1}`) } } : {}) });
  });
  for (const h of answer.help_citations) out.push({ label: h.label, name: `${h.guide}: ${h.section}`, type: "Document", how: "read-from-text", cited: true, flagged: false, from: [] });
  for (const f of answer.flagged) {
    const at = flagLabel(f, out);
    for (const s of out) if (at !== undefined && s.label === at) s.flagged = true;
  }
  return out;
}

/** The answer's sentences (AS-13), each its words without its source numbers, the numbers it cites, and whether it has any; an answer
 * with no sentence sent is its words whole, as one. */
function sentencesOf(answer: Answer): { text: string; sources: string[]; sourced: boolean }[] {
  if (answer.answer === "") return [{ text: ASK_WORDS.noAnswer, sources: [], sourced: true }];
  const whole = [{ text: answer.answer.replace(SOURCE, ""), sources: labelsIn(answer.answer), sourced: true }];
  if (answer.sentences.length === 0) return whole;
  const drawn = answer.sentences.map((s) => {
    const words = span(answer.answer, s.start, s.end);
    return { words, text: words.replace(SOURCE, "").trim(), sources: labelsIn(words), sourced: s.sourced };
  });
  // The spans are the route's, worked out from these same words; were they ever not to cover every word of the answer, the answer is
  // drawn whole rather than with a word left out (rule 2: nothing dropped without a word).
  const bare = (t: string): string => t.replace(/\s+/g, "");
  if (bare(drawn.map((d) => d.words).join("")) !== bare(answer.answer)) return whole;
  return drawn.map(({ text, sources, sourced }) => ({ text, sources, sourced }));
}

/** v9's steps, from the trace the Conduit wrote (never from the model), each in words. */
function stepsOf(answer: Answer, trace: Trace, mine: boolean, sources: Source[]): { name: string; mark: string; words: string }[] {
  const read = trace.read;
  const readSaid: string[] = [];
  if (read.read_from === "help") readSaid.push(`${SCOPE_NAMES.help}: ${plural(read.found, "guide section", "guide sections")}, no case data`);
  else readSaid.push(`${SCOPE_NAMES[read.read_from]}: ${readWords(read)}`);
  for (const said of trace.said) {
    if (said.kind === "search_limited" && said.words) readSaid.push(said.words);
    if (said.kind === "counts_not_exact") readSaid.push(ASK_WORDS.countsIncomplete);
    if (said.kind === "search_more") readSaid.push(ASK_WORDS.onlyFirst(read.found));
  }
  if (trace.carried_forward > 0) readSaid.push(`${plural(trace.carried_forward, "earlier turn", "earlier turns")} carried`);
  const checks: string[] = [];
  for (const c of trace.checks) {
    if (c.check === "size") checks.push(c.result === "passed" ? "Size: within the limit" : "Size: over the limit");
    if (c.check === "planted_instructions") checks.push(c.result === "passed" ? "Planted instructions: none found" : `Planted text found in ${answer.flagged.map((f) => flagLabel(f, sources) ?? f.title).join(", ") || "what was read"}`);
    if (c.check === "personal_limit" && c.used !== null && c.limit !== null) checks.push(`Your limit: ${c.used} of ${c.limit} this hour`);
  }
  const routed = trace.routed;
  const name = routed.engine_label ?? routed.model ?? modelName(answer) ?? PANEL_WORDS.localModel;
  const routedSaid = [`${name}, ${routed.engine === "local" ? "on this service" : "outside this service"}`, ...routed.unusable.map((u) => `${u.label} could not answer: ${u.reason}`)];
  const took = timeTaken(trace.model_called.seconds);
  const after = trace.after;
  const afterSaid = [`${plural(after.documents_cited + after.graph_facts_cited + after.sources_cited + answer.help_citations.length, "source", "sources")} cited, ${after.citations_dropped} dropped`];
  if (after.sentences_unsourced > 0) afterSaid.push(`${plural(after.sentences_unsourced, "sentence", "sentences")} with no source`);
  if (after.proposals_waiting > 0) afterSaid.push(`${plural(after.proposals_waiting, "proposal", "proposals")} waiting for a person`);
  const said: Record<Trace["marks"][number]["step"], string> = {
    changed_by_you: "Asked again with what you changed",
    asked: `${mine ? "You, with" : "With"} the right to ask and ${trace.asked.case_level === "editor" ? "Editor" : trace.asked.case_level} on this case`,
    read_from: readSaid.join("; "),
    said: readSaid.join("; "),
    carried_forward: plural(trace.carried_forward, "earlier turn", "earlier turns"),
    checks: checks.join(". "),
    routed: routedSaid.join(". "),
    model_called: took === undefined ? `${trace.model_called.model}` : `${trace.model_called.model}, answered in ${took}`,
    after: afterSaid.join(". "),
  };
  // v9 says what was said, and what was carried, on its Read step: the trace's own two steps for them are folded into it.
  const steps: { name: string; mark: string; words: string }[] = [];
  for (const m of trace.marks) if (m.step !== "said" && m.step !== "carried_forward") steps.push({ name: STEP_NAMES[m.step], mark: m.step === "changed_by_you" ? "you" : MARK[m.result], words: said[m.step] });
  return steps;
}

export interface Turn {
  /** The answer's place in what was sent, from 1: its anchor (`#answer-<n>`) and a review's way back. */
  at: number;
  conversation: string;
  mine: boolean;
  /** `askAnswer`'s parameters. */
  panel: Record<string, unknown>;
  /** The newest of the reader's own turns' AS-14 count, for the composer's limit line (item 3.8). */
  limit: { used: number; of: number } | undefined;
}

/** One answer as `askAnswer` draws it. `marker` makes a marker's address (only where *Show all on graph* is offered: slice A3). */
export function turnOf(answer: Answer, at: number, marker: ((code: string) => string) | undefined, revise?: { base: string | undefined; from: Answer | undefined }, caseId?: string): Turn {
  const mine = answer.author !== null;
  const sources = sourcesOf(answer, marker);
  const sentences = sentencesOf(answer);
  let unsourced = 0;
  for (const s of sentences) if (!s.sourced) unsourced += 1;
  const name = modelName(answer);
  const trace = answer.trace;
  const flags = answer.flagged.map((f) => {
    const label = flagLabel(f, sources);
    const key = revise?.base === undefined ? undefined : keyOfDocument(answer, f.document_id);
    return { ...(label === undefined ? {} : { source: label }), name: f.title, ...(revise?.base !== undefined && key !== undefined ? { leaveOut: leaveHref(revise.base, key) } : {}) };
  });
  let limit: Turn["limit"];
  if (trace !== null && mine) for (const c of trace.checks) if (c.check === "personal_limit" && c.used !== null && c.limit !== null) limit = { used: c.used, of: c.limit };
  const version: Record<string, unknown> = {
    flags,
    sentences,
    sources,
    // 0.7.6 P1b (item 3.6): Revise, to the revise form (`askRevise.ts`), only where the page offers it.
    actions: revise?.base === undefined ? {} : { revise: reviseHref(revise.base) },
    ...(changedWords(answer, revise?.from, name) !== undefined ? { changed: changedWords(answer, revise?.from, name) } : {}),
    ...(name !== undefined ? { model: { name, stayed: answer.engine === "local", ...(trace !== null && timeTaken(trace.model_called.seconds) !== undefined ? { time: timeTaken(trace.model_called.seconds) } : {}) } } : {}),
    ...(trace !== null
      ? {
          trace: {
            steps: stepsOf(answer, trace, mine, sources),
            counts: { items: trace.read.items, facts: trace.after.graph_facts_cited, documents: trace.read.documents + trace.read.passages, carried: answer.carried },
            ...readOf(answer, trace, mine),
          },
          checklist: { safeguards: safeguardsOf(answer, trace, sources, unsourced, mine, caseId), guide: askGuideHref(caseId, undefined, "reading") },
        }
      : {}),
  };
  return {
    at,
    conversation: answer.conversation_id ?? answer.id,
    mine,
    limit,
    panel: { id: `answer-${at}`, level: 2, question: { text: answer.question, by: mine ? PANEL_WORDS.you(utcStampOf(answer.created_at)) : ASK_WORDS.askedOn(utcStampOf(answer.created_at)) }, versions: [version] },
  };
}

/** "What it read" (ADR-098 Amendment 16): the names the route sent, only to the reader who asked, a Document's id as its sources' are
 * (`doc:<id>`), and the rest as "and N more"; with none sent, no name and the count. */
function readOf(answer: Answer, trace: Trace, mine: boolean): { read: { id: string; name: string; type: string }[]; more: { count: number } } {
  const sent = mine ? answer.read_names : null;
  if (sent === null) return { read: [], more: { count: trace.read.documents + trace.read.passages + trace.read.items } };
  return { read: sent.names.map((n) => ({ id: n.type === "Document" ? `doc:${n.id}` : n.id, name: n.name, type: n.type })), more: { count: sent.more } };
}

/** What an answer kept before AS-17 still says, page-only, under it: the model not recorded, and what was read (rule 2: said, not hidden). */
export function olderLines(answer: Answer): string[] {
  return [...(answer.engine ? [] : [PANEL_WORDS.notRecorded]), ...(answer.trace === null ? readLines(answer.read) : [])];
}

// ---------------------------------------------------------------------------------------------------- the conversations (item 3.2)

export interface Conversation {
  id: string;
  /** Its first question (v9 names a conversation by it). */
  title: string;
  /** Its newest turn's time, and how many questions it has: v9's second line. */
  line: string;
  mine: boolean;
  /** The answers' places in what was sent, in order. */
  places: number[];
}

/** The conversations, each in the order its first turn was sent, each turn in the order sent: nothing is moved or left out. */
export function conversationsOf(answers: Answer[]): Conversation[] {
  const by = new Map<string, { answers: Answer[]; places: number[] }>();
  answers.forEach((answer, i) => {
    const id = answer.conversation_id ?? answer.id;
    const held = by.get(id) ?? { answers: [], places: [] };
    held.answers.push(answer);
    held.places.push(i + 1);
    by.set(id, held);
  });
  return [...by.entries()].map(([id, held]) => {
    const first = held.answers[0] as Answer;
    const last = held.answers[held.answers.length - 1] as Answer;
    return {
      id,
      title: first.question,
      // 0.7.6 P1b: a revision is a version of the question it revises, not another question.
      line: `${utcStampOf(last.created_at)} · ${PANEL_WORDS.questions(new Set(held.answers.map((a) => a.revision_of ?? a.id)).size)}`,
      mine: held.answers.some((a) => a.author !== null),
      places: held.places,
    };
  });
}

// ---------------------------------------------------------------------------------------------------- the composer's chips (item 3.1)

interface Option {
  value: string;
  text: string;
  hint?: string;
  selected?: boolean;
  disabled?: boolean;
  reason?: string;
}

/** `OfferedEngine` (`packages/schemas/model.py`), the fields the chip draws. */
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

/** The Model chip's groups (v9's `pop()`): Recommended (the route's own choice: nothing sent), On this service, Subscriptions; an engine
 * the case's data may not reach is greyed with the route's reason. `engines` is the case's engines as read (`GET .../models/engines`), or
 * `undefined` when not read: then Recommended alone. */
export function modelGroups(engines: unknown, chosen: string | undefined): { label: string; items: Option[] }[] {
  const list = typeof engines === "object" && engines !== null && Array.isArray((engines as { engines?: unknown }).engines) ? ((engines as { engines: unknown[] }).engines) : [];
  let recommended: string | undefined;
  const local: Option[] = [];
  const hosted: Option[] = [];
  for (const e of list) {
    if (!isEngine(e)) return [{ label: PANEL_WORDS.recommended, items: [{ value: "", text: PANEL_WORDS.recommended, hint: PANEL_WORDS.chosenBy, selected: true }] }];
    if (recommended === undefined && (e.default_for.includes("ask") || e.default_for.includes("extraction"))) recommended = e.label;
    const option: Option = { value: e.name, text: e.label, hint: e.name === "local" ? PANEL_WORDS.stays : PANEL_WORDS.leaves, ...(chosen === e.name ? { selected: true } : {}), ...(e.available ? {} : { disabled: true, reason: e.reason ?? "" }) };
    (e.name === "local" ? local : hosted).push(option);
  }
  const groups: { label: string; items: Option[] }[] = [{ label: PANEL_WORDS.recommended, items: [{ value: "", text: recommended === undefined ? PANEL_WORDS.recommended : PANEL_WORDS.recommendedAs(recommended), hint: PANEL_WORDS.chosenBy, ...(chosen === undefined ? { selected: true } : {}) }] }];
  if (local.length > 0) groups.push({ label: PANEL_WORDS.onService, items: local });
  if (hosted.length > 0) groups.push({ label: PANEL_WORDS.subscriptions, items: hosted });
  return groups;
}

/** The Reading chip's one group (v9's `SCOPES`, less the selection): the whole case unless another was chosen. */
export function readGroups(chosen: "graph" | "case" | "help" | undefined): { label: string; items: Option[] }[] {
  const at = chosen ?? "case";
  return [{ label: PANEL_WORDS.whatItReads, items: (["graph", "case", "help"] as const).map((v) => ({ value: v, text: PANEL_WORDS.reads[v].text, hint: PANEL_WORDS.reads[v].hint, ...(v === at ? { selected: true } : {}) })) }];
}

// ---------------------------------------------------------------------------------------------------- beside the graph (item 3b.1)

/** What the graph's side panel draws of the case's conversation (0.7.6 item 3b.1; the release brief's group 3b; v9's `graph.html`
 * `showAsk()` box): the latest answer, built by `turnOf` as the Ask page builds it (one component in two places, no copy), and drawn by
 * `askPanel`. The brief's panel shows the question, the answer, the flagged-source notice, the safeguards and the model: "How this was
 * answered" stays on the full page, so the trace is left out of the turn here, and the full page is one link away. */
export interface Beside {
  /** `askAnswer`'s parameters for the latest answer. */
  turn: Record<string, unknown>;
  /** The region's name: the answer's question. */
  label: string;
  /** What an older answer still says under it (as the Ask page draws it). */
  older: string[];
  /** The full page: the latest answer's conversation on the Ask page. */
  fullHref: string;
  /** Each source number's items on the reader's graph, by its label: what the number lights with scripts on. Only ids the reader's own
   * graph holds (the members route as they are sent it) are ever named here; none when that graph is unread. */
  light: Record<string, string[]>;
  /** The cited markers whose items are not all on the reader's graph, each brought in by the Ask page's own marker post (`action` `show`,
   * `answer_id`, `marker`, `back`: `POST .../working-set/add-by-ids` as the person). Named by the source number and the words the route
   * sent (already drawn in Sources), never by an item's id; offered only where the reader may put items on the graph and the graph was
   * read. Every marker here is in an answer the route sent this reader, which it sends only when they may see every item it cites (rule 3,
   * `QuestionsService._shown`): an item they cannot see is in no answer they are sent, so it is neither named, counted nor offered. */
  bringIn: { label: string; name: string; code: string; answerId: string }[];
}

const askOf = (caseId: string): string => `/cases/ask?case=${encodeURIComponent(caseId)}`;

/** The panel beside the graph from the answers as sent (`answersOf`), the reader's graph (`onGraph`: its item ids, or `undefined` when
 * unread) and whether the reader may put an answer's items on the graph (`show`, the Ask page's own offer). `undefined` for no answer. */
export function besideOf(caseId: string, answers: Answer[], onGraph: ReadonlySet<string> | undefined, show: boolean): Beside | undefined {
  const at = answers.length;
  const answer = answers[at - 1];
  if (answer === undefined) return undefined;
  const marker = show ? (code: string): string => `${askOf(caseId)}&answer=${encodeURIComponent(answer.id)}&marker=${code}#marker` : undefined;
  const turn = turnOf(answer, at, marker);
  const versions = (turn.panel["versions"] as Record<string, unknown>[]).map(({ trace: _trace, ...kept }) => kept);
  const light: Record<string, string[]> = {};
  const bringIn: Beside["bringIn"] = [];
  // Which of a source's items the reader's graph holds: what its number may light. Nothing drawn is chosen here (decision 5): the answer
  // and its Sources are `turnOf`'s, whole; this names ids for the module to light, and none it was not sent as on the graph.
  const held = (ids: string[]): string[] => {
    const out: string[] = [];
    if (onGraph !== undefined) for (const id of ids) if (onGraph.has(id) && !out.includes(id)) out.push(id);
    return out;
  };
  const cited: { label: string; name: string; code: string; ids: string[] }[] = [
    ...answer.graph_citations.map((g, i) => ({ label: g.label, name: g.about === "" ? g.label : g.about, code: `g${i + 1}`, ids: g.node_ids })),
    ...answer.search_citations.map((s, i) => ({ label: s.label, name: s.name, code: `s${i + 1}`, ids: s.node_ids })),
  ];
  // A source standing for no item lights nothing and has nothing to bring in.
  for (const c of cited) {
    if (c.ids.length > 0) {
      light[c.label] = [...new Set([...(light[c.label] ?? []), ...held(c.ids)])];
      if (show && onGraph !== undefined && c.ids.some((id) => !onGraph.has(id))) bringIn.push({ label: c.label, name: c.name, code: c.code, answerId: answer.id });
    }
  }
  return {
    turn: { ...turn.panel, id: "graph-ask-answer", level: 4, versions },
    label: answer.question,
    older: olderLines(answer),
    fullHref: `${askOf(caseId)}&conversation=${encodeURIComponent(turn.conversation)}`,
    light,
    bringIn,
  };
}
