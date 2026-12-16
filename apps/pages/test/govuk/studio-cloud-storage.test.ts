/**
 * Cloud storage and other services on the GOV.UK tree (hand-off 065, the owner's yes of 14 December 2026; FUNCTIONS row
 * `studio-cloud-storage`, page `/studio/cloud-storage`; scenario CS): a read-only page of the services an administrator has declared,
 * from the existing `GET /v1/ingest/connections` (names and kinds only: the Conduit sends no settings, no address and no secret).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the heading or the prototype's line missing, or the leaf not opening this page                    -> CLS1
 *  - a declared service not listed with its name and kind, or one the read did not give drawn          -> CLS2
 *  - a refused read drawn as an empty list, or a failed one said as "none declared"                    -> CLS3
 *  - the Admin › Connections link drawn for a person without the administer-system right               -> CLS4
 *  - a key, a secret or a settings value anywhere in the page, or a form to set one (rule 7)           -> CLS5
 *  - the page asked for anything but the one connections read, or a write sent                         -> CLS6
 */
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { FILES_CONNECTION, seedRegister } from "./sourceRegisterConduit.js";
import type { FakeConnection } from "./sourceRegisterConduit.js";

const PAGE = `/studio/cloud-storage?dataset=${DATASET}`;
const CONNECTIONS: FakeConnection[] = [
  FILES_CONNECTION,
  { id: "c-s3", kind: "s3", name: "Harbour evidence store", datasets: [DATASET] },
  { id: "c-athena", kind: "athena", name: "Harbour warehouse", datasets: [DATASET] },
  { id: "c-sql", kind: "sql", name: "Custody database", datasets: [DATASET] },
  { id: "c-other", kind: "api", name: "Another unit's feed", datasets: ["not-ours"] },
];

const open: World[] = [];
async function make(over: Parameters<typeof person>[0] = {}, connections: FakeConnection[] = CONNECTIONS): Promise<World> {
  const w = await world(person({ rights: [...ALL_RIGHTS], ...over }), [], { tree: "govuk" });
  seedRegister(w.me, { connections, files: {} });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const placeOf = (html: string): string => /<div class="studio-place">([\s\S]*)<\/div>\s*<div class="studio-after">/.exec(html)?.[1] ?? html;
const reads = (w: World) => w.conduit.calls.filter((c) => c.path === "/v1/ingest/connections");

describe("Cloud storage and other services on the GOV.UK tree (Scenario CS)", () => {
  it("CLS1: the page is headed Cloud storage and other services, says only declared services can be reached, and the menu's leaf opens it", async () => {
    const w = await make();
    const res = await w.get(PAGE);
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/<h1[^>]*>Cloud storage and other services<\/h1>/);
    expect(textOf(placeOf(res.text))).toContain("Only services your administrator has declared can be reached. Anything else is refused before any request is made.");
    const frame = (await w.get(`/studio/sources?dataset=${DATASET}`)).text;
    expect(frame).toContain(`href="/studio/cloud-storage?dataset=${DATASET}"`);
    expect(frame).not.toContain("/studio/runs/external?dataset=");
    // On its own page the leaf is marked, not linked, and Data sources is the open step.
    expect(res.text).toContain('aria-current="page">Cloud storage and other services</strong>');
  });

  it("CLS2: each service the read gives is listed with its name and its kind, and no more than the read gave", async () => {
    const w = await make();
    const doc = placeOf((await w.get(PAGE)).text);
    const rows = [...doc.matchAll(/<tr class="govuk-table__row">([\s\S]*?)<\/tr>/g)].map((m) => [...(m[1] as string).matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => textOf(c[1] as string)));
    expect(rows).toEqual([
      ["Service", "Kind"],
      ["Files: the ingest root", "Files in the ingest folder"],
      ["Harbour evidence store", "Cloud storage (S3)"],
      ["Harbour warehouse", "Cloud query service (Athena)"],
      ["Custody database", "Database"],
    ]);
    // A service bound to another unit's dataset is not sent, so it is not drawn (rule 3).
    expect(doc).not.toContain("Another unit");
    // No address, folder or id is drawn: the read gives none.
    expect(doc).not.toContain("c-s3");
    expect(doc).not.toMatch(/https?:|s3:\/\//);
  });

  it("CLS3: a refused read says it is refused and a failed read says it failed, each in the page's words and never as an empty list", async () => {
    const refused = await make({ rights: ALL_RIGHTS.filter((r) => r !== "add_ingest_files") });
    const a = await refused.get(PAGE);
    expect(a.status).toBe(403);
    expect(textOf(placeOf(a.text))).toContain("Reading the declared services is not available to you");
    expect(placeOf(a.text)).not.toContain("<table");
    expect(placeOf(a.text)).not.toContain("Harbour evidence store");
    const failed = await make();
    failed.conduit.planted.set("/v1/ingest/connections", { status: 500, body: { detail: "boom" } });
    const b = await failed.get(PAGE);
    expect(b.status).toBe(502);
    expect(textOf(placeOf(b.text))).toContain("The declared services could not be read. Try again in a few minutes.");
    expect(textOf(placeOf(b.text))).not.toContain("No service");
    // A read that worked and found none says so, which is not the same sentence.
    const none = await make({}, []);
    expect(textOf(placeOf((await none.get(PAGE)).text))).toContain("No service has been declared yet.");
  });

  it("CLS4: the Admin › Connections link is drawn for a holder of the administer-system right and not for anyone else, who gets the words alone", async () => {
    const line = "Access keys are set, replaced and removed by an administrator in Admin › Connections. A key is never shown back.";
    const admin = await make({ rights: [...ALL_RIGHTS, "administer_system"] });
    const a = placeOf((await admin.get(PAGE)).text);
    expect(textOf(a).replace(" .", ".")).toContain(line);
    expect(a).toContain('href="/admin?section=connections"');
    const other = await make();
    const b = placeOf((await other.get(PAGE)).text);
    expect(textOf(b)).toContain(line);
    expect(b).not.toContain("/admin");
  });

  it("CLS5: no key, secret or settings value is anywhere in the page, and there is no form or field to set one", async () => {
    const w = await make({ rights: [...ALL_RIGHTS, "administer_system"] });
    const res = await w.get(PAGE);
    const place = placeOf(res.text);
    expect(place).not.toMatch(/<(?:input|textarea|select|form)/);
    expect(place).not.toMatch(/AKIA|secret_ref|"settings"|password/i);
    // The words say a key is never shown; nothing else mentions a key.
    expect([...textOf(place).matchAll(/\bkeys?\b/gi)].length).toBeGreaterThan(0);
  });

  it("CLS6: the page makes one read, the connections, as the person, and sends no write", async () => {
    const w = await make();
    await w.get(PAGE);
    expect(reads(w)).toHaveLength(1);
    expect(w.conduit.calls.filter((c) => c.method !== "GET")).toEqual([]);
    const post = await w.post("/studio/cloud-storage", { dataset: DATASET });
    expect([404, 405]).toContain(post.status);
  });
});
