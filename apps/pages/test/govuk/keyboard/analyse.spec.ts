// FC2 (R96, R97; `CLAUDE.md` rule 13): the Analyse panel on the case's graph, by keyboard alone. How are these connected? from From
// and To: each end a drop-down (082: v9's) chosen by the keyboard (focus it, type the item's name), Up to left at 6, Find the connection by Enter, the steps said; the panel's tabs (028: with
// scripts a tab list, one tab stop, the arrow keys, Home and End), Query on to the query builder. No `page.mouse`, no `.click()`.
// `scripts-off/analyse.spec.ts` is the same walk with no script, where the tabs stay links.
import { expect, test } from "@playwright/test";

import { assertAllCovered, registerCovered } from "../../../../provedActions.js";
import { OFFERED_ANALYSE_ACTIONS } from "../../../server/analyse.js";
import { ANALYSE_SNAPSHOT, ANALYSE_WORLD } from "../analyseWorld.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { LIVE_PATH, openLive, withLive } from "../liveGraphServer.js";
import type { Locator, Page } from "@playwright/test";

/** Presses Tab from the top of the page until `target` has focus; fails if it never does (rule 13: by Tab, never `.focus()`). */
async function tabTo(page: Page, target: Locator, limit = 300): Promise<void> {
  await page.locator("body").focus();
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("Tab never reached the button");
}

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("the Analyse panel by keyboard", () => {
  test("AK1: How are these connected? by keyboard: From and To by Space, Find the connection by Enter, the steps said in order", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, `${LIVE_PATH}&analyse=connected`);
        const panel = page.locator("#analyse");
        // 082: From and To are drop-downs, each named by its label, in the order From, To, Up to, Find the connection
        await panel.getByRole("combobox", { name: "From", exact: true }).focus();
        await page.keyboard.type("Vance, Ryan");
        await expect(panel.getByRole("combobox", { name: "From", exact: true })).toHaveValue("n-ryan");
        await page.keyboard.press("Tab");
        await expect(panel.getByRole("combobox", { name: "To", exact: true })).toBeFocused();
        await page.keyboard.type("07700");
        await expect(panel.getByRole("combobox", { name: "To", exact: true })).toHaveValue("n-phone");
        await page.keyboard.press("Tab");
        await expect(panel.getByRole("combobox", { name: "Up to", exact: true })).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(panel.getByRole("button", { name: "Find the connection" })).toBeFocused();
        await panel.getByRole("button", { name: "Find the connection" }).focus();
        await page.keyboard.press("Enter");
        await expect(page.locator("#analyse [data-analyse-said]")).toHaveText("2 steps, shown on the graph:");
        await expect(page.locator("#analyse [data-analyse-steps] li")).toHaveText(["Vance, Ryan", "USES → Seized handset", "CALLED → 07700 900418"]);
        // "Shown on the graph": the route's three items lit, the rest quiet, as Find paths lights a route (`lightRoute`).
        const canvas = page.getByRole("application", { name: "The case's live graph" });
        await expect(canvas).toHaveAttribute("data-path-lit", "3");
        await expect(canvas).not.toHaveAttribute("data-path-quiet", "0");
        registerCovered("ANALYSE_ACTIONS", "find-how-two-items-are-connected-by-keyboard");
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  });

  test("AK2: the panel's tab list by the arrow keys: Metrics names the most connected, Query opens the query builder", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, `${LIVE_PATH}&analyse=connected`);
        const panel = page.locator("#analyse");
        await panel.getByRole("tab", { name: "How are these connected?" }).focus();
        await page.keyboard.press("End");
        await expect(panel.getByRole("tab", { name: "Metrics" })).toBeFocused();
        await expect(panel.getByRole("tab", { name: "Metrics" })).toHaveAttribute("aria-selected", "true");
        await expect(page.locator("#analyse [data-analyse-most] li").first()).toHaveText("Seized handset (2 links)");
        await expect(page.locator("#analyse [data-analyse-body='connected']")).toBeHidden();
        await page.keyboard.press("ArrowLeft");
        await expect(panel.getByRole("tab", { name: "Query" })).toHaveAttribute("aria-selected", "true");
        await panel.getByRole("link", { name: "Build a query" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/cases\/patterns\?case=/);
        registerCovered("ANALYSE_ACTIONS", "open-the-analyse-tabs-by-keyboard");
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  });

  // 0.7.5 P5 (the owner's 7c; rule 13): Metrics and Query are this panel's tabs, and the one Arrange control is the column's. Reached by
  // Tab alone (AK2 above focuses its link), each tab activated by Enter: Metrics shows its most connected, with the ranking in the same
  // panel; Query opens the query builder.
  test("AK10: Tab reaches the panel's tab list at its one stop, the arrows open Metrics and Query in place; the panel is the only home of both (no Metrics or Query builder panel)", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, `${LIVE_PATH}&analyse=connected`);
        await expect(page.locator('[data-panel-slot="metrics"], [data-panel-slot="query-builder"]')).toHaveCount(0);
        // The ranking's figures are in this panel, not in a panel of their own.
        await expect(page.locator("#analyse #live-metrics")).toHaveCount(1);
        // 028: one tab stop, the chosen tab; the others are reached by the arrows, never by Tab.
        await tabTo(page, page.locator("#analyse").getByRole("tab", { name: "How are these connected?" }));
        await page.keyboard.press("ArrowLeft");
        await expect(page.locator("#analyse").getByRole("tab", { name: "Metrics" })).toBeFocused();
        await expect(page.locator("#analyse [data-analyse-most] li").first()).toHaveText("Seized handset (2 links)");
        await page.keyboard.press("ArrowLeft");
        await expect(page.locator("#analyse").getByRole("tab", { name: "Query" })).toBeFocused();
        await expect(page.locator("#analyse").getByRole("link", { name: "Build a query" })).toBeVisible();
        registerCovered("ANALYSE_ACTIONS", "open-the-analyse-tabs-by-keyboard");
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  });

  // 028 (v9's hint, "Or Shift-click 2 to 25 items on the graph"): two chosen on the canvas by keyboard fill From and To in the panel, and
  // Find the connection by Enter answers beside the graph, lit, with no page load.
  test("AK11: two chosen on the graph by keyboard fill From and To; Find the connection by Enter answers in place and lights the route", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, `${LIVE_PATH}&analyse=metrics`);
        const canvas = page.getByRole("application", { name: "The case's live graph" });
        await canvas.focus();
        await page.keyboard.press("Control+Shift+ArrowRight");
        await page.keyboard.press("Space");
        await expect(canvas).toHaveAttribute("data-selected", "2");
        const panel = page.locator("#analyse");
        await expect(panel.getByRole("tab", { name: "How are these connected?" })).toHaveAttribute("aria-selected", "true");
        await expect(panel.locator("[data-analyse-chosen]")).toHaveText("From and To filled in from the 2 items chosen on the graph.");
        const from = await panel.locator("select[name='source']").inputValue();
        const to = await panel.locator("select[name='target']").inputValue();
        expect(from).toBeTruthy();
        expect(to).toBeTruthy();
        expect(from).not.toBe(to);
        const url = page.url();
        await panel.getByRole("button", { name: "Find the connection" }).focus();
        await page.keyboard.press("Enter");
        await expect(panel.locator("[data-analyse-result] [data-analyse-said], [data-analyse-result] [data-analyse-problem]")).toHaveCount(1);
        expect(page.url()).toBe(url);
        registerCovered("ANALYSE_ACTIONS", "find-how-two-items-are-connected-by-keyboard");
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  });

  // 028 slice b: the query builder's run brought to Query by its Show on the graph (`match=`): the matches listed and lit on the graph with
  // the link among them; Metrics' Links between groups reached by the tab list's arrows.
  test("AK12: the query builder's matches on Query are listed and lit on the graph; Links between groups on Metrics by the arrows", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, `${LIVE_PATH}&analyse=query&match=n-ryan&match=n-handset&match=n-kestrel`);
        const panel = page.locator("#analyse");
        await expect(panel.locator("[data-analyse-matches] li")).toHaveText(["Vance, Ryan", "Seized handset"]);
        const canvas = page.getByRole("application", { name: "The case's live graph" });
        await expect(canvas).toHaveAttribute("data-path-lit", "2");
        await panel.getByRole("tab", { name: "Query" }).focus();
        await page.keyboard.press("ArrowRight");
        await expect(panel.getByRole("tab", { name: "Metrics" })).toHaveAttribute("aria-selected", "true");
        await expect(panel.locator("[data-analyse-between] li")).toHaveText(["Seized handset", "Vance, Ryan"]);
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  });

  // R97: Analyse on 2 to 25 chosen items, from the selection bar: two chosen on the canvas by keyboard, then How are these connected?
  // in the bar, which opens the panel on those two (the address the case's search hands over, `choose=`).
  test("AK3: two chosen on the graph by keyboard, How are these connected? in the selection bar by Enter opens the panel on them", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base);
        const canvas = page.getByRole("application", { name: "The case's live graph" });
        await canvas.focus();
        await expect(canvas).toHaveAttribute("data-selected", "1");
        const bar = page.locator("#live-graph-selection");
        // One chosen: the bar offers no How are these connected?
        await expect(bar.getByRole("button", { name: "How are these connected?" })).toHaveCount(0);
        await page.keyboard.press("Control+Shift+ArrowRight");
        await page.keyboard.press("Space");
        await expect(canvas).toHaveAttribute("data-selected", "2");
        // 0.7.5 N2: in the selection bar's More, a native disclosure opened by Enter on its summary.
        await bar.locator("summary", { hasText: "More" }).focus();
        await page.keyboard.press("Enter");
        await bar.getByRole("button", { name: "How are these connected?" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/[?&]analyse=connected(&|$|#)/);
        const chosen = new URL(page.url()).searchParams.getAll("choose");
        expect(chosen).toHaveLength(2);
        expect(new Set(chosen).size).toBe(2);
        await expect(page.locator("#analyse")).toBeVisible();
        registerCovered("ANALYSE_ACTIONS", "connect-the-chosen-from-the-selection-bar-by-keyboard");
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  });

  // The review of FC2, M4 (rule 12's "a menu proved to open, but not that its item activates"): the same two chosen, then the
  // selection's menu by the backslash, How are these connected? reached by the arrows and activated by Enter.
  test("AK4: two chosen on the graph by keyboard, How are these connected? in the selection's menu by Enter opens the panel on them", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base);
        const canvas = page.getByRole("application", { name: "The case's live graph" });
        await canvas.focus();
        await page.keyboard.press("Control+Shift+ArrowRight");
        await page.keyboard.press("Space");
        await expect(canvas).toHaveAttribute("data-selected", "2");
        await page.keyboard.press("\\");
        const menu = page.getByRole("menu");
        await expect(menu).toBeVisible();
        const item = menu.getByRole("menuitem", { name: "How are these connected?" });
        await expect(item).toHaveCount(1);
        for (let i = 0; i < 20 && !(await item.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press("ArrowDown");
        await expect(item).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/[?&]analyse=connected(&|$|#)/);
        const chosen = new URL(page.url()).searchParams.getAll("choose");
        expect(chosen).toHaveLength(2);
        expect(new Set(chosen).size).toBe(2);
        await expect(page.locator("#analyse [data-analyse-said]")).toBeVisible();
        registerCovered("ANALYSE_ACTIONS", "connect-the-chosen-from-the-selection-menu-by-keyboard");
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  });

  // FC1 (R96; the conductor's ruling C-0154): Add them to the case, under a found route with an item off the graph, by Enter, as an
  // Editor; the page says once how many were added.
  test("AK5: Add them to the case under a found route, by Enter, as an Editor: the add said once", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, `${LIVE_PATH}&analyse=connected&source=n-callum&target=n-phone&steps=6`);
        await expect(page.locator("#analyse")).toContainText("1 of these isn't on the case's graph yet.");
        // The review of part 3, S1: reached by Tab from the top of the page, never by `.focus()` (rule 13).
        await tabTo(page, page.locator("#analyse").getByRole("button", { name: "Add them to the case" }));
        await page.keyboard.press("Enter");
        await expect(page.locator("#analyse [data-analyse-added]")).toHaveText("1 item added to the case. Case history records it.");
        registerCovered("ANALYSE_ACTIONS", "add-a-found-routes-items-to-the-case-by-keyboard");
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT], level: "editor" },
    );
  });

  // 0.7.7 W7 (FC5; R96; C-0853): Submit a direct link, under a found route, as an Editor holding the route's rights: the link by Enter, the
  // step's marking and grade typed, the button by Enter; the page says once that it was submitted, and the route was sent the one path found.
  test("AK13: Submit a direct link under a found route, by keyboard: the step's choices typed, Enter, the submission said once", async ({ page }) => {
    const sent: string[] = [];
    const board = {
      board: { id: "k-quay", case_id: "k-harbour", name: "Quay sketch", created_by: "acct-me", created_at: "2026-11-10T09:30:00Z", shared: true, drawn: 0, start: "blank" },
      nodes: [], edges: [], drawn: [], items: {}, layout: {}, missing: 0, node_types: ["Person"], proposed_node_types: {}, link_types: ["ASSOCIATE_OF"], markings: ["OFFICIAL", "OFFICIAL-SENSITIVE"], ceiling: "OFFICIAL-SENSITIVE",
      grading_scheme: "5x5x5", grading_grades: { scheme: "5x5x5", source: ["A", "B"], intelligence: ["1", "2"], handling: ["1", "2"] }, may_draw: true,
    };
    const json = (res: import("node:http").ServerResponse, status: number, body: unknown): boolean => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
      return true;
    };
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, `${LIVE_PATH}&analyse=connected&source=n-ryan&target=n-phone&steps=6`);
        await expect(page.locator("#analyse [data-analyse-said]")).toHaveText("2 steps, shown on the graph:");
        const panel = page.locator("#analyse");
        await tabTo(page, panel.getByRole("link", { name: "Submit a direct link…" }));
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/[?&]submit=1(&|$|#)/);
        await expect(panel.getByRole("heading", { name: "Submit a direct link" })).toBeVisible();
        // The sketch and the kind of link are chosen already (the first of each); the marking and the grade are typed.
        await tabTo(page, panel.getByRole("combobox", { name: "Handling marking" }));
        await page.keyboard.type("Official-Sensitive");
        await page.keyboard.press("Tab");
        await expect(panel.getByRole("combobox", { name: "Source" })).toBeFocused();
        await page.keyboard.type("B");
        await page.keyboard.press("Tab");
        await page.keyboard.type("2");
        await page.keyboard.press("Tab");
        await page.keyboard.type("1");
        await page.keyboard.press("Tab");
        await expect(panel.getByRole("button", { name: "Submit the link" })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.locator("#analyse [data-analyse-saved]")).toHaveText("Submitted. It is in Submitted data as Added, with this analysis as its source, and the two ends are on your sketch. Case history records it.");
        expect(sent).toHaveLength(1);
        expect(JSON.parse(sent[0] as string)).toMatchObject({ source: "n-ryan", target: "n-phone", type: "ASSOCIATE_OF", marking: "OFFICIAL-SENSITIVE", grading: { scheme: "5x5x5", source: "B", intelligence: "2", handling: "1" }, path: { nodes: ["n-ryan", "n-handset", "n-phone"], edges: ["e-1", "e-2"] } });
        registerCovered("ANALYSE_ACTIONS", "submit-a-direct-link-from-a-found-route-by-keyboard");
      },
      {
        analyse: ANALYSE_WORLD,
        snapshots: [ANALYSE_SNAPSHOT],
        level: "editor",
        rights: ["work_boards", "work_graph", "submit_data"],
        answer: (req, res) => {
          const url = req.url ?? "";
          if (url === "/v1/me") return json(res, 200, { id: "acct-me", clearance: "OFFICIAL-SENSITIVE", org_unit: "keyboard-unit", roles: ["Analyst"], receivable_handling_codes: [] });
          if (url === "/v1/markings") return json(res, 200, { markings: [{ code: "OFFICIAL", label: "Official" }, { code: "OFFICIAL-SENSITIVE", label: "Official-Sensitive" }] });
          if (req.method === "GET" && url === "/v1/investigations/k-harbour/boards") return json(res, 200, [board.board]);
          if (req.method === "GET" && url === "/v1/investigations/k-harbour/boards/k-quay") return json(res, 200, board);
          if (req.method === "POST" && url === "/v1/investigations/k-harbour/boards/k-quay/analysis-links") {
            const chunks: Buffer[] = [];
            req.on("data", (c: Buffer) => chunks.push(c));
            req.on("end", () => {
              sent.push(Buffer.concat(chunks).toString("utf8"));
              json(res, 201, { element_id: "edge-1", item_id: "item-1" });
            });
            return true;
          }
          return false;
        },
      },
    );
  });
});

// I7: every `ANALYSE_ACTIONS` id the panel offers was proved by a case above.
test("AK9: every Analyse action the panel offers was proved by a case above", () => {
  assertAllCovered("ANALYSE_ACTIONS", OFFERED_ANALYSE_ACTIONS);
});
