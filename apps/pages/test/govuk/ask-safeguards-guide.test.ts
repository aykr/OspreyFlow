/**
 * The Ask safeguards guide (0.7.6 P2; the frozen v9 prototype's `drawGuide()` in `ask.html`; `server/askSafeguardsGuide.ts`): a page of
 * static words under Help, built from F9's register (`server/askSafeguards.json`), read-only, behind the session, naming no right and
 * making no call.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - an unsigned request served the guide                                                                              -> AG1
 *  - a safeguard of the register not drawn with its number, name, words and anchor; a stage's heading missing;
 *    the count line not the register's                                                                                   -> AG2
 *  - one of the four parts not at its own address, or not saying its headings; an unknown part not the first            -> AG3
 *  - a call to the Conduit beyond the frame's reads, a form or control in the page, a method other than GET answered      -> AG4
 *  - a way back drawn for a value that is not a plain case id, or none for one that is                                    -> AG5
 *  - the guide's page not in the GOV.UK tree's route list                                                                -> AG6
 */
import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { ASK_SAFEGUARDS, ASK_STAGES, askGuideHref } from "../../server/askSafeguards.js";
import { askSafeguardsGuide } from "../../server/askSafeguardsGuide.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { GUIDE_PARTS, GUIDE_WORDS } from "../../server/views/askGuideWords.js";
import { testClock } from "../support/clock.js";
import { fakeConduit } from "../support/fakeConduit.js";
import type { FakeConduit } from "../support/fakeConduit.js";
import { FRAME_READS, asLines } from "../support/frameRead.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { providerFor } from "../support/studioWorld.js";

const conduits: FakeConduit[] = [];
afterEach(async () => {
  await Promise.all(conduits.splice(0).map((c) => c.stop()));
});

async function world() {
  const conduit = await fakeConduit([{ token: "unused", rights: [], cases: [] }]);
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor("unused-bearer"),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const res = await request(app).get("/session/sign-in");
  const cookie = cookieFrom(res);
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, cookie, csrf: csrfFromPage(home.text) };
}

const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html.replace(/<!--[\s\S]*?-->/g, ""))?.[1] ?? "";
const plainText = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("the Ask safeguards guide (P2)", () => {
  it("AG1: an unsigned request goes to sign-in", async () => {
    const { app } = await world();
    const res = await request(app).get("/help/ask-safeguards");
    expect(res.status).toBe(302);
    expect(res.headers["location"]).toBe("/session/sign-in");
  });

  it("AG2: every safeguard of the register, with its number, name, words and anchor, under its stage", async () => {
    const { app, cookie } = await world();
    const page = await request(app).get("/help/ask-safeguards").set("Cookie", cookie);
    expect(page.status).toBe(200);
    const main = mainOf(page.text);
    expect(main).toContain(`<h1>${GUIDE_WORDS.title}</h1>`);
    const text = plainText(main);
    expect(text).toContain("Eleven are in the service today. Six are new in 0.7.6.");
    for (const stage of ASK_STAGES) expect(main, stage).toContain(`<h2>${stage}</h2>`);
    expect([...main.matchAll(/data-ask-guide-safeguard="(AS-\d+)"/g)].map((m) => m[1])).toEqual([...ASK_SAFEGUARDS].sort((a, b) => a.stage - b.stage).map((s) => s.code));
    for (const s of ASK_SAFEGUARDS) {
      expect(main, s.code).toContain(`id="${s.code}"`);
      expect(text, s.code).toContain(`${s.code} ${s.name}`);
      for (const words of [s.does, s.see, s.not]) expect(text, s.code).toContain(words.replace(/'/g, "'"));
    }
  });

  it("AG3: the four parts are four addresses, each with its headings; an unknown part is the first", async () => {
    const { app, cookie } = await world();
    const heads: Record<string, string[]> = {
      safeguards: ["Before the model is called"],
      reading: ["Three marks", "Which safeguards can be flagged", "A worked example", "Two kinds of step"],
      limits: ["They do not make an answer correct."],
      background: ["Design choices", "Against the OWASP list for LLM applications (2025)", "In the words of guardrail libraries", "Further reading"],
    };
    for (const part of GUIDE_PARTS) {
      const page = await request(app).get(askGuideHref(undefined, undefined, part.id === "safeguards" ? undefined : part.id)).set("Cookie", cookie);
      expect(page.status, part.id).toBe(200);
      const main = mainOf(page.text);
      expect(main, part.id).toContain(`data-ask-guide-part="${part.id}"`);
      for (const h of heads[part.id] ?? []) expect(plainText(main), `${part.id}: ${h}`).toContain(h);
      // The row of parts: every part a link but the current, which is said, not linked.
      expect(main, part.id).toMatch(new RegExp(`aria-current="page">${part.name}<`));
      for (const other of GUIDE_PARTS) if (other.id !== part.id) expect(main, part.id).toContain(`>${other.name}</a>`);
    }
    const unknown = await request(app).get("/help/ask-safeguards?part=nothing").set("Cookie", cookie);
    expect(mainOf(unknown.text)).toContain('data-ask-guide-part="safeguards"');
  });

  it("AG4: asks the Conduit nothing beyond the frame's reads, holds no form, and answers GET only", async () => {
    const { app, conduit, cookie, csrf } = await world();
    for (const part of GUIDE_PARTS) {
      const page = await request(app).get(`/help/ask-safeguards?part=${part.id}`).set("Cookie", cookie);
      expect(page.status).toBe(200);
      expect(mainOf(page.text)).not.toMatch(/<form\b|<button\b|<input\b|<script\b|<select\b|<textarea\b/);
    }
    expect(asLines(conduit.calls)).toEqual([...FRAME_READS, ...FRAME_READS, ...FRAME_READS, ...FRAME_READS]);
    for (const method of ["post", "put", "patch", "delete"] as const) {
      const sent = await request(app)[method]("/help/ask-safeguards").set("Cookie", cookie).set("X-CSRF-Token", csrf).type("form").send({ _csrf: csrf });
      expect(sent.status, method).toBe(404);
    }
    expect(askSafeguardsGuide.methods).toEqual(["GET"]);
    expect(askSafeguardsGuide.trees).toEqual(["govuk"]);
  });

  it("AG5: the way back to Ask AI is drawn for a plain case id alone, and the parts keep it", async () => {
    const { app, cookie } = await world();
    const page = await request(app).get("/help/ask-safeguards?case=case-1&part=limits").set("Cookie", cookie);
    const main = mainOf(page.text);
    expect(main).toContain('href="/cases/ask?case=case-1"');
    expect(main).toContain("Back to Ask AI");
    expect(main).toContain('href="/help/ask-safeguards?case=case-1"');
    for (const bad of ["a%2Fb", ".."]) {
      const refused = await request(app).get(`/help/ask-safeguards?case=${bad}`).set("Cookie", cookie);
      expect(mainOf(refused.text), bad).not.toContain("Back to Ask AI");
    }
    expect(mainOf((await request(app).get("/help/ask-safeguards").set("Cookie", cookie)).text)).not.toContain("Back to Ask AI");
  });

  it("AG6: the page is in the GOV.UK tree's route list", () => {
    const routes = readFileSync(new URL("../../tree-govuk/routes.yaml", import.meta.url), "utf8");
    expect(routes).toMatch(/^ {2}- \/help\/ask-safeguards$/m);
  });
});
