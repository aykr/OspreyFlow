// Hand-off 057 (the owner's comment on p46: "Register button is missing for this version", at 1024): Data sources' table is v9's five
// columns (Source with its file under the name, Columns, Marking, Refresh, State), and at 1024 and 1440 every row's Register is inside
// the window, with no sideways page scroll, and reached by Tab.
//
// Which test fails if it is broken (rule 12): a sixth column, or a Register past the window's right edge or the page scrolling sideways at
// either width -> SR57a; a Register not reached by the keyboard -> SR57b.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { DATASET } from "../support/studioWorld.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { openStudio, withStudio } from "./studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** Three files in the dataset's folder that no source reads, each drawn as a row with its own Register. */
const FILES = ["calls_2026_q1_harbour_extract.csv", "visits_wing_c_custody_log.csv", "subscribers_long_name_example.csv"].map((name) => ({
  name,
  source_location: `ingest/${name}`,
  size_bytes: 2048,
  modified_at: 1_764_000_000,
  uploaded: false,
  dataset_id: DATASET,
}));

async function registers(page: Page): Promise<{ right: number; inside: boolean }[]> {
  return page.locator("table.govuk-table tbody a.govuk-button").evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { right: Math.round(r.right), inside: r.left >= 0 && r.right <= document.documentElement.clientWidth };
    }),
  );
}

for (const width of [1024, 1440]) {
  test(`SR57a: Data sources is v9's five columns, and every Register is inside the window at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(assets, async (base, conduit) => {
      conduit.planted.set(`/v1/datasets/${DATASET}/source-files`, { status: 200, body: { root: "/var/lib/osprey/ingest", files: FILES } });
      await openStudio(page, base, `/studio/sources?dataset=${DATASET}`);
      await expect(page.locator("h1")).toHaveText("Data sources");
      expect(await page.locator("table.govuk-table thead th").allInnerTexts()).toEqual(["Source", "Columns", "Marking", "Refresh", "State"]);
      const found = await registers(page);
      expect(found.length).toBe(FILES.length);
      for (const r of found) expect(r.inside, `a Register ends at ${r.right}px, past the ${width}px window`).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    });
  });
}

test("SR57b: at 1024 each row's Register is reached by Tab", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await withStudio(assets, async (base, conduit) => {
    conduit.planted.set(`/v1/datasets/${DATASET}/source-files`, { status: 200, body: { root: "/var/lib/osprey/ingest", files: FILES } });
    await openStudio(page, base, `/studio/sources?dataset=${DATASET}`);
    const reached = new Set<string>();
    for (let i = 0; i < 120 && reached.size < FILES.length; i += 1) {
      await page.keyboard.press("Tab");
      const said = await page.evaluate(() => {
        const el = document.activeElement;
        return el instanceof HTMLAnchorElement && el.classList.contains("govuk-button") && el.closest("table") ? (el.textContent ?? "").replace(/\s+/g, " ").trim() : "";
      });
      if (said.startsWith("Register")) reached.add(said);
    }
    expect([...reached].sort()).toEqual(FILES.map((f) => `Register ${f.name}`).sort());
  });
});
