// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Id = string;
export type Name = string;
export type Type = string;
export type Names = ReadName[];
export type More = number;

/**
 * What a question read, by name (ADR-098 Amendment 16, PROPOSED): the other items first, then
 * the Documents, each by name, the first `READ_NAMES_SHOWN` of them (`services/api/questions.py`),
 * and how many more. Worked out each time the answer is sent, as the reader, from the reads the
 * question's material came from, so an item they may not see is neither named nor counted (rule
 * 3), and the rest is said, never cut silently (rule 2). Never stored.
 */
export interface ReadNames {
  names: Names;
  more: More;
  [k: string]: unknown;
}
/**
 * One thing a question read, as the reader may see it now (ADR-098 Amendment 16, PROPOSED).
 */
export interface ReadName {
  id: Id;
  name: Name;
  type: Type;
  [k: string]: unknown;
}
