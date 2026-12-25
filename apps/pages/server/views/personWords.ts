/**
 * The words and the view of the person page (W2, 0.7.7; hand-off 014; `prototype_person_077.html`, "A person").
 *
 * The page reads one route, `GET /v1/investigations/{case}/people/{node}` (`services/api/person_page.py`, `PersonPage` in
 * `packages/schemas/person_page.py`; 0.7.6 item S.3). The Conduit reads the records as a principal scoped to the datasets of the cases the
 * reader may open (rule 3), so every record, case and link in its answer is one the reader may see. **The page counts nothing it was not
 * given**: the heading's count is the number of records the answer lists, and nothing is said of any other (rules 2 and 7: no "N hidden").
 *
 * **The strict reader.** The body is read field by field against the models: every field the route sends must be there and of its type,
 * or the answer is not a view (`undefined`), said as "could not be read", never as an empty page. **The field census** (`CENSUS`) names,
 * for each model, the fields the page draws from and those it leaves out:
 *  - `PersonPage.possible` (records linked at 80% or more that the strictness does not group) is not drawn: the prototype draws no such
 *    part, and they are neither listed nor counted with the person's;
 *  - `PersonRecord.datasets` (dataset ids, rule 7) and `through_another` are not drawn; `in_this_case` and `link_id` decide the actions;
 *  - `PersonLink.record_id` and `other_id` are ids, never drawn.
 *
 * **Actions.** A record this case reads is offered *Show on the graph* (the case's graph with the record open, the graph page's own
 * address) and, where its match has a link, *See why* (the case's graph with that link open in the Inspector, its history and events: the
 * link's provenance). A record of another case is offered neither (the case named in *Where* is linked in *In your cases*), but, to a
 * holder of `submit_data` at Editor of this case, *Bring into this case* (hand-off 018, D-436: the owner keeps it; `BRING_WORDS` below).
 *
 * No id, type code or provenance word is drawn (rule 7; a model's link says "suggested by a model", rule 5). Plain words, British English.
 */
import { isInternalReference, linkTypeName, propertyLabel, withParts } from "@ospreyflow/glass-shared";

import { BOARDS_WORDS } from "./boardsWords.js";
import { LEVEL_NEEDED_WORDS, RIGHT_NEEDED_WORDS } from "./rightNeededWords.js";
import type { CaseLevel } from "./rightNeededWords.js";
import { nameOf } from "./searchWords.js";

export const PERSON_PATH = "/cases/person";

export const personHref = (caseId: string, nodeId: string): string => `${PERSON_PATH}?case=${encodeURIComponent(caseId)}&node=${encodeURIComponent(nodeId)}`;
const graphHref = (caseId: string): string => `/cases/graph?case=${encodeURIComponent(caseId)}`;

const STRICTNESS_NAMES: Record<string, string> = { strict: "Strict", balanced: "Balanced" };

export const PERSON_WORDS = {
  about: "A person",
  kind: "Person",
  count: (n: number): string => (n === 1 ? "1 record" : `${n} records, probably the same person`),
  grouped: (strictness: string): string =>
    strictness in STRICTNESS_NAMES ? `Grouped at ${STRICTNESS_NAMES[strictness] as string}. Nothing is merged.` : "Not grouped: this case shows no probable matches as one. Nothing is merged.",
  facts: "What the records say",
  noFacts: "The records say nothing more than their names.",
  allRecords: (n: number): string => `all ${n} records`,
  records: "The records",
  columns: ["Record", "From", "How sure", "Where", "Actions"],
  anchor: "Anchor",
  sure: (score: number): string => `${Math.round(score * 100)}%`,
  noCase: "Not in one of your cases",
  show: "Show on the graph",
  showLabel: (name: string): string => `Show ${name} on the graph`,
  why: "See why",
  whyLabel: (name: string): string => `See why ${name} is matched`,
  onlyOpen: "Only records in cases you can open are listed or counted.",
  cases: "In your cases",
  linked: "Linked to",
  noLinks: "The records have no other links you can see.",
  suggested: "suggested by a model",
  rightTitle: "You cannot see this person's records",
  // S1-P: the read asks the graph's part (`work_graph`), which the shared sentence names as Admin does.
  rightNeeded: (right: string): string => RIGHT_NEEDED_WORDS.happened(right, "see a person's records"),
  rightNext: RIGHT_NEEDED_WORDS.todo,
  unreadableTitle: "The person's records could not be read",
  unreadable: "The person's records could not be read just now.",
  unreadableNext: "Try again in a few minutes.",
  toSearch: "Back to the search",
  toCase: "Back to the case",
  back: "Back to Home",
} as const;

/**
 * *Bring into this case* (hand-off 018, D-436; ADR-143 Amendment 14; `bring_into_case` in `services/api/app.py`). The prototype draws a
 * link on a record of another case and a toast; the route needs the sketch the copy goes on and its grade, which the prototype does not
 * draw, so the form takes them as the graph's *Add to a board* chooser and a drawn item's grade do (`boardsFromGraph.ts`,
 * `boardsDraw.ts` `assertedFields`; their words, `BOARDS_WORDS`). Before anything is sent, the form says that this case's readers will
 * see the copy (018). Each refusal of the route is said in its own words.
 */
export const BRING_WORDS = {
  link: "Bring into this case",
  linkLabel: (name: string): string => `Bring ${name} into this case`,
  title: (name: string): string => `Bring ${name} into this case`,
  hint: (anchor: string): string => `A copy goes on your sketch as Added, linked as the same as ${anchor}. Another analyst verifies it.`,
  readersSee: "This case's readers will see the copy, whether or not they can open the case it came from. The copy does not name that case.",
  boardLegend: "Which of your sketches",
  needsBoard: "Choose one of your sketches",
  gradingLegend: BOARDS_WORDS.gradingLegend,
  gradeParts: BOARDS_WORDS.gradeParts,
  chooseGrade: BOARDS_WORDS.chooseGrade,
  needsGrade: BOARDS_WORDS.needsGrade,
  button: "Bring into this case",
  noSketch: "You have no sketch of your own in this case. Make one, then bring the record onto it.",
  makeSketch: "Make a sketch",
  toPerson: "Back to the person",
  toForm: "Back to the form",
  brought: (name: string): string => `${name} brought into this case: a copy is on your sketch as Added. Another analyst verifies it.`,
  theRecord: "The record",
  refusedTitle: "The record was not brought into this case",
  refusedNext: "Nothing was changed.",
  rightNeeded: (right: string): string =>
    right === "submit_data" ? "You need the right to submit data to bring a record into this case." : RIGHT_NEEDED_WORDS.happened(right, "bring a record into this case"),
  levelNeeded: (level: CaseLevel): string => LEVEL_NEEDED_WORDS.happened(level, "bring a record into this case"),
  levelNext: (level: CaseLevel): string => LEVEL_NEEDED_WORDS.todo(level),
  unsureTitle: "It is not known whether the record was brought",
  unsure: "It is not known whether the record was brought: look at your sketch before you try again.",
  unsureNext: "Nothing more is sent from this page until you ask again.",
  /** The route's refusals after its gates, by code: the board, the grade, the record, then the drawing's (`boards.declare`). */
  refusals: {
    board_not_found: "That sketch could not be found. Choose one of your own sketches.",
    not_the_boards_creator: "Only the person who made a sketch draws on it. Choose one of your own sketches.",
    grading_scheme: BOARDS_WORDS.refusals["grading_scheme"] as string,
    already_in_this_case: "This record is in this case already: place it on your sketch.",
    item_not_found: "This record, or the record it is matched to, can no longer be seen. Nothing was brought.",
    not_in_the_model: "This case's model has no type for this record, so it cannot be copied here. Ask a data engineer to add it.",
    not_a_property: "This record has details this case's model does not take, so it cannot be copied here.",
    above_the_ceiling: "This record is marked higher than this case may hold, so it cannot be copied here.",
    above_your_clearance: "This record is marked higher than your own clearance, so it cannot be copied here.",
    above_the_deployments_highest_marking: "This record is marked above the highest marking this deployment holds.",
  } as Readonly<Record<string, string>>,
  refusedOther: "This record could not be brought into this case.",
  /** 020: the approved drawing's green tag, in place of the link, on a record once brought. */
  broughtTag: "Brought in, as Added",
  /** 020, 024: a second try, refused before anything is sent, as the route refuses it (its `already_in_this_case`). */
  alreadyBrought: (name: string): string => `${name} has already been brought into this case.`,
} as const;

/** The address of the form for `record`, from the person page opened on `node`. */
export const bringHref = (caseId: string, node: string, record: string): string => `${personHref(caseId, node)}&bring=${encodeURIComponent(record)}`;

/** The reader's level on the case, from their own case list (`GET /v1/investigations`), or `undefined` when it cannot be read. */
export function levelIn(list: unknown, caseId: string): CaseLevel | null | undefined {
  if (!Array.isArray(list)) return undefined;
  const row = (list as unknown[]).find((r) => isObject(r) && r["id"] === caseId);
  if (row === undefined) return null;
  const level = (row as Record<string, unknown>)["level"];
  return level === "viewer" || level === "editor" || level === "author" ? level : undefined;
}

/** What the route asks before anything else (`_DRAWS`, then `InvestigationEditorDep`): the first right not held, else the level wanting,
 * else nothing (`"may"`). `undefined` when the rights or the level cannot be read: nothing is offered. */
export function mayBring(rights: unknown, level: CaseLevel | null | undefined): { right: string } | { level: CaseLevel } | "may" | undefined {
  if (!isObject(rights) || !Array.isArray(rights["rights"]) || level === undefined) return undefined;
  // S1 (0.7.7): a split whole is read as its parts; the bring asks `submit_data`, then the graph's part (`_as_part(_DRAWS, WORK_GRAPH)`).
  const held = withParts((rights["rights"] as unknown[]).filter((r): r is string => typeof r === "string"));
  const right = ["submit_data", "work_graph"].find((r) => !held.includes(r));
  if (right !== undefined) return { right };
  if (level === null || level === "viewer") return { level: "editor" };
  return "may";
}

/** The route's refusal after its gates, in the page's words, or `undefined` when it is not one the page knows by code. */
export function bringRefusal(body: unknown): string | undefined {
  if (!isObject(body)) return undefined;
  const detail = body["detail"];
  // `already_in_this_case` is an `HTTPException`: its code is inside `detail`.
  const code = isObject(detail) ? detail["error"] : body["error"];
  // 024: `already_in_this_case` is said for a record this case reads and for one brought already; the route's message says which.
  if (code === "already_in_this_case" && isObject(detail) && isText(detail["message"]) && detail["message"].trim() !== "") return detail["message"];
  if (isText(code) && code in BRING_WORDS.refusals) return BRING_WORDS.refusals[code];
  // FastAPI's own 422 of the grade (`Grading._in_its_scheme`) is the grading scheme's refusal too.
  if (Array.isArray(detail) && detail.some((p) => isObject(p) && Array.isArray(p["loc"]) && p["loc"][1] === "grading")) return BRING_WORDS.refusals["grading_scheme"];
  return undefined;
}

/** `Brought`, read strictly: the 201's body, or `undefined`. */
export function broughtOf(body: unknown): boolean {
  return isObject(body) && isText(body["element_id"]) && isText(body["item_id"]) && isText(body["same_as_edge_id"]) && isText(body["came_from"]);
}

/** The deployment's grades (`GET /v1/grading-scheme`), or `undefined`. */
export function gradesOf(body: unknown): { scheme: string; source: string[]; intelligence: string[]; handling: string[] } | undefined {
  if (!isObject(body) || !isText(body["scheme"])) return undefined;
  const parts = [body["source"], body["intelligence"], body["handling"]];
  if (!parts.every((p) => Array.isArray(p) && p.length > 0 && p.every(isText))) return undefined;
  const [source, intelligence, handling] = parts as [string[], string[], string[]];
  return { scheme: body["scheme"], source, intelligence, handling };
}

export const GRADE_PARTS = ["source", "intelligence", "handling"] as const;

/** Each model the page reads: the fields it draws from and those it leaves out (see the module's comment). */
export const CENSUS = {
  PersonPage: { drawn: ["node_id", "strictness", "records", "linked_to", "more", "limited_reason"], left: ["possible"] },
  PersonRecord: { drawn: ["node_id", "type", "properties", "cases", "in_this_case", "came_from", "anchor", "how_sure", "link_id"], left: ["datasets", "through_another"] },
  CaseRef: { drawn: ["id", "name"], left: [] },
  PersonLink: { drawn: ["link_type", "inferred", "other_type", "other_properties"], left: ["record_id", "other_id"] },
} as const;

// ------------------------------------------------------------------------------------------------ the strict reader

interface CaseRef {
  id: string;
  name: string;
}

export interface ReadRecord {
  node_id: string;
  type: string;
  properties: Record<string, unknown>;
  cases: CaseRef[];
  in_this_case: boolean;
  /** 024: of another case, and brought into this one (its copy live there); the route's, from its own store. */
  brought_here: boolean;
  came_from: string;
  anchor: boolean;
  how_sure: number | null;
  link_id: string | null;
}

interface ReadLink {
  link_type: string;
  inferred: boolean;
  other_type: string;
  other_properties: Record<string, unknown>;
}

export interface ReadPage {
  strictness: string;
  records: ReadRecord[];
  linked_to: ReadLink[];
  more: boolean;
  limited_reason: string | null;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string";
const isFlag = (v: unknown): v is boolean => typeof v === "boolean";
const isScore = (v: unknown): v is number => typeof v === "number" && v >= 0 && v <= 1;
const listOf = <T,>(v: unknown, read: (each: unknown) => T | undefined): T[] | undefined => {
  if (!Array.isArray(v)) return undefined;
  const out: T[] = [];
  for (const each of v) {
    const got = read(each);
    if (got === undefined) return undefined;
    out.push(got);
  }
  return out;
};

function readCase(v: unknown): CaseRef | undefined {
  return isObject(v) && isText(v["id"]) && isText(v["name"]) ? { id: v["id"], name: v["name"] } : undefined;
}

function readRecord(v: unknown): ReadRecord | undefined {
  if (!isObject(v)) return undefined;
  const { node_id, type, properties, datasets, cases, in_this_case, came_from, anchor, how_sure, through_another, link_id, brought_here } = v;
  if (!isText(node_id) || !isText(type) || !isObject(properties) || !Array.isArray(datasets) || !datasets.every(isText)) return undefined;
  if (!isFlag(in_this_case) || !isText(came_from) || !isFlag(anchor) || !isFlag(through_another) || !isFlag(brought_here)) return undefined;
  if (!(how_sure === null || isScore(how_sure)) || !(link_id === null || isText(link_id))) return undefined;
  const refs = listOf(cases, readCase);
  if (refs === undefined) return undefined;
  return { node_id, type, properties, cases: refs, in_this_case, came_from, anchor, how_sure, link_id, brought_here };
}

function readLink(v: unknown): ReadLink | undefined {
  if (!isObject(v)) return undefined;
  const { record_id, link_type, inferred, other_id, other_type, other_properties } = v;
  if (!isText(record_id) || !isText(link_type) || !isFlag(inferred) || !isText(other_id) || !isText(other_type) || !isObject(other_properties)) return undefined;
  return { link_type, inferred, other_type, other_properties };
}

/** The answer as the page reads it, or `undefined` when it is not a `PersonPage`. */
export function readPersonPage(body: unknown): ReadPage | undefined {
  if (!isObject(body)) return undefined;
  const { node_id, strictness, records, possible, linked_to, more, limited_reason } = body;
  if (!isText(node_id) || !(strictness === "strict" || strictness === "balanced" || strictness === "none") || !isFlag(more)) return undefined;
  if (!(limited_reason === null || isText(limited_reason))) return undefined;
  const read = listOf(records, readRecord);
  const links = listOf(linked_to, readLink);
  // `possible` is not drawn, but it is a field the route always sends, of its type.
  if (read === undefined || read.length === 0 || links === undefined || listOf(possible, readRecord) === undefined) return undefined;
  return { strictness, records: read, linked_to: links, more, limited_reason };
}

// ------------------------------------------------------------------------------------------------ the view

export interface Fact {
  name: string;
  value: string;
  /** Which records say it: "all 3 records", or their sources' labels. */
  saidBy: string;
}

export interface Action {
  text: string;
  label: string;
  href: string;
}

export interface RecordRow {
  name: string;
  from: string;
  /** "Anchor", or a percentage. */
  sure: string;
  anchor: boolean;
  where: string;
  actions: Action[];
  /** The record of another case has been brought into this one: its copy is among the case's records (020, "Brought in, as Added"). */
  brought: boolean;
}

/** Whether `record`, of another case, has been brought into this case: the route's `brought_here` (hand-off 024 point 1), which it
 * reads from the board store's claim of that record in this case, its copy live, and says only on a record the reader's own read gave.
 * So it holds after a reload and from any sketch, never the banner. */
export function broughtIn(record: ReadRecord): boolean {
  return !record.in_this_case && record.brought_here;
}

export interface PersonView {
  name: string;
  count: string;
  grouped: string;
  limited: string | undefined;
  facts: Fact[];
  rows: RecordRow[];
  cases: { name: string; href: string }[];
  linked: string[];
}

/** What a record or a linked item is called: the search page's names (rule 7: never an id). */
export const named = (type: string, properties: Record<string, unknown>): string => nameOf({ id: "", type, properties });

/** The properties the record's name is made from: the heading and the Record column say them. */
const NAME_KEYS = new Set(["family_name", "given_names", "name"]);

/** A property's value as said, or `undefined` for one with nothing to say (empty, or not a plain value or a list of them). */
function valueOf(v: unknown): string | undefined {
  if (typeof v === "string") return v.trim() === "" ? undefined : v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v) && v.length > 0 && v.every((each) => typeof each === "string" || typeof each === "number")) return v.join(", ");
  return undefined;
}

/** What the records say: each fact (a property and its value) in the order first said, and which records say it. */
function factsOf(records: readonly ReadRecord[]): Fact[] {
  const facts = new Map<string, { name: string; value: string; by: ReadRecord[] }>();
  for (const record of records) {
    for (const [key, raw] of Object.entries(record.properties)) {
      if (NAME_KEYS.has(key) || isInternalReference(key)) continue;
      const value = valueOf(raw);
      if (value === undefined) continue;
      const at = `${key}\n${value}`;
      const fact = facts.get(at) ?? { name: propertyLabel(key), value, by: [] as ReadRecord[] };
      fact.by.push(record);
      facts.set(at, fact);
    }
  }
  return [...facts.values()].map(({ name, value, by }) => ({
    name,
    value,
    saidBy: records.length > 1 && by.length === records.length ? PERSON_WORDS.allRecords(records.length) : [...new Set(by.map((r) => r.came_from))].join(", "),
  }));
}

/** The page for the answer, read in the case `caseId`. Every record, case and link is the answer's, in its order. */
export function personView(caseId: string, page: ReadPage, offersBring = false): PersonView {
  const W = PERSON_WORDS;
  const lead = page.records.find((r) => r.anchor) ?? (page.records[0] as ReadRecord);
  const rows = page.records.map((record): RecordRow => {
    const name = named(record.type, record.properties);
    const actions: Action[] = [];
    if (record.in_this_case) {
      actions.push({ text: W.show, label: W.showLabel(name), href: `${graphHref(caseId)}&node=${encodeURIComponent(record.node_id)}` });
      if (record.link_id !== null) actions.push({ text: W.why, label: W.whyLabel(name), href: `${graphHref(caseId)}&link=${encodeURIComponent(record.link_id)}` });
    } else if (offersBring && !broughtIn(record)) {
      // 018: a record of another case, for a holder of submit_data at Editor of this case (the route's own gates); never once brought.
      actions.push({ text: BRING_WORDS.link, label: BRING_WORDS.linkLabel(name), href: bringHref(caseId, lead.node_id, record.node_id) });
    }
    return {
      name,
      from: record.came_from,
      sure: record.anchor ? W.anchor : record.how_sure === null ? "" : W.sure(record.how_sure),
      anchor: record.anchor,
      where: record.cases.length === 0 ? W.noCase : record.cases.map((c) => c.name).join(", "),
      actions,
      // 020, 024: read from the case (the route's `brought_here`), so it holds after a reload and for every reader of the case.
      brought: broughtIn(record),
    };
  });
  const cases = new Map<string, string>();
  for (const record of page.records) for (const c of record.cases) if (!cases.has(c.id)) cases.set(c.id, c.name);
  return {
    name: named(lead.type, lead.properties),
    count: W.count(page.records.length),
    grouped: W.grouped(page.strictness),
    limited: page.more || page.limited_reason !== null ? (page.limited_reason ?? undefined) : undefined,
    facts: factsOf(page.records),
    rows,
    cases: [...cases.entries()].map(([id, name]) => ({ name, href: graphHref(id) })),
    linked: page.linked_to.map((l) => {
      const how = linkTypeName(l.link_type, []).toLowerCase();
      return `${named(l.other_type, l.other_properties)} (${l.inferred ? `${how}, ${W.suggested}` : how})`;
    }),
  };
}
