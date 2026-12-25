/**
 * Rules and alerts as one tree (0.7.5 batch 9, part T; ruling R52; the walkthrough v0.5), drawn by the pack's side navigation
 * (`ui/sideNav.njk`) on every page of the place: **Alert rules** (one kind of item, several items, hotlists, screening lists, all alert
 * rules), then **Alerts** (open, closed), then **Reports** (Figures, Trends, Packs, Published, Data feeds). It replaces batch 4's
 * two flat lists (the place's four places, and the Reports places). "Alert rules", never plain "Rules": "load rules" and "matching rules"
 * are other things. Each leaf's address carries the case.
 *
 * **Presentation only, never a gate.** Each leaf's route asks its own right, and a refusal about the person is said in words
 * (`server/rulesRefused.ts`, `views/rightNeededWords.ts`; REQ-044, R25). A leaf is drawn when its page is served in this tree (the current
 * leaf always). The Reports leaves are drawn two ways (batch 9's reading):
 *  - on a Reports page, which reads the person's rights already (`GET /v1/me/rights`), as batch 4 drew the Reports places: Figures always,
 *    and each other leaf where its page is served and the rights hold its right; rights that cannot be read are no rights (Figures alone);
 *  - on any other page of the place, which reads no rights (batch 4's reading 3), every served Reports leaf: the page it leads to names
 *    the right a person lacks rather than failing silently.
 *
 * An Alert rules leaf may name a right too (0.7.6 item 8.27; cowork 124b): **One kind of item** (writing a rule) asks `author_rules`. The
 * tree carries it on the leaf's item, and the frame, which reads the person's rights (`places.ts`, `navSections.ts`'s `treeFor`), leaves
 * the leaf out for a reader known not to hold it; with the rights unread it stays, and the page names the right a person lacks. Still
 * never a gate: the new-rule page's own reads are refused by the Conduit whatever the menu offered.
 */

import { pageOpens } from "../navSections.js";

export const RULES_AND_ALERTS_LABEL = "Rules and alerts";

/** The tree's leaves, one id each (batch 9's brief, "the tree's leaves": both parts use these ids). */
export type LeafId =
  | "rules-one"
  | "rules-several"
  | "hotlists"
  | "screening"
  | "rules-all"
  | "alerts-open"
  | "alerts-closed"
  | "canvas"
  | "figures"
  | "trends"
  | "published"
  | "feeds";

export interface Leaf {
  id: LeafId;
  text: string;
  /** The page's path, which must be served for the leaf to be drawn. */
  path: string;
  /** What follows the case in the leaf's address (`&new=1`), or nothing. */
  tail: string;
  /** The right the leaf needs to be drawn where the person's rights are read (a Reports leaf on a Reports page; One kind of item, by the
   * frame: 0.7.6 item 8.27); `null` for one drawn for whoever can open its page. */
  right: string | null;
  /** The level on the case the leaf needs as well, for the frame (`places.ts`, `navSections.ts`'s `treeFor`): One kind of item is the
   * Author's (the draft route's `InvestigationAuthorDep`; hand-off 060). Absent for none. */
  level?: "author";
}

export interface LeafGroup {
  heading: string;
  leaves: readonly Leaf[];
}

const leaf = (id: LeafId, text: string, path: string, tail = "", right: string | null = null): Leaf => ({ id, text, path, tail, right });

/** The Reports leaves, in the final prototype's order and words (FC12; relay 14:41, Q-F2): Reports (the case's report canvas list),
 * Figures, Trends, Published and Data feeds (Dashboards left in 0.7.5: ADR-156); each with the right it needs. */
export const REPORTS_LEAVES: readonly Leaf[] = [
  // S1-P: the canvas's list asks the case reports' part (`GET …/canvas-reports`, `write_case_reports`).
  leaf("canvas", "Reports", "/reports/canvas", "", "write_case_reports"),
  leaf("figures", "Figures", "/reports"),
  leaf("trends", "Trends", "/reports/trends", "", "run_analysis"),
  leaf("published", "Published", "/reports/published", "", "read_reports"),
  leaf("feeds", "Data feeds", "/reports/data-feeds", "", "read_data_feeds"),
];

/** Hand-off 055 item 3 (D-233; v9 rules.html): the tree's third group, v9's Reports (Figures, Trends, Packs, Published, Data feeds,
 * Dashboards), each leaf linking to the case's own Reports page. Those with a page here: Packs has none, and Dashboards left in 0.7.5
 * (ADR-156). The Reports pages themselves stay Analyse networks', with their tab row (`reportsNav.ts`). */
export const TREE_REPORTS: readonly Leaf[] = REPORTS_LEAVES.filter((l) => l.id !== "canvas").map((l) =>
  // Figures is always a tab on a Reports page (which says the right a reader lacks); in the tree it carries its page's right, so the
  // frame leaves it out for a reader known not to hold Read reports (D-225), as each other Reports leaf.
  l.id === "figures" ? { ...l, right: "read_reports" } : l,
);

export const TREE: readonly LeafGroup[] = [
  {
    heading: "Alert rules",
    leaves: [
      { ...leaf("rules-one", "One kind of item", "/rules", "&new=1", "author_rules"), level: "author" },
      leaf("rules-several", "Several items", "/watches", "&part=several"),
      leaf("hotlists", "Hotlists", "/watches", "&part=hotlists"),
      leaf("screening", "Screening lists", "/rules", "&part=screening"),
      leaf("rules-all", "All alert rules", "/rules"),
    ],
  },
  {
    heading: "Alerts",
    leaves: [leaf("alerts-open", "Open alerts", "/alert-queue"), leaf("alerts-closed", "Closed alerts", "/alert-queue", "&status=closed")],
  },
  // Reports left the tree on the owner's word of 5 December 2026, 14:55 (it belongs to a case, under Analyse networks), and is back as
  // v9 draws it on the owner's review of run 9 (D-233): a way to the case's Reports pages, which keep their own place and tab row.
  { heading: "Reports", leaves: TREE_REPORTS },
];

export interface TreeItem {
  text: string;
  /** The leaf's address with the case; `null` for the current leaf, which is said and not linked. */
  href: string | null;
  current: boolean;
  /** The right the leaf asks (`Leaf.right`), for the frame's own check (`navSections.ts`'s `treeFor`); absent for none. Never drawn. */
  right?: string;
  /** The level the leaf needs as well (`Leaf.level`), for the frame's own check; absent for none. Never drawn. */
  level?: "author";
}

/** What the pack's side navigation draws (`ui/sideNav.njk`): its name and its groups, each with a heading and its leaves. */
export interface PlaceTree {
  label: string;
  /** `tabs`: drawn as a tab row over the page (a case's Reports pages), not a side tree. */
  layout?: "tabs";
  /** Over the tree, and over the page's heading (the walkthrough v0.4, step 1; gap row 13). */
  title: string;
  caption: string;
  /** With a case chosen, a plain way to another case (the owner's R109): the list of cases the place chooses from, keeping whether the
   * open or the closed alerts were shown. Absent with none chosen, when the page is itself that choice. */
  change?: { text: string; href: string };
  groups: { heading: string; items: TreeItem[]; /** With no case chosen: what the group's links do (`CHOOSE_A_CASE_FIRST`). */ note?: string }[];
}

/** R109: the words of the way to another case, said only with a case chosen ("Choose a case" is said only with none). */
export const CHANGE_CASE = "Change case";

/**
 * Which Reports leaves to draw: every served one (`"every-served"`, a page that reads no rights), or, on a Reports page, those the
 * person's rights hold (`rights` `undefined` when they could not be read: Figures alone).
 */
export type ReportsRights = "every-served" | { rights: ReadonlySet<string> | undefined };

/** The leaf's address in `caseId`. */
export const leafHref = (l: Leaf, caseId: string): string => `${l.path}?case=${encodeURIComponent(caseId)}${l.tail}`;

/**
 * With no case chosen (the all-cases queue, where the navigation lands: gap row 12): the queue's own leaves need no case, and go where they
 * say. Every other leaf's page needs one: 0.7.7 (the owner's yes of 22 December 2026, T.1 p65; hand-offs seat5 007 and 009) draws the leaves
 * of `CASE_CHOOSING_GROUPS` as links to the queue's own choosing step (`/alert-queue?then=<leaf>`: the cases the person may open, each leading
 * to that leaf's page for the case), under a line that says so. This replaces "hold review S2", which left such a leaf out, for those groups
 * only; a group left out of the set is still left out with no case chosen. Adding a group is one word in the set.
 */
export const CASE_CHOOSING_GROUPS: ReadonlySet<string> = new Set(["Reports", "Alert rules"]);
/** The line under a group's heading with no case chosen, said to someone who cannot see where its links lead. */
export const CHOOSE_A_CASE_FIRST = "Choose a case first";
const GROUP_OF = new Map<string, string>();
export const CHOOSING_STEP = "/alert-queue?then=";
const caselessHref = (l: Leaf): string | null =>
  l.id === "alerts-open" ? "/alert-queue" : l.id === "alerts-closed" ? "/alert-queue?status=closed" : CASE_CHOOSING_GROUPS.has(groupOf(l)) ? `${CHOOSING_STEP}${l.id}` : null;
/** The group a leaf is drawn in. */
function groupOf(l: Leaf): string {
  const known = GROUP_OF.get(l.id);
  if (known !== undefined) return known;
  for (const g of TREE) for (const m of g.leaves) GROUP_OF.set(m.id, g.heading);
  return GROUP_OF.get(l.id) ?? "";
}
/** The leaf a choosing step (`?then=<id>`) leads to, or `undefined` for anything that is not a leaf of a case-choosing group. */
export function leafToChoose(id: string): Leaf | undefined {
  for (const g of TREE) if (CASE_CHOOSING_GROUPS.has(g.heading)) for (const l of g.leaves) if (l.id === id) return l;
  return undefined;
}

/**
 * The tree for a person on `current` (`null`: a page of the place that is no leaf of its own, such as an alert or a rule) in `caseId`:
 * each leaf whose page is served, the current one always and with no address; a group with no leaf drawn is left out.
 */
export function placeTree(served: ReadonlySet<string>, caseId: string | null, current: LeafId | null, reports: ReportsRights = "every-served"): PlaceTree {
  const drawn = (l: Leaf, inReports: boolean): boolean => {
    if (l.id === current) return true;
    // With no case chosen, a leaf whose page needs a case is left out unless its group chooses one first (hold review S2, replaced for
    // the groups of `CASE_CHOOSING_GROUPS` by the owner, 22 December 2026).
    if (caseId === null && caselessHref(l) === null) return false;
    // On a page that read the rights (the Reports pages), Alert rules' and Alerts' leaves too only where the reader can open the page,
    // by the navigation's own table (the frame answers review, should-fix 2); the frame does the same for a page that reads none.
    if (!inReports && reports !== "every-served" && reports.rights !== undefined)
      return served.has(l.path) && pageOpens(reports.rights, l.path) !== false && (l.right === null || reports.rights.has(l.right));
    if (!inReports || reports === "every-served") return served.has(l.path);
    if (l.right === null) return true;
    return served.has(l.path) && reports.rights?.has(l.right) === true;
  };
  const groups = TREE.map((group) => ({
    heading: group.heading,
    items: group.leaves
      .filter((l) => drawn(l, group.leaves === TREE_REPORTS))
      .map((l) => ({
        text: l.text,
        href: l.id === current ? null : caseId === null ? caselessHref(l) : leafHref(l, caseId),
        current: l.id === current,
        // D-225: every leaf with a right carries it, so the frame leaves it out for a reader known not to hold it.
        ...(l.right !== null ? { right: l.right } : {}),
        ...(l.level !== undefined ? { level: l.level } : {}),
      })),
    ...(caseId === null && CASE_CHOOSING_GROUPS.has(group.heading) ? { note: CHOOSE_A_CASE_FIRST } : {}),
  })).filter((group) => group.items.length > 0);
  // The caption over the heading is the queue's alone, as the final prototype draws it (step 1; the G4-RA review's S-a).
  const queue = current === "alerts-open" || current === "alerts-closed";
  const change = caseId === null ? {} : { change: { text: CHANGE_CASE, href: current === "alerts-closed" ? "/alert-queue?status=closed" : "/alert-queue" } };
  return { label: RULES_AND_ALERTS_LABEL, title: RULES_AND_ALERTS_LABEL, caption: queue ? RULES_AND_ALERTS_LABEL : "", ...change, groups };
}
