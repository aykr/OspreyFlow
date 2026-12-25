/**
 * The Drawing board's columns (0.7.5 group 4, B1, B2 and B3): *Suggested from documents* beside the board, and *Your sketch* with where the
 * items stand. Over the real page list and `boardsConduit.ts`, whose documents and findings routes refuse as the real ones do (no bearer,
 * `investigate` for the list, `extract_files` for the findings, the case's gate, the document as the reader may see it).
 *
 * The owner's ruling of 13 December 2026: no case-wide candidates read; the existing findings route is asked for each of the case's
 * five most recent documents, and the page says so where any cannot be read.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a suggestion not offered, one already placed or dismissed offered, or its *Place on the sketch* not the document's own page          -> BC1
 *  - more than five documents' findings read, or the cap not said                                                                       -> BC2
 *  - the column drawn for a reader without `extract_files`, or "None waiting." said where nothing could be read (rule 2)                -> BC3, BC4
 *  - a document above the reader's clearance, or its findings, named on the page (rules 3 and 4)                                        -> BC5
 *  - the counts of Your sketch wrong, or drawn when some item's state is unknown                                                         -> BC6
 *  - the reads out of order, repeated, or made unsigned                                                                                 -> BC7
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { withoutCaseBar } from "../support/caseBar.js";
import { boardsConduit } from "./boardsConduit.js";
import type { Board, BoardsConduit, BoardsConduitOptions, Item, Reader } from "./boardsConduit.js";

const CASE = "c-cols";
const UNIT = "cols-unit";
const ME = "acct-pat";
const PATH = `/cases/boards?case=${CASE}&board=b-cols`;

const assertion = (item: string, label: string): NonNullable<Item["drawn"]> => ({
  label, grading: { scheme: "5x5x5", source: "B", intelligence: "2", handling: "1" }, source_note: "Seen", source_document: null,
  asserted_by: ME, item_id: item, board_id: "b-cols",
});  // prettier-ignore
const ITEMS: Item[] = [
  { id: "n-loaded", type: "Vessel", properties: { name: "Morning Star" }, marking: "OFFICIAL" },
  { id: "n-added", type: "Person", properties: {}, marking: "OFFICIAL", drawn: assertion("i-n-added", "Added man") },
  { id: "n-verified", type: "Person", properties: {}, marking: "OFFICIAL", drawn: assertion("i-n-verified", "Verified man") },
  { id: "n-rejected", type: "Person", properties: {}, marking: "OFFICIAL", drawn: assertion("i-n-rejected", "Rejected man") },
  { id: "n-merged", type: "Person", properties: {}, marking: "OFFICIAL", drawn: assertion("i-n-merged", "Merged man") },
];
const BOARD: Board = {
  id: "b-cols", case_id: CASE, name: "Columns", created_by: ME, created_at: "2026-11-20T09:30:00Z", shared: true,
  references: ["n-loaded"], drawn: ["n-added", "n-verified", "n-rejected", "n-merged"], layout: {}, storedOnly: true,
};  // prettier-ignore
const STANDS = { "i-n-verified": "verified", "i-n-rejected": "rejected", "i-n-merged": "merged" } as const;

const doc = (n: number, over: Partial<NonNullable<BoardsConduitOptions["documents"]>[number]> = {}): NonNullable<BoardsConduitOptions["documents"]>[number] => ({
  id: `d-${n}`, title: `Note ${n}`, added_at: `2026-12-0${n}T09:00:00Z`, findings: [{ id: `f-${n}`, entity_type: "Person", name: `Suspect ${n}` }], ...over,
});  // prettier-ignore

const conduits: BoardsConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  conduit: BoardsConduit;
  cookie: string;
}

async function world(over: Partial<BoardsConduitOptions> = {}, rights: string[] = ["investigate", "extract_files"]): Promise<World> {
  const token = bearer();
  const reader: Reader = { token, id: ME, unit: UNIT, rights, cases: [CASE], clearance: "OFFICIAL" };
  const conduit = await boardsConduit({ readers: [reader], cases: [{ id: CASE, owning_unit: UNIT }], boards: [{ ...BOARD }], items: ITEMS, links: [], stands: STANDS, ...over });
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
const mainText = (html: string): string => textOf(/<main[^>]*>([\s\S]*?)<\/main>/.exec(withoutCaseBar(html))?.[1] ?? "");
const suggestedOf = (html: string): string => textOf(/<section class="board-suggested"[\s\S]*?<\/section>/.exec(html)?.[0] ?? "");

describe("the board's columns (group 4, B1 to B3)", () => {
  it("BC1: what the recent documents found and nobody has placed or dismissed is offered, each with the document's own Place on the sketch", async () => {
    const documents = [
      doc(1, { findings: [{ id: "f-a", entity_type: "Person", name: "Callum Vance" }, { id: "f-b", entity_type: "Location", name: "Cell 14", status: "placed" }, { id: "f-c", entity_type: "Person", name: "Dismissed Dan", status: "rejected" }] }),
    ];
    const html = await open(await world({ documents }));
    const text = suggestedOf(html);
    expect(text).toContain("Suggested from documents");
    expect(text).toContain("Callum Vance");
    expect(text).toContain("From Note 1");
    expect(text).not.toContain("Cell 14");
    expect(text).not.toContain("Dismissed Dan");
    expect(html).toContain(`href="/cases/document?case=${CASE}&amp;document=d-1&amp;findings=1&amp;place=f-a"`);
    expect(text).not.toContain("None waiting.");
  });

  it("BC2: only the five most recent documents' findings are read, and the page says so", async () => {
    const documents = [1, 2, 3, 4, 5, 6, 7].map((n) => doc(n));
    const w = await world({ documents });
    const text = suggestedOf(await open(w));
    for (const n of [3, 4, 5, 6, 7]) expect(text, `Suspect ${n}`).toContain(`Suspect ${n}`);
    for (const n of [1, 2]) expect(text, `Suspect ${n}`).not.toContain(`Suspect ${n}`);
    expect(text).toContain("Only the 5 most recent of this case's 7 documents were read for suggestions.");
    const asked = w.conduit.calls.filter((c) => c.url.includes("/ingest/candidates")).map((c) => c.url);
    expect(asked).toEqual([7, 6, 5, 4, 3].map((n) => `/v1/investigations/${CASE}/ingest/candidates?document_id=d-${n}`));
  });

  it("BC3: a reader without extract_files is offered no column, and is not told nothing is waiting", async () => {
    const html = await open(await world({ documents: [doc(1)] }, ["investigate"]));
    expect(html).not.toContain("board-suggested");
    expect(mainText(html)).not.toContain("None waiting");
    expect(mainText(html)).not.toContain("Suspect 1");
  });

  it("BC4: a list or findings that cannot be read are said, never drawn as none waiting (rule 2)", async () => {
    for (const over of [
      { documents_answer: { status: 500, body: { detail: "boom" } } },
      { documents_answer: { status: 200, body: { not: "a list" } } },
      { documents_no_answer: true },
    ] as Partial<BoardsConduitOptions>[]) {
      const text = suggestedOf(await open(await world({ documents: [doc(1)], ...over })));
      expect(text, JSON.stringify(over)).toContain("could not be read just now");
      expect(text).not.toContain("None waiting");
    }
    // One document's findings failing: its own count said, the others still offered.
    const some = suggestedOf(await open(await world({ documents: [doc(1), doc(2, { findings_answer: { status: 500, body: { detail: "boom" } } })] })));
    expect(some).toContain("The findings of 1 document could not be read");
    expect(some).toContain("Suspect 1");
    expect(some).not.toContain("None waiting");
    // Every document's findings failing: nothing is drawn and none is said waiting.
    const all = suggestedOf(await open(await world({ documents: [doc(1, { findings_answer: { status: 500, body: { detail: "boom" } } })] })));
    expect(all).toContain("could not be read");
    expect(all).not.toContain("None waiting");
    // Nothing found anywhere, and every read answered: then, and only then, none waiting.
    const none = suggestedOf(await open(await world({ documents: [doc(1, { findings: [] })] })));
    expect(none).toContain("None waiting.");
  });

  it("BC5: a document above the reader's clearance, and its findings, are not named, nor counted", async () => {
    const documents = [doc(1), doc(2, { marking: "OFFICIAL-SENSITIVE", title: "Informant debrief", findings: [{ id: "f-s", entity_type: "Person", name: "Secret Sam" }] })];
    const html = await open(await world({ documents }));
    expect(html).not.toContain("Informant debrief");
    expect(html).not.toContain("Secret Sam");
    expect(suggestedOf(html)).not.toMatch(/most recent|left out|withheld/);
  });

  it("BC6: Your sketch counts the items drawn here by where each stands, and says the state could not be read rather than count some", async () => {
    const html = await open(await world());
    expect(mainText(html)).toContain("Your sketch");
    expect(mainText(html)).toContain("1 added · 1 verified · 1 rejected · 1 merged");
    expect(html).toContain(`href="/cases/submitted?case=${CASE}"`);
    const unread = mainText(await open(await world({ submissions_answer: { status: 500, body: { detail: "boom" } } })));
    expect(unread).not.toContain("added ·");
    expect(unread).toContain("could not be read, so they are not counted here");
  });

  it("BC7: the documents once, then each recent document's findings once, as the person, after the board's own reads", async () => {
    const w = await world({ documents: [doc(1), doc(2)] });
    await open(w);
    const urls = w.conduit.calls.map((c) => c.url);
    expect(urls.filter((u) => u.endsWith("/documents"))).toEqual([`/v1/investigations/${CASE}/documents`]);
    expect(urls.indexOf(`/v1/investigations/${CASE}/submissions`)).toBeLessThan(urls.indexOf(`/v1/investigations/${CASE}/documents`));
    expect(urls.filter((u) => u.includes("/ingest/candidates"))).toHaveLength(2);
  });
});
