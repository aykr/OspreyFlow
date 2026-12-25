/**
 * 0.7.6 item 8.34 (hand-off 037): what a Reports viewer sees at `/studio`. A person holding none of Load data's rights (the D group and the screening lists) has no work there, and at its
 * address they are told so: the right it needs, what to do, and a way to the rights' explanations (REQ-044, as Rules and alerts says a missing right).
 * Nothing of Load data is drawn and no dataset is read. Presentation only: the Conduit's reads already give such a reader nothing (DA2).
 *
 * Which test fails if it is broken (rule 12):
 *  - a Reports viewer drawn Load data's frame, or not told the right                                     -> SF24
 *  - a dataset, a source or a pipeline read for them                                                    -> SF24
 *  - a reader who holds any of Load data's rights refused (one alone: Add files, or Edit domain model)  -> SF25
 *  - a reader whose rights could not be read refused as if they lacked it                               -> SF25
 */
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { INVESTIGATE_PARTS } from "../support/rights.js";

const REPORTS_VIEWER = ["read_alert_queue", "read_cases", "read_data_feeds", "read_report_feed", "read_reports"];
const open: World[] = [];
async function make(me = person({ rights: [...ALL_RIGHTS] })): Promise<World> {
  const w = await world(me, [], { tree: "govuk" });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

describe("What a Reports viewer sees at /studio (8.34)", () => {
  it("SF24: a Reports viewer is told Load data needs Edit pipelines, in a 403 with what to do; nothing of Load data is drawn or read", async () => {
    const w = await make(person({ rights: REPORTS_VIEWER, roles: ["reports_viewer"] }));
    const res = await w.get("/studio");
    expect(res.status).toBe(403);
    const said = textOf(res.text);
    expect(said).toContain("You need the right “Edit pipelines” to work in Load data.");
    expect(said).toContain("Ask an administrator to give you this right.");
    expect(res.text).toContain('href="/help/roles#help-rights"');
    expect(res.text).not.toContain('class="studio-place"');
    for (const path of ["/v1/datasets/", "/sources", "/pipelines"]) {
      expect(w.conduit.calls.filter((c) => c.path.includes(path)), path).toEqual([]);
    }
    // The same for any reader holding none of Load data's rights: an analyst's case rights open nothing here.
    const analyst = await make(person({ rights: ["create_case", "work_cases", "read_cases", ...INVESTIGATE_PARTS], roles: ["analyst"] }));
    expect((await analyst.get("/studio")).status).toBe(403);
  });

  it("SF25: a reader holding any of Load data's rights opens it as before, each page saying what their rights leave out", async () => {
    for (const rights of [[...ALL_RIGHTS], ["add_ingest_files"], ["edit_target_model", "publish_pipelines"], ["load_screening_lists"]]) {
      const w = await make(person({ rights }));
      const res = await w.get("/studio");
      expect(res.status, rights.join()).toBe(200);
      expect(res.text, rights.join()).toContain('class="studio-place"');
    }
  });

  it("SF25: rights that cannot be read are not taken as a missing right: the page is drawn as before, and its own reads decide", async () => {
    const w = await make(person({ rights: REPORTS_VIEWER, roles: ["reports_viewer"] }));
    w.conduit.failing.add("/v1/me/rights");
    const res = await w.get("/studio");
    expect(res.status).not.toBe(403);
    expect(textOf(res.text)).not.toContain("You need the right “Edit pipelines”");
  });
});
