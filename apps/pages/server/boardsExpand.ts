/**
 * *Show what is linked to it*, the GOV.UK tree's boards page (0.7.7 W7; hand-off 010, control 5; drawn and approved on 22 December in
 * `prototype_controls_077.html`):
 *
 *   POST /cases/boards?case=<id>&board=<id>   action=expand, node=<the item's id>
 *
 * A plain form, so it is the same by keyboard, with a script and without. One post is one `POST …/boards/{board}/references/{node}/expand`
 * as the person: the item's neighbours one link away, read as the caller (rule 3), placed on the sketch as live references. Nothing is
 * written into the data (rule 6). Then `303` to the sketch, which says what came of it once, from the session. No route is added or
 * changed, and the page filters and counts nothing of its own (the route's own `added` is what is counted).
 *
 * Offered, and asked, only on a sketch the reader may draw on (`view.draw`: its creator, holding `submit_data`, at the case's Editor
 * level): hidden, not disabled. An item the sketch no longer shows is said in words, with nothing sent; a value that is no id is the page of a path nothing serves.
 *
 * What it answers, each refusal the route can give in its own words (`BOARDS_WORDS.expand…`):
 *  - 409 `too_many_to_place`: more than the 50 one expand places; nothing placed, the count and the limit said, the case's search offered;
 *  - 404 `item_not_found`: the item is no longer on the sketch or the person may not see it (said, never which);
 *  - 403 for want of a right or of the Editor level: the page of what is needed and whom to ask (`cannotView`); a 403 for the sketch's
 *    creator, and a 404 `board_not_found`: the page of a path nothing serves, as every write of this page says it;
 *  - a 401: sign in again; a failure or an answer the page cannot read: could not be read (a 502), never said as placed.
 */
import type { DrawContext } from "./boardsDraw.js";
import { v1 } from "./conduit.js";
import { requestContext } from "./door.js";
import { BOARDS_WORDS, boardHref, boardsHref, cannotView } from "./views/boardsWords.js";

/** The most one expand places (`EXPAND_LIMIT`, the route's): said when the route's own sentence is not one the page can read. */
const EXPAND_LIMIT = 50;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function field(body: unknown, name: string): string | undefined {
  if (!isObject(body)) return undefined;
  const value = body[name];
  return typeof value === "string" ? value : undefined;
}

/** The route's refusal for want of a right and the one for the case's level are both 403; only the first carries `right_required`. */
const refusalDetail = (body: unknown): Record<string, unknown> | undefined => (isObject(body) && isObject(body["detail"]) ? body["detail"] : undefined);

/** How many items the route said were linked, and the limit it holds to, from its own sentence (`"212 items are linked to it, more than
 * the 50 one expand places…"`): what the page says in its own words; a count the sentence does not hold is not guessed. */
const foundOf = (body: unknown): { found: number | undefined; limit: number } => {
  const message = refusalDetail(body)?.["message"];
  const said = typeof message === "string" ? /^(\d{1,9}) items are linked to it, more than the (\d{1,6}) one expand places/.exec(message) : null;
  return said === null ? { found: undefined, limit: EXPAND_LIMIT } : { found: Number(said[1]), limit: Number(said[2]) };
};

export async function expandPost(ctx: DrawContext): Promise<void> {
  // The form names the item by its id, never by its place in the picture, so a page gone stale cannot act on a different item. A value that
  // is no plain id, or one for a person who may not draw here, is the page of a path nothing serves; an id the sketch no longer shows is
  // said in words, and nothing is asked.
  const node = field(ctx.req.body, "node") ?? "";
  if (node === "" || node === "." || node === ".." || node.includes("/")) return ctx.notFound();
  const view = await ctx.read();
  if (view === undefined) return;
  if (view.draw === undefined) return ctx.notFound();
  const key = `${ctx.caseId}\n${ctx.boardId}`;
  const back = boardHref(ctx.caseId, ctx.boardId);
  if (!view.nodeIds.includes(node)) {
    requestContext(ctx.req).pageState.set("boardSaid", { board: key, words: BOARDS_WORDS.expandGone, refused: true });
    return ctx.res.redirect(303, back);
  }
  const reply = await ctx.ask({ method: "POST", path: v1("investigations", ctx.caseId, "boards", ctx.boardId, "references", node, "expand") });
  if (reply === undefined) return ctx.unreadable();
  const say = (words: string, refused = false): void => {
    requestContext(ctx.req).pageState.set("boardSaid", { board: key, words, ...(refused ? { refused: true } : {}) });
    ctx.res.redirect(303, back);
  };
  if (reply.status === 401) return ctx.ended();
  if (reply.status === 403) {
    // The sketch's creator is the only one offered it: for anyone else the route's own 403 is the missing page, as every write here says.
    if (isObject(reply.json) && reply.json["error"] === "not_the_boards_creator") return ctx.notFound();
    return ctx.render(BOARDS_WORDS.expandCannot, cannotView(BOARDS_WORDS.expandCannot, reply.json, boardsHref(ctx.caseId)), 403);
  }
  if (reply.status === 404) {
    if (isObject(reply.json) && reply.json["error"] === "item_not_found") return say(BOARDS_WORDS.expandGone, true);
    return ctx.notFound();
  }
  if (reply.status === 409) {
    const detail = refusalDetail(reply.json);
    if (detail?.["error"] !== "too_many_to_place") return ctx.unreadable();
    return say(BOARDS_WORDS.expandTooMany(foundOf(reply.json).found, foundOf(reply.json).limit), true);
  }
  const added = reply.status === 200 && isObject(reply.json) && Array.isArray(reply.json["added"]) ? (reply.json["added"] as unknown[]) : undefined;
  if (added === undefined) return ctx.unreadable();
  if (added.length === 0) return say(BOARDS_WORDS.expandNothing);
  // 0.7.7 W7 (seat 2 030): what this press placed, kept in the session alone, for *Take these off again* (`boardsTakeOff.ts`).
  const placed = added.filter((id): id is string => typeof id === "string");
  requestContext(ctx.req).pageState.set("boardSaid", { board: key, words: BOARDS_WORDS.expandPlaced(added.length), placed });
  ctx.res.redirect(303, back);
}
