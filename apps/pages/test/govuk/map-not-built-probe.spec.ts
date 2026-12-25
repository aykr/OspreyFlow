// C-3360 item 5 (the 11 December re-capture) named the Map page's one failed request with the basemap not built: the module's own
// preflight, the range read of `/v1/map/local-source/<provider>`, answered 404, which the browser logs as a console error whatever the
// page does with it (DEMO-1's seven map reds). The adviser's 066 (24 December): **the page does not ask for what it already knows is not
// there.** `/v1/map/providers` says whether a local source is built (`public_view`'s `built`), the page's server hands that on, and the
// module says "not built" in the same words without the read. A basemap built still loads; one that goes missing after the page was
// drawn still meets the preflight's 404 and says so (MN4).
import { expect, test } from "@playwright/test";

import { CASE_MAP_WORDS } from "../../server/views/caseMapWords.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { openMap, withCaseMap } from "./caseMapServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test("MN3 (066): with the basemap not built, the Map page asks for nothing at the local source and logs nothing, and says it is not built", async ({ page }) => {
  const failed: string[] = [];
  const logged: string[] = [];
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  page.on("response", (response) => {
    if (response.status() >= 400) failed.push(`${response.status()} ${new URL(response.url()).pathname} range=${response.request().headers()["range"] ?? "none"}`);
  });
  page.on("console", (message) => {
    if (message.type() === "error") logged.push(message.text());
  });
  await withCaseMap(
    assets,
    async ({ base }) => {
      await openMap(page, base);
      await page.locator("#map[data-map-state='not-built']").waitFor({ state: "attached" });
      // What a person reads does not change (066): the same words, said as before.
      await expect(page.locator("#case-map-status")).toHaveText(CASE_MAP_WORDS.basemapNotBuilt);
      await expect(page.locator("#case-map-status")).toHaveAttribute("role", "alert");
    },
    { providers: [{ id: "synthetic-local", archive: undefined }] },
  );
  expect(failed).toEqual([]);
  expect(logged).toEqual([]);
  expect(asked.filter((path) => path.startsWith("/v1/map/local-source/"))).toEqual([]);
});

test("MN4 (066): a basemap the providers' answer called built, gone by the time the page reads it, is still said not built in words", async ({ page }) => {
  await withCaseMap(
    assets,
    async ({ base }) => {
      await openMap(page, base);
      await page.locator("#map[data-map-state='not-built']").waitFor({ state: "attached" });
      await expect(page.locator("#case-map-status")).toHaveText(CASE_MAP_WORDS.basemapNotBuilt);
    },
    { providers: [{ id: "synthetic-local", archive: undefined, saysBuilt: true }] },
  );
});
