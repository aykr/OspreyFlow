/**
 * Admin › Cases' words and the views it is drawn from (the owner's ruling R90 of 5 December 2026; ADR-052 Amendment 13; the prototype's
 * screen, wave 2f). Nothing here is a call or a right. `GET /v1/admin/cases` is read strictly (`AdminCaseRow`: a case's id, name, unit,
 * the dataset it reads, its Authors by name and whether it has no Author who can sign in); `GET /v1/admin/people` gives Change Author's
 * choice. An administrator sees a case's name, dataset and Author, never what is in it. Plain words, British English.
 */
import type { Right } from "@ospreyflow/glass-shared";

import { mayDo } from "../offerRule.js";
import { onDate } from "./onDate.js";

export const CASES_SECTION_HREF = "/admin?section=cases";
export const adminCaseHref = (id: string): string => `${CASES_SECTION_HREF}&case=${encodeURIComponent(id)}`;
/** ADR-052 Amendment 15: a case's removal question, one page down from its own. */
export const removeCaseHref = (id: string): string => `${adminCaseHref(id)}&action=remove`;

export const ADMIN_CASES_WORDS = {
  title: "Cases",
  howItWorks: "How this works",
  lede: "Every case in your unit. A case reads one dataset and belongs to that dataset's unit; every Analyst in the unit can work it and every Reports viewer can read it.",
  privateRules: "Private rules: see or pause",
  privateRulesHref: `${CASES_SECTION_HREF}&private-rules=1`,
  caption: "The cases of your unit",
  columns: ["Case", "Reads dataset", "Unit", "Author"],
  noCaseYet: "Your unit has no case yet.",
  noAuthor: "No Author",
  noDataset: "None",
  unit: "Unit",
  readsDataset: "Reads dataset",
  author: "Author",
  whoCanWork: "Who can work it",
  who: (unit: string): string => `Every Analyst in ${unit}; every Reports viewer there can read it`,
  stranded: "Nobody can rename this case, hand it over or send its additions to the dataset until it has an Author.",
  changeHeading: "Change Author",
  changeHint: (unit: string): string => `An Analyst in ${unit} who can sign in.`,
  newAuthor: "New Author",
  change: "Change Author",
  noCandidate: (unit: string): string => `Nobody in ${unit} who can sign in works cases, so there is no one to choose.`,
  changed: (who: string, caseName: string): string => `${who} is now the Author of ${caseName}.`,
  choose: "Choose the new Author",
  cannot: (unit: string): string => `That person can't be this case's Author: its Author is an Analyst in ${unit} who can sign in.`,
  homeCase: "This is the case for its dataset: its Authors are the dataset's owners, who change in Admin › Datasets.",
  problem: "There is a problem",
  errorPrefix: "Error:",
  toCases: "Back to Cases",
  unreadable: "The cases could not be read just now. Nothing is shown, and nothing has changed. Try again in a few minutes.",
  notDone: "The Author could not be changed just now. Nothing has changed. Try again in a few minutes.",
  back: "Back to Admin",
  // ADR-052 Amendment 15 (D-151; the words proposed, after v8's "Remove a site plan"): one action on a case's page, its question,
  // and the cases removed in the last 30 days offered back on the list, shown only when there is one.
  removeLink: "Remove this case",
  removeTitle: (name: string): string => `Remove ${name}?`,
  removeSaid: "It leaves every list at once and nobody can open it. It is kept for 30 days, then deleted; until then it can be restored from Cases. The audit log records who removed it.",
  removeButton: "Remove the case",
  cancel: "Cancel",
  removed: (name: string): string => `${name} is removed. It is kept for 30 days.`,
  removeHomeCase: "This case is its dataset's home case, which holds the dataset's reports, alerts and promotion reviews, so it is kept while the dataset exists.",
  removeNotDone: "The case could not be removed just now. Nothing has changed. Try again in a few minutes.",
  removedHeading: "Removed cases",
  removedLede: "Cases removed in the last 30 days. Restore one to bring it back as it was; after 30 days it is deleted.",
  removedCaption: "Cases removed in the last 30 days",
  removedColumns: ["Case", "Removed", "Kept until", "Restore"],
  restore: "Restore",
  restored: (name: string): string => `${name} is restored.`,
  removedUnreadable: "The removed cases could not be read just now. Try again in a few minutes.",
  restoreNotDone: "The case could not be restored just now. Nothing has changed. Try again in a few minutes.",
} as const;

export interface RemovedCaseRow {
  id: string;
  name: string;
  removed: string;
  until: string;
}

/** `GET /v1/admin/cases/removed`, read strictly, in the order sent; `undefined` when it is not the route's answer. */
export function removedCasesOf(body: unknown): RemovedCaseRow[] | undefined {
  if (!Array.isArray(body)) return undefined;
  const rows: RemovedCaseRow[] = [];
  for (const row of body as unknown[]) {
    if (!isObject(row) || !isText(row["id"]) || !isText(row["name"]) || !isText(row["removed_at"]) || !isText(row["restorable_until"])) return undefined;
    const removed = onDate(row["removed_at"]);
    const until = onDate(row["restorable_until"]);
    if (removed === null || until === null) return undefined;
    rows.push({ id: row["id"], name: row["name"], removed, until });
  }
  return rows;
}

export interface AdminCaseRow {
  id: string;
  name: string;
  unit: string;
  dataset: string;
  author: string;
  noAuthor: boolean;
  href: string;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";

/** `GET /v1/admin/cases`, read strictly, in the order sent; `undefined` when it is not the route's answer. */
export function adminCasesOf(body: unknown): AdminCaseRow[] | undefined {
  if (!Array.isArray(body)) return undefined;
  const rows: AdminCaseRow[] = [];
  for (const row of body as unknown[]) {
    if (!isObject(row) || !isText(row["id"]) || !isText(row["name"]) || !isText(row["unit"]) || typeof row["no_author"] !== "boolean") return undefined;
    const dataset = row["dataset"];
    if (!(dataset === null || (isObject(dataset) && isText(dataset["id"]) && isText(dataset["name"])))) return undefined;
    const authors = row["authors"];
    if (!Array.isArray(authors) || !(authors as unknown[]).every((a) => isObject(a) && isText(a["id"]) && (a["name"] === null || isText(a["name"])))) return undefined;
    const named = (authors as { name: string | null }[]).map((a) => a.name).filter((n): n is string => n !== null);
    rows.push({
      id: row["id"],
      name: row["name"],
      unit: row["unit"],
      dataset: dataset === null ? ADMIN_CASES_WORDS.noDataset : (dataset as { name: string }).name,
      author: row["no_author"] || named.length === 0 ? ADMIN_CASES_WORDS.noAuthor : named.join(", "),
      noAuthor: row["no_author"],
      href: adminCaseHref(row["id"]),
    });
  }
  return rows;
}

/** The right that makes an Author: the Conduit's change-Author route holds the new Author to `_author_candidates`, each enabled person of
 * the case's unit whose roles give `work_cases` (`services/api/app.py`; the same right the route's own `author-candidates` read asks of an
 * Author). Never a role's name: a custom role granting it is a candidate, a built-in role without it is not (D-228). */
export const AUTHOR_RIGHT: Right = "work_cases";

/** Who Change Author would offer (an offer: the route decides): each enabled person of the unit whose roles, as `rightsOfRoles` gives their
 * rights (the shared role table's, `rightsOf` of glass-shared, with the custom roles), hold the right that makes an Author, by name, from
 * `GET /v1/admin/people`; `undefined` when it is not the route's answer. The page itself draws the route's own `author-candidates`. */
export function candidatesOf(body: unknown, unit: string, rightsOfRoles: (roles: readonly string[]) => ReadonlySet<string>): { value: string; text: string }[] | undefined {
  if (!Array.isArray(body)) return undefined;
  const out: { value: string; text: string }[] = [];
  for (const p of body as unknown[]) {
    if (!isObject(p) || !isText(p["id"]) || !isText(p["name"]) || typeof p["enabled"] !== "boolean" || !Array.isArray(p["roles"])) return undefined;
    const roles = (p["roles"] as unknown[]).filter((r): r is string => typeof r === "string");
    if (p["enabled"] && p["org_unit"] === unit && mayDo(rightsOfRoles(roles), AUTHOR_RIGHT)) out.push({ value: p["id"], text: p["name"] });
  }
  return out;
}
