/**
 * Training a dataset's probable-match weights (0.7.6 item P.C p; ADR-021 Amendment 2; D-194: built to the drawn Load data pages' pattern,
 * using only what the merged back end offers). A view of Load data's Probable-match rules page (`&type=<type>&train=1`): where the
 * dataset stands against the floor (500 records, 10,000 compared pairs: "this dataset has N of the 500 records needed"), the type's trained
 * versions with what each learned said in words, a holder of Edit matching rules training a new one and, once shown how many links
 * publishing it would add and take away, publishing it; never the person who trained it. Everything is read and done as the person and
 * the Conduit authorises each (rules 3 and 4); actions a person's rights do not allow are not drawn (D-225, D-229).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the floor, the versions or what each learned not said in words, or the library unnamed                  -> PT1
 *  - a count said to a reader who may not see every record, or the page drawn for someone the read refused   -> PT2
 *  - Train offered without Edit matching rules, or anything but the one train call sent                       -> PT3
 *  - Publish offered before the impact is shown, or without Edit matching rules                              -> PT4
 *  - a publish not sent once, the trainer's own refusal or a published one's not said in the Conduit's words  -> PT5
 *  - a train or a publish posted without the anti-forgery token carried out                                  -> PT6
 *  - the view breaking the every-page rules                                                                   -> PT7
 */
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";
import type { FakeTrained, FakeTypeRules } from "../support/probableMatchConduit.js";
import { checkPage } from "../kit/pageRules.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const LIST = `/studio/model/probable-matches?dataset=${DATASET}`;
const PAGE = `${LIST}&type=Prisoner&train=1`;
const RIGHTS = [...ALL_RIGHTS, "edit_matching_rules"];
const PROPERTIES = ["family_name", "given_names", "date_of_birth"];
const TRAINED: FakeTrained = {
  version: 1, status: "trained", records: 812, pairs: 12_400, prior: 0.0021, trained_by: "bob-2", trained_at: "2026-12-19T09:00:00Z",
  fields: [{ name: "family_name", levels: [{ label: "Exact match", m: 0.91, u: 0.004 }, { label: "Everything else", m: 0.09, u: 0.996 }] }],
  adds: 3, removes: 1,
};
const PRISONER = (over: Partial<FakeTypeRules> = {}): FakeTypeRules => ({
  entity_type: "Prisoner", blocking: ["soundex(family_name)"], comparisons: ["jaro_winkler(family_name)"], properties: PROPERTIES, records: 812, trained: [{ ...TRAINED }], ...over,
});
const OWN_TYPES = { [DATASET]: { entity_types: [{ name: "Prisoner", pole_class: "person", channel: "indigo", shape: "circle", identifiers: [], properties: PROPERTIES.map((name) => ({ name, type: "string" })) }] } };

async function make(over: Partial<Person> = {}, rules: FakeTypeRules[] = [PRISONER()]): Promise<World> {
  const w = await world(person({ id: "alice-1", rights: RIGHTS, ownTypes: OWN_TYPES, ...over } as Partial<Person>), [], { tree: "govuk" });
  w.conduit.matchRules.set(DATASET, rules);
  open.push(w);
  return w;
}
const main = (html: string): string => /<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? html;
const said = (html: string): string => textOf(main(html)).replace(/\s+/g, " ");
const rowsOf = (html: string): string[][] =>
  [...(/<table[^>]*>[\s\S]*?<\/table>/.exec(main(html))?.[0] ?? "").matchAll(/<tr class="govuk-table__row"[^>]*>([\s\S]*?)<\/tr>/g)]
    .map((m) => [...(m[1] as string).matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => textOf(c[1] as string).replace(/\s+/g, " ").trim()))
    .filter((r) => r.length > 0);
const writes = (w: World) => w.conduit.calls.filter((c) => c.method === "POST" && c.path.includes("/training"));
const send = (w: World, fields: [string, string][], csrf?: false) => w.postPairs("/studio/model/probable-matches", fields, csrf);
const TRAIN: [string, string][] = [["dataset", DATASET], ["type", "Prisoner"], ["action", "train"]];
const PUBLISH: [string, string][] = [["dataset", DATASET], ["type", "Prisoner"], ["action", "publish"], ["version", "1"]];

describe("Training probable-match weights (0.7.6 item P.C p; D-194)", () => {
  it("PT1: the floor, each trained version and what it learned are said in words, and the library is named with its version", async () => {
    const w = await make();
    const html = (await w.get(PAGE)).text;
    expect(said(html)).toContain("Train the weights for Prisoner");
    expect(said(html)).toContain("This dataset has 812 records of the 500 needed to train: enough records.");
    expect(said(html)).toContain("Probable matches are scored with Splink 5.0.0.");
    expect(rowsOf(html)).toEqual([
      ["Version", "Status", "Records", "Compared pairs", "Trained", "Published"],
      ["1", "Trained, not yet published", "812", "12,400", "bob-2, 2026-12-19", "Not published"],
    ]);
    // What it learned, in words, for each field: never the library's raw model.
    expect(said(html)).toContain("family_name: Exact match is found in 91% of records that are the same thing and 0.4% of random pairs.");
    expect(main(html)).not.toMatch(/\bm=|\bu=|"m"|"u"/);
    // The list links to it for each type.
    expect(main((await w.get(LIST)).text)).toContain("Train the weights for Prisoner");
  });

  it("PT1b: below the floor the page says how far the dataset is from it, in the Conduit's words", async () => {
    const w = await make({}, [PRISONER({ records: 212, trained: [] })]);
    const html = (await w.get(PAGE)).text;
    expect(said(html)).toContain("This dataset has 212 of the 500 records needed to train.");
    expect(said(html)).toContain("No weights have been trained for Prisoner yet.");
  });

  it("PT2: a reader who may not see every record is told so with no count, and a person the read refused is told which right it needs", async () => {
    // No trained version in the fixture: a version's own record count is the Conduit's to send or not; the floor says none to this reader.
    const w = await make({}, [PRISONER({ whole: false, trained: [] })]);
    const html = (await w.get(PAGE)).text;
    expect(said(html)).toContain("Training needs someone who may see every record of this type in the dataset");
    expect(said(html)).not.toMatch(/\b812\b/);
    const noRead = await make({ rights: RIGHTS.filter((r) => r !== "edit_target_model") });
    const refused = (await noRead.get(PAGE)).text;
    expect(said(refused)).toContain("needs Edit domain model.");
    expect(main(refused)).not.toContain("family_name");
  });

  it("PT3: Train is offered with Edit matching rules alone, and sends the one train call; the new version is said once", async () => {
    const noEdit = await make({ rights: ALL_RIGHTS });
    expect(main((await noEdit.get(PAGE)).text)).not.toContain("Train new weights");
    expect(writes(noEdit)).toEqual([]);
    const w = await make();
    expect(said((await w.get(PAGE)).text)).toContain("Train new weights for Prisoner");
    const res = await send(w, TRAIN);
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(PAGE);
    expect(writes(w).map((c) => c.path)).toEqual([`/v1/datasets/${DATASET}/probable-match-rules/Prisoner/training`]);
    const html = (await w.get(PAGE)).text;
    expect(said(html)).toContain("Version 2 is trained");
    expect(said((await w.get(PAGE)).text)).not.toContain("Version 2 is trained");
    expect(rowsOf(html).map((r) => r[0])).toEqual(["Version", "1", "2"]);
  });

  it("PT3b: training below the floor, or by someone who may not see every record, is the Conduit's refusal in words and nothing is added", async () => {
    const low = await make({}, [PRISONER({ records: 212, trained: [] })]);
    const short = await send(low, TRAIN);
    expect(short.status).toBe(422);
    expect(said(short.text)).toContain("This dataset has 212 of the 500 records needed to train.");
    const part = await make({}, [PRISONER({ whole: false })]);
    const refused = await send(part, TRAIN);
    expect(refused.status).toBe(403);
    expect(said(refused.text)).toContain("Training needs someone who may see every record");
  });

  it("PT4: what publishing would change is shown first; Publish is offered only with it, and only to Edit matching rules", async () => {
    const w = await make();
    const plain = (await w.get(PAGE)).text;
    expect(said(plain)).toContain("See what publishing version 1 would change");
    expect(main(plain)).not.toContain('value="publish"');
    const shown = (await w.get(`${PAGE}&impact=1`)).text;
    expect(said(shown)).toContain("Publishing version 1 would add 3 probable matches and take away 1, at the Balanced threshold, scored with Splink 5.0.0.");
    expect(main(shown)).toContain('value="publish"');
    expect(said(shown)).toContain("Publish version 1");
    const noEdit = await make({ rights: ALL_RIGHTS });
    expect(main((await noEdit.get(`${PAGE}&impact=1`)).text)).not.toContain('value="publish"');
    expect(noEdit.conduit.calls.filter((c) => c.path.includes("/impact"))).toEqual([]);
  });

  it("PT5: a publish is sent once and said; the trainer's own, and one already published, are refused in the Conduit's words", async () => {
    const w = await make();
    const res = await send(w, PUBLISH);
    expect(res.status).toBe(303);
    expect(writes(w).map((c) => c.path)).toEqual([`/v1/datasets/${DATASET}/probable-match-rules/Prisoner/training/1/publish`]);
    const html = (await w.get(PAGE)).text;
    expect(said(html)).toContain("Version 1 is published. Probable matches in this dataset are being scored again with its trained weights (Splink 5.0.0), in the background.");
    expect(rowsOf(html)[1]?.[1]).toBe("Published");
    const again = await send(w, PUBLISH);
    expect(said(again.text)).toContain("This version is the one published already.");
    const own = await make({}, [PRISONER({ trained: [{ ...TRAINED, trained_by: "alice-1" }] })]);
    const refused = await send(own, PUBLISH);
    expect(refused.status).toBe(409);
    expect(said(refused.text)).toContain("You trained this version, so someone else must publish it.");
  });

  it("PT6: a train or a publish posted without the anti-forgery token is refused, and nothing is sent", async () => {
    const w = await make();
    expect((await send(w, TRAIN, false)).status).toBe(403);
    expect((await send(w, PUBLISH, false)).status).toBe(403);
    expect(writes(w)).toEqual([]);
  });

  it("PT7: the view keeps the every-page rules", async () => {
    const w = await make();
    for (const url of [PAGE, `${PAGE}&impact=1`]) await checkPage({ html: (await w.get(url)).text, url });
  }, 30_000);
});
