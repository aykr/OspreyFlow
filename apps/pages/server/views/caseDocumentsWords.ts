/**
 * A case's documents list: the words and the strict reader of `GET /v1/investigations/{id}/documents` (0.7.5 group 4; the owner's word of
 * 13 December 2026). Each row is a Document the reader may see in the case, newest first; the page also draws the board's *Suggested from
 * documents* from the most recent few (`recentOf`). A row that is not the route's makes the whole list unreadable (rule 2), never a
 * shorter list. Nothing here is a call or a right.
 */

export const CASE_DOCUMENTS_WORDS = {
  title: (name: string): string => `Documents: ${name}`,
  heading: "Documents",
  hint: "The files and emails in this case that you may read, newest first. Open one to read it and to see what a read of it found.",
  caption: "The case's documents",
  columns: ["Document", "Kind", "Marking", "Added by", "Added"],
  unknownPerson: "Not known",
  untitled: "Untitled document",
  kinds: { text: "Text", image: "Picture", video: "Video" } as Record<string, string>,
  otherKind: "Document",
  empty: "There are no documents in this case that you can read yet.",
  add: "Add a file to the case",
  toCase: "Back to the case",
  unreadable: "The documents could not be read.",
  back: "Back to your cases",
} as const;

export interface CaseDocument {
  id: string;
  title: string | undefined;
  kind: string | undefined;
  addedAt: string;
  /** The marking in words, as the route sends it. */
  marking: string;
  /** Who added it, by name; nothing where the directory has none. */
  uploadedBy: string | undefined;
}

const isText = (v: unknown): v is string => typeof v === "string" && v !== "";
const isTextOrNull = (v: unknown): v is string | null | undefined => v === null || v === undefined || typeof v === "string";

/** The list as the route sends it, in its order; `undefined` when it is not the route's (rule 2). */
export function caseDocumentsOf(body: unknown): CaseDocument[] | undefined {
  if (!Array.isArray(body)) return undefined;
  const out: CaseDocument[] = [];
  const seen = new Set<string>();
  for (const row of body as unknown[]) {
    if (typeof row !== "object" || row === null || Array.isArray(row)) return undefined;
    const r = row as Record<string, unknown>;
    if (!isText(r["document_id"]) || seen.has(r["document_id"]) || !isTextOrNull(r["title"]) || !isTextOrNull(r["media_kind"])) return undefined;
    if (typeof r["added_at"] !== "string" || Number.isNaN(Date.parse(r["added_at"]))) return undefined;
    if (!isText(r["marking"]) || !isTextOrNull(r["uploaded_by"])) return undefined;
    seen.add(r["document_id"]);
    out.push({ id: r["document_id"], title: isText(r["title"]) ? r["title"] : undefined, kind: isText(r["media_kind"]) ? r["media_kind"] : undefined, addedAt: r["added_at"], marking: r["marking"], uploadedBy: isText(r["uploaded_by"]) ? r["uploaded_by"] : undefined });
  }
  return out;
}

/** What a document is called on a page: its title, else a plain word (never its id). */
export const nameOf = (d: CaseDocument): string => d.title ?? CASE_DOCUMENTS_WORDS.untitled;

/** The kind in words. */
export const kindOf = (d: CaseDocument): string => (d.kind !== undefined ? CASE_DOCUMENTS_WORDS.kinds[d.kind] : undefined) ?? CASE_DOCUMENTS_WORDS.otherKind;

/** The most recent `n` of a list the route sent newest first, in that order: the board's suggestions come from these alone. */
export const recentOf = (documents: readonly CaseDocument[], n: number): CaseDocument[] => documents.slice(0, n);

export const documentsHref = (caseId: string): string => `/cases/documents?case=${encodeURIComponent(caseId)}`;

/** A time as the case's pages say one: "7 December 2026" (UTC). */
export function dayOf(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
