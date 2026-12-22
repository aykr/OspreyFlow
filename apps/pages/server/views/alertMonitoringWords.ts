/**
 * The alert monitoring page's words, and the view it is drawn from (slice GR3a; ADR-152 decisions 8 and 10; FUNCTIONS row
 * `reports-figures`; scenario AM). Plain words, British English.
 *
 * **Everything on the page is what the Conduit's report route sent for this reader, and nothing else.** `readReport` and
 * `readLimit` check the route's answer is the shape the figures have and return `undefined` for anything else, so that a body that
 * is not the figures is never drawn in part (rule 2). `monitoringView` only adds up rows the route sent (a week's total is its
 * rows' sum, as the React board adds them) and says them in words; it computes no total of its own, no share of anything the
 * route did not count, and nothing that depends on who is asking: that is the Conduit's, which counts as the reader (rule 3,
 * `services/api/reports.py`).
 *
 * **The chart is plain SVG with classes** (`spec/02` section 2.0f, the owner's ruling of 24 November 2026). `chartOf` gives each
 * bar its row, its geometry and its words: the largest figure is `WIDEST` wide and the others are in proportion. A class cannot say
 * how long a bar is and a `style` attribute is refused (decision 8), so the length is the `width` attribute of the bar's `rect`.
 *
 * The few helpers below are written once more than `packages/glass-shared` has them, because the server's `NodeNext` build cannot
 * import the shared package's extension-less source (see `studioWords.ts`); `test/server/alertMonitoringShared.test.ts` runs each
 * on the same inputs as the shared one, so a copy that drifts is red.
 */

import { LIST_PAGE_SIZE, pageHref, pagerOf } from "./listPages.js";
import type { Pager } from "./listPages.js";
import type { PlaceTree } from "./rulesAndAlertsNav.js";

export const PERIODS = [4, 12, 26, 52] as const;
export const DEFAULT_PERIOD = 12;

/** The widest a bar is drawn, in the chart's own units: the largest figure is this wide and the rest are in proportion. */
export const WIDEST = 240;
const VIEW_WIDTH = 520;
const LABEL_RIGHT = 220;
const BAR_LEFT = 230;
const ROW_HEIGHT = 28;
const BAR_HEIGHT = 18;
const TEXT_DROP = 13;

// -------------------------------------------------------------------------------------------------- the shared package's, again

const NUMBER = new Intl.NumberFormat("en-GB");
const DAY = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });

/** `packages/glass-shared/src/reports/packText.ts`'s `formatNumber`. */
export function formatNumber(n: number): string {
  return NUMBER.format(n);
}

/** `packages/glass-shared/src/reports/packText.ts`'s `plural`. */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${NUMBER.format(n)} ${n === 1 ? one : many}`;
}

/** `packages/glass-shared/src/reports/packText.ts`'s `formatDay`: "11 October 2026"; an unreadable value is shown as it came. */
export function formatDay(iso: string): string {
  const when = new Date(iso);
  return Number.isNaN(when.getTime()) ? iso : DAY.format(when);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `packages/glass-shared/src/time/utcStamp.ts`'s `utcStampOf`: "24 Oct 2026 09:05 UTC"; what was sent, unchanged, if it is not a date. */
export function utcStampOf(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  const two = (n: number): string => String(n).padStart(2, "0");
  return `${at.getUTCDate()} ${MONTHS[at.getUTCMonth()] as string} ${at.getUTCFullYear()} ${two(at.getUTCHours())}:${two(at.getUTCMinutes())} UTC`;
}

/** `packages/glass-shared/src/alerts/names.ts`'s `TYPOLOGY_LABELS`. */
const TYPOLOGY_LABELS: Record<string, string> = {
  structuring: "Structuring",
  rapid_movement: "Rapid movement",
  circular_flow: "Circular flow",
  kyc_screening: "KYC screening",
  shared_attributes: "Shared contact details",
  document_verification: "Unverified customer",
  pattern: "Drawn pattern",
  sentence: "Sentence rule",
  high_risk_jurisdiction: "High-risk jurisdiction",
  large_cash: "Large cash",
  dormant_reactivated: "Dormant account reactivated",
  velocity_rise: "Sudden rise in velocity",
};

/** `packages/glass-shared/src/alerts/names.ts`'s `typologyLabel`. */
export function typologyLabel(typology: string | null | undefined): string {
  return (typology && TYPOLOGY_LABELS[typology]) || "Alert";
}

/** `packages/glass-shared/src/alerts/closingReasons.ts`'s `CLOSING_REASONS`. */
const CLOSING_REASONS: Record<string, string> = {
  true_positive: "True match",
  false_positive: "False positive",
  duplicate: "Duplicate",
  no_further_action: "No further action",
  referred: "Referred",
};

/** `packages/glass-shared/src/alerts/closingReasons.ts`'s `closingReasonLabel`: "True match"; an unknown value as itself, never hidden. */
export function closingReasonLabel(reason: string | null | undefined): string {
  return reason ? (CLOSING_REASONS[reason] ?? reason) : "";
}

/** `reports/figureParts.tsx`'s `GROUP_NAMES`. */
const GROUP_NAMES: Record<string, string> = { hotlists: "Hotlists", monitors: "Monitors", analyst: "Raised by an analyst", drawn_items: "Drawn items" };

/** `figureParts.tsx`'s `groupName`: a rule group in words, a typology rule by its typology and never a rule's own name. */
export function groupName(label: string, typology: string): string {
  if (label === "typology") return typologyLabel(typology || "other");
  const named = GROUP_NAMES[label];
  if (named) return named;
  const words = label.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// -------------------------------------------------------------------------------------------------- the page's own words

export const ALERT_MONITORING_WORDS = {
  title: "Figures",
  /** What the person was doing, for a refusal for want of the right (REQ-044, the owner's ruling R25). */
  rightDoing: "see this case's figures",
  feedRightDoing: "download this case's figures",
  counted: "Counted for you: an alert concerning anything you cannot see is in no figure here.",
  period: "Period",
  periodLink: (weeks: number): string => `Last ${weeks} weeks`,
  back: "Back to Home",
  raised: (total: number, weeks: number): string => `${plural(total, "alert")} raised in the last ${plural(weeks, "week")}`,
  countedOn: (day: string): string => `Counted on ${day}.`,
  noAlerts: "No alerts were raised in this period.",
  noClosed: "No alerts were closed in this period.",
  // 0.7.5 batch 4: REQ-040's next steps.
  nothingNext: "See this case's alert rules",
  noClosedNext: "Work the alert queue",
  tableFollows: "The same figures are in the table below.",
  // D-204: a table of more than one page, and its chart, show one page; the line under the table says which rows.
  chartPage: "It draws the rows of the page of the table shown.",
  pagesOf: (caption: string): string => `Pages of ${caption.charAt(0).toLowerCase()}${caption.slice(1)}`,
  bars: {
    week: {
      id: "am-raised-each-week",
      heading: "Raised each week",
      caption: "Alerts raised each week",
      columns: ["Week starting", "Alerts raised"],
      title: "Bar chart: alerts raised each week",
      desc: "One bar for each week of the period; the longest bar is the week with most alerts.",
    },
    rule: {
      id: "am-raised-by-rule",
      heading: "Raised by rule",
      caption: "Alerts raised by rule",
      columns: ["Rule", "Alerts raised"],
      title: "Bar chart: alerts raised by rule",
      desc: "One bar for each rule that raised an alert in the period; the longest bar is the rule that raised most.",
    },
    outcome: {
      id: "am-closed-by-outcome",
      heading: "Closed by outcome",
      caption: "Alerts closed by outcome",
      columns: ["Outcome", "Alerts closed"],
      title: "Bar chart: alerts closed by outcome",
      desc: "One bar for each outcome an alert was closed with in the period; the longest bar is the commonest outcome.",
    },
    time: {
      id: "am-time-to-close",
      heading: "Time to close",
      caption: "Alerts closed by time taken",
      columns: ["Time taken", "Alerts closed"],
      title: "Bar chart: alerts closed by time taken",
      desc: "One bar for each length of time an alert took to close; the longest bar is the commonest.",
    },
  },
  open: {
    id: "am-open-alerts",
    heading: "Alerts",
    says: (n: number): string => `${plural(n, "alert")} open`,
    caption: "Open alerts by source and age",
    columns: ["Source", "Under a day", "1 to 7 days", "7 to 30 days", "Over 30 days"],
  },
  hotlist: { id: "am-hotlist-matches", heading: "Hotlist matches", says: (n: number): string => `${plural(n, "match", "matches")} in the period` },
  team: {
    id: "am-team-view",
    heading: "Team view",
    caption: "Team view by rule",
    columns: ["Rule", "Unassigned", "Mine", "Older than 7 days", "Closed as not of interest"],
    noneClosed: "none closed",
  },
  held: {
    id: "am-held-rows",
    heading: "Held rows",
    caption: "Held rows by what became of them",
    columns: ["What became of them", "Rows"],
    rows: ["Held", "Released", "Rejected"],
  },
  limit: {
    title: "This report is too large to draw",
    would: (n: number, what: "alerts" | "customers", cap: number): string => `This report would count ${formatNumber(n)} ${what}, past its limit of ${formatNumber(cap)}.`,
    choose: "Choose a shorter period.",
    shortest: "This is the shortest period.",
    // The customers' bound counts every verifying document the reader can see, with no date (`_customers`), so no period clears it.
    notByPeriod: "A shorter period does not change this limit.",
  },
  // GR3c: the KYC and POLE cards (React's `ReportsView.tsx` "Customers by KYC status", "POLE summary"), the download and the places.
  kyc: {
    id: "am-kyc",
    heading: "Customers by KYC status",
    says: (customers: number, verified: number, unverified: number): string => `${plural(customers, "customer")}: ${formatNumber(verified)} verified, ${formatNumber(unverified)} unverified`,
    band: (label: string): string => `${label.charAt(0).toUpperCase()}${label.slice(1)} risk`,
    caption: "Customers by risk band",
    columns: ["Risk band", "Customers"],
    title: "Bar chart: customers by risk band",
    desc: "One bar for each risk band; the longest bar is the band with most customers.",
    none: "No customer is counted for you in this case.",
  },
  pole: {
    id: "am-pole",
    heading: "POLE summary",
    caption: "Records by POLE class",
    columns: ["POLE class", "Records"],
    title: "Bar chart: records by POLE class",
    // REQ-058 (0.7.5 batch 4): "domain model", the screens' word, where React's card said "ontology".
    desc: "One bar for each POLE class, and one for the types this domain model does not know; the longest bar is the class with most records.",
    classes: { person: "Person", object: "Object", location: "Location", event: "Event", organisation: "Organisation" } as Record<string, string>,
    other: "Other (not in this domain model)",
    typesCaption: "Records by type",
    typesColumns: ["Type", "POLE class", "Records"],
    links: (n: number): string => `Links: ${formatNumber(n)}`,
    counted: (stamp: string): string => `Records before resolution, counted at ${stamp}; not for the period.`,
    none: "No records are counted for you in this case.",
  },
  download: "Download the figures (CSV)",
  // GR3d: the rule filter (React's `AlertMonitoringBoard.tsx`), opened from an alert, and the *Alerts* panel's newest (`AlertsPanel.tsx`).
  filter: { label: "Rule", every: "Every rule", show: "Show", everyRule: " (every rule)", summary: "Choose the rule and the period" },
  from: { says: "Opened from an alert", back: "← Back to the alert" },
  newest: {
    heading: "Newest",
    /** The journey (group 5): the row's own way to the graph, by the page that says what it brings first. */
    showOnGraph: "Show on the graph",
    rest: "See every alert in the queue",
    unread: "The newest alerts could not be read just now.",
    age: (days: number): string => (days < 1 ? "today" : days === 1 ? "1 day old" : `${days} days old`),
  },
  notFound: { title: "Case not found", message: "This case is not one you can open." },
  unreadable: {
    title: "The figures could not be read",
    message: "The figures could not be read just now. Nothing has changed. Try again in a few minutes.",
  },
} as const;

// -------------------------------------------------------------------------------------------------- what the route sends

/**
 * The report's tables (D-204, hand-off 043), each its own address parameter `<id>_page` and its own page, in the order the Conduit
 * sends them (`REPORT_TABLE_IDS`, `packages/schemas/domain.py`). Each row's `counts` are in the table's column order: `open` the four age
 * bands; `team` unassigned, mine, older than seven days, closed, closed as not of interest; every other table one count.
 */
export const TABLE_IDS = ["open", "week", "rule", "outcome", "time", "team", "pole", "pole_types"] as const;
export type TableId = (typeof TABLE_IDS)[number];
const WIDTHS: Record<TableId, number> = { open: 4, week: 1, rule: 1, outcome: 1, time: 1, team: 5, pole: 1, pole_types: 1 };

/** The address parameter of a table's page: `rule_page=3`. */
export const pageParam = (table: TableId): string => `${table}_page`;

export interface SentRow {
  label: string;
  typology: string;
  counts: number[];
}

/** One page of one table, as the Conduit cut it from the figures it counted as the reader (rule 3): never cut or counted here. */
export interface PagedTable {
  rows: SentRow[];
  total: number;
  page: number;
  pageSize: number;
}

/** What the report route sent, asked a page at a time (`ReportFiguresPage`), checked. */
export interface Report {
  weeks: number;
  asOf: string;
  /** The moment the route counted the figures: the newest alerts' ages are counted from it, never from the page's own clock. */
  generatedAt: string;
  /** The rule group the route chose among the reader's own (`rule=`), or `null` for every rule. */
  rule: RuleGroup | null;
  /** The reader's own rule groups, the filter's choices. */
  groups: RuleGroup[];
  /** The alerts raised in the period, of every kind, under the rule: the route's whole figure, never a page's sum. */
  total: number;
  /** The alerts still open, under the rule (whenever they were raised). */
  open: number;
  hotlists: number;
  tables: Record<TableId, PagedTable>;
  held: { held: number; released: number; rejected: number } | null;
  /** `null` where the case reads no `fibo` pack (the route sends none: ADR-126 decision 3). */
  kyc: Kyc | null;
  /** `null` where the case's packs are exactly `fibo`: the POLE card's sentences, beside its two tables. */
  pole: { links: number; countedAt: string } | null;
}

export interface Kyc {
  customers: number;
  verified: number;
  unverified: number;
  byBand: { label: string; value: number }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && Number.isInteger(value) && value >= 0;
const isText = (value: unknown): value is string => typeof value === "string";

/** A list the route always sends: an absent one is not an empty one, and is not read as one (the owner's ruling of 25 November 2026). */
function listOf<T>(value: unknown, read: (item: unknown) => T | undefined): T[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: T[] = [];
  for (const item of value) {
    const checked = read(item);
    if (checked === undefined) return undefined;
    out.push(checked);
  }
  return out;
}

// Every field of a row is required, a default included: the route serialises the whole model (`typology` is `""` where there is none, a
// count is `0`), and the generated types mark them optional only because the model gives them a default. A row with a field missing is
// not the route's row, so it is never read with a zero or an empty word put in its place.

const ruleGroup = (item: unknown): RuleGroup | undefined =>
  isRecord(item) && isText(item["label"]) && isText(item["typology"]) ? { label: item["label"], typology: item["typology"], key: groupKey(item["label"], item["typology"]) } : undefined;

/**
 * One table's page, strictly: its rows each of the table's width, no more rows than a page holds, and a page the Conduit could send (one
 * past the last is answered as the last, so a page past it is not the route's).
 */
function tableOf(item: unknown, width: number): PagedTable | undefined {
  // The page asks for 100 rows a page (`LIST_PAGE_SIZE`): an answer of another size is not the answer to what was asked.
  if (!isRecord(item) || !isCount(item["total"]) || !isCount(item["page"]) || item["page_size"] !== LIST_PAGE_SIZE || item["page"] < 1) return undefined;
  const rows = listOf(item["rows"], (row) =>
    isRecord(row) && isText(row["label"]) && isText(row["typology"]) && Array.isArray(row["counts"]) && row["counts"].length === width && row["counts"].every(isCount)
      ? { label: row["label"], typology: row["typology"], counts: row["counts"] as number[] }
      : undefined,
  );
  const [total, page, pageSize] = [item["total"], item["page"], item["page_size"]];
  if (rows === undefined || rows.length > pageSize || page > Math.max(1, Math.ceil(total / pageSize))) return undefined;
  const before = (page - 1) * pageSize;
  return before + rows.length === Math.min(total, before + pageSize) ? { rows, total, page, pageSize } : undefined;
}

/** `KycFigures`, every field required (a default included, as the route serialises the model); `undefined` when it is not one. */
function kycOf(value: unknown): Kyc | undefined {
  if (!isRecord(value) || !isCount(value["customers"]) || !isCount(value["verified"]) || !isCount(value["unverified"])) return undefined;
  const byBand = listOf(value["by_band"], (item) => (isRecord(item) && isText(item["label"]) && isCount(item["value"]) ? { label: item["label"], value: item["value"] } : undefined));
  return byBand === undefined ? undefined : { customers: value["customers"], verified: value["verified"], unverified: value["unverified"], byBand };
}

/** A card the route always sends, as `null` where the case has none: absent is not `null`, and is not read as it. */
function cardOf<T>(body: Record<string, unknown>, key: string, read: (value: unknown) => T | undefined): T | null | undefined {
  if (!(key in body)) return undefined;
  return body[key] === null ? null : read(body[key]);
}

/**
 * The route's page of the figures (`ReportFiguresPage`), or `undefined` when the body is anything but it: a partial figure is never made
 * from what could be read, and a field the route always sends but this body lacks is "could not be read", never a zero (the owner's ruling
 * of 25 November 2026, from the finding that `{"alerts_total": 3, "monitoring": {}}` was drawn as "0 alerts raised"). Required:
 * `period_weeks`, `as_of`, `generated_at`, `alerts_total` (read, never drawn: it counts typology alerts alone), `rule` (a group or `null`),
 * `groups`, `raised`, `open`, `hotlist_matches`, every table once and
 * nothing else, `held`, `kyc` and `pole` (each an object, or `null` where the route sends none).
 */
export function readReport(body: unknown): Report | undefined {
  if (!isRecord(body) || !isCount(body["alerts_total"]) || !isCount(body["raised"]) || !isCount(body["open"]) || !isCount(body["hotlist_matches"])) return undefined;
  const period = body["period_weeks"];
  if (!isCount(period) || period < 1 || period > 52 || !isText(body["as_of"]) || !isText(body["generated_at"])) return undefined;
  const groups = listOf(body["groups"], ruleGroup);
  const rule = body["rule"] === null ? null : ruleGroup(body["rule"]);
  if (groups === undefined || rule === undefined || !Array.isArray(body["tables"]) || body["tables"].length !== TABLE_IDS.length) return undefined;
  const tables: Partial<Record<TableId, PagedTable>> = {};
  for (const item of body["tables"] as unknown[]) {
    const id = isRecord(item) ? item["id"] : undefined;
    if (!(TABLE_IDS as readonly unknown[]).includes(id) || tables[id as TableId] !== undefined) return undefined;
    const table = tableOf(item, WIDTHS[id as TableId]);
    if (table === undefined) return undefined;
    tables[id as TableId] = table;
  }
  let held: Report["held"] = null;
  const sent = body["held"];
  if (sent === undefined) return undefined;
  if (sent !== null) {
    if (!isRecord(sent) || !isCount(sent["held"]) || !isCount(sent["released"]) || !isCount(sent["rejected"])) return undefined;
    held = { held: sent["held"], released: sent["released"], rejected: sent["rejected"] };
  }
  const kyc = cardOf(body, "kyc", kycOf);
  const pole = cardOf(body, "pole", (value) => (isRecord(value) && isCount(value["links"]) && isText(value["counted_at"]) ? { links: value["links"], countedAt: value["counted_at"] } : undefined));
  if (kyc === undefined || pole === undefined) return undefined;
  return {
    weeks: period,
    asOf: body["as_of"],
    generatedAt: body["generated_at"],
    rule,
    groups,
    total: body["raised"],
    open: body["open"],
    hotlists: body["hotlist_matches"],
    tables: tables as Record<TableId, PagedTable>,
    held,
    kyc,
    pole,
  };
}

export interface Limit {
  what: "alerts" | "customers";
  cap: number;
  wouldBe: number;
}

/** The route's 409, or `undefined` when the body is not one. */
export function readLimit(body: unknown): Limit | undefined {
  if (!isRecord(body) || body["error"] !== "limit_exceeded") return undefined;
  const kind = body["cap_kind"];
  if ((kind !== "alerts" && kind !== "customers") || !isCount(body["cap"]) || !isCount(body["would_be"])) return undefined;
  return { what: kind, cap: body["cap"], wouldBe: body["would_be"] };
}

// -------------------------------------------------------------------------------------------------- what the page draws

export interface Bar {
  label: string;
  value: string;
  width: number;
  y: number;
  labelY: number;
  valueX: number;
  textY: number;
}

export interface Chart {
  title: string;
  desc: string;
  viewBox: string;
  bars: Bar[];
}

export interface TableRow {
  head: string;
  cells: string[];
}

export interface Figure {
  id: string;
  heading: string;
  caption: string;
  columns: readonly string[];
  rows: TableRow[];
  /** The chart that comes before the table; absent for a table that is not a chart. */
  chart: Chart | null;
  /** Said instead of a chart and a table when there is nothing to count. */
  empty: string | null;
  /** A sentence under the heading (the hotlist matches). */
  says: string | null;
  /** D-204: the way between the table's pages and the line "Showing 101 to 200 of N" (`views/listPages.ts`), for a table of more than one
   *  page; `null` for a table on one page, which shows every row. */
  pager: Pager | null;
  /** More tables after the first, with no chart of their own (the POLE summary's types), each paged on its own. */
  more?: { caption: string; columns: readonly string[]; rows: TableRow[]; pager: Pager | null }[];
  /** Sentences after the tables (the POLE summary's links and the day it was counted). */
  notes?: string[];
  /** The *Alerts* panel's newest few (GR3d). */
  newest?: NewestView | undefined;
}

/** Rules and alerts' tree on a Reports page (`views/reportsNav.ts`, batch 9): drawn by the pack's side navigation; `null` for none. */
export type Place = PlaceTree | null;

export interface Period {
  weeks: number;
  text: string;
  href: string | null;
}

/** A rule group of the figures: `label` and `typology` as the route sends them, `key` as the filter's address has it. */
export interface RuleGroup {
  label: string;
  typology: string;
  key: string;
}

export interface FilterView {
  caseId: string;
  weeks: number;
  from: string | null;
  options: { value: string; text: string; selected: boolean }[];
  /** A rule is chosen, or the period was asked for: the filters panel opens by itself. */
  applied: boolean;
}

/** The newest few: the route's rows, a refusal said as nothing (React's `null`), or a read that failed. */
export type Newest = { kind: "rows"; rows: NewestRow[] } | { kind: "refused" } | { kind: "unread" };

export interface NewestRow {
  id: string;
  group: RuleGroup;
  /** "Structuring: <the alert's summary>", as the React panel words a row. */
  words: string;
  createdAt: string;
}

export interface NewestView {
  /** `href` `null`: an alert the reader cannot open, drawn as words (hold review S3). */
  rows: { href: string | null; graph: string | null; words: string; age: string }[];
  rest: string | null;
  unread: string | null;
}

export type MonitoringView =
  | { kind: "figures"; headline: string; countedOn: string | null; periods: Period[]; nothing: string | null; figures: Figure[]; download: string | null; places: Place; filter: FilterView; from: string | null }
  | { kind: "limit"; sentence: string; periods: Period[]; places: Place };

/** `/reports?case=…&weeks=…&format=csv`: the page's own address for the CSV, which it reads of the feed route as the person (GR3c). */
export const downloadHref = (caseId: string, weeks: number): string => `${periodHref(caseId, weeks)}&format=csv`;

/** The CSV's name, React's (`ReportsView.tsx`): `case-report-<weeks>-weeks.csv`. */
export const csvName = (weeks: number): string => `case-report-${weeks}-weeks.csv`;

/** The feed's CSV header, as the route writes it: a body that does not start with it is not the route's CSV. */
export const CSV_HEADER = "section,label,typology,week_start,value";

/** `/reports?case=…&weeks=…`: the case is encoded as one piece; the rule chosen and where the page was opened from are kept. */
export const periodHref = (caseId: string, weeks: number, keep: { rule?: string | null; from?: string | null } = {}): string =>
  `/reports?case=${encodeURIComponent(caseId)}&weeks=${weeks}` +
  (keep.rule ? `&rule=${encodeURIComponent(keep.rule)}` : "") +
  (keep.from ? `&from=${encodeURIComponent(keep.from)}` : "");

/** An alert's own page (slice RM1c's address, ADR-146 decision 6): the id as one encoded piece. */
export const alertHref = (alertId: string): string => `/alerts?alert=${encodeURIComponent(alertId)}`;

/** The case's whole queue (the queue page): the newest few are never the whole list said silently (rule 2). */
export const queueHref = (caseId: string): string => `/alert-queue?case=${encodeURIComponent(caseId)}`;

/** `groupKey`, React's (`figureParts.tsx`): `<label>:<typology>`. */
export const groupKey = (label: string, typology: string): string => `${label}:${typology}`;

/** The queue's kind as the figures group it (`reports.py`'s `_RULE_GROUP`; glass-shared's `alertRuleGroup`). */
const KIND_GROUP: Record<string, string> = { typology: "typology", hotlist: "hotlists", monitor: "monitors", drawn_watch: "drawn_items" };

/**
 * The newest few from the queue's own body, read through the queue page's strict reader (`views/alertQueueWords.ts`, `queueRows`) and
 * then for the fields the panel needs; `undefined` when the body is not the route's list, or a row has no id that can be a link.
 */
export function newestRowsOf(body: unknown, strict: (body: unknown) => unknown[] | undefined): NewestRow[] | undefined {
  if (strict(body) === undefined || !Array.isArray(body)) return undefined;
  const rows: NewestRow[] = [];
  for (const item of body as Record<string, Record<string, unknown>>[]) {
    const alert = item["alert"] as Record<string, unknown>;
    const id = alert["id"];
    const status = alert["status"];
    if (typeof id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id) || id.length > 200) return undefined;
    if (status !== "open" && status !== "claimed" && status !== "closing") continue;
    const kind = item["kind"] as unknown as string;
    const typology = typeof alert["typology"] === "string" ? (alert["typology"] as string) : "";
    const label = KIND_GROUP[kind] ?? kind;
    const group = { label, typology: label === "typology" ? typology : "", key: groupKey(label, label === "typology" ? typology : "") };
    const name = kind === "typology" && typology ? typologyLabel(typology) : groupName(group.label, group.typology);
    rows.push({ id, group, words: `${name}: ${item["summary"] as unknown as string}`, createdAt: alert["created_at"] as string });
  }
  // Newest first, as React's `fetchNewestAlerts`; alerts raised at the same moment keep the route's order.
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const NEWEST_FEW = 5;

function newestView(newest: Newest, chosen: RuleGroup | null, caseId: string, now: string, opens = true): NewestView {
  const words = ALERT_MONITORING_WORDS.newest;
  if (newest.kind === "refused") return { rows: [], rest: null, unread: null };
  if (newest.kind === "unread") return { rows: [], rest: null, unread: words.unread };
  const rows = newest.rows.filter((r) => chosen === null || r.group.key === chosen.key).slice(0, NEWEST_FEW);
  const age = (createdAt: string): string => words.age(Math.floor((Date.parse(now) - Date.parse(createdAt)) / 86_400_000));
  // A reader the alert pages refuse is shown the alerts as words, and no way to a queue they cannot open (hold review S3).
  return { rows: rows.map((r) => ({ href: opens ? alertHref(r.id) : null, graph: opens ? alertHref(r.id) + "&show=graph#what-matched" : null, words: r.words, age: age(r.createdAt) })), rest: opens ? queueHref(caseId) : null, unread: null };
}

/** A period asked for: one of the four, or the default. */
export function periodOf(asked: string | undefined): number {
  const weeks = Number(asked);
  return (PERIODS as readonly number[]).includes(weeks) && /^\d+$/.test(asked ?? "") ? weeks : DEFAULT_PERIOD;
}

function periodsFor(caseId: string, current: number, only: (weeks: number) => boolean, keep: { rule?: string | null; from?: string | null } = {}): Period[] {
  return PERIODS.filter(only).map((weeks) => ({ weeks, text: ALERT_MONITORING_WORDS.periodLink(weeks), href: weeks === current ? null : periodHref(caseId, weeks, keep) }));
}

/** The chart of a figure's rows: one bar for each, the largest `WIDEST` wide and the others in proportion to it. */
export function chartOf(words: { title: string; desc: string }, rows: { label: string; count: number }[], paged = false): Chart {
  const most = Math.max(1, ...rows.map((row) => row.count));
  const bars = rows.map((row, i): Bar => {
    const width = Math.round((row.count / most) * WIDEST);
    const y = 4 + i * ROW_HEIGHT;
    return { label: row.label, value: formatNumber(row.count), width, y, labelY: y + TEXT_DROP, valueX: BAR_LEFT + width + 6, textY: y + TEXT_DROP };
  });
  return {
    title: words.title,
    desc: `${words.desc} ${ALERT_MONITORING_WORDS.tableFollows}${paged ? ` ${ALERT_MONITORING_WORDS.chartPage}` : ""}`,
    viewBox: `0 0 ${VIEW_WIDTH} ${rows.length * ROW_HEIGHT + 8}`,
    bars,
  };
}

/** A table's way between pages, or `null` when it fits one page (every row is drawn, nothing to page). */
type PagerFor = (table: TableId, caption: string) => Pager | null;

function figureOf(
  words: { id: string; heading: string; caption: string; columns: readonly string[]; title: string; desc: string },
  table: PagedTable,
  label: (row: SentRow) => string,
  none: string,
  pagerFor: PagerFor,
  id: TableId,
): Figure {
  const rows = table.rows.map((row) => ({ label: label(row), count: row.counts[0] as number }));
  const pager = pagerFor(id, words.caption);
  const empty = table.total === 0 || (pager === null && rows.every((row) => row.count === 0));
  return {
    id: words.id,
    heading: words.heading,
    caption: words.caption,
    columns: words.columns,
    rows: empty ? [] : rows.map((row) => ({ head: row.label, cells: [formatNumber(row.count)] })),
    chart: empty ? null : chartOf(words, rows, pager !== null),
    empty: empty ? none : null,
    says: null,
    pager: empty ? null : pager,
  };
}

/** The KYC card as a figure: the route's three counts in words, and a chart of its bands before their table (three rows, one page). */
function kycFigure(kyc: Kyc): Figure {
  const words = ALERT_MONITORING_WORDS.kyc;
  const bands = kyc.byBand.map((b) => ({ label: words.band(b.label), count: b.value }));
  const empty = bands.every((b) => b.count === 0);
  return {
    id: words.id,
    heading: words.heading,
    caption: words.caption,
    columns: words.columns,
    rows: empty ? [] : bands.map((b) => ({ head: b.label, cells: [formatNumber(b.count)] })),
    chart: empty ? null : chartOf(words, bands),
    empty: empty ? words.none : null,
    says: words.says(kyc.customers, kyc.verified, kyc.unverified),
    pager: null,
  };
}

/** The POLE card as a figure: its classes (and *Other*) as the route's `pole` table, its types as `pole_types`, each paged on its own. */
function poleFigure(card: { links: number; countedAt: string }, classes: PagedTable, types: PagedTable, pagerFor: PagerFor): Figure {
  const words = ALERT_MONITORING_WORDS.pole;
  const className = (c: string): string => (c === "other" ? words.other : (words.classes[c] ?? c));
  const figure = figureOf(words, classes, (row) => className(row.label), words.none, pagerFor, "pole");
  const typeRows = types.rows.map((row): TableRow => ({ head: row.label, cells: [className(row.typology), formatNumber(row.counts[0] as number)] }));
  return {
    ...figure,
    more: figure.rows.length > 0 && types.total > 0 ? [{ caption: words.typesCaption, columns: words.typesColumns, rows: typeRows, pager: pagerFor("pole_types", words.typesCaption) }] : [],
    notes: [words.links(card.links), words.counted(utcStampOf(card.countedAt))],
  };
}

/** The report as a page: sections in the React board's order, each table the page of rows the route sent. */
export interface Extras {
  download: boolean;
  places: Place;
  /** The alert the page was opened from, a plain name already checked. */
  from?: string | null;
  newest?: Newest;
  /** Whether the reader can open an alert and the queue (the Rules and alerts gate: `navSections.ts` `pageOpens`); `false` draws the newest
   * alerts as words and no way to the queue (hold review S3). Left out: as before, links. */
  opensAlerts?: boolean;
}

/**
 * A table's page link (D-204): the page's own address, its period, rule and origin, every other table's page kept, and this table's set
 * (left out on its first page), so each table pages on its own with no script.
 */
export function tablePageHref(caseId: string, report: Pick<Report, "weeks" | "rule" | "tables">, from: string | null, table: TableId, n: number): string {
  const kept: [string, string][] = [
    ["case", caseId],
    ["weeks", String(report.weeks)],
  ];
  if (report.rule !== null) kept.push(["rule", report.rule.key]);
  if (from) kept.push(["from", from]);
  for (const other of TABLE_IDS) if (other !== table && report.tables[other].page > 1) kept.push([pageParam(other), String(report.tables[other].page)]);
  return pageHref("/reports", kept, n, pageParam(table));
}

export function monitoringView(report: Report, caseId: string, extras: Extras = { download: false, places: null }): MonitoringView {
  const words = ALERT_MONITORING_WORDS;
  // The filter chose among the reader's own rows in the Conduit (`rule`), and decided nothing about access (rule 3).
  const chosen = report.rule;
  const from = extras.from ?? null;
  const every = chosen === null ? "" : words.filter.everyRule;
  const t = report.tables;
  const headline = words.raised(report.total, report.weeks);
  const countedOn = !Number.isNaN(new Date(report.asOf).getTime()) ? words.countedOn(formatDay(report.asOf)) : null;
  const keep = { rule: chosen?.key ?? null, from };
  const periods = periodsFor(caseId, report.weeks, () => true, keep);
  const filter: FilterView = {
    caseId,
    weeks: report.weeks,
    from,
    applied: chosen !== null || from !== null,
    options: [
      { value: "", text: words.filter.every, selected: chosen === null },
      ...report.groups.map((g) => ({ value: g.key, text: groupName(g.label, g.typology), selected: g.key === chosen?.key })),
    ],
  };
  const pagerFor: PagerFor = (table, caption) => {
    const shown = t[table];
    if (shown.total <= shown.pageSize) return null;
    return pagerOf({ items: shown.rows, ...shown }, shown.rows.length, (n) => tablePageHref(caseId, report, from, table, n), words.pagesOf(caption)) ?? null;
  };
  // The period bounds what was RAISED in it and nothing else: the route counts a closure by when it was decided and the team view over
  // every alert the reader may see (`services/api/reports.py` `_monitoring_figures`, `_panel_figures`), and sends the held rows to
  // Editors whatever the period holds. With nothing raised, the two sections of what was raised are said once in words and every other
  // figure the route sent is still drawn (a round-4 finding: a page that said only this hid figures the route had sent).
  const nothing = report.total === 0 ? words.noAlerts : null;
  const outcome = (row: SentRow): string => closingReasonLabel(row.label === "closed" ? null : row.label) || "Closed, no outcome";
  const time = (row: SentRow): string => row.label.charAt(0).toUpperCase() + row.label.slice(1);

  // The open alerts, as the board's *Alerts* panel draws them: the count in words and a table of source by age, a row a source, as the
  // route counted them over every alert the reader may see (`_panel_figures`); with none open, the count alone, as the board does.
  const openRows = t.open.rows.map((c): TableRow => ({ head: groupName(c.label, c.typology), cells: c.counts.map((n) => formatNumber(n)) }));

  const figures: Figure[] = [
    {
      id: words.open.id,
      heading: words.open.heading,
      caption: words.open.caption,
      columns: words.open.columns,
      rows: openRows,
      chart: null,
      empty: null,
      says: words.open.says(report.open),
      pager: pagerFor("open", words.open.caption),
      // GR3d: the newest few of the group, from the queue's own rows, and always the way to the rest.
      newest: extras.newest === undefined ? undefined : newestView(extras.newest, chosen, caseId, report.generatedAt, extras.opensAlerts !== false),
    },
    ...(nothing === null
      ? [
          figureOf(words.bars.week, t.week, (row) => formatDay(row.label), words.noAlerts, pagerFor, "week"),
          figureOf(words.bars.rule, t.rule, (row) => groupName(row.label, row.typology), words.noAlerts, pagerFor, "rule"),
        ]
      : []),
    // Closures and the time to close carry no rule group the board could filter by: drawn whole, and said to be, under a rule.
    { ...figureOf(words.bars.outcome, t.outcome, outcome, words.noClosed, pagerFor, "outcome"), heading: `${words.bars.outcome.heading}${every}` },
    { ...figureOf(words.bars.time, t.time, time, words.noClosed, pagerFor, "time"), heading: `${words.bars.time.heading}${every}` },
    // The hotlist matches are the hotlists' group's: drawn for every rule or for the hotlists, as the board does.
    ...(chosen === null || chosen.label === "hotlists"
      ? [{ id: words.hotlist.id, heading: words.hotlist.heading, caption: "", columns: [], rows: [], chart: null, empty: null, says: words.hotlist.says(report.hotlists), pager: null }]
      : []),
  ];
  if (t.team.total > 0) {
    const team = t.team.rows.map((r): TableRow => {
      const [unassigned, mine, older, closed, notOfInterest] = r.counts as [number, number, number, number, number];
      return {
        head: groupName(r.label, r.typology),
        cells: [formatNumber(unassigned), formatNumber(mine), formatNumber(older), closed === 0 ? words.team.noneClosed : `${Math.round((notOfInterest / closed) * 100)}% of ${formatNumber(closed)}`],
      };
    });
    figures.push({ id: words.team.id, heading: words.team.heading, caption: words.team.caption, columns: words.team.columns, rows: team, chart: null, empty: null, says: null, pager: pagerFor("team", words.team.caption) });
  }
  // The cards, as the React view orders them (KYC, POLE, then the held rows), each only when the route sent it.
  if (report.kyc !== null) figures.push(kycFigure(report.kyc));
  if (report.pole !== null) figures.push(poleFigure(report.pole, t.pole, t.pole_types, pagerFor));
  // Only when the route sent them: for a Viewer it sends none, and nothing here says there are any.
  if (report.held !== null) {
    const h = report.held;
    figures.push({
      id: words.held.id,
      heading: words.held.heading,
      caption: words.held.caption,
      columns: words.held.columns,
      rows: [h.held, h.released, h.rejected].map((n, i): TableRow => ({ head: words.held.rows[i] as string, cells: [formatNumber(n)] })),
      chart: null,
      empty: null,
      says: null,
      pager: null,
    });
  }
  return { kind: "figures", headline, countedOn, periods, nothing, figures, download: extras.download ? downloadHref(caseId, report.weeks) : null, places: extras.places, filter, from };
}

/**
 * A report past its bound, in words: the numbers are the route's. The alerts' bound moves with the period, so its way out is a link to each
 * shorter period; the customers' bound does not (it counts every verifying document the reader can see, with no date), so for it the page
 * offers no link that would answer the same and says so.
 */
export function limitView(limit: Limit, caseId: string, current: number, places: Place = null): MonitoringView {
  const words = ALERT_MONITORING_WORDS.limit;
  const sentence = words.would(limit.wouldBe, limit.what, limit.cap);
  if (limit.what === "customers") return { kind: "limit", sentence: `${sentence} ${words.notByPeriod}`, periods: [], places };
  const periods = periodsFor(caseId, current, (weeks) => weeks < current);
  return { kind: "limit", sentence: `${sentence} ${periods.length > 0 ? words.choose : words.shortest}`, periods, places };
}
