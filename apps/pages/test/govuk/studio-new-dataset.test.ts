/**
 * Load data › New dataset (adviser hand-off 061, U-01): the page for `POST /v1/datasets`, offered to a holder of `edit_pipelines`
 * alone (D-225, D-229), its refusals in the Conduit's own words. The fake (`fakeConduit.ts`) refuses as `create_dataset_route` does, in
 * its order (rule 15).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - New dataset drawn, or its form, for a person known not to hold edit_pipelines; or a forged post not the Conduit's to refuse -> ND2
 *  - a field beyond the name (and the unit) sent; no 303 to the new dataset; the new dataset not opened                         -> ND1
 *  - a person in several units not asked which, or the units' keys drawn in place of their names; the Conduit's words not said -> ND3
 *  - an empty name sent; a post without the anti-forgery token sent                                                            -> ND4
 */
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const PAGE = "/studio/new-dataset";
const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});
async function make(over: Parameters<typeof person>[0] = {}): Promise<World> {
  const w = await world(person({ rights: ALL_RIGHTS, ...over }), [], { tree: "govuk" });
  open.push(w);
  return w;
}
const posts = (w: World) => w.conduit.calls.filter((c) => c.method === "POST" && c.path === "/v1/datasets");
const linkTo = (html: string): string | undefined => /<a href="([^"]*)">New dataset<\/a>/.exec(html)?.[1];

describe("Load data › New dataset (hand-off 061, U-01)", () => {
  it("ND1: a holder of edit_pipelines is offered New dataset; the form sends exactly the name, then opens the new dataset", async () => {
    const w = await make();
    const studio = await w.get(`/studio?dataset=${DATASET}`);
    expect(linkTo(studio.text)).toBe(`${PAGE}?dataset=${DATASET}`);
    const page = await w.get(`${PAGE}?dataset=${DATASET}`);
    expect(page.status).toBe(200);
    expect(/<h1[^>]*>\s*New dataset\s*<\/h1>/.test(page.text)).toBe(true);
    expect(page.text).toContain('id="dataset-name"');
    // One unit: the Conduit chooses it, and the form asks nothing of it.
    expect(page.text).not.toContain('name="unit"');
    const made = await w.post(PAGE, { name: "  Harbour visits 2027  " });
    expect(made.status).toBe(303);
    expect(made.headers["location"]).toBe("/studio?dataset=ds-new-2");
    expect(posts(w).map((c) => JSON.parse(c.body))).toEqual([{ name: "Harbour visits 2027" }]);
    const opened = await w.get(made.headers["location"] as string);
    expect(textOf(opened.text)).toContain("Harbour visits 2027");
  });

  it("ND2 (D-225, D-229): without edit_pipelines there is no New dataset and no form; a forged post is the Conduit's to refuse, in words", async () => {
    const w = await make({ rights: ALL_RIGHTS.filter((r) => r !== "edit_pipelines") });
    expect(linkTo((await w.get(`/studio?dataset=${DATASET}`)).text)).toBeUndefined();
    const page = await w.get(PAGE);
    expect(page.status).toBe(403);
    expect(page.text).not.toContain('id="dataset-name"');
    expect(textOf(page.text)).toContain("Making a dataset needs Edit pipelines.");
    const forged = await w.post(PAGE, { name: "Forged" });
    expect(posts(w)).toHaveLength(1);
    expect(forged.status).toBe(403);
    expect(forged.text).not.toContain("Missing right");
  });

  it("ND3: a person in two units chooses which, by its display name; naming none is the Conduit's refusal in its own words, the name kept", async () => {
    const w = await make({ orgUnits: ["unit-north", "unit-south"], unitNames: { "unit-north": "Intelligence unit, North", "unit-south": "Intelligence unit, South" } });
    const page = await w.get(PAGE);
    expect([...page.text.matchAll(/<input class="govuk-radios__input" id="[^"]+" name="unit" type="radio" value="([^"]+)"/g)].map((m) => m[1])).toEqual(["unit-north", "unit-south"]);
    expect(textOf(page.text)).toContain("Intelligence unit, North");
    const asked = await w.post(PAGE, { name: "Wing moves" });
    expect(asked.status).toBe(422);
    expect(textOf(asked.text)).toContain("choose which of your units the dataset is for");
    expect(asked.text).toContain('href="#dataset-unit"');
    expect(asked.text).toContain('value="Wing moves"');
    const made = await w.post(PAGE, { name: "Wing moves", unit: "unit-south" });
    expect(made.status).toBe(303);
    expect(posts(w).map((c) => JSON.parse(c.body)).at(-1)).toEqual({ name: "Wing moves", unit: "unit-south" });
    const notYours = await w.post(PAGE, { name: "Wing moves", unit: "unit-west" });
    expect(textOf(notYours.text)).toContain("the dataset's unit must be one of yours");
  });

  it("ND4: an empty name is said and nothing is sent; a post without the anti-forgery token is refused and sends nothing", async () => {
    const w = await make();
    const empty = await w.post(PAGE, { name: "   " });
    expect(empty.status).toBe(422);
    expect(textOf(empty.text)).toContain("Enter a name for the dataset.");
    expect(empty.text).toContain('href="#dataset-name"');
    const bare = await w.post(PAGE, { name: "No token" }, false);
    expect(bare.status).toBe(403);
    expect(posts(w)).toEqual([]);
  });
});
