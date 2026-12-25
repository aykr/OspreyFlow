/**
 * The handling-code glossary (0.7.6 item 8.6): where Admin gives handling codes (Invite, a person's access), each is named by the
 * deployment's own handling scheme, its label with the code after it ("Open to all (OPEN)"), with v8's hint under the legend: "Items
 * with a handling code are shown only to people who hold it." The code is still what is sent; a code the scheme gives no label is the
 * code alone. Nothing about who may give a code changes (the shared rule and the Conduit's refusals stand).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - Invite naming a code by its letters alone, sending the label, or dropping the hint        -> GL1;
 *  - a person's access naming a code by its letters alone, or the kept hint naming the letters -> GL2;
 *  - a label the same as the code said twice, or a missing label inventing one                 -> GL3.
 *
 * Synthetic codes, labels, people and units.
 */
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { ADMIN_INVITE_WORDS, codeNamesOf } from "../../server/views/adminInviteWords.js";
import { choicesOf } from "../batch5/support/read.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { MANAGE_PEOPLE, SCHEME, account, adminConduit } from "./adminPeopleConduit.js";

/** The fixture's scheme, its codes given labels as a deployment's scheme file gives them (PARTNER left without one). */
const SCHEME_WITH_LABELS = {
  name: "synthetic-scheme",
  classification: SCHEME.classification,
  handling_codes: { OPEN: { label: "Open to all" }, RESTRICTED: { label: "Restricted circulation" }, PARTNER: {} },
  action_codes: {},
  sanitisation_codes: {},
};

const stops: (() => Promise<void>)[] = [];
afterEach(async () => {
  while (stops.length > 0) await stops.pop()?.();
});

async function world() {
  const token = bearer();
  const conduit = await adminConduit({
    readers: [{ token, rights: [MANAGE_PEOPLE], clearance: "OFFICIAL-SENSITIVE", codes: ["OPEN", "PARTNER"] }],
    people: [account({ id: "p-blake", username: "blake.sample", name: "Blake Sample", roles: ["analyst"], clearance: "OFFICIAL", org_unit: "unit-north", receivable_handling_codes: ["OPEN", "RESTRICTED"] })],
    units: ["unit-north", "unit-south"],
    scheme_answer: { status: 200, body: SCHEME_WITH_LABELS },
  });
  stops.push(() => conduit.stop());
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

const codes = (html: string) => choicesOf(html, "receivable_handling_codes").map((c) => ({ value: c.value, label: c.label, disabled: c.disabled }));

describe("the handling-code glossary (8.6)", () => {
  it("GL1: Invite names each code the giver may give by the scheme's label, the code after it, and sends the code", async () => {
    const w = await world();
    const form = await request(w.app).get("/admin?section=people&invite=1").set("Cookie", w.cookie);
    expect(form.status).toBe(200);
    expect(codes(form.text)).toEqual([
      { value: "OPEN", label: "Open to all (OPEN)", disabled: false },
      { value: "PARTNER", label: "PARTNER", disabled: false },
    ]);
    const text = textOf(form.text);
    expect(text).toContain(ADMIN_INVITE_WORDS.codesHint);
    expect(text).toContain("the handling codes Open to all (OPEN), PARTNER");
    const sent = await request(w.app)
      .post("/admin?section=people")
      .set("Cookie", w.cookie)
      .type("form")
      .send({ _csrf: w.csrf, action: "invite", username: "casey.sample", first_name: "Casey", last_name: "Sample", email: "", clearance: "OFFICIAL", org_unit: "unit-north", receivable_handling_codes: "OPEN", roles: "analyst" });
    expect(sent.status).toBe(200);
    const posted = w.conduit.calls.filter((c) => c.method === "POST" && c.url === "/v1/admin/people");
    expect(posted.map((c) => (JSON.parse(c.body ?? "{}") as { receivable_handling_codes?: string[] }).receivable_handling_codes)).toEqual([["OPEN"]]);
  });

  it("GL2: a person's access names every code by the glossary, the one the giver lacks kept in its name", async () => {
    const w = await world();
    const page = await request(w.app).get("/admin?section=people&person=p-blake").set("Cookie", w.cookie);
    expect(page.status).toBe(200);
    expect(codes(page.text)).toEqual([
      { value: "OPEN", label: "Open to all (OPEN)", disabled: false },
      { value: "RESTRICTED", label: expect.stringContaining("Restricted circulation (RESTRICTED)") as unknown as string, disabled: true },
      { value: "PARTNER", label: "PARTNER", disabled: false },
    ]);
    const text = textOf(page.text);
    expect(text).toContain("Kept. You can't give or take away Restricted circulation (RESTRICTED), because you don't hold it.");
    expect(text).toContain(ADMIN_INVITE_WORDS.codesHint);
  });

  it("GL3: a label the same as its code, or none, is the code alone", () => {
    expect(codeNamesOf({ P: { label: "Lawful sharing permitted" }, C: { label: "C" }, R: {}, X: { label: "  " } })).toEqual({
      P: "Lawful sharing permitted (P)",
      C: "C",
      R: "R",
      X: "X",
    });
  });
});
