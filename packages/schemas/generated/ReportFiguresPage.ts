// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type PeriodWeeks = number;
export type AsOf = string;
export type GeneratedAt = string;
export type AlertsTotal = number;
export type Label = string;
export type Typology = string;
export type Groups = ReportRuleGroup[];
export type Raised = number;
export type Open = number;
export type HotlistMatches = number;
export type Id = "open" | "week" | "rule" | "outcome" | "time" | "team" | "pole" | "pole_types";
export type Label1 = string;
export type Typology1 = string;
export type Counts = number[];
export type Rows = ReportTableRow[];
export type Total = number;
export type Page = number;
export type PageSize = number;
export type Tables = ReportTable[];
export type Held = number;
export type Released = number;
export type Rejected = number;
export type Customers = number;
export type Verified = number;
export type Unverified = number;
export type Label2 = string;
export type Value = number;
export type ByBand = ReportCount[];
export type Links = number;
export type CountedAt = string;
export type Drawn = number;
export type Promoted = number;
export type AwaitingReview = number;
export type Withdrawn = number;

/**
 * D-204 (hand-off 043): a case's report as the Glass's page draws it, its tables each a page
 * at a time, asked for by naming `page_size` or a table's own `<id>_page`. The same figures as
 * `ReportFigures`, from the same read as the reader, under the reader's own rule filter (`rule`,
 * one of `groups`, the reader's own rule groups; `None` is every rule). `raised` (every kind,
 * in the period), `open` and `hotlist_matches` are the whole figures, never a page's sum.
 * Naming no page answers `ReportFigures` whole, as before: the feed, print and every other
 * caller are unchanged.
 */
export interface ReportFiguresPage {
  period_weeks: PeriodWeeks;
  as_of: AsOf;
  generated_at: GeneratedAt;
  alerts_total: AlertsTotal;
  rule?: ReportRuleGroup | null;
  groups?: Groups;
  raised: Raised;
  open: Open;
  hotlist_matches: HotlistMatches;
  tables?: Tables;
  held?: HeldFigures | null;
  kyc?: KycFigures | null;
  pole?: ReportPoleCard | null;
  drawing?: DrawingFigures | null;
  [k: string]: unknown;
}
/**
 * A rule group of the reader's figures (`LabelledWeekCount`'s `label` and `typology`).
 */
export interface ReportRuleGroup {
  label: Label;
  typology?: Typology;
  [k: string]: unknown;
}
/**
 * One page of one report table (D-204, hand-off 043). `total` is how many rows the whole
 * table holds **for this reader**, counted from the figures the reader's own read made (after
 * every adapter's read of what each alert cites, as the queue's page is: ADR-152 Amendment 11
 * decision 5), so a row of alerts the reader may not see is neither on a page nor counted
 * (rule 3). `page` is the page sent: one past the last answers the last (hand-off 043).
 */
export interface ReportTable {
  id: Id;
  rows?: Rows;
  total: Total;
  page: Page;
  page_size: PageSize;
  [k: string]: unknown;
}
/**
 * One row of a report table (D-204): what names it (`label`, and `typology` where a rule
 * group has one) and its figures in the table's column order. Figures only, as `ReportFigures`:
 * labels, dates and numbers, never a name, an identifier or an alert's words.
 */
export interface ReportTableRow {
  label: Label1;
  typology?: Typology1;
  counts?: Counts;
  [k: string]: unknown;
}
/**
 * The case's held rows by what became of them — for Editors and above only, as the Held rows
 * tab is (ADR-111 decision 2).
 */
export interface HeldFigures {
  held: Held;
  released: Released;
  rejected: Rejected;
  [k: string]: unknown;
}
/**
 * The case's customers — people and organisations holding a verifying document — by KYC
 * status and risk band, each assessed as the reader at the moment of reading.
 */
export interface KycFigures {
  customers: Customers;
  verified: Verified;
  unverified: Unverified;
  by_band?: ByBand;
  [k: string]: unknown;
}
/**
 * One labelled figure of a report (ADR-111): a fixed label and a count, never free text.
 */
export interface ReportCount {
  label: Label2;
  value: Value;
  [k: string]: unknown;
}
/**
 * The POLE card's sentences beside its two tables (`PoleFigures`' `links` and
 * `counted_at`).
 */
export interface ReportPoleCard {
  links: Links;
  counted_at: CountedAt;
  [k: string]: unknown;
}
/**
 * A case's drawing figures (ADR-145 Amendment 4 decision 8): items drawn on its boards,
 * promoted into the dataset, awaiting review, and withdrawn. Served once drawing boards and
 * promotions are built (L3.3, L3.4); until then `ReportFigures.drawing` is `None`.
 */
export interface DrawingFigures {
  drawn: Drawn;
  promoted: Promoted;
  awaiting_review: AwaitingReview;
  withdrawn: Withdrawn;
  [k: string]: unknown;
}
