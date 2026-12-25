// 075 (p02, the owner's: "the cards look uneven; evenly spread under the search box"): Home's cards measured as the browser draws them (the
// pack's stylesheet joined in) at 1024 and 1440, for a person with all four places and for one with two. Each case saves its picture
// (SEAT3_PICTURES, when set) for the tracker.
//
// Which test fails if it is broken (rule 12):
//  (HO18, spec/08 Scenario HO)
//  - a card narrower or wider than its neighbours, or a different height in its row, or the gap not the same between every pair   -> HE1
//  - the cards' row not the search box's width (left and right edges)                                                              -> HE2
//  - a card alone on the last row (4 places: 4 across at 1440, 2 by 2 at 1024)                                                     -> HE3
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { homeConduit } from "./homeConduit.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { main } from "../../server/start.js";
import type { Running } from "../../server/start.js";
import { generateSecret } from "../support/secret.js";
import { bearer } from "../support/studioWorld.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const ALL = ["investigate", "edit_pipelines", "read_held_rows", "read_alert_queue", "triage_alerts", "administer_system"];
const TWO = ["investigate", "edit_pipelines"];

async function withHome(rights: string[], run: (base: string) => Promise<void>): Promise<void> {
  const token = bearer();
  const conduit = await homeConduit(token, rights, { system: [{ name: "Graph", ok: true }] });
  const io = { log: () => undefined, error: () => undefined, exit: () => undefined };
  const running: Running | undefined = await main(
    {
      OSPREY_PAGES_PORT: "0",
      OSPREY_PAGES_SESSION_SECRET: generateSecret(48),
      OSPREY_PAGES_TREE: "govuk",
      OSPREY_PAGES_CONDUIT_URL: conduit.url,
      OSPREY_PAGES_PUBLIC_ORIGIN: "https://osprey.test",
    },
    io,
    {
      store: new MemorySessionStore(),
      host: "127.0.0.1",
      assets,
      identityProvider: {
        async signIn() {
          return { subject: "sub-home-cards", displayName: "Alex Example", accessToken: token, refreshToken: "not-used", idpSessionExpiresAt: Date.now() + 3_600_000 };
        },
      },
    },
  );
  if (!running) throw new Error("the pages server did not start");
  try {
    await run(`http://127.0.0.1:${running.port}`);
  } finally {
    await running.stop();
    await conduit.stop();
  }
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

async function measure(page: Page): Promise<{ cards: Rect[]; search: Rect }> {
  return page.evaluate(() => {
    const rect = (el: Element): Rect => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top + window.scrollY, w: r.width, h: r.height };
    };
    const cards = Array.from(document.querySelectorAll("main .app-tile")).map(rect);
    // the search as drawn: from the box's left edge to the button's right edge (the form around them may be wider than what is seen)
    const input = document.querySelector("main .app-home-lead input[type=text]");
    const button = document.querySelector("main .app-home-lead form button");
    if (!input || !button) return { cards, search: { x: 0, y: 0, w: 0, h: 0 } };
    const a = rect(input);
    const b = rect(button);
    return { cards, search: { x: a.x, y: a.y, w: b.x + b.w - a.x, h: a.h } };
  });
}

async function shoot(page: Page, name: string): Promise<void> {
  const dir = process.env["SEAT3_PICTURES"];
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}.png`), fullPage: true });
}

const near = (a: number, b: number, by = 1): boolean => Math.abs(a - b) <= by;

for (const [width, expectedPerRow] of [[1440, 4], [1024, 2]] as const) {
  test(`HO18: four places at ${width}: even cards, as wide as the search, no orphan`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withHome(ALL, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/`);
      await shoot(page, `home_four_${width}_${process.env["SEAT3_STAGE"] ?? "now"}`);
      const { cards, search } = await measure(page);
      expect(cards.length).toBe(4);
      // HE1: one width, one height, and one gap
      expect(cards.every((c) => near(c.w, cards[0]!.w)), JSON.stringify(cards)).toBe(true);
      for (const top of new Set(cards.map((c) => Math.round(c.y)))) {
        const inRow = cards.filter((c) => Math.round(c.y) === top);
        expect(inRow.every((c) => near(c.h, inRow[0]!.h)), `heights in the row at ${top}: ${JSON.stringify(inRow)}`).toBe(true);
      }
      const rows = [...new Set(cards.map((c) => Math.round(c.y)))];
      expect(rows.length * expectedPerRow, `the cards fill the rows evenly: ${JSON.stringify(cards)}`).toBe(cards.length);
      const first = cards.filter((c) => near(c.y, cards[0]!.y));
      const gaps = first.slice(1).map((c, i) => c.x - (first[i]!.x + first[i]!.w));
      expect(gaps.every((g) => near(g, gaps[0]!)), `gaps ${gaps}`).toBe(true);
      // HE2: as wide in total as the search box
      const left = Math.min(...cards.map((c) => c.x));
      const right = Math.max(...cards.map((c) => c.x + c.w));
      expect(near(left, search.x, 2) && near(right, search.x + search.w, 2), `cards ${left}..${right}, search ${search.x}..${search.x + search.w}`).toBe(true);
    });
  });
}

test("HO18: two places at 1440 are two even cards under the search, not stretched or alone", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withHome(TWO, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}/`);
    await shoot(page, `home_two_1440_${process.env["SEAT3_STAGE"] ?? "now"}`);
    const { cards, search } = await measure(page);
    expect(cards.length).toBe(2);
    expect(near(cards[0]!.w, cards[1]!.w) && near(cards[0]!.h, cards[1]!.h) && near(cards[0]!.y, cards[1]!.y)).toBe(true);
    const left = Math.min(...cards.map((c) => c.x));
    const right = Math.max(...cards.map((c) => c.x + c.w));
    expect(near(left, search.x, 2) && near(right, search.x + search.w, 2), `cards ${left}..${right}, search ${search.x}..${search.x + search.w}`).toBe(true);
  });
});

test("HO18: every card's way on (its first link under the summary) sits on one line, at 1440 and 1024", async ({ page }) => {
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await withHome(ALL, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/`);
      const ways = await page.evaluate(() =>
        Array.from(document.querySelectorAll("main .app-tile")).map((tile) => {
          const link = tile.querySelector("[data-part='how'] a, [data-part='guide'] a") as HTMLElement;
          const card = tile.getBoundingClientRect();
          return { row: Math.round(card.top + window.scrollY), top: Math.round(link.getBoundingClientRect().top + window.scrollY) };
        }),
      );
      for (const start of new Set(ways.map((w) => w.row))) {
        const inRow = ways.filter((w) => w.row === start);
        expect(inRow.every((w) => w.top === inRow[0]!.top), `way-on tops in the row at ${start} (${width}): ${JSON.stringify(inRow)}`).toBe(true);
      }
    });
  }
});
