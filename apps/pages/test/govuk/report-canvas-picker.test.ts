/**
 * The report canvas's item picker, as v9 draws it (hand-off 090 fix 1; `prototype_v9/reportcanvas.html`'s `palette()` and `choose()`).
 *
 * v9's palette lists the case's own kinds, each with how many there are ("Person 8", "Phone number 2"; "Only this case's data."), and
 * its dossiers. A kind's Add (or a drag onto the canvas) asks "How should Person show?": the kind's views as radios, "Property, for a
 * breakdown" for a kind of item, and "Put it on the canvas" or Cancel; the block then lands on the canvas. A dossier's Add puts it on the
 * canvas at once. Here, with scripts, the question is the library's dialog; with scripts off, its opener is a link to the same question
 * drawn on the page (`#add-a-block`).
 *
 * The counts are the Conduit's existing reads, as this reader is shown them, and add no rule (rule 3): the kinds of item by
 * `GET …/explore/counts` (`graph.type_counts` as the case's principal: the read an item block's Count makes), the kinds of event by
 * `POST /v1/analytics/histogram`, `categorical` by `edge_type` with the case (`_case_event_filter`: the case's own events, as an event
 * block's filter). Both are read only for one the palette is drawn for.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a kind listed that the case has none of, a count missing or not the reader's own, or the reads not the existing ones   -> RP1
 *  - a kind's Add not v9's question (its heading, the kind's views in v9's words and order, the property, the buttons)        -> RP2
 *  - with scripts off, Add not reaching the question, or "Put it on the canvas" not landing the block                          -> RP3
 *  - a breakdown with no property sent on, or said anywhere but at the property                                              -> RP4
 *  - counts that cannot be read shown as zero or as nothing, instead of the kinds with no count                               -> RP5
 *  - a dossier's Add asking anything before it lands                                                                         -> RP6
 *  - one without the right to change the report read the counts, or offered a question or an Add                              -> RP7
 */
import { describe, expect, it } from "vitest";

import { follow, submit } from "../kit/scriptsOff.js";
import { checkPage } from "../kit/pageRules.js";
import { CASE, PEOPLE } from "./dossiersConduit.js";
import { canvasWorld } from "./reportCanvasConduit.js";
import type { CanvasWorld } from "./reportCanvasConduit.js";
import { LIST, mainOf, open, signedIn, stopConduitsAfterEach, textIn, writeBodies } from "./reportCanvasWorld.js";

stopConduitsAfterEach();

const EMPTY = `${LIST}&report=r-empty`;
const PALETTE = "[aria-label='What you can put on the canvas']";

function withEmpty(change: (w: CanvasWorld) => void = () => undefined): CanvasWorld {
  const world = canvasWorld();
  world.reports.push({ id: "r-empty", started_by: PEOPLE.alex!.id, published: [], versions: [
    { version: 1, made_by: PEOPLE.alex!.id, made_at: "2026-12-06T10:00:00Z", title: "Untitled report", blocks: [] },
  ] });  // fmt: skip
  change(world);
  return world;
}

/** Each palette entry under a heading, as its words read: the kind and its count. */
function entries(main: Element, heading: string): string[] {
  const h = Array.from(main.querySelectorAll(`${PALETTE} h2`)).find((x) => textIn(x) === heading);
  const list = h?.nextElementSibling;
  return Array.from(list?.querySelectorAll(".report-palette__item > span:first-child") ?? []).map((s) => textIn(s));
}

const dialogNamed = (main: Element, title: string): Element | undefined =>
  Array.from(main.querySelectorAll("dialog")).find((d) => textIn(main.ownerDocument.getElementById(d.getAttribute("aria-labelledby") ?? "")) === title);

const legends = (el: Element | null | undefined): string[] => Array.from(el?.querySelectorAll("legend") ?? []).map((l) => textIn(l));
const choices = (el: Element | null | undefined, name: string): string[] =>
  Array.from(el?.querySelectorAll(`input[name='${name}']`) ?? []).map((i) => textIn(el?.ownerDocument.querySelector(`label[for='${i.id}']`)));

describe("the report canvas's item picker, as v9 draws it (hand-off 090 fix 1)", () => {
  it("RP1: the palette lists the case's own kinds with this reader's counts, from the existing reads", async () => {
    const alex = await signedIn("alex", withEmpty());
    const main = mainOf((await open(alex, `${EMPTY}&edit=1`)).html);
    // Alex is cleared to OFFICIAL: one Person and one call are above him, and not counted. Vehicle and VISITED: none in the case.
    expect(entries(main, "Kinds of item")).toEqual(["Person 2", "Phone number 2"]);
    expect(entries(main, "Kinds of event")).toEqual(["CALLED 4"]);
    const asked = alex.conduit.calls.map((c) => `${c.method} ${c.url.split("?")[0]}`);
    expect(asked.filter((a) => a === `GET /v1/investigations/${CASE}/explore/counts`)).toHaveLength(1);
    const histogram = alex.conduit.calls.filter((c) => c.url === "/v1/analytics/histogram");
    expect(histogram).toHaveLength(1);
    expect(histogram[0]!.body).toMatchObject({ bucketing: "categorical", field: "edge_type", filter: { investigation_scope: CASE } });
    expect(Object.keys((histogram[0]!.body as { filter: object }).filter)).toEqual(["investigation_scope"]);

    // Priya is cleared to SECRET: her own counts.
    const priya = mainOf((await open(await signedIn("priya", withEmpty()), `${EMPTY}&edit=1`)).html);
    expect(entries(priya, "Kinds of item")).toEqual(["Person 3", "Phone number 2"]);
    expect(entries(priya, "Kinds of event")).toEqual(["CALLED 5"]);
  });

  it("RP2: a kind's Add asks v9's question, in a dialog: the kind's views, its property, Put it on the canvas and Cancel", async () => {
    const page = await open(await signedIn("alex", withEmpty()), `${EMPTY}&edit=1`);
    const main = mainOf(page.html);
    const person = dialogNamed(main, "How should Person show?");
    expect(person, "Person's question").toBeDefined();
    expect(choices(person, "view")).toEqual(["Count", "Table", "Breakdown by a property"]);
    expect((person?.querySelector("input[name='view'][value='count']") as HTMLInputElement | null)?.checked).toBe(true);
    expect(legends(person)).toContain("Property, for a breakdown");
    expect(choices(person, "property")).toEqual(["Wing", "Role"]);
    expect(person?.querySelector("input[name='date_from']"), "an item has no dates").toBeNull();
    expect(Array.from(person?.querySelectorAll("button") ?? []).map((b) => textIn(b))).toEqual(["Put it on the canvas", "Cancel"]);
    // Its opener, in the palette: "Add", named for the kind; with scripts off a link to the same question on the page.
    const opener = main.querySelector(`a[data-dialog-opener='${person?.id}']`);
    expect(textIn(opener)).toBe("Add Person");
    expect(opener?.closest(PALETTE)).not.toBeNull();
    expect(opener?.getAttribute("href")).toContain("source=item&kind=Person");

    const called = dialogNamed(main, "How should CALLED show?");
    expect(choices(called, "view")).toEqual(["Over time, by week", "By day and hour", "Count", "Table", "On the map"]);
    expect(called?.querySelector("input[name='property']")).toBeNull();
    expect(called?.querySelector("input[name='date_from']")).not.toBeNull();
    // A dialog per kind listed, no more.
    expect(Array.from(main.querySelectorAll("dialog")).map((d) => textIn(main.ownerDocument.getElementById(d.getAttribute("aria-labelledby") ?? ""))))
      .toEqual(["How should Person show?", "How should Phone number show?", "How should CALLED show?"]);
    await checkPage(page);
  });

  it("RP3: with scripts off, Add opens the same question on the page, and Put it on the canvas lands the block", async () => {
    const w = await signedIn("alex", withEmpty());
    const chosen = await follow(await open(w, `${EMPTY}&edit=1`), "Add Person");
    expect(chosen.status).toBe(200);
    const main = mainOf(chosen.html);
    const heading = main.querySelector("#add-a-block");
    expect(textIn(heading)).toBe("How should Person show?");
    expect(heading?.getAttribute("tabindex")).toBe("-1");
    const form = heading?.parentElement?.querySelector("form");
    expect(choices(form, "view")).toEqual(["Count", "Table", "Breakdown by a property"]);
    expect(choices(form, "property")).toEqual(["Wing", "Role"]);
    expect(textIn(form?.querySelector("button"))).toBe("Put it on the canvas");
    expect(Array.from(main.querySelectorAll("a")).map((a) => textIn(a))).toContain("Cancel");
    // While choosing, the page draws no other Add a block form, and no dialog (its Adds are links to their own question).
    expect(main.querySelector("#kind")).toBeNull();
    expect(main.querySelector("dialog")).toBeNull();
    await checkPage(chosen);

    const added = await submit(chosen, { button: "Put it on the canvas" }, { view: "breakdown", property: "Wing" });
    expect(added.text).toContain("The block is on the report.");
    expect(Array.from(mainOf(added.html).querySelectorAll("section.report-block h2")).map((h) => textIn(h))).toEqual(["Person: breakdown by Wing"]);
    expect(writeBodies(w).at(-1)).toMatchObject({ source: "item", kind: "Person", view: "breakdown", property: "Wing" });

    // A count sends no property, and Cancel goes back to the canvas with no question.
    const again = await follow(added, "Add Phone number");
    const counted = await submit(again, { button: "Put it on the canvas" }, {});
    expect(writeBodies(w).at(-1)).toMatchObject({ source: "item", kind: "Phone number", view: "count", property: null });
    const cancelled = await follow(await follow(counted, "Add Person"), "Cancel");
    expect(cancelled.url).not.toContain("kind=");
    expect(textIn(mainOf(cancelled.html).querySelector("#add-a-block"))).toBe("Add a block");
  });

  it("RP4: a breakdown with no property is said at the property, nothing sent, the question kept", async () => {
    const w = await signedIn("alex", withEmpty());
    const chosen = await follow(await open(w, `${EMPTY}&edit=1`), "Add Person");
    const before = writeBodies(w).length;
    const refused = await submit(chosen, { button: "Put it on the canvas" }, { view: "breakdown" });
    expect(refused.status).toBe(400);
    expect(writeBodies(w)).toHaveLength(before);
    const main = mainOf(refused.html);
    expect(main.querySelector(".govuk-error-summary a")?.getAttribute("href")).toBe("#property");
    expect(textIn(main.querySelector(".govuk-error-summary a"))).toBe("A breakdown needs the property it counts by.");
    expect(textIn(main.querySelector("#add-a-block"))).toBe("How should Person show?");
    expect(main.querySelector("#property")).not.toBeNull();
  });

  it("RP5: counts that cannot be read: the deployment's kinds, with no count and none said as zero", async () => {
    const main = mainOf((await open(await signedIn("alex", withEmpty((w) => { w.countsDown = true; })), `${EMPTY}&edit=1`)).html);
    expect(entries(main, "Kinds of item")).toEqual(["Person", "Phone number", "Vehicle"]);
    expect(entries(main, "Kinds of event")).toEqual(["CALLED", "VISITED"]);
    expect(textIn(main.querySelector(PALETTE))).not.toMatch(/\b0\b/);
  });

  it("RP6: a dossier's Add puts it on the canvas at once, as v9", async () => {
    const w = await signedIn("alex", withEmpty());
    const edit = await open(w, `${EMPTY}&edit=1`);
    const button = Array.from(mainOf(edit.html).querySelectorAll(`${PALETTE} button`)).find((b) => textIn(b) === "Add Dossier d-open");
    expect(button, "the dossier's Add is a button").toBeDefined();
    const added = await submit(edit, { button: "Add Dossier d-open" }, {});
    expect(added.text).toContain("The block is on the report.");
    expect(writeBodies(w).at(-1)).toEqual({ source: "dossier", kind: "d-open", view: "summary" });
  });

  it("RP7: one without the right to change the report reads no count and is offered no question", async () => {
    for (const who of ["olu", "vic"]) {
      const w = await signedIn(who, withEmpty());
      const main = mainOf((await open(w, `${EMPTY}&edit=1&source=item&kind=Person`)).html);
      expect(main.querySelector("dialog")).toBeNull();
      expect(textIn(main)).not.toContain("How should Person show?");
      expect(w.conduit.calls.filter((c) => c.url.includes("/explore/counts") || c.url === "/v1/analytics/histogram")).toEqual([]);
    }
  });
});
