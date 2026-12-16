/**
 * Reports › the report canvas, "Cite in a dossier" for a block that is a query underneath (0.7.5 group 6; owner, 13 December 2026: no
 * new route; the saved-result route is used: the block's pattern is saved (`POST …/results`, kind `query`) and that result cited in the
 * dossier (`POST …/dossiers/{d}/results`), as the Trends page's Cite does for a trend).
 *
 * Expressible: a kind of item shown as a count or a table. Not expressible, so no link: a breakdown, every kind of event (the canvas
 * counts between fixed dates; a saved trend counts weeks back from now, so the cited figures would differ from the block's), a dossier.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a cite link drawn for a block that is not a query underneath (an event block, a breakdown, a dossier)                -> CT1
 *  - the saved pattern not the block's own kind, or not saved before it is cited, or the result not cited as chosen        -> CT2
 *  - a cite posted by hand for a block that cannot be one (or is not on the report) saving or citing anything            -> CT3
 *  - a dossier the reader may not read cited by a hand-posted id, said as present (rule 3, rule 4)                        -> CT4
 *  - a cite refused for the level of the case drawn as done                                                                -> CT5
 *  - no dossier chosen sent rather than said at its field (REQ-008)                                                       -> CT6
 *  - a Viewer drawn a cite form                                                                                           -> CT7
 */
import { describe, expect, it } from "vitest";

import { checkPage } from "../kit/pageRules.js";
import { submit } from "../kit/scriptsOff.js";
import { request } from "../support/http.js";
import { textOf } from "../support/studioWorld.js";
import { CASE } from "./dossiersConduit.js";
import type { CanvasBlock } from "./reportCanvasConduit.js";
import { reportsSeed } from "./reportsSeed.js";
import { WING, mainOf, open, signedIn, stopConduitsAfterEach, textIn, writeBodies, writes } from "./reportCanvasWorld.js";

stopConduitsAfterEach();

const item = (id: string, kind: string, view: string, property: string | null, y: number): CanvasBlock =>
  ({ id, source: "item", kind, view, property, date_from: null, date_to: null, x: 0, y, w: 6, h: 3 });

/** The group 6 seed's "Wing F visits", with kinds of item added: a count, a table and a breakdown. */
function world() {
  const w = reportsSeed();
  const wing = w.reports.find((r) => r.id === "r-wing")!;
  const v = wing.versions[0]!;
  v.blocks.push(item("b-people", "Person", "count", null, 5), item("b-phones", "Phone", "table", null, 8), item("b-wings", "Person", "breakdown", "Wing", 11));
  return w;
}

const csrfOf = (html: string): string => (/name="_csrf" value="([^"]+)"/.exec(html) ?? [])[1] ?? "";
const forms = (html: string): string[] => Array.from(mainOf(html).querySelectorAll("button")).map((b) => textIn(b)).filter((t) => t.startsWith("Cite "));

describe("Reports › the canvas: Cite in a dossier (group 6)", () => {
  it("CT1: a cite form is drawn for a kind of item shown as a count or a table, and for no other block", async () => {
    const page = await open(await signedIn("alex", world()), `${WING}&edit=1`);
    expect(forms(page.html)).toEqual(["Cite Person: a count in a dossier", "Cite Phone: a table in a dossier"]);
    // None for the event blocks, the breakdown or (on Throw-over weeks) the dossier block.
    expect(page.text).not.toContain("Cite VISITED");
    expect(page.text).not.toContain("Cite Person: a breakdown");
    await checkPage(page);
  });

  it("CT2: the block's pattern is saved, then cited in the chosen dossier on the chosen side, and the dossier is opened", async () => {
    const w = await signedIn("alex", world());
    const edit = await open(w, `${WING}&edit=1`);
    const done = await submit(edit, { button: "Cite Phone: a table in a dossier" }, { dossier: "d-callum", side: "against" });
    expect(done.url).toContain("/cases/dossiers?case=");
    expect(done.url).toContain("dossier=d-callum");
    expect(writes(w)).toEqual([`POST /v1/investigations/${CASE}/results`, `POST /v1/investigations/${CASE}/dossiers/d-callum/results`]);
    const [saved, cited] = writeBodies(w) as [Record<string, unknown>, Record<string, unknown>];
    expect(saved).toEqual({ kind: "query", title: "Phone: a table", query: { nodes: [{ var: "n", entity_type: "Phone" }], edges: [], limit: 1000 } });
    expect(cited["side"]).toBe("against");
    expect(String(cited["result_id"])).toMatch(/^res-new-/);
    expect(w.conduit.world.cited?.["d-callum"]).toEqual([{ result: cited["result_id"], side: "against" }]);
  });

  it("CT3: a block that cannot be cited, or is not on the report, saves and cites nothing, by hand as by form", async () => {
    const w = await signedIn("alex", world());
    const page = await open(w, `${WING}&edit=1`);
    for (const block of ["b-vweek", "b-wings", "b-nope"]) {
      const res = await request(w.app).post(WING).set("Cookie", w.cookie).type("form")
        .send({ action: "cite", block, dossier: "d-callum", side: "for", _csrf: csrfOf(page.html) });
      expect(res.status).toBe(404);
    }
    expect(writes(w)).toEqual([]);
  });

  it("CT4: a dossier the reader may not read, posted by hand, is not cited and not said to exist (rule 3)", async () => {
    const w = await signedIn("alex", world());
    const page = await open(w, `${WING}&edit=1`);
    const res = await request(w.app).post(WING).set("Cookie", w.cookie).type("form")
      .send({ action: "cite", block: "b-people", dossier: "d-source", side: "for", _csrf: csrfOf(page.html) });
    expect(res.status).toBe(404);
    expect(textOf(res.text)).not.toContain("A source says the throw-overs are paid for from outside");
    expect(w.conduit.world.cited ?? {}).toEqual({});
  });

  it("CT5: a Viewer of the case who holds the rights, posting by hand, is the level's refusal and nothing is cited", async () => {
    const w = await signedIn("vic", world());
    const page = await open(w, `${WING}&edit=1`);
    const res = await request(w.app).post(WING).set("Cookie", w.cookie).type("form")
      .send({ action: "cite", block: "b-people", dossier: "d-callum", side: "for", _csrf: csrfOf(page.html) });
    expect(res.status).toBe(403);
    expect(textOf(res.text)).toContain("Only an editor of this case can change its reports.");
    expect(w.conduit.world.cited ?? {}).toEqual({});
  });

  it("CT6: no dossier chosen is said at its field and nothing is sent", async () => {
    const w = await signedIn("alex", world());
    const page = await open(w, `${WING}&edit=1`);
    const res = await request(w.app).post(WING).set("Cookie", w.cookie).type("form").send({ action: "cite", block: "b-people", side: "for", _csrf: csrfOf(page.html) });
    expect(res.status).toBe(400);
    expect(textOf(res.text)).toContain("Choose the dossier to cite");
    expect(writes(w)).toEqual([]);
  });

  it("CT7: a Viewer of the case is drawn no cite form", async () => {
    const page = await open(await signedIn("olu", world()), `${WING}&edit=1`);
    expect(forms(page.html)).toEqual([]);
  });
});
