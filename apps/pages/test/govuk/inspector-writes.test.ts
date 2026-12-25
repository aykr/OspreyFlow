/**
 * 0.7.7 W8, controls 6 and 7 on the live graph's item panel: *Add to the case* on a person who shares an item's contacts
 * (`POST …/nodes/{n}/shared-contacts/{o}/canvas`) and *Confirm this item* on an item a model found (`POST …/nodes/{n}/confirm`).
 *
 * Three things. **The view model** draws *Add to the case* only where the caller says the reader would be answered (`share`), and the
 * server's page draws none. **The calls** (`liveInspectorWrite.ts`) are run against the inspector fixture, which refuses as the real
 * routes do and in their order (rule 15's second example): one person with the right and one without for each control, and every refusal
 * a route can give said in its own words. **The offer** (`writesOffered`): who is shown each control. Synthetic throughout (rule 9).
 */
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { inspectionText, nodeInspection, sharedContactsOf } from "@ospreyflow/glass-shared";

import { WRITE_WORDS, addPair, confirmItem, confirmSaid, pairSaid, writesOffered } from "../../modules/graph/liveInspectorWrite.js";
import { contactOf, inspectorFixture } from "./inspectorConduit.js";
import type { InspectorReader, InspectorWorld } from "./inspectorConduit.js";

const CASE = "k-harbour";
const servers: Server[] = [];
afterEach(() => void servers.splice(0).forEach((s) => s.close()));

async function world(readers: InspectorReader[], over: Partial<InspectorWorld>): Promise<string> {
  const fixture = inspectorFixture({ caseId: CASE, readers, world: { links: readers.map(() => ({})), ...over } });
  const server = createServer((req, res) => void (fixture.handle(req, res) || res.writeHead(404).end()));
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return "http://127.0.0.1:" + String((server.address() as AddressInfo).port);
}
/** The module's own fetcher, pointed at the fixture, with one reader's bearer. */
const as = (origin: string, token: string) => (url: string, init?: RequestInit): Promise<Response> =>
  fetch(origin + url, { ...init, headers: { ...(init?.headers as Record<string, string>), Authorization: "Bearer " + token } });

const place = { caseId: CASE };
const contacts = sharedContactsOf({ contacts: [contactOf(0, 4), contactOf(1, 2)], total: 2 });
const withAsk = (share?: { added: ReadonlySet<string> }) =>
  nodeInspection({ place, nodeId: "sup", contactTypes: [{ name: "OWNS", label: "Owns" }], asks: [{ edgeType: "OWNS", limit: 10, answer: { kind: "ok", body: contacts as never } }], ...(share ? { share } : {}) });

describe("control 6 in the view model: who is offered Add to the case", () => {
  it("W8-1: with no share, nothing is offered (the server's page, and a reader the route would refuse)", () => {
    const group = withAsk().parts.find((p) => p.id === "contacts")?.groups[0];
    expect(group?.items.every((i) => i.add === undefined && i.inCase === undefined)).toBe(true);
    expect(group?.says).toEqual(["2 share at least two contacts; all are shown."]);
  });

  it("W8-2: IN46, with share, each person has Add to the case, named in full, and the line says what it does and that it is all or none", () => {
    const group = withAsk({ added: new Set() }).parts.find((p) => p.id === "contacts")?.groups[0];
    expect(group?.items[0]?.add).toMatchObject({ kind: "add-pair", words: "Add to the case", name: "Add to the case: Supplier 1 and the 4 contacts shared", otherId: "node-contact-0", edgeType: "OWNS" });
    expect(group?.says).toEqual(["2 share at least two contacts; all are shown.", "Adds the person, the contacts they share and the links between them. If they would not all fit, none is added."]);
  });

  it("W8-3: a person added is said In the case, with no action; the words are all in the parity text", () => {
    const view = withAsk({ added: new Set(["node-contact-0"]) });
    const group = view.parts.find((p) => p.id === "contacts")?.groups[0];
    expect(group?.items[0]).toMatchObject({ inCase: "In the case" });
    expect(group?.items[0]?.add).toBeUndefined();
    expect(inspectionText(view)).toContain("In the case");
    expect(inspectionText(view)).toContain("Add to the case");
  });
});

describe("who is shown each control", () => {
  it("W8-4: IN48, control 6 for an Editor or Author holding investigate; control 7 also needs the right to confirm what a model found", () => {
    expect(writesOffered("editor", ["investigate"])).toEqual({ share: true, confirm: false });
    expect(writesOffered("author", ["investigate", "confirm_inferred"])).toEqual({ share: true, confirm: true });
    expect(writesOffered("viewer", ["investigate", "confirm_inferred"])).toEqual({ share: false, confirm: false });
    expect(writesOffered("editor", ["confirm_inferred"])).toEqual({ share: false, confirm: false });
    expect(writesOffered("editor", undefined)).toEqual({ share: false, confirm: false });
    expect(writesOffered(undefined, ["investigate", "confirm_inferred"])).toEqual({ share: false, confirm: false });
    // S1-P: both routes ask the graph's part (`work_graph`); a holder of another part alone is offered neither.
    expect(writesOffered("editor", ["work_graph", "confirm_inferred"])).toEqual({ share: true, confirm: true });
    expect(writesOffered("editor", ["read_documents", "work_matches", "confirm_inferred"])).toEqual({ share: false, confirm: false });
  });
});

describe("control 6 against the fixture Conduit, which refuses as the route does", () => {
  const readers: InspectorReader[] = [
    { token: "editor", level: "editor", rights: ["investigate"] },
    { token: "viewer", level: "viewer", rights: ["investigate"] },
    { token: "norights", level: "editor", rights: [] },
    { token: "nolevel", rights: ["investigate"] },
  ];
  const pairs = { "sup|a": { nodes: 6, links: 9 }, "sup|b": "too-many", "sup|c": "cap", "sup|d": "composite", "sup|one": { nodes: 1, links: 1 }, "sup|nothing": { nodes: 0, links: 0 } } as const;
  const worldOf = (): Partial<InspectorWorld> => ({ pairs: readers.map(() => ({ ...pairs }) as never) });
  const call = async (token: string, other: string, edgeType = "OWNS") => {
    const base = await world(readers, worldOf());
    return addPair({ caseId: CASE, nodeId: "sup", otherId: other, edgeType, name: "Okafor, Lee", csrf: "t", fetcher: as(base, token) });
  };

  it("W8-5: IN46, the Editor with the right adds the pair, and the sentence counts what was placed", async () => {
    expect(await call("editor", "a")).toEqual({ done: true, says: "Added Okafor, Lee and the contacts they share: 6 items and 9 links placed. Case history records it." });
    expect(await call("editor", "one")).toEqual({ done: true, says: "Added Okafor, Lee and the contacts they share: 1 item and 1 link placed. Case history records it." });
    expect(await call("editor", "nothing")).toEqual({ done: true, says: "Okafor, Lee and what they share are in the case already. Nothing was added." });
  });

  it("W8-6: IN47, a Viewer is refused for the level, and a person without the right to investigate for the right, each in its own words", async () => {
    expect(await call("viewer", "a")).toEqual({ done: false, says: "You need the Editor level on this case to change its graph." });
    expect(await call("norights", "a")).toEqual({ done: false, says: WRITE_WORDS.graphNeeded });
  });

  it("W8-7: IN47, every other refusal the route gives, in its own words, with nothing added", async () => {
    expect((await call("nolevel", "a")).says).toBe("This case is no longer there, so its graph cannot be changed.");
    expect((await call("unknown", "a")).says).toBe("Your sign-in has ended, so nothing was done. Sign in again and try again.");
    expect((await call("editor", "zzz")).says).toBe("Okafor, Lee, or the item you chose, is no longer there, or you may not see it. Nothing was added.");
    expect((await call("editor", "b")).says).toBe("Okafor, Lee shares at least 500 contacts to place at once. Nothing was added.");
    expect((await call("editor", "c")).says).toMatch(/^.*50,000.*Nothing has been added\.$/);
    expect((await call("editor", "d")).says).toBe("This case reads a combined dataset, which cannot be changed yet. Nothing was written.");
    expect((await call("editor", "a", "SAME_AS")).says).toBe("That link type is not one this case can share contacts by. Nothing was added.");
    expect(pairSaid(500, undefined, "Okafor, Lee").says).toBe("Adding Okafor, Lee failed (500). Try again. Nothing was added.");
    expect(pairSaid(409, { error: "something_else" }, "Okafor, Lee").says).toBe("Adding Okafor, Lee failed (409). Try again. Nothing was added.");
  });

  it("W8-8: the call carries the link type and the case's anti-forgery token, as a POST with no body of its own", async () => {
    const seen: { method?: string; url?: string; csrf?: unknown }[] = [];
    await addPair({ caseId: CASE, nodeId: "n 1", otherId: "o/2", edgeType: "OWNS", name: "x", csrf: "tok", fetcher: async (url, init) => (seen.push({ method: init?.method, url, csrf: (init?.headers as Record<string, string>)["X-CSRF-Token"] }), new Response("{}", { status: 200 })) });
    expect(seen).toEqual([{ method: "POST", url: `/v1/investigations/${CASE}/nodes/n%201/shared-contacts/o%2F2/canvas?edge_type=OWNS`, csrf: "tok" }]);
  });

  it("W8-9: a service that cannot be reached is said, and nothing is claimed done", async () => {
    expect(await addPair({ caseId: CASE, nodeId: "n", otherId: "o", edgeType: "OWNS", name: "x", csrf: "t", fetcher: async () => Promise.reject(new Error("down")) })).toEqual({ done: false, says: WRITE_WORDS.unreached });
  });
});

describe("control 7 against the fixture Conduit, which refuses as the route does", () => {
  const readers: InspectorReader[] = [
    { token: "confirmer", level: "editor", rights: ["investigate", "confirm_inferred"] },
    { token: "noconfirm", level: "editor", rights: ["investigate"] },
    { token: "noinvestigate", level: "editor", rights: ["confirm_inferred"] },
    { token: "viewer", level: "viewer", rights: ["investigate", "confirm_inferred"] },
    { token: "nolevel", rights: ["investigate", "confirm_inferred"] },
  ];
  const confirmable = { cell: "inferred", done: "asserted", ghost: "unseen", comp: "composite" } as const;
  const call = async (token: string, nodeId: string) => {
    const base = await world(readers, { confirmable: readers.map(() => ({ ...confirmable }) as never) });
    return confirmItem({ caseId: CASE, nodeId, name: "Okafor, Lee", csrf: "t", fetcher: as(base, token) });
  };

  it("W8-10: IN48, the Editor holding the right confirms, and is told the judgements that relied on it are flagged", async () => {
    expect(await call("confirmer", "cell")).toEqual({ done: true, says: "Confirmed Okafor, Lee. Any judgement that relied on it is flagged for a second look." });
  });

  it("W8-11: IN49, no right to confirm what a model found, no right to investigate, and a Viewer are each refused in their own words", async () => {
    expect((await call("noconfirm", "cell")).says).toBe(WRITE_WORDS.confirmRightNeeded);
    expect((await call("noinvestigate", "cell")).says).toBe(WRITE_WORDS.graphNeeded);
    expect((await call("viewer", "cell")).says).toBe("You need the Editor level on this case to change its graph.");
  });

  it("W8-12: IN49, every other refusal the route gives: no case, no sign-in, no item, already confirmed, a combined dataset", async () => {
    expect((await call("nolevel", "cell")).says).toBe("This case is no longer there, so its graph cannot be changed.");
    expect((await call("unknown", "cell")).says).toBe("Your sign-in has ended, so nothing was done. Sign in again and try again.");
    expect((await call("confirmer", "ghost")).says).toBe("This item is no longer there, or you may not see it. Nothing was confirmed.");
    expect((await call("confirmer", "done")).says).toBe("This item is already confirmed, so nothing was changed. Someone may have confirmed it since you opened it.");
    expect((await call("confirmer", "comp")).says).toBe("This case reads a combined dataset, which cannot be changed yet. Nothing was written.");
    expect(confirmSaid(403, { detail: { error: "right_required", right: "work_graph" } }, "x").says).toBe(WRITE_WORDS.graphNeeded);
    expect(confirmSaid(500, undefined, "x").says).toBe("Confirming failed (500). Try again. Nothing was changed.");
  });
});
