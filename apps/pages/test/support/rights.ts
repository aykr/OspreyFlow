/**
 * S1 (0.7.7; ADR-112 Amendment 19): the rights a page test gives a person, as the real `GET /v1/me/rights` gives them
 * (`schemas.rights.rights_for`). The retired whole is never in that answer: a person who "investigates" holds its nine
 * parts, and a fixture says so with this list. Held to the pages' copy of the split (`splitRights.json`) by
 * `test/kit/no-retired-right-in-fixtures.test.ts`.
 */

/** The nine parts of the retired whole, in the order S1 names them. */
export const INVESTIGATE_PARTS: readonly string[] = [
  "work_graph",
  "search_records",
  "work_boards",
  "work_dossiers",
  "write_case_reports",
  "read_documents",
  "work_brief",
  "watch_in_case",
  "work_matches",
];
