// The library's `matchExplain` with scripts off (UX foundations 1.7.0; 0.7.6 S.8, D-112; seat 1: "P.B provenance only, with no record values"):
// the view has no script, so this is all of it. Drawn from P.B's provenance with record values planted beside it, in a real browser with the real
// stylesheets (`../uxPartsPage.ts`).
//   MO1  the view reads in order under its heading: how sure, where, how (the fields, each weight in words and sign), with what
//   MO2  no record value planted beside the provenance reaches the page; the weight bars are hidden from the accessibility tree
import { expect, test } from "@playwright/test";

import { drawPart, openPart, sampleOf } from "../uxPartsPage.js";

const VALUES = ["Vance, Ryan", "R Vance", "14/03/1991", "07700 900418", "14 Byker Street, NE6 1AA"];

function planted(): Record<string, unknown> {
  const params = sampleOf("matchExplain");
  const match = params["match"] as Record<string, unknown>;
  const fields = (match["fields"] as Record<string, unknown>[]).map((f, i) => ({ ...f, left: VALUES[i % 2], right: VALUES[2], value: VALUES[3] }));
  return { ...params, records: VALUES, match: { ...match, fields, left: { name: VALUES[0], date_of_birth: VALUES[2] }, right: { name: VALUES[1], address: VALUES[4] } } };
}

test.describe("the matchExplain with scripts off", () => {
  test.use({ javaScriptEnabled: false });
  test.beforeEach(async ({ page }) => {
    await openPart(page, drawPart("matchExplain", planted()), "", false);
  });

  test("MO1: the view reads in order: how sure, where, how, with what", async ({ page }) => {
    const view = page.getByRole("region", { name: "Why these records are probably the same person" });
    await expect(view).toBeVisible();
    const headings = await view.getByRole("heading").allTextContents();
    expect(headings.map((h) => h.trim())).toEqual(["Why these records are probably the same person", "How sure", "Where", "How", "With what"]);
    await expect(view.getByText("97%", { exact: true })).toBeVisible();
    const row = view.getByRole("row", { name: /Date of birth/ });
    await expect(row).toContainText("Exactly the same");
    await expect(row).toContainText("+6.8 up");
    await expect(view.getByRole("row", { name: /Address/ })).toContainText("-1.2 down");
  });

  test("MO2: no planted record value reaches the page; the bars are not in the accessibility tree", async ({ page }) => {
    const text = await page.locator("main").innerText();
    for (const v of VALUES) expect(text, v).not.toContain(v);
    const html = await page.content();
    for (const v of VALUES) expect(html, v).not.toContain(v);
    const snapshot = await page.getByRole("region", { name: "Why these records are probably the same person" }).ariaSnapshot();
    expect(snapshot).not.toContain("app-match-explain__bar");
    await expect(page.locator(".app-match-explain__bar").first()).toHaveAttribute("aria-hidden", "true");
  });
});
