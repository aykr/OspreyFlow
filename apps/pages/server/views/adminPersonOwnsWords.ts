/**
 * Admin › People › a person: "What <first name> owns" and the page "What moving <name> would change" (0.7.7 W12; ADR-145 Amendment 8
 * decision 1; the owner's approval of prototype_admin_077, `owns(p)` and `R.movesee`). Nothing here is a call or a right. Both are drawn
 * from the Conduit's own counts (rule 3: the page counts, cuts and filters nothing; the only arithmetic is adding two counts the route
 * gives for one drawn row). Where the answer names an item (a view's case, a proposal's case) it is named as the Conduit's label says; the
 * cases and schedules are counts. A count the Conduit did not give is never drawn as none: a failed read is said in its place.
 */
import { ADMIN_LIFECYCLE_WORDS } from "./adminLifecycleWords.js";
import { ADMIN_UNITS_WORDS } from "./adminUnitsWords.js";

export const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

const noun = (n: number, one: string, many: string): string => (n === 1 ? `1 ${one}` : `${n} ${many}`);

export const ADMIN_PERSON_OWNS_WORDS = {
  heading: (first: string): string => `What ${first} owns`,
  intro: (first: string): string => `Check this before you stop ${first} signing in. Someone else may need to take it on.`,
  nothing: "Nothing that needs a new owner.",
  none: "None",
  rowCases: "Cases with no other Author",
  rowViews: "Private views and sketches",
  rowTypes: "Proposed types waiting for a decision",
  rowSchedules: "Schedules that run as them",
  rowWatches: "Watches on items they drew",
  /** The Conduit's own words for items the administrator may not see, and for another unit's share (`WITHHELD_WORDS`, `OTHER_UNIT`). */
  withheld: "They still own items you may not see: an administrator who may see them, or an Author of their case, transfers them, and then you can disable them.",
  otherUnit: "This person is also the only owner of something in another unit. Ask an administrator of that unit before you stop them signing in.",
  unread: (first: string): string => `What ${first} owns could not be read just now. Nothing is said about it here. Try again in a few minutes.`,
  // The move page.
  linkMove: (first: string): string => `See what moving ${first} to another unit would change`,
  moveTitle: (name: string): string => `What moving ${name} would change`,
  moveLede: (name: string, first: string): string => `Nothing changes on this page. To move ${first}, choose the units on ${name}'s page and save.`,
  moveBack: (name: string): string => `${name}'s page`,
  moveTo: "Move to",
  moveShow: "Show what would change",
  moveNoUnits: (first: string): string => `There is no other unit to move ${first} to.`,
  moveUnread: "What the move would change could not be read just now. Nothing is said about it here. Nothing has changed. Try again in a few minutes.",
  moveHeading: (first: string, from: string, to: string): string => `If ${first} moves from ${from} to ${to}`,
  rowLoses: "Loses",
  rowGains: "Gains",
  rowNeeds: "Needs a new owner first",
  rowStays: "Stays the same",
  nothing2: "Nothing",
  loses: (first: string, units: string, grants: number): string =>
    `Every case and dataset of ${units}, and any access given to ${first} there (their own access to ${noun(grants, "case", "cases")} ends).`,
  losesNothing: (first: string): string => `Nothing: ${first} leaves no unit.`,
  gains: (units: string, cases: number | null, datasets: number | null): string =>
    `The cases and datasets of ${units}: ${cases === null ? ADMIN_UNITS_WORDS.notCounted.toLowerCase() : noun(cases, "case", "cases")}, ${datasets === null ? ADMIN_UNITS_WORDS.notCounted.toLowerCase() : noun(datasets, "dataset", "datasets")}.`,
  gainsNothing: "Nothing: no unit is joined.",
  needs: (n: number): string => `${noun(n, "case", "cases")} with no other Author.`,
  stays: (first: string): string => `Roles, clearance, and ${first}'s name on past work`,
} as const;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string";
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

export interface OwnsRow {
  key: string;
  value: string;
  /** What the Conduit names under a count (a view's or a proposal's case, in its own words). */
  names: string[];
}

export interface OwnsView {
  /** True when every row is none and nothing is withheld: the one sentence in place of the table. */
  nothing: boolean;
  rows: OwnsRow[];
  withheld: string | null;
  otherUnit: string | null;
  later: string | null;
}

const KINDS = new Set(["view", "board", "link_type_proposal", "drawn_watch"]);

/** `GET /v1/admin/people/{id}/ownership` (`PersonOwnership`), read strictly; `undefined` when it is not the route's answer. */
export function ownsViewOf(body: unknown): OwnsView | undefined {
  if (!isObject(body) || !Array.isArray(body["items"]) || !isObject(body["counts"])) return undefined;
  const W = ADMIN_PERSON_OWNS_WORDS;
  const names: Record<string, string[]> = {};
  for (const i of body["items"] as unknown[]) {
    if (!isObject(i) || !isText(i["kind"]) || !KINDS.has(i["kind"]) || !isText(i["id"]) || !isText(i["label"])) return undefined;
    (names[i["kind"]] ??= []).push(i["label"]);
  }
  const counts = body["counts"];
  const count = (kind: string): number | undefined => {
    const n = counts[kind] ?? 0;
    return isCount(n) ? n : undefined;
  };
  const listed = body["not_yet_listed"] ?? [];
  if (!Array.isArray(listed) || !listed.every(isText)) return undefined;
  // D-451 (the owner): "reviews waiting for them" is removed as a feature: the Conduit no longer lists it, and the page draws no row and no words for it.
  const later = listed;
  const fields = ["only_author_cases", "only_author_home_cases", "pipeline_schedules", "list_schedules"].map((k) => body[k]);
  if (!fields.every(isCount) || typeof body["withheld"] !== "boolean" || typeof body["other_unit"] !== "boolean") return undefined;
  const [cases, homeCases, pipelines, lists] = fields as number[] as [number, number, number, number];
  const views = count("view");
  const boards = count("board");
  const types = count("link_type_proposal");
  const watches = count("drawn_watch");
  if (views === undefined || boards === undefined || types === undefined || watches === undefined) return undefined;
  const say = (n: number): string => (n === 0 ? W.none : String(n));
  const rows: OwnsRow[] = [
    { key: W.rowCases, value: say(cases + homeCases), names: [] },
    { key: W.rowViews, value: say(views + boards), names: [...(names["view"] ?? []), ...(names["board"] ?? [])] },
  ];
  // The reviews the Conduit cannot count yet are said in the words the disable plan uses, never as none.
  rows.push({ key: W.rowTypes, value: say(types), names: names["link_type_proposal"] ?? [] }, { key: W.rowSchedules, value: say(pipelines + lists), names: [] });
  if (watches > 0) rows.push({ key: W.rowWatches, value: say(watches), names: names["drawn_watch"] ?? [] });
  const withheld = body["withheld"];
  const otherUnit = body["other_unit"];
  const allNone = cases + homeCases + views + boards + types + watches + pipelines + lists === 0;
  return {
    nothing: allNone && !withheld && !otherUnit,
    rows,
    withheld: withheld ? W.withheld : null,
    otherUnit: otherUnit ? W.otherUnit : null,
    // With nothing owned, the one sentence is followed by what is not listed yet, as the plan says it.
    later: later.length > 0 ? ADMIN_LIFECYCLE_WORDS.notYetListed(later) : null,
  };
}

export interface MoveView {
  heading: string;
  rows: { key: string; value: string }[];
}

/** `GET /v1/admin/people/{id}/move?to=` (`PersonMovePreview`), read strictly; `undefined` when it is not the route's answer. */
export function moveViewOf(body: unknown, first: string, shown: (unit: string) => string): MoveView | undefined {
  if (!isObject(body)) return undefined;
  const list = (v: unknown): string[] | undefined => (Array.isArray(v) && v.every(isText) ? (v as string[]) : undefined);
  const before = list(body["units_before"]);
  const after = list(body["units_after"]);
  const left = list(body["units_left"]);
  const joined = list(body["units_joined"]);
  const grants = body["grants_ending"];
  const cases = body["joined_cases"];
  const datasets = body["joined_datasets"];
  const needs = body["cases_needing_new_author"];
  if (before === undefined || after === undefined || left === undefined || joined === undefined || !isCount(grants) || !isCount(needs)) return undefined;
  if (!(cases === null || isCount(cases)) || !(datasets === null || isCount(datasets))) return undefined;
  const W = ADMIN_PERSON_OWNS_WORDS;
  const names = (units: string[]): string => units.map(shown).join(", ");
  return {
    heading: W.moveHeading(first, names(before), names(after)),
    rows: [
      { key: W.rowLoses, value: left.length === 0 ? W.losesNothing(first) : W.loses(first, names(left), grants) },
      { key: W.rowGains, value: joined.length === 0 ? W.gainsNothing : W.gains(names(joined), cases, datasets) },
      { key: W.rowNeeds, value: needs === 0 ? W.nothing2 : W.needs(needs) },
      { key: W.rowStays, value: W.stays(first) },
    ],
  };
}
