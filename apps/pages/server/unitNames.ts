// D-208, the owner's ruling on D-191 (option a): a page that names a unit shows its display name. The page collects the unit keys it
// names and asks `GET /v1/units/display-names` once, for those keys alone; the Conduit answers each by its display name, or by itself
// (none set, not on the list, or a reader with no role). A key the answer leaves out, or a read that fails, is shown as itself, as every
// page showed a unit before D-191: the key is never hidden, only worded.

import type { Conduit, Reply } from "./conduit.js";
import { ConduitUnreachable, v1 } from "./conduit.js";

// Made by `v1`, as every Conduit path an Admin section reaches is (`test_admin_sections.py`'s walk).
export const UNIT_NAMES_PATH = v1("units", "display-names");
/** The Conduit's own bound on one read (`org_units.DISPLAY_NAMES_MOST`); a page naming more asks in turns of this many. */
export const UNIT_NAMES_MOST = 200;

/** What a page shows for each unit key: its display name where the Conduit gave one, else the key itself. */
export interface UnitNames {
  shown(key: string | null | undefined): string;
}

/** The answer's names, each a key's string to a string; anything else in it is not read. */
export function namesOf(json: unknown): Map<string, string> {
  const names = new Map<string, string>();
  const body = json as { names?: unknown } | null;
  if (body === null || typeof body !== "object" || typeof body.names !== "object" || body.names === null) return names;
  for (const [key, value] of Object.entries(body.names as Record<string, unknown>)) if (typeof value === "string" && value.trim() !== "") names.set(key, value);
  return names;
}

/** Each unit as itself: what a page shows when it cannot ask, or has nothing to ask about. */
export const AS_KEYS: UnitNames = { shown: (key) => key ?? "" };

/** A page's unit names: one read for the keys it names (blank ones left out, each once), in turns of `UNIT_NAMES_MOST`. */
export async function unitNamesFor(conduit: Conduit | undefined, keys: Iterable<string | null | undefined>): Promise<UnitNames> {
  const asked = [...new Set([...keys].filter((k): k is string => typeof k === "string" && k.trim() !== ""))];
  if (conduit === undefined || asked.length === 0) return AS_KEYS;
  const names = new Map<string, string>();
  for (let from = 0; from < asked.length; from += UNIT_NAMES_MOST) {
    const turn = asked.slice(from, from + UNIT_NAMES_MOST);
    let reply: Reply | undefined;
    try {
      reply = await conduit({ path: UNIT_NAMES_PATH, query: { unit: turn } });
    } catch (error) {
      if (!(error instanceof ConduitUnreachable)) throw error;
    }
    if (reply?.status !== 200) continue;
    for (const [key, value] of namesOf(reply.json)) if (turn.includes(key)) names.set(key, value);
  }
  return { shown: (key) => (key ? (names.get(key) ?? key) : "") };
}

/** The names an Admin page already holds: `GET /v1/admin/units`' answer (each unit's `name` and `display_name`), read for the same
 * words, with no second read. A unit not on that list, or an answer of another shape, is shown as its key. */
export function unitNamesFromList(json: unknown): UnitNames {
  const names = new Map<string, string>();
  const units = (json as { units?: unknown } | null)?.units;
  if (Array.isArray(units)) {
    for (const row of units as unknown[]) {
      const r = row as { name?: unknown; display_name?: unknown } | null;
      if (typeof r?.name === "string" && typeof r.display_name === "string" && r.display_name.trim() !== "") names.set(r.name, r.display_name);
    }
  }
  return { shown: (key) => (key ? (names.get(key) ?? key) : "") };
}
