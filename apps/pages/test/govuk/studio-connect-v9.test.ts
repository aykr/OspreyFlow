/**
 * p47 Connect a source, fitted to the frozen prototype v9 (`loaddata.html`'s `connect` page, "Pattern: form with errors"; hand-off 054;
 * ADR-161, the screen rule). v9 draws, in this order: the heading "Connect a source"; the intro; Name with its hint; "What kind of source
 * is it?" as radios; "Highest marking it may hold" as a drop-down with its hint; one button, "Connect and profile it". What the page
 * holds beyond that (where the data is, handling code, originator, owning unit, units, marking columns, the key, the legal basis) is the
 * pipeline draft's own and stays, below v9's controls and named as additions in the report.
 *
 * Which test fails if it is broken (rule 12):
 *  - v9's intro or Name hint changed or lost                                                  -> V1
 *  - the kinds not radios, or not under v9's question, or the marking not a drop-down       -> V2
 *  - v9's controls not in v9's order (name, kind, marking)                                   -> V3
 *  - the button not v9's words on a new draft (a saved draft says Save)                      -> V4
 *  - more than one h1, or the heading not the screen's name                                  -> V5
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { seedConnect } from "./connectConduit.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

async function page(): Promise<Document> {
  const w = await world(person({ rights: [...ALL_RIGHTS], clearance: "SECRET" }), [], { tree: "govuk" });
  seedConnect(w.me, { files: [], drafts: {} });
  open.push(w);
  const res = await w.get(`/studio/connect?dataset=${DATASET}`);
  expect(res.status).toBe(200);
  return new JSDOM(res.text).window.document;
}
const textOf = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

describe("Connect a source as v9 draws it (p47)", () => {
  it("V1: v9's intro, and Name with v9's hint", async () => {
    const d = await page();
    const main = textOf(d.querySelector("main"));
    expect(main).toContain("A source is where data comes from. Once connected, it is profiled, and a pipeline maps it to the domain model.");
    expect(main).toContain("Shown to data engineers and in provenance, for example “Visit bookings”.");
    expect(d.querySelector('label[for="connect-label"]')?.textContent?.trim()).toBe("Name");
  });

  it("V2: the kinds are radios under v9's question; the marking is a drop-down with v9's label and hint", async () => {
    const d = await page();
    const legend = Array.from(d.querySelectorAll("legend")).find((l) => textOf(l) === "What kind of source is it?");
    expect(legend).toBeTruthy();
    expect(legend?.closest("fieldset")?.querySelectorAll('input[type="radio"]').length).toBeGreaterThan(0);
    const select = d.querySelector('select[name="classification"]');
    expect(select).toBeTruthy();
    expect(textOf(d.querySelector(`label[for="${select?.id}"]`))).toBe("Highest marking it may hold");
    expect(textOf(d.querySelector(`#${select?.id}-hint`))).toContain("Not above your own clearance.");
  });

  it("V3: name, then the kind, then the marking, in v9's order", async () => {
    const d = await page();
    const all = Array.from(d.querySelectorAll("main *"));
    const at = (sel: string): number => {
      const el = d.querySelector(sel);
      return el ? all.indexOf(el) : -1;
    };
    const name = at("#connect-label");
    const kind = at('input[name="connector_profile"]');
    const marking = at('select[name="classification"]');
    const where = at("#connect-source-file");
    expect(name).toBeGreaterThan(-1);
    expect(name).toBeLessThan(kind);
    expect(kind).toBeLessThan(marking);
    expect(marking).toBeLessThan(where); // what v9 does not draw comes after what it does
  });

  it("V4: a new draft's button is v9's words", async () => {
    const d = await page();
    const buttons = Array.from(d.querySelectorAll('main button[name="op"][value="save"]')).map(textOf);
    expect(buttons).toEqual(["Connect and profile it"]);
  });

  it("V5: one h1, the screen's name", async () => {
    const d = await page();
    expect(Array.from(d.querySelectorAll("h1")).map(textOf)).toEqual(["Connect a source"]);
  });
});
