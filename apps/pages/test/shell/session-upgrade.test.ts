/**
 * ADR-163 step 2: "A session record stored by 0.7.6's code is read by the new code, and the person stays signed in with their pending
 * banner." Decision 3: the store, its key prefix and the stored shape do not change.
 *
 * HOW THE RECORD IS MADE: BY 0.7.6'S OWN CODE. The session's code at the `v0.7.6` tag (`git show v0.7.6:<path>`) is, byte for byte, the
 * code here, the import lines aside (step 1 and step 2 move files, so a relative path in an import changes and nothing else):
 *  - `sessionPolicy.ts` (the record, its check `isSessionRecord`, the cookie's name, the lifetimes);
 *  - `sessionStore.ts` (the key prefix and the store);
 *  - `expressStore.ts` (the writer and reader: `JSON.stringify` of `express-session`'s data, and its check on read);
 *  - `app.ts`'s `session({ … })` options, and `express-session` 1.19.0.
 * SU0 holds that against the tag's own SHA-256s, recorded below from `git show v0.7.6:…` on 23 December 2026 (each file is looked for in
 * `server/` and in `areas/shell/server/`, so it holds before and after the move; each relative import's path is written `./<name>`
 * before hashing, which leaves the tag's own text unchanged). So the writer that runs here IS 0.7.6's writer, and SU1 has it write the
 * record through the real app: a person signs in against the fake provider, and a page sets its banner as 0.7.6's pages set one
 * (`req.session.boardSaid = { board, words }`, `boardsPictures.ts`). The stored text is taken from that store as it is.
 *
 * THE UPGRADE. A second app, started afresh (the new code, as after a restart), is given that text in its store at the same key; the
 * browser's cookie is the session's own identifier, signed. The new code's page reads the person and the banner through the door
 * (`requestContext`, `pageState.take`): the person is signed in, the banner is said once.
 *
 * Which test fails if the invariant is broken (rule 12; each plant takes the shape the stored text really has, rule 15):
 *  - the session's code changed since 0.7.6 outside its import lines                      -> SU0 (plants: the cookie's name, the prefix)
 *  - the new code reading the record under another key, or a shape it cannot read         -> SU2 (plants: `auth` renamed, `v` 2, `subject` renamed)
 *  - the new code reading the banner at another key (Q4 (b)'s area space)                 -> SU2 (plant: `boardSaid` under `page:`)
 *  - the person signed out, or the banner lost or said twice, across the upgrade          -> SU1
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { Request, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestContext } from "../../server/door.js";
import type { PageModule } from "../../server/pages.js";
import { SESSION_KEY_PREFIX } from "../../areas/shell/server/sessionStore.js";
import { APP_DIR } from "../../scripts/reachAcross.mjs";
import { request, signedCookie } from "../support/http.js";
import { PLAIN_PAGE } from "../support/plainPage.js";
import { rig, signInAs, stopRigs } from "../support/providerRig.js";
import type { Rig } from "../support/providerRig.js";

vi.setConfig({ testTimeout: 30_000 });
afterEach(stopRigs);

/** SHA-256 of each file's text at `v0.7.6` (`git show v0.7.6:OspreyFlow_Core/apps/pages/server/<name> | sha256sum`). */
const AT_076: Record<string, string> = {
  "sessionPolicy.ts": "4b1d2db8cb8cc7f6f1991031f9afd9aa8dcd0a126a1841584b14379dea8b87e5",
  "sessionStore.ts": "505ab188039602fd0157b6fadc81de84b1374ba8bf7d1a0b2d7ee2ec79425ffd",
  "expressStore.ts": "df2d0bab4d57c5dfd3998f43fb25248b0caa5d9fc5357bf702ff825702950196",
};
/** SHA-256 of `app.ts`'s `session({ … })` options at `v0.7.6` (twelve lines, from `    session({` to its `    }),`). */
const SESSION_OPTIONS_AT_076 = "8acf7f3ad9464a71a0f8bf53ed8c646c594ced6d22f48e5c0ef0bd89884c5a0f";
const EXPRESS_SESSION_AT_076 = "1.19.0";

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

/** Each relative import's path written `./<name>`: what a move changes, and nothing else. */
export function importsAsAtTheTag(text: string): string {
  return text.replace(/(\bfrom\s+["'])\.{1,2}\/(?:[^"']*\/)?([^"'/]+)(["'])/g, "$1./$2$3");
}

/** The session file's text, in `server/` before step 2's move or in `areas/shell/server/` after. */
function sessionFile(name: string): string {
  for (const dir of ["server", "areas/shell/server"]) {
    const path = join(APP_DIR, dir, name);
    if (existsSync(path)) return readFileSync(path, "utf8");
  }
  throw new Error(`${name} is in neither server/ nor areas/shell/server/`);
}

/** `app.ts`'s `session({ … })` options, as text. */
export function sessionOptions(appText: string): string {
  const start = appText.indexOf("    session({\n");
  const end = appText.indexOf("\n    }),\n", start);
  if (start < 0 || end < 0) return "";
  return appText.slice(start, end + "\n    }),\n".length);
}

const asAtTheTag = (name: string, text: string): boolean => sha256(importsAsAtTheTag(text)) === AT_076[name];

const BANNER = { board: "c1\nb1", words: "The picture was added." };

/** Before the upgrade: a page sets its banner as 0.7.6's pages do (`boardsPictures.ts`: `req.session.boardSaid = { board, words }`). */
const beforePage: PageModule = {
  id: "upgrade-before",
  path: "/_test/upgrade-before",
  methods: ["GET"],
  trees: ["govuk"],
  handler: (req: Request, res: Response) => {
    req.session.boardSaid = { board: BANNER.board, words: BANNER.words };
    req.session.lastCaseId = "c1";
    res.status(200).send("kept");
  },
};

/** After the upgrade: the new code's page reads the person and the banner through the door. */
const afterPage: PageModule = {
  id: "upgrade-after",
  path: "/_test/upgrade-after",
  methods: ["GET"],
  trees: ["govuk"],
  handler: (req: Request, res: Response) => {
    const context = requestContext(req);
    const said = context.pageState.take("boardSaid");
    res.status(200).json({ signedIn: context.signedIn, name: context.displayName ?? null, said: said ?? null, last: context.pageState.get("lastCaseId") ?? null });
  },
};

const PAGES = [beforePage, afterPage];
const upgradeRig = (): Promise<Rig> => rig({ pages: PAGES, functionIds: new Set(PAGES.map((p) => p.id)) });

/** The session as 0.7.6's writer stores it: signed in through the real app, a banner set, the stored text taken as it is. */
async function storedBy076(): Promise<{ text: string; name: string }> {
  const old = await upgradeRig();
  const person = await signInAs(old);
  expect((await request(old.app).get("/_test/upgrade-before").set("Cookie", person.cookie)).status).toBe(200);
  const text = await old.store.get(`${SESSION_KEY_PREFIX}${person.id}`);
  if (text === null) throw new Error("0.7.6's writer stored nothing");
  const name = (JSON.parse(text) as { auth: { displayName: string } }).auth.displayName;
  return { text, name };
}

const SID = "UpgradeSessionId".padEnd(42, "0") + "1";

/** A fresh app (the new code) given `text` at the session's key: what its page says, twice, and what a signed-in page answers. */
async function afterUpgrade(text: string): Promise<{ first: string; second: string; plain: number }> {
  const fresh = await upgradeRig();
  expect(SID).toMatch(/^[A-Za-z0-9_-]{43}$/);
  await fresh.store.set(`${SESSION_KEY_PREFIX}${SID}`, text, 3600);
  const cookie = signedCookie(SID);
  const said = async (): Promise<string> => {
    const res = await request(fresh.app).get("/_test/upgrade-after").set("Cookie", cookie);
    return res.status === 200 ? JSON.stringify(res.body) : `${res.status} ${String(res.headers["location"] ?? "")}`;
  };
  const first = await said();
  const second = await said();
  const plain = (await request(fresh.app).get(PLAIN_PAGE).set("Cookie", cookie)).status;
  return { first, second, plain };
}

describe("a session stored by 0.7.6 is read by the new code (ADR-163 step 2)", () => {
  it("SU0: the session's writer and reader are 0.7.6's, byte for byte but for their import paths; a change outside them is caught", () => {
    for (const name of Object.keys(AT_076)) expect(asAtTheTag(name, sessionFile(name)), name).toBe(true);
    expect(sha256(sessionOptions(readFileSync(join(APP_DIR, "server", "app.ts"), "utf8")))).toBe(SESSION_OPTIONS_AT_076);
    const pkg = JSON.parse(readFileSync(join(APP_DIR, "package.json"), "utf8")) as { dependencies: Record<string, string> };
    expect(pkg.dependencies["express-session"]).toBe(EXPRESS_SESSION_AT_076);

    // The import paths of a move are let through (step 2 moves these files into the shell's folder) ...
    const policy = sessionFile("sessionPolicy.ts");
    const moved = policy.replace(/from "\.[^"]*\/([^"/]+\.js)"/g, 'from "../../somewhere/else/$1"');
    expect(moved).not.toBe(policy);
    expect(asAtTheTag("sessionPolicy.ts", moved)).toBe(true);
    // ... and nothing else: the cookie's name, the key prefix, a stored field.
    expect(asAtTheTag("sessionPolicy.ts", policy.replace('"osprey_pages"', '"osprey_pages2"'))).toBe(false);
    expect(asAtTheTag("sessionPolicy.ts", policy.replace('r["v"] === 1', 'r["v"] === 2'))).toBe(false);
    const store = sessionFile("sessionStore.ts");
    expect(store).toContain("SESSION_KEY_PREFIX");
    expect(asAtTheTag("sessionStore.ts", store.replace(/SESSION_KEY_PREFIX = "([^"]+)"/, 'SESSION_KEY_PREFIX = "$1v2:"'))).toBe(false);
  });

  it("SU1: the person stays signed in across the upgrade, and the pending banner is said once", async () => {
    const { text, name } = await storedBy076();
    const record = JSON.parse(text) as Record<string, unknown>;
    expect(Object.keys(record).sort()).toEqual(["auth", "boardSaid", "cookie", "lastCaseId"]);
    expect(record["boardSaid"]).toEqual(BANNER);

    const after = await afterUpgrade(text);
    expect(after.first).toBe(JSON.stringify({ signedIn: true, name, said: BANNER, last: "c1" }));
    expect(after.second).toBe(JSON.stringify({ signedIn: true, name, said: null, last: "c1" }));
    expect(after.plain).toBe(200);
  });

  it("SU2: a record under a changed key, or in a shape the new code cannot read, is not read as signed in with its banner (the plants)", async () => {
    const { text, name } = await storedBy076();
    const good = JSON.stringify({ signedIn: true, name, said: BANNER, last: "c1" });
    const plants: Record<string, string> = {
      "the sign-in record under another key": text.replace('"auth":', '"signIn":'),
      "the record's version changed": text.replace('"v":1,', '"v":2,'),
      "a field of the record under another name": text.replace('"subject":', '"sub":'),
      "the banner under an area's own space (Q4 (b))": text.replace('"boardSaid":', '"page:boardSaid":'),
    };
    for (const [what, planted] of Object.entries(plants)) expect(planted, what).not.toBe(text);
    const outcomes: Record<string, string> = {};
    for (const [what, planted] of Object.entries(plants)) outcomes[what] = (await afterUpgrade(planted)).first;
    for (const [what, first] of Object.entries(outcomes)) expect(first, what).not.toBe(good);
    // The record's plants sign the person out (sent to sign in); the banner's keeps them signed in with no banner.
    expect(outcomes["the sign-in record under another key"]).toMatch(/^30[23] /);
    expect(outcomes["the record's version changed"]).toMatch(/^30[23] /);
    expect(outcomes["a field of the record under another name"]).toMatch(/^30[23] /);
    expect(outcomes["the banner under an area's own space (Q4 (b))"]).toBe(JSON.stringify({ signedIn: true, name, said: null, last: "c1" }));
  });
});
