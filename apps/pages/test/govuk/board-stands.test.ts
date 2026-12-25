/**
 * Where each item on a board stands, drawn on its picture (0.7.5 group 4, B4; the prototype's Board screen: a box in the dataset is solid,
 * one added on a board dashed, a verified one blue, a rejected one red, with a type line under the name and a key under the picture). The
 * state is a submission's (`GET /v1/investigations/{id}/submissions`, read once after the board, as the reader), joined to the board's
 * items by the id each drawn item is submitted under. Over the real page list and `boardsConduit.ts`'s submissions route, which refuses as
 * the real one does (no bearer, `investigate`, the case's gate) and sends only the rows this reader may read.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a box not marked by where its item stands, or the type line wrong, or a loaded item not "in the dataset"                       -> BS1
 *  - the key missing or not naming each outline                                                                                    -> BS2
 *  - a list that is refused, unanswered or not the route's drawn as if every item were Added (rule 2), or the board lost with it  -> BS3
 *  - an item the reader is not sent a submission for marked Added, or another reader's state shown to this one (rule 3, rule 4)     -> BS4
 *  - the submissions read asked more than once, asked unsigned, or asked before the board                                          -> BS5
 * BS6 shows BS1 and BS4 red with the join changed (rule 15).
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { withStands } from "../../server/views/boardsWords.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { boardsConduit } from "./boardsConduit.js";
import type { Board, BoardsConduit, BoardsConduitOptions, Item, Reader } from "./boardsConduit.js";

const CASE = "c-stands";
const UNIT = "stands-unit";
const ME = "acct-pat";
const PATH = `/cases/boards?case=${CASE}&board=b-stands`;

const assertion = (item: string, label: string): NonNullable<Item["drawn"]> => ({
  label, grading: { scheme: "5x5x5", source: "B", intelligence: "2", handling: "1" }, source_note: "Seen", source_document: null,
  asserted_by: ME, item_id: item, board_id: "b-stands",
});  // prettier-ignore
const loaded = (id: string, name: string): Item => ({ id, type: "Vessel", properties: { name }, marking: "OFFICIAL" });
const drawn = (id: string, label: string, marking: Item["marking"] = "OFFICIAL"): Item => ({ id, type: "Person", properties: {}, marking, drawn: assertion(`i-${id}`, label) });

const ITEMS: Item[] = [
  loaded("n-loaded", "Morning Star"),
  drawn("n-added", "Added man"),
  drawn("n-verified", "Verified man"),
  drawn("n-rejected", "Rejected man"),
  drawn("n-merged", "Merged man"),
];
const BOARD: Board = {
  id: "b-stands", case_id: CASE, name: "Stands", created_by: ME, created_at: "2026-11-20T09:30:00Z", shared: true,
  references: ["n-loaded"], drawn: ["n-added", "n-verified", "n-rejected", "n-merged"], layout: {}, storedOnly: true,
};  // prettier-ignore
const STANDS = { "i-n-verified": "verified", "i-n-rejected": "rejected", "i-n-merged": "merged" } as const;

const conduits: BoardsConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  conduit: BoardsConduit;
  cookie: string;
}

async function world(over: Partial<BoardsConduitOptions> = {}, items: Item[] = ITEMS, rights: string[] = ["investigate"]): Promise<World> {
  const token = bearer();
  const reader: Reader = { token, id: ME, unit: UNIT, rights, cases: [CASE], clearance: "OFFICIAL" };
  const conduit = await boardsConduit({ readers: [reader], cases: [{ id: CASE, owning_unit: UNIT }], boards: [{ ...BOARD }], items, links: [], stands: STANDS, ...over });
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 5 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, cookie };
}

const open = async (w: World): Promise<string> => {
  const res = await request(w.app).get(PATH).set("Cookie", w.cookie);
  expect(res.status).toBe(200);
  return res.text;
};

/** Each box of the picture: its name, its type line and its outline classes. */
function boxes(html: string): { name: string; typeLine: string; stand: string | undefined }[] {
  const svg = /<svg\b[\s\S]*?<\/svg>/.exec(html)?.[0] ?? "";
  return [...svg.matchAll(/<rect\b[^>]*class="board-picture__item([^"]*)"[^>]*\/?>(?:<\/rect>)?\s*<text[^>]*>([^<]*)<\/text><text[^>]*>([^<]*)<\/text>/g)].map((m) => ({
    name: m[2] as string, typeLine: m[3] as string, stand: /board-picture__item--(dataset|added|verified|rejected|merged)/.exec(m[1] as string)?.[1],
  }));  // prettier-ignore
}

describe("where each item on a board stands, on its picture (group 4, B4)", () => {
  it("BS1: a loaded item is in the dataset; an item drawn here is Added, Verified, Rejected or Merged as its submission is, the type line saying so", async () => {
    const html = await open(await world());
    expect(boxes(html)).toEqual([
      { name: "Morning Star", typeLine: "Vessel · in the dataset", stand: "dataset" },
      { name: "Added man", typeLine: "Person · added", stand: "added" },
      { name: "Verified man", typeLine: "Person · verified", stand: "verified" },
      { name: "Rejected man", typeLine: "Person · rejected", stand: "rejected" },
      { name: "Merged man", typeLine: "Person · merged", stand: "merged" },
    ]);
    expect(html).not.toContain("could not be read");
  });

  it("BS2: the key names each outline, under the picture", async () => {
    const html = await open(await world());
    const key = /<ul class="board-key"[\s\S]*?<\/ul>/.exec(html)?.[0] ?? "";
    for (const words of ["In the dataset", "Added on a sketch", "Verified by another analyst", "Rejected, with a reason"]) expect(key).toContain(words);
    expect(html.indexOf("</svg>")).toBeLessThan(html.indexOf('class="board-key"'));
  });

  it("BS3: a list refused, unanswered or not the route's is said, no item is marked Added for want of one, and the board is still drawn whole", async () => {
    for (const over of [
      { submissions_answer: { status: 403, body: { error: "right_required", message: "no" } } },
      { submissions_answer: { status: 500, body: { detail: "boom" } } },
      { submissions_answer: { status: 200, body: { not: "a list" } } },
      { submissions_answer: { status: 200, body: [{ item_id: "x" }] } },
      { submissions_no_answer: true },
    ] as Partial<BoardsConduitOptions>[]) {
      const html = await open(await world(over));
      const marked = boxes(html);
      expect(marked.map((b) => b.name), JSON.stringify(over)).toEqual(["Morning Star", "Added man", "Verified man", "Rejected man", "Merged man"]);
      expect(marked.filter((b) => b.stand === "added"), JSON.stringify(over)).toEqual([]);
      expect(marked.filter((b) => b.stand === undefined).map((b) => b.name)).toEqual(["Added man", "Verified man", "Rejected man", "Merged man"]);
      expect(html).toContain("could not be read, so those boxes carry no outline");
    }
  });

  it("BS4: an item the reader is sent no submission for is not marked Added; a reader sees only the rows the route sends them", async () => {
    // The store leaves one row out for this reader (its marking or handlings rest above them): the box is unmarked, never Added.
    const html = await open(await world({ submissions_left_out: ["i-n-added"] }));
    expect(boxes(html).find((b) => b.name === "Added man")?.stand).toBeUndefined();
    expect(boxes(html).find((b) => b.name === "Verified man")?.stand).toBe("verified");
    expect(html).toContain("could not be read, so those boxes carry no outline");
    // An item above the reader's clearance is not sent on the board at all, nor in the list: no box and no word of it.
    const secret = [...ITEMS, drawn("n-secret", "Secret man", "OFFICIAL-SENSITIVE")];
    const sensitive = await open(await world({ boards: [{ ...BOARD, drawn: [...BOARD.drawn, "n-secret"] }] }, secret));
    expect(sensitive).not.toContain("Secret man");
    expect(boxes(sensitive).map((b) => b.name)).not.toContain("Secret man");
  });

  it("BS5: the submissions are read once, as the person, after the board and the rest", async () => {
    const w = await world();
    await open(w);
    const reads = w.conduit.calls.filter((c) => c.url.includes("/submissions"));
    expect(reads.map((c) => `${c.method} ${c.url}`)).toEqual([`GET /v1/investigations/${CASE}/submissions`]);
    const urls = w.conduit.calls.map((c) => c.url);
    expect(urls.indexOf(`/v1/investigations/${CASE}/boards/b-stands`)).toBeLessThan(urls.indexOf(`/v1/investigations/${CASE}/submissions`));
    // A reader without the right to investigate is refused the board itself, so no outline is drawn from a list read for no one.
    const none = await world({}, ITEMS, []);
    const res = await request(none.app).get(PATH).set("Cookie", none.cookie);
    expect(res.text).not.toContain("board-picture__item--added");
  });

  it("BS6: the checks are red with the join changed: a state read for another item, or Added assumed for a missing row", () => {
    const view = {
      picture: { kind: "picture", items: [{ typeLine: "Person", stand: undefined }, { typeLine: "Person", stand: undefined }] },
      submittedAs: ["i-a", undefined],
      // ET-S (0.7.7): neither item is of a new type.
      newTypeOf: [undefined, undefined],
      pictureIds: ["a", "b"],
      drawn: [],
    } as unknown as Parameters<typeof withStands>[0];
    // As written: a loaded item (no submission id) is in the dataset; a drawn one is what the list says, and a missing row is unmarked.
    expect(withStands(view, () => undefined)).toBe(true);
    const items = (view.picture as { items: { stand?: string; typeLine: string }[] }).items;
    expect(items.map((i) => i.stand)).toEqual([undefined, "dataset"]);
    // The planted fault, a join that answers Added for a row not there, is what BS3 and BS4 would catch: no unmarked box is reported.
    expect(withStands(view, () => "added")).toBe(false);
    expect(items.map((i) => i.stand)).toEqual(["added", "dataset"]);
    // A second call writes each line from the line as first drawn, never over its own words (INT's read of ET-S, item 5).
    expect(items.map((i) => i.typeLine)).toEqual(["Person · added", "Person · in the dataset"]);
  });
});
