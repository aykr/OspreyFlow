export interface RemoveRequest {
  apiBaseUrl: string;
  bearerToken: string;
  investigationId: string;
  nodeIds: string[];
}

export type RemoveResult =
  | { ok: true; seq: number }
  | { ok: false; message: string };


