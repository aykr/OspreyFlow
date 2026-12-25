// The inspector's two writes on an item (0.7.7 W8; controls 6 and 7, drawn and approved on 22 December):
//   6. *Add to the case*, on a person who shares an item's contacts: `POST …/nodes/{n}/shared-contacts/{o}/canvas?edge_type=…`
//      (Editor of the case, the graph's part, `work_graph`): the person, the contacts they share and the links among them, all or none.
//   7. *Confirm this item*, on an item a model found: `POST …/nodes/{n}/confirm` (Editor, the rights to confirm what a model found and to
//      investigate): the item drawn solid with the reader's name, and the judgements that relied on it flagged.
// Both are calls through the page service's `/v1` forwarder as the person (`X-CSRF-Token`, no credential in the browser): the Conduit
// decides (rules 3 and 4), nothing is filtered here. What each answer is said as is here, one sentence for every refusal the route can
// give, in the words the graph's other writes use where they have them (`EXPAND_WORDS`). What the routes add or change is drawn by the
// stream, never from an answer's body.
import { rightName, withParts } from "@ospreyflow/glass-shared";
import { EXPAND_WORDS, capSaid, limitOf } from "./liveExpand.js";

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const count = (n: number): string => new Intl.NumberFormat("en-GB").format(n);

export const WRITE_WORDS = {
  // Control 7, from the drawing.
  confirmThis: "Confirm this item",
  confirmQuestion: (name: string): string => `Confirm that ${name} is right?`,
  confirmSays: "You are saying you checked it against its source. It is then drawn as a solid item, with your name and today's date. Any judgement that relied on it is flagged for a second look.",
  confirmIt: "Confirm it",
  cancel: "Cancel",
  confirmed: (name: string): string => `Confirmed ${name}. Any judgement that relied on it is flagged for a second look.`,
  // Every refusal either route can give.
  ended: "Your sign-in has ended, so nothing was done. Sign in again and try again.",
  // S1-P: the pair's and the confirm's routes ask the graph's part (`work_graph`).
  graphNeeded: `This needs the right “${rightName("work_graph")}”, which your account does not hold. Ask an administrator to give it to you.`,
  confirmRightNeeded: "Confirming an item a model found needs the right to confirm what a model found, which your account does not hold. Ask an administrator to give it to you.",
  editorNeeded: EXPAND_WORDS.editorNeeded,
  gone: EXPAND_WORDS.gone,
  itemGone: "This item is no longer there, or you may not see it. Nothing was confirmed.",
  pairGone: (name: string): string => `${name}, or the item you chose, is no longer there, or you may not see it. Nothing was added.`,
  alreadyConfirmed: "This item is already confirmed, so nothing was changed. Someone may have confirmed it since you opened it.",
  composite: (what: string): string => `This case reads a combined dataset, which cannot be changed yet. ${what}`,
  tooManyShared: (name: string, atLeast: number | undefined): string =>
    `${name} shares ${atLeast === undefined ? "too many" : `at least ${count(atLeast)}`} contacts to place at once. Nothing was added.`,
  badLinkType: "That link type is not one this case can share contacts by. Nothing was added.",
  addFailed: (name: string, status: number): string => `Adding ${name} failed (${status}). Try again. Nothing was added.`,
  confirmFailed: (status: number): string => `Confirming failed (${status}). Try again. Nothing was changed.`,
  unreached: "The service could not be reached. Try again; nothing was done.",
  added: (name: string, items: number, links: number): string =>
    items === 0 && links === 0
      ? `${name} and what they share are in the case already. Nothing was added.`
      : `Added ${name} and the contacts they share: ${count(items)} ${items === 1 ? "item" : "items"} and ${count(links)} ${links === 1 ? "link" : "links"} placed. Case history records it.`,
} as const;

/** The route's refusal for want of a right (`require_right`: 403 `{"detail": {"error": "right_required", "right": …}}`): which right, or none. */
function rightOf(body: unknown): string | undefined {
  if (!isObject(body) || !isObject(body["detail"]) || body["detail"]["error"] !== "right_required") return undefined;
  return typeof body["detail"]["right"] === "string" ? body["detail"]["right"] : "";
}

const compositeWords = (body: unknown, what: string): string => (isObject(body) && typeof body["detail"] === "string" && body["detail"] !== "" ? body["detail"] : WRITE_WORDS.composite(what));

/** What a pair's answer is said as: the sentence, and whether it was added. */
export function pairSaid(status: number, body: unknown, name: string): { done: boolean; says: string } {
  const no = (says: string): { done: false; says: string } => ({ done: false, says });
  if (status === 401) return no(WRITE_WORDS.ended);
  if (status === 403) return no(rightOf(body) !== undefined ? WRITE_WORDS.graphNeeded : WRITE_WORDS.editorNeeded);
  if (status === 404) return no(isObject(body) && body["error"] === "node_not_found" ? WRITE_WORDS.pairGone(name) : WRITE_WORDS.gone);
  if (status === 409) {
    const cap = limitOf(body);
    if (cap) return no(`${capSaid(cap)} ${EXPAND_WORDS.nothingAdded}`);
    if (isObject(body) && body["error"] === "too_many_matches") return no(WRITE_WORDS.tooManyShared(name, typeof body["at_least"] === "number" ? body["at_least"] : undefined));
    if (isObject(body) && body["error"] === "composite_read_only") return no(compositeWords(body, EXPAND_WORDS.nothingAdded));
    return no(WRITE_WORDS.addFailed(name, status));
  }
  if (status === 422) return no(WRITE_WORDS.badLinkType);
  if (status === 200 && isObject(body) && typeof body["added_nodes"] === "number" && typeof body["added_links"] === "number") return { done: true, says: WRITE_WORDS.added(name, body["added_nodes"], body["added_links"]) };
  return no(WRITE_WORDS.addFailed(name, status));
}

/** What a confirm's answer is said as. */
export function confirmSaid(status: number, body: unknown, name: string): { done: boolean; says: string } {
  const no = (says: string): { done: false; says: string } => ({ done: false, says });
  if (status === 401) return no(WRITE_WORDS.ended);
  if (status === 403) {
    const right = rightOf(body);
    if (right === undefined) return no(WRITE_WORDS.editorNeeded);
    return no(right === "confirm_inferred" ? WRITE_WORDS.confirmRightNeeded : WRITE_WORDS.graphNeeded);
  }
  if (status === 404) return no(isObject(body) && body["error"] === "node_not_found" ? WRITE_WORDS.itemGone : WRITE_WORDS.gone);
  if (status === 409) {
    if (isObject(body) && body["error"] === "provenance_transition_invalid") return no(WRITE_WORDS.alreadyConfirmed);
    if (isObject(body) && body["error"] === "composite_read_only") return no(compositeWords(body, "Nothing was changed."));
    return no(WRITE_WORDS.confirmFailed(status));
  }
  if (status === 200 && isObject(body) && typeof body["node_id"] === "string") return { done: true, says: WRITE_WORDS.confirmed(name) };
  return no(WRITE_WORDS.confirmFailed(status));
}

const post = async (url: string, csrf: string, fetcher: Fetcher): Promise<{ status: number; body: unknown } | undefined> => {
  try {
    const answer = await fetcher(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: "{}" });
    return { status: answer.status, body: await answer.json().catch(() => undefined) };
  } catch {
    return undefined;
  }
};

const base = (caseId: string, nodeId: string): string => `/v1/investigations/${encodeURIComponent(caseId)}/nodes/${encodeURIComponent(nodeId)}`;

/** Control 6: adds the pair, and says what came of it. */
export async function addPair(input: { caseId: string; nodeId: string; otherId: string; edgeType: string; name: string; csrf: string; fetcher?: Fetcher }): Promise<{ done: boolean; says: string }> {
  const sent = await post(`${base(input.caseId, input.nodeId)}/shared-contacts/${encodeURIComponent(input.otherId)}/canvas?edge_type=${encodeURIComponent(input.edgeType)}`, input.csrf, input.fetcher ?? ((u, i) => fetch(u, i)));
  return sent === undefined ? { done: false, says: WRITE_WORDS.unreached } : pairSaid(sent.status, sent.body, input.name);
}

/** Control 7: confirms the item, and says what came of it. */
export async function confirmItem(input: { caseId: string; nodeId: string; name: string; csrf: string; fetcher?: Fetcher }): Promise<{ done: boolean; says: string }> {
  const sent = await post(`${base(input.caseId, input.nodeId)}/confirm`, input.csrf, input.fetcher ?? ((u, i) => fetch(u, i)));
  return sent === undefined ? { done: false, says: WRITE_WORDS.unreached } : confirmSaid(sent.status, sent.body, input.name);
}

/** Whether the reader is offered each write: control 6 for an Editor of the case who holds the graph's part (`work_graph`: the pair's
 * route, `POST …/shared-contacts/{other}/canvas`); control 7 for an Editor holding the rights to confirm what a model found and the
 * graph's part (`POST …/nodes/{id}/confirm`). Rights that could not be read offer neither (the route decides all the same). */
export function writesOffered(level: "viewer" | "editor" | "author" | undefined, held: readonly string[] | undefined): { share: boolean; confirm: boolean } {
  const editor = level === "editor" || level === "author";
  // S1 (0.7.7): a split whole is read as its parts, as the Conduit reads it.
  const parts = held === undefined ? undefined : withParts(held);
  const has = (right: string): boolean => parts !== undefined && parts.includes(right);
  return { share: editor && has("work_graph"), confirm: editor && has("work_graph") && has("confirm_inferred") };
}
