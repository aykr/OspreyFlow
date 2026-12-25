// Fetch wrappers for the relationship types analysts propose (ADR-090, `services/api/link_types.py`):
// the types a case offers, and proposing one there (the administrator's list and decisions left in 0.7.7). Same conventions as `inspector/linkChangeApi.ts`: Bearer auth, and a refusal thrown
// with the server's own sentence and a `kind` the form words its message from. The shapes are
// written out here because they are not domain models; they mirror the server's.
import type { EdgeTypeDef } from "../../../schemas/generated";

export type ProposalStatus = "pending" | "promoted" | "rejected" | "withdrawn" | "merged" | "retired" | "accepted";

export interface LinkTypeProposal {
  id: string;
  name: string;
  label?: string | null;
  from_types: string[];
  to_types: string[];
  directed: boolean;
  colour?: string | null;
  thickness?: number | null;
  investigation_id: string;
  owning_unit: string;
  proposed_by: string;
  proposed_at: string;
  reason: string;
  status: ProposalStatus;
  decided_by?: string | null;
  decided_at?: string | null;
  decision_reason?: string | null;
  basis?: "direct" | "probabilistic" | null;
  promoted_name?: string | null;
  /** The dataset it belongs to (ADR-099 Amendment 3); a proposal naming one is decided on that
   * dataset's Model tab, never here (ADR-090 Amendment 4). */
  dataset_id?: string | null;
}

export interface ProposeLinkTypeInput {
  name: string;
  label?: string;
  from_types: string[];
  to_types: string[];
  directed: boolean;
  colour?: string;
  thickness?: number;
  reason: string;
}

export interface CaseLinkTypes {
  /** Every type a link in the case may take, the ontology's and the proposed ones. */
  definitions: EdgeTypeDef[];
  /** The names of those proposed and not yet decided, which are marked as proposed. */
  proposed: Set<string>;
}

export { LinkTypeError, type LinkTypeErrorKind } from "./http";
