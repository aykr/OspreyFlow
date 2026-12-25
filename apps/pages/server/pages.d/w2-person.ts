/**
 * W2's page (0.7.7, hand-off 014), gathered after the base list (`../allPages.ts`):
 *
 *   /cases/person   a person's records across the cases the reader may open, opened from a search result (`../person.ts`; FUNCTIONS
 *                   row `person`, in `functions.d/w2-person.yaml`)
 */
import type { PageModule } from "../pages.js";
import { personPage } from "../person.js";

export const pages: readonly PageModule[] = [personPage];
