/**
 * *Take off this sketch* and *Take these off again*, the GOV.UK tree's boards page (0.7.7 W7; seat 2 030, the owner's yes of 23 December;
 * one new route, approved under D-379):
 *
 *   POST /cases/boards?case=<id>&board=<id>   action=take-off, node=<the item's id>[, links_go=yes, links_expected=<n>]
 *   POST /cases/boards?case=<id>&board=<id>   action=take-off-again[, links_go=yes, links_expected=<n>]
 *
 * One post is one `POST …/boards/{board}/references/take-off` as the person (`{node_ids, links_go, links_expected}`): items from the dataset, placed on the
 * sketch, taken off this sketch alone; the dataset, the case and the person's other sketches keep them (rule 6). Then `303` to the sketch,
 * which says what came of it once. The page counts nothing of its own: how many links go is the route's own 409 `links_would_go`.
 *
 * **Asked once.** The first post never lets a link go (`links_go` false). Where links drawn to it on this sketch would go, the route refuses
 * with their count and nothing is written; the page then asks, once, saying how many (the confirm step), and only that page's button sends
 * `links_go` true with `links_expected`, the count that page showed. The route refuses any other count now (409 `links_changed`: a link drawn
 * or withdrawn since, in another tab), nothing is written, and the page asks again with the new count: no link the person was not told of
 * is ever withdrawn. With no such link the first post (`links_expected` 0) takes it off.
 *
 * **Take these off again.** After *Show what is linked to it* placed items (`boardsExpand.ts` keeps their ids in the session, never in the
 * page), the sketch offers to take those items off again for as long as the sketch is unchanged since: the ids of its items and links, as
 * the route sends them (`BoardView.shape`), are the same as on the first view after the press. Any item or link placed, drawn, withdrawn or
 * taken off since, on this page or anywhere else, ends the offer (moving an item does not: what is on the sketch is the same). The post
 * reads the sketch again and checks this before it asks anything.
 *
 * Offered, and asked, only on a sketch the reader may draw on (`view.draw`), and for an item the sketch shows from the dataset (not drawn
 * on it, which keeps *Withdraw*): hidden, not disabled. An item the sketch no longer shows so is said in words, and nothing is asked.
 */
import type { DrawContext } from "./boardsDraw.js";
import { v1 } from "./conduit.js";
import { requestContext } from "./door.js";
import type { PageState } from "./door.js";
import type { Reply } from "./conduit.js";
import { BOARDS_WORDS, boardHref, boardsHref, cannotView } from "./views/boardsWords.js";
import type { BoardView } from "./views/boardsWords.js";

declare module "express-session" {
  interface SessionData {
    /** *Take these off again* (0.7.7 W7), sketch by sketch: what one *Show what is linked to it* placed, the sketch's `shape` on the first
     * view after it, and the words that view said. */
    takeOffAgain?: Record<string, { ids: string[]; shape: string | undefined; words: string }>;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function field(body: unknown, name: string): string | undefined {
  if (!isObject(body)) return undefined;
  const value = body[name];
  return typeof value === "string" ? value : undefined;
}

/** The sketch's key in the session: its case and its id. */
export const sketchKey = (caseId: string, boardId: string): string => `${caseId}\n${boardId}`;

/** The offer to take what one press placed off again, as the sketch's page draws it, or `undefined` once the sketch has changed since (the
 * offer is then forgotten). The first view after the press records the sketch's shape. */
export function takeOffAgainOffered(pageState: PageState, key: string, view: BoardView): { count: number; words: string } | undefined {
  const kept = pageState.get("takeOffAgain");
  const offer = kept?.[key];
  if (offer === undefined) return undefined;
  if (view.draw === undefined || offer.ids.length === 0) {
    delete kept?.[key];
    return undefined;
  }
  if (offer.shape === undefined) offer.shape = view.shape;
  else if (offer.shape !== view.shape) {
    delete kept?.[key];
    return undefined;
  }
  return { count: offer.ids.length, words: offer.words };
}

/** A refusal that is the route's own: its `error` at the top (`DrawingRefused`) or in `detail` (an `HTTPException`'s). */
const errorOf = (body: unknown): string | undefined => {
  if (!isObject(body)) return undefined;
  if (typeof body["error"] === "string") return body["error"];
  const detail = body["detail"];
  return isObject(detail) && typeof detail["error"] === "string" ? detail["error"] : undefined;
};

/** How many links the route said would go (`links_would_go`'s or `links_changed`'s `links`), or `undefined` when it is not that refusal. */
const linksSaid = (body: unknown, code: "links_would_go" | "links_changed"): number | undefined => {
  const detail = isObject(body) ? body["detail"] : undefined;
  if (!isObject(detail) || detail["error"] !== code) return undefined;
  const links = detail["links"];
  return typeof links === "number" && Number.isInteger(links) && links >= (code === "links_would_go" ? 1 : 0) ? links : undefined;
};

/** The person's answer the form carries: no yes (the first press: `links_expected` 0), or a yes with the count its page showed; `undefined`
 * for anything else, which is no form of this page. */
function answerOf(body: unknown): { go: boolean; expected: number } | undefined {
  const yes = field(body, "links_go");
  const count = field(body, "links_expected");
  if (yes === undefined) return count === undefined ? { go: false, expected: 0 } : undefined;
  if (yes !== "yes" || count === undefined || !/^\d{1,4}$/.test(count)) return undefined;
  return { go: true, expected: Number(count) };
}

/** The route's answer when it took them off: how many links went with them. */
const takenOff = (reply: Reply): number | undefined => {
  if (reply.status !== 200 || !isObject(reply.json)) return undefined;
  const { taken_off: takenOffIds, links_withdrawn: links } = reply.json;
  return Array.isArray(takenOffIds) && typeof links === "number" && Number.isInteger(links) && links >= 0 ? links : undefined;
};

/** What both posts answer to a refusal, in its own words; `true` when it was answered. `confirm` draws the confirm step for links. */
function refusal(ctx: DrawContext, reply: Reply, say: (words: string) => void, confirm: (links: number, changed: boolean) => void, asked: boolean): boolean {
  if (reply.status === 401) { ctx.ended(); return true; }
  const error = errorOf(reply.json);
  if (reply.status === 403) {
    // The sketch's creator is the only one offered it: for anyone else the route's own 403 is the missing page, as every write here says.
    if (error === "not_the_boards_creator") { ctx.notFound(); return true; }
    ctx.render(BOARDS_WORDS.takeOffCannot, cannotView(BOARDS_WORDS.takeOffCannot, reply.json, boardsHref(ctx.caseId)), 403);
    return true;
  }
  if (reply.status === 404) {
    if (error === "not_a_placed_reference") { say(BOARDS_WORDS.takeOffGone); return true; }
    ctx.notFound();
    return true;
  }
  if (reply.status === 409) {
    // Asked with the person's yes, the route never answers `links_would_go`; with none, never `links_changed`: an answer the page cannot read.
    const links = asked ? linksSaid(reply.json, "links_changed") : linksSaid(reply.json, "links_would_go");
    if (links !== undefined) { confirm(links, asked); return true; }
    if (error === "drawn_item") { say(BOARDS_WORDS.takeOffDrawn); return true; }
    if (error === "promoted") { say(BOARDS_WORDS.takeOffPromoted); return true; }
    if (error === "sent_back_first") { say(BOARDS_WORDS.takeOffVerified); return true; }
    if (error === "in_use") { say(BOARDS_WORDS.takeOffInUse); return true; }
    ctx.unreadable();
    return true;
  }
  return false;
}

/** `action=take-off`: one item from the dataset, by its id, off this sketch. */
export async function takeOffPost(ctx: DrawContext): Promise<void> {
  const node = field(ctx.req.body, "node") ?? "";
  if (node === "" || node === "." || node === ".." || node.includes("/")) return ctx.notFound();
  const answer = answerOf(ctx.req.body);
  if (answer === undefined) return ctx.notFound();
  const view = await ctx.read();
  if (view === undefined) return;
  if (view.draw === undefined) return ctx.notFound();
  const key = sketchKey(ctx.caseId, ctx.boardId);
  const back = boardHref(ctx.caseId, ctx.boardId);
  const say = (words: string, refused = false): void => {
    requestContext(ctx.req).pageState.set("boardSaid", { board: key, words, ...(refused ? { refused: true, title: BOARDS_WORDS.takeOffNotDone } : {}) });
    ctx.res.redirect(303, back);
  };
  const row = view.loaded.find((r) => r.id === node);
  if (row === undefined) return say(BOARDS_WORDS.takeOffGone, true);
  const reply = await ctx.ask({ method: "POST", path: v1("investigations", ctx.caseId, "boards", ctx.boardId, "references", "take-off"), json: { node_ids: [node], links_go: answer.go, links_expected: answer.expected } });
  if (reply === undefined) return ctx.unreadable();
  const confirm = (links: number, changed: boolean): void =>
    ctx.render(BOARDS_WORDS.takeOffConfirmTitle(row.label), { kind: "confirm-take-off", title: BOARDS_WORDS.takeOffConfirmTitle(row.label), changed: changed ? BOARDS_WORDS.takeOffLinksChanged : undefined, links: BOARDS_WORDS.takeOffConfirmLinks(links, false), button: BOARDS_WORDS.takeOffConfirmButton(links), here: back, action: "take-off", node, expected: String(links) });
  if (refusal(ctx, reply, (words) => say(words, true), confirm, answer.go)) return;
  const links = takenOff(reply);
  if (links === undefined) return ctx.unreadable();
  return say(BOARDS_WORDS.takeOffDone(row.label, links));
}

/** `action=take-off-again`: what the last *Show what is linked to it* placed, off this sketch, while the sketch is unchanged since. */
export async function takeOffAgainPost(ctx: DrawContext): Promise<void> {
  const answer = answerOf(ctx.req.body);
  if (answer === undefined) return ctx.notFound();
  const view = await ctx.read();
  if (view === undefined) return;
  if (view.draw === undefined) return ctx.notFound();
  const key = sketchKey(ctx.caseId, ctx.boardId);
  const back = boardHref(ctx.caseId, ctx.boardId);
  const say = (words: string, refused = false): void => {
    requestContext(ctx.req).pageState.set("boardSaid", { board: key, words, ...(refused ? { refused: true, title: BOARDS_WORDS.takeOffNotDone } : {}) });
    ctx.res.redirect(303, back);
  };
  const offer = requestContext(ctx.req).pageState.get("takeOffAgain")?.[key];
  const offered = takeOffAgainOffered(requestContext(ctx.req).pageState, key, view);
  if (offer === undefined || offered === undefined) return say(BOARDS_WORDS.takeOffChanged, true);
  const ids = [...offer.ids];
  const reply = await ctx.ask({ method: "POST", path: v1("investigations", ctx.caseId, "boards", ctx.boardId, "references", "take-off"), json: { node_ids: ids, links_go: answer.go, links_expected: answer.expected } });
  if (reply === undefined) return ctx.unreadable();
  const confirm = (links: number, changed: boolean): void =>
    ctx.render(BOARDS_WORDS.takeOffConfirmTitleMany(ids.length), { kind: "confirm-take-off", title: BOARDS_WORDS.takeOffConfirmTitleMany(ids.length), changed: changed ? BOARDS_WORDS.takeOffLinksChanged : undefined, links: BOARDS_WORDS.takeOffConfirmLinks(links, true), button: BOARDS_WORDS.takeOffConfirmButton(links), here: back, action: "take-off-again", expected: String(links) });
  if (refusal(ctx, reply, (words) => say(words, true), confirm, answer.go)) return;
  const links = takenOff(reply);
  if (links === undefined) return ctx.unreadable();
  const kept = requestContext(ctx.req).pageState.get("takeOffAgain");
  if (kept !== undefined) delete kept[key];
  return say(BOARDS_WORDS.takeOffAgainDone(ids.length, links));
}
