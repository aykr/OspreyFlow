// The Ask safeguards guide with scripts (0.7.6 P2; `CLAUDE.md` rule 13; `server/askSafeguardsGuide.ts`): a page of static words, so the cases that prove it
// are the stops in the page's order, that Enter on each link does what it says, and that a safeguard's address lands on it. The same flows with scripts off are `../scripts-off/ask-safeguards-guide.spec.ts`.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, startGovuk, tabOrder, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { focusThenEnter } from "../focusThenEnter.js";
import { resizeStops } from "../resizeStops.js";

const PATH = "/help/ask-safeguards?case=case-1";
const PARTS = ["The seventeen safeguards", "Reading the checklist", "What they do not do", "Background"];

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("the Ask safeguards guide with scripts", () => {
  test("AGK1: the stops are native and in the page's order: the skip link, the way back, then the parts that are not the current one", async ({ page }) => {
    const s = await startGovuk(assets);
    try {
      await page.goto(`${s.base}/session/sign-in`);
      await page.goto(`${s.base}${PATH}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ask safeguards guide");
      // All seventeen safeguards are on the first part, each at its own anchor.
      await expect(page.locator("[data-ask-guide-safeguard]")).toHaveCount(17);
      const stops = await tabOrder(page);
      expect(stops[0]).toBe("a: Skip to main content");
      const inMain = stops.filter((x) => x.includes("Back to Ask AI") || PARTS.slice(1).some((p) => x.includes(p)));
      expect(inMain.map((x) => x.replace(/^a: /, ""))).toEqual(["Back to Ask AI", ...PARTS.slice(1)]);
    } finally {
      await s.stop();
    }
  });

  test("AGK2: Enter on a part opens it; the way back and the other parts keep the case; the part says where it is", async ({ page }) => {
    const s = await startGovuk(assets);
    try {
      await page.goto(`${s.base}/session/sign-in`);
      await page.goto(`${s.base}${PATH}`);
      await focusThenEnter(page, page.getByRole("link", { name: "Reading the checklist" }));
      await expect(page).toHaveURL(/part=reading/);
      await expect(page.getByRole("heading", { level: 2, name: "Three marks" })).toBeVisible();
      await expect(page.getByRole("group", { name: "Three marks" }).getByRole("row")).toHaveCount(4);
      // The current part is said, not linked.
      await expect(page.locator('[aria-current="page"]', { hasText: "Reading the checklist" })).toBeVisible();
      await focusThenEnter(page, page.getByRole("link", { name: "Background" }));
      await expect(page.getByRole("heading", { level: 2, name: "In the words of guardrail libraries" })).toBeVisible();
      await expect(page).toHaveURL(/case=case-1/);
      await focusThenEnter(page, page.getByRole("link", { name: "Back to Ask AI" }));
      await expect(page).toHaveURL(/\/cases\/ask\?case=case-1/);
    } finally {
      await s.stop();
    }
  });

  test("AGK3: a safeguard's own address lands on it", async ({ page }) => {
    const s = await startGovuk(assets);
    try {
      await page.goto(`${s.base}/session/sign-in`);
      await page.goto(`${s.base}${PATH}#AS-13`);
      await expect(page.locator("#AS-13")).toBeInViewport();
      await expect(page.locator("#AS-13")).toContainText("AS-13 Unsourced sentences marked");
    } finally {
      await s.stop();
    }
  });

  // Hand-off 061 (D-239; rule 13): each table of the guide is on the table frame, so each column has a resize handle that Tab reaches, right
  // after the table's own stop. The scripts-off walk has none (`../scripts-off/ask-safeguards-guide.spec.ts`).
  test("AGK4: the guide's tables are stops with one resize handle a column, in the page's order", async ({ page }) => {
    const s = await startGovuk(assets);
    try {
      await page.goto(s.base + "/session/sign-in");
      const parts: [string, string[]][] = [
        ["reading", ["div: Three marks", ...resizeStops(["Mark", "Means", "What to do"])]],
        ["background", ["div: Against the OWASP list for LLM applications (2025)", ...resizeStops(["Risk", "Safeguards"]), "div: In the words of guardrail libraries", ...resizeStops(["Rail type", "Guards", "Safeguards"])]],
      ];
      for (const [part, want] of parts) {
        await page.goto(s.base + PATH + "&part=" + part);
        const stops = await tabOrder(page);
        expect(stops.filter((x) => x.startsWith("div: ") || x.startsWith("span: Resize column "))).toEqual(want);
      }
    } finally {
      await s.stop();
    }
  });
});
