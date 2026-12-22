/**
 * Whether the person's rights allow an action, for an Admin page that draws the action only to those whose rights allow it (D-225,
 * D-228: hidden, not disabled; RR-1 F4). One rule for every Admin section, server and template alike (the page hands templates
 * `mayDo(needed)` over the rights it read for the frame, `page.ts`):
 *
 *  - `needed` is the right, or every right, the action's route declares (its `require_right`), never a role's name;
 *  - rights that could not be read (`undefined`) allow nothing, as the frame offers no place then;
 *  - an action that names no right is no action this asks about: it allows nothing, so a missing right is never read as "free".
 *
 * An offer, never the control: the route refuses whoever it refuses all the same (ADR-145, "hiding is never the control").
 */
import type { Right } from "@ospreyflow/glass-shared";

import { mayDo as sharedMayDo } from "../offerRule.js";

export function mayDo(rights: readonly string[] | ReadonlySet<string> | undefined | null, needed: string | readonly string[]): boolean {
  // One rule for the whole pages service (RR-1 F4): the shared helper's, so Admin and the case pages cannot drift apart.
  const held = rights === undefined || rights === null ? null : "has" in rights ? rights : new Set(rights);
  return sharedMayDo(held, ...((typeof needed === "string" ? [needed] : needed) as readonly Right[]));
}
