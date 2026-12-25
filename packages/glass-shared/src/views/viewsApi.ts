// Case views (ADR-144; `spec/03_CONDUIT_MIDDLEWARE.md` §3.1, case views): a saved lens on one case,
// holding no data, private to its creator until shared, deleted only by its creator.
//
// It decides nothing. The Conduit answers each route with only the views this reader may see, and a
// view opened is re-read now as this reader may see the case, collapsed at the view's own threshold;
// `missing` counts what it could not show and names none. The Glass shows what it is given, and says
// a refusal in words: a view another member keeps private is "not found", exactly as one that never
// existed (rule 3), so the Glass never says which.
import type {
  CaseView,
  CaseViewOpened,
  ViewFilter,
} from "../../../schemas/generated";
import type { LimitExceeded } from "../workingset/models";

export type { CaseView, CaseViewOpened, ViewFilter };

export type Done = { ok: true } | { ok: false; message: string };
export type Opened =
  | { ok: true; opened: CaseViewOpened }
  | { ok: false; kind: "limit_exceeded"; wouldBe: LimitExceeded }
  | { ok: false; kind: "not_found" }
  | { ok: false; kind: "failed"; message: string };

function viewsUrl(apiBaseUrl: string, caseId: string, tail = ""): string {
  return `${apiBaseUrl}/v1/investigations/${encodeURIComponent(caseId)}/views${tail}`;
}

async function send(url: string, bearerToken: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${bearerToken}`, "Content-Type": "application/json" },
  });
}

async function bodyOf(response: Response): Promise<Record<string, unknown>> {
  return ((await response.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
}

function unreachable(err: unknown): string {
  return `The server could not be reached: ${err instanceof Error ? err.message : String(err)}`;
}

/** Opens a view now: what this reader may see of it, and a count of what it could not show. */
export async function openView(apiBaseUrl: string, bearerToken: string, caseId: string, viewId: string): Promise<Opened> {
  try {
    const response = await send(viewsUrl(apiBaseUrl, caseId, `/${encodeURIComponent(viewId)}`), bearerToken);
    if (response.ok) return { ok: true, opened: (await response.json()) as CaseViewOpened };
    const body = await bodyOf(response);
    if (response.status === 409 && body.error === "limit_exceeded") {
      return { ok: false, kind: "limit_exceeded", wouldBe: body as unknown as LimitExceeded };
    }
    if (response.status === 404) return { ok: false, kind: "not_found" };
    return { ok: false, kind: "failed", message: `The view could not be opened (${response.status}). Try again.` };
  } catch (err) {
    return { ok: false, kind: "failed", message: unreachable(err) };
  }
}

/** How many of a view's items it could not show, in words that never say why (ADR-144 decision 2). */
export function missingNote(missing: number): string | null {
  if (missing <= 0) return null;
  return `${missing} item${missing === 1 ? "" : "s"} in this view could not be shown`;
}
