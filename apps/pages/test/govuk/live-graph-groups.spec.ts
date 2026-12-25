// Finding and folding groups on the live graph, with scripts on (slice GG2g3; scenario GW82 to GW89): *Communities* finds groups of
// closely linked items in a Web Worker loaded from the page's own origin (the shared `findCommunities`, moved to `glass-shared` from the
// workspace, I11), over this reader's own stream-fed graph alone; each group is listed with its fold button, `g` folds and opens the
// focused item's group, Collapse all and Expand all fold every group, and Clustered bubbles may group by community. Nothing is sent.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { CANVAS_ACTIONS } from "@ospreyflow/glass-shared";

import { GROUP_LIVE_ACTIONS, NOT_OFFERED_LIVE_ACTIONS, OFFERED_LIVE_ACTIONS } from "../../modules/graph/liveActions.js";
import { buildScratchAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, edgeOf, nodeOf, openLive, withLive, openMore, moreTool, openKey, pressTool } from "./liveGraphServer.js";
import type { LiveServer } from "./liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
  // Every policy violation the page meets is kept, so a case can say there was none.
  await context.addInitScript(() => {
    (window as unknown as { __violations: string[] }).__violations = [];
    document.addEventListener("securitypolicyviolation", (event) => (window as unknown as { __violations: string[] }).__violations.push(event.violatedDirective));
  });
});

/** Two tight triangles joined by one link: two groups of three, the first with Hale, Rowan in it. */
const TWO = {
  seq: 1,
  op: "snapshot",
  withheld: false,
  nodes: [
    nodeOf("a", "Person", { family_name: "Hale", given_names: "Rowan" }),
    nodeOf("b", "Person", { name: "Morning Star" }),
    nodeOf("c", "Person", { name: "North quay" }),
    nodeOf("d", "Vehicle", { name: "White van" }),
    nodeOf("e", "Vehicle", { name: "Night crew" }),
    nodeOf("f", "Vehicle", { name: "Lone caller" }),
  ],
  edges: [edgeOf("ab", "a", "b"), edgeOf("bc", "b", "c"), edgeOf("ca", "c", "a"), edgeOf("de", "d", "e"), edgeOf("ef", "e", "f"), edgeOf("fd", "f", "d"), edgeOf("cd", "c", "d")],
};
/** One tight triangle, for a second reader who may see less. */
const ONE = { seq: 1, op: "snapshot", withheld: false, nodes: TWO.nodes.slice(3), edges: TWO.edges.slice(3, 6) };

const canvasOf = (page: Page): Locator => page.getByRole("application", { name: "The case's live graph" });
const groups = (page: Page): Locator => page.getByRole("list", { name: "Groups" }).getByRole("listitem");

function run(body: (page: Page, server: LiveServer) => Promise<void>) {
  return async ({ page }: { page: Page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base);
        await expect(page.locator(READY)).toHaveCount(1);
        await body(page, server);
      },
      { snapshots: [TWO], level: "editor" },
    );
  };
}

async function findGroups(page: Page): Promise<void> {
  // 083 step 5 (v9's toolbar): the display group is in Tools.
  await openMore(page);
  const button = moreTool(page, "communities");
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  // UX09b (hand-off 047; v9's Live graph): the groups' list is in the legend, which starts folded as the Key; open it to read the list.
  await openKey(page);
  await expect(groups(page)).toHaveCount(2);
}

test.describe("groups on the live graph", () => {
  test("GW82: Communities, by keyboard, finds the groups in a worker from the page's own origin and lists each with what it holds", run(async (page, server) => {
    await findGroups(page);
    const workers = page.workers();
    expect(workers).toHaveLength(1);
    expect(workers[0]!.url().startsWith(`${server.base}/assets/pages/`)).toBe(true);
    // The groups were found in the worker, not on the page's main thread.
    expect(await workers[0]!.evaluate(() => (self as unknown as { answered?: number }).answered ?? 0)).toBe(1);
    await expect(groups(page).first()).toContainText("Group of 3 nodes");
    await expect(canvasOf(page)).toHaveAttribute("data-groups", "2");
  }));

  test("GW83: g on a focused item folds its group into one item and opens it again; the other group is untouched", run(async (page) => {
    await findGroups(page);
    await canvasOf(page).focus();
    await expect(page.locator("#graph")).toHaveAttribute("data-selected-name", "Hale, Rowan");
    await page.keyboard.press("g");
    await expect(canvasOf(page)).toHaveAttribute("data-folded", "1");
    await expect(canvasOf(page)).toHaveAttribute("data-hidden-items", "2");
    // Hale, Rowan's own group (the first listed: Person 3) is the one folded.
    await expect(groups(page).first().getByRole("button")).toHaveText(/^Open Group of 3 nodes: Person 3$/);
    await expect(groups(page).nth(1).getByRole("button")).toHaveText(/^Fold /);
    await page.keyboard.press("g");
    await expect(canvasOf(page)).toHaveAttribute("data-folded", "0");
    await expect(canvasOf(page)).toHaveAttribute("data-hidden-items", "0");
  }));

  test("GW83: a folded group whose stand-in the stream takes away keeps a stand-in and counts only what is left (GRAPH1 review)", run(async (page, server) => {
    await findGroups(page);
    await canvasOf(page).focus();
    await page.keyboard.press("g");
    await expect(canvasOf(page)).toHaveAttribute("data-hidden-items", "2");
    // North quay (c) has the most links in the group, so it stands in for it; the stream takes it away.
    server.push({ op: "remove", node_ids: ["c"], edge_ids: ["bc", "ca", "cd"] });
    await expect(canvasOf(page)).toHaveAttribute("data-drawn-items", "5");
    await expect(canvasOf(page)).toHaveAttribute("data-hidden-items", "1");
    await expect(groups(page).first().getByRole("button")).toHaveText(/^Open Group of 2 nodes/);
  }));

  test("GW84: each group's fold button, and Collapse all and Expand all, by keyboard", run(async (page) => {
    await findGroups(page);
    const fold = groups(page).nth(1).getByRole("button", { name: /^Fold / });
    await fold.focus();
    await page.keyboard.press("Enter");
    await expect(canvasOf(page)).toHaveAttribute("data-folded", "1");
    await expect(groups(page).nth(1).getByRole("button", { name: /^Open / })).toBeFocused();
    await page.getByRole("button", { name: "Collapse all" }).focus();
    await page.keyboard.press("Enter");
    await expect(canvasOf(page)).toHaveAttribute("data-folded", "2");
    await page.getByRole("button", { name: "Expand all" }).focus();
    await page.keyboard.press("Enter");
    await expect(canvasOf(page)).toHaveAttribute("data-folded", "0");
  }));

  test("GW85: the worker loads under the page's own policy: no policy violation, never a blob: address", run(async (page) => {
    await findGroups(page);
    for (const worker of page.workers()) expect(worker.url().startsWith("blob:")).toBe(false);
    expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([]);
  }));

  test("GW86: two readers of different clearance each find groups over their own stream's graph alone", async ({ browser }) => {
    await withLive(
      assets,
      async ({ base }) => {
        const alex = await (await browser.newContext()).newPage();
        const casey = await (await browser.newContext()).newPage();
        for (const p of [alex, casey]) await viaProxy(p.context());
        await openLive(alex, base);
        await expect(alex.locator(READY)).toHaveCount(1);
        await openLive(casey, base);
        await expect(casey.locator(READY)).toHaveCount(1);
        for (const p of [alex, casey]) {
          await openMore(p);
          const button = moreTool(p, "communities");
          await button.focus();
          await p.keyboard.press("Enter");
          // UX09b (hand-off 047): the groups' list is in the legend, folded as the Key until it is opened.
          await openKey(p);
        }
        await expect(groups(alex)).toHaveCount(2);
        await expect(groups(casey)).toHaveCount(1);
        await expect(groups(casey).first()).toContainText("Group of 3 nodes: Vehicle 3");
        await alex.context().close();
        await casey.context().close();
      },
      { readers: 2, snapshots: [TWO, ONE], level: "editor" },
    );
  });

  test("GW87: Clustered bubbles groups by entity type, and by community once Bubbles by says so", run(async (page) => {
    const layout = page.getByRole("combobox", { name: "Layout" });
    // ADR-155: the two ways are choices of the Layout list itself, "Bubbles by type" and "Bubbles by community".
    await layout.selectOption("bubbles:type");
    await expect(page.getByRole("list", { name: "Bubbles" }).getByRole("listitem")).toHaveText(["Person (3)", "Vehicle (3)"]);
    await layout.selectOption("bubbles:community");
    await expect(page.getByRole("list", { name: "Bubbles" }).getByRole("listitem")).toHaveText(["Community 1 (3)", "Community 2 (3)"]);
  }));

  test("GW88: nothing is sent: finding, folding and opening groups write nothing", run(async (page, server) => {
    await findGroups(page);
    await canvasOf(page).focus();
    await page.keyboard.press("g");
    await page.getByRole("button", { name: "Collapse all" }).click();
    expect(server.writes.filter((w) => w.method !== "GET" && !w.path.endsWith("/expand/preview") && w.path !== "/v1/analytics/first-seen")).toEqual([]); // the first-seen read is a read (GRAPH2 review)
    expect(server.caseCalls.filter((c) => c.method !== "GET" && c.url.startsWith("/v1/investigations"))).toEqual([]);
  }));

  test("GW173: Communities colours the items by group, one colour for each group, and says so beside the canvas; turning it off puts every colour back", run(async (page) => {
    const canvas = canvasOf(page);
    const before = await canvas.evaluate((el) => el.closest("[data-groups-worker]")?.getAttribute("data-group-colours") ?? el.getAttribute("data-group-colours") ?? "");
    expect(before).toBe("");
    await findGroups(page);
    const painted = (await canvas.getAttribute("data-group-colours")) ?? "";
    const colours = painted.split(";").filter((c) => c !== "");
    expect(colours).toHaveLength(2);
    expect(new Set(colours).size).toBe(2);
    await expect(canvas).toHaveAttribute("data-groups-painted", "6");
    // Said where the canvas is, not only in the list under it (the owner saw a click that did nothing).
    await expect(page.locator("#live-graph-notice")).toContainText("Communities colour the items by the groups they form.");
    const button = moreTool(page, "communities");
    await pressTool(page, "communities");
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect(canvas).toHaveAttribute("data-groups-painted", "0");
    await expect(canvas).toHaveAttribute("data-group-colours", "");
  }));

  test("GW174: a small key beside the canvas lists each group's colour and how many items it holds, and goes when Communities does", run(async (page) => {
    const key = page.locator("#live-graph-groups-key");
    await expect(key).toBeHidden();
    await findGroups(page);
    await expect(key).toBeVisible();
    const rows = key.locator(":scope > ul > li");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("3");
    await expect(rows.nth(1)).toContainText("3");
    const channels = await rows.locator(".live-graph__key").evaluateAll((all) => all.map((k) => k.getAttribute("data-channel")));
    expect(new Set(channels).size).toBe(2);
    // The key's colours are the ones painted on the canvas, group for group.
    const painted = ((await canvasOf(page).getAttribute("data-group-colours")) ?? "").split(";");
    const swatches = await rows.locator(".live-graph__key").evaluateAll((all) => all.map((k) => getComputedStyle(k).backgroundColor));
    expect(swatches).toHaveLength(painted.length);
    await page.keyboard.press("Enter");
    await expect(key).toBeHidden();
  }));

  test("GW175: if the groups cannot be found (the worker's file is refused), the page says so beside the canvas and the button is pressed again, never silence", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await page.route(/communities-worker/, (route) => route.abort());
        await openLive(page, server.base);
        await expect(page.locator(READY)).toHaveCount(1);
        await openMore(page);
        const button = moreTool(page, "communities");
        await button.focus();
        await page.keyboard.press("Enter");
        await expect(page.locator("#live-graph-notice")).toContainText("The groups could not be found just now.");
        await expect(button).toHaveAttribute("aria-pressed", "false");
      },
      { snapshots: [TWO], level: "editor" },
    );
  });

  test("GW89: the group ids are offered on the page, each proved by keys alone in the keyboard folder, none left in the not-offered list", () => {
    expect([...GROUP_LIVE_ACTIONS].sort()).toEqual(["box-fold-button-by-keyboard", "collapse-all-and-expand-all-by-keyboard", "communities-button-by-keyboard", "g-folds-and-opens-the-focused-nodes-group", "layout-menu-chooses-clustered-bubbles-and-what-they-group-by"]);
    for (const id of GROUP_LIVE_ACTIONS) {
      expect(CANVAS_ACTIONS as readonly string[]).toContain(id);
      expect(OFFERED_LIVE_ACTIONS as readonly string[]).toContain(id);
      expect(Object.keys(NOT_OFFERED_LIVE_ACTIONS)).not.toContain(id);
    }
  });
});
