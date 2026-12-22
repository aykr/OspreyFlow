// Probable-match rules with scripts switched off (0.7.6 item P.B p; `CLAUDE.md` rule 13; ADR-152 decision 6 and invariant I4; scenario
// PM): `../keyboard/probable-match-rules.spec.ts`'s change, each step the page's own form posted, on the GOV.UK service.
import { test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withStudio } from "../studioServer.js";
import { RULES_PERSON, changeByKeyboard, seedRules } from "../probableMatchWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("probable-match rules on the GOV.UK tree with scripts switched off", () => {
  test("PM-O1: a type's rules are changed with no script: Change, Add another, a function and a property chosen, Save", async ({ page }) =>
    withStudio(
      assets,
      async (base, conduit) => {
        seedRules(conduit);
        await changeByKeyboard(page, base, conduit);
      },
      RULES_PERSON,
    ));
});
