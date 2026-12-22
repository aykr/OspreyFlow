/**
 * The one rule for offering an action in the pages service (RR-1 F4; the owner's D-225 and D-228: hidden, not disabled): an action is
 * offered only when the person's rights, as read, hold every right it needs. Rights unread (`null` or `undefined`) or an action that
 * names no right: no. Pure, with no Conduit read, so Admin's section scan (`test_admin_sections.py`) sees no call in it; the reads are
 * `mayDo.ts`'s. An offer, never the control: the route refuses whoever it refuses all the same.
 */
import type { Right } from "@ospreyflow/glass-shared";

/** The person's rights: a set as read, or `null` when they could not be read. */
export type Held = ReadonlySet<string> | null;

/** Whether the person may be offered an action that needs every one of `rights`. Rights unread (`null` or `undefined`): no. */
export function mayDo(held: Held | undefined, ...rights: readonly Right[]): boolean {
  return held !== null && held !== undefined && rights.length > 0 && rights.every((right) => held.has(right));
}
