// D-204 (hand-off 043): a report's tables of more than one page, by keyboard alone (`CLAUDE.md` rule 13), with scripts and without. On
// the report page (`/reports`) and on the report view (`/reports/canvas?…&report=…`), Tab reaches a table's pagination, inside the page's
// main content, and Enter on Next page, a page number or Previous page opens that page of that table alone, every other table's page kept:
// each link a plain address, so it works with no script. No `page.mouse`, no `.click()`. The report page's Conduit is
// `reportTablesConduit.ts` (the route's own golden, its rule and team tables grown to 150 rows, paged as the route pages them); the report
// view's is `reportCanvasConduit.ts`, which pages a table block as the route does.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { MemorySessionStore } from "../../../areas/shell/server/sessionStore.js";
import { main } from "../../../server/start.js";
import type { Running } from "../../../server/start.js";
import { generateSecret } from "../../support/secret.js";
import { CASE, PEOPLE } from "../dossiersConduit.js";
import { withReportCanvas } from "../dossiersServer.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { canvasWorld } from "../reportCanvasConduit.js";
import type { CanvasBlock, CanvasWorld } from "../reportCanvasConduit.js";
import { MANY_CASE, reportTablesConduit } from "../reportTablesConduit.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** Tab, from wherever the focus is, until the target holds it: by the keyboard alone. */
async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 400; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Tab never reached the target");
}

async function press(page: Page, target: Locator): Promise<void> {
  await tabTo(page, target);
  await page.keyboard.press("Enter");
}

async function withFigures(run: (base: string, asked: string[]) => Promise<void>): Promise<void> {
  const token = `kbd-${generateSecret(24)}`;
  const conduit = await reportTablesConduit(token);
  const io = { log: () => undefined, error: () => undefined, exit: () => undefined };
  const running: Running | undefined = await main(
    { OSPREY_PAGES_PORT: "0", OSPREY_PAGES_SESSION_SECRET: generateSecret(48), OSPREY_PAGES_TREE: "govuk", OSPREY_PAGES_CONDUIT_URL: conduit.url, OSPREY_PAGES_PUBLIC_ORIGIN: "https://osprey.test" },
    io,
    {
      store: new MemorySessionStore(),
      host: "127.0.0.1",
      assets,
      identityProvider: {
        async signIn() {
          return { subject: "sub-keyboard", displayName: "Alex Example", accessToken: token, refreshToken: `r-${token}`, idpSessionExpiresAt: Date.now() + 3_600_000 };
        },
      },
    },
  );
  if (!running) throw new Error("the pages server did not start");
  try {
    await run(`http://127.0.0.1:${running.port}`, conduit.asked);
  } finally {
    await running.stop();
    await conduit.stop();
  }
}

/** 250 calls the reader may see, and a report of two tables of them, `b-first` and `b-second`. */
function manyCalls(): CanvasWorld {
  const world = canvasWorld();
  world.calls = Array.from({ length: 250 }, (_, i) => ({ at: new Date(Date.UTC(2026, 2, 2, 9) + i * 60_000).toISOString().replace(".000", ""), marking: "OFFICIAL" }));
  const table = (id: string, y: number): CanvasBlock => ({ id, source: "event", kind: "CALLED", view: "table", property: null, date_from: "2026-03-01", date_to: "2026-04-30", x: 0, y, w: 12, h: 4 });
  world.reports.push({ id: "r-many", started_by: PEOPLE.priya!.id, published: [], versions: [
    { version: 1, made_by: PEOPLE.priya!.id, made_at: "2026-12-05T09:00:00Z", title: "Every call", blocks: [table("b-first", 0), table("b-second", 4)] },
  ] });  // fmt: skip
  return world;
}

// Hand-off 088 item 3: a figure is an h3 under the Figures tab's h2.
const section = (page: Page, heading: string): Locator => page.locator("main section").filter({ has: page.getByRole("heading", { level: 3, name: heading, exact: true }) });
const pager = (scope: Locator, name: string): Locator => scope.locator(".govuk-pagination").getByRole("link", { name, exact: true });

for (const scripts of [true, false]) {
  test.describe(`a report's tables of more than one page, ${scripts ? "with scripts" : "with scripts off"}`, () => {
    test.use({ javaScriptEnabled: scripts });

    test("D-204: on the report page, Tab reaches each table's pagination and Enter opens that table's page, the others' kept", async ({ page }) => {
      await withFigures(async (base, asked) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}/reports?case=${MANY_CASE}&weeks=12`);
        await expect(page.getByRole("heading", { level: 2, name: "Figures", exact: true })).toBeVisible();
        const rule = section(page, "Raised by rule");
        await expect(rule.locator("[data-list-showing]")).toHaveText("Showing 1 to 100 of 150");
        // The pagination is in the page's main content, each table's own landmark, named for its table.
        await expect(page.locator("main").getByRole("navigation", { name: "Pages of alerts raised by rule" })).toHaveCount(1);
        await expect(page.locator("main").getByRole("navigation", { name: "Pages of team view by rule" })).toHaveCount(1);
        await press(page, pager(rule, "Next page"));
        await expect(page).toHaveURL(new RegExp(`/reports\\?case=${MANY_CASE}&weeks=12&rule_page=2$`));
        await expect(section(page, "Raised by rule").locator("[data-list-showing]")).toHaveText("Showing 101 to 150 of 150");
        const team = section(page, "Team view");
        await press(page, pager(team, "Page 2"));
        await expect(page).toHaveURL(new RegExp(`/reports\\?case=${MANY_CASE}&weeks=12&rule_page=2&team_page=2$`));
        await expect(section(page, "Team view").locator("[data-list-showing]")).toHaveText("Showing 101 to 150 of 150");
        await expect(section(page, "Raised by rule").locator("[data-list-showing]")).toHaveText("Showing 101 to 150 of 150");
        await press(page, pager(section(page, "Raised by rule"), "Previous page"));
        await expect(page).toHaveURL(new RegExp(`/reports\\?case=${MANY_CASE}&weeks=12&team_page=2$`));
        expect(asked).toContain(`/v1/investigations/${MANY_CASE}/reports?weeks=12&page_size=100&rule_page=2&team_page=2`);
      });
    });

    test("D-204: on the report view, Tab reaches a table block's pagination and Enter opens that block's page, the other's kept", async ({ page }) => {
      await withReportCanvas(
        assets,
        async (base) => {
          const one = `/reports/canvas?case=${CASE}&report=r-many`;
          await page.goto(`${base}/session/sign-in`);
          await page.goto(`${base}${one}`);
          await expect(page.getByRole("heading", { level: 1 })).toHaveText("Every call");
          const second = page.locator('section[data-block="b-second"]');
          await expect(second.locator("[data-list-showing]")).toHaveText("Showing 1 to 100 of 250");
          await press(page, pager(second, "Next page"));
          await expect(page).toHaveURL(new RegExp(`/reports/canvas\\?case=${CASE}&report=r-many&b-second_page=2$`));
          await expect(page.locator('section[data-block="b-second"] [data-list-showing]')).toHaveText("Showing 101 to 200 of 250");
          await press(page, pager(page.locator('section[data-block="b-first"]'), "Page 3"));
          await expect(page).toHaveURL(new RegExp(`/reports/canvas\\?case=${CASE}&report=r-many&b-second_page=2&b-first_page=3$`));
          await expect(page.locator('section[data-block="b-first"] [data-list-showing]')).toHaveText("Showing 201 to 250 of 250");
          await expect(page.locator('section[data-block="b-second"] [data-list-showing]')).toHaveText("Showing 101 to 200 of 250");
        },
        "priya",
        manyCalls(),
      );
    });
  });
}
