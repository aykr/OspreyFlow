/**
 * Your cases' two tabs (0.7.5 group 2; the prototype's Your cases screen): "All you can open (n)" and "You're the Author (m)".
 *
 * D-202 (hand-off 042) moved the tab's choice into the route: the list comes a page at a time, so a page cannot group or count rows it
 * was not sent. The Author's tab asks the Conduit for `level=author`, and both tabs' numbers are the Conduit's own counts (`listed`,
 * `authored`), counted in the store's query as the reader, in the same `WHERE` as the rows (rule 3: a case the reader cannot open is in
 * neither). So this file picks among no rows and counts none (ADR-152 decision 5 whole; `cases.test.ts` CT6 holds it): it names the
 * tabs, says which is current and links each, keeping the words (`q`) and starting at the first page.
 */
import type { ListView } from "./casesWords.js";

export interface CasesTabs {
  mine: boolean;
  all: number;
  authored: number;
  allHref: string;
  mineHref: string;
}

export function casesTabs(view: ListView, mine: boolean, words: string, counts: { listed: number; authored: number }): { view: ListView; tabs: CasesTabs | undefined } {
  if (view.kind !== "table") return { view, tabs: undefined };
  const keep = words === "" ? "" : `q=${encodeURIComponent(words)}`;
  return {
    view,
    tabs: { mine, all: counts.listed, authored: counts.authored, allHref: keep === "" ? "/cases" : `/cases?${keep}`, mineHref: `/cases?${keep === "" ? "" : `${keep}&`}show=author` },
  };
}
