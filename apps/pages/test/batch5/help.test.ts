/**
 * Help and the accessibility and cookies statements (0.7.5 batch 5, slices C1 and C2), on the design-system pack:
 *  - REQ-072: the every-page rules (`checkPage`) on Help and the statements, and their text contrast with the stylesheet the build writes;
 *  - REQ-076 ("Awaiting the department"; backlog B8 waits on the client's answer): both statements stay behind sign-in, reached from
 *    the frame's footer links with scripts off, the cookies statement at its own place on the page.
 *
 * Which test fails if it is broken (rule 12):
 *  - a template left in the tree's legacy folder, or a govuk- class written into one                                   -> HS1
 *  - Help or the statements breaking an every-page rule (a raw table, a key's name in monospace not marked a raw value) -> HS2
 *  - their text failing WCAG 2.2 AA contrast                                                                             -> HS3
 *  - a statement not reached by its footer link with scripts off, or the cookies link not to its own place              -> HS4
 *  - a statement not answering a person who is not signed in, or Help answering one (cowork 018/019, the owner's word of
 *    13 December 2026: the statements are public; Help stays behind sign-in)                                         -> HS5
 */
import { existsSync, readFileSync } from "node:fs";

import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { closeAll, openPage } from "../kit/page.js";
import type { Recording } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { builtStylesheet, contrastProblems, saidOf } from "../kit/contrast.js";
import { follow } from "../kit/scriptsOff.js";
import { request } from "../support/http.js";
import { INVESTIGATE_PARTS } from "../support/rights.js";

afterEach(closeAll);

const at = (path: string): URL => new URL(`../../${path}`, import.meta.url);
const FRAME: Recording = {
  answers: [
    { request: "GET /v1/me/rights", status: 200, body: { rights: [...INVESTIGATE_PARTS] } },
    { request: "GET /v1/handling-scheme", status: 404, body: { detail: "Not Found" } },
  ],
};

describe("Help and the statements", () => {
  it("HS1: the templates are in views/ and write no govuk- class of their own", () => {
    for (const name of ["help", "statements"]) {
      expect(existsSync(at(`tree-govuk/${name}.njk`)), name).toBe(false);
      expect([...readFileSync(at(`views/${name}.njk`), "utf8").matchAll(/\bgovuk-[a-z0-9_-]+/g)], name).toEqual([]);
    }
  });

  it("HS2 (REQ-072): Help and the statements keep the every-page rules", async () => {
    for (const path of ["/help", "/accessibility-statement"]) {
      const page = await openPage(path, { recording: FRAME });
      expect(page.status, path).toBe(200);
      await checkPage(page);
    }
  });

  describe("contrast", () => {
    let css = "";
    beforeAll(async () => {
      css = await builtStylesheet();
    }, 120_000);
    it("HS3 (REQ-072): their text meets WCAG 2.2 AA with the stylesheet the build writes", async () => {
      const found: string[] = [];
      for (const path of ["/help", "/accessibility-statement"]) {
        const page = await openPage(path, { recording: FRAME });
        found.push(...saidOf(await contrastProblems(page.html, css)).map((p) => `${path}: ${p}`));
      }
      expect(found).toEqual([]);
    }, 120_000);
  });

  it("HS4 (REQ-076): each statement is reached by its footer link with scripts off; the cookies one at its own place", async () => {
    const help = await openPage("/help", { recording: FRAME });
    const accessibility = await follow(help, "Accessibility statement");
    expect(accessibility.url).toBe("/accessibility-statement");
    expect(accessibility.status).toBe(200);
    expect(help.html).toMatch(/href="\/accessibility-statement#cookies"[^>]*>\s*Cookies/);
    expect(accessibility.html).toMatch(/<h2[^>]*id="cookies"/);
  });

  it("HS5 (REQ-076; the owner, 13 December 2026, accessibility statement public (cowork 022)): both statements answer a person who is not signed in; Help is still sent to sign-in", async () => {
    const page = await openPage("/help", { recording: FRAME });
    for (const path of ["/accessibility-statement", "/accessibility-statement#cookies"]) {
      const res = await request(page.app).get(path);
      expect(res.status, path).toBe(200);
    }
    const help = await request(page.app).get("/help");
    expect(help.status).toBe(302);
    expect(String(help.headers["location"])).toMatch(/\/session\/sign-in/);
  });
});
