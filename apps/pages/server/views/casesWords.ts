/**
 * The cases page's words and the views it is drawn from (slices GR1a and GR1e; New case, slice GR1b; ADR-152 decisions 5, 6 and 12;
 * FUNCTIONS row `cases-and-views`; scenario CS). Nothing here is a call or an access rule: a word, a function from what the Conduit
 * answered to what the template draws, or, for New case, from what the form posted to the body the Conduit is sent.
 *
 * What the page says of a level, a domain pack, an untitled case and a moment is the shared package's (`packages/glass-shared`): the
 * Help page's level names, the Studio's pack labels, the case picker's untitled name and its way of writing a moment, imported and never
 * written again here. `apps/pages/scripts/build.mjs` bundles this file with the package, as it does `helpWords.ts`.
 *
 * **The strict reader.** A body is read field by field against the route's model: `InvestigationListing` (`services/api/app.py`),
 * `Investigation` (`services/api/investigations.py`), `CaseBrief`, `BriefRequirement` and `BriefAttachment`
 * (`services/api/case_brief.py`) and `HistoryStepSummary` (`services/api/history.py`, GR1e). Every field the route sends (`REQUIRED`) must be there, of its type; a body missing one, or with one of
 * another shape, is not a view (`undefined`), said as "could not be read", never as a zero, an empty list or an empty brief (rule 2).
 * **The field census.** `CENSUS` names, for each model, the fields the page draws and the fields it leaves out; Scenario CS's "Left out,
 * by field name" sentence names the same, and `tests/glass_trees/test_govuk_cases_scenario.py` holds both to the models' own fields.
 *
 * The views keep every case, every requirement and every step the Conduit sent, in the order it sent them: nothing here removes, cuts, sorts or
 * counts (decision 5; rule 3 stays with the Conduit and its adapters, and the brief's route already leaves out an attachment the reader
 * may not read). Plain words, British English.
 *
 * **New case** (the owner's rulings of 26 November 2026): `GET /v1/datasets` is read as strictly (`datasetsOf`, `NEW_CASE_CENSUS`), every
 * dataset sent is offered, in the order sent, and what a new case sends (`createCaseBody`) is `CREATE_FIELDS`, built one at a time
 * from the form: nothing else of the post goes on, its anti-forgery token least of all.
 */
import { DOMAIN_PACKS, LEVEL_WORDS, POLE_LABEL, UNTITLED_CASE, caseLabel, datasetChoiceLabel, domainLabels, rightName, utcStampOf, withParts } from "@ospreyflow/glass-shared";
import type { DomainPack } from "@ospreyflow/glass-shared";

/** The case picker's way of writing a moment, for the saved views' words too (`caseViewsWords.ts`, slice GR1d): this file is the one
 * the build bundles with the shared package, so the views' words reach it through here and are not bundled again. */
export { utcStampOf };

/** R97 (FS5): the create's limits for the optional purpose and questions, the route's own (`case_purpose.py`): each is refused by name there, never
 * cut, so the form only says them. */
export const PURPOSE_MAX_CHARS = 2000;
export const QUESTIONS_MAX = 20;
/** The codes of the create's refusals of the purpose and the questions (`CasePurposeError`s): said in the page's words, never the route's. */
export const PURPOSE_REFUSALS = ["invalid_purpose_text", "too_many_questions", "case_purpose_refused"] as const;

export const CASES_WORDS = {
  listTitle: "Your cases",
  // Hand-off 051 (the owner on p11; v9's Your cases): one line, naming the reader's unit by its display name (D-208), or "your unit"
  // where it cannot be read.
  lede: "Every case on your unit's datasets. Every analyst in the unit can work them.",
  ledeOf: (unit: string | null): string =>
    `Every case on ${unit === null || unit.trim() === "" ? "your unit" : unit}'s datasets. Every analyst in the unit can work them.`,
  // R121: for a reader whose cases open on their reports.
  ledeReports: "The cases you hold a level on. Open a case to read its reports: its name opens them.",
  // Beside each case's name (R54): its own page, with its brief, history, saved views and settings. Its case is said to a screen reader.
  aboutLink: "About this case",
  // REQ-064 (slice C3): beside the name of the case the person last opened.
  lastOpened: "You last opened this case",
  caption: "Your cases",
  // 0.7.6 item 7.1 (D-195; v9's Your cases): three columns. About this case (R54) sits beside the case's name, in its cell; the name
  // opens its graph. Your level, Domains and Made are left out (spec/08's CS "Left out"; each is on the case's own pages).
  columns: ["Case", "Reads dataset", "Author"],
  // Group 2 (0.7.5; the prototype's Your cases): two tabs over the list, and the Author column. The list sends the reader's own level on
  // each case and no name for anyone else, so the Author is said as the reader ("You") or as another analyst: never a name the route
  // does not send.
  tabsLabel: "Which cases",
  // The search's two tabs (group 2; the prototype's Search results), seen from the cases page: the case last opened is where "In this case" goes.
  searchTabsLabel: "Where to search",
  searchTabHere: "In this case",
  searchTabAcross: "Everything you can open",
  tabAll: (n: number): string => `All you can open (${n})`,
  tabMine: (n: number): string => `You're the Author (${n})`,
  authorYou: "You",
  authorOther: "Another analyst",
  noneAuthored: "You are not the Author of any case you can open.",
  /** D-202: the name of the way between the list's pages (the pagination's landmark). */
  pagesLabel: "Pages of your cases",
  closed: "You closed this case's tab",
  noCases: "You have no cases to show.",
  /** The context bar's search of your cases (0.7.5 group 4, the owner's ruling (a)): what the Conduit's filter kept, and the way back. */
  searched: (kept: number, words: string): string =>
    kept === 0 ? `None of your cases has “${words}” in its name.` : `${kept} ${kept === 1 ? "case has" : "cases have"} “${words}” in ${kept === 1 ? "its" : "their"} name.`,
  showAll: "Show all your cases",
  // An empty list is said as none shown, never as "none": the route sends no dataset to a reader holding no right (ADR-099
  // Amendment 11, `services/api/datasets.py`), so the page cannot tell a case that reads none from one whose datasets are withheld.
  noDatasets: "None shown",
  about: "About this case",
  level: "Your level",
  domains: "Domains",
  datasets: "Datasets",
  made: "Made",
  brief: "Brief",
  priority: "Priority information requirement",
  noPriority: "No priority information requirement is set.",
  requirements: "Information requirements",
  noRequirements: "No information requirements yet.",
  noBrief: "This case has no brief yet.",
  open: "Open",
  answered: "Answered",
  answeredOn: (when: string): string => `Answered on ${when}`,
  attached: "Attached to it",
  contentsTitle: "Contents",
  // The case page's parts, in order: each an address on the page (its heading's id) and the words of its link.
  // The page is titled About this case (R54), so the section of its facts is named for what it holds.
  facts: "Case details",
  contents: [
    { href: "#about", text: "Case details" },
    { href: "#parts", text: "What you can do in this case" },
    { href: "#brief", text: "Brief" },
    { href: "#history", text: "History" },
  ],
  history: "History",
  historyLede: "This page only shows the steps. It restores none.",
  historyCaption: "Changes to this case, in the order the case records them",
  historyColumns: ["Step", "When", "Restore"],
  canRestore: "Can be restored",
  cannotRestore: "Cannot be restored",
  noHistory: "Nothing has changed in this case yet.",
  kinds: { trend: "A saved trend", pattern: "A saved pattern", assessment: "An assessment", view: "A canvas view" },
  unreadableList: "Your cases could not be read just now. Nothing is shown, and nothing has changed. Try again in a few minutes.",
  unreadableCase: "This case could not be read just now. Nothing is shown, and nothing has changed. Try again in a few minutes.",
  // The case's drawing boards (slice GG4a; scenario BD): a link to the boards page, which reads the boards' own route.
  boards: "Sketches in this case",
  // The case's timeline (slice GG3c; scenario TL): a link to the timeline page, which reads the case's own counts.
  timeline: "The case's timeline",
  // The case's settings and access (slice GR1f1): a link with the case's facts, after its boards.
  settings: "Settings and access",
  // Changing the brief (slice GR1g1): a link under the brief, for the case's Author, to the brief's own page in the case's query.
  changeBrief: "Change the brief",
  // The case's assessment (slice AE1; scenario AS): a link to the assessment page, which reads the assessment's own routes.
  assessment: "The case's assessment",
  // The case's Explore figures and Find connections (slice GG4g; scenario EX): a link to each page.
  explore: "Explore the case's data",
  connections: "Find connections",
  toCases: "Back to your cases",
  back: "Back to Home",
  // New case (slice GR1b). The two refusals, "You cannot make cases", the banner and the data question's two choices are the owner's
  // ruled words (26 November 2026) and `spec/02`'s.
  newCase: "New case",
  // izi 018 (p12): the analyst's own explainer, by its own heading and its own section (`explainerWords.ts`), no new help text.
  howItWorks: "How this works",
  howLink: "How cases and data work",
  howHref: "/how-this-works#analyst",
  rightsUnread: "Whether you can make cases could not be read just now, so New case is not offered.",
  // The review's M1 (R54): About this case reads the case's brief and its history (S1-P: `work_brief` and `work_graph`); it is offered only
  // to a holder of both, and a reader without them is told which rights, by the names Admin gives them (`rightName`; REQ-044). Said in the
  // list and in the case bar alike.
  aboutNeedsRight: `About this case needs the rights “${rightName("work_brief")}” and “${rightName("work_graph")}”, which your account does not hold together. Ask an administrator to give them to you.`,
  aboutUnread: "Whether you may read About this case could not be read just now, so it is not offered.",
  cannot: "You cannot make cases",
  caseName: "Case name",
  caseNameHint: `Left empty, the case is called ${UNTITLED_CASE}.`,
  // R86 (the owner's ruling, 5 December 2026): a new case reads one existing dataset of the person's unit, and never makes one: new
  // datasets come only through Load data.
  // 0.7.6 item 7.2: v8's New case words.
  dataQuestion: "Which dataset is this case about?",
  datasetHint: "The datasets of your unit. To use other data, ask a data engineer to load it. The case reads this dataset only; its Author can change it later.",
  unitOf: (unit: string): string => `Unit: ${unit}`,
  noDatasetToRead: "Your unit has no dataset yet. A data engineer loads data in Load data; then you can start a case on it.",
  domainsLegend: "Domain models",
  // Said when the form is drawn with no box ticked, and true whatever is ticked afterwards: there is no script to take it away.
  noneTicked: `With no box ticked: ${POLE_LABEL}`,
  createButton: "Create case",
  errorTitle: "There is a problem",
  errorPrefix: "Error:",
  chooseDataset: "Choose the dataset this case reads",
  datasetRefused: "That dataset cannot be used for a new case",
  // 0.7.5 group 2 (R97; the prototype's New case): an optional purpose and questions, written with the case.
  purposeHeading: "Purpose (optional)",
  purposeLede: "You can add or change these later in Case settings. Dossiers can say which question they address.",
  purposeLabel: "What is this case for?",
  purposeHint: `At most ${PURPOSE_MAX_CHARS.toLocaleString("en-GB")} characters.`,
  questionsLabel: "Questions this case should answer",
  questionsHint: `One per box, up to ${QUESTIONS_MAX}. A person marks each one answered, never a model.`,
  questionBox: (n: number): string => `Question ${n}`,
  addQuestion: "Add another question",
  questionsFull: `A case can have at most ${QUESTIONS_MAX} questions.`,
  purposeRefused: `The purpose and each question must be at most ${PURPOSE_MAX_CHARS.toLocaleString("en-GB")} characters, and a case holds at most ${QUESTIONS_MAX} questions.`,
  formUnreadable: "The new case form could not be read just now. Nothing has changed. Try again in a few minutes.",
  notMadeTitle: "The case was not made",
  // The owner's ruling: a lost or failed answer says nothing was made. The list of cases is linked under it.
  notMade: "The case could not be made just now. Nothing was made. Try again in a few minutes.",
  bannerTitle: "Success",
  caseMade: "Case made.",
} as const;

/** The address of the New case form, and where it posts (one page is one row in a tree: `pages.ts`). */
export const NEW_CASE_HREF = "/cases?new=1";
/** Start a drawing (0.7.5 group 7; the prototype's New case, Start a drawing): the same page family, one query key more. */
export const NEW_DRAWING_HREF = "/cases?new=1&drawing=1";
/** The right that offers *New case*: `Right.CREATE_CASE`, which the create's route asks for. */
export const CREATE_CASE = "create_case";
/** The code of the create's one dataset refusal, which carries no detail (`_dataset_refused_handler`). */
export const DATASET_REFUSED = "dataset_refused";
/** The fields of `CreateInvestigationInput` the page sends: `createCaseBody` sends no other. */
export const CREATE_FIELDS = ["name", "dataset_ids", "domains", "purpose", "questions"] as const;

/** `Dataset` as the new case form reads it: the fields it draws (the id as a radio's value only) and those it leaves out. */
export const NEW_CASE_CENSUS = {
  Dataset: { drawn: ["id", "name", "kind", "members", "owning_unit"], left: ["created_at", "created_by", "egress", "layer_of", "highest_marking", "promotion_policy"] },
} as const;

/** Each model the page reads: the fields it draws and the fields it leaves out (Scenario CS names the same). */
export const CENSUS = {
  // 0.7.6 item 7.1 (D-195): Your cases draws v9's three columns, so a listing's domains and when it was made are left out (spec/08 CS).
  InvestigationListing: { drawn: ["id", "name", "level", "created_by_name", "tab_hidden", "datasets"], left: ["created_by", "dataset_ids", "domains", "created_at"] },
  Investigation: { drawn: ["name", "created_at", "domains"], left: ["id", "created_by", "owning_unit", "domains_chosen"] },
  CaseBrief: { drawn: ["priority", "requirements"], left: [] },
  BriefRequirement: { drawn: ["text", "status", "answered_at", "attachments"], left: ["id"] },
  BriefAttachment: { drawn: ["kind"], left: ["id", "title"] },
  HistoryStepSummary: { drawn: ["label", "created_at", "restorable"], left: ["id"] },
} as const;

/** A field of a model that is never on the wire (`exclude=True`): the reader does not ask for it. */
export const NOT_SENT: readonly string[] = ["domains_chosen"];

type Model = keyof typeof CENSUS;

/** Every field each model sends: the strict reader asks for each one. */
export const REQUIRED = Object.fromEntries(
  Object.entries(CENSUS).map(([model, { drawn, left }]) => [model, [...drawn, ...left].filter((field) => !NOT_SENT.includes(field))]),
) as Record<Model, string[]>;

// The values each closed field may take: the models' own (`AccessLevel`, `DomainPack`, `RequirementStatus`, `AttachmentKind`), which
// `tests/glass_trees/test_govuk_cases_scenario.py` holds these lists to, so a value added to a model fails that test, not a reader's page.
export const LEVELS = ["viewer", "editor", "author"] as const;
export const PACKS: readonly string[] = ["fibo", "niem", "stix"];
export const STATUSES = ["open", "answered"] as const;
export const KINDS = ["trend", "pattern", "assessment", "view"] as const;
// The labels `GET /history` can send: `history_labels.py`'s fixed labels and `Changed`, which the route sends for any stored label that is
// not one of them. The page draws a label as sent and never in words of its own; a label outside this list is a body it does not draw
// from (could not be read). The scenario test holds this list to that file.
export const HISTORY_LABELS: readonly string[] = ["Seeded", "Expanded", "Showed links among the view", "Removed", "Ran a starter question", "Showed two who share contacts", "Opened from an alert", "Showed an ownership structure", "Opened an alert", "Edited the brief", "Edited the purpose or questions", "Changed"];
export const DATASET_KINDS = ["source", "composite", "analyst_layer", "drawn"] as const;

type Level = (typeof LEVELS)[number];
type Kind = (typeof KINDS)[number];

export interface CaseRow {
  href: string;
  name: string;
  closed: boolean;
  level: string;
  /** Whether the reader holds the Author level on this case (the list sends the reader's own level, never another person's). */
  isAuthor: boolean;
  /** The Author's display name, where the directory has one (never an account id). */
  authorName: string | undefined;
  domains: string;
  datasets: string[];
  made: string;
}

export type ListView = { kind: "empty" } | { kind: "table"; rows: CaseRow[] };

export interface RequirementRow {
  /** Its id, for the brief's forms alone (slice GR1g1): a hidden field's value or an address's, never words. */
  id: string;
  /** Its status as sent, for the brief's status form (slice GR1g1). */
  answeredNow: boolean;
  text: string;
  status: string;
  answered: string | undefined;
  attachments: string[];
}

export type BriefView = { kind: "none" } | { kind: "brief"; priority: string | undefined; requirements: RequirementRow[] };

export interface StepRow {
  label: string;
  when: string;
  restore: string;
}

export type HistoryView = { kind: "none" } | { kind: "steps"; rows: StepRow[] };

export interface CaseView {
  kind: "case";
  name: string;
  level: string;
  domains: string;
  datasets: string[];
  made: string;
  brief: BriefView;
  history: HistoryView;
  /** The address of the case's drawing boards. */
  boards: string;
  /** The address of the case's timeline (slice GG3c). */
  timeline: string;
  /** The address of the case's settings and access (slice GR1f1). */
  settings: string;
  /** The address of the case's assessment (slice AE1). */
  assessment: string;
  /** The address of the brief's own page, for the case's Author (slice GR1g1); none for anyone else. */
  changeBrief: string | undefined;
  /** The addresses of the case's Explore figures and Find connections (slice GG4g). */
  explore: string;
  connections: string;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isTexts = (value: unknown): value is string[] => Array.isArray(value) && (value as unknown[]).every(isText);
const isPacks = (value: unknown): value is DomainPack[] => isTexts(value) && value.every((pack) => PACKS.includes(pack));
const isLevel = (value: unknown): value is Level => LEVELS.some((level) => level === value);
const isLabel = (value: unknown): value is string => HISTORY_LABELS.some((label) => label === value);
/** A moment the page can write: a time `utcStampOf` would draw as given is a body the page does not draw from. */
const isTime = (value: unknown): value is string => isText(value) && !Number.isNaN(new Date(value).getTime());

// No separate presence check: each field is checked for its type below, and `undefined` is no field's type (`answered_at` is a time or
// `null`), so a missing field is refused by the same check as a wrong one. A presence check beside it was planted out and nothing went
// red: it could not fail on its own, so it is not here (rule 15). `test/govuk/cases.test.ts` CS10 removes each field of `REQUIRED` in turn.

/** The address of a case's page: one page with the case in its query (a page's path is a plain path: `pages.ts`). */
export const caseHref = (id: string): string => `/cases?case=${encodeURIComponent(id)}`;
/** Where a case is opened (the owner's ruling R54, as in 0.7.0): its graph. The case's own page, `caseHref`, is About this case. */
export const caseGraphHref = (id: string): string => `/cases/graph?case=${encodeURIComponent(id)}`;

/** The owner's R121 (6 December 2026): a case opens on its reports for a reader who may read reports but not the graph (a Reports
 * viewer: the graph asks its part, `work_graph`, R103; S1-P). Rights that cannot be read (`null`), or any other reader: the graph, as R54
 * has it. A whole (`investigate`) is read as its parts. */
export function opensOnReports(rights: ReadonlySet<string> | null | undefined): boolean {
  if (rights === null || rights === undefined) return false;
  const held = new Set(withParts(rights));
  return !held.has("work_graph") && held.has("read_reports");
}

/** Where opening a case goes for a reader with these rights: its reports (R121), else its graph (R54). */
export const caseOpenHref = (id: string, rights: ReadonlySet<string> | null | undefined): string =>
  opensOnReports(rights) ? `/reports?case=${encodeURIComponent(id)}` : caseGraphHref(id);
/** The address of a case's drawing boards (slice GG4a): the boards page, under the cases page, in the same query form. */
export const caseBoardsHref = (id: string): string => `/cases/boards?case=${encodeURIComponent(id)}`;
/** The address of a case's timeline (slice GG3c): the timeline page, under the cases page, in the same query form. */
export const caseTimelineHref = (id: string): string => `/cases/timeline?case=${encodeURIComponent(id)}`;
/** The address of a case's settings and access (slice GR1f1): a page of the case's own row, in the query, as New case's `?new=1`. */
export const caseSettingsHref = (id: string): string => `${caseHref(id)}&settings=1`;
/** The address of a case's brief page (slice GR1g1): the case's own row, in the query, as its settings' `&settings=1`. */
export const caseBriefHref = (id: string): string => `${caseHref(id)}&brief=1`;
/** The address of a case's assessment (slice AE1): the assessment page, under the cases page, in the same query form. */
export const caseAssessmentHref = (id: string): string => `/cases/assessment?case=${encodeURIComponent(id)}`;
/** The addresses of a case's Explore figures and Find connections (slice GG4g), in the same query form. */
export const caseExploreHref = (id: string): string => `/cases/explore?case=${encodeURIComponent(id)}`;
export const caseConnectionsHref = (id: string): string => `/cases/connections?case=${encodeURIComponent(id)}`;

/** One row of `GET /v1/investigations`, read strictly; `undefined` when it is not one. */
function listingOf(row: unknown):
  | { id: string; name: string; level: Level; created_at: string; domains: DomainPack[]; tab_hidden: boolean; datasets: string[]; authorName: string | undefined }
  | undefined {
  if (!isObject(row)) return undefined;
  const { id, name, level, created_at, created_by, created_by_name, domains, tab_hidden, datasets, dataset_ids } = row;
  if (!isText(id) || !isText(name) || !isLevel(level) || !isTime(created_at) || !isText(created_by)) return undefined;
  if (!isPacks(domains) || typeof tab_hidden !== "boolean" || !isTexts(datasets) || !isTexts(dataset_ids)) return undefined;
  // The Author's display name (0.7.5 group 2): a name, or null where the directory has none; anything else is not this route's answer.
  if (created_by_name !== null && !isText(created_by_name)) return undefined;
  return { id, name, level, created_at, domains, tab_hidden, datasets, authorName: typeof created_by_name === "string" ? created_by_name : undefined };
}

/** `GET /v1/investigations` as rows, every one in the order sent; `undefined` when it is not a list of listings. The settings page
 * (`caseSettingsWords.ts`, slice GR1f1) reads the reader's level on a case through it, as the case's page does. */
export function listingsOf(body: unknown): NonNullable<ReturnType<typeof listingOf>>[] | undefined {
  if (!Array.isArray(body)) return undefined;
  const rows: NonNullable<ReturnType<typeof listingOf>>[] = [];
  for (const row of body as unknown[]) {
    const read = listingOf(row);
    if (read === undefined) return undefined;
    rows.push(read);
  }
  return rows;
}

/** The list page's view, or `undefined` when the body is not the route's (said as a failure). */
export function listView(body: unknown, rights: ReadonlySet<string> | null = null): ListView | undefined {
  const listings = listingsOf(body);
  if (listings === undefined) return undefined;
  if (listings.length === 0) return { kind: "empty" };
  return {
    kind: "table",
    rows: listings.map((row) => ({
      href: caseOpenHref(row.id, rights),
      aboutHref: caseHref(row.id),
      name: caseLabel(row),
      closed: row.tab_hidden,
      level: LEVEL_WORDS[row.level].name,
      isAuthor: row.level === "author",
      authorName: row.authorName,
      domains: domainLabels(row.domains),
      datasets: row.datasets,
      made: utcStampOf(row.created_at),
    })),
  };
}

function attachmentOf(body: unknown): Kind | undefined {
  if (!isObject(body)) return undefined;
  const { kind, id, title } = body;
  if (!KINDS.some((known) => known === kind) || !isText(id) || !isText(title)) return undefined;
  return kind as Kind;
}

function requirementOf(body: unknown): RequirementRow | undefined {
  if (!isObject(body)) return undefined;
  const { id, text, status, answered_at, attachments } = body;
  if (!isText(id) || !isText(text) || !STATUSES.some((known) => known === status)) return undefined;
  if (!(answered_at === null || isTime(answered_at)) || !Array.isArray(attachments)) return undefined;
  const kinds: string[] = [];
  for (const attachment of attachments as unknown[]) {
    const kind = attachmentOf(attachment);
    if (kind === undefined) return undefined;
    kinds.push(CASES_WORDS.kinds[kind]);
  }
  return {
    id,
    answeredNow: status === "answered",
    text,
    status: status === "answered" ? CASES_WORDS.answered : CASES_WORDS.open,
    answered: answered_at === null ? undefined : CASES_WORDS.answeredOn(utcStampOf(answered_at)),
    attachments: kinds,
  };
}

/** The brief (`CaseBrief`), read strictly: the case's page's reader, and the brief page's (slice GR1g1). */
export function briefOf(body: unknown): BriefView | undefined {
  if (!isObject(body)) return undefined;
  const { priority, requirements } = body;
  if (!isText(priority) || !Array.isArray(requirements)) return undefined;
  const rows: RequirementRow[] = [];
  for (const requirement of requirements as unknown[]) {
    const read = requirementOf(requirement);
    if (read === undefined) return undefined;
    rows.push(read);
  }
  if (priority.trim() === "" && rows.length === 0) return { kind: "none" };
  return { kind: "brief", priority: priority.trim() === "" ? undefined : priority, requirements: rows };
}

/** One step of `GET /history` (`HistoryStepSummary`), read strictly. Whether it can be restored is the route's `restorable`, never the
 * page's guess from the label; a step without it is not read as the model's default. */
function stepOf(body: unknown): StepRow | undefined {
  if (!isObject(body)) return undefined;
  const { id, label, created_at, restorable } = body;
  if (!isText(id) || !isLabel(label) || !isTime(created_at) || typeof restorable !== "boolean") return undefined;
  return { label, when: utcStampOf(created_at), restore: restorable ? CASES_WORDS.canRestore : CASES_WORDS.cannotRestore };
}

/** `GET /history` as rows, every step in the order sent (the route's: `seq`, then the time); `undefined` when it is not a list of steps. */
function historyOf(body: unknown): HistoryView | undefined {
  if (!Array.isArray(body)) return undefined;
  const rows: StepRow[] = [];
  for (const step of body as unknown[]) {
    const read = stepOf(step);
    if (read === undefined) return undefined;
    rows.push(read);
  }
  return rows.length === 0 ? { kind: "none" } : { kind: "steps", rows };
}

/** `Investigation`, read strictly; `undefined` when the body is not one (the settings page reads its case through it too). */
export function investigationOf(body: unknown): { id: string; name: string; created_at: string; domains: DomainPack[] } | undefined {
  if (!isObject(body)) return undefined;
  const { id, name, created_at, created_by, owning_unit, domains } = body;
  if (!isText(id) || !isText(name) || !isTime(created_at) || !isText(created_by) || !isText(owning_unit) || !isPacks(domains)) return undefined;
  return { id, name, created_at, domains };
}

/**
 * One case's page (`caseId`, the address's), from its own read (`Investigation`), its brief (`CaseBrief`), its history
 * (`list[HistoryStepSummary]`) and the list (for the reader's level on it and the datasets it reads, which the case's own route does not
 * send); `undefined` when any is not the route's, or the list does not hold the case (it is never drawn without its level).
 */
export function caseView(caseId: string, investigation: unknown, brief: unknown, history: unknown, list: unknown): CaseView | undefined {
  const read = investigationOf(investigation);
  if (read === undefined) return undefined;
  const { name, created_at, domains } = read;
  const listings = listingsOf(list);
  const briefView = briefOf(brief);
  const historyView = historyOf(history);
  if (listings === undefined || briefView === undefined || historyView === undefined) return undefined;
  const listed = listings.find((row) => row.id === caseId);
  if (listed === undefined) return undefined;
  return {
    kind: "case",
    name: caseLabel({ name, created_at }),
    level: LEVEL_WORDS[listed.level].name,
    domains: domainLabels(domains),
    datasets: listed.datasets,
    made: utcStampOf(created_at),
    brief: briefView,
    history: historyView,
    boards: caseBoardsHref(caseId),
    timeline: caseTimelineHref(caseId),
    settings: caseSettingsHref(caseId),
    assessment: caseAssessmentHref(caseId),
    // An offer, not the control: the brief's routes ask for the right to share the case and the Author level whoever posts.
    changeBrief: listed.level === "author" ? caseBriefHref(caseId) : undefined,
    explore: caseExploreHref(caseId),
    connections: caseConnectionsHref(caseId),
  };
}

// ------------------------------------------------------------------------------------------------ New case (slice GR1b)

/** The id of the case a `201` says was made, from a body read as strictly as a case's own page reads it; `undefined` when it cannot be. */
export const madeCaseId = (body: unknown): string | undefined => investigationOf(body)?.id;

/** Whether `GET /v1/me/rights` offers *New case*; `undefined` when the body is not the route's (nothing is offered, and it is said). */
export function mayMakeCases(body: unknown): boolean | undefined {
  if (!isObject(body)) return undefined;
  const rights = body["rights"];
  return isTexts(rights) ? rights.includes(CREATE_CASE) : undefined;
}

/** Whether a 422's body is the create's one dataset refusal, as against a refusal of the body itself. */
export const isDatasetRefusal = (body: unknown): boolean => isObject(body) && body["error"] === DATASET_REFUSED;

export interface DatasetOption {
  value: string;
  label: string;
  /** The dataset's unit, said beside it (R89: every dataset shows its unit). */
  unit: string;
}

/** One row of `GET /v1/datasets`, read strictly, as a choice; `undefined` when it is not a `Dataset`. */
function datasetOptionOf(row: unknown): DatasetOption | undefined {
  if (!isObject(row)) return undefined;
  const { id, name, owning_unit, created_at, created_by, egress, kind, members, layer_of, highest_marking, promotion_policy } = row;
  if (!isText(id) || !isText(name) || !isText(owning_unit) || !isTime(created_at) || !isText(created_by) || !isText(egress)) return undefined;
  if (!DATASET_KINDS.some((known) => known === kind) || !isTexts(members) || !isText(promotion_policy)) return undefined;
  if (!(layer_of === null || isText(layer_of)) || !(highest_marking === null || isText(highest_marking))) return undefined;
  return { value: id, unit: owning_unit, label: datasetChoiceLabel({ id, name, owning_unit, kind: kind === "composite" ? "composite" : "source", members }) };
}

/** `GET /v1/datasets` as choices, every one in the order sent; `undefined` when it is not a list of datasets (never none). */
export function datasetsOf(body: unknown): DatasetOption[] | undefined {
  if (!Array.isArray(body)) return undefined;
  const options: DatasetOption[] = [];
  for (const row of body as unknown[]) {
    const read = datasetOptionOf(row);
    if (read === undefined) return undefined;
    options.push(read);
  }
  return options;
}

/** What the form holds: as typed and chosen, so that a refused form is drawn again with it. */
export interface NewCaseFields {
  name: string;
  datasetId: string;
  domains: string[];
  /** The optional purpose, as typed (R97). */
  purpose: string;
  /** The question boxes as typed, empty ones included (they keep their places when the form is drawn again). */
  questions: string[];
  /** "Add another question" was pressed: the form is drawn again with one more box, and nothing is sent to the Conduit. */
  more: boolean;
}

export const BLANK_FIELDS: NewCaseFields = { name: "", datasetId: "", domains: [], purpose: "", questions: [], more: false };

const typed = (value: unknown): string => (isText(value) ? value : "");

/** The posted form's fields; `undefined` when the dataset comes in a shape no post of the page's form sends (sent twice). */
export function newCaseFields(posted: unknown): NewCaseFields | undefined {
  if (!isObject(posted)) return undefined;
  const chosen = posted["dataset_id"];
  if (chosen !== undefined && !isText(chosen)) return undefined;
  const domains = posted["domains"];
  const asked = posted["questions"];
  return {
    purpose: typed(posted["purpose"]),
    questions: isText(asked) ? [asked] : isTexts(asked) ? asked : [],
    more: posted["add_question"] !== undefined,
    name: typed(posted["name"]),
    datasetId: typed(chosen),
    // A box ticked once arrives as a text, several as a list. What was ticked is sent as it came: the route refuses what is no pack.
    domains: isText(domains) ? [domains] : isTexts(domains) ? domains : [],
  };
}

/**
 * The body of `POST /v1/investigations`, from the form's fields: the case's name (left empty, the route's own default), the one dataset
 * chosen (`dataset_ids`; R86: never a new one), and the packs as ticked, an empty list included (a list, empty included, is a choice).
 */
export function createCaseBody(fields: NewCaseFields): Record<string, unknown> {
  // R97: the purpose and the questions are optional and sent only when written; an empty box is no question, and the route refuses an
  // empty one, so none is sent.
  const questions: string[] = [];
  for (const box of fields.questions) if (box.trim() !== "") questions.push(box.trim());
  const purpose = fields.purpose.trim();
  return {
    name: fields.name.trim() || UNTITLED_CASE,
    dataset_ids: [fields.datasetId],
    domains: fields.domains,
    ...(purpose === "" ? {} : { purpose }),
    ...(questions.length === 0 ? {} : { questions }),
  };
}

/** Whether a 422's or a 409's body is a refusal of the purpose or the questions, as against the dataset's or the body's. */
export const isPurposeRefusal = (body: unknown): boolean => isObject(body) && PURPOSE_REFUSALS.some((code) => code === body["error"]);

export interface Choice {
  htmlId: string;
  value: string;
  label: string;
  checked: boolean;
  /** Said beside a dataset's radio, as its hint: its unit. */
  hint?: string;
}

export interface NewCaseView {
  kind: "new";
  action: string;
  name: string;
  datasets: Choice[];
  packs: Choice[];
  noneTicked: boolean;
  /** No dataset chosen (said by the page, nothing sent) or the route's dataset refusal, said against the choice. */
  error: { says: string; href: string } | undefined;
  /** The purpose as typed, and the question boxes (at least two; one more after "Add another question"; at most twenty). */
  purpose: string;
  questions: { htmlId: string; label: string; value: string }[];
  /** Whether another box may be added (fewer than twenty). */
  mayAddQuestion: boolean;
  /** The route's refusal of the purpose or a question, said once in the page's words. */
  purposeError: { says: string; href: string } | undefined;
}

/** The New case form: blank, or drawn again with the person's words after no dataset was chosen (`problem` "none") or the route refused the
 * one chosen ("refused"). With no dataset to offer it has no radios and no button (the template says why). */
export function newCaseView(offered: DatasetOption[], fields: NewCaseFields, problem: "none" | "refused" | "purpose" | undefined): NewCaseView {
  // A radio's id is its place in the list, never the dataset's id: an id is on the page in a radio's value alone.
  const datasets = offered.map((option, index) => ({
    htmlId: `dataset-${index + 1}`,
    value: option.value,
    label: option.label,
    hint: CASES_WORDS.unitOf(option.unit),
    checked: option.value === fields.datasetId,
  }));
  const packs = DOMAIN_PACKS.map((pack) => ({ htmlId: `domains-${pack.name}`, value: pack.name, label: pack.label, checked: fields.domains.includes(pack.name) }));
  const says = problem === "none" ? CASES_WORDS.chooseDataset : problem === "refused" ? CASES_WORDS.datasetRefused : undefined;
  return {
    kind: "new",
    action: NEW_CASE_HREF,
    name: fields.name,
    datasets,
    packs,
    noneTicked: !packs.some((pack) => pack.checked),
    error: says === undefined ? undefined : { says, href: "#dataset-1" },
    purpose: fields.purpose,
    questions: Array.from({ length: Math.min(QUESTIONS_MAX, Math.max(2, fields.questions.length + (fields.more ? 1 : 0))) }, (_, i) => ({
      htmlId: `question-${i + 1}`,
      label: CASES_WORDS.questionBox(i + 1),
      value: fields.questions[i] ?? "",
    })),
    mayAddQuestion: Math.max(2, fields.questions.length + (fields.more ? 1 : 0)) < QUESTIONS_MAX,
    purposeError: problem === "purpose" ? { says: CASES_WORDS.purposeRefused, href: "#purpose" } : undefined,
  };
}

// ------------------------------------------------------------------------------------------------ Start a drawing (0.7.5 group 7)

/** The words of Start a drawing (R87: no drawn datasets: it makes a case on a chosen dataset, with the person as its Author, and that case's board). */
export const DRAWING_WORDS = {
  title: "Start a drawing",
  pagerNew: "New case",
  pagerLabel: "New case or drawing",
  lede: "Sketch people, places and links freely, then turn any of them into case data. A drawing always belongs to a case, so it needs a dataset.",
  label: "What are you drawing?",
  hint: "It names the case, as “Drawing: …”, and its board.",
  datasetLegend: "Which dataset is this about?",
  datasetHint: "One of your unit's datasets. The drawing's case reads this dataset only.",
  button: "Start drawing",
  titleError: "Enter what you are drawing",
  tooLong: "Say what you are drawing in fewer words",
  caseName: (title: string): string => "Drawing: " + title,
} as const;

/** A name the case's route accepts holds 200 characters at most; the prefix is part of it. */
export const DRAWING_TITLE_MAX = 180;

export interface NewDrawingFields {
  title: string;
  datasetId: string;
}
export const BLANK_DRAWING: NewDrawingFields = { title: "", datasetId: "" };

/** The posted form: its two fields and the token only; `undefined` for any other shape (nothing is sent). */
export function newDrawingFields(posted: unknown): NewDrawingFields | undefined {
  if (!isObject(posted)) return undefined;
  for (const key of Object.keys(posted)) if (key !== "_csrf" && key !== "title" && key !== "dataset_id") return undefined;
  const title = posted["title"];
  const chosen = posted["dataset_id"];
  if ((title !== undefined && !isText(title)) || (chosen !== undefined && !isText(chosen))) return undefined;
  return { title: typed(title), datasetId: typed(chosen) };
}

/** The body of `POST /v1/investigations` for a drawing: the case is called by what is drawn, reads the one dataset, and no domain pack. */
export function drawingCaseBody(fields: NewDrawingFields): Record<string, unknown> {
  return { name: DRAWING_WORDS.caseName(fields.title.trim()), dataset_ids: [fields.datasetId], domains: [] };
}

export interface NewDrawingView {
  kind: "new-drawing";
  action: string;
  title: string;
  datasets: Choice[];
  /** The problem, said against its field and in the error summary. */
  error: { field: "title" | "dataset"; says: string; href: string } | undefined;
}

export function newDrawingView(offered: DatasetOption[], fields: NewDrawingFields, problem: "title" | "none" | "refused" | "long" | undefined): NewDrawingView {
  const datasets = offered.map((option, index) => ({
    htmlId: "dataset-" + String(index + 1),
    value: option.value,
    label: option.label,
    hint: CASES_WORDS.unitOf(option.unit),
    checked: option.value === fields.datasetId,
  }));
  const error =
    problem === "title" ? { field: "title" as const, says: DRAWING_WORDS.titleError, href: "#drawing-title" }
    : problem === "long" ? { field: "title" as const, says: DRAWING_WORDS.tooLong, href: "#drawing-title" }
    : problem === "none" ? { field: "dataset" as const, says: CASES_WORDS.chooseDataset, href: "#dataset" }
    : problem === "refused" ? { field: "dataset" as const, says: CASES_WORDS.datasetRefused, href: "#dataset" }
    : undefined;
  return { kind: "new-drawing", action: NEW_DRAWING_HREF, title: fields.title, datasets, error };
}
