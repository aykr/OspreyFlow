
export interface WouldAddRequest {
  apiBaseUrl: string;
  bearerToken: string;
  investigationId: string;
  nodeId: string;
  /** `null` asks about every relationship type. */
  edgeTypes: string[] | null;
  /** The working set's node count now: the server reports the size *after* the expansion. */
  currentOrder: number;
  /** How many steps out to count; one when not given. */
  depth?: number;
}


