/**
 * Releases as a list (0.7.6 item 8.15p; the prototype's `R.releases`; scenario RR): the dataset's releases, exported and imported,
 * newest first, as `GET /v1/datasets/{d}/releases` answers the person (item 8.15: under `edit_target_model`, filtered by marking in the
 * release ledger's own query, `withheld` a yes or no).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a release not drawn, a field of it lost, or the order changed                                                -> RR1
 *  - a withheld release said as a count, or not said at all                                                     -> RR2
 *  - a refusal drawn in the route's words, told apart for the right and the dataset, or drawn as "none"          -> RR3
 *  - a failed or unreadable answer drawn as "none" (rule 2)                                                      -> RR4
 *  - the list read more than once, or anything else of releases asked                                            -> RR5
 * Synthetic throughout (rule 9).
 */
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const PAGE = `/studio/releases?dataset=${DATASET}`;
const RELEASES = [
  {
    id: "rel-2", dataset_id: DATASET, direction: "imported", name: "Throw-overs", version: "1.2", recorded_by: "engineer-2", recorded_at: "2026-12-04T10:15:00Z",
    model_version: 4, pipelines: [{ label: "Visit bookings", version: 3 }, { label: "Wing moves", version: 1 }],
    origin: "Imported from the release Throw-overs, version 1.2, exported at domain model version 4", marking: "OFFICIAL",
  },
  {
    id: "rel-1", dataset_id: DATASET, direction: "exported", name: "Throw-overs", version: "1.1", recorded_by: "engineer-1", recorded_at: "2026-11-25T09:00:00Z",
    model_version: null, pipelines: [], origin: "Exported from this deployment", marking: null,
  },
];

const open: World[] = [];
async function make(over: Parameters<typeof person>[0] = {}): Promise<World> {
  const w = await world(person({ releases: { [DATASET]: { releases: RELEASES, withheld: false } }, ...over }), [], { tree: "govuk" });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const table = (html: string): string => /<table class="govuk-table studio-releases-list"[\s\S]*?<\/table>/.exec(html)?.[0] ?? "";
const rowsOf = (html: string): string[][] =>
  [...(/<tbody[\s\S]*?<\/tbody>/.exec(table(html))?.[0] ?? "").matchAll(/<tr class="govuk-table__row">([\s\S]*?)<\/tr>/g)].map((m) =>
    [...(m[1] as string).matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => textOf(c[1] as string).replace(/\s+/g, " ").trim()),
  );

describe("Releases as a list (0.7.6 item 8.15p; Scenario RR)", () => {
  it("RR1: each release the route answers is a row, in its order: name and version, direction, who and when, model, pipelines, origin", async () => {
    const w = await make();
    const res = await w.get(PAGE);
    expect(res.status).toBe(200);
    expect([...table(res.text).matchAll(/<th scope="col" class="govuk-table__header">([^<]*)<\/th>/g)].map((m) => m[1])).toEqual([
      "Release", "Made", "Domain model", "Pipelines", "Where it came from",
    ]);
    expect(rowsOf(res.text)).toEqual([
      ["Throw-overs, version 1.2 Brought in", "Fri 4 Dec, 10:15 UTC, by engineer-2", "Version 4", "Visit bookings (version 3) Wing moves (version 1)", "Imported from the release Throw-overs, version 1.2, exported at domain model version 4"],
      ["Throw-overs, version 1.1 Exported", "Wed 25 Nov, 09:00 UTC, by engineer-1", "Not recorded", "None", "Exported from this deployment"],
    ]);
    // The ledger's own ids and markings are never drawn.
    expect(res.text).not.toMatch(/rel-[12]|OFFICIAL<\/td>/);
    expect(textOf(res.text)).not.toContain("No release has been exported");
  });

  it("RR2: releases left out are said in words, as a yes or no, never how many", async () => {
    const w = await make({ releases: { [DATASET]: { releases: RELEASES.slice(1), withheld: true } } });
    const text = textOf((await w.get(PAGE)).text);
    expect(text).toContain("Some releases are not shown, because they hold a pipeline marked above what you may view.");
    expect(rowsOf((await w.get(PAGE)).text)).toHaveLength(1);
    const none = await make({ releases: { [DATASET]: { releases: [], withheld: true } } });
    const said = textOf((await none.get(PAGE)).text);
    expect(said).toContain("Some releases are not shown");
    expect(said).toMatch(/No release has been exported/);
  });

  it("RR3: a refusal (the right, or the dataset) is one sentence, the same for both, never the route's words and never 'none'", async () => {
    const without = await make({ rights: ALL_RIGHTS.filter((r) => r !== "edit_target_model") });
    const refused = await without.get(PAGE);
    expect(refused.status).toBe(403);
    const said = "Reading the releases is not available to you: it needs rights you do not hold, or the dataset is not one of yours.";
    expect(textOf(refused.text)).toContain(said);
    expect(refused.text).not.toContain("right_required");
    expect(refused.text).not.toContain("<table");
    expect(textOf(refused.text)).not.toContain("No release has been exported");
    // The way to Publish and export stays.
    expect(refused.text).toContain(`href="/studio/publish-export?dataset=${DATASET}">Publish and export</a>`);
  });

  it("RR4: a failed or unreadable answer says the releases could not be read, never that there are none", async () => {
    const failing = await make();
    failing.conduit.failing.add("/releases");
    const res = await failing.get(PAGE);
    expect(res.status).toBe(502);
    expect(textOf(res.text)).toContain("The releases could not be read just now.");
    expect(textOf(res.text)).not.toContain("No release has been exported");
    const garbled = await make({ releases: { [DATASET]: { releases: [{ name: "x" }], withheld: false } } });
    const bad = await garbled.get(PAGE);
    expect(bad.status).toBe(502);
    expect(textOf(bad.text)).toContain("The releases could not be read just now.");
  });

  it("RR-P1 (hand-off 058 part 1; D-052; v9's Releases): the newest exported release is offered Promote … to live, wired to the existing export; a person without its rights is offered none", async () => {
    const w = await make();
    const res = await w.get(`/studio/releases?dataset=${DATASET}`);
    // v9: `<a class='btn' data-go='promote'>Promote Throw-overs 1.2 to live</a>` (its newest, Test). Here the newest exported is 1.1.
    const button = /<a [^>]*class="govuk-button[^"]*"[^>]*>\s*Promote Throw-overs 1\.1 to live\s*<\/a>/.exec(res.text)?.[0] ?? "";
    expect(button).toContain(`href="/studio/publish-export?dataset=${DATASET}&amp;name=Throw-overs&amp;version=1.1&amp;export=1"`);
    expect(button).not.toContain("govuk-button--secondary");
    expect(textOf(res.text)).toContain("A release moves between installs as a file");
    expect(textOf(res.text)).not.toContain("not offered yet");
    const noExport = await make({ rights: ["edit_target_model", "edit_pipelines"] });
    expect((await noExport.get(`/studio/releases?dataset=${DATASET}`)).text).not.toMatch(/class="govuk-button[^"]*"[^>]*>\s*Promote /);
  });

  it("RR5: the list is read once, as the person, and nothing else of releases is asked", async () => {
    const w = await make();
    await w.get(PAGE);
    expect(w.conduit.calls.filter((c) => c.path.includes("release")).map((c) => [c.method, c.path])).toEqual([["GET", `/v1/datasets/${DATASET}/releases`]]);
  });
});
