/**
 * The Reports pages' tree (slice GR3c; 0.7.5 batch 9, part T): every Reports page draws Rules and alerts' one tree
 * (`views/rulesAndAlertsNav.ts`), its own leaf current, its Reports leaves as FC12 draws the Reports places (relay 14:41, Q-F2):
 * Reports (the canvas list), Figures, Trends, Published and Data feeds, in the final prototype's order and words, each with
 * the case. No pack is named anywhere (R124: report packs are gone).
 *
 * **Presentation only, never a gate.** A Reports leaf is drawn when its page is in the service's page list for this tree (so a later
 * part that adds a place's page adds no line here) **and** the person's rights (`GET /v1/me/rights`) hold the place's right, as
 * React's tabs did (`apps/workspace/src/rights/visibility.ts`: `canBuildTrends`, `canReadPublished`, `canReadDataFeeds`); Reports
 * asks `investigate`, as its route does. Every place's route still asks its own right ("Not a gate", `services/api/app.py`, `my_rights_route`).
 * Figures is always drawn. Rights that cannot be read are no rights: Figures alone (the brief's question 3 (a)), where React
 * offers every tab while its rights are unknown; a page offers nothing it may be refused. The tree's Alert rules and Alerts leaves are
 * drawn where their pages are served, as on every page of the place.
 */

import type { Conduit } from "../conduit.js";
import { atLeast, levelOfPerson, mayDo, rightsOfPerson } from "../mayDo.js";
import { canvasHref } from "./reportCanvasWords.js";
import { REPORTS_LEAVES, leafHref } from "./rulesAndAlertsNav.js";
import type { LeafId, PlaceTree } from "./rulesAndAlertsNav.js";

/**
 * The Reports frame (hand-off 088 item 3; v9 `reports.html`): over every Reports tab, the case's name as a caption, the page's one h1
 * "Reports" with "Create a new report" on the right of its row, then the tabs, then the tab's own h2 (`reports-parts.njk`'s
 * `reportsFrame`). v9's words.
 */
export const REPORTS_FRAME_WORDS = { title: "Reports", create: "Create a new report" } as const;

/** Create a new report: the Reports tab's existing create form (a POST to the list with `action=create`), offered on every tab. */
export interface CreateOffer {
  text: string;
  action: string;
}

/**
 * Create a new report, for one who may make a report and for no one else (D-225: hidden, not disabled): the rights the create route asks
 * (`services/api/app.py` `_CHANGE_DOSSIERS`: `record_assessment` and `investigate`) and an Editor's level on the case
 * (`InvestigationEditorDep`), read through `mayDo.ts`, this request's own reads reused. Unread: no offer. Presentation only: the route
 * refuses whoever it refuses all the same.
 */
export async function createOffer(conduit: Conduit, caseId: string): Promise<CreateOffer | undefined> {
  const held = await rightsOfPerson(conduit);
  if (held === "ended" || !mayDo(held, "record_assessment", "investigate")) return undefined;
  const level = await levelOfPerson(conduit, caseId);
  return level !== "ended" && atLeast(level, "editor") ? { text: REPORTS_FRAME_WORDS.create, action: canvasHref(caseId) } : undefined;
}

/** The Reports places as the frame draws them: the tab row, and Create where it is offered. */
export type ReportsPlaces = PlaceTree & { frameTitle: string; create?: CreateOffer };

/** The Reports places: each leaf's id, words, path and the right it needs (`null` for Figures). */
export const REPORTS_PLACES = REPORTS_LEAVES;

/**
 * Where a refusal for want of a right sends the person (0.7.5 batch 4, REQ-044): Help's list of the rights, each with what it lets a person
 * do. A Reports page's refusal names the right and says to ask an administrator (`rightNeededWords.ts`); it links to no case, so it reads
 * the same whatever case was asked for (rule 3).
 */
export const RIGHT_HELP = { text: "See what each right lets you do", href: "/help/roles#help-rights" } as const;

/** The rights of `GET /v1/me/rights`'s body, or `undefined` when it is not the route's (`{"rights": [<text>, ...]}`). */
export function rightsOf(body: unknown): ReadonlySet<string> | undefined {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return undefined;
  const rights = (body as Record<string, unknown>)["rights"];
  return Array.isArray(rights) && rights.every((r) => typeof r === "string") ? new Set(rights as string[]) : undefined;
}

/**
 * The tree for a person on the Reports page `current`, for `caseId`: Figures always; each other Reports leaf where its page is served
 * (`served`, the tree's page paths) and `rights` hold its right. `rights` `undefined` (not read) draws no Reports leaf but Figures.
 */
/**
 * A case's Reports pages as a tab row (the final prototype's `reports` screen; owner, 5 December 2026, 14:55: Reports belongs to the case,
 * under Analyse networks, not to Rules and alerts): Figures always, and each other page where it is served and the person's rights hold its
 * right (rights unread: Figures alone); the current page always, said and not linked.
 */
export function placesFor(served: ReadonlySet<string>, rights: ReadonlySet<string> | undefined, caseId: string, current: LeafId, create?: CreateOffer): ReportsPlaces {
  const items = REPORTS_LEAVES.filter((l) => l.id === current || l.right === null || (served.has(l.path) && rights?.has(l.right) === true)).map((l) => ({
    text: l.text,
    href: l.id === current ? null : leafHref(l, caseId),
    current: l.id === current,
  }));
  return { label: "Reports", layout: "tabs", title: "", caption: "", groups: [{ heading: "Reports", items }], frameTitle: REPORTS_FRAME_WORDS.title, ...(create === undefined ? {} : { create }) };
}
