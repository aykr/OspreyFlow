// Fetch wrappers for `POST`/`GET .../hotlists` and `POST`/`GET .../monitors` (the inbox's `GET .../alerts` went in L2.10: one queue, ADR-146 decision 1)
// (`services/api/watch_routes.py`) — mirrors `packages/glass-shared/src/patterns/api.ts`'s own conventions (Bearer auth, throw
// on a non-`ok` response). The jump's case of its own went in L2.9 (ADR-146 decision 6).
//
// `Hotlist`, `Monitor` and the schedule's input are the generated shapes.
import type { Hotlist } from "../../../schemas/generated";

/** ADR-133 ruling 3: whom a hotlist's alerts reach. */
export type HotlistAudience = NonNullable<Hotlist["audience"]>;




/** ADR-099 Amendment 3: watches and their alerts are the dataset's, asked of the case. */
function caseUrl(apiBaseUrl: string, investigationId: string): string {
  return `${apiBaseUrl}/v1/investigations/${encodeURIComponent(investigationId)}`;
}

function authHeaders(bearerToken: string): Record<string, string> {
  return { Authorization: `Bearer ${bearerToken}` };
}


/** ADR-133 ruling 3: the owner's hotlists, and the deployment's audience setting. */
export interface HotlistsWithSettings {
  hotlists: Hotlist[];
  audienceDefault: HotlistAudience;
  audienceEditable: boolean;
}

export async function readHotlists(
  apiBaseUrl: string,
  bearerToken: string,
  investigationId: string,
): Promise<HotlistsWithSettings> {
  const response = await fetch(`${caseUrl(apiBaseUrl, investigationId)}/hotlists`, { headers: authHeaders(bearerToken) });
  if (!response.ok) {
    throw new Error(`GET .../hotlists failed: ${response.status}`);
  }
  const body = (await response.json()) as {
    hotlists: Hotlist[];
    audience_default?: HotlistAudience;
    audience_editable?: boolean;
  };
  return {
    hotlists: body.hotlists,
    audienceDefault: body.audience_default ?? "only_me",
    audienceEditable: body.audience_editable ?? true,
  };
}


