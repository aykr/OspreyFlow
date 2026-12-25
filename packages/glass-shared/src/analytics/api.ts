// Fetch wrappers for `/v1/analytics/*` (`services/api/app.py`) — mirrors
// `map/providers.ts`/`site/api.ts`'s conventions exactly: one bare `fetch`
// per call, a bearer header, throw on a non-OK response.
import type {
  EventFilter,
  GeometryRecord,
} from "../../../schemas/generated";

function authHeaders(bearerToken: string): HeadersInit {
  return { Authorization: `Bearer ${bearerToken}`, "Content-Type": "application/json" };
}

async function postJson<T>(
  apiBaseUrl: string,
  bearerToken: string,
  path: string,
  body: unknown,
  action: string,
): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method: "POST",
    headers: authHeaders(bearerToken),
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`${action} failed: ${response.status}`);
  }
  return (await response.json()) as T;
}


export async function fetchGeometries(
  apiBaseUrl: string,
  bearerToken: string,
  geometryRefs: string[],
): Promise<GeometryRecord[]> {
  if (geometryRefs.length === 0) return [];
  return postJson(
    apiBaseUrl,
    bearerToken,
    "/v1/analytics/geometries",
    { geometry_refs: geometryRefs },
    "POST .../geometries",
  );
}


export type { EventFilter };
