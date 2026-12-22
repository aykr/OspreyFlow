// The library's patterns with scripts off (UX foundations 1.4.0; 0.7.6 F7, F8; the library's pattern 2 rule): each works with no script.
// The sample page is `../uxPatternsPage.ts`'s; with scripts on it is `../keyboard/ux-patterns.spec.ts`.
//   UPO1 sendToDossier: the opener is a link, followed by Enter to the plain page, which is the pattern's own form: what is sent, Which
//        dossier, the marking line, Send and Cancel; A new dossier chosen by the arrows and Send posts it with the anti-forgery token; Cancel
//        is a link back
//   UPO2 selectionBar: the region shows the server's count with the toggles as checkboxes; its Send submits the chosen answers to the plain
//        page; Clear is a link
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { ORIGIN, PLAIN_PATH, SAMPLE_PATH, openSample } from "../uxPatternsPage.js";

async function tabTo(page: Page, target: Locator, limit = 40): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

test.describe("the library's patterns with scripts off", () => {
  test.use({ javaScriptEnabled: false });
  test.beforeEach(async ({ page }) => {
    await openSample(page, false);
  });

  test("UPO1: the send-to-dossier opener leads to the plain page, the same form, which posts the choice with the token", async ({ page }) => {
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("button[aria-haspopup=dialog]")).toHaveCount(0);
    const link = page.locator("a[data-dialog-opener]");
    await expect(link).toHaveText("Send to a dossier");
    await tabTo(page, link);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + PLAIN_PATH);
    await expect(page.getByRole("heading", { level: 1, name: "Send to a dossier" })).toBeVisible();
    await expect(page.getByText("How is Vance, Ryan linked to the seized handset?")).toBeVisible();
    await expect(page.getByText("The answer, version 2, its sources and how it was answered.")).toBeVisible();
    await expect(page.getByText("The dossier takes at least the highest marking of what it cites: OFFICIAL. Nothing is added to the case's data.")).toBeVisible();
    const first = page.getByRole("radio", { name: "A family network on Wing F organises the throw-overs" });
    await expect(first).toBeChecked();
    // Cancel is a link drawn as a secondary button (GOV.UK's button macro gives such a link role=button), back to the page.
    await expect(page.locator("a", { hasText: "Cancel" })).toHaveAttribute("href", SAMPLE_PATH);
    await tabTo(page, first);
    await page.keyboard.press("ArrowUp");
    await expect(page.getByRole("radio", { name: "A new dossier" })).toBeChecked();
    await tabTo(page, page.getByRole("button", { name: "Send", exact: true }));
    await page.keyboard.press("Enter");
    await expect(page.locator("#posted")).toHaveText("_csrf=sample-anti-forgery-token&answer=turn-2&dossier=new");
  });

  test("UPO2: the selection bar is the server's count and a Send that submits the ticked answers; Clear is a link", async ({ page }) => {
    const bar = page.getByRole("region", { name: "Selected answers" });
    await expect(bar).toBeVisible();
    await expect(bar).toContainText("1 answer selected");
    await expect(page.locator("[aria-pressed]")).toHaveCount(0);
    await expect(bar.getByRole("link", { name: "Clear" })).toHaveAttribute("href", "/sample?selected=");
    const two = page.getByRole("checkbox", { name: "Answer 2" });
    await tabTo(page, two);
    await page.keyboard.press("Space");
    await tabTo(page, bar.getByRole("button", { name: "Send to a dossier" }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + PLAIN_PATH + "?answer=turn-1&answer=turn-2");
    await expect(page.getByRole("heading", { level: 1, name: "Send to a dossier" })).toBeVisible();
  });
});
