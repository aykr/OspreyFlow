// The live graph page's group shown as one, with no browser in it (slice GG4i3; `spec/01_DOMAIN_MODEL.md` §4, ADR-124 Amendment 19;
// scenario RS): the item's group read from the page's own store, and the words of its offer. Since 017 (0.7.7) the explanation itself is
// the match panel's, from `clusters/{id}/explained` (`liveMatch.ts`); the old `resolution/explain/{cluster}` call, its reading and its
// table left with that route. The group's id is the reader's own, as their stream gave it them (`resolution.cluster_id` on their
// snapshot), read from the store and never from the address or the page's markup, and never shown.
import type { WorkingSetGraph } from "@ospreyflow/glass-shared";

export const EXPLAIN_WORDS = {
  offer: "Why are these shown as one?",
  shownWith: (names: readonly string[]): string => `Shown as one with ${andList(names)}.`,
  changed: "The case's matches have changed, so the graph has been brought up to date.",
  strictnessChanged: "Match strictness has been changed in this case. Reload the page to see the new setting.",
} as const;

function andList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The item's group as the store holds it: its id (the reader's own) and the other members, in the store's order; `null` for none. */
export function groupOf(graph: WorkingSetGraph, nodeId: string): { clusterId: string; others: string[] } | null {
  if (!graph.hasNode(nodeId)) return null;
  const clusterId = graph.getNodeAttribute(nodeId, "data").resolution?.cluster_id;
  if (typeof clusterId !== "string" || clusterId === "") return null;
  const others = graph.filterNodes((id, attributes) => id !== nodeId && attributes.data.resolution?.cluster_id === clusterId);
  return others.length === 0 ? null : { clusterId, others };
}
