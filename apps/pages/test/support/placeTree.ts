/**
 * Rules and alerts' tree as a page's tab stops (0.7.5 batch 9, part T; R52): the links the tree gives a page of the place, in order, for
 * the tests that pin a page's tab order. Written out here, not taken from `server/views/rulesAndAlertsNav.ts` (rule 15);
 * `test/govuk/b9-tree.test.ts` checks the tree itself, its groups and its current leaf, on every page of the place.
 */

/** The tree's leaves in order: id, words, path, and what follows the case in the address. */
export const TREE_LEAVES: readonly (readonly [id: string, text: string, path: string, tail: string])[] = [
  ["rules-one", "One kind of item", "/rules", "&new=1"],
  ["rules-several", "Several items", "/watches", "&part=several"],
  ["hotlists", "Hotlists", "/watches", "&part=hotlists"],
  ["screening", "Screening lists", "/rules", "&part=screening"],
  ["rules-all", "All alert rules", "/rules", ""],
  ["alerts-open", "Open alerts", "/alert-queue", ""],
  ["alerts-closed", "Closed alerts", "/alert-queue", "&status=closed"],
  // FC12 (relay 14:41, Q-F2): Reports, the case's report canvas list, heads the tab row.
  ["canvas", "Reports", "/reports/canvas", ""],
  ["figures", "Figures", "/reports", ""],
  ["trends", "Trends", "/reports/trends", ""],
  ["published", "Published", "/reports/published", ""],
  ["feeds", "Data feeds", "/reports/data-feeds", ""],
];

const REPORTS = new Set(["canvas", "figures", "trends", "published", "feeds"]);

/** The Reports leaves an app serves (Dashboards left in 0.7.5: ADR-156). */
export const PAGES_REPORTS: readonly string[] = ["canvas", "figures", "trends", "published", "feeds"];

export interface TreeLink {
  text: string;
  /** The address as the browser follows it (`&`, not `&amp;`). */
  href: string;
}

/**
 * The tree's links on a page in case `caseId` whose own leaf is `current` (`null`: none; the current leaf is no link), with only the
 * Reports leaves `reports` names (every one by default: a page that reads no rights, or a reader who holds every Reports right).
 */
/** Whether a reader with `rights` can open the leaf's page (`server/navSections.json`'s checks; the frame answers review, should-fix
 * 2): an Alert rules or Alerts leaf asks the Rules and alerts gate (an opening right and the queue's read), Several items and Hotlists
 * `keep_watches` too, One kind of item `author_rules` too (0.7.6 item 8.27);a Reports leaf its page's own right. `rights` left out: every leaf, as before. */
// The canvas list asks the case reports' part since S1-P (`rulesAndAlertsNav.ts`), never the retired `investigate` (adviser 029).
const REPORT_RIGHT: Record<string, string> = { canvas: "write_case_reports", figures: "read_reports", trends: "run_analysis", published: "read_reports", feeds: "read_data_feeds", dashboards: "read_reports" };

export function opensLeaf(id: string, rights?: readonly string[]): boolean {
  if (rights === undefined) return true;
  if (REPORTS.has(id)) return rights.includes(REPORT_RIGHT[id] as string);
  const gate = (rights.includes("triage_alerts") || rights.includes("author_rules")) && rights.includes("read_alert_queue");
  // 0.7.6 item 8.27 (cowork 124b): One kind of item (writing a rule) is offered only to a reader holding author_rules.
  if (id === "rules-one") return gate && rights.includes("author_rules");
  return id === "rules-several" || id === "hotlists" ? gate && rights.includes("keep_watches") : gate;
}

/** Rules and alerts' tree's links: Alert rules, Alerts, and Reports again (hand-off 055 item 3; D-233; v9 rules.html), the case's Reports
 * pages but the report canvas list, which v9's group does not hold. `reports` is kept for the callers' shape. */
export function treeLinks(caseId: string, current: string | null, _reports?: readonly string[], rights?: readonly string[]): TreeLink[] {
  return TREE_LEAVES.filter(([id]) => id !== current && id !== "canvas" && opensLeaf(id, rights)).map(([, text, path, tail]) => ({
    text,
    href: `${path}?case=${encodeURIComponent(caseId)}${tail}`,
  }));
}

/** The same links as tab stops, `a: <words>`. */
export const treeStops = (caseId: string, current: string | null, reports?: readonly string[], rights?: readonly string[]): string[] =>
  treeLinks(caseId, current, reports, rights).map((l) => `a: ${l.text}`);

/** The tree's stops with scripts on: the menu's own Hide button (`modules/side-nav.ts`) stands first, in the menu column above the tree. */
export const treeStopsWithHide = (
  caseId: string,
  current: string | null,
  reports?: readonly string[],
  rights?: readonly string[],
  changeCase = false,
): string[] => ["button: Hide the menu", ...(changeCase ? ["a: Change case"] : []), ...treeStops(caseId, current, reports, rights)];

/** A Reports reader who holds no Rules and alerts gate (the Reports pages' worlds): their tree is Reports alone (review should-fix 2). */
export const NO_GATE: readonly string[] = ["read_alert_queue", "read_reports", "read_data_feeds", "run_analysis", "record_assessment"];

/** A case's Reports pages as their tab row (`server/views/reportsNav.ts`): Figures, then each page in `reports`, the current one said and
 * not linked (so not here). */
export function reportTabLinks(caseId: string, current: string | null, reports: readonly string[]): TreeLink[] {
  return TREE_LEAVES.filter(([id]) => REPORTS.has(id) && id !== current && (id === "figures" || reports.includes(id))).map(([, text, path, tail]) => ({
    text,
    href: `${path}?case=${encodeURIComponent(caseId)}${tail}`,
  }));
}

export const reportTabStops = (caseId: string, current: string | null, reports: readonly string[]): string[] =>
  reportTabLinks(caseId, current, reports).map((l) => `a: ${l.text}`);
