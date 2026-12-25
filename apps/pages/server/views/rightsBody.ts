/**
 * The rights of `GET /v1/me/rights`'s body, read strictly. In the common layer (1b step 3): the Reports pages and the case pages
 * both read it, and neither is the other's (it was `reportsNav.ts`'s, which re-exports it).
 */

import { heldOf } from "../mayDo.js";

/** The rights of `GET /v1/me/rights`'s body, or `undefined` when it is not the route's (`{"rights": [<text>, ...]}`). */
export function rightsOf(body: unknown): ReadonlySet<string> | undefined {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return undefined;
  // S1 (0.7.7): a split whole is read as its parts, as the Conduit reads it (`mayDo.ts`' `heldOf`), which also refuses a body
  // that is not the route's.
  return heldOf(body) ?? undefined;
}
