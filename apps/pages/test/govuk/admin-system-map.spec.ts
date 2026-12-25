// Admin › System map's drawn explorer in a browser (0.7.6 item WM-1b; D-185 and D-197; CLAUDE.md rule 13). CI only: it needs the pages built
// (`buildPackedAssets`), which the logic, page and bundle tests in vitest do not. Synthetic throughout: a fixture Conduit answering the two
// routes behind `administer_system` and refusing the rest.
//
// Which test fails if it is broken:
//  - the drawing not drawn, or drawn with a box fewer than the links name                                     -> SMX1
//  - a box that cannot be chosen from the keyboard, or its path tree not shown                                 -> SMX1
//  - "Download this view" saving nothing, or a file not named for the release and the level                    -> SMX2
//  - the page asking anywhere but its own origin (a CDN), or the explorer's script loaded from elsewhere        -> SMX2
//  - with scripts off, the links table missing, or a drawing shown with nothing in it                          -> SMX3
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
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

const LINKS = [
  { source: "Home", source_kind: "page", target: "GET /a", target_kind: "route", kind: "read", count: 5 },
  { source: "Home", source_kind: "page", target: "GET /b", target_kind: "route", kind: "write", count: 3 },
  { source: "GET /a", source_kind: "route", target: "Graph store", target_kind: "store", kind: "read", count: 7 },
  { source: "GET /b", source_kind: "route", target: "Graph store", target_kind: "store", kind: "write", count: 1 },
];

async function withMap(run: (base: string) => Promise<void>): Promise<void> {
  const token = bearer();
  const conduit = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://x").pathname;
    const send = (status: number, json: unknown): void => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(json));
    };
    if (req.headers["authorization"] !== `Bearer ${token}`) return send(401, { detail: "Not authenticated" });
    if (path === "/v1/me/rights") return send(200, { rights: ["administer_system"] });
    if (path === "/v1/admin/system-map") {
      return send(200, { shipped: true, release: "v9.9.1", commit: "abc123def", generated: "2026-12-19T09:00:00Z", build_version: null, previous: null, routes: 2, pages: 1, links: 4, stories: [] });
    }
    if (path === "/v1/admin/system-map/links") return send(200, { shipped: true, level: 1, profile: "lite", offset: 0, total: LINKS.length, links: LINKS });
    return send(404, { detail: "Not Found" });
  });
  await new Promise<void>((resolve) => conduit.listen(0, "127.0.0.1", resolve));
  const io = { log: () => undefined, error: () => undefined, exit: () => undefined };
  const running: Running | undefined = await main(
    {
      OSPREY_PAGES_PORT: "0",
      OSPREY_PAGES_SESSION_SECRET: generateSecret(48),
      OSPREY_PAGES_TREE: "govuk",
      OSPREY_PAGES_CONDUIT_URL: `http://127.0.0.1:${(conduit.address() as AddressInfo).port}`,
      OSPREY_PAGES_PUBLIC_ORIGIN: "https://osprey.test",
    },
    io,
    {
      store: new MemorySessionStore(),
      host: "127.0.0.1",
      assets,
      identityProvider: {
        async signIn() {
          return { subject: "sub-map", displayName: "Alex Example", accessToken: token, refreshToken: "not-used", idpSessionExpiresAt: Date.now() + 3_600_000 };
        },
      },
    },
  );
  if (!running) throw new Error("the pages server did not start");
  try {
    await run(`http://127.0.0.1:${running.port}`);
  } finally {
    await running.stop();
    await new Promise<void>((resolve) => conduit.close(() => resolve()));
  }
}

const SECTION = "/admin?section=system-map";

test("SMX1: the drawing is drawn, a box is chosen with the keyboard, and its path tree is shown", async ({ page }) => {
  await withMap(async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}${SECTION}`);
    const drawing = page.locator("[data-system-map-explorer]");
    await expect(drawing).toBeVisible();
    await expect(drawing.locator("rect[data-box]")).toHaveCount(4);
    await expect(drawing.locator("path[data-link]")).toHaveCount(4);
    // The choice is a native select: reached by Tab, set by the keys.
    const choose = page.getByLabel("Show the path tree of");
    await choose.focus();
    await choose.selectOption({ label: "Home (Page)" });
    await expect(page.locator("[data-explorer-tree]")).toContainText("Path tree: Home");
    await expect(page.locator("[data-explorer-tree]")).toContainText("Graph store");
    // The scroll box is a tab stop and takes the shared camera's keys.
    const box = page.locator("[data-explorer-scroll]");
    await box.focus();
    await page.keyboard.press("+");
    await expect(page.locator("[data-canvas-zoom] [data-zoom-percent]")).not.toHaveText("100%");
    // The matrix is a second view, by a button.
    await page.getByRole("button", { name: "Matrix" }).press("Enter");
    await expect(drawing.locator("rect[data-cell]")).not.toHaveCount(0);
  });
});

test("SMX2: Download this view saves a PNG named for the release and the level, and nothing is fetched from outside", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!["127.0.0.1", "osprey.test"].includes(url.hostname) && url.protocol.startsWith("http")) outside.push(request.url());
  });
  await withMap(async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}${SECTION}`);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download this view" }).press("Enter");
    const file = await download;
    expect(file.suggestedFilename()).toBe("ospreyflow_system-map_v9.9.1_level-1_lite_sankey.png");
    const path = await file.path();
    expect(path).toBeTruthy();
    expect(outside).toEqual([]);
  });
});

test("SMX3: with scripts off the links table is there and the drawing is not shown", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  await viaProxy(context);
  const page = await context.newPage();
  try {
    await withMap(async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${SECTION}`);
      await expect(page.locator("table", { hasText: "GET /a" }).first()).toBeVisible();
      await expect(page.locator("[data-system-map-explorer]")).toBeHidden();
      // 099 (D-349): Playwright's getByText never matches text inside <noscript>; the sentence is read from main's rendered text (innerText) instead.
      await expect(page.locator("main")).toContainText("The drawing needs scripts. The links table below holds the same links, in words.", { useInnerText: true });
    });
  } finally {
    await context.close();
  }
});

test("SMX4: v9's lede, then About this map closed; the back link's next Tab stop is its summary, Enter opens and closes it", async ({ page }) => {
  await withMap(async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}${SECTION}`);
    const main = page.locator("main");
    await expect(main.locator("h1 + p")).toHaveText(
      "How the parts of release v9.9.1 call each other, as its code stood when that release was cut. Read only. Work since then is not in it: the next map is made when the next release is cut.",
    );
    const release = page.getByText("Map of release v9.9.1, from commit abc123def, made 2026-12-19.");
    await expect(release).toBeHidden();
    await main.getByRole("link", { name: "Admin" }).first().focus();
    await page.keyboard.press("Tab");
    const summary = main.locator("details > summary");
    await expect(summary).toBeFocused();
    await expect(summary).toHaveText("About this map");
    await page.keyboard.press("Enter");
    await expect(release).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(release).toBeHidden();
    // The map comes straight after it: the drawing's own first control is the next stop.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Sankey" })).toBeFocused();
  });
});
