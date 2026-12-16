/**
 * Releases as a list page, and Publish and export beside it (sol2 001; the frozen prototype's `R.releases`, `R.publish`; FUNCTIONS rows
 * `studio-releases`, `studio-publish-export`). No route lists past releases, so Releases says so in words, draws no invented row, offers
 * no export or import (they are on Publish and export), and asks the Conduit nothing beyond the frame's reads (rules 2, 3 and 4).
 */
import { afterEach, describe, expect, it } from "vitest";

import { DATASET, caseRow, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { loadDataNav } from "../../server/views/loadDataNav.js";

const open: World[] = [];
async function make(...args: Parameters<typeof world>): Promise<World> {
  const w = await world(args[0], args[1], { tree: "govuk", ...(args[2] ?? {}) });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

describe("Releases and Publish and export (sol2 001)", () => {
  it("RL1: Releases says no list is kept, draws no row, no export and no import, and links to Publish and export on the same dataset", async () => {
    const w = await make();
    const res = await w.get(`/studio/releases?dataset=${DATASET}`);
    expect(res.status).toBe(200);
    const text = textOf(res.text);
    expect(text).toContain("list of the releases made from this dataset is not kept yet");
    expect(text).toContain("Promoting a release to live is not offered yet.");
    expect(res.text).not.toContain('name="export"');
    expect(res.text).not.toContain("<table");
    expect(res.text).toContain(`href="/studio/publish-export?dataset=${DATASET}">Publish and export</a>`);
  });

  it("RL2: Releases asks the Conduit for no release, export or import (nothing to list), as the person", async () => {
    const w = await make();
    await w.get(`/studio/releases?dataset=${DATASET}`);
    const asked = [...new Set(w.conduit.calls.map((c) => c.path))].filter((p) => p.includes("release"));
    expect(asked).toEqual([]);
  });

  it("RL3: a unit with no dataset says so on Releases and links nowhere", async () => {
    const bare = await make(person({ cases: [caseRow({ datasets: [], dataset_ids: [] })] }));
    const res = await bare.get("/studio/releases");
    expect(textOf(res.text)).toContain("Your unit has no dataset to load data into yet.");
    expect(res.text).not.toContain("/studio/publish-export");
  });

  it("RL4: Publish and export is the export and import page, and the menu marks it as the open leaf", async () => {
    const w = await make();
    const res = await w.get(`/studio/publish-export?dataset=${DATASET}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('aria-current="page">Publish and export</strong>');
    expect(res.text).toContain('id="release-export-title"');
    expect(res.text).toContain('action="/studio/publish-export"');
  });

  it("RL5: Held rows is not a leaf of the menu, and its page still opens Runs and schedules (a hidden leaf)", () => {
    const paths = new Map([["studio-runs", "/studio/runs"], ["studio-runs-held", "/studio/runs/held"], ["studio-publish", "/studio/publish"], ["studio-releases", "/studio/releases"], ["studio-publish-export", "/studio/publish-export"]]);
    const nav = loadDataNav(paths, "d1", "/studio/runs/held");
    const group = nav.side.groups.find((g) => g.heading.endsWith(" Runs and schedules")); // izi 060: the headings are numbered ("5 Runs and schedules")
    expect(nav.steps.filter((s) => s.current).map((s) => s.label)).toEqual(["Runs and schedules"]);
    expect(group?.items.map((i) => i.text)).toEqual(["Runs", "One run, and undoing it", "Run now and schedules", "Releases", "Publish and export"]);
  });
});
