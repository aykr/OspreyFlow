// Seat 2's 065 item 1 (p07 Your account; ADR-161): Your account drawn with v9's numbers and words, measured from the frozen prototype's
// `account.html` at 1440 and 1024 (the GOV.UK pack's stylesheet, as a deployment draws it):
//   * the heading's foot 20px; the rows' key column 30% of the page's column (v9: 312 of 1040, 289 of 964);
//   * the note on asking an administrator: a 10px mid-grey bar (#b1b4b6) on its left, padded 12px 16px; its link in v9's words, "Who are
//     the administrators?", to the deployment's own help with accounts;
//   * each section heading at 27px, 32px over it and 14px under it; the Your work list indented 40px.
// What v9 draws there that the Conduit has no route for (Sign-in name, Password, Authenticator app, Signed in on, Sign out everywhere else,
// saved views, the claimed alerts' count and Settings) stays out, as adviser 045 left it (97e1273b7), and goes to the owner in the report.
//
// Which test fails if it is broken (rule 12): the heading's foot or the key column not v9's -> AV1; the note's bar or padding not v9's, or
// its link in other words -> AV2; a section heading at 24px or v9's gaps lost, or the list at GOV.UK's 20px -> AV3.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { openCases, withCases } from "./casesServer.js";

const HELP = "https://help.osprey.test/accounts";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

async function withAccount(page: Page, width: number, run: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await withCases(
    assets,
    async (base) => {
      await openCases(page, base, "/account");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your account");
      await run();
    },
    "everywhere",
    {},
    { OSPREY_PAGES_ACCOUNT_HELP: HELP },
  );
}

for (const width of [1440, 1024]) {
  test(`AV1: the heading's foot is 20px and the rows' keys take 30% of the column, at ${width}`, async ({ page }) => {
    await withAccount(page, width, async () => {
      const m = await page.evaluate(() => {
        const main = document.querySelector("main")!.getBoundingClientRect();
        const key = document.querySelector("main .govuk-summary-list__key")!.getBoundingClientRect();
        return { foot: getComputedStyle(document.querySelector("main h1")!).marginBottom, share: key.width / main.width };
      });
      expect(m.foot).toBe("20px");
      expect(Math.abs(m.share - 0.3), JSON.stringify(m)).toBeLessThanOrEqual(0.005);
    });
  });

  test(`AV2: the note has v9's grey bar and padding, and its link says "Who are the administrators?", at ${width}`, async ({ page }) => {
    await withAccount(page, width, async () => {
      const note = await page.evaluate(() => {
        const s = getComputedStyle(document.querySelector("main .govuk-inset-text")!);
        return { left: s.borderLeft, padding: s.padding };
      });
      expect(note).toEqual({ left: "10px solid rgb(177, 180, 182)", padding: "12px 16px" });
      const link = page.locator("main .govuk-inset-text").getByRole("link");
      await expect(link).toHaveText("Who are the administrators?");
      await expect(link).toHaveAttribute("href", HELP);
    });
  });

  test(`AV3: each section heading is 27px with v9's gaps, and Your work is indented 40px, at ${width}`, async ({ page }) => {
    await withAccount(page, width, async () => {
      const m = await page.evaluate(() => {
        const h2 = getComputedStyle(document.querySelector("main h2")!);
        return { size: h2.fontSize, top: h2.marginTop, bottom: h2.marginBottom, indent: getComputedStyle(document.querySelector("main .app-account-work")!).paddingLeft };
      });
      expect(m).toEqual({ size: "27px", top: "32px", bottom: "14px", indent: "40px" });
    });
  });
}
