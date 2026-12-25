/**
 * S1-P (0.7.7; seat 1's 027): the parts of `investigate` each case page's offer asks, one place for them. After S1 every Conduit route that
 * asked `investigate` asks exactly one of its nine parts (`services/api/app.py`, `route_registry.py`), and a page's offer asks the part(s)
 * of the route(s) behind it: where a page needs several reads and refuses on any of them, every part it needs, so a person holding some
 * parts is offered exactly what the Conduit would let them do, and never a link that answers 403 or 404. A holder of `investigate` holds
 * all nine (`withParts`), so nobody who has it today loses anything.
 *
 * Words and constants only: no Conduit read, so the browser's modules may share it. The routes decide all the same (rules 3 and 4).
 */

/** About this case (`/cases?case=…`): its brief (`GET …/brief`, `work_brief`) and its history (`GET …/history`, `work_graph`), either
 * refusal its 404 (`cases.ts`' `drawCase`). */
export const ABOUT_PARTS = ["work_brief", "work_graph"] as const;

/** The case's Dossiers (`/cases/dossiers`): what the case is for (`GET …/purpose`, `work_brief`), its dossiers (`GET …/dossiers`,
 * `work_dossiers`) and its results (`GET …/results`, `work_graph`), each a read the page must make (`dossiers.ts`' `drawMode`). */
export const DOSSIERS_PARTS = ["work_brief", "work_dossiers", "work_graph"] as const;

/** Find connections and Find paths: the find step suggests (`POST …/suggest`, `search_records`), and the answer reads the graph
 * (`POST …/connections`, `POST …/paths`, `work_graph`). */
export const FIND_PARTS = ["search_records", "work_graph"] as const;

/** Whether `held` holds every right in `parts`: `undefined` when the rights were not read. */
export function holdsAll(held: ReadonlySet<string> | readonly string[] | null | undefined, parts: readonly string[]): boolean | undefined {
  if (held === null || held === undefined) return undefined;
  const has = (right: string): boolean => (Array.isArray(held) ? (held as readonly string[]).includes(right) : (held as ReadonlySet<string>).has(right));
  return parts.every(has);
}
