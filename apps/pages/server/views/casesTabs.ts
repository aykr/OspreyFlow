/**
 * Your cases' two tabs (0.7.5 group 2; the prototype's Your cases screen): "All you can open (n)" and "You're the Author (m)".
 *
 * **A reading of ADR-152 decision 5 ("no page filters after retrieval"), put here, in a file of its own, for the owner to confirm.** The
 * tab is a grouping of the rows the Conduit already sent this reader, by the reader's own level on each, which that same row carries. It
 * leaves out nothing the reader may see and shows no number of anything withheld: both tabs' numbers are counts of the reader's own rows
 * (rules 3 and 4: the route decided who sees which case; nothing here can widen the list). The handler's and the words' own source check
 * (`cases.test.ts`, CS14 and CS15: no filter, sort or cut in `server/cases.ts`, `server/views/casesWords.ts` or `views/cases.njk`) is left as
 * it was, so this is the one place a page picks among rows, and `cases.test.ts` CT6 holds it to this file.
 *
 * The other reading is a route filter (`GET /v1/investigations?level=author`), which is a new read and needs the owner's word.
 */
import type { ListView } from "./casesWords.js";

export interface CasesTabs {
  mine: boolean;
  all: number;
  authored: number;
  allHref: string;
  mineHref: string;
}

export function casesTabs(view: ListView, mine: boolean, words: string): { view: ListView; tabs: CasesTabs | undefined } {
  if (view.kind !== "table") return { view, tabs: undefined };
  const keep = words === "" ? "" : `q=${encodeURIComponent(words)}`;
  const authored = view.rows.filter((row) => row.isAuthor);
  return {
    view: mine ? { kind: "table", rows: authored } : view,
    tabs: { mine, all: view.rows.length, authored: authored.length, allHref: keep === "" ? "/cases" : `/cases?${keep}`, mineHref: `/cases?${keep === "" ? "" : `${keep}&`}show=author` },
  };
}
