// Find connections (ADR-116): the case's connections route.
//
// The Conduit answers the fewest degrees that connect two nodes, or the routes at a degree asked
// for, at most ten with "more" said when there are others (rule 2). (The clients that put a found
// route on the canvas through the case's `/seed`, `seedRoute` and `seedElements`, were called by
// nothing and went in API-3f.)
import type { Path } from "../../../schemas/generated";
import type { WorkingSetDelta } from "../workingset/models";

/** What a route needs to know of the canvas. */
export interface CanvasContents {
  hasNode: (id: string) => boolean;
  hasEdge: (id: string) => boolean;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function degreesApart(degree: number): string {
  return `${plural(degree, "degree", "degrees")} apart`;
}

/** The heading of one degree's routes. Ten shown of more is said as such, never as all of them. */
export function routeCountWords({ degree, count, more }: { degree: number; count: number; more: boolean }): string {
  const at = `at ${plural(degree, "degree", "degrees")}`;
  if (count === 0) return `No routes ${at}`;
  if (more) return `${count} of more than ${count} routes ${at}`;
  return `${plural(count, "route", "routes")} ${at}`;
}

/** Each node of a route with its degree from From: From is 0, the next 1, and so on. */
export function degreeMarks(route: Path): Map<string, number> {
  return new Map(route.nodes.map((node, index) => [node.id, index]));
}

export function routeOnCanvas(route: Path, canvas: CanvasContents): boolean {
  return route.nodes.every((n) => canvas.hasNode(n.id)) && route.edges.every((e) => canvas.hasEdge(e.id));
}

/** What `POST …/working-set/add-by-ids` answered (v0.6.0 #5, *Show all on graph*): the add, as the deltas to apply, and
 * how many of the ids asked for are not on the canvas after it (never which); or the working set's own typed refusal
 * past its cap (rule 2), with its figures, nothing added. */
export type AddedByIds =
  | { kind: "added"; deltas: WorkingSetDelta[]; notShown: number }
  | { kind: "limit_exceeded"; capKind: string; cap: number; wouldBe: number };
