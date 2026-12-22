/**
 * The Studio's Sources page's words and the plain logic they read from (slice IS5b1; scenario SN), re-expressed from the React place
 * (`apps/workspace/src/ingest/studio/SourcesTab.tsx`) for the GOV.UK tree's page. Nothing here is a page or a call: a word, or a
 * function from what the Conduit answered to words, so each is a test's to read.
 */

/** A registered source as `SourceTable` (`packages/schemas/sources.py`) serialises it: the fields the table draws. */
export interface SourceRow {
  id: string;
  name: string;
  location: string;
  handling: Record<string, unknown>;
  legal_basis: string | null;
  version: number;
  /** Its refresh as the source's own record holds it (batch 1, slice 7: a column of the table); absent for an older answer. */
  refresh?: { trigger?: unknown; pattern?: unknown; paused?: unknown; paused_reason?: unknown };
}

export const SOURCES_WORDS = {
  // Hand-off 057 (v9 studio.html, Sources): the page headed "Data sources" (its h1 is the title's own words), introduced in v9's words;
  // the table's caption the screen reader's alone, the h1 already saying it.
  title: "Load data · Data sources",
  caption: "Data sources",
  intro: "A source is declared once and can feed any number of pipelines.",
  // Refresh since batch 1, slice 7 (the design's "every source shows its columns, marking and refresh in one table"); the columns
  // themselves are each source's profile, on its own page.
  // The prototype's table (hand-off 058, the owner's ruling on p46): Source, File, Columns, Marking, Refresh, and a last column that is a
  // Register button for a file no source reads and a Registered tag for one that has a source. The legal basis and the version are on each
  // source's own page. Columns are the profile's, read for one source on its own page (a read for every row would read every file).
  // Hand-off 057: v9's five columns, the file under the source's name (no File column: it pushed the table past the column at 1024),
  // and the last headed State, as v9 heads it.
  columns: ["Source", "Columns", "Marking", "Refresh", "State"],
  columnsLink: "See the columns",
  /** A file no source reads has no columns, marking or refresh yet: they are said when it is registered. */
  notYet: "Not registered yet",
  /** A cell with nothing to say yet (an unregistered file's Marking and Refresh): the dash itself, as Nunjucks reads no "\u" escape (hand-off 046). */
  blank: "—",
  register: "Register",
  registered: "Registered",
  refreshByHand: "By hand",
  refreshWatched: (pattern: string) => `When a file matching ${pattern} arrives`,
  refreshPaused: (why: string | null) => (why ? `Paused: ${why}` : "Paused"),
  noSources: "No source is registered for this dataset yet.",
  noDataset: "No dataset is open, so there are no sources to show.",
  unreadable: "The sources could not be read. Try again in a few minutes.",
  refusedWhat: "Reading the sources",
  notMarked: "not marked",
  noBasis: "not given",
} as const;

/** The file a source reads, as the screen names it: its location's last part (`sourceName`, `inspector/sourceLocator.ts`). */
export function fileOf(location: string): string {
  const parts = location.split(/[\\/]/);
  return parts.length > 1 ? parts[parts.length - 1] || location : location;
}

/** The source's marking: its handling's classification, which is the handling scheme's own word, or "not marked". */
export function markingOf(row: SourceRow): string {
  const c = row.handling["classification"];
  return typeof c === "string" && c !== "" ? c : SOURCES_WORDS.notMarked;
}

export function basisOf(row: SourceRow): string {
  return row.legal_basis !== null && row.legal_basis !== "" ? row.legal_basis : SOURCES_WORDS.noBasis;
}

const isText = (value: unknown): value is string => typeof value === "string";

/**
 * The answer as a list of sources, or `undefined` when it is not one whole: every source must carry every field the table draws, of
 * its kind, so no row is ever drawn in part (rule 2) and a missing field is never read as "not marked" or "not given".
 */
export function readSources(value: unknown): SourceRow[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const rows: SourceRow[] = [];
  for (const item of value as unknown[]) {
    if (typeof item !== "object" || item === null) return undefined;
    const s = item as Record<string, unknown>;
    if (!isText(s["id"]) || !isText(s["name"]) || !isText(s["location"])) return undefined;
    if (!("legal_basis" in s) || !(s["legal_basis"] === null || isText(s["legal_basis"]))) return undefined;
    if (typeof s["handling"] !== "object" || s["handling"] === null || Array.isArray(s["handling"])) return undefined;
    if (typeof s["version"] !== "number" || !Number.isInteger(s["version"])) return undefined;
    rows.push({
      id: s["id"],
      name: s["name"],
      location: s["location"],
      handling: s["handling"] as Record<string, unknown>,
      legal_basis: s["legal_basis"] as string | null,
      version: s["version"],
      ...(typeof s["refresh"] === "object" && s["refresh"] !== null && !Array.isArray(s["refresh"]) ? { refresh: s["refresh"] as NonNullable<SourceRow["refresh"]> } : {}),
    });
  }
  return rows;
}
