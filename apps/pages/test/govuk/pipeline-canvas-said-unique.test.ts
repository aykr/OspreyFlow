// dfl 028 (trial 99): the canvas's list of lines repeated "Endpoint feeds Loads into …" because the draft had two end boxes of the same
// name. Each box's name is now its own: a name two boxes share is numbered, so the list never says one line twice and each line names
// the boxes it joins.
import { describe, expect, it } from "vitest";

import { canvasOf } from "../../server/views/pipelineCanvasWords.js";

const n = (id: string, kind: string, label: string) => ({ id, kind, label, config: {} });

function drawn(loads: number) {
  const nodes = [n("domain", "domain_model", "Domain model"), n("visits", "source", "visits.csv"), n("map", "map", "Map")];
  const edges = [{ source: "visits", target: "map" }];
  for (let i = 1; i <= loads; i++) {
    nodes.push(n(`load${i}`, "load", "Load"));
    edges.push({ source: "map", target: `load${i}` });
  }
  const body = {
    pipeline: { nodes, edges },
    row_template: { entities: [{ ref: "e", type: "Endpoint", on_match: "create" }, { ref: "p", type: "Person", on_match: "create" }], edges: [] },
  };
  const view = canvasOf(body, { here: "/studio/pipelines", datasetName: "Wing visits", chosen: null });
  if (view === null || view === "tooLarge") throw new Error("no drawing");
  return view;
}

describe("dfl 028: the list of lines", () => {
  it("never says one line twice, with two end boxes of the same dataset", () => {
    const view = drawn(2);
    expect(view.said.length).toBeGreaterThan(0);
    expect(new Set(view.said).size).toBe(view.said.length);
    const ends = view.boxes.filter((b) => b.key.startsWith("end:")).map((b) => b.title);
    expect(ends).toEqual(["Load: Loads Endpoint, Person into Wing visits (1)", "Load: Loads Endpoint, Person into Wing visits (2)"]);
    expect(view.said).toContain("Endpoint (e) feeds Loads Endpoint, Person into Wing visits (1).");
    expect(view.said).toContain("Endpoint (e) feeds Loads Endpoint, Person into Wing visits (2).");
  });

  it("leaves a name one box has as it is", () => {
    const view = drawn(1);
    expect(view.boxes.filter((b) => b.key.startsWith("end:")).map((b) => b.title)).toEqual(["Load: Loads Endpoint, Person into Wing visits"]);
    expect(view.said).toContain("Endpoint (e) feeds Loads Endpoint, Person into Wing visits.");
  });
});
