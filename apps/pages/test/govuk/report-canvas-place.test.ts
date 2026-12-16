/**
 * Reports › the report canvas, blocks placed and resized (0.7.5 group 6; the prototype's `reportcanvas` screen: drag a block, resize it
 * from its corner; plan group 6 row: "the canvas as blocks (place, move, resize, cite in a dossier)"), here as a form first (R99: every
 * action also has a button), so it works with no script. The script's drag and resize fill this same form (`report-canvas-script.test.ts`).
 *
 * Built against the owner's seed (`reportsSeed.ts`): "Throw-over weeks" (published, four blocks) and "Wing F visits" (a draft, two).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a block's place not said in words beside it, for a reader and an editor                                              -> PL1
 *  - Place and size not sending the route's own place call with the four numbers, or not drawing the block moved           -> PL2
 *  - a number outside the grid sent to the Conduit, rather than said at its field with nothing sent (REQ-008)              -> PL3
 *  - a column and a width past the twelfth column sent                                                                      -> PL3
 *  - a Place form drawn for a reader who cannot change the report, or a hand-posted place drawn as done                     -> PL4
 *  - Edit not offered on a read to one who may change the report, or offered to a Viewer                                      -> PL6
 *  - a block not on the report placed (rule 3: the same answer as a block that is not there)                                -> PL5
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

describe("Reports › the canvas: place and size (group 6)", () => {
  it("PL1: each block's place is said in words, on the read and on the edit", async () => {
    const w = await signedIn("alex", reportsSeed());
    const read = await open(w, THROW);
    expect(read.status).toBe(200);
    const places = Array.from(mainOf(read.html).querySelectorAll("section.report-block .report-place-line")).map((p) => textIn(p));
    expect(places).toEqual([
      "Column 0, row 0; 6 wide, 4 high",
      "Column 6, row 0; 6 wide, 5 high",
      "Column 0, row 5; 7 wide, 4 high",
      "Column 7, row 5; 5 wide, 3 high",
    ]);
    expect(mainOf(read.html).querySelector("form .report-place")).toBeNull();
  });

  it("PL2: Place and size sends the route's place call with the four numbers, and the block is drawn there", async () => {
    const w = await signedIn("alex", reportsSeed());
    const edit = await open(w, `${WING}&edit=1`);
    expect(textIn(mainOf(edit.html).querySelector("h1"))).toBe("Wing F visits");
    const placed = await submit(edit, { button: "Place VISITED: a table" }, { x: "3", y: "6", w: "9", h: "5" });
    expect(placed.status).toBe(200);
    expect(placed.text).toContain("The block is placed.");
    expect(writes(w)).toEqual([`PUT /v1/investigations/${CASE}/canvas-reports/r-wing/blocks/b-vtable/place`]);
    expect(writeBodies(w)).toEqual([{ x: 3, y: 6, w: 9, h: 5 }]);
    const lines = Array.from(mainOf(placed.html).querySelectorAll(".report-place-line")).map((p) => textIn(p));
    // Reading order is top to bottom, then left to right: the table, now at row 6, comes after the week block at row 0.
    expect(lines).toEqual(["Column 0, row 0; 6 wide, 4 high", "Column 3, row 6; 9 wide, 5 high"]);
    await checkPage(placed);
  });

  it("PL3: a number off the grid is said at its field and nothing is sent; so is a column and width past the twelfth", async () => {
    const w = await signedIn("alex", reportsSeed());
    const edit = await open(w, `${WING}&edit=1`);
    const cases: [Record<string, string>, string][] = [
      [{ x: "12", y: "0", w: "1", h: "1" }, "The column must be a whole number from 0 to 11"],
      [{ x: "0", y: "1000", w: "1", h: "1" }, "The row must be a whole number from 0 to 999"],
      [{ x: "0", y: "0", w: "0", h: "1" }, "The width must be a whole number from 1 to 12"],
      [{ x: "0", y: "0", w: "6", h: "13" }, "The height must be a whole number from 1 to 12"],
      [{ x: "0", y: "0", w: "six", h: "4" }, "The width must be a whole number from 1 to 12"],
      [{ x: "8", y: "0", w: "6", h: "4" }, "The column and the width together must fit in the twelve columns"],
    ];
    for (const [values, said] of cases) {
      const refused = await submit(edit, { button: "Place VISITED: over time, by week" }, values);
      expect(refused.status).toBe(400);
      expect(refused.text).toContain(said);
      expect(refused.text).toContain("There is a problem");
    }
    expect(writes(w)).toEqual([]);
  });

  it("PL4: a reader who cannot change the report is drawn no Place form, and a hand-posted place is the route's refusal", async () => {
    const w = await signedIn("olu", reportsSeed());
    const page = await open(w, `${WING}&edit=1`);
    expect(mainOf(page.html).querySelector("form")).toBeNull();
    const csrf = (/name="_csrf" value="([^"]+)"/.exec(page.html) ?? [])[1] ?? "";
    const res = await request(w.app).post(WING).set("Cookie", w.cookie).type("form").send({ action: "place", block: "b-vtable", x: "1", y: "1", w: "2", h: "2", _csrf: csrf });
    expect(res.status).toBe(403);
    expect(textOf(res.text)).toContain("You need the right “Record assessment” to change this case's reports.");
  });

  it("PL5: a block that is not on the report is the one not-found page, as a block that is not there", async () => {
    const w = await signedIn("alex", reportsSeed());
    const page = await open(w, `${WING}&edit=1`);
    const csrf = (/name="_csrf" value="([^"]+)"/.exec(page.html) ?? [])[1] ?? "";
    const res = await request(w.app).post(WING).set("Cookie", w.cookie).type("form").send({ action: "place", block: "b-nope", x: "1", y: "1", w: "2", h: "2", _csrf: csrf });
    expect(res.status).toBe(404);
  });

  it("PL6: a read offers Edit to an editor and not to a Viewer, and marks the canvas read or editing for the script", async () => {
    const editor = await open(await signedIn("alex", reportsSeed()), THROW);
    expect(Array.from(mainOf(editor.html).querySelectorAll("a")).map((a) => textIn(a))).toContain("Edit Throw-over weeks");
    expect(mainOf(editor.html).querySelector("#report-canvas")?.getAttribute("data-editing")).toBe("no");
    const viewer = await open(await signedIn("olu", reportsSeed()), THROW);
    expect(Array.from(mainOf(viewer.html).querySelectorAll("a")).map((a) => textIn(a))).not.toContain("Edit Throw-over weeks");
    const editing = await open(await signedIn("alex", reportsSeed()), THROW + "&edit=1");
    expect(mainOf(editing.html).querySelector("#report-canvas")?.getAttribute("data-editing")).toBe("yes");
  });
});
