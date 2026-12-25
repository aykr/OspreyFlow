// Admin › Maps' calls (`06_DECISIONS.md` ADR-147), each behind `manage_geospatial` in the Conduit
// (Build and Verify also the administrator's role). A provider's key is sent once, in the body of
// its own PUT, and never comes back: no response carries one, and a refusal is the Conduit's words.
import type {
  AdminMapProvider,
  MapsAdminView,
  PrefetchSchedule,
} from "../../../../schemas/generated";

export type MapProvider = AdminMapProvider["provider"];

export interface MapsApi {
  apiBaseUrl: string;
  bearerToken: string;
}

function refusal(status: number, body: { detail?: unknown }): Error {
  const detail = body.detail as { detail?: string } | string | undefined;
  if (typeof detail === "string") return new Error(detail);
  if (typeof detail?.detail === "string") return new Error(detail.detail);
  if (status === 403) return new Error("Your account does not hold the right to manage geospatial settings.");
  return new Error(`Maps could not complete that (${status}).`);
}

/** One call to the Conduit; `path` is written out whole at each call site (`/v1/admin/maps…`), so
 * the place and section scans read every route this screen uses. */
async function ask<T>(api: MapsApi, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${api.apiBaseUrl}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${api.bearerToken}`, "Content-Type": "application/json" },
  });
  if (!response.ok) throw refusal(response.status, (await response.json().catch(() => ({}))) as { detail?: unknown });
  return (await response.json()) as T;
}

const n = encodeURIComponent;


export const addProvider = (api: MapsApi, provider: MapProvider) =>
  ask<MapsAdminView>(api, "/v1/admin/maps/providers", { method: "POST", body: JSON.stringify({ provider }) });
export const editProvider = (api: MapsApi, provider: MapProvider) =>
  ask<MapsAdminView>(api, `/v1/admin/maps/providers/${n(provider.id)}`, {
    method: "PUT",
    body: JSON.stringify({ provider }),
  });
export const removeProvider = (api: MapsApi, id: string) =>
  ask<MapsAdminView>(api, `/v1/admin/maps/providers/${n(id)}`, { method: "DELETE" });
export const setSchedule = (api: MapsApi, schedule: PrefetchSchedule) =>
  ask<MapsAdminView>(api, "/v1/admin/maps/schedule", { method: "PUT", body: JSON.stringify({ schedule }) });
export interface BuildOutcome {
  ok: boolean;
  lines: string[];
  /** The file built, or the reason it was not, in the Conduit's words. */
  said: string;
}


