/**
 * The Document page's summary (0.7.5 group 4, the owner's word of 13 December 2026): who added it, its marking and when, from the case's
 * documents list as the person may read it. Over `documentConduit.ts`, whose list route refuses as the real one does.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the summary absent, or its marking or person wrong                                                   -> DS1
 *  - a person the directory has no name for named by an account id, or an unread list drawn as a summary   -> DS2
 *  - the case's documents page not saying each document's marking and who added it                         -> DS3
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
import { documentConduit } from "./documentConduit.js";
import type { Doc, DocumentConduit, DocumentConduitOptions, Reader } from "./documentConduit.js";

const CASE = "c-sum";
const UNIT = "u-sum";
const doc = (over: Partial<Doc> = {}): Doc => ({
  case_id: CASE, id: "d-one", title: "Wing F search note", text: "Ada Volkov was seen.", truncated: false, spans: [], sent_at: null, sender_id: null,
  recipient_id: null, edge_id: null, event_id: null, media_kind: null, has_file: false, findings: [], scan: { recogniser: [], model: [] },
  marking_word: "OFFICIAL-SENSITIVE", uploaded_by: "Alex Morgan", added_at: "2026-12-05T09:00:00Z", ...over,
});  // prettier-ignore

const conduits: DocumentConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

async function world(over: Partial<DocumentConduitOptions> = {}, documents: Doc[] = [doc()]): Promise<{ app: Express; cookie: string }> {
  const token = bearer();
  const reader: Reader = { token, id: "acct-reader", name: "Priya Shah", unit: UNIT, rights: ["investigate", "extract_files", "submit_data"], levels: { [CASE]: "editor" }, clearance: 2 };
  const conduit = await documentConduit({ readers: [reader], cases: [{ id: CASE, owning_unit: UNIT }], documents, boards: [], ...over });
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
  return { app, cookie };
}

const FINDINGS = `/cases/document?case=${CASE}&document=d-one&findings=1`;
const mainOf = (html: string): string => textOf(/<main[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? "");
const get = (w: { app: Express; cookie: string }, path: string) => request(w.app).get(path).set("Cookie", w.cookie);

describe("the Document page's summary", () => {
  it("DS1: who added it, its marking and when, from the case's documents list", async () => {
    const page = await get(await world(), FINDINGS);
    expect(page.status).toBe(200);
    const text = mainOf(page.text);
    expect(text).toContain("Added by Alex Morgan");
    expect(text).toContain("Marking OFFICIAL-SENSITIVE");
    expect(text).toContain("Added 5 December 2026");
  });

  it("DS2: a person with no name is not named by an account id, and an unread list leaves no summary rather than a wrong one", async () => {
    const named = mainOf((await get(await world({}, [doc({ uploaded_by: null })]), FINDINGS)).text);
    expect(named).toContain("Added by Not known");
    expect(named).not.toContain("acct-");
    const unread = await get(await world({ list_answer: { status: 500, body: { detail: "boom" } } }), FINDINGS);
    expect(unread.status).toBe(200);
    expect(mainOf(unread.text)).not.toContain("Marking");
    expect(mainOf(unread.text)).not.toContain("Added by");
    const odd = await world({ list_answer: { status: 200, body: [{ document_id: "d-one", title: "x", media_kind: null, added_at: "2026-12-05T09:00:00Z" }] } });
    expect(mainOf((await get(odd, FINDINGS)).text)).not.toContain("Marking");
  });

  it("DS3: the case's documents page says each document's marking and who added it", async () => {
    const page = await get(await world(), `/cases/documents?case=${CASE}`);
    expect(page.status).toBe(200);
    const text = mainOf(page.text);
    expect(text).toContain("OFFICIAL-SENSITIVE");
    expect(text).toContain("Alex Morgan");
  });
});
