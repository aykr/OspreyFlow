/**
 * Load data's step guide and "Do this step for me" (hand-off sol 017; the frozen prototype of 14 December: the line under the steps on the
 * Domain model, Data sources and Dataset map). The guide is part of the shared Load data frame (pattern 1, `ui/loadDataFrame.njk`); the
 * button is a POST form to one route, `POST /studio/step-guide`, which does what the manual path does through the same Conduit routes.
 * Step 1 (the model made live) is built here. Steps 2 and 3 are held for the owner (`outbox/017_question.md`): they would choose a marking
 * and a legal basis, and accept the suggested mapping, on a person's behalf: their guide lines are drawn, their buttons are not.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the guide missing from one of the three pages, or drawn on another page                         -> SG1
 *  - the button drawn for someone who does not hold the model's right, or the route doing anything   -> SG2, SG3
 *  - the button on a step that is done, or the route repeating a done step                           -> SG4
 *  - the action not the manual path's calls (a draft opened if none, then Make live with the person) -> SG5
 *  - owners sent to a dataset that already has them, or a second Make live after a refusal           -> SG6
 *  - the confirmation lost on the way to the next step, or shown twice                               -> SG7
 *  - a post without its anti-forgery token, or for a dataset that is not the unit's                  -> SG8
 * The fake Conduit refuses as the routes do (`test/support/modelLiveConduit.ts`; rule 15). Synthetic data only.
 */
import { afterEach, describe, expect, it } from "vitest";

import type { FakeModel } from "../support/fakeConduit.js";
import { DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const ME = "alice-1";
const MODEL = `/studio/model?dataset=${DATASET}`;
const SOURCES = `/studio/sources?dataset=${DATASET}`;
const MAP = `/studio/dataset-map?dataset=${DATASET}`;
const GUIDE_MODEL = "Step 1. Declare what the dataset may hold: its entity types, link types and reference lists. Then make the model live.";
const GUIDE_SOURCES = "Step 2. Register the sources this dataset will read. Each carries its marking and how often it refreshes.";
const GUIDE_MAP = "Step 3 and step 5. The dataset map: sources on the left, the domain model on the right. Pipelines fill the middle as you build them. Select anything to see its detail on the right.";
const BUTTON = "Do this step for me";

const live = (): FakeModel => ({
  dataset_id: DATASET,
  version: 1,
  state: "live",
  packs: {},
  extensions: [],
  reference_lists: [],
  created_at: "2026-11-01T09:00:00Z",
  created_by: ME,
  created_by_name: "Alice Allen",
  made_live_at: "2026-11-01T10:00:00Z",
  made_live_by: ME,
  reverted_from: null,
  revision: "rev-1",
});

/** A fresh, empty dataset: no live model, no draft (never the demo's). */
async function make(seed: { live?: FakeModel | null; draft?: FakeModel | null; owned?: boolean } = {}, over: Parameters<typeof person>[0] = {}): Promise<World> {
  const w = await world(person({ id: ME, ...over }), [], { tree: "govuk" });
  open.push(w);
  w.conduit.models.set(DATASET, { live: seed.live ?? null, draft: seed.draft ?? null });
  if (seed.owned === true) w.conduit.makeLive.owned.add(DATASET);
  return w;
}

const guideOf = (html: string): string => /<section class="app-step-guide"[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
const writes = (w: World) => w.conduit.calls.filter((c) => ["POST", "PUT", "DELETE"].includes(c.method));
const modelWrites = (w: World) => writes(w).filter((c) => c.path.includes("/model"));
const guide = (w: World, fields: Record<string, string> = {}, csrf?: string | false) => w.post("/studio/step-guide", { dataset: DATASET, step: "model", ...fields }, csrf);
const bannerOf = (html: string): string => textOf(/<div class="govuk-notification-banner__content">([\s\S]*?)<\/div>/.exec(html.slice(html.indexOf("<main")))?.[1] ?? "");

describe("Load data's step guide and Do this step for me", () => {
  it("SG1: the guide is on the Domain model, Data sources and Dataset map, and on no other Load data page", async () => {
    const w = await make();
    expect(textOf(guideOf((await w.get(MODEL)).text))).toContain(GUIDE_MODEL);
    expect(textOf(guideOf((await w.get(SOURCES)).text))).toContain(GUIDE_SOURCES);
    expect(textOf(guideOf((await w.get(MAP)).text))).toContain(GUIDE_MAP);
    for (const other of ["/studio/pipelines", "/studio/runs", "/studio/load-rules", "/studio/verify", "/studio/publish", "/studio/screening-lists", "/studio/provenance"]) {
      const res = await w.get(`${other}?dataset=${DATASET}`);
      expect(res.text, other).not.toContain("app-step-guide");
    }
  });

  it("SG2: a holder of the model's right is offered the button, a form that posts to the step's own route, working with no script", async () => {
    const w = await make();
    const html = guideOf((await w.get(MODEL)).text);
    expect(html).toMatch(/<form method="post" action="\/studio\/step-guide"[^>]*>/);
    expect(html).toMatch(/<input type="hidden" name="_csrf" value="[^"]+">/);
    expect(html).toContain('<input type="hidden" name="dataset" value="' + DATASET + '">');
    expect(html).toContain('<input type="hidden" name="step" value="model">');
    expect(textOf(html)).toContain(BUTTON);
    expect(html).not.toContain("<script");
    // Steps 2 and 3 are held for the owner: their lines are drawn and their buttons are not.
    expect(textOf(guideOf((await w.get(SOURCES)).text))).not.toContain(BUTTON);
    expect(guideOf((await w.get(MAP)).text)).not.toContain("<form");
  });

  it("SG3: someone without the model's right sees the sentence alone, and the route refuses them 403 and writes nothing", async () => {
    const w = await make({}, { rights: ["edit_pipelines", "add_ingest_files"] });
    const html = guideOf((await w.get(MODEL)).text);
    expect(textOf(html)).toContain(GUIDE_MODEL);
    expect(html).not.toContain("<form");
    expect(textOf(html)).not.toContain(BUTTON);
    const res = await guide(w);
    expect(res.status).toBe(403);
    expect(writes(w)).toEqual([]);
  });

  it("SG4: a step already done says Done and links to the next step, with no button; the route writes nothing", async () => {
    const w = await make({ live: live() });
    const html = guideOf((await w.get(MODEL)).text);
    expect(textOf(html)).toContain(GUIDE_MODEL);
    expect(textOf(html)).toContain("Done");
    expect(html).toContain('href="/studio/sources?dataset=' + DATASET + '"');
    expect(html).not.toContain("<form");
    const res = await guide(w);
    expect(res.status).toBe(409);
    expect(writes(w)).toEqual([]);
  });

  it("SG5: on an empty dataset the button opens the first draft and makes it live as version 1, as the person, naming only them as owner", async () => {
    const w = await make();
    const res = await guide(w);
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(SOURCES);
    expect(modelWrites(w).map((c) => [c.method, c.path, c.body === "" ? null : JSON.parse(c.body)])).toEqual([
      ["POST", `/v1/datasets/${DATASET}/model/draft`, null],
      ["POST", `/v1/datasets/${DATASET}/model/make-live`, { version: 1, owners: { people: [ME] } }],
    ]);
    expect(modelWrites(w).every((c) => c.headers["authorization"] === `Bearer ${w.me.token}`)).toBe(true);
    expect(w.conduit.models.get(DATASET)?.live?.version).toBe(1);
  });

  it("SG6: a dataset that already has its owners is sent none, and an open draft is made live without a second one opened", async () => {
    const draft: FakeModel = { ...live(), state: "draft", made_live_at: null, made_live_by: null };
    const w = await make({ draft, owned: true });
    const res = await guide(w);
    expect(res.status).toBe(303);
    expect(modelWrites(w).map((c) => [c.path, JSON.parse(c.body || "null")])).toEqual([
      [`/v1/datasets/${DATASET}/model/make-live`, { version: 1, owners: { people: [ME] } }],
      [`/v1/datasets/${DATASET}/model/make-live`, { version: 1 }],
    ]);
    expect(w.conduit.models.get(DATASET)?.live?.version).toBe(1);
  });

  it("SG7: the next step's page says what was done once, in words that name it", async () => {
    const w = await make();
    await guide(w);
    const next = await w.get(SOURCES);
    expect(bannerOf(next.text)).toBe("Model version 1 is live.");
    expect(bannerOf((await w.get(SOURCES)).text)).toBe("");
    const done = guideOf((await w.get(MODEL)).text);
    expect(textOf(done)).toContain("Done");
    expect(done).not.toContain("<form");
  });

  it("SG8: a post without its anti-forgery token is refused, and one for a dataset that is not the unit's writes nothing", async () => {
    const w = await make();
    expect((await guide(w, {}, false)).status).toBe(403);
    expect((await guide(w, { dataset: "not-this-units" })).status).toBe(404);
    expect(writes(w)).toEqual([]);
  });
});

describe("SG9", () => {
  it("SG9: step 2 (Data sources) is the sentence and a link to Register a source, with no button for anyone", async () => {
    const w = await make({ live: live() });
    const page = await w.get(SOURCES);
    const html = page.text.slice(page.text.indexOf('class="app-step-guide"'));
    const section = html.slice(0, html.indexOf("</section>"));
    expect(textOf(section)).toContain("Register the sources this dataset will read");
    expect(section).toContain('href="' + SOURCES.replace("&", "&amp;") + '&amp;register=1"');
    expect(section).toContain("Register a source");
    expect(section).not.toContain("<form");
  });
});

describe("SG10", () => {
  it("SG10: a field value with a quote or a < is escaped in the action form, never drawn as markup", async () => {
    const { stepGuideOf } = await import("../../server/views/stepGuide.js");
    const guide = stepGuideOf({ path: "/studio/model", query: new Set(), datasetId: 'ds"><script>x</script>', csrf: 'tok"><b>', rights: new Set(["edit_target_model"]), model: { live: false, draft: false }, sources: null, steps: [] });
    expect(guide?.action).not.toBeNull();
    const { default: nunjucks } = await import("nunjucks");
    const env = nunjucks.configure([new URL("../../../../packages/themes/govuk", import.meta.url).pathname, new URL("../../../../node_modules/govuk-frontend/dist", import.meta.url).pathname], { autoescape: true });
    const html = env.renderString('{% from "ui/loadDataFrame.njk" import loadDataGuide %}{{ loadDataGuide(g) }}', { g: guide });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&quot;&gt;&lt;script&gt;");
  });
});

describe("SG11 to SG13: the Sources step's guide knows when it is done (trial 86: a dataset with 24 sources still said to register one)", () => {
  const STEPS = [2, 3, 5].map((n) => ({ n, label: ["Data sources", "Dataset map", "Pipeline editor"][[2, 3, 5].indexOf(n)] as string, href: "/studio/step-" + String(n) + "?dataset=" + DATASET }));
  const ask = async (rights: string[] | null, sources: { waiting: number; total: number } | null) => {
    const { stepGuideOf } = await import("../../server/views/stepGuide.js");
    return stepGuideOf({ path: "/studio/sources", query: new Set(), datasetId: DATASET, csrf: "tok", rights: rights === null ? null : new Set(rights), model: null, sources, steps: STEPS });
  };

  it("SG11: with 24 sources registered the step is Done and offers the next step (the dataset map), as the model and map steps do", async () => {
    const guide = await ask(["add_ingest_files"], { waiting: 24, total: 24 });
    expect(guide?.done?.status).toBe("Done");
    expect(guide?.done?.next).toEqual({ text: "Go to Dataset map", href: "/studio/step-3?dataset=" + DATASET });
    expect(guide?.link).toBeNull();
    expect(guide?.action).toBeNull();
  });

  it("SG12: with no source registered it still offers Register a source, and is not done", async () => {
    const guide = await ask(["add_ingest_files"], { waiting: 0, total: 0 });
    expect(guide?.done).toBeNull();
    expect(guide?.link?.text).toBe("Register a source");
    expect(guide?.link?.href).toContain("register=1");
  });

  it("SG13: someone without add_ingest_files, whose sources were not read, is not told to register one: the strip's own words name the right", async () => {
    const guide = await ask(["edit_pipelines"], null);
    expect(guide?.link).toBeNull();
    expect(guide?.done).toBeNull();
    expect(guide?.note).toBe("Registering a source needs " + (await import("../../server/views/studioWords.js")).rightName("add_ingest_files") + ". Ask an administrator to give it to you.");
    // Rights not read, or a read that failed for someone who holds the right: the link stays, the Conduit decides.
    expect((await ask(null, null))?.link?.text).toBe("Register a source");
    expect((await ask(["add_ingest_files"], null))?.link?.text).toBe("Register a source");
  });

  it("SG11b: the done line is drawn, with its link, by the shared frame", async () => {
    const guide = await ask(["add_ingest_files"], { waiting: 24, total: 24 });
    const { default: nunjucks } = await import("nunjucks");
    const env = nunjucks.configure([new URL("../../../../packages/themes/govuk", import.meta.url).pathname, new URL("../../../../node_modules/govuk-frontend/dist", import.meta.url).pathname], { autoescape: true });
    const html = env.renderString('{% from "ui/loadDataFrame.njk" import loadDataGuide %}{{ loadDataGuide(g) }}', { g: guide });
    expect(html).toContain("app-step-guide__status");
    expect(html).toContain("Go to Dataset map");
    expect(html).not.toContain("Register a source");
    const without = await ask(["edit_pipelines"], null);
    expect(env.renderString('{% from "ui/loadDataFrame.njk" import loadDataGuide %}{{ loadDataGuide(g) }}', { g: without })).toContain("Ask an administrator");
  });
});
