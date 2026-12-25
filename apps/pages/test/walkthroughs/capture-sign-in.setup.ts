// The walkthrough capture's sign-in (the owner's word of 13 December 2026, option B): each demo persona signs in once through the
// deployment's own sign-in form, and its session is kept at `OSPREY_CAPTURE_STATE_<PERSONA>`, a file in a folder only its owner may
// read. `scripts/capture_walkthrough.py` gives the user names and passwords here through the environment, read in memory from the
// deployment's own `deployment.env`, never printed or written; it sets the files to mode 600 and deletes them after the last picture.

import { chmodSync } from "node:fs";

import { expect, test } from "@playwright/test";

// "senior" and "reportviewer" are given only where a pack made them (Public money; adviser 049): skipped otherwise.
const PERSONAS = ["admin", "analyst", "engineer", "senior", "reportviewer"] as const;

for (const persona of PERSONAS) {
  test(`sign in as the demo ${persona} for the capture`, async ({ page }) => {
    const key = persona.toUpperCase();
    const user = process.env[`OSPREY_CAPTURE_USER_${key}`];
    const password = process.env[`OSPREY_CAPTURE_PASSWORD_${key}`];
    const state = process.env[`OSPREY_CAPTURE_STATE_${key}`];
    test.skip(!user || !password || !state, `no ${persona} given to the capture`);
    const origin = new URL(process.env["OSPREY_WALK_ORIGIN"] ?? "").origin;
    await page.goto("/session/sign-in");
    await page.locator("#username").fill(user as string);
    await page.locator("#password").fill(password as string);
    await page.locator("#kc-login").click();
    await page.waitForURL((url) => url.origin === origin && !url.pathname.startsWith("/session/"));
    expect(new URL(page.url()).origin).toBe(origin);
    await page.context().storageState({ path: state as string });
    chmodSync(state as string, 0o600);
  });
}
