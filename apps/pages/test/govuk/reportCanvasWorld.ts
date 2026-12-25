/**
 * The report canvas tests' shared setup (0.7.5 group 6): a signed-in app on `reportCanvasConduit.ts`, optionally over the group 6 seed
 * (`reportsSeed.ts`), and the helpers the page tests read a page with.
 */
import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach } from "vitest";

import { createApp } from "../../server/app.js";
import { ALL_PAGES } from "../../server/allPages.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import type { OpenedPage, RecordedConduit } from "../kit/page.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { withoutCaseBar } from "../support/caseBar.js";
import { CASE } from "./dossiersConduit.js";
import { reportCanvasConduit } from "./reportCanvasConduit.js";
import type { CanvasConduit, CanvasWorld } from "./reportCanvasConduit.js";

export const LIST = `/reports/canvas?case=${CASE}`;
export const THROW = `${LIST}&report=r-throw`;
export const WING = `${LIST}&report=r-wing`;

export interface Signed {
  app: Express;
  cookie: string;
  conduit: CanvasConduit;
}

const conduits: CanvasConduit[] = [];

/** Register once per test file: stops every fixture Conduit a test started. */
export function stopConduitsAfterEach(): void {
  afterEach(async () => {
    while (conduits.length > 0) await conduits.pop()?.stop();
  });
}

export async function signedIn(as: string, world?: CanvasWorld): Promise<Signed> {
  const token = bearer();
  const conduit = await reportCanvasConduit([{ token, key: as }], world);
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }), identityProvider: providerFor(token), sessionSecret: generateSecret(48),
    pages: ALL_PAGES, tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024 * 64, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });  // fmt: skip
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  return { app, cookie, conduit };
}

export async function open(w: Signed, path: string): Promise<OpenedPage> {
  const res = await request(w.app).get(path).set("Cookie", w.cookie);
  const stub = { url: "", calls: [], unrecorded: [], sent: [], close: async () => undefined } as unknown as RecordedConduit;
  return { url: path, status: res.status, html: res.text, text: textOf(res.text), res, app: w.app, cookie: w.cookie, calls: [], unrecorded: [], conduit: stub };
}

export const mainOf = (html: string): Element => new JSDOM(withoutCaseBar(html)).window.document.querySelector("main") as Element;
export const textIn = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
export const writes = (w: Signed): string[] => w.conduit.calls.filter((c) => c.method !== "GET" && c.url.startsWith("/v1/investigations")).map((c) => `${c.method} ${c.url}`);
export const writeBodies = (w: Signed): unknown[] => w.conduit.calls.filter((c) => c.method !== "GET" && c.url.startsWith("/v1/investigations")).map((c) => c.body);
