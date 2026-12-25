// The Alerts place's calls (`06_DECISIONS.md` ADR-109 phases A and B; `03_CONDUIT_MIDDLEWARE.md`
// §3.8a): the case team's alert queue and an alert's explanation, the triage actions, the case's
// typology rules, their audit, and the rows a failing pre-commit rule held. Every shape is the
// generated one, so a change on the server is a type error here, never a silent drift.
import type {
  AlertExplanation,
  OntologySchema,
} from "../../../schemas/generated";
import type { WorkingSetDelta } from "../workingset/models";

export type QueueFilter = "active" | "closed" | "all";
export type KindFilter = "all" | "typology" | "hotlist" | "monitor" | "analyst" | "drawn_watch";
/** ADR-146 decision 2: the queue's filters; *All* holds the suppressed alerts too (Amendment 1). */
export type QueueShow = "mine" | "team" | "unassigned" | "all";
export type SeverityFilter = "all" | "high" | "medium" | "low";

/** ADR-133 stage (a): what the queue is asked for. The server filters; the Glass never hides a row
 * it was sent. */
export interface QueueQuery {
  status: QueueFilter;
  kind?: KindFilter;
  severity?: SeverityFilter;
  show?: QueueShow;
  /** *Older than N days*: only those raised more than this many days ago. */
  olderThanDays?: number | null;
}

export function queueSearch(query: QueueQuery): string {
  const params = new URLSearchParams({ status: query.status });
  if (query.kind && query.kind !== "all") params.append("kind", query.kind);
  if (query.severity && query.severity !== "all") params.append("severity", query.severity);
  // *All* is the server's default, suppressed alerts included (ADR-146 Amendment 1).
  if (query.show && query.show !== "all") params.append("show", query.show);
  if (query.olderThanDays) params.append("older_than_days", String(query.olderThanDays));
  return params.toString();
}

export interface CanvasOutcome {
  delta: WorkingSetDelta;
  added_nodes: number;
  added_links: number;
}

function caseUrl(apiBaseUrl: string, investigationId: string, path: string): string {
  return `${apiBaseUrl}/v1/investigations/${encodeURIComponent(investigationId)}/${path}`;
}

/** Says, in words, why a call was refused — never a bare status. */
async function failure(response: Response, what: string): Promise<Error> {
  const body = (await response.json().catch(() => ({}))) as {
    error?: string;
    detail?: unknown;
    would_be?: number;
    cap?: number;
    cap_kind?: string;
  };
  const fmt = new Intl.NumberFormat("en-GB");
  if (body.error === "alert_moved_on") {
    return new Error("Someone else has already claimed or closed this alert.");
  }
  if (body.error === "limit_exceeded" && what !== "Previewing the rule") {
    return new Error(
      `Too many for the canvas: ${fmt.format(body.would_be ?? 0)} ${body.cap_kind ?? "nodes"} against a limit of ${fmt.format(body.cap ?? 0)}.`,
    );
  }
  if (body.error === "sentence_refused" && typeof body.detail === "string") {
    // ADR-133 decision 1: the server names the blank and says why, in words.
    return new Error(`${body.detail[0]?.toUpperCase() ?? ""}${body.detail.slice(1)}.`);
  }
  if (body.error === "limit_exceeded" && what === "Previewing the rule") {
    return new Error(
      `Too many to preview: the rule's subjects number ${fmt.format(body.would_be ?? 0)}, past the limit of ${fmt.format(body.cap ?? 0)}. Nothing was counted; narrow the sentence and preview again.`,
    );
  }
  // ADR-133 decision 7: the server says, in words, why a second person is needed.
  const own = body.detail as { error?: unknown; message?: unknown } | undefined;
  if (own && typeof own === "object" && own.error === "own_change" && typeof own.message === "string") {
    return new Error(own.message);
  }
  const refusal = body as { error?: string; message?: unknown };
  if (refusal.error === "rule_change_refused" && typeof refusal.message === "string") {
    return new Error(refusal.message);
  }
  if ((body.error === "assignment_refused" || body.error === "suppress_refused") && typeof body.detail === "string") {
    return new Error(body.detail);
  }
  // ADR-146 decision 7: *Raise an alert…* refused in words, naming only what was asked for.
  const raised = body.detail as { code?: unknown; message?: unknown } | undefined;
  if (raised && typeof raised === "object" && typeof raised.code === "string" && typeof raised.message === "string") {
    return new Error(raised.message);
  }
  if (body.error === "release_refused" && typeof body.detail === "string") {
    return new Error(`${body.detail[0]?.toUpperCase() ?? ""}${body.detail.slice(1)}.`);
  }
  // ADR-133 stage (c): a screening list refused or not found, in the server's own words.
  const said = body.detail as { message?: unknown; right?: unknown } | undefined;
  if (said && typeof said === "object" && typeof said.message === "string") {
    return new Error(`${said.message[0]?.toUpperCase() ?? ""}${said.message.slice(1)}.`);
  }
  if (response.status === 403 && said?.right === "load_screening_lists") {
    return new Error(`${what} needs the right to load screening lists.`);
  }
  if (response.status === 403) return new Error(`${what} needs a higher level in this case.`);
  if (response.status === 404) return new Error(`${what}: not found, or not yours to see.`);
  if (response.status === 422) return new Error(`${what}: some of what was entered was refused.`);
  return new Error(`${what} failed (${response.status}).`);
}

async function call<T>(
  url: string,
  bearerToken: string,
  what: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new Error("The server could not be reached.");
  }
  if (!response.ok) throw await failure(response, what);
  return (await response.json()) as T;
}

export interface AlertsApi {
  apiBaseUrl: string;
  bearerToken: string;
  investigationId: string;
}


export const explainAlert = (a: AlertsApi, alertId: string) =>
  call<AlertExplanation>(caseUrl(a.apiBaseUrl, a.investigationId, `alert-queue/${encodeURIComponent(alertId)}`), a.bearerToken, "Opening the alert");


// Held rows are the dataset's (WP-DS item 3, Q1): read and decided in Load data, through `/v1/datasets/{dataset}/held-rows…`,
// never through a case, so this client has none of them.

// --- rules written as sentences (ADR-133 decisions 1 and 3, stage (b)) ---------------------------

export const readOntology = (a: AlertsApi) =>
  call<OntologySchema>(`${a.apiBaseUrl}/v1/ontology`, a.bearerToken, "Reading the ontology");


// --- the rule editor: a declared dataset, draft, Test and Make live (ADR-146 decision 3) ----------



