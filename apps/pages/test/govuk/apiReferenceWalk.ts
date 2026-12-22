// Admin › API reference's keyboard walks (0.7.6 item API-1; `CLAUDE.md` rule 13), shared by `keyboard/admin-api-reference.spec.ts` (scripts on)
// and `scripts-off/admin-api-reference.spec.ts` (scripts off): a group opened by Enter on its summary, the filter
// typed and sent by Enter, and the download link followed by Enter. No `page.mouse`, no `.click()`. The service is started for the `govuk`
// tree against the fixture Conduit (`adminApiReferenceConduit.ts`), which refuses what the real route refuses. Synthetic throughout.
import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { MemorySessionStore } from "../../server/sessionStore.js";
import { main } from "../../server/start.js";
import type { Running } from "../../server/start.js";
import { generateSecret } from "../support/secret.js";
import { bearer } from "../support/studioWorld.js";
import { referenceConduit } from "./adminApiReferenceConduit.js";
import { ADMINISTER_SYSTEM } from "./adminApiReferenceWorld.js";
import type { Assets } from "./helpServer.js";

export const HOME = "/admin?section=api-reference";

export async function withApiReference(assets: Assets, run: (base: string) => Promise<void>): Promise<void> {
  const token = bearer();
  const conduit = await referenceConduit({ readers: [{ token, rights: [ADMINISTER_SYSTEM] }] });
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
          return { subject: "sub-keyboard", displayName: "Alex Example", accessToken: token, refreshToken: "not-used", idpSessionExpiresAt: Date.now() + 3_600_000 };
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

export async function open(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${HOME}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("API reference");
}

type Press = (page: Page, target: Locator) => Promise<void>;

/** A group opened by Enter on its summary: collapsed first, open after, and a route's row (one row, no fold in it) in view. */
export async function walkOpen(page: Page, press: Press): Promise<void> {
  const group = page.locator("details[data-api=group]", { hasText: "Cases (4 shown)" });
  await expect(group).not.toHaveAttribute("open", /.*/);
  await press(page, group.locator("summary").first());
  await expect(group).toHaveAttribute("open", "");
  const row = group.locator("tr[data-api=route]", { hasText: "Read one case" });
  await expect(row).toContainText("None of its own");
  await expect(row.locator("details")).toHaveCount(0);
}

/** The filter typed and sent by Enter: the page asked again with the words, fewer routes, the field keeping what was typed. */
export async function walkFilter(page: Page): Promise<void> {
  const field = page.getByLabel("Filter routes");
  await field.focus();
  await page.keyboard.type("neighbours");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/[?&]q=neighbours/);
  await expect(page.getByRole("status")).toContainText("Showing 1 of 8 routes in 1 area.");
  await expect(page.getByLabel("Filter routes")).toHaveValue("neighbours");
}

/** The download link reached and followed by Enter: the browser is given a file of the Conduit's document. */
export async function walkDownload(page: Page, press: Press): Promise<void> {
  const link = page.getByRole("link", { name: "Download the list (JSON)" });
  const [download] = await Promise.all([page.waitForEvent("download"), press(page, link)]);
  expect(download.suggestedFilename()).toBe("api-reference.json");
}
