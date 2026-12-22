/**
 * Hand-off dfl 001 (p59; the frozen prototype's Dataset map, `s:mappings:3`): the three columns and the Detail panel come first, under
 * "The dataset map"; the filter folds after them; with nothing chosen the panel says what to do and "Mapped so far": the domain model's
 * types mapped, the sources feeding a pipeline and the pipelines, each of what this person may see (rule 3: nothing hidden is counted).
 * Which test fails if it is broken (rule 12):
 *  - the filter drawn before the map again, or the section not "The dataset map"                                   -> MF1
 *  - the panel's heading, its sentence or a "Mapped so far" row lost, or a figure that disagrees with the map's own -> MF2
 *  - a pipeline the Conduit keeps from the person counted, or its source                                          -> MF3
 */
import { afterEach, describe, expect, it } from "vitest";

import { reader } from "../support/datasetMapFixture.js";
import { DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";

const open: World[] = [];
async function make(me: Person): Promise<World> {
  const w = await world(me, [], { tree: "govuk" });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PATH = `/studio/dataset-map?dataset=${DATASET}`;
const panelOf = (html: string): string => /<aside class="dataset-map-panel dataset-map-panel--hint"[\s\S]*?<\/aside>/.exec(html)?.[0] ?? "";
const headsOf = (html: string): string[] => [...html.matchAll(/<p class="dataset-map-col__head">([\s\S]*?)<\/p>/g)].map((m) => textOf(m[1] as string));

// Draft v9.1 (hand-off 080; the owner's D-263) replaces v9's map: the section keeps its name ("The dataset map", now for a screen reader:
// v9.1 draws no heading over the map), the Detail panel is on the right beside the run order, says v9.1's sentence and no longer holds
// "Mapped so far"; the counts are v9.1's, in the sentence over the map and at the head of each column, each of what this person may see.
describe("the Dataset map leads with the map and its Detail panel (dfl 001, p59; draft v9.1, hand-off 080)", () => {
  it("MF1: the section is The dataset map, and the map and its panel come before the folded filter", async () => {
    const html = (await (await make(reader())).get(PATH)).text;
    expect(html).toMatch(/<h2 class="govuk-visually-hidden" id="dataset-map-drawn-heading">The dataset map<\/h2>/);
    const figure = html.indexOf('<figure class="dataset-map-drawing"');
    const panel = html.indexOf('<aside class="dataset-map-panel');
    const filter = html.indexOf('<details class="app-filters" id="dataset-map-filters"');
    expect(figure).toBeGreaterThan(-1);
    expect(panel).toBeGreaterThan(figure);
    expect(filter, "the filter folds after the map and its panel").toBeGreaterThan(panel);
  });

  it("MF2: with nothing chosen, the panel is Detail and v9.1's sentence; the map's own count is in the sentence over it", async () => {
    const html = (await (await make(reader())).get(PATH)).text;
    const panel = panelOf(html);
    expect(panel).toMatch(/<h3 class="govuk-heading-s"[^>]*>Detail<\/h3>/);
    expect(textOf(panel)).toBe("Detail Select a source, a pipeline, a type or a run-order row to see it here. Its links on the map light up and the rest fade.");
    expect(panel).not.toContain("Mapped so far");
    expect(textOf(html)).toMatch(/\b\d+ of \d+ types are mapped\. \d+ not mapped yet\b/);
  });

  it("MF3: a pipeline the Conduit keeps from the person, and the source only it reads, are not counted", async () => {
    const html = (await (await make(reader())).get(PATH)).text;
    expect(html).not.toContain("Hidden returns");
    expect(html).not.toContain("returns.csv");
    expect(headsOf(html).slice(0, 2)).toEqual(["Sources 3", "Pipelines, in run order 2"]);
    expect(textOf(html)).toMatch(/Stage 1\s+— runs first — 2 pipelines/);
  });
});
