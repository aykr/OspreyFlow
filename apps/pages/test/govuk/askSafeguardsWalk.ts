// Admin › Ask safeguards' keyboard walks (0.7.6 item 4.1; `CLAUDE.md` rule 13), shared by `keyboard/admin-ask-safeguards.spec.ts` (scripts on)
// and `scripts-off/admin-ask-safeguards.spec.ts` (scripts off): each tab reached, an alert closed with its reason, a watch turned on with
// its threshold, and a word added and removed after its question, by Tab, the arrow keys, typing and Enter alone. No `page.mouse`, no
// `.click()`. The service is started for the `govuk` tree against the fixture Conduit (`adminAskSafeguardsConduit.ts`), which refuses
// what the real routes refuse. Synthetic throughout.
import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { main } from "../../server/start.js";
import type { Running } from "../../server/start.js";
import { generateSecret } from "../support/secret.js";
import { bearer } from "../support/studioWorld.js";
import { askSafeguardsConduit } from "./adminAskSafeguardsConduit.js";
import { ALERTS, NAMES, WATCH_ASK } from "./adminAskSafeguardsWorld.js";
import type { Assets } from "./helpServer.js";

export const HOME = "/admin?section=ask-safeguards";

export async function withAskSafeguards(assets: Assets, run: (base: string) => Promise<void>, rights: string[] = [WATCH_ASK]): Promise<void> {
  const token = bearer();
  const conduit = await askSafeguardsConduit({ readers: [{ token, id: "holder-1", rights }], alerts: ALERTS, names: NAMES, words: ["kestrel run"] });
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
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ask safeguards");
}

type Press = (page: Page, target: Locator) => Promise<void>;

/** Each tab by its link and Enter, in order: the tab's own words appear and it is said as the current one. */
export async function walkTabs(page: Page, press: Press): Promise<void> {
  const tabs = page.getByRole("navigation", { name: "Ask safeguards" });
  for (const [tab, says] of [["Report", "What the safeguards did"], ["Alerts", "Every alert, open and closed"], ["Watches", "Each watch counts"], ["Words", "A word or phrase on this list"], ["Changes", "Every change to a watch"], ["Overview", "The safeguards"]] as const) {
    await press(page, tabs.getByRole("link", { name: tab, exact: true }));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ask safeguards");
    await expect(tabs.locator('[aria-current="page"]')).toHaveText(tab);
    await expect(page.locator("main")).toContainText(says);
  }
}

/** An open alert closed: its link, the reason typed, Tab to Close the alert, Enter; back on Alerts, the banner once. */
export async function walkClose(page: Page, press: Press): Promise<void> {
  await press(page, page.getByRole("navigation", { name: "Ask safeguards" }).getByRole("link", { name: "Alerts", exact: true }));
  await press(page, page.getByRole("link", { name: "Close the alert of 2026-12-19 08:30 UTC about acct-marsh" }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Close an alert");
  await page.getByRole("textbox", { name: "Why is it closed?" }).focus();
  await page.keyboard.type("Seen: the word was in a briefing note.");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Close the alert" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ask safeguards");
  await expect(page.getByRole("alert").filter({ hasText: "The alert is closed." })).toHaveCount(1);
}

/** A watch turned on by the arrow keys, its threshold typed, saved by Enter. */
export async function walkWatch(page: Page, press: Press): Promise<void> {
  await press(page, page.getByRole("navigation", { name: "Ask safeguards" }).getByRole("link", { name: "Watches", exact: true }));
  await press(page, page.getByRole("link", { name: "Change Volume" }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Change Volume");
  const group = page.getByRole("group", { name: "Is this watch on?" });
  await group.getByRole("radio", { name: "Off" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(group.getByRole("radio", { name: "On" })).toBeChecked();
  const threshold = page.getByRole("textbox", { name: "Threshold" });
  await threshold.focus();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("40");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Save" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Volume is saved." })).toHaveCount(1);
}

/** A word added by its field and Enter; removed by its button, then the question's red button, by Enter. */
export async function walkWords(page: Page, press: Press): Promise<void> {
  await press(page, page.getByRole("navigation", { name: "Ask safeguards" }).getByRole("link", { name: "Words", exact: true }));
  await page.getByRole("textbox", { name: "Add a word or phrase" }).focus();
  await page.keyboard.type("Grey Heron");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "The word is added to the list." })).toHaveCount(1);
  await press(page, page.getByRole("button", { name: "Remove “grey heron”" }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Remove a word");
  await press(page, page.getByRole("button", { name: "Remove “grey heron”" }));
  await expect(page.getByRole("alert").filter({ hasText: "The word is taken off the list." })).toHaveCount(1);
  await expect(page.locator("main table")).not.toContainText("grey heron");
}

/**
 * 0.7.6 item 4.4: the link to the audit of the watch's own work, offered to a holder of read_audit alone, followed by Enter. The fixture
 * serves no audit, so only the address is looked for. Without read_audit there is no such link on the page.
 */
export async function walkAuditLink(page: Page, press: Press): Promise<void> {
  await press(page, page.getByRole("link", { name: "See Ask safeguards in the audit", exact: true }));
  await expect(page).toHaveURL(/section=audit&kind=ask_safeguards/);
}
export async function noAuditLink(page: Page): Promise<void> {
  await expect(page.getByRole("link", { name: "See Ask safeguards in the audit" })).toHaveCount(0);
}
