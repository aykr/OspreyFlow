// FE1 (the owner's R96), by keyboard with scripts on: the marking strip and the service navigation row stay at the top as
// the page scrolls, and each stop reached is below them (`../framePin.ts`; `../scripts-off/frame-pin.spec.ts` is the same walk with none).
import { test } from "@playwright/test";

import { openHelpRoles, startGovuk, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { buildPackAssets, walkPinned } from "../framePin.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("the frame pinned, by keyboard", () => {
  test("FP1: a section's link by Enter and the way back by Tab: the strip and the navigation row stay at the top, the stop below them", async ({ page }) => {
    const s = await startGovuk(assets);
    try {
      await openHelpRoles(page, s.base); // the reference (Roles, teams and rights) is a page of its own since 068 (D-272)
      await walkPinned(page, true);
    } finally {
      await s.stop();
    }
  });
});
