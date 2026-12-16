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
const soFarOf = (html: string): [string, string][] =>
  [...panelOf(html).matchAll(/<dt class="govuk-summary-list__key">([\s\S]*?)<\/dt>\s*<dd class="govuk-summary-list__value">([\s\S]*?)<\/dd>/g)].map((m) => [textOf(m[1] as string), textOf(m[2] as string)]);

describe("the Dataset map leads with the map and its Detail panel (dfl 001, p59)", () => {
  it("MF1: the section is The dataset map, and the map and its panel come before the folded filter", async () => {
    const html = (await (await make(reader())).get(PATH)).text;
    expect(html).toMatch(/<h2 class="govuk-heading-m" id="dataset-map-drawn-heading">The dataset map<\/h2>/);
    const figure = html.indexOf('<figure class="dataset-map-drawing"');
    const panel = html.indexOf('<aside class="dataset-map-panel');
    const filter = html.indexOf('<details class="app-filters" id="dataset-map-filters"');
    expect(figure).toBeGreaterThan(-1);
    expect(panel).toBeGreaterThan(figure);
    expect(filter, "the filter folds after the map and its panel").toBeGreaterThan(panel);
  });

  it("MF2: with nothing chosen, the panel is Detail, its sentence, and Mapped so far, agreeing with the map's own count", async () => {
    const html = (await (await make(reader())).get(PATH)).text;
    const panel = panelOf(html);
    expect(panel).toMatch(/<h3 class="govuk-heading-s"[^>]*>Detail<\/h3>/);
    expect(textOf(panel)).toContain("Select a source, a pipeline or a type to see it here.");
    expect(panel).toMatch(/<h4 class="govuk-heading-s">Mapped so far<\/h4>/);
    const counted = /(\d+) of (\d+) types in the domain model are mapped\./.exec(textOf(html));
    expect(counted, "the map's own count").not.toBeNull();
    expect(soFarOf(html)).toEqual([
      ["Types in the domain model", `${counted?.[1]} of ${counted?.[2]}`],
      ["Sources feeding a pipeline", "3 of 3"],
      ["Pipelines", "2"],
    ]);
  });

  it("MF3: a pipeline the Conduit keeps from the person, and the source only it reads, are not counted", async () => {
    const html = (await (await make(reader())).get(PATH)).text;
    expect(html).not.toContain("Hidden returns");
    expect(html).not.toContain("returns.csv");
    const rows = Object.fromEntries(soFarOf(html));
    expect(rows["Pipelines"]).toBe("2");
    expect(rows["Sources feeding a pipeline"]).toBe("3 of 3");
  });
});
