/**
 * Hand-off 025 (runner adv7): no Load data page repeats its h1 as an h2 (p62 Deploy, p59 Dataset map), and none stacks a large h2 straight under its h1
 * (p57 Review submitted data). Which test fails if violated: TT1 (every page, rendered) and TT2 (the check itself, red on a planted page).
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { DATASET, person, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { doubledTitles } from "../support/titles.js";

const PAGES = ["/studio", "/studio/model", "/studio/sources", "/studio/connect", "/studio/pipelines", "/studio/dataset-map", "/studio/load-rules", "/studio/publish", "/studio/runs", "/studio/screening-lists", "/studio/review-submitted", "/studio/releases", "/studio/verify"];

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

describe("Load data's titles", () => {
  it("TT2: the check is red on planted pages of the shape the templates draw", () => {
    expect(doubledTitles("<main><h1>Deploy</h1><h2 class='govuk-heading-m'>Deploy</h2></main>")).toHaveLength(1);
    expect(doubledTitles("<main><h1>Deploy</h1><h2 class='govuk-heading-m'>Deploy <span class='govuk-caption-m'>Gate log</span></h2></main>")).toHaveLength(1);
    expect(doubledTitles("<main><h1>Review submitted data</h1><h2 class='govuk-heading-l'>Waiting to be merged</h2></main>")).toHaveLength(1);
    expect(doubledTitles("<main><h1>Deploy</h1><h2 class='govuk-heading-m'>Steps</h2></main>")).toEqual([]);
  });

  for (const path of PAGES) {
    it("TT1 " + path + ": the h1 is not repeated as an h2, and no h2 is drawn at the h1's size", async () => {
      const w = await world(person(), [], { tree: "govuk" });
      open.push(w);
      const res = await w.get(path + "?dataset=" + DATASET);
      expect(res.status).toBeLessThan(500);
      expect(doubledTitles(res.text)).toEqual([]);
    });
  }
});
