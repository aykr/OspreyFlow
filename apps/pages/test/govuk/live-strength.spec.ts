// The live graph page's connection strength read again as the working set changes, with scripts on (0.7.6 item 8.9; tracker p37; the
// owner's ruling D-151 of 18 December 2026: "connection strength re-reads as the working set changes, on the scripted pages, through the
// existing change stream; the scripts-off page updates on reload. No new control, prompt or wait."). The page runs against the real proxy
// and a fixture stream (`liveGraphServer.ts`) whose deltas the test pushes; the strength route is answered in the browser, as
// `keyboard/live-graph.spec.ts` LM4 answers it, from figures the test changes. Nothing is pressed after the first sort: the stream alone
// brings the figures up to date. The module's own timing and coalescing cases are `live-strength-reread.test.ts`'s.
import { expect, test } from "@playwright/test";
import type { Locator, Page, Route } from "@playwright/test";

import { LIVE_ACTION_WORDS } from "../../modules/graph/liveActions.js";
import { buildScratchAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, edgeOf, nodeOf, openLive, withLive } from "./liveGraphServer.js";
import type { LiveServer } from "./liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** Five items on a line and one on its own (as `keyboard/live-graph.spec.ts`'s world). */
const LINE = {
  seq: 1,
  op: "snapshot",
  withheld: false,
  nodes: [
    nodeOf("a", "Person", { family_name: "Hale", given_names: "Rowan" }),
    nodeOf("b", "Vessel", { name: "Morning Star" }),
    nodeOf("c", "Location", { name: "North quay" }),
    nodeOf("d", "Vehicle", { name: "White van" }),
    nodeOf("e", "Organisation", { name: "Night crew" }),
    nodeOf("f", "Person", { name: "Lone caller" }),
  ],
  edges: [
    { ...edgeOf("ab", "a", "b"), type: "OWNS" },
    { ...edgeOf("bc", "b", "c"), type: "MOORED_AT" },
    { ...edgeOf("dc", "d", "c"), type: "SEEN_AT" },
    { ...edgeOf("de", "d", "e"), type: "USED_BY" },
  ],
};

/** The strength route as the browser asks it: the figures the test holds now, for the links asked about; or a failure. */
interface Strengths {
  now: Record<string, number>;
  fail: boolean;
  asked: string[][];
}
async function answerStrength(page: Page, strengths: Strengths): Promise<void> {
  // A regular expression, not a glob: a glob's slash then star reads as a comment's opening to the coverage scan (`apps/registryScan.ts`).
  await page.route(/\/v1\/investigations\/[^/]+\/connection-strength$/, async (route: Route) => {
    const ids = (route.request().postDataJSON() as { edge_ids: string[] }).edge_ids;
    strengths.asked.push([...ids].sort());
    if (strengths.fail) return route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ detail: "The Conduit could not be reached." }) });
    const links = ids.filter((id) => strengths.now[id] !== undefined).map((id) => ({ edge_id: id, edge_type: "KNOWS", base_weight: 1, strength: strengths.now[id] }));
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ links, legend: {} }) });
  });
}

const run = (body: (page: Page, server: LiveServer, strengths: Strengths) => Promise<void>) => async ({ page }: { page: Page }) =>
  withLive(assets, async (server) => {
    const strengths: Strengths = { now: { ab: 0.3, bc: 0.8, dc: 0.5, de: 0.2 }, fail: false, asked: [] };
    await answerStrength(page, strengths);
    await body(page, server, strengths);
  }, { snapshots: [LINE] });

const sortStatus = (page: Page): Locator => page.locator("#live-matrix-sort-status");
const sortButton = (page: Page): Locator => page.getByRole("button", { name: "Sort links by connection strength" });

/** The strength column as drawn, by each link's ends ("From>To"). */
async function strengthShown(page: Page): Promise<Record<string, string>> {
  const rows = await page.locator("#live-matrix-links-grid tbody tr").evaluateAll((trs) =>
    trs.map((tr) => {
      const cells = [...tr.querySelectorAll("td")].map((td) => td.textContent ?? "");
      return [`${cells[0]}>${cells[1]}`, cells.at(-1) ?? ""];
    }),
  );
  return Object.fromEntries(rows);
}

/** Opens the live graph and sorts its links by strength once, by keyboard, as LM4 does. */
async function sorted(page: Page, server: LiveServer): Promise<void> {
  await openLive(page, server.base);
  await expect(page.locator(READY)).toHaveCount(1);
  await sortButton(page).focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => strengthShown(page)).toEqual({ "Hale, Rowan>Morning Star": "0.3", "Morning Star>North quay": "0.8", "White van>North quay": "0.5", "White van>Night crew": "0.2" });
}

/** The page's controls outside the Matrix's rows (a new item brings its own row's), to show none is added for the re-read. */
const controls = (page: Page): Promise<string[]> =>
  page.locator("button:visible, a:visible, input:visible, select:visible, summary:visible").evaluateAll((all) =>
    all.filter((el) => !el.closest("#live-matrix-entities-grid, #live-matrix-links-grid")).map((el) => `${el.tagName}:${el.getAttribute("data-action") ?? ""}:${(el.textContent ?? "").trim().slice(0, 40)}`));

test.describe("connection strength read again as the working set changes (item 8.9; D-151)", () => {
  test("LS1: a link arrives by the stream and its strength, and the others' now, are shown with no reload and nothing pressed", run(async (page, server, strengths) => {
    await sorted(page, server);
    const navigations: string[] = [];
    page.on("framenavigated", (frame) => navigations.push(frame.url()));
    const before = await controls(page);
    strengths.now = { ab: 0.3, bc: 0.4, dc: 0.5, de: 0.2, fg: 0.9 };
    // A link of a type already in view, so the legend's own rows stay as they were.
    server.push({ op: "add", nodes: [nodeOf("g", "Person", { name: "Item g" })], edges: [{ ...edgeOf("fg", "f", "g"), type: "OWNS" }] });
    await expect.poll(() => strengthShown(page)).toEqual({ "Hale, Rowan>Morning Star": "0.3", "Morning Star>North quay": "0.4", "White van>North quay": "0.5", "White van>Night crew": "0.2", "Lone caller>Item g": "0.9" });
    expect(strengths.asked.at(-1)).toEqual(["ab", "bc", "dc", "de", "fg"]);
    // Still sorted by strength, most first; nothing said, no reload, and no control added for it.
    await expect(page.locator("#live-matrix-links-grid tbody tr td:last-child")).toHaveText(["0.9", "0.5", "0.4", "0.3", "0.2"]);
    await expect(sortStatus(page)).toHaveText("");
    expect(navigations).toEqual([]);
    expect(await controls(page)).toEqual(before);
  }));

  test("LS2: a burst of deltas makes one read, never one for each", run(async (page, server, strengths) => {
    await sorted(page, server);
    expect(strengths.asked).toHaveLength(1);
    for (let i = 0; i < 12; i += 1) {
      strengths.now[`late-e${i}`] = 0.1;
      server.push({ op: "add", nodes: [nodeOf(`late${i}`)], edges: [edgeOf(`late-e${i}`, "f", `late${i}`)] });
    }
    await expect.poll(() => strengths.asked.length).toBe(2);
    // Settled: no read after the one.
    await page.waitForTimeout(1_500);
    expect(strengths.asked).toHaveLength(2);
    expect(strengths.asked[1]).toHaveLength(16);
  }));

  test("LS3: a link taken away and one added in the same burst: the read names the links held now, and the new one has its figure", run(async (page, server, strengths) => {
    await sorted(page, server);
    strengths.now = { ab: 0.3, bc: 0.8, dc: 0.5, de: 0.2, fa: 0.6 };
    server.push({ op: "add", nodes: [], edges: [{ ...edgeOf("fa", "f", "a"), type: "CALLED" }] });
    server.push({ op: "remove", node_ids: [], edge_ids: ["bc"] });
    await expect.poll(() => strengths.asked.length).toBe(2);
    expect(strengths.asked[1]).toEqual(["ab", "dc", "de", "fa"]);
    await expect.poll(() => strengthShown(page)).toEqual({ "Hale, Rowan>Morning Star": "0.3", "White van>North quay": "0.5", "White van>Night crew": "0.2", "Lone caller>Hale, Rowan": "0.6" });
  }));

  test("LS4: a read that fails keeps the last figures, says the sort's own words, and the page goes on working", run(async (page, server, strengths) => {
    await sorted(page, server);
    strengths.fail = true;
    server.push({ op: "add", nodes: [nodeOf("g", "Person", { name: "Item g" })], edges: [{ ...edgeOf("fg", "f", "g"), type: "CALLED" }] });
    await expect(sortStatus(page)).toHaveText(LIVE_ACTION_WORDS.sortFailed);
    expect(await strengthShown(page)).toEqual({ "Hale, Rowan>Morning Star": "0.3", "Morning Star>North quay": "0.8", "White van>North quay": "0.5", "White van>Night crew": "0.2", "Lone caller>Item g": LIVE_ACTION_WORDS.noFigure });
    // The sort's own button asks again, and the words go once a read is had.
    strengths.fail = false;
    strengths.now = { ab: 0.3, bc: 0.8, dc: 0.5, de: 0.2, fg: 0.7 };
    await sortButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(sortStatus(page)).toHaveText("");
    await expect.poll(() => strengthShown(page)).toMatchObject({ "Lone caller>Item g": "0.7" });
  }));

  test("LS5: nothing is read again while the links are not sorted by strength", run(async (page, server, strengths) => {
    await openLive(page, server.base);
    await expect(page.locator(READY)).toHaveCount(1);
    server.push({ op: "add", nodes: [nodeOf("g")], edges: [edgeOf("fg", "f", "g")] });
    await expect(page.locator("#live-matrix-links-grid tbody tr")).toHaveCount(5);
    await page.waitForTimeout(1_000);
    expect(strengths.asked).toEqual([]);
  }));
});
