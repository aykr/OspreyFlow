/**
 * Trends' charts on the list (0.7.7 p43; D-323, seat 3's design note of 0.7.6; the owner's approval of 23 December 2026, hand-off 021),
 * and the two faults of a trend's own page fixed with it (hand-off 019): the scenario TB's rows TB34 to TB39, written first. Over the
 * golden Conduit of the real trends routes (`tests/glass_trees/page_goldens/trend_routes.py`): the world `many` holds ten saved trends,
 * the third past its bound (409); the world `trends` three, read by an OFFICIAL and a SECRET reader.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a card without its name as a link, "Saved on", its line, its chart or its folded table, or more than eight charts    -> TB34
 *  - a ninth trend's figures read, or the others not listed by name with the line that says so                         -> TB35
 *  - a card that cannot be drawn breaking the list, drawn cut, or said raw (rule 2)                                     -> TB36
 *  - a week on the chart in full, or in the table cut; a sentence counting other weeks than the table's                 -> TB37
 *  - the chart unstyled (the black bars), or styled by a style attribute                                                -> TB38
 *  - one reader's card figures drawn for another (rule 3)                                                               -> TB39
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

import { PAGES } from "../../server/pageList.js";
import { build } from "../support/build.js";
import { goldenConduit, goldenOf, goldenReaders } from "../support/goldenConduit.js";
import type { GoldenConduit } from "../support/goldenConduit.js";
import { request, signIn } from "../support/http.js";
import { providerFor, textOf } from "../support/studioWorld.js";

const CORE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const ROUTE = "trend-routes";
const CASE = "case-estuary";
const PAGE = `/reports/trends?case=${CASE}`;
const trendPage = (trend: string): string => `${PAGE}&trend=${encodeURIComponent(trend)}`;
const figuresPath = (trend: string): string => `/v1/investigations/${CASE}/trends/${trend}/figures`;

const stops: (() => Promise<void>)[] = [];
afterEach(async () => {
  while (stops.length > 0) await stops.pop()?.();
});

interface Person {
  conduit: GoldenConduit;
  get(path: string): ReturnType<ReturnType<typeof request>["get"]>;
}

async function as(reader: string): Promise<Person> {
  const tokens = Object.fromEntries(goldenReaders([ROUTE]).map((r) => [r, `tok-${r}-${randomBytes(12).toString("hex")}`]));
  const conduit = await goldenConduit([ROUTE], tokens);
  stops.push(() => conduit.stop());
  const built = build({
    pages: PAGES,
    tree: "govuk",
    identityProvider: providerFor(conduit.tokens[reader] as string, `sub-${reader}`),
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 64 * 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 5 },
    log: () => undefined,
  });
  const signed = await signIn(built.app);
  const api = request(built.app);
  return { conduit, get: (path) => api.get(path).set("Cookie", signed.cookie) };
}

const strip = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, "");
const unescaped = (text: string): string => text.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const mainOf = (html: string): string => (/<main\b[^>]*>([\s\S]*?)<\/main>/.exec(strip(html))?.[1] as string | undefined) ?? "";
const words = (html: string): string => unescaped(textOf(html)).replace(/\s+/g, " ").trim();

interface Card {
  html: string;
  name: string;
  href: string;
  heights: number[];
  counts: string[];
  weeks: string[];
  rows: string[];
  figures: number[];
}

/** Each card of the list, in the order drawn: its name and link, its chart's bars, counts and week labels, and its folded table. */
function cardsOf(html: string): Card[] {
  return [...mainOf(html).matchAll(/<li class="app-trend-card">([\s\S]*?)<\/li>/g)].map((m) => {
    const card = m[1] as string;
    const link = /<a href="([^"]+)">([^<]*)<\/a>/.exec(card);
    const body = (/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/.exec(card)?.[1] as string | undefined) ?? "";
    return {
      html: card,
      name: unescaped((link?.[2] as string | undefined) ?? ""),
      href: unescaped((link?.[1] as string | undefined) ?? ""),
      heights: [...card.matchAll(/<rect class="pack-trend__bar"[^>]*height="([^"]+)"/g)].map((b) => Number(b[1])),
      counts: [...card.matchAll(/<text class="pack-trend__count"[^>]*>([^<]*)<\/text>/g)].map((t) => t[1] as string),
      weeks: [...card.matchAll(/<text class="pack-trend__week"[^>]*>([^<]*)<\/text>/g)].map((t) => t[1] as string),
      rows: [...body.matchAll(/<th\b[^>]*>([^<]*)<\/th>/g)].map((t) => (t[1] as string).trim()),
      figures: [...body.matchAll(/<td\b[^>]*>([^<]*)<\/td>/g)].map((t) => Number((t[1] as string).replace(/,/g, ""))),
    };
  });
}

/** The trends listed by name below the cards. */
const restOf = (html: string): string[] =>
  [...((/<ul class="trends__saved trends__rest">([\s\S]*?)<\/ul>/.exec(mainOf(html))?.[1] as string | undefined) ?? "").matchAll(/<a href="[^"]+">([^<]*)<\/a>/g)].map((m) => unescaped(m[1] as string));

const figureCalls = (p: Person): string[] => p.conduit.calls.filter((c) => c.method === "GET" && c.url.endsWith("/figures")).map((c) => c.url);

describe("Trends' charts on the GOV.UK tree (p43)", () => {
  it("TB34: the first eight saved trends are cards: the name as a link, Saved on, one line, the chart of its own figures and the table folded", async () => {
    const p = await as("trend-many");
    const res = await p.get(PAGE);
    expect(res.status).toBe(200);
    const cards = cardsOf(res.text);
    const sent = goldenOf(ROUTE, "many", "trend-many", "", `/v1/investigations/${CASE}/trends`).body as { id: string; title: string }[];
    expect(cards.map((c) => c.name)).toEqual(sent.slice(0, 8).map((t) => t.title));
    expect(cards.map((c) => c.href)).toEqual(sent.slice(0, 8).map((t) => trendPage(t.id)));
    const ferry = cards[0] as Card;
    expect(words(ferry.html)).toContain("Saved on 1 November 2026");
    expect(words(ferry.html)).toContain("4 events in 9 weeks; the busiest, 19 October 2026, with 2.");
    // The chart is its own table's figures: a bar for each row, its height the row's share of the largest, its count above it.
    expect(ferry.figures).toEqual([0, 0, 1, 2, 0, 1, 0, 0, 0]);
    expect(ferry.heights).toEqual(ferry.figures.map((f) => Math.round((f / 2) * 150 * 100) / 100));
    expect(ferry.counts).toEqual(ferry.figures.map(String));
    expect(ferry.html).toMatch(/<details class="app-trend-card__table"><summary>The figures as a table<\/summary>/);
    expect(ferry.html).not.toMatch(/<details[^>]*\sopen/);
    // Each chart is named by its own title, and no two share an id.
    const titles = [...mainOf(res.text).matchAll(/<title id="([^"]+)">/g)].map((m) => m[1]);
    expect(new Set(titles).size).toBe(titles.length);
    expect(titles.length).toBe(7); // eight cards, one past its bound
    // The shortest and the longest drawn: four weeks touch 5 Monday-weeks, sixteen touch 17.
    expect(cards.find((c) => c.name === "Meetings, 4 weeks")?.heights.length).toBe(5);
    expect(cards.find((c) => c.name === "Meetings, 16 weeks")?.heights.length).toBe(17);
  });

  it("TB35: past eight, the other saved trends are listed by name with a line that says so, and their figures are not read", async () => {
    const p = await as("trend-many");
    const res = await p.get(PAGE);
    expect(words(mainOf(res.text))).toContain("Charts are drawn for the first 8 saved trends. The other 2 are listed by name.");
    expect(restOf(res.text)).toEqual(["Meetings, 20 weeks", "Meetings, 26 weeks"]);
    expect(figureCalls(p)).toHaveLength(8);
    expect(figureCalls(p)).not.toContain(figuresPath("trend-meetings-20"));
    expect(figureCalls(p)).not.toContain(figuresPath("trend-meetings-26"));
    // Three trends need no such line.
    const few = await (await as("trend-official")).get(PAGE);
    expect(words(mainOf(few.text))).not.toContain("Charts are drawn for the first");
    expect(restOf(few.text)).toEqual([]);
  });

  it("TB36: a card that cannot be drawn says why in its own words, and the list still draws (rule 2)", async () => {
    const p = await as("trend-many");
    const res = await p.get(PAGE);
    const busy = cardsOf(res.text).find((c) => c.name === "Calls by caller") as Card;
    expect(words(busy.html)).toContain("Not drawn: Calls by caller would draw 13 series, more than the 12 a trend can show, so nothing is drawn.");
    expect(busy.html).not.toContain("<svg");
    expect(busy.html).not.toContain("<table");
    expect(res.text).not.toContain("limit_exceeded");
    // Any other answer to one trend's figures is said on its card alone, without the Conduit's words; the others are drawn.
    const q = await as("trend-many");
    q.conduit.fault = { path: figuresPath("trend-tolls"), status: 500, body: { detail: "an internal word" } };
    const faulted = await q.get(PAGE);
    expect(faulted.status).toBe(200);
    const tolls = cardsOf(faulted.text).find((c) => c.name === "Toll payments") as Card;
    expect(words(tolls.html)).toContain("Its figures are not drawn here. Open the trend to see them, or why not.");
    expect(tolls.html).not.toContain("<svg");
    expect(faulted.text).not.toContain("an internal word");
    expect(cardsOf(faulted.text).find((c) => c.name === "Ferry crossings")?.heights.length).toBe(9);
  });

  it("TB37: short week labels on the chart and full dates in the table; the sentence counts the weeks the table holds, on the list and on a trend's own page", async () => {
    const p = await as("trend-many");
    const ferry = cardsOf((await p.get(PAGE)).text)[0] as Card;
    expect(ferry.weeks).toEqual(["28 Sep", "5 Oct", "12 Oct", "19 Oct", "26 Oct", "2 Nov", "9 Nov", "16 Nov", "23 Nov"]);
    expect(ferry.rows).toEqual(["28 September 2026", "5 October 2026", "12 October 2026", "19 October 2026", "26 October 2026", "2 November 2026", "9 November 2026", "16 November 2026", "23 November 2026"]);
    const one = await (await as("trend-official")).get(trendPage("trend-ferry"));
    const main = words(mainOf(one.text));
    expect(main).toContain("4 events in 9 weeks");
    expect(main).not.toContain("in 8 weeks");
    expect([...mainOf(one.text).matchAll(/<text class="pack-trend__week"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1])).toHaveLength(9);
  });

  it("TB38: the chart is styled by the stylesheet, from the tokens, and never by a style attribute", async () => {
    const css = readFileSync(join(CORE, "packages", "design", "primitives.css"), "utf8");
    for (const cls of ["pack-trend__chart", "pack-trend__bar", "pack-trend__axis", "pack-trend__count", "pack-trend__week"]) expect(css, cls).toContain(`.${cls} `);
    expect(/\.pack-trend__bar \{[^}]*fill: var\(--chart-azure\)/.exec(css)).not.toBeNull();
    const p = await as("trend-many");
    for (const path of [PAGE, trendPage("trend-ferry")]) {
      const html = strip((await p.get(path)).text);
      expect(html, path).not.toMatch(/\sstyle\s*=/i);
      expect(html, path).not.toMatch(/\sfill\s*=/i);
    }
  });

  it("TB39: access control: each card's figures are the route's own for the reader, as the person, with the marking each was sent", async () => {
    const official = cardsOf((await (await as("trend-official")).get(PAGE)).text);
    const secret = cardsOf((await (await as("trend-secret")).get(PAGE)).text);
    const sum = (cards: Card[], name: string): number => (cards.find((c) => c.name === name)?.figures ?? []).reduce((a, b) => a + b, 0);
    expect(sum(official, "Ferry crossings")).toBe(4);
    expect(sum(secret, "Ferry crossings")).toBe(5);
    expect(words(official.map((c) => c.html).join(" "))).not.toContain("SECRET");
  });
});
