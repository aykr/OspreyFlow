/**
 * W1 (0.7.7): the fixture Conduit's reads for the live graph's match panel, answered in front of the cases fixture by `liveGraphServer.ts`'s
 * front server, each in its real route's order and refusing what it refuses (rule 15: the refusals, not only the grants):
 *
 *   GET  /v1/investigations/{case}/links/{link}/match           `read_match_provenance`  (`CASE_GRAPH_READS`: investigate, Viewer)
 *   GET  /v1/investigations/{case}/resolution/threshold         `get_resolution_threshold_route`  (investigate, Viewer)
 *   GET  /v1/investigations/{case}/matches/decisions            `read_match_decisions`  (investigate, Viewer)
 *   GET  /v1/investigations/{case}/clusters/{cluster}/explained `explain_cluster_route`  (investigate, Viewer)
 *   POST /v1/investigations/{case}/clusters/{cluster}/explained/ai  `explain_cluster_ai_route`  (ask_model, then investigate, Viewer)
 *
 *  - the router: a method a path does not serve is 405; then the bearer: none 401, one it does not know 401;
 *  - the route's rights (`require_right`): 403 `right_required` naming the first one missing;
 *  - the case's Viewer gate: another case, or no level, 404 `investigation_not_found`;
 *  - a link that is not a `SAME_AS`, or one the reader may not see (an end hidden from them), 404 `{"detail": "not_found"}`, as one that does
 *    not exist; a cluster not the reader's, 404 `cluster_not_found` (`ClusterNotFoundError`'s handler);
 *  - the decisions: only pairs both of whose ends the reader may see, as `read_match_decisions` keeps them (another is not named or
 *    counted), each `yours` only when the reader made it, as `_said` says (008 points 1 and 2);
 *  - each answer in its model's shape (`MatchProvenance`, `ThresholdResponse`, `PairDecisions`, `ClusterExplained`,
 *    `ClusterAIExplanation`): never either record's value in the provenance, as the real route.
 * Synthetic throughout (rule 9).
 */
import type { IncomingMessage, ServerResponse } from "node:http";

type Json = Record<string, unknown>;

export interface MatchPanelReader {
  token: string;
  /** The reader's account: a decision with this `decided_by` is theirs (`yours`). */
  id?: string;
  level?: "viewer" | "editor" | "author";
  rights: string[];
  /** The items of the case this reader may not see. */
  hidden?: string[];
}

export interface MatchPanelWorld {
  threshold: number;
  /** Each same-as link's provenance, by its id, with its two ends. */
  links: Record<string, { source: string; target: string; provenance: Json }>;
  /** Each cluster's records and plain words, by its id; a record hidden from a reader is left out, as the store leaves it out. */
  clusters?: Record<string, { records: Json[]; plain_words: string; ai?: string }>;
  decisions?: Json[];
}

export const MATCH_PANEL_PATH = /^\/v1\/investigations\/([^/]+)\/(links\/([^/]+)\/match|resolution\/threshold|matches\/decisions|clusters\/([^/]+)\/explained(\/ai)?)$/;

export function matchPanelFixture(options: { caseId: string; readers: MatchPanelReader[]; world: MatchPanelWorld }) {
  const calls: { method: string; path: string }[] = [];
  const handle = (req: IncomingMessage, res: ServerResponse): boolean => {
    const path = decodeURIComponent((req.url ?? "").split("?")[0] ?? "");
    const found = MATCH_PANEL_PATH.exec(path);
    if (!found) return false;
    const [, caseId, , linkId, clusterId, ai] = found;
    const method = req.method ?? "GET";
    calls.push({ method, path });
    const send = (status: number, body: unknown): boolean => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(body));
      return true;
    };
    if (method !== (ai ? "POST" : "GET")) return send(405, { detail: "Method Not Allowed" });
    const header = String(req.headers["authorization"] ?? "");
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (token === "") return send(401, { detail: "Not authenticated" });
    const reader = options.readers.find((r) => r.token === token);
    if (!reader) return send(401, { detail: "token is missing required claim: subject ('sub')" });
    for (const right of ai ? ["ask_model", "investigate"] : ["investigate"]) {
      if (!reader.rights.includes(right)) return send(403, { detail: { error: "right_required", right } });
    }
    if (caseId !== options.caseId || reader.level === undefined) return send(404, { error: "investigation_not_found" });
    const seen = (id: string): boolean => !(reader.hidden ?? []).includes(id);
    if (linkId !== undefined) {
      const link = options.world.links[linkId];
      if (!link || !seen(link.source) || !seen(link.target)) return send(404, { detail: "not_found" });
      return send(200, link.provenance);
    }
    if (path.endsWith("/resolution/threshold")) return send(200, { threshold: options.world.threshold });
    if (path.endsWith("/matches/decisions")) {
      const shown = (options.world.decisions ?? []).filter((d) => seen(String(d["node_a"])) && seen(String(d["node_b"])));
      return send(200, { decisions: shown.map((d) => ({ ...d, yours: reader.id !== undefined && d["decided_by"] === reader.id })) });
    }
    const cluster = clusterId === undefined ? undefined : options.world.clusters?.[clusterId];
    const records = (cluster?.records ?? []).filter((r) => seen(String(r["node_id"])));
    if (!cluster || records.length === 0) return send(404, { error: "cluster_not_found" });
    if (ai) {
      return send(200, { cluster_id: clusterId, mark: "Suggested by AI.", check: "Check against the records before you rely on it.", words: cluster.ai ?? "", sentences: [], citations: [] });
    }
    return send(200, { cluster_id: clusterId, records, matches: [], plain_words: cluster.plain_words });
  };
  return { calls, handle };
}
