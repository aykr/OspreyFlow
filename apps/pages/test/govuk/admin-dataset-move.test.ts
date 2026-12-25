/**
 * Admin › Datasets: *Move to another unit*, on the GOV.UK tree (0.7.6 item 5.2; D-130 answers 6, 8 and 9; ADR-145 Amendment 27). The
 * dataset's page links to the move; its page offers the organisation's other units (R89: chosen, never typed); Continue sends exactly
 * `{"unit"}`, which the Conduit answers with the move's preview (409 `move_needs_confirming`) and changes nothing; the preview's own form
 * sends `{"unit", "confirmed": true}`, and the move made is said with its counts. The fixture Conduit (`adminDatasetsConduit.ts`) refuses
 * as `dataset_move_route` and `list_units_route` do, in their order (rule 15).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the move's page drawn for a person the Conduit refuses the list, or a move made by one without Manage the organisation  -> DM1
 *  - the dataset's own unit offered, a unit typed, or a form drawn when the units cannot be read (without either right)      -> DM2
 *  - the first post sent confirmed, or anything changed before the preview is confirmed                                      -> DM3
 *  - the confirmation not sent as `{"unit", "confirmed": true}`, or the move's counts not said                               -> DM4
 *  - a refusal drawn as its code, or nothing chosen sent to the Conduit                                                      -> DM5
 *  - a post outside the anti-forgery check                                                                                   -> DM6
 *  - a control needing a script                                                                                              -> DM7
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { ADMIN_DATASETS_WORDS as W } from "../../server/views/adminDatasetsWords.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { rightRefusalProblems } from "../batch5/support/refusal.js";
import { buttonsIn, errorSummaryOf, legendOf } from "../batch5/support/read.js";
import { ADMINISTER_SYSTEM, MANAGE_ORGANISATION, MANAGE_PEOPLE, datasetsConduit } from "./adminDatasetsConduit.js";
import type { DatasetWorld, DatasetsConduit, DatasetsConduitOptions } from "./adminDatasetsConduit.js";

const DATASETS = "/admin?section=datasets";
const SUPPLIERS = `${DATASETS}&dataset=ds-suppliers`;
const MOVE = `${SUPPLIERS}&move=1`;
const NOWHERE = "/nothing-is-served-here";
const EVERY_RIGHT = [ADMINISTER_SYSTEM, MANAGE_ORGANISATION, MANAGE_PEOPLE];
const UNITS = ["North unit", "South unit", "East unit"];

const conduits: DatasetsConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

const WORLD: DatasetWorld[] = [
  { id: "ds-suppliers", name: "Suppliers", owning_unit: "North unit", kind: "source", authors: [{ id: "acct-ash", name: "Ash Example" }] },
  { id: "ds-orders", name: "Orders", owning_unit: "North unit", kind: "source", authors: [{ id: "acct-ash", name: "Ash Example" }] },
];
const COUNTS = { cases: 2, people_losing: 3, records: { datasets: 2, investigations: 2, handling_grants: 4 } };

interface World {
  app: Express;
  conduit: DatasetsConduit;
  cookie: string;
  csrf: string;
}

async function world(options: Partial<Omit<DatasetsConduitOptions, "readers" | "datasets">> & { rights?: string[] } = {}): Promise<World> {
  const token = bearer();
  const { rights, ...rest } = options;
  const conduit = await datasetsConduit({ readers: [{ token, rights: rights ?? EVERY_RIGHT, unit: "North unit" }], datasets: WORLD, units: UNITS, move_counts: COUNTS, ...rest });
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 4096, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, cookie, csrf: csrfFromPage(home.text) };
}

const getAs = (w: World, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const post = (w: World, fields: Record<string, string>) => request(w.app).post(DATASETS).set("Cookie", w.cookie).type("form").send({ _csrf: w.csrf, ...fields });
const move = (w: World, fields: Record<string, string>) => post(w, { action: "move", dataset: "ds-suppliers", ...fields });
const writes = (c: DatasetsConduit): string[] => c.calls.filter((call) => call.method !== "GET").map((call) => `${call.method} ${call.url} ${call.body ?? ""}`.trim());
const strip = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, "");
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(strip(html))?.[1] ?? "";
const steady = (html: string): string => html.replace(/nonce="[^"]*"/g, 'nonce="N"').replace(/(name="csrf-token" content=|name="_csrf" value=)"[^"]*"/g, '$1"T"');
async function isNotFound(w: World, res: { status: number; text: string }): Promise<boolean> {
  const nowhere = await getAs(w, NOWHERE);
  return res.status === 404 && steady(res.text) === steady(nowhere.text);
}
const radiosOf = (html: string, name: string): string[] => [...mainOf(html).matchAll(new RegExp(`<input[^>]*name="${name}"[^>]*type="radio"[^>]*value="([^"]*)"|<input[^>]*type="radio"[^>]*name="${name}"[^>]*value="([^"]*)"`, "g"))].map((m) => (m[1] ?? m[2]) as string);
const hidden = (html: string): Record<string, string>[] =>
  [...mainOf(html).matchAll(/<form\b[\s\S]*?<\/form>/g)].map((f) => Object.fromEntries([...f[0].matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map((m) => [m[1], m[2]])));
const unitOf = (w: World, id: string): string | undefined => w.conduit.datasets.find((d) => d.id === id)?.owning_unit;

describe("Admin › Datasets: Move to another unit (the govuk tree)", () => {
  it("DM1: access control: without administer_system the move's page and its post are refused for that right; without Manage the organisation the Conduit's 403 is said and nothing moves", async () => {
    const outsider = await world({ rights: [MANAGE_ORGANISATION, MANAGE_PEOPLE] });
    expect(rightRefusalProblems(await getAs(outsider, MOVE), ADMINISTER_SYSTEM)).toEqual([]);
    expect(rightRefusalProblems(await move(outsider, { unit: "South unit" }), ADMINISTER_SYSTEM)).toEqual([]);
    expect(writes(outsider.conduit)).toEqual([]);
    const admin = await world({ rights: [ADMINISTER_SYSTEM, MANAGE_PEOPLE] });
    expect((await getAs(admin, MOVE)).status).toBe(200);
    for (const fields of [{ unit: "South unit" }, { unit: "South unit", confirmed: "1" }] as Record<string, string>[]) {
      const res = await move(admin, fields);
      expect(res.status, JSON.stringify(fields)).toBe(403);
      expect(errorSummaryOf(res.text)?.title).toBe("There is a problem");
      expect(textOf(mainOf(res.text))).toContain(W.moveNeedsRight);
      expect(res.text).not.toContain("right_required");
    }
    expect(unitOf(admin, "ds-suppliers")).toBe("North unit");
    expect(await isNotFound(admin, await getAs(admin, `${DATASETS}&dataset=ds-nowhere&move=1`))).toBe(true);
    expect(await isNotFound(admin, await getAs(admin, `${SUPPLIERS}&move=2`))).toBe(true);
    expect(await isNotFound(admin, await getAs(admin, `${SUPPLIERS}&move=1&owners=1`))).toBe(true);
  });

  it("DM2: the dataset's page links to the move; its page offers the organisation's other units as radios, never the dataset's own; units it cannot read draw no form", async () => {
    const w = await world();
    expect(mainOf((await getAs(w, SUPPLIERS)).text)).toContain('<a href="/admin?section=datasets&amp;dataset=ds-suppliers&amp;move=1">Move Suppliers to another unit</a>');
    const page = await getAs(w, MOVE);
    expect(page.status).toBe(200);
    expect(textOf(/<h1>([\s\S]*?)<\/h1>/.exec(page.text)?.[1] ?? "")).toBe("Move Suppliers to another unit");
    expect(legendOf(mainOf(page.text), "unit")).toBe(W.moveLegend("Suppliers", "North unit"));
    expect(radiosOf(page.text, "unit")).toEqual(["South unit", "East unit"]);
    expect(mainOf(page.text)).not.toMatch(/<input[^>]*type="text"/);
    expect(textOf(mainOf(page.text))).toContain(W.moveNote);
    for (const rights of [[ADMINISTER_SYSTEM, MANAGE_ORGANISATION], [ADMINISTER_SYSTEM, MANAGE_PEOPLE]]) {
      const unread = await world({ rights });
      const none = await getAs(unread, MOVE);
      expect(textOf(mainOf(none.text)), rights.join()).toContain(W.moveUnitsUnread);
      expect(mainOf(none.text), rights.join()).not.toMatch(/<form\b/);
    }
    const alone = await world({ units: ["North unit"] });
    expect(textOf(mainOf((await getAs(alone, MOVE)).text))).toContain(W.moveNoOther);
  });

  it("DM3: Continue sends exactly {\"unit\"}; the Conduit's preview is drawn as Check the move, with its counts, and nothing has moved", async () => {
    const w = await world();
    const res = await move(w, { unit: "South unit" });
    expect(res.status).toBe(409);
    expect(writes(w.conduit)).toEqual([`POST /v1/admin/datasets/ds-suppliers/move ${JSON.stringify({ unit: "South unit" })}`]);
    expect(unitOf(w, "ds-suppliers")).toBe("North unit");
    const main = mainOf(res.text);
    expect(textOf(main)).toContain(W.moveCheckTitle);
    expect(textOf(main)).toContain(
      "Moving Suppliers from North unit to South unit moves 2 cases with it and rewrites 8 records here, and its records in the graph and analytics stores. 3 people of North unit, and of no unit of South unit, will no longer see it or its cases.",
    );
    expect(res.text).not.toContain("move_needs_confirming");
    expect(hidden(res.text)).toEqual([{ _csrf: w.csrf, action: "move", dataset: "ds-suppliers", unit: "South unit", confirmed: "1" }]);
    expect(buttonsIn(main)).toEqual([{ words: "Move it", kind: "warning" }]);
  });

  it("DM4: Move it sends exactly {\"unit\", \"confirmed\": true}; the dataset is the new unit's and the move is said with its counts", async () => {
    const w = await world();
    const res = await move(w, { unit: "South unit", confirmed: "1" });
    expect(res.status).toBe(200);
    expect(writes(w.conduit)).toEqual([`POST /v1/admin/datasets/ds-suppliers/move ${JSON.stringify({ unit: "South unit", confirmed: true })}`]);
    expect(unitOf(w, "ds-suppliers")).toBe("South unit");
    expect(textOf(mainOf(res.text))).toContain(
      "Suppliers is now South unit's, with 2 cases. Rewritten: 8 records here, 5 graph items and 2 links, 7 events. 1 graph items another dataset also holds were left in North unit.",
    );
  });

  it("DM5: each refusal is the Conduit's words in the error summary, never its code; nothing chosen is refused on the page and sends nothing", async () => {
    const cases: [Partial<DatasetsConduitOptions>, Record<string, string>, number, string, string][] = [
      [{ members: ["ds-suppliers"] }, { unit: "South unit" }, 409, "dataset_in_a_composite", "This dataset is a member of a composite: take it out of the composite first, then move it."],
      [{}, { unit: "North unit" }, 409, "same_unit", "The dataset is already North unit's."],
      [{}, { unit: "West unit", confirmed: "1" }, 422, "unit_not_on_the_list", "West unit is not one of the organisation's units: choose one from the list, or add it in Admin › Organisation and units."],
    ];
    for (const [options, fields, status, code, words] of cases) {
      const w = await world(options);
      const res = await move(w, fields);
      expect(res.status, code).toBe(status);
      expect(errorSummaryOf(res.text)?.title, code).toBe("There is a problem");
      expect(textOf(mainOf(res.text)), code).toContain(words);
      expect(res.text, code).not.toContain(code);
      expect(unitOf(w, "ds-suppliers"), code).toBe("North unit");
    }
    const w = await world();
    const res = await move(w, {});
    expect(res.status).toBe(422);
    expect(textOf(mainOf(res.text))).toContain(W.moveMissing);
    expect(writes(w.conduit)).toEqual([]);
    expect(await isNotFound(w, await post(w, { action: "move", dataset: "ds-nowhere", unit: "South unit" }))).toBe(true);
    expect(writes(w.conduit)).toEqual([]);
  });

  it("DM6: a move's post with no anti-forgery token is refused and sends nothing", async () => {
    const w = await world();
    const res = await request(w.app).post(DATASETS).set("Cookie", w.cookie).type("form").send({ action: "move", dataset: "ds-suppliers", unit: "South unit", confirmed: "1" });
    expect(res.status).toBe(403);
    expect(w.conduit.calls).toEqual([]);
    expect(unitOf(w, "ds-suppliers")).toBe("North unit");
  });

  it("DM7: the move's pages have no script; the units are a fieldset with its legend, Continue a native button and Cancel a link", async () => {
    const w = await world();
    for (const html of [(await getAs(w, MOVE)).text, (await move(w, { unit: "South unit" })).text]) {
      const main = mainOf(html);
      expect(main).not.toMatch(/<script|\son[a-z]+=|\sstyle=/i);
      expect(main).toContain('<a href="/admin?section=datasets&amp;dataset=ds-suppliers">Cancel</a>');
    }
    expect(buttonsIn(mainOf((await getAs(w, MOVE)).text))).toEqual([{ words: "Continue", kind: "main" }]);
  });
});
