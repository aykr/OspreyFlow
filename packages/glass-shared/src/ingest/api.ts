// Fetch wrappers for `/v1/ingest/*` and `/v1/handling-scheme`
// (`services/api/app.py`) — mirrors `site/api.ts`'s convention exactly.
// `ConnectorCatalogueEntry`/`ConnectDraftInput`/`StudioRecipeDraft` are
// generated from `packages/schemas/ingest.py`; `HandlingScheme` is not —
// it lives in `packages/ontology/handling.py`, outside the schemas
// package's generated-types registry, so it is hand-typed here the same
// way `Site` is hand-typed (Conduit-local metadata, not something this
// project generates a type for).
import type {
  ConnectDraftInput,
  MapHandlingPreviewRequest,
  MapHandlingPreviewResult,
  RowTemplate,
  SourceProfile,
  StudioRecipeDraft,
  UnmappedField,
  PipelineGraph,
} from "../../../schemas/generated";

export interface HandlingCode {
  label: string;
  dissemination: "permitted" | "conditional" | "restricted";
}

export interface ActionCode {
  label: string;
  direct_action: boolean;
  originator_permission?: boolean;
}

export interface SanitisationCode {
  label: string;
  consult_originator: boolean;
}

export interface HandlingScheme {
  name: string;
  classification: string[];
  handling_codes: Record<string, HandlingCode>;
  /** The route always sends both (ADR-102 reads them); optional so a test's own scheme may omit
   * what it does not use. */
  action_codes?: Record<string, ActionCode>;
  sanitisation_codes?: Record<string, SanitisationCode>;
}

/** ADR-099 Amendment 3: a recipe and a source file are the dataset's, and since ADR-140 Amendment 25 they are asked of the
 * dataset, never a case. The connector and transform catalogues stay global. */
function studioDataset(apiBaseUrl: string, datasetId: string): string {
  return `${apiBaseUrl}/v1/datasets/${encodeURIComponent(datasetId)}`;
}

function authHeaders(bearerToken: string): HeadersInit {
  return { Authorization: `Bearer ${bearerToken}` };
}

async function parseOrThrow<T>(response: Response, action: string): Promise<T> {
  if (!response.ok) {
    throw new Error(`${action} failed: ${response.status}`);
  }
  return (await response.json()) as T;
}

/** Owner ruling R6, 27 September 2026 — one entry in the deployment's ingest root. The analyst
 * picks one of these instead of typing a path, which is the whole point: in a rendered
 * deployment there is no path they could have typed that the Conduit can read. */
export interface IngestSourceFile {
  name: string;
  source_location: string;
  size_bytes: number;
  modified_at: number;
  /** True for a file the analyst uploaded from the browser (ADR-067), false for one an operator
   * placed in the ingest folder. */
  uploaded?: boolean;
}

export interface IngestSourceListing {
  root: string;
  files: IngestSourceFile[];
}


/** The file types the server accepts for upload (`services/api/ingest_sources.py`'s
 * `UPLOAD_EXTENSIONS`), handed to the system file picker so it only offers files the server will
 * take. The server remains the authority; this only saves an analyst a refusal. */
export const UPLOAD_ACCEPT = [
  ".csv", ".tsv", ".txt", ".json", ".xml", ".xlsx",
  ".pdf", ".docx", ".rtf", ".eml", ".msg", ".html", ".htm",
  ".jpg", ".jpeg", ".png", ".tif", ".tiff", ".heic",
  ".wav", ".mp3", ".m4a", ".mp4",
  ".zip", ".tar", ".gz", ".tgz",
].join(","); // prettier-ignore


/** Thrown by `createDraft`/`updateDraft` on a 403, so the screen can tell
 * "you don't hold the role" apart from any other failure. */
export class ForbiddenError extends Error {}

async function parseDraftOrThrow(response: Response, action: string): Promise<StudioRecipeDraft> {
  if (response.status === 403) {
    throw new ForbiddenError(`${action}: principal lacks the required studio role`);
  }
  // ADR-127 Amendment 2: a source whose declared units or marking columns cannot stand is refused
  // with the cause in `detail` (coded, or FastAPI's validation list); the analyst reads that
  // sentence, not a bare status.
  if (response.status === 422) {
    let cause: string | null = null;
    try {
      const body = (await response.json()) as { error?: unknown; detail?: unknown; problems?: unknown };
      if (body.error === "source_declarations_invalid" && typeof body.detail === "string") cause = body.detail;
      // ADR-127 decision 5: a `deduplicate` key the source cannot stand names each problem; the
      // author reads those words as the server said them.
      else if (body.error === "recipe_rule" && Array.isArray(body.problems)) {
        const problems = body.problems.filter((p): p is string => typeof p === "string");
        if (problems.length > 0) cause = problems.join(" ");
      }
      // FastAPI's own list, for a body `ConnectDraftInput` refuses before the route runs.
      else if (Array.isArray(body.detail)) {
        const first = (body.detail[0] as { msg?: unknown } | undefined)?.msg;
        if (typeof first === "string" && first) cause = first;
      }
    } catch {
      // Not a JSON body; the status line below is all there is to say.
    }
    throw new Error(cause ?? `${action} failed: ${response.status}`);
  }
  return parseOrThrow(response, action);
}

export async function createDraft(
  apiBaseUrl: string,
  bearerToken: string,
  datasetId: string,
  input: ConnectDraftInput,
): Promise<StudioRecipeDraft> {
  const response = await fetch(`${studioDataset(apiBaseUrl, datasetId)}/ingest/recipes`, {
    method: "POST",
    headers: { ...authHeaders(bearerToken), "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseDraftOrThrow(response, "POST /v1/ingest/recipes");
}

export async function updateDraft(
  apiBaseUrl: string,
  bearerToken: string,
  datasetId: string,
  recipeId: string,
  input: ConnectDraftInput,
): Promise<StudioRecipeDraft> {
  const response = await fetch(`${studioDataset(apiBaseUrl, datasetId)}/ingest/recipes/${recipeId}`, {
    method: "PATCH",
    headers: { ...authHeaders(bearerToken), "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseDraftOrThrow(response, "PATCH /v1/ingest/recipes/{id}");
}


/** Thrown by `fetchProfile` on any non-2xx response, carrying the typed
 * `error` code `services/api/app.py`'s exception handlers attach —
 * `recipe_not_ready_for_profile`, `connector_not_available`,
 * `source_unreadable` or `source_handling_incomplete` — so the Profile
 * screen can show the analyst what actually went wrong rather than a bare
 * HTTP status. */
export class ProfileError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The sentence a refusal carries: `detail`, or `message` (the ADR-127 refusals — a changed
 * `deduplicate`, a run already in progress — say theirs in `message`), else `fallback`. */
function causeOf(body: { detail?: unknown; message?: unknown; problems?: unknown }, fallback: string): string {
  if (typeof body.detail === "string" && body.detail) return body.detail;
  // ADR-112 Amendment 8: a refusal of an expert step says why in `problems`.
  if (Array.isArray(body.problems) && typeof body.problems[0] === "string") return body.problems.join(" ");
  if (typeof body.message === "string" && body.message) return body.message;
  return fallback;
}

async function parseCodedErrorOrThrow<T>(response: Response, action: string): Promise<T> {
  if (!response.ok) {
    let body: { error?: unknown; detail?: unknown; message?: unknown; problems?: unknown } = {};
    try {
      body = await response.json();
    } catch {
      // Not a JSON error body — fall through with the generic detail below.
    }
    // A right the route needs comes back inside `detail` (`require_right`'s 403), not at the top.
    const nested = typeof body.detail === "object" && body.detail !== null ? (body.detail as { error?: unknown }).error : undefined;
    const code = typeof body.error === "string" ? body.error : typeof nested === "string" ? nested : "unknown_error";
    throw new ProfileError(code, causeOf(body, `${action}: ${response.status}`));
  }
  return (await response.json()) as T;
}

export async function fetchProfile(
  apiBaseUrl: string,
  bearerToken: string,
  datasetId: string,
  recipeId: string,
): Promise<SourceProfile> {
  const response = await fetch(`${studioDataset(apiBaseUrl, datasetId)}/ingest/recipes/${recipeId}/profile`, {
    headers: authHeaders(bearerToken),
  });
  return parseCodedErrorOrThrow(response, "GET /v1/ingest/recipes/{id}/profile");
}

// --- Map (09_INGEST_STUDIO.md §4) -------------------------------------------


export async function previewHandling(
  apiBaseUrl: string,
  bearerToken: string,
  datasetId: string,
  recipeId: string,
  request: MapHandlingPreviewRequest,
): Promise<MapHandlingPreviewResult> {
  const response = await fetch(`${studioDataset(apiBaseUrl, datasetId)}/ingest/recipes/${recipeId}/map/handling-preview`, {
    method: "POST",
    headers: { ...authHeaders(bearerToken), "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  return parseCodedErrorOrThrow(response, "POST /v1/ingest/recipes/{id}/map/handling-preview");
}

/** Thrown by `updateRowTemplate` on a 403 (missing role) or 422
 * (`handling_loosened` — an element's override loosened the source-level
 * marking, `09_INGEST_STUDIO.md` §3/§4). */
export class RowTemplateSaveError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function updateRowTemplate(
  apiBaseUrl: string,
  bearerToken: string,
  datasetId: string,
  recipeId: string,
  rowTemplate: RowTemplate,
  unmappedFields: UnmappedField[],
): Promise<StudioRecipeDraft> {
  const response = await fetch(`${studioDataset(apiBaseUrl, datasetId)}/ingest/recipes/${recipeId}/row-template`, {
    method: "PUT",
    headers: { ...authHeaders(bearerToken), "Content-Type": "application/json" },
    body: JSON.stringify({ row_template: rowTemplate, unmapped_fields: unmappedFields }),
  });
  if (response.status === 403) {
    throw new RowTemplateSaveError("forbidden", "principal lacks the required studio role");
  }
  if (!response.ok) {
    let body: { error?: unknown; detail?: unknown; problems?: unknown } = {};
    try {
      body = await response.json();
    } catch {
      // Not a JSON error body — fall through with the generic detail below.
    }
    const code = typeof body.error === "string" ? body.error : "unknown_error";
    // ADR-081 step D: the recipe rules name each problem; the analyst reads those words.
    const problems = Array.isArray(body.problems)
      ? body.problems.filter((p): p is string => typeof p === "string")
      : [];
    const detail =
      problems.length > 0
        ? problems.join(" ")
        : typeof body.detail === "string"
          ? body.detail
          : `PUT /v1/ingest/recipes/{id}/row-template: ${response.status}`;
    throw new RowTemplateSaveError(code, detail);
  }
  return (await response.json()) as StudioRecipeDraft;
}

// --- Verify (09_INGEST_STUDIO.md §5) ----------------------------------------


// --- Checks on load (ADR-133 decision 6, stage (d); 09_INGEST_STUDIO.md §5a) ---------------------



// --- Publish (09_INGEST_STUDIO.md §6) ---------------------------------------

/** Same coded-error shape as the rest of the studio's fetch wrappers —
 * `studio_recipe_not_verified` (Verify hasn't passed since the last edit),
 * `studio_recipe_not_a_draft`, `studio_recipe_cannot_version`,
 * `recipe_not_runnable` (§6: a `flagged`/`draft`/`superseded` recipe can't
 * be run), or a 403 for a role the principal doesn't hold. */
export class StudioActionError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}


/** ADR-108 phase B: what the pipeline save answers — the draft, or every problem in words. */
export type PipelineSaveOutcome =
  | { kind: "saved"; draft: StudioRecipeDraft }
  | { kind: "invalid"; problems: string[] };

export async function savePipeline(
  apiBaseUrl: string,
  bearerToken: string,
  datasetId: string,
  recipeId: string,
  pipeline: PipelineGraph,
): Promise<PipelineSaveOutcome> {
  const response = await fetch(
    `${studioDataset(apiBaseUrl, datasetId)}/ingest/recipes/${recipeId}/pipeline`,
    {
      method: "PUT",
      headers: { ...authHeaders(bearerToken), "Content-Type": "application/json" },
      body: JSON.stringify(pipeline),
    },
  );
  return pipelineSaveOutcome(response, "PUT /v1/ingest/recipes/{id}/pipeline");
}

/** The save's refusals in words: the gate's (422 `pipeline_invalid`), or an expert step changed
 * without `write_sql_transforms` (403, ADR-140 decision 3). */
async function pipelineSaveOutcome(response: Response, what: string): Promise<PipelineSaveOutcome> {
  if (response.status === 422 || response.status === 403) {
    const body = (await response.json().catch(() => ({}))) as { error?: string; problems?: string[] };
    if (body.error === "pipeline_invalid" || (body.error === "right_required" && body.problems)) {
      return { kind: "invalid", problems: body.problems ?? [] };
    }
    throw new Error(`${what} failed: ${response.status}`);
  }
  return { kind: "saved", draft: await parseOrThrow(response, what) };
}


/** A SQL step's *Check SQL* (ADR-140 decision 12): the sandbox gate's words; nothing runs. */
export async function checkSql(
  apiBaseUrl: string,
  bearerToken: string,
  datasetId: string,
  recipeId: string,
  pipeline: PipelineGraph,
  step: string,
): Promise<string[]> {
  const response = await fetch(`${studioDataset(apiBaseUrl, datasetId)}/ingest/recipes/${recipeId}/sql-check`, {
    method: "POST",
    headers: { ...authHeaders(bearerToken), "Content-Type": "application/json" },
    body: JSON.stringify({ pipeline, step }),
  });
  const body = await parseOrThrow<{ problems?: string[] }>(response, "POST /v1/ingest/recipes/{id}/sql-check");
  return body.problems ?? [];
}


// --- ADR-110 decision 7: the structured schedule editor ------------------------------------------


