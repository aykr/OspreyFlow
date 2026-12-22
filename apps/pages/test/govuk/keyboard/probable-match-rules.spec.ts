// Probable-match rules by keyboard, with scripts on (0.7.6 item P.B p; `CLAUDE.md` rule 13; scenario PM): the change of a type's rules
// made by keyboard alone (`../probableMatchWalk.ts`), on the GOV.UK service started by `../studioServer.ts`.
// `../scripts-off/probable-match-rules.spec.ts` is the same with scripts off.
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

test.describe("probable-match rules on the GOV.UK tree by keyboard", () => {
  test("PM-K1: a type's rules are changed by keyboard: Change, Add another, a function and a property by typing, Save", async ({ page }) =>
    withStudio(
      assets,
      async (base, conduit) => {
        seedRules(conduit);
        await changeByKeyboard(page, base, conduit);
      },
      RULES_PERSON,
    ));
});
