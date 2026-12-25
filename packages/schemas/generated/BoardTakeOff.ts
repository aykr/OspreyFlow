// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
/**
 * @minItems 1
 * @maxItems 50
 */
export type NodeIds = [NodeId, ...NodeId[]];
export type NodeId = string;
export type LinksGo = boolean;
export type LinksExpected = number | null;

/**
 * *Take off this sketch* (0.7.7 W7; seat 2 030, D-379): items placed on the person's own board
 * as references, taken off that board alone. The data, the case and every other board are
 * untouched (rule 6). `links_go`: the links drawn to them on this board go too (withdrawn, never
 * deleted); without it, a board holding such a link refuses (409 `links_would_go`), so a page
 * gone stale never takes a link unasked. `links_expected`: how many links the person was told
 * would go, required with `links_go`; a different number now refuses (409 `links_changed`), so
 * no link the person was not told of is ever withdrawn. Without `links_go` it may only be 0.
 */
export interface BoardTakeOff {
  node_ids: NodeIds;
  links_go?: LinksGo;
  links_expected?: LinksExpected;
}
