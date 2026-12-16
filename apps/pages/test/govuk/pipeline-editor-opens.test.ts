/**
 * Hand-off izi 052 (p49 to p52; the prototype's Pipeline editor, `s:mappings:4`): the editor opens on a pipeline's steps, as the prototype's does
 * ("Pipeline: <name>", the canvas, Back to the dataset map), not on a table of pipelines to choose from; and a pipeline's page does not say
 * that "this page only shows pipelines" while it edits them. Which test fails if it is broken (rule 12): the bare address showing the table
 * -> LDA1; the table lost (it is still the way to another pipeline) -> LDA2; the stale sentence back -> LDA3; a dataset with no pipeline
 * redirected nowhere or into a refusal -> LDA4.
 */
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const PIPELINES = [
  { recipe_id: "r1", version: 3, status: "published", label: "Establishment plan (estates)", dataset_id: DATASET },
  { recipe_id: "r2", version: 1, status: "draft", label: "Visits logged", dataset_id: DATASET },
  { recipe_id: "r-other", version: 1, status: "draft", label: "Another dataset's pipeline", dataset_id: "second-ds" },
];

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});
async function make(pipelines: typeof PIPELINES): Promise<World> {
  const w = await world(person({ pipelines, rights: ALL_RIGHTS }), [], { tree: "govuk" });
  open.push(w);
  return w;
}

describe("the Pipeline editor opens on a pipeline", () => {
  it("LDA1: the bare address of a dataset with pipelines goes to its first draft, by name, in the editor; never another dataset's", async () => {
    // dfl 009 (trial 92): the first pipeline the person can edit, before a deployed one first by name; with no draft, the first pipeline.
    const w = await make(PIPELINES);
    const res = await w.get(`/studio/pipelines?dataset=${DATASET}`).redirects(0);
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(`/studio/pipelines?dataset=${DATASET}&pipeline=r2&view=edit&mode=expert&from=menu`);
    const page = await w.get(res.headers["location"] as string);
    expect(page.status).toBe(200);
    expect(textOf(page.text)).toContain("Visits logged");
    const none = await make(PIPELINES.filter((p) => p.status !== "draft" || p.dataset_id !== DATASET));
    expect((await none.get(`/studio/pipelines?dataset=${DATASET}`).redirects(0)).headers["location"]).toBe(`/studio/pipelines?dataset=${DATASET}&pipeline=r1`);
  });

  it("LDA2: the table of pipelines is still there, by name, as the pipeline's own 'All pipelines' link", async () => {
    const w = await make(PIPELINES);
    const one = await w.get(`/studio/pipelines?dataset=${DATASET}&pipeline=r1`);
    const link = /<a[^>]*href="([^"]*view=list[^"]*)"[^>]*>All pipelines of this dataset<\/a>/.exec(one.text);
    expect(link, "the way back to the list says so in its address").not.toBeNull();
    const list = await w.get((link?.[1] ?? "").replace(/&amp;/g, "&"));
    expect(list.status).toBe(200);
    const text = textOf(list.text);
    expect(text).toContain("Choose a pipeline to see its steps.");
    expect(text).toContain("Visits logged");
    expect(text).not.toContain("Another dataset");
  });

  it("LDA3: a pipeline's page, the list and the empty page do not say the page only shows pipelines or that changing one comes later", async () => {
    const w = await make(PIPELINES);
    for (const path of [`/studio/pipelines?dataset=${DATASET}&pipeline=r1`, `/studio/pipelines?dataset=${DATASET}&view=list`]) {
      const text = textOf((await w.get(path)).text);
      expect(text, path).not.toContain("only shows pipelines");
      expect(text, path).not.toContain("comes with Load data's pages");
    }
    const none = await make([]);
    // The leaf with no pipeline says the prototype's sentence (dfl 006, item 3); the table's own page keeps its own words.
    const text = textOf((await none.get(`/studio/pipelines?dataset=${DATASET}`)).text);
    expect(text).toContain("No pipeline is open. Go to the dataset map and choose Add a pipeline, or select a pipeline and open it.");
    expect(text).not.toContain("only shows pipelines");
    const table = textOf((await none.get(`/studio/pipelines?dataset=${DATASET}&view=list`)).text);
    expect(table).toContain("No pipeline loads this dataset yet.");
    expect(table).not.toContain("only shows pipelines");
  });

  it("LDA4: a dataset with no pipeline is the page that says so, not a redirect", async () => {
    const w = await make([]);
    const res = await w.get(`/studio/pipelines?dataset=${DATASET}`).redirects(0);
    expect(res.status).toBe(200);
  });
});
