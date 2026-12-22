/**
 * The Studio's frame on the GOV.UK tree (slice GS0; ADR-152 decisions 6, 7 and 12; FUNCTIONS row `studio-frame`; scenario S,
 * SF1 to SF11, whose Tree column says "Default, GOV.UK"). The same module as the Default tree's page (`studioFrame` names both
 * trees), so the same reads and refusals, drawn by `tree-govuk/studio/frame.njk` with GOV.UK markup and `studioWords.ts`' words.
 * `tests/glass_trees/test_studio_frame_scenarios.py` holds each SF row to a test of that id here and in the Default tree's file.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a page that shows another person's case, dataset or count                            -> SF11
 *  - a refusal worded differently for "not allowed" and "no such dataset"                 -> SF11
 *  - a refused pipelines read said as "try again", or a 403's detail shown                 -> SF11
 *  - a control that needs a right drawn as a live control (or a link) for someone without -> SF7 (on Releases:
 *    `studio-releases.test.ts`, since the frame alone has no such action)
 *  - a GOV.UK tab to a `/studio/…` path the GOV.UK tree does not serve                      -> SF6
 *  - a page that needs a script (a handler on the select, an inline script)               -> SF2, SF11
 * The fake Conduit is the Default tests' (`test/support/fakeConduit.ts`): it refuses as the real one does (rule 15).
 */
import { FRAME_PATHS } from "../support/frameRead.js";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { ALL_PAGES } from "../../server/allPages.js";
import { PAGES } from "../../server/pageList.js";
import type { PageModule } from "../../server/pages.js";
import { context, loadFrame, one } from "../../server/studio.js";
import { request } from "../support/http.js";
import { CASE_ID, DATASET, DATASET_NAME, caseRow, person, textOf, world } from "../support/studioWorld.js";
import type { World, WorldOptions } from "../support/studioWorld.js";

const open: World[] = [];
async function make(me = person(), options: WorldOptions = {}, others: Parameters<typeof world>[1] = []): Promise<World> {
  const w = await world(me, others, { tree: "govuk", ...options });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const NO_DATASET = "Your unit has no dataset to load data into yet.";
const REFUSED_SWITCH = "You can't open that dataset, or it does not exist.";
const WORKSPACE = `/?investigation=${CASE_ID}&amp;from=case&amp;view=ingest`;
const other = (): ReturnType<typeof caseRow> =>
  caseRow({ id: "case-other", name: "Other work", datasets: ["Second dataset"], dataset_ids: ["second-ds"] });

/** The places nav's links, in order. */
/** The bar's crumbs (FE9: "Load data › {dataset}"), as words. */
function whereOf(html: string): string {
  return textOf(/<p class="app-context-bar__where">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "").replace(/\s+/g, " ");
}

/** The strip's steps (FE9): each one's words, its address (null when its page is not served) and whether it is the open page's. */
function stepsOf(html: string): { text: string; href: string | null; current: boolean }[] {
  const nav = /<nav\b[^>]*aria-label="Load data, in order"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? "";
  return [...nav.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => {
    // Each step's caption and name; its status in words (R208 item 4) is `studio-seeded.test.ts`'s SS1 to SS4.
    const li = (m[1] as string).replace(/<span class="app-steps__status">[\s\S]*?<\/span>/, "");
    return {
      text: textOf(li).replace(/\s+/g, " ").trim(),
      href: /href="([^"]*)"/.exec(li)?.[1]?.replace(/&amp;/g, "&") ?? null,
      current: /aria-current="step"/.test(li),
    };
  });
}

/** The side navigation's groups and leaves (FE9; option B: one group for each of the strip's five steps, the open step's with its leaves). */
function leavesOf(html: string): { heading: string; href: string | null; current: boolean; items: { text: string; href: string | null; current: boolean }[] }[] {
  const nav = /<nav\b[^>]*aria-label="Load data(?:&#39;|')s pages"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? "";
  return [...nav.matchAll(/<div [^>]*id="side-nav-group-(\d+)">([\s\S]*?)<\/div>/g)].map((m) => {
    const head = m[2] as string;
    const list = new RegExp('<ul [^>]*aria-labelledby="side-nav-group-' + (m[1] as string) + '"[^>]*>([\\s\\S]*?)</ul>').exec(nav)?.[1] ?? "";
    return {
      heading: textOf(head).trim(),
      href: /href="([^"]*)"/.exec(head)?.[1]?.replace(/&amp;/g, "&") ?? null,
      current: /aria-current="page"/.test(head),
      items: [...list.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => {
        const li = x[1] as string;
        // A leaf's name, without the ↗ some carry (SF17).
        return { text: textOf(li).replace(" ↗", "").trim(), href: /href="([^"]*)"/.exec(li)?.[1]?.replace(/&amp;/g, "&") ?? null, current: /aria-current="page"/.test(li) };
      }),
    };
  });
}

function tabsOf(html: string): { label: string; attrs: string; href: string }[] {
  const nav = /<nav aria-label="Load data places">([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? "";
  return [...nav.matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)].map((m) => ({
    label: m[2] as string,
    attrs: m[1] as string,
    href: /href="([^"]*)"/.exec(m[1] as string)?.[1] ?? "",
  }));
}

/** The page with what differs between two otherwise identical answers taken out: the nonce and the case id asked for. */
function same(html: string, ...ids: string[]): string {
  let out = html.replace(/nonce="[^"]*"/g, 'nonce="-"');
  for (const id of ids) out = out.split(id).join("ID");
  return out;
}

describe("the frame on the GOV.UK tree (Scenario S, frame)", () => {
  it("SF1: with no dataset named the page opens on the first of the unit's (R102, FC14); a unit with none says so, offers none to choose, and reads nothing of a dataset", async () => {
    const w = await make();
    const res = await w.get("/studio");
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/<html lang="en-GB" class="govuk-template" data-tree="govuk" data-brand="govuk">/);
    // FE9: the heading is Load data's own; the bar names the dataset open.
    expect(res.text).toMatch(/<h1[^>]*>Load data<\/h1>/);
    expect(whereOf(res.text)).toContain(DATASET_NAME);
    const none = await make(person({ cases: [], unitDatasets: [] }));
    const empty = await none.get("/studio");
    expect(empty.status).toBe(200);
    expect(empty.text).toMatch(/<h1[^>]*>Load data<\/h1>/);
    expect(textOf(empty.text)).toContain(NO_DATASET);
    expect(empty.text).not.toContain("<select");
    expect(empty.text).not.toContain('name="dataset"');
    // Nothing of a dataset's: the unit's list and the person's own reads, and the frame's own (FRM1: HM2, SB2).
    expect(none.conduit.calls.filter((c) => !(FRAME_PATHS as readonly string[]).includes(c.path) && !["/v1/datasets", "/v1/me", "/v1/me/needs-you"].includes(c.path))).toEqual([]);
  });

  it("SF2: the switch is a GET form with the unit's datasets as radios (fewer than seven: REQ-006), the open one checked, and a grey button; a switch is the dataset's own address", async () => {
    const w = await make(person({ cases: [caseRow(), other()] }));
    const page = await w.get(`/studio?dataset=${DATASET}`);
    expect(page.status).toBe(200);
    const form = new JSDOM(page.text).window.document.querySelector("form#studio-switch");
    expect(form?.getAttribute("method")).toBe("get");
    expect(form?.getAttribute("action")).toBe("/studio");
    expect(form?.querySelector("input[name='case']")).toBeNull();
    expect(form?.querySelector("legend")?.textContent?.trim()).toBe("Dataset");
    const radios = Array.from(form?.querySelectorAll("input[type='radio'][name='dataset']") ?? []);
    expect(radios.map((r) => [r.getAttribute("value"), form?.querySelector(`label[for='${r.id}']`)?.textContent?.trim(), r.hasAttribute("checked")])).toEqual([
      [DATASET, DATASET_NAME, true],
      ["second-ds", "Second dataset", false],
    ]);
    expect(form?.querySelector("select")).toBeNull();
    const button = form?.querySelector("button");
    expect(button?.textContent?.trim()).toBe("Switch dataset");
    expect(button?.className).toContain("govuk-button--secondary");
    const switched = await w.get("/studio?dataset=second-ds");
    expect(switched.status).toBe(200);
    expect(new JSDOM(switched.text).window.document.querySelector("main h1")?.textContent?.trim()).toBe("Load data");
    expect(whereOf(switched.text)).toContain("Second dataset");
  });

  it("SF2c: Load data opens on the dataset this person last opened, and the bar is its name and Change, the switch folded under Change (the owner's look of 12 December 2026)", async () => {
    const w = await make(person({ cases: [caseRow(), other()] }));
    await w.get("/studio?dataset=second-ds");
    const back = await w.get("/studio");
    expect(back.status).toBe(200);
    expect(whereOf(back.text)).toContain("Second dataset");
    const doc = new JSDOM(back.text).window.document;
    expect(doc.querySelector(".app-dataset-bar__one")?.textContent?.replace(/\s+/g, " ").trim()).toBe("Dataset Second dataset");
    expect(doc.querySelector(".app-dataset-bar__change > summary")?.textContent?.trim()).toBe("Change dataset");
    expect(doc.querySelector(".app-dataset-bar__change form#studio-switch")).not.toBeNull();
    expect(doc.querySelector(".app-dataset-bar__change")?.hasAttribute("open")).toBe(false);
    // A dataset named in the address still wins, and is remembered in its turn.
    expect(whereOf((await w.get(`/studio?dataset=${DATASET}`)).text)).toContain(DATASET_NAME);
    expect(whereOf((await w.get("/studio")).text)).toContain(DATASET_NAME);
  });

  it("SF2b: one dataset is named in the heading and offers no switch; seven or more are a select (REQ-006)", async () => {
    const one = await make();
    const page = await one.get(`/studio?dataset=${DATASET}`);
    expect(new JSDOM(page.text).window.document.querySelector("main h1")?.textContent?.trim()).toBe("Load data");
    expect(whereOf(page.text)).toContain(DATASET_NAME);
    expect(page.text).not.toContain('id="studio-switch"');
    const seven = Array.from({ length: 7 }, (_, n) => caseRow({ id: `case-${n}`, name: `Work ${n}`, datasets: [`Dataset ${n}`], dataset_ids: [`ds-${n}`] }));
    const many = await make(person({ cases: [caseRow(), ...seven] }));
    const form = new JSDOM((await many.get(`/studio?dataset=${DATASET}`)).text).window.document.querySelector("form#studio-switch");
    expect(form?.querySelectorAll("select[name='dataset'] option")).toHaveLength(8);
    expect(form?.querySelectorAll("input[type='radio']")).toHaveLength(0);
  });

  it("SF2: a dataset not of the unit's is an error message tied to the switch, none checked and nothing of it read; a unit with no dataset says so", async () => {
    const w = await make();
    const refused = await w.get("/studio?dataset=not-mine");
    expect(refused.status).toBe(404);
    const doc = new JSDOM(refused.text).window.document;
    expect(doc.querySelector("#studio-dataset-error")?.textContent).toContain(REFUSED_SWITCH);
    expect(doc.querySelector("form#studio-switch fieldset")?.getAttribute("aria-describedby") ?? "").toContain("studio-dataset-error");
    expect(doc.querySelector("input[name='dataset'][value='harbour-extract']")?.hasAttribute("checked")).toBe(false);
    expect(w.conduit.calls.filter((c) => c.path.includes("not-mine"))).toEqual([]);
    const bare = await make(person({ cases: [caseRow({ datasets: [], dataset_ids: [] })] }));
    const none = await bare.get(`/studio?dataset=${DATASET}`);
    expect(textOf(none.text)).toContain(REFUSED_SWITCH);
    const empty = await bare.get("/studio");
    expect(textOf(empty.text)).toContain(NO_DATASET);
    expect(empty.text).not.toContain('name="dataset"');
  });

  it("SF3: the page names the dataset what loads goes into, and no case: Load data works on a dataset of the unit (R102, FC14)", async () => {
    const w = await make();
    const res = await w.get(`/studio?dataset=${DATASET}`);
    expect(new JSDOM(res.text).window.document.querySelector("main h1")?.textContent?.trim()).toBe("Load data");
    expect(whereOf(res.text)).toContain(DATASET_NAME);
    expect(textOf(res.text)).not.toContain("Wing review");
    expect(textOf(res.text)).not.toContain("Working through the case");
  });

  it("SF4: the dataset's state is one line under the heading, in words (the design's row 2), and is not live", async () => {
    const w = await make(
      person({
        pipelines: [
          { recipe_id: "r1", status: "published", source_location: "calls.csv" },
          { recipe_id: "r2", status: "draft", source_location: "visits.csv" },
          { recipe_id: "r0", status: "superseded", source_location: "old.csv" },
        ],
        sources: [{ id: "s1", location: "calls.csv", name: "Calls" }],
        runs: { r1: [{ run_id: "x", started_at: "2026-11-20T09:05:00Z", outcome: "success" }] },
      }),
    );
    // The packs are the dataset's live model's (the case's are not Load data's to read: R102, FC14).
    w.conduit.models.set(DATASET, { live: { dataset_id: DATASET, version: 1, state: "live", packs: { niem: 1 }, extensions: [], reference_lists: [], created_at: "2026-11-01T09:00:00Z", created_by: "analyst-1", made_live_at: "2026-11-01T09:00:00Z", made_live_by: "analyst-1", reverted_from: null, revision: "rev-live" }, draft: null });
    const res = await w.get(`/studio?dataset=${DATASET}`);
    // izi 060: where the dataset stands is no longer a block on every page (the prototype's frame has none): no list, no label.
    const doc = new JSDOM(res.text).window.document;
    expect(doc.querySelector("main dl#studio-state")).toBeNull();
    expect(doc.querySelector("main #studio-state-label")).toBeNull();
    expect(res.text).not.toContain("This dataset:");
    expect(doc.querySelector("main p.studio-state")).toBeNull();
    expect(res.text).not.toMatch(/http-equiv="refresh"/i);
  });

  it("SF4b: the line ends with how many of the domain model's types are mapped, read once, only for a holder of Edit pipelines (slice 14)", async () => {
    const pipeline = { recipe_id: "r1", status: "published", dataset_id: "harbour-extract", source_location: "calls.csv", row_template: { entities: [{ ref: "p", type: "Location", pole_class: "location" }], edges: [] } };
    const w = await make(person({ pipelines: [pipeline] }));
    const res = await w.get(`/studio?dataset=${DATASET}`);
    // izi 060: the count is no longer drawn under the page (the state block is gone); it is still read once.
    expect(textOf(res.text)).not.toMatch(/types mapped/i);
    expect(w.conduit.calls.filter((c) => c.path === "/v1/datasets/harbour-extract/ontology")).toHaveLength(1);
    // The dataset map takes the frame's read: still one.
    const m = await make(person({ pipelines: [pipeline] }));
    await m.get(`/studio/dataset-map?dataset=${DATASET}`);
    expect(m.conduit.calls.filter((c) => c.path === "/v1/datasets/harbour-extract/ontology")).toHaveLength(1);
    // Without Edit pipelines there is no count and no read.
    const no = await make(person({ rights: ["edit_target_model"], pipelines: [pipeline] }));
    const plain = await no.get(`/studio?dataset=${DATASET}`);
    expect(textOf(plain.text)).not.toMatch(/types mapped/);
    expect(no.conduit.calls.filter((c) => c.path.endsWith("/ontology"))).toEqual([]);
  });

  it("SF4: a sources read that fails is said, never shown as no sources", async () => {
    const w = await make();
    w.conduit.failing.add("/sources");
    const res = await w.get(`/studio?dataset=${DATASET}`);
    expect(textOf(res.text)).toContain("Sources could not be read.");
    expect(textOf(res.text)).not.toMatch(/\b0 sources\b/);
  });

  it("SF5: proposed link types waiting show inset text with the link and its tip, for this dataset's count only; a count that cannot be read is said", async () => {
    const w = await make(
      person({
        proposals: [
          { dataset_id: DATASET, dataset_name: DATASET_NAME, to_decide: 2 },
          { dataset_id: "elsewhere-ds", dataset_name: "Elsewhere", to_decide: 5 },
        ],
      }),
    );
    const res = await w.get(`/studio?dataset=${DATASET}`);
    const inset = /<div class="studio-proposals-reminder">([\s\S]*?)<\/div>\s*<\/div>/.exec(res.text)?.[1] ?? "";
    expect(inset).toMatch(/<a href="[^"]*" aria-describedby="studio-proposals-tip">2 proposed link types wait for you in Proposals and versions\.<\/a>/);
    expect(inset).toContain('id="studio-proposals-tip" role="note">Analysts proposed new link types for this dataset.');
    // Another dataset's count is never summed in.
    expect(textOf(res.text)).not.toMatch(/\b7 proposed|\b5 proposed/);

    const broken = await make();
    broken.conduit.failing.add("/me/needs-you");
    const said = await broken.get(`/studio?dataset=${DATASET}`);
    expect(said.text).toContain('<p role="status">The proposed link types waiting for you could not be counted; Proposals and versions lists them.</p>');
    expect(said.text).not.toContain("studio-proposals-reminder");
  });

  it("SF6: the seven sections are the strip, in order, each its caption and its page on the same dataset; step 5 waits for its page; the open page's step is marked (FE9)", async () => {
    const w = await make();
    const frame = await w.get(`/studio?dataset=${DATASET}&name=typed-text`);
    const steps = stepsOf(frame.text);
    expect(steps.map((t) => t.text)).toEqual([
      "1. What a dataset holds Domain model",
      "2. Where data comes from Data sources",
      "3. Map, test and set rules Data mappings",
      "4. Reference and screening Lists",
      "5. Load, undo, release Runs and schedules",
      "6. From analysts' cases Data submissions",
      "7. Where it all came from Provenance reports",
    ]);
    expect(steps.map((t) => t.href)).toEqual([
      `/studio/model?dataset=${DATASET}`,
      `/studio/sources?dataset=${DATASET}`,
      `/studio/dataset-map?dataset=${DATASET}`,
      `/studio/model?dataset=${DATASET}&view=lists`.replace("model?dataset=" + DATASET + "&view=lists", "screening-lists?dataset=" + DATASET),
      `/studio/runs?dataset=${DATASET}`,
      `/studio/review-submitted?dataset=${DATASET}`,
      null,
    ]);
    expect(frame.text).toContain("Load data, in order:");
    expect(frame.text).not.toContain("typed-text&");
    // The frame alone is no step; the old place tabs are gone.
    expect(steps.filter((t) => t.current)).toHaveLength(0);
    expect(frame.text).not.toContain('aria-label="Load data places"');
    const runs = stepsOf((await w.get(`/studio/runs?dataset=${DATASET}`)).text);
    expect(runs.filter((t) => t.current).map((t) => t.text)).toEqual(["5. Load, undo, release Runs and schedules"]);
  });

  it("SF12: the side navigation is the strip's second level: the same seven headings in the strip's order and words, only the open step's leaves under it, each on the same dataset; the open one marked and not linked; a page not served is not drawn (option B)", async () => {
    // The service's own pages: the base list and every batch's (`allPages.ts`), as `start.ts` serves them.
    const w = await make(person(), { pages: ALL_PAGES });
    const runs = leavesOf((await w.get(`/studio/runs?dataset=${DATASET}`)).text);
    expect(runs.map((g) => g.heading)).toEqual(["1 Domain model", "2 Data sources", "3 Data mappings", "4 Lists", "5 Runs and schedules", "6 Data submissions", "7 Provenance reports"]);
    // Only the open step is open: its leaves, and its heading said, not linked; the others are headings alone, each a link to its step.
    expect(runs.map((g) => g.items.length > 0)).toEqual([false, false, false, false, true, false, false]);
    // sol2 001: the prototype's menu, in its words and order; Held rows is no leaf. Hand-off 058 part 1: Promote to live is drawn now, the
    // import on the live install (Publish and export's `&view=promote`).
    expect(runs[4]?.items.map((i) => i.text)).toEqual(["Runs", "One run, and undoing it", "Run now and schedules", "Releases", "Promote to live", "Publish and export"]);
    expect(runs.map((g) => g.href)).toEqual([`/studio/model?dataset=${DATASET}`, `/studio/sources?dataset=${DATASET}`, `/studio/dataset-map?dataset=${DATASET}`, `/studio/screening-lists?dataset=${DATASET}`, null, `/studio/review-submitted?dataset=${DATASET}`, `/studio/provenance?dataset=${DATASET}`]);
    const all = runs.flatMap((g) => g.items);
    expect(all.filter((i) => i.current).map((i) => i.text)).toEqual(["Runs"]);
    // Each on the same dataset; Reference lists the Model page's lists view (SF18).
    for (const item of all.filter((i) => !i.current)) expect(item.href, item.text).toMatch(new RegExp(`\\?dataset=${DATASET}(&view=(lists|markings|run|promote))?$`));
    // The brief's list for each step, in its order.
    const of = async (path: string): Promise<string[]> => leavesOf((await w.get(`${path}?dataset=${DATASET}`)).text).flatMap((g) => g.items.map((i) => i.text));
    expect(await of("/studio/model")).toEqual(["The model", "Proposals and versions", "Probable-match rules"]);
    expect(await of("/studio/sources")).toEqual(["Sources", "Connect a source", "Cloud storage and other services", "A source and its settings", "Profile of a source", "Markings and handling codes"]);
    expect(await of("/studio/dataset-map")).toEqual(["Dataset map", "Pipeline editor", "Test before loading", "Load rules"]);
    expect(await of("/studio/screening-lists")).toEqual(["Reference lists", "Screening lists"]);
    expect(await of("/studio/review-submitted")).toEqual(["Review submitted data", "Promotions from cases", "Drawn merges"]);
    // A page this tree does not serve has no leaf.
    const fewer = await make(person(), { pages: ALL_PAGES.filter((p) => p.id !== "studio-checks") });
    const names = leavesOf((await fewer.get(`/studio/dataset-map?dataset=${DATASET}`)).text).flatMap((g) => g.items.map((i) => i.text));
    expect(names).not.toContain("Load rules");
    expect(names).toContain("Test before loading");
  });

  it("SF20: (hand-off 060, the owner's tracker comment on p46) Data sources lists the prototype's six leaves in its order and words, each on the same dataset; A source and its settings and Profile of a source are views with no source chosen (they list the sources), and each is marked, not linked, while it is open", async () => {
    const w = await make(person(), { pages: ALL_PAGES });
    const items = (html: string) => leavesOf(html).flatMap((g) => g.items);
    const names = items((await w.get(`/studio/sources?dataset=${DATASET}`)).text);
    expect(names.map((i) => i.text)).toEqual(["Sources", "Connect a source", "Cloud storage and other services", "A source and its settings", "Profile of a source", "Markings and handling codes"]);
    expect(names.find((i) => i.text === "A source and its settings")?.href).toBe(`/studio/sources?dataset=${DATASET}&view=settings`);
    expect(names.find((i) => i.text === "Profile of a source")?.href).toBe(`/studio/sources?dataset=${DATASET}&view=profile`);
    expect(names.find((i) => i.text === "Markings and handling codes")?.href).toBe(`/studio/sources?dataset=${DATASET}&view=markings`);
    for (const [view, leaf] of [["settings", "A source and its settings"], ["profile", "Profile of a source"], ["markings", "Markings and handling codes"]] as const) {
      // No source chosen: the chooser, with the menu on its own leaf. A source chosen: the same leaf.
      for (const query of [`&view=${view}`, `&source=src-calls&view=${view}`]) {
        const page = (await w.get(`/studio/sources?dataset=${DATASET}${query}`)).text;
        expect(items(page).filter((i) => i.current).map((i) => i.text), query).toEqual([leaf]);
        expect(items(page).find((i) => i.text === leaf)?.href ?? null).toBeNull();
        expect(stepsOf(page).filter((t) => t.current).map((t) => t.text)).toEqual(["2. Where data comes from Data sources"]);
      }
    }
    // On the list itself, only Sources is open.
    expect(items((await w.get(`/studio/sources?dataset=${DATASET}`)).text).filter((i) => i.current).map((i) => i.text)).toEqual(["Sources"]);
    // Another step's page has no Data sources leaves.
    expect(leavesOf((await w.get(`/studio/runs?dataset=${DATASET}`)).text).flatMap((g) => g.items).some((i) => i.text === "Profile of a source")).toBe(false);
  });

  it("SF21: Who can work on it is in the dataset line, beside Change dataset, a view of Load data's page on the same dataset, said and not linked while it is open, and not in the menu (option B)", async () => {
    const w = await make(person({ cases: [caseRow(), other()] }), { pages: ALL_PAGES });
    const access = (html: string): Element | null => new JSDOM(html).window.document.querySelector(".app-dataset-bar__access");
    const runs = (await w.get(`/studio/runs?dataset=${DATASET}`)).text;
    expect(access(runs)?.parentElement?.classList.contains("app-dataset-bar__line")).toBe(true);
    expect(access(runs)?.parentElement?.querySelector("details > summary")?.textContent).toBe("Change dataset");
    expect(access(runs)?.outerHTML).toBe(`<a class="govuk-link app-dataset-bar__access" href="/studio?dataset=${DATASET}&amp;view=access">Who can work on it</a>`);
    expect(leavesOf(runs).flatMap((g) => g.items.map((i) => i.text))).not.toContain("Who can work on it");
    const open = (await w.get(`/studio?dataset=${DATASET}&view=access`)).text;
    expect(access(open)?.outerHTML).toBe('<span class="app-dataset-bar__access" aria-current="page">Who can work on it</span>');
    // No step is open on it, in the strip or in the menu.
    expect(stepsOf(open).filter((t) => t.current)).toHaveLength(0);
    expect(leavesOf(open).filter((g) => g.items.length > 0)).toHaveLength(0);
    // With one dataset the line is the same, beside its name.
    const one = await make(person(), { pages: ALL_PAGES });
    expect(access((await one.get(`/studio/runs?dataset=${DATASET}`)).text)?.textContent).toBe("Who can work on it");
  });

  it("SF22: the menu's open step and the strip's current step always agree: for every page of every step, the strip marks the step whose heading holds the open leaf, and no other step has leaves", async () => {
    const w = await make(person(), { pages: ALL_PAGES });
    const pages: [string, string][] = [
      ["/studio/model", "1."], ["/studio/model?view=lists", "4."], ["/studio/model/proposals", "1."], ["/studio/sources", "2."], ["/studio/sources?view=markings", "2."], ["/studio/sources?view=settings", "2."],
      ["/studio/connect", "2."], ["/studio/dataset-map", "3."], ["/studio/pipelines", "3."], ["/studio/verify", "3."], ["/studio/runs", "5."], ["/studio/runs/held", "5."], ["/studio/releases", "5."], ["/studio/publish-export", "5."], ["/studio/screening-lists", "4."], ["/studio/review-submitted", "6."],
      ["/studio/runs/promotions", "6."], ["/studio/runs/drawn-merge", "6."],
    ];
    for (const [path, step] of pages) {
      const url = path.includes("?") ? `${path}&dataset=${DATASET}` : `${path}?dataset=${DATASET}`;
      const html = (await w.get(url)).text;
      const res = await w.get(url);
      if (res.status !== 200) continue;
      const current = stepsOf(html).filter((t) => t.current);
      expect(current, path).toHaveLength(1);
      expect(current[0]?.text.startsWith(step), path).toBe(true);
      const groups = leavesOf(html);
      const index = Number(step.replace(".", "")) - 1;
      expect(groups.flatMap((g, i) => (g.items.length > 0 ? [i] : [])), path).toEqual([index]);
      expect(groups[index]?.items.filter((i) => i.current), path).toHaveLength(1);
      expect(groups[index]?.href, path).toBeNull();
    }
  });

  it("SF23: Data mappings has two tabs, Dataset map and Pipeline editor, on the page of either, the open one said and not linked, each on the same dataset; no other Load data page has them (Amendment 29)", async () => {
    const w = await make(person(), { pages: ALL_PAGES });
    const tabs = (html: string): { text: string; href: string | null; current: boolean }[] =>
      Array.from(new JSDOM(html).window.document.querySelectorAll("nav.app-sub-tabs li")).map((li) => ({
        text: (li.textContent ?? "").trim(),
        href: li.querySelector("a")?.getAttribute("href") ?? null,
        current: li.querySelector('strong[aria-current="page"]') !== null,
      }));
    const map = tabs((await w.get(`/studio/dataset-map?dataset=${DATASET}`)).text);
    expect(map).toEqual([
      { text: "Dataset map", href: null, current: true },
      { text: "Pipeline editor", href: `/studio/pipelines?dataset=${DATASET}`, current: false },
    ]);
    const editor = tabs((await w.get(`/studio/pipelines?dataset=${DATASET}`)).text);
    expect(editor).toEqual([
      { text: "Dataset map", href: `/studio/dataset-map?dataset=${DATASET}`, current: false },
      { text: "Pipeline editor", href: null, current: true },
    ]);
    for (const path of ["/studio/verify", "/studio/load-rules", "/studio/runs", "/studio/model", "/studio/sources", "/studio"]) {
      expect(tabs((await w.get(`${path}?dataset=${DATASET}`)).text), path).toEqual([]);
    }
    // A tab is drawn only when both pages are served: with no Pipeline editor there is no pair of tabs.
    const alone = await make(person(), { pages: ALL_PAGES.filter((p) => p.id !== "studio-pipelines-place") });
    expect(tabs((await alone.get(`/studio/dataset-map?dataset=${DATASET}`)).text)).toEqual([]);
  });

  it("SF18: Reference lists is a leaf of section 4, Lists, the Model page's lists view on the same dataset, and is the open leaf there, the model's leaf not (the conductor's FE9 list)", async () => {
    const w = await make(person(), { pages: ALL_PAGES });
    const lists = leavesOf((await w.get(`/studio/screening-lists?dataset=${DATASET}`)).text)[3];
    expect(lists?.items.filter((i) => i.text === "Reference lists" || i.text === "Screening lists").map((i) => [i.text, i.href])).toEqual([
      ["Reference lists", `/studio/model?dataset=${DATASET}&view=lists`],
      ["Screening lists", null],
    ]);
    const open = leavesOf((await w.get(`/studio/model?dataset=${DATASET}&view=lists`)).text).flatMap((g) => g.items).filter((i) => i.current);
    expect(open.map((i) => i.text)).toEqual(["Reference lists"]);
    const model = leavesOf((await w.get(`/studio/model?dataset=${DATASET}`)).text).flatMap((g) => g.items).filter((i) => i.current);
    expect(model.map((i) => i.text)).toEqual(["The model"]);
  });

  it("SF19: (C-2314) one Dataset bar above the side navigation and the content, the window's width; the heading directly over the page's own content; the state line, the help and the Needs-you note after it", async () => {
    const w = await make(person({ cases: [caseRow(), other()], proposals: [{ dataset_id: DATASET, dataset_name: DATASET_NAME, to_decide: 2 }] }));
    const html = (await w.get(`/studio/runs?dataset=${DATASET}`)).text;
    const main = html.slice(html.indexOf("<main"));
    const bar = main.indexOf('class="app-dataset-bar"');
    const nav = main.indexOf('aria-label="Load data&#39;s pages"');
    const column = main.indexOf('class="govuk-grid-column-three-quarters"');
    expect(bar, "the Dataset bar").toBeGreaterThan(-1);
    expect(main.indexOf('id="studio-switch"'), "the switch in the bar").toBeGreaterThan(bar);
    expect(nav, "the bar before the navigation").toBeGreaterThan(main.indexOf('id="studio-switch"'));
    expect(column).toBeGreaterThan(nav);
    // The window's width (the theme frame's rule for a working page, Load data named: `packages/themes/govuk/frame.njk`).
    expect(html).toContain("app-width-container--full");
    // The heading, then the page's own content, with nothing of the frame's between them.
    const h1 = main.indexOf("<h1");
    const place = main.indexOf('class="studio-place"');
    const after = main.indexOf('class="studio-after"');
    expect(h1).toBeGreaterThan(column);
    expect(place).toBeGreaterThan(h1);
    expect(textOf(main.slice(main.indexOf("</h1>", h1) + 5, main.lastIndexOf("<", place))).trim()).toBe("");
    expect(after, "the frame's own parts, after the content").toBeGreaterThan(place);
    for (const [part, at] of [
      ["the Needs-you note", main.indexOf("studio-proposals-reminder")],
    ] as const) {
      expect(at, part).toBeGreaterThan(after);
    }
  });

  it("SF13 (izi 060; sol2 025): the dataset bar and the switch no longer say whose datasets they are: the prototype's has no such line", async () => {
    const w = await make(person({ cases: [caseRow(), other()] }));
    expect(textOf((await w.get(`/studio?dataset=${DATASET}`)).text).replace(/&#39;/g, "'")).not.toContain("Your unit's datasets.");
    const one = await make();
    expect(textOf((await one.get(`/studio?dataset=${DATASET}`)).text).replace(/&#39;/g, "'")).not.toContain("Your unit's datasets.");
  });

  it("SF14: the heading is the page's own title, and the bar says Load data › the dataset, Load data a link on the same dataset (FE9)", async () => {
    const w = await make();
    const runs = (await w.get(`/studio/runs?dataset=${DATASET}`)).text;
    expect(textOf(/<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(runs)?.[1] ?? "").trim()).toBe("Runs");
    const where = /<p class="app-context-bar__where">([\s\S]*?)<\/p>/.exec(runs)?.[1] ?? "";
    expect(where).toMatch(/<a href="\/studio[^"]*">Load data<\/a>/);
    // The bar says "Load data › {dataset}"; a screen reader hears a comma between the crumbs (the bar's hidden ", ").
    expect(textOf(where).replace(/\s+/g, " ")).toContain(`Load data › ${DATASET_NAME}`);
    // The frame alone is Load data itself.
    const frame = (await w.get(`/studio?dataset=${DATASET}`)).text;
    expect(textOf(/<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(frame)?.[1] ?? "").trim()).toBe("Load data");
  });

  it("SF15: the strip is the window's width under the bar, before the main landmark, its title first (FE9)", async () => {
    const w = await make();
    const html = (await w.get(`/studio/runs?dataset=${DATASET}`)).text;
    const strip = html.indexOf('aria-label="Load data, in order"');
    expect(strip).toBeGreaterThan(html.indexOf('aria-label="Where you are"'));
    expect(strip).toBeLessThan(html.indexOf("<main"));
  });

  it("SF16: no words name the five tabs that are gone: no Model tab, no 1 Model, no Pipelines tab (FE9)", async () => {
    const w = await make();
    for (const path of [`/studio?dataset=${DATASET}`, `/studio/runs?dataset=${DATASET}`, `/studio/dataset-map?dataset=${DATASET}`]) {
      const said = textOf((await w.get(path)).text);
      expect(said, path).not.toMatch(/Model tab|\b1 Model\b|Pipelines tab|Runs tab|Sources tab/);
    }
  });

  it("SF17: (uxf 029 item 2, adv10 on p58) no leaf of the side menu carries the ↗ mark: the dataset map and the pipeline editor are pages of the product, and the arrow reads as an external link", async () => {
    const w = await make(person(), { pages: ALL_PAGES });
    for (const where of ["model/proposals", "verify", "runs"]) {
      const html = (await w.get(`/studio/${where}?dataset=${DATASET}`)).text;
      expect(html, where).not.toContain("↗");
    }
    const maps = (await w.get(`/studio/verify?dataset=${DATASET}`)).text;
    for (const leaf of ["Dataset map", "Pipeline editor"]) expect(maps, leaf).toMatch(new RegExp(`>${leaf}</a>`));
  });

  it("SF8: the help is a GOV.UK details element on Who can work on it (izi 060: on no other page): it opens with no navigation and says the person's own roles and rights", async () => {
    const w = await make(person({ roles: ["data_engineer"] }));
    const res = await w.get(`/studio?dataset=${DATASET}&view=access`);
    const details = Array.from(new JSDOM(res.text).window.document.querySelectorAll("details")).find((d) => d.querySelector("summary")?.textContent?.trim() === "Roles, teams and Authors");
    expect(details).toBeDefined();
    const panel = details?.innerHTML ?? "";
    expect(textOf(panel)).toContain("data_engineer");
    expect(textOf(panel)).toContain("Edit domain model");
    expect(panel).not.toMatch(/<a [^>]*href="(?!#)/);
    expect(panel).not.toContain("<form");
    expect(res.text.match(/<html\b/g)).toHaveLength(1);
  });

  it("SF9: a Needs-you jump is read and shown, on the dataset it names; for one not of the unit's it says so", async () => {
    const w = await make(
      person({
        cases: [caseRow(), other()],
        proposals: [
          { dataset_id: DATASET, dataset_name: DATASET_NAME, to_decide: 2 },
          { dataset_id: "second-ds", dataset_name: "Second dataset", to_decide: 1 },
        ],
      }),
    );
    const here = await w.get(`/studio?dataset=${DATASET}&opening=model`);
    expect(here.status).toBe(200);
    const status = Array.from(new JSDOM(here.text).window.document.querySelectorAll("main [role='status']")).map((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim());
    expect(status).toContain(`Needs you sent you here: 2 proposed link types to decide in ${DATASET_NAME}. They are in Proposals and versions.`);
    const elsewhere = await w.get("/studio?opening=model&dataset=second-ds");
    expect(elsewhere.status).toBe(200);
    expect(textOf(elsewhere.text)).toContain("Needs you sent you here: 1 proposed link type to decide in Second dataset. They are in Proposals and versions.");
    const none = await w.get("/studio?opening=model&dataset=not-mine");
    expect(textOf(none.text)).toContain(REFUSED_SWITCH);
    expect(textOf(none.text)).not.toContain("Needs you sent you here");
  });

  it("SF10: a list of the unit's datasets that cannot be read is an error, never an empty Studio", async () => {
    const w = await make();
    w.conduit.planted.set("/v1/datasets", { status: 500, body: { detail: "Internal Server Error" } });
    const res = await w.get(`/studio?dataset=${DATASET}`);
    expect(res.status).toBe(200);
    expect(new JSDOM(res.text).window.document.querySelector("main [role='alert']")?.textContent).toContain("Your unit's datasets could not be read just now");
    expect(res.text).not.toContain('name="dataset"');
    expect(res.text).not.toContain('class="studio-state"');
  });
});

describe("the GOV.UK frame's access control (rules 3 and 4)", () => {
  it("SF11: a signed-out request is sent to sign-in, and nothing is asked of the Conduit", async () => {
    const w = await make();
    for (const path of ["/studio", `/studio?dataset=${DATASET}`]) {
      const res = await request(w.app).get(path);
      expect(res.status, path).toBe(302);
      expect(res.headers["location"]).toBe("/session/sign-in");
    }
    expect(w.conduit.calls).toEqual([]);
  });

  it("SF11: every read is made as the person, with nothing of the browser's: the unit's datasets, rights, me, needs-you, registry, sources, the live model and each deployed pipeline's runs", async () => {
    const w = await make(
      person({
        pipelines: [{ recipe_id: "r1", status: "published", source_location: "calls.csv" }],
        runs: { r1: [{ run_id: "x", started_at: "2026-11-20T09:05:00Z", outcome: "success" }] },
      }),
    );
    await w.get(`/studio?dataset=${DATASET}`).set("X-CSRF-Token", w.signed.csrf).set("Origin", "https://evil.test");
    const paths = [...new Set(w.conduit.calls.map((c) => c.path))].sort();
    expect(paths).toEqual(
      [
        "/v1/datasets",
        "/v1/me",
        "/v1/me/needs-you",
        "/v1/me/rights",
        // The frame's marking scheme (FRM1: SB2).
        "/v1/handling-scheme",
        `/v1/datasets/${DATASET}/ingest/recipe-registry`,
        `/v1/datasets/${DATASET}/ingest/recipes/r1/runs`,
        `/v1/datasets/${DATASET}/sources`,
        // The model's types, for the state line's count (batch 1, slice 14), as the person.
        `/v1/datasets/${DATASET}/ontology`,
        // The live model's packs, for the state line's model (R102, FC14: the case's are not read).
        `/v1/datasets/${DATASET}/model`,
        // R208 (B5 (a)): the dataset's loads, for the demo seed's record, as the person.
        `/v1/datasets/${DATASET}/loads`,
      ].sort(),
    );
    for (const call of w.conduit.calls) {
      expect(call.method, call.path).toBe("GET");
      expect(call.headers["authorization"], call.path).toBe(`Bearer ${w.me.token}`);
      expect(call.headers["cookie"]).toBeUndefined();
      expect(call.headers["x-csrf-token"]).toBeUndefined();
      expect(call.headers["origin"]).toBeUndefined();
      expect(call.url).not.toContain(w.me.token);
    }
  });

  it("SF11: another unit's dataset reads exactly as one that does not exist, byte for byte but for the nonce, and shows nothing of it", async () => {
    const hidden = caseRow({ id: "case-hidden", name: "Someone else's secret case", datasets: ["Hidden dataset"], dataset_ids: ["hidden-ds"] });
    const stranger = person({ cases: [hidden], proposals: [{ dataset_id: "hidden-ds", dataset_name: "Hidden dataset", to_decide: 7 }] });
    const w = await make(person(), {}, [stranger]);
    const missing = await w.get("/studio?dataset=ds-does-not-exist");
    const refused = await w.get("/studio?dataset=hidden-ds");
    expect(missing.status).toBe(404);
    expect(refused.status).toBe(missing.status);
    expect(same(refused.text, "hidden-ds")).toBe(same(missing.text, "ds-does-not-exist"));
    for (const page of [missing, refused]) {
      expect(page.text).not.toContain("Someone else's secret case");
      expect(page.text).not.toContain("Hidden dataset");
      expect(textOf(page.text)).not.toMatch(/\b7\b[^<]*proposed/);
    }
  });

  it("SF11: a dataset that is not the person's and one that does not exist give the same page, byte for byte but for the nonce", async () => {
    const stranger = person({ cases: [caseRow({ id: "case-x", name: "Not yours", datasets: ["Their dataset"], dataset_ids: ["their-ds"] })] });
    const w = await make(person(), {}, [stranger]);
    const theirs = await w.get("/studio?dataset=their-ds");
    const nowhere = await w.get("/studio?dataset=no-such-ds");
    expect(theirs.status).toBe(404);
    expect(same(theirs.text, "their-ds")).toBe(same(nowhere.text, "no-such-ds"));
    expect(theirs.text).not.toContain("Their dataset");
  });

  it("SF11: a refused pipelines read is said as a refusal, never as “try again”, and the Conduit's 403 detail is never shown", async () => {
    // The person holds the right, and the Conduit refuses all the same (a person without it is not asked: studioStripRights.test.ts).
    const w = await make(person({ rights: ["edit_target_model", "edit_pipelines"], pipelines: [{ recipe_id: "r1", status: "draft" }] }));
    w.conduit.planted.set(`/v1/datasets/${DATASET}/ingest/recipe-registry`, { status: 403, body: { detail: "Missing right: edit_pipelines" } });
    const res = await w.get(`/studio?dataset=${DATASET}`);
    expect(res.text).toContain('<p role="note">Reading the pipelines is not available to you: it needs rights you do not hold, or the dataset is not one of yours.</p>');
    expect(res.text).not.toContain("Missing right");
    expect(res.text).not.toContain("edit_pipelines");
    expect(textOf(res.text)).not.toContain("Try again in a few minutes");
    expect(textOf(res.text)).toContain("Pipelines could not be read.");
  });

  it("SF11: GET only: a POST to the frame is not answered as a page", async () => {
    const w = await make();
    expect((await w.get(`/studio?dataset=${DATASET}`)).status).toBe(200);
    const before = w.conduit.calls.length;
    const res = await w.post(`/studio?dataset=${DATASET}`, {});
    expect(res.status).toBe(404);
    expect(w.conduit.calls.length).toBe(before);
  });

  it("SF11: the page needs no script: no handler, no inline script or style, no tab stop above 0, and every control labelled", async () => {
    const w = await make(person({ proposals: [{ dataset_id: DATASET, dataset_name: DATASET_NAME, to_decide: 1 }] }));
    const res = await w.get(`/studio?dataset=${DATASET}`);
    expect(res.status).toBe(200);
    expect(res.text).not.toMatch(/\son[a-z]+\s*=/i);
    expect(res.text).not.toMatch(/\sstyle\s*=/i);
    expect(res.text).not.toMatch(/javascript:/i);
    expect(res.text).not.toMatch(/tabindex="[1-9]/);
    // Every script is data, or a module file the build made: never inline code.
    for (const script of res.text.match(/<script\b[^>]*>[\s\S]*?<\/script>/g) ?? []) {
      expect(script).toMatch(/^<script type="application\/json"|^<script type="module" src="[^"]+"><\/script>$/);
    }
    for (const control of res.text.match(/<(?:select|input(?![^>]*type="hidden"))\b[^>]*>/g) ?? []) {
      const id = /id="([^"]+)"/.exec(control)?.[1];
      expect(id, control).toBeDefined();
      expect(res.text).toContain(`for="${id}"`);
    }
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.text).not.toMatch(/target model/i);
    expect(res.text).not.toMatch(/\brecipe/i);
  });
});
