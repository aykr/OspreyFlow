/**
 * A refusal for want of a right, in words (0.7.5 batch 3, REQ-044; the F1 look of 2 December 2026, finding 3: a refusal shown as "Page not
 * found" tells a person who lacks a right that the page does not exist). Used by the timeline, document, ownership and assessment pages.
 *
 * Only a refusal that is about the person's rights is said this way: the Conduit's `403 {"detail": {"error": "right_required", "right":
 * "<right>"}}`, or a page's own read of `GET /v1/me/rights` that lacks the right a place needs. Either is true of the person whatever the
 * case, so saying it reveals nothing about a case or an item (rule 3). A 404 (no such case, or one the person may not see) stays the page
 * of a path nothing serves, byte for byte.
 *
 * A 403 for a case's level (`levelRequired`, 0.7.6 item 8.27; sol 096 walkthrough step 8.2) is said too, where a page's own mapping says
 * it (`server/rulesRefused.ts`): the Conduit answers it only for a case the person already holds a level on and so can open
 * (`services/api/investigations.py`'s `get_authorized`: no level at all is the 404), so naming the level needed tells them nothing they
 * cannot already see. Words only: the Conduit decided, and the page still does nothing.
 *
 * The words are drawn with the pack's `problem` component: what happened, what to do (ask an administrator), and a way on.
 */
import { rightName } from "./helpWords.js";

export const RIGHT_NEEDED_WORDS = {
  title: "You cannot do this",
  happened: (right: string, doing: string): string => `You need the right “${rightName(right)}” to ${doing}.`,
  todo: "Ask an administrator to give you the right, then try again.",
} as const;

/** The right a Conduit answer refuses for, when it is a `403` whose detail is `right_required` naming one; otherwise `undefined`. */
export function rightRequired(status: number, body: unknown): string | undefined {
  if (status !== 403 || typeof body !== "object" || body === null) return undefined;
  const detail = (body as Record<string, unknown>)["detail"];
  if (typeof detail !== "object" || detail === null) return undefined;
  const { error, right } = detail as Record<string, unknown>;
  return error === "right_required" && typeof right === "string" && /^[a-z][a-z_]*$/.test(right) ? right : undefined;
}

/** A case's level, as the Conduit names it (`AccessLevel`). */
export type CaseLevel = "viewer" | "editor" | "author";

const LEVEL_NAMES: Record<CaseLevel, string> = { viewer: "Viewer", editor: "Editor", author: "Author" };

/** A case's level, refused for, in words (0.7.6 item 8.27): the case's level needed, what the person was doing, and whom to ask. */
export const LEVEL_NEEDED_WORDS = {
  title: RIGHT_NEEDED_WORDS.title,
  happened: (level: CaseLevel, doing: string): string => `You need to be this case's ${LEVEL_NAMES[level]} to ${doing}.`,
  todo: (level: CaseLevel): string => `Ask the case's Author to give you the ${LEVEL_NAMES[level]} level, then try again.`,
  /** What the person was doing, where a page names nothing more particular. */
  doingOther: "do this",
} as const;

/** The Conduit's level denial (`InsufficientAccessError`'s words, `services/api/investigations.py`), whole and nothing else. */
const LEVEL_DENIAL = /^(viewer|editor|author) access is needed on this case; this account has (?:viewer|editor|author)$/;

/**
 * The case's level a Conduit answer refuses for, when it is a `403` whose `detail` is the Conduit's level denial word for word
 * (`_authorized_at`, `services/api/app.py`); otherwise `undefined`. Only a person holding some level on the case is ever answered so: a
 * case they hold none on, or one not there, is a 404, which this never reads.
 */
export function levelRequired(status: number, body: unknown): CaseLevel | undefined {
  if (status !== 403 || typeof body !== "object" || body === null) return undefined;
  const detail = (body as Record<string, unknown>)["detail"];
  if (typeof detail !== "string") return undefined;
  return (LEVEL_DENIAL.exec(detail)?.[1] as CaseLevel | undefined) ?? undefined;
}

/** The `problem` component's parameters for a right not held: what the person was doing, and where to go instead. */
export function rightNeeded(right: string, doing: string, next: { text: string; href: string }): { happened: string; todo: string; next: { text: string; href: string } } {
  return { happened: RIGHT_NEEDED_WORDS.happened(right, doing), todo: RIGHT_NEEDED_WORDS.todo, next };
}
