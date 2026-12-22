/**
 * Reports › the report canvas, a dossier cited on it, and a block changed (0.7.5 group 6; the plan's row "place, move, resize, cite in a
 * dossier"; the prototype's palette "Dossiers" and a block's Change). Against the owner's seed (`reportsSeed.ts`): "Throw-over weeks"
 * holds the handset dossier as its fourth block and a calls block that carries the withheld-source note for an analyst; "Wing F visits"
 * is the draft.
 *
 * No new read and no new route: the dossiers list is `GET …/dossiers` (the read the Trends page's Cite makes) and the block is the
 * canvas's own `POST …/blocks` with source `dossier`. A block of an event or an item cannot be cited in a dossier on any route the
 * Conduit has today (a saved result is a connection, a query or a trend), so the group 6 report asks the owner for one; nothing here
 * pretends it.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the handset dossier not drawn on "Throw-over weeks" as its hypothesis, status and confidence                           -> CD1
 *  - the calls block's withheld-source note not said to an analyst, said to one cleared for the source, or said as zero     -> CD1
 *  - a dossier the reader may not read offered on the canvas, or cited by a hand-posted id (rule 3, rule 4)                 -> CD2, CD5
 *  - Add the dossier not sending the route's own block call, or the block not drawn                                         -> CD3
 *  - no dossier chosen sent rather than said at its field (REQ-008)                                                          -> CD4
 *  - a view a kind cannot take sent, or Save how it shows not sending the route's change call                                -> CD6
 *  - a Viewer drawn a dossier or change form                                                                                 -> CD7
 */
import { describe, expect, it } from "vitest";

import { checkPage } from "../kit/pageRules.js";
import { submit } from "../kit/scriptsOff.js";
import { request } from "../support/http.js";
import { textOf } from "../support/studioWorld.js";
import { CASE } from "./dossiersConduit.js";
import { reportsSeed } from "./reportsSeed.js";
import { THROW, WING, mainOf, open, signedIn, stopConduitsAfterEach, textIn, writeBodies, writes } from "./reportCanvasWorld.js";

stopConduitsAfterEach();

const csrfOf = (html: string): string => (/name="_csrf" value="([^"]+)"/.exec(html) ?? [])[1] ?? "";

describe("Reports › the canvas: a dossier cited, a block changed (group 6)", () => {
  it("CD1: Throw-over weeks draws the handset dossier as a block, and says the withheld calls in words to an analyst, not as zero", async () => {
    const analyst = await open(await signedIn("alex", reportsSeed()), THROW);
    const main = mainOf(analyst.html);
    expect(textIn(main.querySelector("h1"))).toBe("Throw-over weeks");
    expect(Array.from(main.querySelectorAll("section.report-block h2")).map((h) => textIn(h))).toEqual([
      "THROWOVER: over time, by week", "CALLED: over time, by week", "VISITED: by day and hour", "Ryan Vance runs the handset supply on Wing F",
    ]);
    const handset = main.querySelector('section[data-block="b-handset"]');
    expect(textIn(handset)).toContain("Dossier: working");
    // The withheld note is said at each event block, to one whose clearance is below the source; never "0".
    expect(textIn(main.querySelector('section[data-block="b-call"]'))).toContain("Some of these events are withheld: their source is above your clearance. They are not counted as zero.");
    expect(textIn(handset)).not.toContain("withheld");
    const cleared = await open(await signedIn("priya", reportsSeed()), THROW);
    expect(cleared.text).not.toContain("withheld");
    await checkPage(analyst);
  });

  it("CD2: the dossiers offered are the ones this reader may read; the one above their clearance is not there", async () => {
    const analyst = await open(await signedIn("alex", reportsSeed()), `${WING}&edit=1`);
    const offered = Array.from(mainOf(analyst.html).querySelectorAll('input[name="dossier"][type="radio"]')).map((i) => i.getAttribute("value"));
    expect(offered).toEqual(["d-handset", "d-callum"]);
    expect(analyst.text).not.toContain("A source says the throw-overs are paid for from outside");
    const cleared = await open(await signedIn("priya", reportsSeed()), `${WING}&edit=1`);
    expect(Array.from(mainOf(cleared.html).querySelectorAll('input[name="dossier"][type="radio"]')).map((i) => i.getAttribute("value"))).toEqual(["d-handset", "d-callum", "d-source"]);
  });

  it("CD3: Add the dossier sends the route's own block call, and the dossier is drawn on the report", async () => {
    const w = await signedIn("alex", reportsSeed());
    const edit = await open(w, `${WING}&edit=1`);
    const added = await submit(edit, { button: "Add the dossier" }, { dossier: "d-callum" });
    expect(added.status).toBe(200);
    expect(added.text).toContain("The block is on the report.");
    expect(writes(w)).toEqual([`POST /v1/investigations/${CASE}/canvas-reports/r-wing/blocks`]);
    expect(writeBodies(w)).toEqual([{ source: "dossier", kind: "d-callum", view: "summary" }]);
    expect(Array.from(mainOf(added.html).querySelectorAll("section.report-block h2")).map((h) => textIn(h))).toContain("Callum Vance throws the packages himself");
    await checkPage(added);
  });

  it("CD4: no dossier chosen is said at its field and nothing is sent", async () => {
    const w = await signedIn("alex", reportsSeed());
    const page = await open(w, `${WING}&edit=1`);
    const res = await request(w.app).post(WING).set("Cookie", w.cookie).type("form").send({ action: "add", source: "dossier", _csrf: csrfOf(page.html) });
    expect(res.status).toBe(400);
    expect(textOf(res.text)).toContain("Choose the dossier to cite");
    expect(writes(w)).toEqual([]);
  });

  it("CD5: a dossier id the reader may not read, posted by hand, is the route's one answer and puts nothing on the report (rule 3)", async () => {
    const w = await signedIn("alex", reportsSeed());
    const page = await open(w, `${WING}&edit=1`);
    const res = await request(w.app).post(WING).set("Cookie", w.cookie).type("form").send({ action: "add", source: "dossier", dossier: "d-source", _csrf: csrfOf(page.html) });
    expect(res.status).toBe(400);
    expect(textOf(res.text)).toContain("That dossier is not in this case.");
    expect(textOf(res.text)).not.toContain("A source says the throw-overs are paid for from outside");
    const after = await open(w, WING);
    expect(Array.from(mainOf(after.html).querySelectorAll("section.report-block h2")).map((h) => textIn(h))).toEqual(["VISITED: over time, by week", "VISITED: a table"]);
  });

  it("CD6: Save how it shows sends the route's change call; a view a kind cannot take is said and not sent", async () => {
    const w = await signedIn("alex", reportsSeed());
    const edit = await open(w, `${WING}&edit=1`);
    const changed = await submit(edit, { button: "Save how VISITED: a table shows" }, { view: "count", date_from: "2026-03-08", date_to: "2026-03-21" });
    expect(changed.text).toContain("The block now shows what you chose.");
    expect(writes(w)).toEqual([`PUT /v1/investigations/${CASE}/canvas-reports/r-wing/blocks/b-vtable`]);
    expect(writeBodies(w)).toEqual([{ view: "count", property: null, date_from: "2026-03-08", date_to: "2026-03-21" }]);
    expect(Array.from(mainOf(changed.html).querySelectorAll("section.report-block h2")).map((h) => textIn(h))).toContain("VISITED: a count");
    const page = await open(w, `${WING}&edit=1`);
    const res = await request(w.app).post(WING).set("Cookie", w.cookie).type("form")
      .send({ action: "change", block: "b-vweek", source: "item", view: "over_time", _csrf: csrfOf(page.html) });
    expect(res.status).toBe(400);
    expect(textOf(res.text)).toContain("Choose a view a kind of item can take");
    expect(writes(w)).toHaveLength(1);
  });

  it("CD7: a Viewer of the case is drawn no dossier form and no change form", async () => {
    const page = await open(await signedIn("olu", reportsSeed()), `${WING}&edit=1`);
    expect(mainOf(page.html).querySelector("form")).toBeNull();
    expect(page.text).not.toContain("Add the dossier");
  });
});
