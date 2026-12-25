// S1 (0.7.7; ADR-112 Amendment 19, proposed): a person's rights as the Conduit reads them since the split. A whole
// (`investigate`, `administer_system`) named in a rights answer is read as its parts, as `schemas.rights.rights_for`
// does; `investigate` is retired, and said of nobody, a holder of all nine parts included (adviser 029: every page asks
// the parts). The table is `splitRights.json`, written from the Python table by
// `tests/services/api/test_rights_split_line.py` and never edited by hand.

import split from "./splitRights.json" with { type: "json" };

const PARTS: Readonly<Record<string, readonly string[]>> = split.parts;
const KEPT: ReadonlySet<string> = new Set(split.kept);

/** The rights, each split whole read as its parts (kept itself only where the table keeps it). */
export function withParts(rights: Iterable<string>): string[] {
  const held = new Set<string>();
  for (const right of rights) {
    const parts = PARTS[right];
    if (parts === undefined) {
      held.add(right);
      continue;
    }
    for (const part of parts) held.add(part);
    if (KEPT.has(right)) held.add(right);
  }
  return [...held].sort();
}

/** The rights as a role holds them, for Admin › Roles' form (S1; adviser 030 row 1): each split whole read as its parts (kept itself only
 * where the table keeps it). Since adviser 029 `withParts` itself never says the derived `investigate`, so the two are one reading; kept by
 * this name for the form's callers. */
export function asParts(rights: Iterable<string>): string[] {
  return withParts(rights);
}

/** The split wholes no role may name (`investigate`): retired, read as their parts. */
export const RETIRED_WHOLES: readonly string[] = Object.keys(PARTS).filter((whole) => !KEPT.has(whole)).sort();
