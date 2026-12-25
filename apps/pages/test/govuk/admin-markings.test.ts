/**
 * Admin › Markings and grading (ADR-157; 0.7.6 items UX16, UX23, UX24; hand-off 039 "the Markings page"): the managed markings list,
 * lowest first, its changes, the starting profiles and the grading scheme every new grade is given in, all `administer_system`'s. Each
 * write is one call to the Conduit's route, whose refusals are said in the page's words. Against a fixture Conduit that refuses as the
 * routes do, in their order (`adminMarkingsConduit.ts`, rule 15).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the list not lowest first, a marking's state not said, an action offered the route would refuse      -> MK1
 *  - a marking added with more than its label and place, a refusal not said or the words lost              -> MK2
 *  - a rename sending more than the label, or a refusal not said                                           -> MK3
 *  - Retire and Offer again not each one call                                                              -> MK4
 *  - Delete without its confirmation, or a refusal not said                                                -> MK5
 *  - Move sending anything but the whole list with one swap, a used marking offered a move                 -> MK6
 *  - a profile not applied by its name alone                                                               -> MK7
 *  - the grading scheme not chosen from those offered, or a refusal not said                               -> MK8
 *  - the section offered or answered without administer_system; anything sent for such a person          -> MK9
 *  - a script, a form with no anti-forgery token                                                           -> MK10
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { ADMIN_MARKINGS_WORDS as W } from "../../server/views/adminMarkingsWords.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { bannerWords, choicesOf, errorSummaryOf, rowsIn } from "../batch5/support/read.js";
import { ADMINISTER_SYSTEM, START, markingsConduit } from "./adminMarkingsConduit.js";
import type { Marking, MarkingsConduit } from "./adminMarkingsConduit.js";

const LIST = "/admin?section=markings";
const NOWHERE = "/nothing-is-served-here";
const conduits: MarkingsConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  conduit: MarkingsConduit;
  cookie: string;
  csrf: string;
}

async function world(options: { rights?: string[]; markings?: Marking[] } = {}): Promise<World> {
  const token = bearer();
  const conduit = await markingsConduit({ readers: [{ token, rights: options.rights ?? [ADMINISTER_SYSTEM] }], ...(options.markings ? { markings: options.markings } : {}) });
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 4096, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
    log: () => undefined,
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, cookie, csrf: csrfFromPage(home.text) };
}

const getAs = (w: World, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const post = (w: World, fields: Record<string, string>) => request(w.app).post(LIST).set("Cookie", w.cookie).type("form").send({ _csrf: w.csrf, ...fields });
const writes = (c: MarkingsConduit): string[] => c.calls.filter((call) => call.method !== "GET").map((call) => `${call.method} ${call.url} ${call.body ?? ""}`.trim());
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html.replace(/<!--[\s\S]*?-->/g, ""))?.[1] ?? "";
const steady = (html: string): string => html.replace(/nonce="[^"]*"/g, 'nonce="N"').replace(/(name="csrf-token" content=|name="_csrf" value=)"[^"]*"/g, '$1"T"');
const ENC = (path: string): string => path.replace(/&/g, "&amp;");

describe("Admin › Markings and grading (the govuk tree)", () => {
  it("MK1: the list, lowest first: each marking's label, code and state; the lowest said so; only the actions the route would take", async () => {
    const w = await world({ markings: [...START.slice(0, 3), { code: "SYNTHETIC-HIGH", label: "Synthetic high", retired: true, used: false }] });
    const page = await getAs(w, LIST);
    expect(page.status).toBe(200);
    const rows = rowsIn(page.text, W.caption);
    expect(rows.map((r) => r.slice(0, 3))).toEqual([
      ["Public", "PUBLIC", `${W.used} ${W.lowestTag}`],
      ["Official", "OFFICIAL", W.used],
      ["Official, sensitive", "OFFICIAL-SENSITIVE", W.notUsed],
      ["Synthetic high", "SYNTHETIC-HIGH", `${W.notUsed} ${W.retiredTag}`],
    ]);
    const actions = rows.map((r) => r[3] ?? "");
    // The lowest: renamed only. A used marking: renamed and retired, never moved or deleted. An unused one: moved, retired, deleted.
    expect(actions[0]).toBe(W.renameLink("Public"));
    expect(actions[1]).toBe(`${W.renameLink("Official")} ${W.retireButton("Official")}`);
    expect(actions[2]).toContain(W.deleteLink("Official, sensitive"));
    // Down the table, past an unused marking; never up past a used one.
    expect(actions[2]).toContain(W.moveDown("Official, sensitive"));
    expect(actions[2]).not.toContain(W.moveUp("Official, sensitive"));
    expect(actions[3]).toContain(W.restoreButton("Synthetic high"));
    expect(writes(w.conduit)).toEqual([]);
  });

  it("MK2: Add a marking sends its label and the marking it goes above, once; a blank label is said and nothing sent; a held label is said, the words kept", async () => {
    const w = await world();
    const added = await post(w, { action: "add", label: "Synthetic middle", above: "OFFICIAL" });
    expect(added.status).toBe(303);
    expect(writes(w.conduit)).toEqual([`POST /v1/admin/markings ${JSON.stringify({ label: "Synthetic middle", above: "OFFICIAL" })}`]);
    expect(bannerWords((await getAs(w, LIST)).text).join(" ")).toContain(W.added("Synthetic middle"));
    w.conduit.calls.splice(0);
    const blank = await post(w, { action: "add", label: "  ", above: "OFFICIAL" });
    expect(blank.status).toBe(422);
    expect(errorSummaryOf(blank.text)?.items.map((i) => i.words)).toEqual([W.labelMissing]);
    expect(writes(w.conduit)).toEqual([]);
    const held = await post(w, { action: "add", label: "official", above: "PUBLIC" });
    expect(held.status).toBe(409);
    expect(textOf(mainOf(held.text))).toContain("A marking is already called official.");
    expect(mainOf(held.text)).toContain('value="official"');
  });

  it("MK3: Rename is its own page, sending the label alone; a held label is said in the page's words", async () => {
    const w = await world();
    const form = await getAs(w, `${LIST}&rename=OFFICIAL`);
    expect(form.status).toBe(200);
    expect(mainOf(form.text)).toContain('value="Official"');
    const done = await post(w, { action: "rename", marking: "OFFICIAL", label: "Official (UK)" });
    expect(done.status).toBe(303);
    expect(writes(w.conduit)).toEqual([`PUT /v1/admin/markings/OFFICIAL ${JSON.stringify({ label: "Official (UK)" })}`]);
    const held = await post(w, { action: "rename", marking: "OFFICIAL-SENSITIVE", label: "Public" });
    expect(held.status).toBe(409);
    expect(textOf(mainOf(held.text))).toContain("A marking is already called Public.");
    expect((await getAs(w, `${LIST}&rename=NOWHERE`)).status).toBe(404);
  });

  it("MK4: Retire and Offer again are each one call, then the list says so once", async () => {
    const w = await world();
    expect((await post(w, { action: "retire", marking: "OFFICIAL" })).status).toBe(303);
    expect((await post(w, { action: "restore", marking: "OFFICIAL" })).status).toBe(303);
    expect(writes(w.conduit)).toEqual(["POST /v1/admin/markings/OFFICIAL/retire", "POST /v1/admin/markings/OFFICIAL/restore"]);
    const lowest = await post(w, { action: "retire", marking: "PUBLIC" });
    expect(lowest.status).toBe(409);
    expect(textOf(mainOf(lowest.text))).toContain("The lowest marking cannot be retired.");
  });

  it("MK5: Delete asks first and sends nothing; confirmed, one DELETE; a marking in use is said, retire it instead", async () => {
    const w = await world();
    const ask = await getAs(w, `${LIST}&delete=SYNTHETIC-HIGH`);
    expect(ask.status).toBe(200);
    expect(textOf(mainOf(ask.text))).toContain(W.deleteSays("Synthetic high"));
    expect(writes(w.conduit)).toEqual([]);
    expect((await post(w, { action: "delete", marking: "SYNTHETIC-HIGH" })).status).toBe(303);
    expect(writes(w.conduit)).toEqual(["DELETE /v1/admin/markings/SYNTHETIC-HIGH"]);
    const used = await post(w, { action: "delete", marking: "OFFICIAL" });
    expect(used.status).toBe(409);
    expect(textOf(mainOf(used.text))).toContain("That marking is in use: retire it instead.");
    // A used marking is offered no Delete: its confirmation is the page of a path nothing serves.
    const page = await getAs(w, `${LIST}&delete=OFFICIAL`);
    const nowhere = await getAs(w, NOWHERE);
    expect([page.status, steady(page.text) === steady(nowhere.text)]).toEqual([404, true]);
  });

  it("MK6: Move up sends the whole list with that marking and the one below it swapped; a refusal is said", async () => {
    const w = await world();
    expect((await post(w, { action: "move", marking: "SYNTHETIC-HIGH", direction: "up" })).status).toBe(303);
    expect(writes(w.conduit)).toEqual([`PUT /v1/admin/markings/order ${JSON.stringify({ codes: ["PUBLIC", "OFFICIAL", "SYNTHETIC-HIGH", "OFFICIAL-SENSITIVE"] })}`]);
    w.conduit.calls.splice(0);
    const used = await post(w, { action: "move", marking: "SYNTHETIC-HIGH", direction: "up" });
    expect(used.status).toBe(409);
    expect(textOf(mainOf(used.text))).toContain("A marking already used keeps its place");
  });

  it("MK7: a starting profile is applied by its name alone", async () => {
    const w = await world();
    const page = await getAs(w, LIST);
    expect(textOf(mainOf(page.text))).toContain("uk-government");
    expect((await post(w, { action: "profile", profile: "uk-government" })).status).toBe(303);
    expect(writes(w.conduit)).toEqual([`POST /v1/admin/markings/profile ${JSON.stringify({ profile: "uk-government" })}`]);
  });

  it("MK8: the grading scheme is chosen from those offered, the current one chosen; saved, one PUT; a refusal is said", async () => {
    const w = await world();
    const page = await getAs(w, LIST);
    expect(choicesOf(page.text, "scheme").map((c) => [c.value, c.checked])).toEqual([["3x5x2", true], ["5x5x5", false]]);
    expect((await post(w, { action: "grading", scheme: "5x5x5" })).status).toBe(303);
    expect(writes(w.conduit)).toEqual([`PUT /v1/admin/grading-scheme ${JSON.stringify({ scheme: "5x5x5" })}`]);
    // Drawn again from the route: the scheme now chosen is the one chosen on the page, not the first listed.
    expect(choicesOf((await getAs(w, LIST)).text, "scheme").map((c) => [c.value, c.checked])).toEqual([["3x5x2", false], ["5x5x5", true]]);
    const refused = await post(w, { action: "grading", scheme: "nonsense" });
    expect(refused.status).toBe(422);
    expect(textOf(mainOf(refused.text))).toContain("Choose one of the schemes offered");
  });

  it("MK9: without administer_system the section names the right (REQ-044, as every Admin section), and nothing is sent", async () => {
    const w = await world({ rights: ["manage_people"] });
    const page = await getAs(w, LIST);
    expect(page.status).toBe(403);
    expect(textOf(mainOf(page.text))).toContain("Administer system");
    w.conduit.calls.splice(0);
    await post(w, { action: "retire", marking: "OFFICIAL" });
    expect(writes(w.conduit)).toEqual([]);
    expect(mainOf((await getAs(w, "/admin")).text)).not.toContain(ENC(LIST));
  });

  it("MK10: no script; every form carries the anti-forgery token, and a write without it sends nothing", async () => {
    const w = await world();
    for (const path of [LIST, `${LIST}&rename=OFFICIAL`, `${LIST}&delete=SYNTHETIC-HIGH`]) {
      const html = mainOf((await getAs(w, path)).text);
      expect(html, path).not.toMatch(/<script|\son[a-z]+=|\sstyle=/i);
      const forms = html.match(/<form\b[^>]*method="post"[\s\S]*?<\/form>/g) ?? [];
      expect(forms.every((f) => f.includes('name="_csrf"')), path).toBe(true);
    }
    w.conduit.calls.splice(0);
    await request(w.app).post(LIST).set("Cookie", w.cookie).type("form").send({ action: "retire", marking: "OFFICIAL" });
    expect(writes(w.conduit)).toEqual([]);
    // The foot's way on says where it goes, as every Admin section's (the layout tracker, 19 December: it said this page's own name).
    const foot = mainOf((await getAs(w, LIST)).text);
    expect(foot).toContain('<p><a href="/">Back to Home</a></p>');
    expect(foot).not.toContain(`>${W.back}</a>`);
  });
});
