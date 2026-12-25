// 095 (D-324; v9's errors.html > Signed out), in a browser: after Sign out the person lands on "You've been signed out", the paragraph
// "You have signed out. Anything you saved is kept.", and Sign in again as the one main button, in the signed-out frame (the service's name
// alone in the header, no Search, no places), at 1440 and 1024, with scripts on and with scripts off (the page needs none).
//
// Which test fails if it is broken (rule 12): Sign out landing on the Welcome -> SOB1; the frame's Search or places left in -> SOB2;
// the page needing a script -> SOB3; Sign in again not a link to sign in that works -> SOB4.
import { mkdirSync } from "node:fs";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { byRole, casesConduit } from "./casesConduit.js";
import { KEYBOARD_CASES, KEYBOARD_DATASETS, KEYBOARD_VIEWS } from "./casesServer.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { main } from "../../server/start.js";
import { generateSecret } from "../support/secret.js";
import { bearer } from "../support/studioWorld.js";

const PICTURES = process.env["OSPREY_PICTURES"] ?? "";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
  if (PICTURES !== "") mkdirSync(PICTURES, { recursive: true });
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** The pages server (govuk tree), the person signed in; `run` gets the address and has Sign out to press. */
async function signedIn(page: Page, width: number, run: (base: string) => Promise<void>): Promise<void> {
  const token = bearer();
  const conduit = await casesConduit(
    byRole({
      readers: [{ token, unit: "keyboard-unit", rights: ["investigate", "record_assessment"], levels: { "k-harbour": "author" }, hidden: [], account: "acct-reader" }],
      cases: KEYBOARD_CASES,
      datasets: KEYBOARD_DATASETS,
      views: KEYBOARD_VIEWS,
    }),
  );
  const io = { log: () => undefined, error: () => undefined, exit: () => undefined };
  const running = await main(
    { OSPREY_PAGES_PORT: "0", OSPREY_PAGES_SESSION_SECRET: generateSecret(48), OSPREY_PAGES_TREE: "govuk", OSPREY_PAGES_CONDUIT_URL: conduit.url, OSPREY_PAGES_PUBLIC_ORIGIN: "https://osprey.test" },
    io,
    {
      store: new MemorySessionStore(),
      host: "127.0.0.1",
      assets,
      identityProvider: {
        async signIn() {
          return { subject: "sub-out", displayName: "Alex Example", accessToken: token, refreshToken: "not-used", idpSessionExpiresAt: Date.now() + 3_600_000 };
        },
      },
    },
  );
  if (!running) throw new Error("the pages server did not start");
  try {
    const base = `http://127.0.0.1:${running.port}`;
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}/start`);
    await run(base);
  } finally {
    await running.stop();
    await conduit.stop();
  }
}

async function signOut(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

for (const width of [1440, 1024]) {
  test(`SOB1 at ${width}: after Sign out, "You've been signed out", the paragraph and one main button`, async ({ page }) => {
    await signedIn(page, width, async (base) => {
      await signOut(page);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("You've been signed out");
      await expect(page.getByText("You have signed out. Anything you saved is kept.")).toBeVisible();
      const main = page.locator("main");
      await expect(main.locator(".govuk-button")).toHaveCount(1);
      await expect(main.getByRole("link", { name: "Sign in again" })).toHaveAttribute("href", "/session/sign-in");
      await expect(page.getByText("Sign in to use this service")).toHaveCount(0);
      if (PICTURES !== "") await page.screenshot({ path: `${PICTURES}/after-sign-out-${width}.png`, fullPage: true });
      // Said once: the next visit to the start is the Welcome.
      await page.goto(`${base}/welcome`);
      await expect(page.getByText("Sign in to use this service")).toBeVisible();
      if (PICTURES !== "") await page.screenshot({ path: `${PICTURES}/welcome-never-signed-in-${width}.png`, fullPage: true });
    });
  });
}

test("SOB2: the signed-out frame: the service's name alone in the header, no Search and no places", async ({ page }) => {
  await signedIn(page, 1440, async () => {
    await signOut(page);
    await expect(page.locator("[data-search-ask-row], .app-search-ask")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Your account" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  });
});

test("SOB3: with scripts off the page is the same (it needs none)", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1024, height: 900 } });
  await viaProxy(context);
  const page = await context.newPage();
  await signedIn(page, 1024, async () => {
    await signOut(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("You've been signed out");
    await expect(page.getByRole("link", { name: "Sign in again" })).toBeVisible();
    if (PICTURES !== "") await page.screenshot({ path: `${PICTURES}/after-sign-out-scripts-off-1024.png`, fullPage: true });
  });
  await context.close();
});

test("SOB4: Sign in again is a link that signs in", async ({ page }) => {
  await signedIn(page, 1440, async (base) => {
    await signOut(page);
    await page.getByRole("link", { name: "Sign in again" }).click();
    await page.goto(`${base}/start`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to OspreyFlow");
  });
});
