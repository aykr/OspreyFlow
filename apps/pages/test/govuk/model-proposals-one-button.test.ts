/**
 * Proposals' one button (0.7.6 item 8.18; D-190, hand-off 041, reading 1): v9's row offers "Make version N live" beside "Turn it down".
 * It is the accept form first (the basis and the reason are the person's act, rule 5), and once the type is in the draft, the existing
 * Make live page with that version, which keeps its own gates (its impact, read before anything changes, and the second person the
 * dataset's rule asks for). Two writes through the existing routes; no route of its own; nothing is made live by the button.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the row offering Add to the draft where v9 draws Make version N live, or the version not the next one                 -> OB1
 *  - the form losing the way on to Make live, or not saying what Make live will still ask                                  -> OB2
 *  - anything but {basis, reason} sent, the model made live by the button, or the person not taken to Make live, said once -> OB3
 *  - a refused form forgetting it goes on to Make live                                                                      -> OB4
 *  - Make version N live offered to someone who may not open Make live                                                     -> OB5
 */
import { afterEach, describe, expect, it } from "vitest";

import { person, textOf, world, DATASET } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { FakeProposal } from "../support/modelProposalsConduit.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});
const PAGE = `/studio/model/proposals?dataset=${DATASET}`;
const MAKE_LIVE = `/studio/model?dataset=${DATASET}&view=make-live`;
const ONE: FakeProposal[] = [
  { id: "p-drone", name: "FLOWN_OVER", label: "Flown over", from_types: ["Drone"], to_types: ["Site"], directed: true, proposed_by: "bob-2", proposed_at: "2026-11-20T09:00:00Z", reason: "Drones overfly sites", status: "pending", decided_by: null, decision_reason: null, in_model: null, withheld: false } as unknown as FakeProposal,
];
async function make(over: Parameters<typeof person>[0] = {}): Promise<World> {
  const w = await world(person({ id: "alice-1", ...over }), [], { tree: "govuk" });
  w.conduit.proposals.set(DATASET, ONE.map((p) => ({ ...p })));
  open.push(w);
  return w;
}
const main = (html: string): string => /<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? html;
const linksOf = (html: string): { text: string; href: string }[] =>
  [...main(html).matchAll(/<td class="govuk-table__cell"><a class="govuk-link" href="([^"]+)"[^>]*>([^<]+)<\/a>(?:<br><a class="govuk-link" href="([^"]+)"[^>]*>([^<]+)<\/a>)*/g)].flatMap((m) => {
    const all = [...(m[0] as string).matchAll(/href="([^"]+)"[^>]*>([^<]+)<\/a>/g)];
    return all.map((a) => ({ href: (a[1] as string).replace(/&amp;/g, "&"), text: a[2] as string }));
  });
const formOf = (html: string): string => /<form method="post" action="\/studio\/model\/proposals"[\s\S]*?<\/form>/.exec(main(html))?.[0] ?? "";
const accepts = (w: World) => w.conduit.calls.filter((c) => c.method === "POST" && c.path.endsWith("/model/proposals/p-drone/accept"));
const madeLive = (w: World) => w.conduit.calls.filter((c) => c.method === "POST" && c.path.endsWith("/model/make-live"));

describe("Proposals' one button (0.7.6 item 8.18; D-190)", () => {
  it("OB1: a proposal to decide offers Make version N live, the next version, and Turn it down; not Add to the draft", async () => {
    const w = await make();
    const links = linksOf((await w.get(PAGE)).text);
    expect(links.map((l) => l.text.replace(/\d+/, "N"))).toEqual(["Make version N live…", "Turn it down…"]);
    expect(links[0]?.href).toBe(`${PAGE}&proposal=p-drone&decide=accept&then=live`);
  });

  it("OB2: it opens the accept form, with its basis and reason, the way on to Make live, and what Make live still asks", async () => {
    const w = await make();
    const html = (await w.get(`${PAGE}&proposal=p-drone&decide=accept&then=live`)).text;
    const form = formOf(html);
    expect(form).toContain('<input type="hidden" name="then" value="live">');
    expect(form).toContain('name="basis"');
    expect(form).toContain('name="reason"');
    expect(textOf(form)).toContain("Add to the draft and go on to Make live");
    expect(textOf(form)).toContain("Next, Make live shows what changes before anything does, and asks for a second person where this dataset's rule needs one.");
  });

  it("OB3: sent, the Conduit is told {basis, reason} alone, nothing is made live, and the person is taken to Make live, which says it was added once", async () => {
    const w = await make();
    const res = await w.post("/studio/model/proposals", { dataset: DATASET, proposal: "p-drone", decide: "accept", then: "live", basis: "direct", reason: "Seen on the wing cameras" });
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(MAKE_LIVE);
    expect(accepts(w).map((c) => JSON.parse(c.body as string))).toEqual([{ basis: "direct", reason: "Seen on the wing cameras" }]);
    expect(madeLive(w)).toEqual([]);
    const page = await w.get(MAKE_LIVE);
    expect(textOf(main(page.text))).toContain("Flown over added to the draft model");
    expect(textOf(main((await w.get(MAKE_LIVE)).text))).not.toContain("added to the draft model:");
    // The list itself does not say it a second time.
    expect(textOf(main((await w.get(PAGE)).text))).not.toContain("added to the draft model:");
  });

  it("OB4: a form refused for its missing reason keeps the way on to Make live", async () => {
    const w = await make();
    const res = await w.post("/studio/model/proposals", { dataset: DATASET, proposal: "p-drone", decide: "accept", then: "live", basis: "direct", reason: "" });
    expect(res.status).toBe(422);
    expect(formOf(res.text)).toContain('<input type="hidden" name="then" value="live">');
    expect(accepts(w)).toEqual([]);
  });

  it("OB5: a person who may decide types but not edit the model is offered Add to the draft, as before, and is never sent to Make live", async () => {
    const w = await make({ rights: ["accept_types"] });
    const links = linksOf((await w.get(PAGE)).text);
    expect(links.map((l) => l.text)).toEqual(["Add to the draft…", "Turn it down…"]);
    const res = await w.post("/studio/model/proposals", { dataset: DATASET, proposal: "p-drone", decide: "accept", then: "live", basis: "direct", reason: "Seen" });
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(PAGE);
  });
});
