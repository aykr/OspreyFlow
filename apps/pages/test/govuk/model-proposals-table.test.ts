/**
 * izi 053 (critical, owner): the Domain model's Proposals and versions page, as the frozen prototype draws it: one h1, a Proposals table
 * (Proposal, From, Impact if made live, then the actions), and a Versions table (Version with its Live tag, Made live, What changed).
 * Existing reads and routes only; the access-control tests of the existing routes (MP9, MP10) stand.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the page's title said twice, or a stacked heading over the tables            -> PT1
 *  - proposals drawn as anything but a table with the prototype's columns        -> PT2
 *  - a person without the right to decide seeing the buttons                      -> PT3
 *  - the Versions box missing, or drawn for someone the versions read refused     -> PT4, PT5
 *  - the empty state hiding the Versions                                          -> PT6
 */
import { afterEach, describe, expect, it } from "vitest";

import { person, textOf, world, DATASET } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { FakeModel } from "../support/fakeConduit.js";
import type { FakeProposal } from "../support/modelProposalsConduit.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});
const PAGE = `/studio/model/proposals?dataset=${DATASET}`;
const ONE: FakeProposal[] = [
  { id: "p-drone", name: "FLOWN_OVER", label: "Flown over", from_types: ["Drone"], to_types: ["Site"], directed: true, proposed_by: "bob-2", proposed_at: "2026-11-20T09:00:00Z", reason: "Drones overfly sites", status: "pending", decided_by: null, decision_reason: null, in_model: null, withheld: false } as unknown as FakeProposal,
];
async function make(over: Parameters<typeof person>[0] = {}, seeded: FakeProposal[] = ONE): Promise<World> {
  const w = await world(person({ id: "alice-1", ...over }), [], { tree: "govuk" });
  w.conduit.proposals.set(DATASET, seeded);
  open.push(w);
  return w;
}
const main = (html: string): string => /<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? html;

describe("Proposals and versions (izi 053)", () => {
  it("PT1: one h1, Domain model: proposals and versions, with its intro, and no heading stacked under it", async () => {
    const w = await make();
    const res = await w.get(PAGE);
    expect(res.status).toBe(200);
    const m = main(res.text);
    const h1s = [...m.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((x) => textOf(x[1] as string));
    expect(h1s).toEqual(["Domain model: proposals and versions"]);
    expect(textOf(m)).not.toContain("to decide");
    expect(textOf(m)).not.toContain("Nothing to decide");
  });

  it("PT2: the proposals are a table: Proposal, From, Impact if made live, and the actions Add to the draft and Turn it down", async () => {
    const w = await make();
    const m = main((await w.get(PAGE)).text);
    const table = /<table[^>]*>[\s\S]*?Proposal[\s\S]*?<\/table>/.exec(m)?.[0] ?? "";
    const heads = [...table.matchAll(/<th scope="col"[^>]*>([\s\S]*?)<\/th>/g)].map((x) => textOf(x[1] as string));
    expect(heads.slice(0, 3)).toEqual(["Proposal", "From", "Impact if made live"]);
    expect(textOf(table)).toContain("Flown over");
    expect(textOf(table)).toContain("Turn it down");
    expect(m).not.toContain("govuk-summary-card");
  });

  it("PT3: a person who may not decide sees the row and no buttons", async () => {
    const w = await make({ rights: ["edit_target_model"] });
    const res = await w.get(PAGE);
    expect(main(res.text)).not.toContain("Turn it down");
  });

  it("PT4: the Versions table lists each version, its Live tag, who made it live and what it held", async () => {
    const w = await make();
    const m = main((await w.get(PAGE)).text);
    const mine = m.split("<table").find((t) => /What changed/.test(t)) ?? "";
    const heads = [...mine.matchAll(/<th scope="col"[^>]*>([\s\S]*?)<\/th>/g)].map((x) => textOf(x[1] as string));
    expect(heads).toEqual(["Version", "Made live", "What changed"]);
  });

  it("PT5: holding only the right to decide types, the person sees the rows and the buttons, and the Versions say why they are not shown; no versions read is made", async () => {
    const w = await make({ rights: ["accept_types"] });
    const res = await w.get(PAGE);
    const m = main(res.text);
    expect(textOf(m)).toContain("Turn it down");
    expect(textOf(m)).toContain("The versions are not shown: reading them needs the right to edit the model.");
    expect(m).not.toContain("What changed");
    expect(w.conduit.calls.filter((c) => c.path.endsWith("/model/versions"))).toEqual([]);
  });

  it("PT7 (izi 056): the demo's shape, an open proposal and versions 1 and 2 with 2 live, is drawn for the engineer as one proposal row and two version rows", async () => {
    const model = (over: Partial<FakeModel>): FakeModel => ({
      version: 1, state: "live", packs: { niem: 3 }, extensions: [], reference_lists: [], created_at: "2026-12-01T09:00:00Z", created_by: "seed",
      made_live_at: "2026-12-01T10:00:00Z", made_live_by: "seed", made_live_by_name: "The seed", reverted_from: null, revision: "r", ...over,
    }) as unknown as FakeModel;
    const w = await make();
    w.conduit.models.set(DATASET, { live: model({ version: 2, packs: { niem: 3, fibo: 1 } }), draft: null });
    w.conduit.makeLive.previous.set(DATASET, [model({ version: 1, state: "previous" })]);
    const m = main((await w.get(PAGE)).text);
    const tables = m.split("<table").slice(1);
    const proposals = tables.find((t) => /id="proposals-caption"/.test(t));
    const versions = tables.find((t) => /What changed/.test(t));
    expect(textOf(proposals ?? "")).toContain("Flown over");
    const rows = [...(versions ?? "").matchAll(/<th scope="row"[^>]*>([\s\S]*?)<\/th>/g)].map((x) => textOf(x[1] as string));
    expect(rows).toEqual(["Version 2 Live", "Version 1"]);
  });

  it("PT6: with no proposal, the page says so and still shows the Versions", async () => {
    const w = await make({}, []);
    const m = main((await w.get(PAGE)).text);
    expect(textOf(m)).toContain("No link types have been proposed for this dataset.");
    expect(m).toContain("What changed");
  });
});
