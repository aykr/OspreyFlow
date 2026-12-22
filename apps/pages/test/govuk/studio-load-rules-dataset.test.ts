/**
 * p58 Load rules, fitted to the frozen prototype v9 (`loaddata.html`'s `rules` page, "Pattern: list with settings"; hand-off 054;
 * ADR-161), on the dataset's own load rules (0.7.6 item 8.13; ADR-140 Amendment 31: `GET` and `PUT /v1/datasets/{id}/load-rules`).
 * v9 draws: the heading "Load rules"; the intro "What happens to rows that don't fit, and when two records are the same thing."; and
 * four settings, each a row with its words and a Change: Rows that don't fit; Same thing in two records; A row that disappears from the
 * source; Most rows a run may change. A Change opens one form for the four; Save sends the Conduit's own body, and says what it was told.
 * The rules that judge a pipeline's loads (item 5.12) stay below them, an addition v9 does not draw (named in the report).
 *
 * Which test fails if it is broken (rule 12):
 *  - v9's intro, or one of the four settings, in other words or order, or a setting without its Change          -> LD1
 *  - the words of the other values (hold, strict, broad, withdraw, no limit)                                      -> LD2
 *  - the form not holding what is stored, or its controls not radios and a number field                          -> LD3
 *  - a save not exactly the Conduit's body, as the person, with the anti-forgery token, and said once            -> LD4
 *  - a refusal (a number out of bounds, the Conduit's 422, a composite) not said in words with the form kept     -> LD5
 *  - a save offered to a person without Edit pipelines, or sent without its token                                 -> LD6
 *  - the rules of a pipeline gone from the page                                                                    -> LD7
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, textOf as plain, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { RULES, seedDatasetRules, seedLoadRules } from "./loadRulesConduit.js";
import type { FakeDatasetRules } from "./loadRulesConduit.js";

const PIPELINES = [{ recipe_id: "r1", version: 3, status: "published", label: "Calls into events", dataset_id: DATASET }];
const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});
async function make(over: Parameters<typeof person>[0] = {}, rules: Partial<FakeDatasetRules> | null = {}): Promise<World> {
  const w = await world(person({ pipelines: PIPELINES, ...over }), [], { tree: "govuk" });
  seedLoadRules(w.me, "r1", RULES(), null);
  if (rules !== null) seedDatasetRules(w.me, rules);
  open.push(w);
  return w;
}
const LIST = `/studio/load-rules?dataset=${DATASET}`;
const FORM = `${LIST}&view=settings`;
const doc = (html: string): Document => new JSDOM(html).window.document;
const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const settingsOf = (html: string): { key: string; value: string; change: string | null }[] =>
  Array.from(doc(html).querySelectorAll("#dataset-load-rules .govuk-summary-list__row")).map((row) => ({
    key: text(row.querySelector(".govuk-summary-list__key")),
    value: text(row.querySelector(".govuk-summary-list__value")),
    change: row.querySelector(".govuk-summary-list__actions a")?.getAttribute("href")?.replace(/&amp;/g, "&") ?? null,
  }));
const puts = (w: World) => w.conduit.calls.filter((c) => c.method === "PUT" && c.path.endsWith("/load-rules"));
const place = (html: string): string => /<div class="studio-place">([\s\S]*)<\/div>\s*<div class="studio-after">/.exec(html)?.[1] ?? html;

describe("p58 Load rules as v9 draws them", () => {
  it("LD1: v9's intro and its four settings, in v9's words and order, each with a Change", async () => {
    const w = await make({}, { change_limit: 500 });
    const res = await w.get(LIST);
    expect(res.status).toBe(200);
    expect(text(doc(res.text).querySelector("main"))).toContain("What happens to rows that don't fit, and when two records are the same thing.");
    const rows = settingsOf(res.text);
    expect(rows.map((r) => [r.key, r.value])).toEqual([
      ["Rows that don't fit", "Refuse them and list them in the run"],
      ["Same thing in two records", "Match strictness Balanced"],
      ["A row that disappears from the source", "Keep the item and mark it “no longer in the source”"],
      ["Most rows a run may change", "500. A bigger run stops and asks first."],
    ]);
    for (const r of rows) expect(r.change).toBe(`/studio/load-rules?dataset=${DATASET}&view=settings`);
    expect(doc(res.text).querySelectorAll("h1")).toHaveLength(1);
  });

  it("LD2: the other values are said in words too", async () => {
    const w = await make({}, { unfit_rows: "hold", match_strictness: "broad", vanished_rows: "withdraw", change_limit: null });
    const rows = settingsOf((await w.get(LIST)).text);
    expect(rows.map((r) => r.value)).toEqual([
      "Hold them for a person to decide, and list them in the run",
      "Match strictness Broad",
      "Withdraw the item from the dataset",
      "No limit. A run of any size goes ahead.",
    ]);
    seedDatasetRules(w.me, { match_strictness: "strict" });
    expect(settingsOf((await w.get(LIST)).text)[1]?.value).toBe("Match strictness Strict");
  });

  it("LD3: the form holds what is stored: radios for the three choices, a number for the limit", async () => {
    const w = await make({}, { unfit_rows: "hold", match_strictness: "strict", vanished_rows: "withdraw", change_limit: 1200 });
    const res = await w.get(FORM);
    expect(res.status).toBe(200);
    const d = doc(res.text);
    const checked = (name: string): string[] => Array.from(d.querySelectorAll(`input[type="radio"][name="${name}"]:checked`)).map((i) => (i as HTMLInputElement).value);
    expect(checked("unfit_rows")).toEqual(["hold"]);
    expect(checked("match_strictness")).toEqual(["strict"]);
    expect(checked("vanished_rows")).toEqual(["withdraw"]);
    expect(d.querySelectorAll('input[name="unfit_rows"]')).toHaveLength(2);
    expect(d.querySelectorAll('input[name="match_strictness"]')).toHaveLength(3);
    expect(d.querySelectorAll('input[name="vanished_rows"]')).toHaveLength(2);
    const limit = d.querySelector('input[name="change_limit"]') as HTMLInputElement | null;
    expect(limit?.value).toBe("1200");
    expect(text(d.querySelector(`label[for="${limit?.id}"]`))).toBe("Most rows a run may change");
    expect(text(d.querySelector("#change-limit-hint"))).toContain("Leave it empty for no limit.");
    expect(d.querySelector('input[name="_csrf"]')).toBeTruthy();
  });

  it("LD4: a save is exactly the Conduit's body; said once, and the list says what is now held", async () => {
    const w = await make({}, { change_limit: 500 });
    const res = await w.postPairs("/studio/load-rules", [
      ["dataset", DATASET], ["scope", "dataset"], ["unfit_rows", "hold"], ["match_strictness", "broad"], ["vanished_rows", "withdraw"], ["change_limit", "2500"], ["reason", "Bigger nightly loads"],
    ]);
    expect(res.status).toBe(303);
    expect(puts(w)).toHaveLength(1);
    expect(JSON.parse(puts(w)[0]?.body ?? "{}")).toEqual({ unfit_rows: "hold", match_strictness: "broad", vanished_rows: "withdraw", change_limit: 2500, reason: "Bigger nightly loads" });
    const after = await w.get(res.headers["location"] as string);
    expect(text(doc(after.text).querySelector(".govuk-notification-banner__content"))).toContain("Saved: the load rules are now version 2.");
    expect(settingsOf(after.text)[3]?.value).toBe("2,500. A bigger run stops and asks first.");
    const again = await w.get(LIST);
    expect(doc(again.text).querySelector(".govuk-notification-banner")).toBeNull();
  });

  it("LD4b: an empty limit is no limit (null), and an empty reason is left out", async () => {
    const w = await make({}, { change_limit: 500 });
    await w.postPairs("/studio/load-rules", [["dataset", DATASET], ["scope", "dataset"], ["unfit_rows", "refuse"], ["match_strictness", "balanced"], ["vanished_rows", "keep_and_mark"], ["change_limit", ""], ["reason", ""]]);
    expect(JSON.parse(puts(w)[0]?.body ?? "{}")).toEqual({ unfit_rows: "refuse", match_strictness: "balanced", vanished_rows: "keep_and_mark", change_limit: null });
  });

  it("LD5: a limit that is not a whole number from 1 to 10,000,000, and a Conduit refusal, are said in words, with the form kept", async () => {
    const w = await make({}, { change_limit: 500 });
    for (const bad of ["0", "-3", "1.5", "ten", "10000001"]) {
      const res = await w.postPairs("/studio/load-rules", [["dataset", DATASET], ["scope", "dataset"], ["unfit_rows", "hold"], ["match_strictness", "strict"], ["vanished_rows", "withdraw"], ["change_limit", bad]]);
      expect(res.status, bad).toBe(422);
      const d = doc(res.text);
      expect(text(d.querySelector(".govuk-error-summary__body")), bad).toContain("whole number from 1 to 10,000,000");
      expect(d.querySelectorAll('input[name="unfit_rows"]:checked')[0]?.getAttribute("value"), bad).toBe("hold");
      expect((d.querySelector('input[name="change_limit"]') as HTMLInputElement).value, bad).toBe(bad);
    }
    expect(puts(w)).toHaveLength(0);
    const composite = await make({ datasetKind: "composite" });
    const res = await composite.postPairs("/studio/load-rules", [["dataset", DATASET], ["scope", "dataset"], ["unfit_rows", "refuse"], ["match_strictness", "balanced"], ["vanished_rows", "keep_and_mark"], ["change_limit", "5"]]);
    expect(res.status).toBe(409);
    expect(plain(place(res.text))).toContain("read-only for now");
  });

  it("LD6: no Save for a person without Edit pipelines; a save without the token is refused and sends nothing", async () => {
    const noRight = await make({ rights: ALL_RIGHTS.filter((r) => r !== "edit_pipelines") });
    const res = await noRight.get(FORM);
    expect(doc(res.text).querySelector('form[action="/studio/load-rules"] button[type="submit"]') === null).toBe(true);
    const w = await make({}, { change_limit: 500 });
    const forged = await w.postPairs("/studio/load-rules", [["dataset", DATASET], ["scope", "dataset"], ["unfit_rows", "hold"]], false);
    expect(forged.status).toBeGreaterThanOrEqual(400);
    expect(puts(w)).toHaveLength(0);
  });

  it("LD7: the rules that judge a pipeline's loads stay on the page, below the four settings", async () => {
    const w = await make({}, {});
    const res = await w.get(LIST);
    const html = place(res.text);
    expect(html.indexOf('id="dataset-load-rules"')).toBeGreaterThan(-1);
    expect(html.indexOf('id="dataset-load-rules"')).toBeLessThan(html.indexOf('id="load-rules-list"'));
    expect(plain(html)).toContain("Rules that judge a pipeline's loads");
    expect(plain(html)).toContain("Repeated caller");
  });
});
