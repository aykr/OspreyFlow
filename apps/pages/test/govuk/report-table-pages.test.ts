/**
 * D-204 (hand-off 043): a report's tables a page at a time on the report view (`/reports/canvas?case=…&report=…`): each table block is
 * its own table, 100 rows a page, with the library's pagination ("Showing 101 to 200 of N", Previous, the numbers with gaps, Next) under
 * it; each pages by its own address parameter, its block's id (`<block>_page=3`), every link keeping the other blocks' pages and `edit`;
 * it works with no script (each link a plain address); and a page past a block's last is its last page, drawn, never an error. The Conduit
 * cuts each page and counts its total as the reader (`tests/services/api/test_report_canvas_table_pages.py`); the page counts nothing.
 * The report page's own tables (`/reports`) are `page-row-cap.test.ts`'s.
 *
 * The Conduit is `reportCanvasConduit.ts`, which refuses what the real route refuses and pages a table block as the route does.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a table block drawn whole, cut short, or with a total the page counted            -> RTP1
 *  - a block's page link dropping another block's page or `edit`; a page not asked     -> RTP2
 *  - a page past the last answered as an error, or a page that is not a page asked     -> RTP3
 *  - a reader's total counting a call they may not see                                 -> RTP1 (the OFFICIAL reader's total)
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { ALL_PAGES } from "../../server/allPages.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { CASE, PEOPLE } from "./dossiersConduit.js";
import { canvasWorld, reportCanvasConduit } from "./reportCanvasConduit.js";
import type { CanvasBlock, CanvasConduit, CanvasWorld } from "./reportCanvasConduit.js";

const ONE = `/reports/canvas?case=${CASE}&report=r-many`;
const conduits: CanvasConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

/** 1,200 calls, every sixth SECRET (200 of them), and a report of two tables of them, `b-first` and `b-second`. */
function manyCalls(): CanvasWorld {
  const world = canvasWorld();
  world.calls = Array.from({ length: 1200 }, (_, i) => ({
    at: new Date(Date.UTC(2026, 2, 2, 9) + i * 60_000).toISOString().replace(".000", ""),
    marking: i % 6 === 0 ? "SECRET" : "OFFICIAL",
  }));
  const table = (id: string, y: number): CanvasBlock => ({ id, source: "event", kind: "CALLED", view: "table", property: null, date_from: "2026-03-01", date_to: "2026-04-30", x: 0, y, w: 12, h: 4 });
  world.reports.push({ id: "r-many", started_by: PEOPLE.priya!.id, published: [], versions: [
    { version: 1, made_by: PEOPLE.priya!.id, made_at: "2026-12-05T09:00:00Z", title: "Every call", blocks: [table("b-first", 0), table("b-second", 4)] },
  ] });  // fmt: skip
  return world;
}

interface Signed {
  app: Express;
  cookie: string;
  conduit: CanvasConduit;
}

async function signedIn(as: string): Promise<Signed> {
  const token = bearer();
  const conduit = await reportCanvasConduit([{ token, key: as }], manyCalls());
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }), identityProvider: providerFor(token), sessionSecret: generateSecret(48),
    pages: ALL_PAGES, tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024 * 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 5 },
  });  // fmt: skip
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  return { app, cookie, conduit };
}

const get = async (w: Signed, path: string): Promise<{ status: number; text: string }> => {
  const res = await request(w.app).get(path).set("Cookie", w.cookie);
  return { status: res.status, text: res.text };
};

/** One block's section, by its id. */
const block = (html: string, id: string): string => new RegExp(`<section class="report-block"[^>]*data-block="${id}"[\\s\\S]*?</section>`).exec(html)?.[0] ?? "";
const bodyRows = (html: string): number => (/<tbody[\s\S]*?<\/tbody>/.exec(html)?.[0].match(/<tr[\s>]/g) ?? []).length;
const showing = (html: string): string | undefined => /<p[^>]*data-list-showing[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1]?.trim();
const pageLinks = (html: string): string[] =>
  [...(/<nav class="govuk-pagination[\s\S]*?<\/nav>/.exec(html)?.[0] ?? "").matchAll(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map(
    (m) => `${(m[2] as string).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()} -> ${(m[1] as string).replace(/&amp;/g, "&")}`,
  );
const reads = (w: Signed): string[] => w.conduit.calls.filter((c) => c.method === "GET" && c.url.includes("/canvas-reports/r-many")).map((c) => c.url);

describe("a report's table blocks, a page at a time (D-204)", () => {
  it("RTP1: 1,200 calls: each table a 100-row page, the reader's own total, and the GOV.UK pagination with gaps", async () => {
    const w = await signedIn("priya");
    const page = await get(w, ONE);
    expect(page.status).toBe(200);
    expect(reads(w)).toEqual([`/v1/investigations/${CASE}/canvas-reports/r-many?page_size=100`]);
    const first = block(page.text, "b-first");
    expect(bodyRows(first)).toBe(100);
    expect(showing(first)).toBe("Showing 1 to 100 of 1,200");
    expect(pageLinks(first)).toEqual([
      `1 -> ${ONE}`,
      `2 -> ${ONE}&b-first_page=2`,
      `12 -> ${ONE}&b-first_page=12`,
      `Next page -> ${ONE}&b-first_page=2`,
    ]);
    expect(first).not.toContain("The first 20 of");
    expect((page.text.match(/<h1\b/g) ?? []).length).toBe(1);
    // An OFFICIAL reader's total leaves out the 200 SECRET calls: counted by the Conduit as them, never by the page.
    const olu = await get(await signedIn("alex"), ONE);
    expect(showing(block(olu.text, "b-first"))).toBe("Showing 1 to 100 of 1,000");
  }, 60000);

  it("RTP2: each table pages on its own and keeps the other's page and edit, with plain links that work with no script", async () => {
    const w = await signedIn("priya");
    const both = await get(w, `${ONE}&edit=1&b-first_page=3&b-second_page=6`);
    expect(both.status).toBe(200);
    expect(reads(w)).toEqual([`/v1/investigations/${CASE}/canvas-reports/r-many?page_size=100&b-first_page=3&b-second_page=6`]);
    expect(showing(block(both.text, "b-first"))).toBe("Showing 201 to 300 of 1,200");
    expect(showing(block(both.text, "b-second"))).toBe("Showing 501 to 600 of 1,200");
    for (const link of pageLinks(block(both.text, "b-first"))) expect(link, link).toMatch(new RegExp(`-> ${ONE.replace(/[?]/g, "\\?")}&edit=1&b-second_page=6(&b-first_page=\\d+)?$`));
    for (const link of pageLinks(block(both.text, "b-second"))) expect(link, link).toMatch(new RegExp(`-> ${ONE.replace(/[?]/g, "\\?")}&edit=1&b-first_page=3(&b-second_page=\\d+)?$`));
    // The links are the page's own addresses: following one is a GET of that address, with no script.
    const next = pageLinks(block(both.text, "b-second")).find((l) => l.startsWith("Next page")) as string;
    const followed = await get(w, next.split(" -> ")[1] as string);
    expect(showing(block(followed.text, "b-second"))).toBe("Showing 601 to 700 of 1,200");
    expect(showing(block(followed.text, "b-first"))).toBe("Showing 201 to 300 of 1,200");
  }, 60000);

  it("RTP3: a page past a table's last is its last page, drawn; a page that is not a page asks nothing and is not there", async () => {
    const w = await signedIn("priya");
    const past = await get(w, `${ONE}&b-first_page=99`);
    expect(past.status).toBe(200);
    expect(showing(block(past.text, "b-first"))).toBe("Showing 1,101 to 1,200 of 1,200");
    expect(pageLinks(block(past.text, "b-first")).at(-1)).toBe(`12 -> ${ONE}&b-first_page=12`);
    w.conduit.calls.length = 0;
    for (const bad of [`${ONE}&b-first_page=0`, `${ONE}&b-first_page=x`, `${ONE}&b-first_page=1&b-first_page=2`, `/reports/canvas?case=${CASE}&b-first_page=2`]) {
      expect((await get(w, bad)).status, bad).toBe(404);
    }
    expect(reads(w)).toEqual([]);
  }, 60000);
});
