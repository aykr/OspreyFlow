/**
 * Cloud storage and other services' words (hand-off 065, the owner's yes of 14 December 2026; scenario CS), the prototype's leaf of
 * Load data's Data sources. A read-only page of the services an administrator has declared: nothing here is a page or a call.
 * Access keys are the owner's write-only rule: set, replaced and removed in Admin › Connections, never shown back, never asked here.
 */
export const CLOUD_STORAGE_WORDS = {
  title: "Load data · Cloud storage and other services",
  intro: "Only services your administrator has declared can be reached. Anything else is refused before any request is made.",
  caption: "Declared services",
  columns: ["Service", "Kind"],
  empty: "No service has been declared yet.",
  noDataset: "No dataset is open, so there are no services to show.",
  unreadable: "The declared services could not be read. Try again in a few minutes.",
  refusedWhat: "Reading the declared services",
  keysLead: "Access keys are set, replaced and removed by an administrator in ",
  adminLink: "Admin › Connections",
  keysTail: ". A key is never shown back.",
} as const;

/** A connection's kind as the page says it (`ConnectionKind`, `packages/schemas/sources.py`); a kind it does not know is said as the read has it. */
const KINDS: Record<string, string> = {
  files: "Files in the ingest folder",
  sql: "Database",
  api: "Web service (API)",
  json: "JSON service",
  s3: "Cloud storage (S3)",
  athena: "Cloud query service (Athena)",
};
export const kindWords = (kind: string): string => KINDS[kind] ?? kind;
