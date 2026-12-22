/**
 * The dataset map's Detail panel to draft v9.1 (hand-off 088 item 4; `datasetmap-v91.html`, its script's `pick`): the selected item's detail
 * ends "Clear", which takes the person back to v9.1's empty Detail ("Select a source, a pipeline, a type or a run-order row to see it here.").
 * v9.1 draws no Hide and no "Mapped so far" (they were v9's): neither is on the page. The column's width is DM73's and V91-K4's.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the chosen item's detail closed by any word but v9.1's "Clear", or Clear not a plain link back to the map with nothing chosen   -> MD1
 *  - Clear's page not v9.1's empty Detail, or v9's Hide or "Mapped so far" drawn                                                       -> MD2
 */
import { afterEach, describe, expect, it } from "vitest";

import { SUPPLIER_ORDERS, reader } from "../support/datasetMapFixture.js";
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
const panelOf = (html: string): string => /<aside class="dataset-map-panel(?: [^"]*)?"[\s\S]*?<\/aside>/.exec(html)?.[0] ?? "";

describe("the dataset map's Detail panel to draft v9.1 (hand-off 088 item 4)", () => {
  it("MD1: the chosen item's detail ends with v9.1's \"Clear\", a plain link back to the map with nothing chosen; no \"Close\"", async () => {
    const w = await make(reader({ pipelines: [SUPPLIER_ORDERS] }));
    const panel = panelOf((await w.get(`${PATH}&chosen=pipeline:r-supplier-orders`)).text);
    expect(textOf(panel)).toContain("Supplier orders");
    const clear = [...panel.matchAll(/<a class="govuk-link" href="([^"]*)">([^<]*)<\/a>/g)].filter((m) => m[2] === "Clear");
    expect(clear, "one Clear link").toHaveLength(1);
    const href = (clear[0]?.[1] ?? "").replace(/&amp;/g, "&");
    expect(href).toContain(`dataset=${DATASET}`);
    expect(href).not.toContain("chosen=");
    expect(panel).not.toMatch(/>\s*Close\s*</);
  });

  it("MD2: Clear's page is v9.1's empty Detail, its heading and sentence; v9's Hide and \"Mapped so far\" are not drawn", async () => {
    const w = await make(reader({ pipelines: [SUPPLIER_ORDERS] }));
    const chosen = panelOf((await w.get(`${PATH}&chosen=pipeline:r-supplier-orders`)).text);
    const href = (/<a class="govuk-link" href="([^"]*)">Clear<\/a>/.exec(chosen)?.[1] ?? "").replace(/&amp;/g, "&");
    expect(href).not.toBe("");
    const html = (await w.get(href)).text;
    const panel = panelOf(html);
    expect(textOf(panel)).toBe("Detail Select a source, a pipeline, a type or a run-order row to see it here. Its links on the map light up and the rest fade.");
    expect(textOf(html)).not.toContain("Mapped so far");
    expect(panel).not.toMatch(/>\s*Hide\s*</);
  });
});
