/**
 * The words and the view of the case's Dossiers (FS2; R96, R97; the final prototype's screen `dossier`, 6 December 2026).
 *
 * The page reads, as the person: the case (`GET /v1/investigations/{case}`), its purpose and questions (`GET …/purpose`, each question's
 * status already per reader: FS5), the dossiers (`GET …/dossiers`), one dossier (`GET …/dossiers/{d}[?version=n]`), its versions
 * (`GET …/versions`), a comparison (`GET …/compare?version=n`), the yardstick (`GET /v1/yardstick`) and, to choose an item, the case's
 * items (`GET …/working-set/members`). The Conduit decides what each reader is sent (rule 3): a dossier they may not read is not in the
 * list, a cited one they may not read is not in its entries, and every count is of what was sent. The page counts nothing else.
 *
 * Every parser answers `undefined` for a body that is not the route's, and the page then says it could not be read.
 */
import { rightName } from "@ospreyflow/glass-shared";

export const DOSSIERS_PATH = "/cases/dossiers";

/** The selection bar's Add to a dossier (group 5): the Dossiers page with the chosen items, 1 to 25, in its own address (as Analyse's chosen items are). */
export const PICK_MOST = 25;
export const pickHref = (caseId: string, ids: readonly string[]): string => `${DOSSIERS_PATH}?case=${encodeURIComponent(caseId)}&pick=${ids.map(encodeURIComponent).join(",")}`;
export const dossiersHref = (caseId: string, extra = ""): string => `${DOSSIERS_PATH}?case=${encodeURIComponent(caseId)}${extra}`;
export const dossierHref = (caseId: string, dossierId: string, extra = ""): string =>
  dossiersHref(caseId, `&dossier=${encodeURIComponent(dossierId)}${extra}`);

export const STATUS_WORDS: Readonly<Record<string, string>> = { working: "Working", supported: "Supported", not_supported: "Not supported" };
export const STATUS_TAG: Readonly<Record<string, string>> = { working: "info", supported: "good", not_supported: "neutral" };
export const SIDE_WORDS: Readonly<Record<string, string>> = { for: "For", against: "Against" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "4 December": the day and the month, as the prototype says a change's date. */
export const dayOf = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
const capital = (s: string): string => (s === "" ? s : s[0]!.toUpperCase() + s.slice(1));

export const DOSSIERS_WORDS = {
  title: "Dossiers",
  caseRecord: (name: string): string => `${name} · Case record`,
  lede: "A dossier is a hypothesis: the items that bear on it, for and against, with your comments, the analysis you cite, the gaps and your conclusion. Every change is a version, and nothing is ever overwritten. Dossiers stay in this case and never go to the dataset.",
  howItWorks: "How this works",
  purposeHeading: "What this case is for",
  questionsFold: (count: number): string => "Questions this case should answer (" + count + ")",
  noPurpose: "This case has no purpose written yet.",
  /** Under the purpose: who set its words, by display name (never an id); left out where the read gives no name. */
  setBy: (name: string): string => `Set by ${name}`,
  changePurpose: "Change",
  questionsCaption: "Questions this case should answer",
  questionHead: "Question",
  statusHead: "Status",
  addressHead: "Dossiers that address it",
  actionHead: "Action",
  open: "Open",
  answered: "Answered",
  noneYet: "None yet",
  noQuestions: "No questions are written for this case yet.",
  markAnswered: "Mark as answered",
  markOpen: "Mark as open",
  rule5: "Only a person marks a question answered, never a model, and names the dossier that answers it.",
  dossiersHeading: (n: number): string => `Dossiers (${n})`,
  start: "Start a dossier",
  startHint: "Or select items on the graph, the map or the board and choose Add to a dossier.",
  listCaption: "Dossiers in this case",
  hypothesisHead: "Hypothesis",
  forHead: "For",
  againstHead: "Against",
  versionsHead: "Versions",
  lastHead: "Last change",
  startedBy: (name: string): string => `Started by ${name}`,
  noDossiers: "No dossiers yet.",
  resultsHeading: (n: number): string => `Saved results (${n})`,
  resultHead: "Result",
  // 0.7.5 group 7 (the prototype's saved results): a way back to the graph, where a result is run again.
  runAgain: "Run it again",
  savedHead: "Saved",
  noResults: "None yet. Save a result from the Analyse panel on the graph.",
  // 0.7.7 W4 (the owner's drawing of 22 December 2026, "2. Open a saved result"): one saved result on a page of its own.
  resultCaption: "Saved result",
  askedHead: "Asked",
  foundHead: "Found",
  savedByHead: "Saved by",
  savedByLine: (who: string, day: string, time: string): string => `${who}, ${day}${time === "" ? "" : `, ${time}`}`,
  resultOnTheDay: "This is what was found on that day. The case may have changed since.",
  askedConnections: (from: string, to: string, steps: string): string => `From ${from} to ${to}, ${steps}`,
  askedConnectionsUnnamed: (steps: string): string => `Whether two items are connected, ${steps}`,
  stepsUpTo: (n: number): string => `up to ${n} steps`,
  stepsExactly: (n: number): string => `routes of exactly ${n} steps`,
  askedPattern: (nodes: number, edges: number): string => `A pattern of ${nodes} ${nodes === 1 ? "item" : "items"} and ${edges} ${edges === 1 ? "link" : "links"}`,
  askedTrend: "A saved trend",
  askedUnknown: "A saved question",
  foundSteps: (n: number): string => `${n} ${n === 1 ? "step" : "steps"}`,
  foundRoutes: (n: number): string => `${n} routes`,
  foundNone: (n: number): string => `Not connected within ${n} steps`,
  citeInDossier: "Cite it in a dossier",
  citeInDossierLegend: "Which dossier",
  citeInDossierHint: "Only a dossier that is open can take it.",
  chooseCiteDossier: "Choose the dossier to cite it in.",
  resultGoneTitle: "That saved result is not in this case",
  resultGone: "That saved result is not in this case.",
  // 0.7.7 W4 (the owner's drawing of 22 December 2026, "1. Change your comment on a dossier entry").
  changeComment: "Change comment",
  commentOn: (name: string): string => `Your comment on ${name}`,
  commentEnter: "Enter a comment",
  commentSaveHint: "Saved as a new version of the dossier. The old comment stays in Versions.",
  commentSave: "Save the comment",
  // one dossier
  backToList: "Dossiers",
  versionLine: (n: number, who: string, day: string): string => `Dossier · version ${n}, ${who}, ${day}`,
  oldVersion: (n: number, latest: number): string => `You are looking at version ${n}. The current version is ${latest}.`,
  addresses: "Addresses:",
  addressesNone: "Addresses no question yet.",
  change: "Change",
  marking: "Marking",
  markingWhy: "(the highest of what it cites)",
  dossierTab: "Dossier",
  versionsTab: (n: number): string => `Versions (${n})`,
  evidence: (side: string, n: number): string => `Evidence ${side} (${n})`,
  itemHead: "Item",
  commentHead: "Comment",
  noEvidence: "Nothing yet.",
  takeOut: "Take out",
  addItem: "Add an item",
  citeResult: "Cite a saved result",
  analysisHeading: (n: number): string => `Analysis cited (${n})`,
  noAnalysis: "No analysis cited yet.",
  // D-206 (proposed): the names of what a cited Ask answer cites, under its words.
  answerSources: (names: readonly string[]): string => `Sources: ${names.join("; ")}`,
  citeDossier: "Cite another dossier",
  dossierDetail: (version: number, status: string, marking: string): string => `Dossier, version ${version} · ${status} · ${marking}`,
  newer: (latest: number): string => `A newer version exists: version ${latest}.`,
  useVersion: (latest: number): string => `Use version ${latest}`,
  gapsHeading: "Gaps",
  noGaps: "No gaps written yet.",
  addGap: "Add a gap",
  addGapButton: "Add the gap",
  removeGap: "Take out the gap",
  conclusionHeading: "Conclusion",
  judgement: "Your judgement",
  confidence: "Confidence",
  choose: "Choose",
  yardstickHint: "The UK probability yardstick.",
  saveConclusion: "Save the conclusion",
  noConclusion: "No conclusion yet.",
  closeHeading: "Close the dossier",
  closeHint: "Needs a conclusion and a confidence. A closed dossier is read-only and stays in the case record.",
  supported: "Supported",
  notSupported: "Not supported",
  closed: "This dossier is closed. It is read-only and stays in the case record.",
  closedShort: "Closed. Read-only.",
  publish: "Publish this version",
  publishedTag: "Published",
  publishedWhere: (n: number): string => `Version ${n} is in Reports, Published.`,
  reopen: "Reopen",
  // versions and compare
  versionsLede: "Every change is a version. Restoring brings an earlier version back as a new version, so nothing is lost.",
  versionsCaption: "Versions",
  whoHead: "Who",
  whenHead: "When",
  whatHead: "What changed",
  current: "Current",
  compare: (n: number): string => `Compare version ${n} with now`,
  restore: (n: number): string => `Restore version ${n} as a new version`,
  compareCaption: (n: number): string => `Version ${n} compared with now`,
  versionHead: (n: number): string => `Version ${n}`,
  nowHead: "Now",
  changed: "Changed",
  // start, add, cite, question, answer
  startTitle: "Start a dossier",
  startLede: "Write the hypothesis as one statement you can test, such as “Ryan Vance runs the handset supply on Wing F”.",
  hypothesisLabel: "Hypothesis",
  startButton: "Start the dossier",
  cancel: "Cancel",
  addTitle: "Add an item",
  // The selection bar's Add to a dossier (group 5): the chosen items, one dossier, one side, one note, through the page's own add-item route.
  pickTitle: "Add to a dossier",
  pickLede: (n: number): string => `Add ${n === 1 ? "this item" : `these ${n} items`} to a dossier, for or against its hypothesis. Each is added to the dossier as an item, with the note.`,
  pickDossierLegend: "Which dossier",
  pickButton: "Add to the dossier",
  pickNoDossiers: "This case has no dossier yet.",
  pickStart: "Start a dossier",
  fromAlert: (id: string): string => `From alert ${id}`,
  pickNoNote: "",
  addLede: "Choose an item of this case, whether it bears for or against the hypothesis, and say why.",
  itemLegend: "Item",
  noItems: "This case holds no items you can add yet. Add items to the case from the graph or the search.",
  sideLegend: "For or against",
  sideFor: "For the hypothesis",
  sideAgainst: "Against the hypothesis",
  commentLabel: "Comment",
  commentHint: "Why it bears on the hypothesis.",
  addButton: "Add the item",
  citeTitle: "Cite another dossier",
  citeLede: "A cited dossier is pinned to its current version. If it changes later, this dossier says so, and nothing changes until you choose.",
  citeLegend: "Dossier",
  noOthers: "There is no other dossier in this case to cite.",
  citeButton: "Cite the dossier",
  citeResultTitle: "Cite a saved result",
  citeResultLede: "A saved result is kept as it was found, with what was asked. Cite it for or against the hypothesis.",
  resultLegend: "Saved result",
  noResultsToCite: "There is no saved result in this case to cite. Save a result from the Analyse panel on the graph.",
  citeResultButton: "Cite the result",
  chooseResult: "Choose a saved result.",
  questionTitle: "Which question does this dossier address?",
  questionNone: "No question",
  questionButton: "Save the question",
  answerTitle: "Which dossiers answer this question?",
  answerLegend: "Dossiers",
  answerHint: "Choose each dossier that answers it. You can name up to ten.",
  answerNone: "There is no dossier you can name yet. Start one first.",
  answerButton: "Mark as answered",
  chooseDossier: "Choose the dossier that answers this question.",
  chooseItem: "Choose an item.",
  chooseOther: "Choose a dossier to cite.",
  chooseSide: "Choose whether it bears for or against the hypothesis.",
  writeHypothesis: "Write the hypothesis.",
  writeGap: "Write the gap.",
  tooLong: (what: string): string => `The ${what} can be at most 2000 characters.`,
  // what was done, said once
  bannerTitle: "Done",
  done: {
    started: "The dossier is started.",
    item: "The item is added.",
    items: "The items are added.",
    cited: "The dossier is cited.",
    resultCited: "The saved result is cited.",
    takenOut: "Taken out of the dossier.",
    commented: "The comment is saved.",
    pinned: "The citation now uses the newer version.",
    gap: "The gap is added.",
    gapRemoved: "The gap is taken out.",
    conclusion: "The conclusion is saved.",
    closedSupported: "The dossier is closed as Supported.",
    closedNotSupported: "The dossier is closed as Not supported.",
    question: "The question it addresses is saved.",
    restored: "The earlier version is restored as a new version.",
    // Item 0.28 (adviser 036 point 2): the route's notice, said in full after the page's own sentence.
    restoredLeftOut: "The earlier version is restored as a new version. One or more entries were left out. Their items have been withdrawn.",
    published: "This version is published and frozen. Reports viewers can read it in Reports, Published.",
    dossierReopened: "The dossier is open again.",
    answered: "The question is marked answered.",
    reopened: "The question is open again.",
  },
  errorTitle: "There is a problem",
  errorPrefix: "Error:",
  // refusals
  rightTitle: "You cannot see this case's dossiers",
  rightNeeded: (right: string): string => `You need the right ${RIGHT_WORDS[right] ?? `“${rightName(right)}”`} to see a case's dossiers.`,
  rightNext: "Ask your administrator for it if your work needs it.",
  cannotChange: "You cannot change this case's dossiers. You need to be an editor of the case with the right to record assessments.",
  cannotAnswer: "Only the case's Authors can mark its questions answered.",
  unreadableTitle: "The dossiers could not be read",
  unreadable: "The dossiers could not be read just now. Try again in a few minutes.",
  writeFailedTitle: "Nothing was changed",
  writeFailed: "The change could not be made just now. Nothing has changed. Try again in a few minutes.",
  refused: "That could not be done. Check what you entered and try again.",
  ended: "Your session has ended. Sign in again.",
  toCase: "Back to the case",
  back: "Back to Home",
} as const;

export type Done = keyof typeof DOSSIERS_WORDS.done;

/** S1-P: the page's reads ask the brief's, the dossiers' and the graph's parts (`work_brief`, `work_dossiers`, `work_graph`), each named
 * as Admin names it (`rightName`); `record_assessment` in its own words. */
const RIGHT_WORDS: Readonly<Record<string, string>> = { record_assessment: "to record assessments" };

// ------------------------------------------------------------------------------------------------ parsing

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string";
const num = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

export interface Question {
  id: string;
  text: string;
  status: "open" | "answered";
  dossiers: { id: string; title: string }[];
}

export interface Purpose {
  purpose: string;
  /** The display name of the person who set the purpose, from the Conduit's read; `null` where it gives none. */
  setBy: string | null;
  questions: Question[];
}

export function purposeOf(body: unknown): Purpose | undefined {
  if (!isObj(body) || !str(body["purpose"]) || !Array.isArray(body["questions"])) return undefined;
  const questions: Question[] = [];
  for (const q of body["questions"] as unknown[]) {
    if (!isObj(q) || !str(q["id"]) || !str(q["text"]) || (q["status"] !== "open" && q["status"] !== "answered") || !Array.isArray(q["dossiers"])) return undefined;
    const dossiers = (q["dossiers"] as unknown[]).filter((d): d is Obj => isObj(d) && str(d["id"]) && str(d["title"])).map((d) => ({ id: d["id"] as string, title: d["title"] as string }));
    questions.push({ id: q["id"], text: q["text"], status: q["status"], dossiers });
  }
  const setBy = body["purpose_set_by_name"];
  if (setBy !== undefined && setBy !== null && !str(setBy)) return undefined;
  return { purpose: body["purpose"], setBy: typeof setBy === "string" && setBy !== "" ? setBy : null, questions };
}

export interface Summary {
  id: string;
  hypothesis: string;
  status: string;
  question_id: string | null;
  for_count: number;
  against_count: number;
  versions: number;
  started_by_name: string;
  last_by_name: string;
  last_at: string;
}

export function summariesOf(body: unknown): Summary[] | undefined {
  if (!isObj(body) || !Array.isArray(body["dossiers"])) return undefined;
  const out: Summary[] = [];
  for (const d of body["dossiers"] as unknown[]) {
    if (!isObj(d) || !str(d["id"]) || !str(d["hypothesis"]) || !str(d["status"]) || !num(d["for_count"]) || !num(d["against_count"]) || !num(d["versions"]) || !str(d["last_at"]))
      return undefined;
    out.push({
      id: d["id"], hypothesis: d["hypothesis"], status: d["status"], question_id: str(d["question_id"]) ? d["question_id"] : null,
      for_count: d["for_count"], against_count: d["against_count"], versions: d["versions"],
      started_by_name: str(d["started_by_name"]) ? d["started_by_name"] : "an analyst", last_by_name: str(d["last_by_name"]) ? d["last_by_name"] : "an analyst",
      last_at: d["last_at"],
    });
  }
  return out;
}

export interface Entry {
  id: string;
  kind: "item" | "dossier" | "result" | "answer";
  side: "for" | "against";
  ref: string;
  comment: string;
  title: string;
  detail: string;
  marking: string;
  version: number | null;
  latest_version: number | null;
  /** D-206: a cited Ask answer's sources, by name; empty for every other kind. */
  sources: string[];
  /** Item 0.28 (adviser 036): an item an undone load took back, for a reader who could have read it: its words alone. */
  withdrawn: boolean;
}

export interface Dossier {
  id: string;
  version: number;
  latest_version: number;
  hypothesis: string;
  status: string;
  question_id: string | null;
  marking: string;
  entries: Entry[];
  gaps: { id: string; text: string }[];
  conclusion: { text: string; confidence: string | null } | null;
  started_by_name: string;
  made_by_name: string;
  made_at: string;
  /** Its versions published and not withdrawn (FS4). */
  published: number[];
}

export function dossierOf(body: unknown): Dossier | undefined {
  if (!isObj(body) || !str(body["id"]) || !num(body["version"]) || !num(body["latest_version"]) || !str(body["hypothesis"]) || !str(body["status"]) || !str(body["marking"]))
    return undefined;
  if (!Array.isArray(body["entries"]) || !Array.isArray(body["gaps"])) return undefined;
  const entries: Entry[] = [];
  for (const e of body["entries"] as unknown[]) {
    if (!isObj(e) || !str(e["id"]) || !str(e["ref"]) || !str(e["title"]) || !str(e["marking"])) return undefined;
    if (e["side"] !== "for" && e["side"] !== "against") return undefined;
    if (e["kind"] !== "item" && e["kind"] !== "dossier" && e["kind"] !== "result" && e["kind"] !== "answer") return undefined;
    entries.push({
      id: e["id"], kind: e["kind"], side: e["side"], ref: e["ref"], comment: str(e["comment"]) ? e["comment"] : "", title: e["title"],
      detail: str(e["detail"]) ? e["detail"] : "", marking: e["marking"], version: num(e["version"]) ? e["version"] : null,
      latest_version: num(e["latest_version"]) ? e["latest_version"] : null,
      sources: Array.isArray(e["sources"]) ? (e["sources"] as unknown[]).filter(str) : [],
      withdrawn: e["withdrawn"] === true,
    });
  }
  const gaps = (body["gaps"] as unknown[]).filter((g): g is Obj => isObj(g) && str(g["id"]) && str(g["text"])).map((g) => ({ id: g["id"] as string, text: g["text"] as string }));
  const c = body["conclusion"];
  const conclusion = isObj(c) && str(c["text"]) ? { text: c["text"], confidence: str(c["confidence"]) ? c["confidence"] : null } : null;
  return {
    id: body["id"], version: body["version"], latest_version: body["latest_version"], hypothesis: body["hypothesis"], status: body["status"],
    question_id: str(body["question_id"]) ? body["question_id"] : null, marking: body["marking"], entries, gaps, conclusion,
    started_by_name: str(body["started_by_name"]) ? body["started_by_name"] : "an analyst",
    made_by_name: str(body["made_by_name"]) ? body["made_by_name"] : "an analyst", made_at: str(body["made_at"]) ? body["made_at"] : "",
    published: Array.isArray(body["published"]) ? (body["published"] as unknown[]).filter(num) : [],
  };
}

export interface SavedResultRow {
  id: string;
  title: string;
  summary: string;
  marking: string;
  savedBy: string;
  savedDay: string;
}

/** The case's saved results this reader may read, from `GET …/results`. */
export function resultsOf(body: unknown): SavedResultRow[] | undefined {
  if (!isObj(body) || !Array.isArray(body["results"])) return undefined;
  const out: SavedResultRow[] = [];
  for (const r of body["results"] as unknown[]) {
    if (!isObj(r) || !str(r["id"]) || !str(r["title"]) || !str(r["summary"]) || !str(r["marking"]) || !str(r["saved_at"])) return undefined;
    out.push({ id: r["id"], title: r["title"], summary: r["summary"], marking: r["marking"],
      savedBy: str(r["saved_by_name"]) ? r["saved_by_name"] : "an analyst", savedDay: dayOf(r["saved_at"]) });
  }
  return out;
}

/** One saved result as `GET …/results/{id}` sends it: how it was asked and what was found, drawn from the result's own words. */
export interface SavedResult {
  id: string;
  title: string;
  summary: string;
  marking: string;
  kind: "connections" | "query" | "trend";
  asked: string;
  /** The routes of a connections result when there is more than one, each a line of names and link words; otherwise empty. */
  routes: string[];
  found: string;
  savedBy: string;
  savedWhen: { day: string; time: string };
}

const nameOfNode = (n: unknown): string => {
  const props = isObj(n) && isObj(n["properties"]) ? n["properties"] : {};
  const found = ["name", "account_number", "value_normalised"].map((k) => props[k]).find((v): v is string => str(v) && v.trim() !== "");
  if (found !== undefined) return found.trim().split(/\s+/).join(" ");
  const given = str(props["given_names"]) ? props["given_names"].trim() : "";
  if (str(props["family_name"]) && props["family_name"].trim() !== "") return `${given} ${props["family_name"].trim()}`.trim();
  const title = ["title", "rule_id"].map((k) => props[k]).find((v): v is string => str(v) && v.trim() !== "");
  if (title !== undefined) return title.trim();
  return `An unnamed ${isObj(n) && str(n["type"]) ? n["type"].toLowerCase() : "item"}`;
};

const timeOf = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

/** A route as the drawing says it: "Vance, Ryan → used → Seized handset → …"; undefined for one that is not a path of the Conduit's shape. */
function routeOf(path: unknown): string | undefined {
  if (!isObj(path) || !Array.isArray(path["nodes"]) || !Array.isArray(path["edges"])) return undefined;
  const nodes = path["nodes"] as unknown[];
  const edges = path["edges"] as unknown[];
  if (nodes.length < 2 || edges.length !== nodes.length - 1) return undefined;
  const parts: string[] = [nameOfNode(nodes[0])];
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    if (!isObj(edge) || !str(edge["type"])) return undefined;
    parts.push(edge["type"].replace(/[_-]+/g, " ").toLowerCase(), nameOfNode(nodes[i + 1]));
  }
  return parts.join(" → ");
}

/** The saved result, from `GET …/results/{id}`; `undefined` for a body that is not the route's. */
export function resultOf(body: unknown): SavedResult | undefined {
  if (!isObj(body) || !str(body["id"]) || !str(body["title"]) || !str(body["summary"]) || !str(body["marking"]) || !str(body["saved_at"])) return undefined;
  const kind = body["kind"];
  if (kind !== "connections" && kind !== "query" && kind !== "trend") return undefined;
  const inputs = isObj(body["inputs"]) ? body["inputs"] : {};
  const found = isObj(body["found"]) ? body["found"] : {};
  const W = DOSSIERS_WORDS;
  let asked: string = W.askedUnknown;
  let foundWords: string = body["summary"];
  let routes: string[] = [];
  if (kind === "connections") {
    const searched = num(found["searched_to"]) ? found["searched_to"] : undefined;
    const steps = num(inputs["degree"]) ? W.stepsExactly(inputs["degree"]) : searched !== undefined ? W.stepsUpTo(searched) : undefined;
    const paths = Array.isArray(found["paths"]) ? (found["paths"] as unknown[]) : [];
    const ends = (): [string, string] | undefined => {
      for (const p of paths) {
        if (!isObj(p) || !Array.isArray(p["nodes"])) continue;
        const ns = p["nodes"] as unknown[];
        const named = (id: unknown): string | undefined => {
          const hit = ns.find((n) => isObj(n) && n["id"] === id);
          return hit === undefined ? undefined : nameOfNode(hit);
        };
        const from = named(inputs["source"]);
        const to = named(inputs["target"]);
        if (from !== undefined && to !== undefined) return [from, to];
      }
      return undefined;
    };
    const named = ends();
    asked = steps === undefined ? W.askedUnknown : named === undefined ? W.askedConnectionsUnnamed(steps) : W.askedConnections(named[0], named[1], steps);
    const drawn = paths.map(routeOf).filter((r): r is string => r !== undefined);
    if (num(found["degree"]) && drawn.length > 0) {
      foundWords = drawn.length === 1 ? `${W.foundSteps(found["degree"])}: ${drawn[0]!}` : `${W.foundSteps(found["degree"])}, ${W.foundRoutes(drawn.length)}`;
      routes = drawn.length > 1 ? drawn : [];
    } else if (found["degree"] === null && searched !== undefined && paths.length === 0) foundWords = W.foundNone(searched);
  } else if (kind === "query") {
    asked = Array.isArray(inputs["nodes"]) && Array.isArray(inputs["edges"]) ? W.askedPattern((inputs["nodes"] as unknown[]).length, (inputs["edges"] as unknown[]).length) : W.askedUnknown;
  } else {
    asked = W.askedTrend;
  }
  return {
    id: body["id"], title: body["title"], summary: body["summary"], marking: body["marking"], kind, asked, routes, found: foundWords,
    savedBy: str(body["saved_by_name"]) ? body["saved_by_name"] : "an analyst", savedWhen: { day: dayOf(body["saved_at"]), time: timeOf(body["saved_at"]) },
  };
}

export interface VersionRow {
  version: number;
  who: string;
  when: string;
  changes: string;
}

export function versionsOf(body: unknown): VersionRow[] | undefined {
  if (!isObj(body) || !Array.isArray(body["versions"])) return undefined;
  const out: VersionRow[] = [];
  for (const v of body["versions"] as unknown[]) {
    if (!isObj(v) || !num(v["version"]) || !str(v["made_at"]) || !Array.isArray(v["changes"])) return undefined;
    out.push({ version: v["version"], who: str(v["made_by_name"]) ? v["made_by_name"] : "an analyst", when: dayOf(v["made_at"]), changes: (v["changes"] as unknown[]).filter(str).join("; ") });
  }
  return out.sort((a, b) => b.version - a.version);
}

export interface CompareRow {
  label: string;
  then: string[];
  now: string[];
  changed: boolean;
}

export function compareOf(body: unknown): CompareRow[] | undefined {
  if (!isObj(body) || !Array.isArray(body["rows"])) return undefined;
  const out: CompareRow[] = [];
  for (const r of body["rows"] as unknown[]) {
    if (!isObj(r) || !str(r["label"]) || !Array.isArray(r["then"]) || !Array.isArray(r["now"])) return undefined;
    out.push({ label: r["label"], then: (r["then"] as unknown[]).filter(str), now: (r["now"] as unknown[]).filter(str), changed: r["changed"] === true });
  }
  return out;
}

/** The yardstick's bands, in order, from `GET /v1/yardstick`. */
export function bandsOf(body: unknown): { value: string; text: string }[] | undefined {
  if (!isObj(body) || !Array.isArray(body["bands"])) return undefined;
  const bands = (body["bands"] as unknown[]).filter((b): b is Obj => isObj(b) && str(b["label"]));
  return bands.map((b) => ({ value: b["label"] as string, text: capital(b["label"] as string) }));
}

/** The case's items a person may add, from `GET …/working-set/members`: each node's id, name and kind. */
export function itemsOf(body: unknown): { id: string; name: string; type: string }[] | undefined {
  if (!isObj(body) || !Array.isArray(body["nodes"])) return undefined;
  return (body["nodes"] as unknown[])
    .filter((n): n is Obj => isObj(n) && str(n["id"]) && str(n["type"]))
    .map((n) => {
      const props = isObj(n["properties"]) ? n["properties"] : {};
      const name = ["name", "label", "title"].map((k) => props[k]).find(str);
      return { id: n["id"] as string, name: name ?? `An unnamed ${String(n["type"]).toLowerCase()}`, type: n["type"] as string };
    });
}

/** The rights `GET /v1/me/rights` lists; `undefined` when it is not the route's body. */
export function rightsOf(body: unknown): string[] | undefined {
  if (!isObj(body) || !Array.isArray(body["rights"])) return undefined;
  return (body["rights"] as unknown[]).every(str) ? (body["rights"] as string[]) : undefined;
}

/** The right a 403 names (`right_required`), if it names one. */
export function rightRequired(body: unknown): string | undefined {
  const detail = isObj(body) ? body["detail"] : undefined;
  return isObj(detail) && detail["error"] === "right_required" && str(detail["right"]) ? detail["right"] : undefined;
}

/** The route's own refusal, `{error, detail}`, if it is one. */
export function routeSentence(body: unknown): { error: string; detail: string } | undefined {
  return isObj(body) && str(body["error"]) && str(body["detail"]) && body["detail"] !== "" ? { error: body["error"], detail: body["detail"] } : undefined;
}
