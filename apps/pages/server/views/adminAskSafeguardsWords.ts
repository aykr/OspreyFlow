/**
 * Admin › Ask safeguards, its words and strict readers (0.7.6 items 4.1 and 4.3; the owner's ruling D-177: built to the pattern of the drawn
 * Admin pages, Models and Dashboards, since the prototype does not draw it; ADR-158 Amendments 2, 3 and 5; ADR-112 Amendment 17).
 *
 * Every word here says what the Conduit already holds, and no control it lacks: the safeguards' register and its report
 * (`GET /v1/admin/ask-watch/assurance-report`), the watch's alerts, its six watches, its word list and every change to them. The personal
 * limits (AS-14) have no route: they are the deployment's settings, read once at start, so the page says that in words and shows no value.
 * There is no key on this page.
 *
 * A reader returns `undefined` for an answer not wholly in the shape it holds (rule 2: whole or not at all), and the page then says it
 * could not read it, never a part.
 */
export const ADMIN_ASK_SAFEGUARDS_WORDS = {
  title: "Admin: Ask safeguards",
  label: "Ask safeguards",
  tabsLabel: "Ask safeguards",
  tabs: { overview: "Overview", report: "Report", alerts: "Alerts", watches: "Watches", words: "Words", changes: "Changes" },
  intro:
    "What keeps Ask safe in this deployment, what each safeguard did, and the Ask watch: its alerts, its watches and its word list. Only holders of the Ask watch right see this page, and each read and change here is audited.",
  // Overview: the register, as the report holds it.
  registerHeading: "The safeguards",
  registerCaption: "The safeguards and their state here",
  registerColumns: ["Safeguard", "What it does", "State here"],
  fixed: "Always on",
  setHere: "Set by this deployment",
  limitsHeading: "Personal limits (AS-14)",
  limits:
    "Each person may ask a set number of questions in an hour and in a day. Past either, the question is refused in words, nothing is sent to the model, and the refusal is recorded.",
  limitsSet:
    "The two limits are set by the deployment when it starts (40 an hour and 200 a day unless it sets others), not on this page, and this page cannot read them.",
  auditLink: "See Ask safeguards in the audit",
  overviewReport: "Read what each safeguard did, and print it, on the Report tab.",
  // Report
  reportHeading: (start: string, end: string): string => `What the safeguards did, ${start} to ${end}`,
  reportLede:
    "Counts across every case, from the audit records. No case, question or answer is named. Each report you make is audited, with its period and whether names were asked, never a name.",
  periodLegend: "Period",
  startLabel: "From",
  endLabel: "To",
  dateHint: "A day as year, month and day, for example 2026-12-01. Whole days, at most 366.",
  namesLabel: "Show the people the alerts were about, by name",
  namesHint: "Left out unless you ask.",
  show: "Show the report",
  printHint: "To print the report, use your browser's Print.",
  madeAt: (when: string): string => `Made ${when}.`,
  activityHeading: "What the safeguards did",
  activityRows: {
    askAnswered: "Ask calls answered (AS-08)",
    askRefused: "Ask calls refused",
    flaggedAnswered: "Questions that read flagged material, answered with a notice (AS-12)",
    flaggedRefused: "Questions that read flagged material, refused (AS-12)",
    revisions: "Answers revised",
    hostedAnswers: "Answers by a hosted engine (AS-06)",
    wordsInQuestions: "Listed words found in questions (AS-15)",
    wordsInAnswers: "Listed words found in answers (AS-15)",
  },
  modelsHeading: "The engines and models that answered",
  modelsColumns: ["Engine", "Model", "Answers"],
  noModels: "No question was answered in this period.",
  unnamed: "Not named",
  alertsByWatchHeading: "Alerts by watch",
  alertsByWatchColumns: ["Watch", "Raised in the period", "Closed", "Still open"],
  peopleHeading: "The people alerts were about",
  peopleColumns: ["Person", "Alerts"],
  noPeople: "No alert in this period was about anyone.",
  doesNotDoHeading: "What the safeguards do not do",
  dateWrong: "Enter each day as year, month and day, for example 2026-12-01",
  // Alerts
  alertsLede:
    "Every alert, open and closed, newest first; none is ever deleted. An alert names the cases by id and never holds a question's or an answer's words. Nobody closes an alert about themselves.",
  alertsCaption: "The Ask watch's alerts",
  alertsColumns: ["Raised", "Watch", "Person", "What passed", "Cases", "State", "Actions"],
  noAlerts: "No alert has been raised.",
  figure: (figure: number, threshold: number, window: string): string => `${figure} in ${window}, threshold ${threshold}`,
  wordFound: (word: string, where: string): string => `“${word}” in the ${where}`,
  open: "Open",
  closedBy: (who: string, when: string, reason: string): string => `Closed by ${who}, ${when}: ${reason}`,
  closeLink: (raised: string, person: string): string => `Close the alert of ${raised} about ${person}`,
  closeTitle: "Admin: Close an alert",
  closeAbout: (watch: string, person: string, raised: string): string => `The ${watch} alert about ${person}, raised ${raised}.`,
  reasonLabel: "Why is it closed?",
  reasonHint: "Kept with the alert, for the other holders. At most 500 characters.",
  reasonMissing: "Say why the alert is closed",
  reasonLong: "A reason is 500 characters or fewer",
  closeButton: "Close the alert",
  closed: "The alert is closed.",
  // Watches
  watchesLede:
    "Each watch counts one person's use of Ask over its window, and raises an alert when the count passes its threshold. Every watch is off until this deployment turns it on.",
  watchesCaption: "The Ask watch's watches",
  watchesColumns: ["Watch", "What raises it", "On", "Threshold", "Window", "Last changed", "Actions"],
  on: "On",
  off: "Off",
  neverChanged: "Never",
  changeLink: (watch: string): string => `Change ${watch}`,
  watchTitle: (watch: string): string => `Admin: Change ${watch}`,
  activeLegend: "Is this watch on?",
  thresholdLabel: "Threshold",
  thresholdHint: (window: string): string => `An alert is raised when a person passes this in ${window}. A whole number from 0 to 100,000.`,
  thresholdWrong: "Enter the threshold as a whole number from 0 to 100,000",
  activeMissing: "Choose whether the watch is on",
  save: "Save",
  watchSaved: (watch: string): string => `${watch} is saved.`,
  // Words
  wordsLede:
    "A word or phrase on this list, found as a whole word in a question as asked or an answer as given, raises the listed word watch's alert when that watch is on. The list keeps each in lower case with its spaces made one.",
  wordsCaption: "The word list",
  wordsColumns: ["Word or phrase", "Added", "Actions"],
  noWords: "No word is on the list.",
  wordLabel: "Add a word or phrase",
  wordHint: "At most 100 characters, with at least one letter or digit.",
  wordMissing: "Enter a word or phrase",
  wordLong: "A word or phrase is 100 characters or fewer",
  addWord: "Add to the list",
  wordAdded: "The word is added to the list.",
  removeWordButton: (word: string): string => `Remove “${word}”`,
  removeWordTitle: "Admin: Remove a word",
  removeWordSays: (word: string): string =>
    `Remove “${word}” from the list? A question or an answer that holds it no longer raises an alert. The change is recorded with the word, for the other holders.`,
  wordRemoved: "The word is taken off the list.",
  // Changes
  changesLede: "Every change to a watch, a threshold or the word list, newest first: who, when, what and from what.",
  changesCaption: "Changes to the Ask watch",
  changesColumns: ["When", "Who", "What"],
  noChanges: "Nothing has been changed yet.",
  changed: {
    active: (watch: string, after: boolean): string => `${watch}: turned ${after ? "on" : "off"}`,
    threshold: (watch: string, before: string, after: string): string => `${watch}: threshold from ${before} to ${after}`,
    wordAdded: (word: string): string => `Word added: “${word}”`,
    wordRemoved: (word: string): string => `Word removed: “${word}”`,
  },
  // Shared
  cancel: "Cancel",
  errorTitle: "There is a problem",
  errorPrefix: "Error:",
  unreadable: "The Ask safeguards could not be read just now. Try again in a few minutes.",
  notDone: "That could not be done just now. Nothing was changed. Try again in a few minutes.",
} as const;

export type Tab = keyof typeof ADMIN_ASK_SAFEGUARDS_WORDS.tabs;
export const TABS: readonly Tab[] = ["overview", "report", "alerts", "watches", "words", "changes"];

/** The six watches, by the Conduit's name, in its order, with their words (`ask_assurance._WATCH_WORDS`, capitalised). */
export const WATCH_NAMES: Record<string, string> = {
  volume: "Volume",
  breadth: "Breadth",
  refusals: "Refusals",
  flagged_material: "Flagged material",
  listed_word: "Listed word",
  hosted_use: "Hosted use",
};
export const watchName = (watch: string): string => WATCH_NAMES[watch] ?? watch;
export const windowWords = (hours: number): string => (hours === 1 ? "an hour" : hours === 24 ? "a day" : `${hours} hours`);

/** An instant as the other Admin pages say one: `2026-12-19 10:00 UTC`. */
export function when(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  const d = new Date(t).toISOString();
  return `${d.slice(0, 10)} ${d.slice(11, 16)} UTC`;
}

// ------------------------------------------------------------------------------------------------ the strict readers

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const maybeStr = (v: unknown): v is string | null | undefined => v === undefined || v === null || typeof v === "string";
const watchOk = (v: unknown): v is string => isStr(v) && v in WATCH_NAMES;
function all<T>(raw: unknown, one: (r: unknown) => T | undefined): T[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = raw.map(one);
  return out.every((r): r is T => r !== undefined) ? out : undefined;
}

export interface Safeguard {
  id: string;
  name: string;
  statement: string;
  fixed: boolean;
  says: string;
}
export interface Report {
  start: string;
  end: string;
  madeAt: string;
  names: boolean;
  safeguards: Safeguard[];
  activity: Record<keyof typeof ADMIN_ASK_SAFEGUARDS_WORDS.activityRows, number>;
  models: { engine: string | null; model: string | null; answered: number }[];
  alerts: { watch: string; raised: number; closed: number; open: number }[];
  people: { person: string; name: string | null; alerts: { watch: string; alerts: number }[] }[] | null;
  doesNotDo: { title: string; words: string }[];
}

const ACTIVITY: [keyof Report["activity"], string][] = [
  ["askAnswered", "ask_answered"],
  ["askRefused", "ask_refused"],
  ["flaggedAnswered", "flagged_answered"],
  ["flaggedRefused", "flagged_refused"],
  ["revisions", "revisions"],
  ["hostedAnswers", "hosted_answers"],
  ["wordsInQuestions", "words_in_questions"],
  ["wordsInAnswers", "words_in_answers"],
];

/** `AssuranceReport` (`services/api/ask_assurance.py`), whole or not at all. */
export function reportOf(raw: unknown): Report | undefined {
  if (!isObj(raw) || !isStr(raw["start"]) || !isStr(raw["end"]) || !isStr(raw["made_at"]) || typeof raw["names"] !== "boolean") return undefined;
  const safeguards = all(raw["safeguards"], (r): Safeguard | undefined => {
    if (!isObj(r) || !isStr(r["id"]) || !isStr(r["name"]) || !isStr(r["statement"]) || !isObj(r["state"])) return undefined;
    const s = r["state"];
    return typeof s["fixed"] === "boolean" && isStr(s["says"]) ? { id: r["id"], name: r["name"], statement: r["statement"], fixed: s["fixed"], says: s["says"] } : undefined;
  });
  const a = raw["activity"];
  if (!isObj(a) || !ACTIVITY.every(([, k]) => isInt(a[k]))) return undefined;
  const activity = Object.fromEntries(ACTIVITY.map(([mine, theirs]) => [mine, a[theirs] as number])) as Report["activity"];
  const models = all(raw["models"], (r) => (isObj(r) && maybeStr(r["engine"]) && maybeStr(r["model"]) && isInt(r["answered"]) ? { engine: r["engine"] ?? null, model: r["model"] ?? null, answered: r["answered"] } : undefined));
  const alerts = all(raw["alerts"], (r) => (isObj(r) && watchOk(r["watch"]) && isInt(r["raised"]) && isInt(r["closed"]) && isInt(r["open"]) ? { watch: r["watch"], raised: r["raised"], closed: r["closed"], open: r["open"] } : undefined));
  const rawPeople = raw["people"];
  const people =
    rawPeople === null || rawPeople === undefined
      ? null
      : all(rawPeople, (r) => {
          if (!isObj(r) || !isStr(r["person"]) || !maybeStr(r["name"])) return undefined;
          const counts = all(r["alerts"], (c) => (isObj(c) && watchOk(c["watch"]) && isInt(c["alerts"]) ? { watch: c["watch"], alerts: c["alerts"] } : undefined));
          return counts === undefined ? undefined : { person: r["person"], name: r["name"] ?? null, alerts: counts };
        });
  const doesNotDo = all(raw["does_not_do"], (r) => (isObj(r) && isStr(r["title"]) && isStr(r["words"]) ? { title: r["title"], words: r["words"] } : undefined));
  if (safeguards === undefined || models === undefined || alerts === undefined || people === undefined || doesNotDo === undefined) return undefined;
  return { start: raw["start"], end: raw["end"], madeAt: raw["made_at"], names: raw["names"], safeguards, activity, models, alerts, people, doesNotDo };
}

export interface Alert {
  id: string;
  raisedAt: string;
  watch: string;
  person: string;
  personName: string | null;
  figure: number;
  threshold: number;
  windowHours: number;
  caseIds: string[];
  word: string | null;
  foundIn: string | null;
  closedAt: string | null;
  closedBy: string | null;
  closedByName: string | null;
  closeReason: string | null;
}

function alertOf(r: unknown): Alert | undefined {
  if (!isObj(r) || !isStr(r["id"]) || !isStr(r["raised_at"]) || !watchOk(r["watch"]) || !isStr(r["person"]) || !maybeStr(r["person_name"])) return undefined;
  if (!isInt(r["figure"]) || !isInt(r["threshold"]) || !isInt(r["window_hours"]) || !Array.isArray(r["case_ids"]) || !r["case_ids"].every(isStr)) return undefined;
  if (!maybeStr(r["word"]) || !(r["found_in"] === undefined || r["found_in"] === null || r["found_in"] === "question" || r["found_in"] === "answer")) return undefined;
  if (!maybeStr(r["closed_at"]) || !maybeStr(r["closed_by"]) || !maybeStr(r["closed_by_name"]) || !maybeStr(r["close_reason"])) return undefined;
  return {
    id: r["id"],
    raisedAt: r["raised_at"],
    watch: r["watch"],
    person: r["person"],
    personName: (r["person_name"] as string | null | undefined) ?? null,
    figure: r["figure"],
    threshold: r["threshold"],
    windowHours: r["window_hours"],
    caseIds: r["case_ids"] as string[],
    word: (r["word"] as string | null | undefined) ?? null,
    foundIn: (r["found_in"] as string | null | undefined) ?? null,
    closedAt: (r["closed_at"] as string | null | undefined) ?? null,
    closedBy: (r["closed_by"] as string | null | undefined) ?? null,
    closedByName: (r["closed_by_name"] as string | null | undefined) ?? null,
    closeReason: (r["close_reason"] as string | null | undefined) ?? null,
  };
}

/** `AskWatchAlerts`, whole or not at all. */
export const alertsOf = (raw: unknown): Alert[] | undefined => (isObj(raw) ? all(raw["alerts"], alertOf) : undefined);
/** One `AskWatchAlert` (a close's answer). */
export const oneAlertOf = alertOf;

export interface WatchRow {
  watch: string;
  active: boolean;
  threshold: number;
  windowHours: number;
  says: string;
  changedAt: string | null;
}

/** `AskWatchWatches`, whole or not at all. */
export function watchesOf(raw: unknown): WatchRow[] | undefined {
  if (!isObj(raw)) return undefined;
  return all(raw["watches"], (r) =>
    isObj(r) && watchOk(r["watch"]) && typeof r["active"] === "boolean" && isInt(r["threshold"]) && isInt(r["window_hours"]) && isStr(r["says"]) && maybeStr(r["changed_at"]) && maybeStr(r["changed_by"])
      ? { watch: r["watch"], active: r["active"], threshold: r["threshold"], windowHours: r["window_hours"], says: r["says"], changedAt: (r["changed_at"] as string | null | undefined) ?? null }
      : undefined,
  );
}

export interface WordRow {
  word: string;
  addedAt: string;
}

/** `AskWatchWords`, whole or not at all. Who added a word is an account id the route names nobody by; the page says when alone. */
export function wordsOf(raw: unknown): WordRow[] | undefined {
  if (!isObj(raw)) return undefined;
  return all(raw["words"], (r) => (isObj(r) && isStr(r["word"]) && isStr(r["added_by"]) && isStr(r["added_at"]) ? { word: r["word"], addedAt: r["added_at"] } : undefined));
}

export interface ChangeRow {
  changedAt: string;
  who: string;
  what: string;
}

const shown = (v: unknown): string => (typeof v === "number" ? v.toLocaleString("en-GB") : String(v));

/** `AskWatchChanges`, whole or not at all, each said in words: who by name (their account id where the directory has none). */
export function changesOf(raw: unknown): ChangeRow[] | undefined {
  if (!isObj(raw)) return undefined;
  const W = ADMIN_ASK_SAFEGUARDS_WORDS.changed;
  return all(raw["changes"], (r): ChangeRow | undefined => {
    if (!isObj(r) || !isStr(r["changed_at"]) || !isStr(r["changed_by"]) || !maybeStr(r["changed_by_name"]) || !(r["watch"] === null || r["watch"] === undefined || watchOk(r["watch"]))) return undefined;
    const watch = typeof r["watch"] === "string" ? watchName(r["watch"]) : "";
    const field = r["field"];
    const before = r["before"];
    const after = r["after"];
    let what: string | undefined;
    if (field === "active" && typeof after === "boolean" && watch !== "") what = W.active(watch, after);
    else if (field === "threshold" && typeof before === "number" && typeof after === "number" && watch !== "") what = W.threshold(watch, shown(before), shown(after));
    else if (field === "word_added" && isStr(after)) what = W.wordAdded(after);
    else if (field === "word_removed" && isStr(before)) what = W.wordRemoved(before);
    if (what === undefined) return undefined;
    return { changedAt: r["changed_at"], who: (r["changed_by_name"] as string | null | undefined) ?? r["changed_by"], what };
  });
}
