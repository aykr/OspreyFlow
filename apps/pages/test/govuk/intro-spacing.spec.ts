// izi 049 A: the shared intro-spacing fix, proved on the Roles and rights page, whose intro ran into its table.
// Admin › Roles by keyboard alone, with scripts on (slice AD3f1; `CLAUDE.md` rule 13; scenario AR12): each action reached and carried out
// by Tab, Space and Enter alone: a built-in role copied into a new one and saved, a new role made, a custom role edited, a role's
// versions read, and a team made, its lead handed over and its cover saved (slice AD3f2). No `page.mouse`, no `.click()`. The service is started in the case for the `govuk` tree, against a fixture Conduit that
// refuses what the real routes refuse (`../adminRolesConduit.ts`).
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { MANAGE_PEOPLE, rolesConduit } from "./adminRolesConduit.js";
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

async function withRoles(run: (base: string) => Promise<void>): Promise<void> {
  const token = bearer();
  const conduit = await rolesConduit({
    readers: [{ token, rights: [MANAGE_PEOPLE, "administer_system", "read_audit"] }],
    custom: [
      { id: "role-north", name: "Northern desk", rights: ["create_case", "read_reports"], holders: 2, history: [{ name: "North desk", rights: ["create_case"], at: "2026-11-01T09:00:00Z" }] },
      // A team (slice AD3f2): its lead and its members.
      { id: "role-desk", name: "Desk", rights: ["read_reports"], holders: 2, team: { display_name: "Desk team", mailbox: "desk@example.org", lead: "p-ash" } },
    ],
    people: [
      { id: "p-ash", name: "Ash Example", username: "ash.example", roles: ["role:role-desk"] },
      { id: "p-bo", name: "Bo Sample", username: "bo.sample", roles: ["role:role-desk"] },
    ],
  });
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

async function openRoles(page: import("@playwright/test").Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}/admin?section=roles`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Roles and rights");
}

test("IS1: a paragraph is not left touching the heading, table or paragraph after it: at least 15px between (izi 049 A)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withRoles(async (base) => {
    await openRoles(page, base);
    const tight = await page.evaluate(() => {
      const found: string[] = [];
      for (const p of Array.from(document.querySelectorAll("main p"))) {
        const n = p.nextElementSibling;
        if (!n) continue;
        const target = n.tagName === "DIV" && n.querySelector("caption, h2, h3") ? (n.querySelector("caption, h2, h3") as Element) : n;
        if (!/^(H2|H3|TABLE|P|CAPTION)$/.test(target.tagName)) continue;
        const gap = Math.round(target.getBoundingClientRect().top - p.getBoundingClientRect().bottom);
        if (gap < 15) found.push((p.textContent || "").trim().slice(0, 30) + " -> " + target.tagName + " gap " + gap);
      }
      return found;
    });
    expect(tight).toEqual([]);
  });
});
