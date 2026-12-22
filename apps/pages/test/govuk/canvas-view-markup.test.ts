/**
 * The pages name their canvas for the person's saved view (0.7.6 hand-off 013 item 2, D-190): the server draws the dataset map's and the
 * pipeline canvas's figure with the canvas's layouts name and its dataset (`data-view-canvas`, `data-view-dataset`), for `svg-zoom.ts` to
 * read; without them the client keeps nothing and the canvas opens at its default, so nothing else would fail.
 *
 * Which test fails if it is broken (rule 12):
 *  - the dataset map's figure without `dataset-map` and its dataset                      -> CVM1
 *  - the pipeline canvas without `pipeline:<id>` of its own pipeline and its dataset     -> CVM2
 */
import { afterEach, describe, expect, it } from "vitest";

import { reader } from "../support/datasetMapFixture.js";
import { PIPELINE_ID, editor, editorConduit } from "../support/pipelineEditorConduit.js";
import { DATASET, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

describe("the figures say which canvas they are, for the saved view", () => {
  it("CVM1: the dataset map is `dataset-map` of its dataset", async () => {
    const w = await world(reader() as Person, [], { tree: "govuk" });
    open.push(w);
    const html = (await w.get(`/studio/dataset-map?dataset=${DATASET}`)).text;
    const figure = /<figure class="dataset-map-drawing"[^>]*>/.exec(html)?.[0] ?? "";
    expect(figure).toContain('data-view-canvas="dataset-map"');
    expect(figure).toContain(`data-view-dataset="${DATASET}"`);
  });

  it("CVM2: the pipeline canvas is `pipeline:<id>` of its own pipeline, and its dataset", async () => {
    const w = await world(editor(), [], { tree: "govuk", conduit: editorConduit });
    open.push(w);
    const html = (await w.get(`/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}`)).text;
    const figure = /<figure class="pipeline-canvas"[^>]*>/.exec(html)?.[0] ?? "";
    expect(figure).toContain(`data-view-canvas="pipeline:${PIPELINE_ID}"`);
    expect(figure).toContain(`data-view-dataset="${DATASET}"`);
  });
});
