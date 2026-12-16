/**
 * Hand-off dfl 001 (p60; the frozen prototype's Test before loading, `p:verify`): one Pipeline choice, then "Test it", then the dry run's
 * result under the same form, not a table of pipeline links. Which test fails if it is broken (rule 12):
 *  - the bare page a table of links again, the prototype's intro or the Pipeline choice or Test it gone, another dataset's pipeline offered -> TB1
 *  - a short list drawn as a select, or a long one as radios (REQ-006)                                                                    -> TB2
 *  - the pipeline asked for in the address not chosen in the form (Deploy and Load rules link here with it)                               -> TB3
 *  - the result not under the form, the form losing the pipeline tested, or the page's title said again as a heading                     -> TB4
 *  - a Test posted with no pipeline run, or not said as a problem on the choice                                                           -> TB5
 *  - Test it offered without the right (rule 4: the read and the run are the person's; the Conduit still refuses)                         -> TB6
 */
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { draft, seedPublish } from "./publishConduit.js";
import { seedVerify } from "./verifyConduit.js";

const RIGHTS = [...ALL_RIGHTS, "verify_pipelines"];
const PIPELINES = [
  { recipe_id: "r1", version: 3, status: "draft", label: "Calls into events", dataset_id: DATASET },
  { recipe_id: "r2", version: 2, status: "published", label: "Subscribers", dataset_id: DATASET },
  { recipe_id: "r-other", version: 1, status: "draft", label: "Another dataset's pipeline", dataset_id: "second-ds" },
];
const MANY = Array.from({ length: 8 }, (_, i) => ({ recipe_id: `m${i}`, version: 1, status: "draft", label: `Pipeline number ${i}`, dataset_id: DATASET }));

const open: World[] = [];
async function make(pipelines: typeof PIPELINES = PIPELINES, rights: string[] = RIGHTS): Promise<World> {
  const w = await world(person({ pipelines, rights }), [], { tree: "govuk" });
  seedPublish(w.me, { drafts: [draft({ verified_at: null }), draft({ recipe_id: "r2", label: "Subscribers", version: 2, status: "published" })] });
  seedVerify(w.me, { reports: {} });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const BARE = `/studio/verify?dataset=${DATASET}`;
const placeOf = (html: string): string => /<div class="studio-place">([\s\S]*)<\/div>\s*<div class="studio-after">/.exec(html)?.[1] ?? html;
const runs = (w: World) => w.conduit.calls.filter((c) => c.path.endsWith("/verify"));
const formOf = (html: string): string => /<form method="post" action="\/studio\/verify"[\s\S]*?<\/form>/.exec(html)?.[0] ?? "";
const checkedOf = (form: string): string[] =>
  [...form.matchAll(/<input[^>]*name="pipeline"[^>]*>/g)].map((m) => m[0]).filter((i) => / checked/.test(i)).map((i) => /value="([^"]*)"/.exec(i)?.[1] ?? "");

describe("Test before loading: one Pipeline choice, then Test it (dfl 001, p60)", () => {
  it("TB1: the bare page is the prototype's intro, a Pipeline choice of this dataset's pipelines by name, and Test it; no table of links", async () => {
    const w = await make();
    const res = await w.get(BARE);
    expect(res.status).toBe(200);
    const place = placeOf(res.text);
    expect(textOf(place)).toContain("A test reads the source and runs the pipeline without changing the dataset. Nothing loads until the test passes and you confirm.");
    const form = formOf(place);
    expect(form, "a form that posts the Test").not.toBe("");
    expect(textOf(form)).toContain("Pipeline");
    expect(textOf(form)).toContain("Calls into events");
    expect(textOf(form)).toContain("Subscribers");
    expect(textOf(form)).not.toContain("Another dataset");
    expect(form).toMatch(/<button type="submit" class="govuk-button" name="action" value="test">Test it<\/button>/);
    expect(place).not.toContain("<table");
    expect(textOf(place)).not.toContain("Choose a pipeline to test:");
    expect(runs(w)).toEqual([]);
  });

  it("TB2: fewer than seven pipelines are radios; seven or more a select (REQ-006)", async () => {
    const few = formOf(placeOf((await (await make()).get(BARE)).text));
    expect(few).toMatch(/type="radio"[^>]*name="pipeline"|name="pipeline"[^>]*type="radio"/);
    expect(few).not.toContain("<select");
    const many = formOf(placeOf((await (await make(MANY)).get(BARE)).text));
    expect(many).toMatch(/<select[^>]*name="pipeline"/);
    expect(textOf(many)).toContain("Pipeline number 7");
  });

  it("TB3: the pipeline the address asks for is the one chosen; the bare page chooses the first", async () => {
    const w = await make();
    expect(checkedOf(formOf(placeOf((await w.get(`${BARE}&pipeline=r2`)).text)))).toEqual(["r2"]);
    expect(checkedOf(formOf(placeOf((await w.get(BARE)).text)))).toEqual(["r1"]);
    const many = await make(MANY);
    expect(formOf(placeOf((await many.get(`${BARE}&pipeline=m5`)).text))).toMatch(/<option value="m5" selected>/);
  });

  it("TB4: the result is drawn under the form, which keeps the pipeline tested; the title is said once", async () => {
    const w = await make();
    const res = await w.post("/studio/verify", { dataset: DATASET, pipeline: "r2", action: "test" });
    expect(res.status).toBe(200);
    const place = placeOf(res.text);
    const form = formOf(place);
    expect(checkedOf(form)).toEqual(["r2"]);
    const after = place.slice(place.indexOf(form) + form.length);
    expect(textOf(after)).toContain("120 row(s) read");
    expect(textOf(after)).toContain("What the test of Subscribers found");
    expect((res.text.match(/Test before loading<\/h[12]>/g) ?? []).length + (res.text.match(/>Test before loading </g) ?? []).length).toBe(1);
    expect(runs(w)).toHaveLength(1);
  });

  it("TB5: a Test posted with no pipeline runs nothing and says so on the choice", async () => {
    const w = await make();
    const res = await w.post("/studio/verify", { dataset: DATASET, action: "test" });
    expect(res.status).toBe(400);
    expect(runs(w)).toEqual([]);
    const form = formOf(placeOf(res.text));
    expect(form).toContain("govuk-error-message");
    expect(textOf(form)).toContain("Choose the pipeline to test");
  });

  it("TB6: without Verify pipelines, Test it is disabled with the reason, and a forged post is still the Conduit's to refuse", async () => {
    const w = await make(PIPELINES, ALL_RIGHTS);
    const form = formOf(placeOf((await w.get(BARE)).text));
    expect(form).toMatch(/value="test" disabled aria-describedby="why-test">Test it<\/button>\s*<p id="why-test" class="govuk-hint" data-why-not>You need Verify pipelines\./);
    const forged = await w.post("/studio/verify", { dataset: DATASET, pipeline: "r1", action: "test" });
    expect(forged.status).toBe(403);
  });
});
