/**
 * The demo guide's walkthrough in the product (the owner's documentation order, 13 December 2026; scenario WK of
 * `spec/08_ACCEPTANCE_SCENARIOS.md`; `server/guideWalkthrough.ts`). Not the demo walkthrough panel (`walkthrough.ts`).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - an unsigned request served the walkthrough or a picture                                                     -> WK1
 *  - the page not the fragment made from DEMO_GUIDE.md part 1, a part or step without its anchor, a part unlisted -> WK2
 *  - a call to the Conduit, a form, a method other than GET answered                                              -> WK3
 *  - Help or How this works without the link to it                                                                -> WK4
 *  - a picture's name not checked before the disk is read, or a path out of the pictures' folder served            -> WK5
 */
import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { guideWalkthrough, guideWalkthroughPictures, partsOf } from "../../server/guideWalkthrough.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { GUIDE_WALKTHROUGH_LINK, GUIDE_WALKTHROUGH_WORDS } from "../../server/views/guideWalkthroughWords.js";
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

const GUIDE = readFileSync(new URL("../../../../DEMO_GUIDE.md", import.meta.url), "utf8");
const FRAGMENT = readFileSync(new URL("../../views/guides/walkthrough.html", import.meta.url), "utf8");
const PART = /<!-- walkthrough:begin -->\n([\s\S]*?)<!-- walkthrough:end -->/.exec(GUIDE)?.[1] ?? "";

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

describe("Scenario WK: the demo guide's walkthrough, behind sign-in", () => {
  it("WK1: an unsigned request for the walkthrough or a picture goes to sign-in", async () => {
    const { app } = await world();
    for (const path of ["/help/walkthrough", "/help/walkthrough/picture?name=p1-signin.png"]) {
      const res = await request(app).get(path);
      expect(res.status, path).toBe(302);
      expect(res.headers["location"]).toBe("/session/sign-in");
    }
  });

  it("WK2: the page is the fragment made from DEMO_GUIDE.md part 1, every part and step at its anchor, every part in its list", async () => {
    const { app, cookie } = await world();
    const page = await request(app).get("/help/walkthrough").set("Cookie", cookie);
    expect(page.status).toBe(200);
    const main = mainOf(page.text);
    expect(main).toContain(`<h1>${GUIDE_WALKTHROUGH_WORDS.title}</h1>`);
    expect(PART).not.toBe("");
    // The guide's anchors, each a heading's id on the page.
    const anchors = [...PART.matchAll(/<a id="(walkthrough-[a-z0-9-]+)"><\/a>/g)].map((m) => m[1] as string);
    expect(anchors.length).toBeGreaterThanOrEqual(50);
    for (const id of anchors) expect(main, id).toMatch(new RegExp(`<h[23] id="${id}">`));
    // The parts listed, in order, one link each.
    const parts = partsOf(FRAGMENT).map((p) => p.id);
    expect(parts).toEqual(anchors.filter((a) => /^walkthrough-part-\d+$/.test(a)));
    for (const id of parts) expect(main).toContain(`<a href="#${id}">`);
    // Its pictures are the served ones, and no address of the repository leaks into the page.
    expect(main).not.toContain("docs/images/");
    expect([...main.matchAll(/<img src="([^"]+)"/g)].every((m) => (m[1] as string).startsWith("/help/walkthrough/picture?name="))).toBe(true);
  });

  it("WK3: asks the Conduit nothing beyond the frame's reads, holds no form, and answers GET only", async () => {
    const { app, conduit, cookie, csrf } = await world();
    const page = await request(app).get("/help/walkthrough").set("Cookie", cookie);
    expect(page.status).toBe(200);
    expect(asLines(conduit.calls)).toEqual([...FRAME_READS]);
    expect(mainOf(page.text)).not.toMatch(/<form\b|<button\b|<input\b|<script\b/);
    for (const method of ["post", "put", "patch", "delete"] as const) {
      const sent = await request(app)[method]("/help/walkthrough").set("Cookie", cookie).set("X-CSRF-Token", csrf).type("form").send({ _csrf: csrf });
      expect(sent.status, method).toBe(404);
    }
    expect(guideWalkthrough.methods).toEqual(["GET"]);
    expect(guideWalkthroughPictures.methods).toEqual(["GET"]);
  });

  it("WK4: Help and How this works link to it", async () => {
    const { app, cookie } = await world();
    for (const path of ["/help", "/how-this-works"]) {
      const page = await request(app).get(path).set("Cookie", cookie);
      expect(page.status, path).toBe(200);
      expect(mainOf(page.text), path).toContain(`<a href="${GUIDE_WALKTHROUGH_LINK.href}">${GUIDE_WALKTHROUGH_LINK.text}</a>`);
    }
  });

  it("WK6 (cowork 021): its opening line says it is a worked example on the synthetic demo data, and what the pictures are without it", async () => {
    const { app, cookie } = await world();
    const page = await request(app).get("/help/walkthrough").set("Cookie", cookie);
    const main = mainOf(page.text).replace(/\s+/g, " ");
    expect(main).toContain("a worked example");
    expect(main).toContain("synthetic Prison Intelligence demo data");
    expect(main).toContain("On an install without the demo data, the pictures show what the steps look like, not your own data.");
  });

  it("WK7 (izi 029, p09): the way back to Help is the first thing in the page, before the title, as well as at the foot: Where you are names no parent here", async () => {
    const { app, cookie } = await world();
    const page = await request(app).get("/help/walkthrough").set("Cookie", cookie);
    const main = mainOf(page.text);
    const back = main.indexOf('href="/help"');
    expect(back).toBeGreaterThanOrEqual(0);
    expect(back).toBeLessThan(main.indexOf("<h1"));
    expect(main.split('href="/help"').length - 1).toBe(2);
  });

  it("WK5: a picture's name is one pattern, and nothing outside the pictures' folder is served", async () => {
    const { app, cookie } = await world();
    for (const name of ["..%2F..%2Fpackage.json", "%2E%2E", "walkthrough.html", "P1.PNG", ".hidden.png", "not-a-shot.png"]) {
      const res = await request(app).get(`/help/walkthrough/picture?name=${name}`).set("Cookie", cookie);
      expect(res.status, name).toBe(404);
      expect(res.headers["content-type"] ?? "", name).not.toMatch(/image\/png/);
    }
  });
});
