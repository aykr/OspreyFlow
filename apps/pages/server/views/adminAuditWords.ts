/**
 * Admin › Audit's words and the view it is drawn from, read-only (slice AD3v; ADR-145 decision 10; scenario AU). Nothing here is a call or
 * a right. The records, the kinds, an entry's kind, action and words, and the form as the Conduit's query are the shared package's
 * (`packages/glass-shared/src/admin/auditWords.ts`), the React section's, imported and never written again: an entry is drawn by React's
 * own `entryWords`, so a withheld entry's words are never drawn and no count of what was withheld is. Who acted is shown: the audit is the
 * record of who did what. A body that is not a page of entries is not a view (rule 2).
 */
import { AUDIT_KIND_LABEL, actionWords, entryWords, utcStampOf } from "@ospreyflow/glass-shared";

export const ADMIN_AUDIT_WORDS = {
  title: "Admin: Audit",
  lede: "Every audit this deployment keeps, read as you. Entries about another unit's cases are not shown, and an entry's words only where your own read of that record would show them.",
  filters: "Which entries",
  recordLabel: "Record",
  kindLabel: "Kind",
  personLabel: "Person",
  anyone: "Anyone",
  caseLabel: (rules: boolean): string => (rules ? "Case (id, required for the rule audit)" : "Case (id; not for the engines' history)"),
  datasetLabel: "Dataset (id; the stream only)",
  kindHint: "The stream only.",
  fromLabel: "From",
  toLabel: "To",
  // 0.7.5 batch 5 (slice A3): the dates are text fields, read as the date fields sent them.
  dateHint: "A year, month and day, for example 2026-11-27.",
  show: "Show entries",
  caption: "Audit entries",
  columns: ["When", "Who", "What", "Kind", "Case", "Words"],
  shown: (from: number, to: number, total: number): string => `Entries ${from}–${to} of ${total}, newest first.`,
  noEntries: "No entries you may read match these filters.",
  askLink: "Open Ask safeguards",
  newer: "Newer entries",
  older: "Older entries",
  caseRequired: "Choose the case whose rule audit to read: the rule audit is read for one case at a time.",
  dateWrong: "Enter each date as a year, month and day, such as 2026-11-28. Nothing was asked.",
  errorTitle: "There is a problem",
  unreadable: "The audit could not be read just now. Nothing is shown. Try again in a few minutes.",
  // 0.7.7 W13 and W10 (prototype_admin_077, `R.audit`): two Ask AI parts, each only to a holder of its own right.
  onThisPage: "On this page",
  logHeading: "Audit log",
  wrongHeading: "Ask AI: answers marked wrong",
  wrongSaid: "In the last 30 days. People press \"Wrong?\" on their own answers. You see how many, never whose they were or what was asked.",
  wrongCaption: "Answers marked wrong, by model",
  wrongColumns: ["Model", "Answers given", "Marked wrong"],
  wrongNone: "No model has given an answer in the last 30 days.",
  wrongUnreadable: "The answers marked wrong could not be read just now. Try again in a few minutes.",
  modelsLink: "See or change the models",
  watchHeading: "Ask AI: who watches it",
  watchHeld: "Someone who can sign in holds the right to watch Ask AI.",
  /** 0.7.7 (seat 5 004): how many hold the right, as the route counts them: a number, never a name. */
  watchHolders: (n: number): string => `${n} ${n === 1 ? "person holds" : "people hold"} the right to watch Ask AI.`,
  watchNobody: "Nobody can watch Ask AI. Give someone a role that holds the right.",
  watchUnreadable: "Who watches Ask AI could not be read just now. Try again in a few minutes.",
  peopleLink: "See people and their roles",
} as const;

export const WRONG_RIGHT = "manage_models";
// S1 (0.7.7; the owner, 023, 2 (a)): `GET /v1/admin/system/ask-watch` asks administer_system's part for Admin › System.
export const WATCH_RIGHT = "manage_system";
export const MODELS_HREF = "/admin?section=models";
export const PEOPLE_HREF = "/admin?section=people";

export interface WrongRow {
  model: string;
  answers: number;
  wrong: number;
}

/** `GET /v1/admin/models/wrong` (`WrongByModel`), read strictly: counts by model, nothing else is read, so no question, answer, case or
 * person could reach the page. `undefined` when it is not the route's answer. */
export function wrongRowsOf(body: unknown): WrongRow[] | undefined {
  if (!isObject(body) || !Array.isArray(body["models"])) return undefined;
  const rows: WrongRow[] = [];
  for (const m of body["models"] as unknown[]) {
    if (!isObject(m) || !isString(m["model"]) || !isCount(m["answers"]) || !isCount(m["marked_wrong"])) return undefined;
    rows.push({ model: m["model"], answers: m["answers"], wrong: m["marked_wrong"] });
  }
  return rows;
}

/** `GET /v1/admin/system/ask-watch` (`AskWatchHeld`): whether anyone holds the right, a boolean and nothing else. */
export function watchHeldOf(body: unknown): { held: boolean; holders: number | null } | undefined {
  if (!isObject(body) || typeof body["held"] !== "boolean") return undefined;
  const holders = body["holders"];
  // Absent (an older Conduit): the yes-or-no words. Present: a whole count, the route's own, never the page's.
  if (holders === undefined) return { held: body["held"], holders: null };
  if (!isCount(holders)) return undefined;
  return { held: body["held"] && holders > 0, holders };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string";
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const KINDS = new Set(Object.keys(AUDIT_KIND_LABEL));

export interface AuditView {
  rows: string[][];
  total: number;
  offset: number;
  note: string | null;
  people: string[];
}

/** A page of entries (`AuditSectionPage`), each drawn as React draws it; `undefined` for a body that is not one. */
export function auditView(body: unknown): AuditView | undefined {
  if (!isObject(body) || !isCount(body["total"]) || !isCount(body["offset"])) return undefined;
  const entries = body["entries"] ?? [];
  const people = body["people"] ?? [];
  if (!Array.isArray(entries) || !Array.isArray(people) || !people.every(isString)) return undefined;
  if (body["note"] !== undefined && body["note"] !== null && !isString(body["note"])) return undefined;
  const rows: string[][] = [];
  for (const e of entries) {
    if (!isObject(e) || !isString(e["recorded_at"]) || !isString(e["who"]) || !isString(e["action"]) || !KINDS.has(e["kind"] as string)) return undefined;
    if (e["detail"] !== undefined && e["detail"] !== null && !isObject(e["detail"])) return undefined;
    // The entry as the shared words take it (`AuditSectionEntry`), its named fields checked above.
    const entry = e as unknown as Parameters<typeof entryWords>[0];
    rows.push([utcStampOf(entry.recorded_at), entry.who, actionWords(entry.action), AUDIT_KIND_LABEL[entry.kind], isString(e["case_name"]) ? e["case_name"] : "—", entryWords(entry)]);
  }
  return { rows, total: body["total"], offset: body["offset"], note: isString(body["note"]) ? body["note"] : null, people: people as string[] };
}
