/**
 * A case's documents list on the GOV.UK tree (0.7.5 group 4; the owner's word of 13 December 2026), over the real page list and the
 * reader page's fixture Conduit, which refuses as the real `GET …/documents` does (no bearer, `investigate`, the case's gate, and only
 * Documents within the reader's clearance).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a Document not listed, listed out of order, or named by its id rather than its title                                         -> CD1
 *  - a Document above the reader's clearance named anywhere on the page, or a count that says one was left out (rules 3, 4)       -> CD2
 *  - a case the reader holds no level on answering other than the 404 page, naming nothing                                        -> CD3
 *  - a list that fails, is not answered or is not the route's drawn as an empty case (rule 2)                                     -> CD4
 *  - *Add a file* offered to one without `extract_files`, or not offered to one who holds it                                      -> CD5
 *  - the three reads asked more than once, or out of order                                                                        -> CD6
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { withoutCaseBar } from "../support/caseBar.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { documentConduit } from "./documentConduit.js";
import type { Doc, DocumentConduit, DocumentConduitOptions, Reader } from "./documentConduit.js";
import { INVESTIGATE_PARTS } from "../support/rights.js";

const CASE = "c-docs";
const UNIT = "u-docs";
const doc = (id: string, title: string | null, over: Partial<Doc> = {}): Doc => ({
  case_id: CASE, id, title, text: "", truncated: false, spans: [], sent_at: null, sender_id: null, recipient_id: null, edge_id: null,
  event_id: null, media_kind: null, has_file: false, ...over,
});  // prettier-ignore
const DOCS: Doc[] = [
  doc("d-old", "Visit log", { added_at: "2026-10-01T09:00:00Z" }),
  doc("d-new", "Wing F search note", { added_at: "2026-12-10T09:15:00Z" }),
  doc("d-photo", "Seized handset photo", { media_kind: "image", has_file: true, added_at: "2026-11-20T09:00:00Z" }),
  doc("d-secret", "Informant debrief", { marking: 2, added_at: "2026-12-12T09:00:00Z" }),
  doc("d-other", "Another case's note", { case_id: "c-else", added_at: "2026-12-11T09:00:00Z" }),
];

const conduits: DocumentConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  conduit: DocumentConduit;
  cookie: string;
}

async function world(over: Partial<Reader> = {}, extra: Partial<DocumentConduitOptions> = {}): Promise<World> {
  const token = bearer();
  const reader: Reader = { token, id: "acct-reader", name: "Priya Shah", unit: UNIT, rights: [...INVESTIGATE_PARTS, "extract_files"], levels: { [CASE]: "viewer" }, clearance: 0, ...over };
  const conduit = await documentConduit({ readers: [reader], cases: [{ id: CASE, owning_unit: UNIT }, { id: "c-else", owning_unit: UNIT }], documents: DOCS, ...extra });
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 1 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, cookie };
}

const PATH = `/cases/documents?case=${CASE}`;
const open = (w: World, path = PATH) => request(w.app).get(path).set("Cookie", w.cookie);
const mainText = (html: string): string => textOf(/<main[^>]*>([\s\S]*?)<\/main>/.exec(withoutCaseBar(html))?.[1] ?? "");

describe("a case's documents list (group 4)", () => {
  it("CD1: the case's documents, newest first, each by its title and kind, a link to its reader page", async () => {
    const w = await world();
    const res = await open(w);
    expect(res.status).toBe(200);
    const text = mainText(res.text);
    const order = ["Wing F search note", "Seized handset photo", "Visit log"].map((t) => text.indexOf(t));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).toContain("Picture");
    expect(res.text).toContain(`href="/cases/document?case=${CASE}&amp;document=d-new"`);
    expect(text).not.toContain("d-new");
  });

  it("CD2: a Document above the reader's clearance, and one of another case, are not named, and nothing says one was left out", async () => {
    const w = await world();
    const text = mainText((await open(w)).text);
    expect(text).not.toContain("Informant debrief");
    expect(text).not.toContain("Another case's note");
    expect(text).not.toMatch(/hidden|withheld|left out|not shown/i);
    const cleared = mainText((await open(await world({ clearance: 2 }))).text);
    expect(cleared).toContain("Informant debrief");
  });

  it("CD3: a case the reader holds no level on is the 404 page and names nothing of it", async () => {
    const w = await world({ levels: {} });
    const res = await open(w);
    expect(res.status).toBe(404);
    expect(res.text).not.toContain("Wing F search note");
    const missing = await open(await world(), `/cases/documents?case=c-nowhere`);
    expect(missing.status).toBe(404);
    for (const bad of [`${PATH}&x=1`, `/cases/documents`, `/cases/documents?case=${CASE}&case=${CASE}`]) expect((await open(w, bad)).status, bad).toBe(404);
  });

  it("CD4: a list refused, unanswered or not the route's is said, never drawn as an empty case", async () => {
    for (const extra of [
      { list_answer: { status: 500, body: { detail: "boom" } } },
      { list_answer: { status: 200, body: { not: "a list" } } },
      { list_answer: { status: 200, body: [{ document_id: "x" }] } },
      { list_no_answer: true },
    ] as Partial<DocumentConduitOptions>[]) {
      const res = await open(await world({}, extra));
      expect(res.status, JSON.stringify(extra)).toBe(502);
      expect(mainText(res.text)).toContain("could not be read");
      expect(mainText(res.text)).not.toContain("no documents in this case");
    }
  });

  it("CD5: Add a file is offered to a holder of extract_files alone", async () => {
    expect(mainText((await open(await world())).text)).toContain("Add a file to the case");
    expect(mainText((await open(await world({ rights: [...INVESTIGATE_PARTS] }))).text)).not.toContain("Add a file to the case");
  });

  it("CD6: the page's three reads, once each, in order (the reader's cases, the documents, their rights), then the frame's two", async () => {
    const w = await world();
    await open(w);
    expect(w.conduit.calls.filter((c) => c.method === "GET").map((c) => c.url)).toEqual(["/v1/investigations", `/v1/investigations/${CASE}/documents`, "/v1/me/rights", "/v1/me/rights", "/v1/handling-scheme"]);
    // The first three are the page's own, once each; the last two are the frame's (the places in the header, the marking strip).
  });
});
