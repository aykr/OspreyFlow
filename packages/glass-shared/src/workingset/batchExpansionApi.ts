// An expansion promoted to a batch job at the working-set cap (ADR-151; spec/00 §4's third choice):
// the Conduit's worker runs the whole expansion under the requester's own access and keeps its
// result in the job's own record, for the requester alone (ADR-151 Amendment 1; R146: no saved views
// in 0.7.5). Nothing joins the case's working set and no delta arrives; no view is saved.
//
// The routes are rules-b's (ADR-151; `services/api/app.py`'s batch expansions, on main at 354c707):
//   POST /v1/investigations/{case}/batch-expansions   {request: ExpandRequest}
//        202 BatchExpansion (queued)   403 below Editor, or without the right   404 the case not opened
//        409 {error: "batch_expansion_running", detail, id}: the reader already has one here; follow it
//   GET  /v1/investigations/{case}/batch-expansions/{job}   200 BatchExpansion   404 not this reader's
//   BatchExpansion = {id, state: queued|running|done|refused|failed, words,
//                     nodes, links, refusal: {code, cap_kind?, cap?, would_be?} | null}
// It decides nothing: `words` is always a whole sentence and is shown as given.
import type {
  BatchExpansion,
  BatchRefusal,
} from "../../../schemas/generated";
import type { LimitExceeded } from "../workingset/models";

/** What the canvas hands over when the reader chooses "Run as a batch job" on an expansion the cap
 * refused (case's `onRunExpansionAsBatch`). */
export interface BatchExpansionRequest {
  nodeId: string;
  edgeType: string | null;
  depth: number;
  refused: LimitExceeded;
}

export type RefusalCode = BatchRefusal["code"];

/** The Conduit's `BatchExpansion` (packages/schemas/batch_expansion.py, generated), its optional
 * fields made present: a field the server left out is read as null. */
export type BatchExpansionJob = Required<Omit<BatchExpansion, "refusal" | "nodes" | "links">> & {
  nodes: number | null;
  links: number | null;
  refusal: BatchRefusal | null;
};

export type Started =
  | { ok: true; job: BatchExpansionJob }
  /** The reader already has a batch job on this case: the one to follow, and the server's words. */
  | { ok: true; running: { id: string; words: string } }
  /** The case level is too low: a batch job needs Editor, as `/expand` does. `words` is the
   * Conduit's own sentence (`_authorized_at`'s `detail`), shown as given, when it sent one. */
  | { ok: false; kind: "forbidden"; words: string | null }
  /** The account lacks the right the route names (`require_right`'s `right_required`). */
  | { ok: false; kind: "right_required" }
  | { ok: false; kind: "not_found" }
  | { ok: false; kind: "failed"; message: string };

export type Read =
  | { ok: true; job: BatchExpansionJob }
  | { ok: false; kind: "not_found" }
  | { ok: false; kind: "unreachable"; message: string }
  /** The reading itself refused (401 the sign-in ended, 403): asking again changes nothing. */
  | { ok: false; kind: "refused"; message: string }
  | { ok: false; kind: "unknown"; message: string };


