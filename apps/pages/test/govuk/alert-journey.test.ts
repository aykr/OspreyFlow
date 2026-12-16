/**
 * Group 5 (0.7.5), the journey from an alert to the graph (the plan's "The journey from an alert to the graph"; ADR-130's explanation),
 * through the kit. The recording is the seed's shape: one composite alert over six items (the coordinator, their number, the device it
 * was found on, Yard 04, the throw-over and the grey van), seven links on the rule's path between them, and one more link to the Alert
 * node itself, which is not the path.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - Show on the graph sending the items alone, or counting the Alert's own link as the path                       -> JN1, JN2
 *  - the alert page not saying what it brings, with the counts, before anything is written                        -> JN1
 *  - the graph not opening with the alert's line, or the dock not opening on the alert's window                    -> JN2
 *  - the Inspector not carrying why, the rule and when                                                              -> JN2
 *  - Clear not dropping the context, or a context shown to someone who did not come from the alert                 -> JN3
 *  - the timeline not lighting the alert's events (sent in the form, not the address), or lighting any other               -> JN5
 *  - Add to a dossier not offering the alert as the note, or offering it to a graph that did not come from an alert  -> JN6
 *  - the journey reading anything the alert's own page does not (no new read)                                     -> JN4
 */
import { afterEach, describe, expect, it } from "vitest";

import { closeAll, openPage } from "../kit/page.js";
import { ADD, ALERT, composite } from "./alertJourneyWorld.js";
import { follow, submit } from "../kit/scriptsOff.js";
import { request } from "../support/http.js";

afterEach(closeAll);


const said = (text: string): string => text.replace(/\s+/g, " ");

describe("group 5: the journey from an alert to the graph", { timeout: 60_000 }, () => {
  it("JN1: the alert page says what Show on the graph brings, with the counts, and writes nothing; its button sends the items and the path's links, not the Alert's own", async () => {
    const page = await openPage(ALERT, { recording: composite() });
    const asked = await follow(page, "Show on the graph");
    expect(said(asked.text)).toContain("It brings 6 items and 7 links: what matched, the steps of the rule between them, and the record it came from.");
    expect(said(asked.text)).toContain("adds these 6 items and 7 links to the case's graph, which everyone working on this case shares");
    expect(asked.conduit.sent).toEqual([]);
    const shown = await submit(asked, { button: "Show on the graph" }, {});
    const writes = shown.conduit.sent.filter((s) => s.request === ADD).map((s) => JSON.parse(s.body));
    expect(writes).toEqual([{ node_ids: ["n-person", "n-phone", "n-device", "n-yard", "n-throw", "n-van"], link_ids: ["e1", "e2", "e3", "e4", "e5", "e6", "e7"] }]);
  });

  it("JN2: the graph opens with the alert's line over the canvas, the dock on the alert's window, and the Inspector saying why, the rule and when", async () => {
    const page = await openPage(ALERT, { recording: composite() });
    const asked = await follow(page, "Show on the graph");
    const shown = await submit(asked, { button: "Show on the graph" }, {});
    // The dock's own address: the window of the alert's cited events.
    expect([shown.status, shown.url]).toEqual([200, "/cases/graph?case=case-b9&from=2026-11-28&to=2026-11-30"]);
    const text = said(shown.text);
    expect(text).toContain("From alert Several items · 6 items, 7 links · Clear");
    expect(text).toContain("About this alert");
    expect(text).toContain("Why it was raised");
    expect(text).toContain("The rule");
    expect(text).toContain("Several items");
    expect(text).toContain("When");
    expect(text).toContain("1 December 2026, 09:00 UTC");
    expect(text).toContain("Open the alert");
    // The hand-offs carry the alert's window to the map (the Trail plays it there) and to the timeline: their own addresses.
    const hrefs = [...shown.html.matchAll(/href="([^"]+)"/g)].map((m) => (m[1] as string).replace(/&amp;/g, "&"));
    expect(hrefs).toContain("/cases/map?case=case-b9&graph=now&from=2026-11-28&to=2026-11-30");
    // Analyse is ready on the six items, in the order the alert matched them, by its own chosen-items address.
    expect(hrefs).toContain(
      "/cases/graph?case=case-b9&analyse=connected&choose=n-person&choose=n-phone&choose=n-device&choose=n-yard&choose=n-throw&choose=n-van#analyse",
    );
    expect(text).toContain("How are these connected?");
    // The timeline's hand-off is a form (the alert's event ids go in it, not the address): no event id is in any address.
    expect(hrefs.some((h) => h.includes("ev1") || h.includes("ev2"))).toBe(false);
    expect(shown.html).toContain('name="event" value="ev1"');
  });

  it("JN3: Clear drops the alert's context, and a graph opened without the alert never says it", async () => {
    const page = await openPage(ALERT, { recording: composite() });
    const asked = await follow(page, "Show on the graph");
    const shown = await submit(asked, { button: "Show on the graph" }, {});
    const cleared = await follow(shown, "Clear");
    expect(cleared.url).toBe("/cases/graph?case=case-b9");
    expect(said(cleared.text)).not.toContain("From alert");
    expect(said(cleared.text)).not.toContain("About this alert");
    const plain = await openPage("/cases/graph?case=case-b9", { recording: composite() });
    expect(said(plain.text)).not.toContain("From alert");
  });

  it("JN4: the journey reads nothing the alert page does not: no read of any other route is added to the alert page's own", async () => {
    const page = await openPage(`${ALERT}&show=graph`, { recording: composite() });
    const calls = page.conduit.calls.map((c) => c);
    expect(calls.filter((c) => /^GET /.test(c)).every((c) => /\/v1\/(me|alerts|handling-scheme|investigations)/.test(c))).toBe(true);
  });

  it("JN5: the timeline lights the alert's events among those it already reads: their ids go in the form, never the address, and no other event is lit", async () => {
    const page = await openPage(ALERT, { recording: composite() });
    const asked = await follow(page, "Show on the graph");
    const shown = await submit(asked, { button: "Show on the graph" }, {});
    const timeline = await submit(shown, { button: "Show the alert on the timeline" }, {});
    expect(timeline.url).toBe("/cases/timeline?case=case-b9&view=list&from=2026-11-28&to=2026-11-30");
    expect(timeline.url).not.toContain("ev1");
    const rows = [...timeline.html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => said((m[1] as string).replace(/<[^>]+>/g, " ")));
    const lit = rows.filter((r) => r.includes("From the alert"));
    expect(lit).toHaveLength(2);
    expect(lit.some((r) => r.includes("30 November"))).toBe(true);
    expect(lit.some((r) => r.includes("28 November"))).toBe(true);
    expect(rows.filter((r) => r.includes("29 November") && r.includes("From the alert"))).toEqual([]);
    // Clear drops it: the same page with nothing lit.
    const cleared = await follow(timeline, "Clear");
    expect(said(cleared.text)).not.toContain("From the alert");
  });

  it("JN6: Add to a dossier offers the alert the graph came from as the note, and a graph that did not come from an alert offers none", async () => {
    const page = await openPage(ALERT, { recording: composite() });
    const asked = await follow(page, "Show on the graph");
    const shown = await submit(asked, { button: "Show on the graph" }, {});
    const pick = "/cases/dossiers?case=case-b9&pick=n-person,n-phone";
    const from = await request(shown.app).get(pick).set("Cookie", shown.cookie);
    expect(from.status).toBe(200);
    expect(from.text).toContain("From alert alert-b9-s1");
    expect(said(from.text)).toContain("The coordinator runs the throw-overs");
    // Cleared, the graph no longer says it came from the alert, and neither does the note.
    await request(shown.app).get("/cases/graph?case=case-b9&alert=clear").set("Cookie", shown.cookie);
    const after = await request(shown.app).get(pick).set("Cookie", shown.cookie);
    expect(after.text).not.toContain("From alert");
  });
});
