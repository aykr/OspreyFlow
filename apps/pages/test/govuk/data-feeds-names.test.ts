/**
 * Hand-off sol 007, p41 (sweep, 13 December 2026): the Data feeds table drew a feed's file name with the markdown backticks the pipeline's
 * name is stored with. Which test fails if the invariant is broken (rule 12): a backtick left in a drawn feed name -> DFN1 (planted with the
 * real shape: a name as the demo's pipelines hold it, "Load `pid_anr_cameras.csv`", through the real `feedRows`).
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { closeAll, openPage } from "../kit/page.js";

import { feedRows } from "../../server/views/dataFeedsWords.js";

const feed = (label: string): Parameters<typeof feedRows>[0][number] => ({ label, schedule: null, nextRun: null, paused: false, flagged: false, lastRun: null }) as never;

describe("data feed names (hand-off 007, p41)", () => {
  it("DFN1: no backtick is drawn in a feed's name, the file's name stays", () => {
    const rows = feedRows([feed("Load `pid_anr_cameras.csv`"), feed("Establishment plan (estates)")]);
    expect(rows.map((r) => r.label)).toEqual(["Load pid_anr_cameras.csv", "Establishment plan (estates)"]);
  });

  it("DFN2 (hand-off 021): a pipeline's name and its sentence are two parts, never one run together", () => {
    // The shape the demo's pipelines hold: a name, a full stop and a sentence.
    const [row] = feedRows([feed("Establishment plan (estates). One row per place: its name, region and capacity.")]);
    expect(row?.title).toBe("Establishment plan (estates)");
    expect(row?.blurb).toBe("One row per place: its name, region and capacity.");
    // A name with no sentence is the name alone.
    const [alone] = feedRows([feed("Visit bookings")]);
    expect([alone?.title, alone?.blurb]).toEqual(["Visit bookings", ""]);
  });

  it("DFN5 (sol 037; hand-off 086): no backtick is drawn in a cell either; a failed run is v9's Failed tag, its words Load data's", () => {
    // The shape a failed run is stored in: the Conduit's sentence names the file in markdown backticks.
    const failed = { ...feed("Load `pid_anr_cameras.csv`"), lastRun: { outcome: "failed", withheld: false, itemsAdded: null, itemsChanged: null, startedAt: "2026-11-30T06:00:00Z", finishedAt: "2026-11-30T06:01:00Z" } } as never;
    const [row] = feedRows([failed]);
    const cells = [row?.runs, row?.lastRun, row?.items.text, row?.state?.text].join(" ");
    expect(cells).not.toContain("`");
    expect(row?.state).toEqual({ text: "Failed on 30 Nov", kind: "bad" });
  });

  it("DFN3 (hand-off 030, p41): a file in a feed's name is drawn as code, not as backticks", () => {
    const [row] = feedRows([feed("Load `pid_anr_cameras.csv` into events")]);
    expect(row?.titleHtml).toBe("Load <code>pid_anr_cameras.csv</code> into events");
    expect(feedRows([feed("A <b>name</b> with `x<y`")])[0]?.titleHtml, "markup in a name is escaped").toBe("A &lt;b&gt;name&lt;/b&gt; with <code>x&lt;y</code>");
  });

  it("DFN4 (hand-off 086, v9's columns): a run's items added and changed are one count; withheld is v9's Not shown; none run is Not run yet", () => {
    const run = { outcome: "succeeded", withheld: false, itemsAdded: 1000, itemsChanged: 204, startedAt: "2026-11-24T06:00:00Z", finishedAt: "2026-11-24T06:00:00Z" };
    const [row] = feedRows([{ ...feed("Load"), schedule: "every week on Monday", lastRun: run } as never]);
    expect([row?.runs, row?.items, row?.state]).toEqual(["Every week on Monday", { text: "1,204", notShown: false }, { text: "Ran", kind: "good" }]);
    const [held] = feedRows([{ ...feed("Load"), lastRun: { ...run, withheld: true, itemsAdded: null, itemsChanged: null } } as never]);
    expect(held?.items).toEqual({ text: "Not shown: the source is above your clearance", notShown: true });
    const [none] = feedRows([feed("Load")]);
    expect([none?.runs, none?.lastRun, none?.items.text, none?.state]).toEqual(["Run by hand", "Not run yet", "—", null]);
  });
});

afterEach(closeAll);

describe("a caption that repeats the heading is for a screen reader alone (hand-off 030, p31 and p41)", () => {
  it("CAP1: Data feeds draws its caption hidden (the Boards list: boards.test.ts BD1), and still have one", async () => {
    for (const [path, recording] of [["/reports/data-feeds?case=case-wing", "reports-data-feeds"]] as const) {
      const doc = new JSDOM((await openPage(path, { recording })).html).window.document;
      const caption = doc.querySelector("main table caption");
      expect(caption, path + " has a caption").not.toBeNull();
      expect(caption?.className, path + ": drawn once, the heading's").toContain("govuk-visually-hidden");
    }
  });
});
