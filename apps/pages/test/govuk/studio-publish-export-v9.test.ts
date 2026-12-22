/**
 * p99 Publish and export, fitted to the frozen prototype v9 (`loaddata.html`'s `publish` page, "Pattern: form, with what is never
 * included"; hand-off 055; ADR-161). The owner saw "a strange set of fields under the Export field": the page drew a field group "Name
 * and version of the release" with two text fields. v9 draws, under the heading: the intro; ONE field, "Release"; what an export never
 * includes; and one button, "Export it". The Import's folder, check and import steps are the page's own (v9 draws them as Promote to
 * live), below the export and named in the report as an addition.
 *
 * Which test fails if it is broken (rule 12):
 *  - v9's intro not the page's first words, or the "never included" words changed or moved        -> PE1
 *  - more than one field under Export, or a field group with a legend                              -> PE2
 *  - the button not "Export it", or not after the never-included words                              -> PE3
 *  - one field "name version" not sent to the Conduit as its name and its version                  -> PE4
 *  - a release the field cannot be read as a name and a version asked of the Conduit anyway          -> PE5
 *  - the old pair of fields still drawn                                                               -> PE6
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});
async function make(): Promise<World> {
  const w = await world(person({ rights: [...ALL_RIGHTS] }), [], { tree: "govuk" });
  open.push(w);
  return w;
}
const PAGE = `/studio/publish-export?dataset=${DATASET}`;
const doc = (html: string): Document => new JSDOM(html).window.document;
const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const exportForm = (d: Document): Element | null => d.querySelector('form[method="get"][action="/studio/publish-export"]');

const NEVER =
  "Never included: credentials, loaded data, case membership, owners, or a licensed screening list's rows. A pipeline marked above what you may see is left out, and the export says so in the same words whatever was left out, never how many.";

describe("Publish and export as v9 draws it (p99)", () => {
  it("PE1: v9's intro first, and the never-included words under the field", async () => {
    const w = await make();
    const d = doc((await w.get(PAGE)).text);
    const place = text(d.querySelector(".studio-releases"));
    expect(place.startsWith("Export writes a release as files, to move it to another environment.")).toBe(true);
    expect(text(exportForm(d))).toContain(NEVER);
  });

  it("PE2: one field, Release, and no field group", async () => {
    const w = await make();
    const form = exportForm(doc((await w.get(PAGE)).text));
    expect(form).toBeTruthy();
    const fields = Array.from(form?.querySelectorAll('input:not([type="hidden"]), select, textarea') ?? []);
    expect(fields.map((f) => f.getAttribute("name"))).toEqual(["release"]);
    expect(text(form?.querySelector(`label[for="${fields[0]?.id}"]`))).toBe("Release");
    expect(form?.querySelector("fieldset, legend")).toBeNull();
  });

  it("PE3: the button is Export it, after the never-included words", async () => {
    const w = await make();
    const form = exportForm(doc((await w.get(PAGE)).text));
    const buttons = Array.from(form?.querySelectorAll("button") ?? []);
    expect(buttons.map(text)).toEqual(["Export it"]);
    const words = text(form);
    expect(words.indexOf(NEVER)).toBeGreaterThan(-1);
    expect(words.indexOf(NEVER)).toBeLessThan(words.indexOf("Export it"));
  });

  it("PE7 (089, D-318): Never included is v9's inset under the Release field, its lead in bold, before Export it; the words unchanged", async () => {
    const w = await make();
    const form = exportForm(doc((await w.get(PAGE)).text));
    const inset = form?.querySelector(".govuk-inset-text");
    expect(text(inset)).toBe(NEVER);
    expect(text(inset?.querySelector("strong"))).toBe("Never included:");
    expect(inset?.firstElementChild?.tagName).toBe("STRONG");
    const order = Array.from(form?.querySelectorAll('input[name="release"], .govuk-inset-text, button') ?? []);
    expect(order.map((el) => (el.matches(".govuk-inset-text") ? "inset" : el.tagName.toLowerCase()))).toEqual(["input", "inset", "button"]);
    // The paragraph it was is gone: the words are said once.
    expect(text(form).split("Never included:").length).toBe(2);
  });

  it("PE8 (090, D-320): Import is folded after Export, closed, holding the folder, Read the folder and one main button; Promote to live is as it was", async () => {
    const w = await make();
    const d = doc((await w.get(PAGE)).text);
    const place = d.querySelector(".studio-releases");
    const fold = place?.querySelector("details.govuk-details.studio-release-import");
    expect(fold).toBeTruthy();
    expect(fold?.hasAttribute("open")).toBe(false);
    expect(text(fold?.querySelector("summary"))).toBe("Import a release from another environment");
    // After Export: the export form comes first in the page's order.
    const exportAt = Array.from(place?.querySelectorAll("*") ?? []).indexOf(exportForm(d) as Element);
    const foldAt = Array.from(place?.querySelectorAll("*") ?? []).indexOf(fold as Element);
    expect(exportAt).toBeGreaterThan(-1);
    expect(foldAt).toBeGreaterThan(exportAt);
    // Inside it: the folder field, Read the folder, and one main (not secondary) button, Import as drafts.
    expect(fold?.querySelector('input[type="file"][name="folder"]')).toBeTruthy();
    expect(Array.from(fold?.querySelectorAll("button") ?? []).map(text)).toContain("Read the folder");
    const main = Array.from(fold?.querySelectorAll("button.govuk-button:not(.govuk-button--secondary)") ?? []).map(text);
    expect(main).toEqual(["Import as drafts"]);
    // Nothing of Import is left outside the fold.
    const outside = Array.from(place?.querySelectorAll('input[type="file"], button') ?? []).filter((el) => !fold?.contains(el)).map(text);
    expect(outside).toEqual(["Export it"]);
    expect(Array.from(place?.querySelectorAll("h2") ?? []).map(text)).not.toContain("Import");
    // Promote to live is the import itself: not folded there.
    const promote = doc((await w.get(`${PAGE}&view=promote`)).text);
    expect(promote.querySelector(".studio-release-import")).toBeNull();
    expect(promote.querySelector('input[type="file"][name="folder"]')).toBeTruthy();
  });

  it("PE4: Release is a name and a version, sent to the Conduit as the two, and kept in the field", async () => {
    const w = await make();
    const res = await w.get(`${PAGE}&release=${encodeURIComponent("wing-release 2")}&export=1`);
    const call = w.conduit.calls.find((c) => c.path === `/v1/datasets/${DATASET}/release`);
    expect(call?.query.get("name")).toBe("wing-release");
    expect(call?.query.get("version")).toBe("2");
    const d = doc(res.text);
    expect((d.querySelector('input[name="release"]') as HTMLInputElement).value).toBe("wing-release 2");
    expect(text(d.querySelector(".studio-releases"))).toContain("The release has 3 files.");
  });

  it("PE5: a release with no version is said in words and asks the Conduit nothing", async () => {
    const w = await make();
    const res = await w.get(`${PAGE}&release=wing&export=1`);
    expect(text(doc(res.text).querySelector(".govuk-error-summary"))).toContain("Say the release as its name and its version, for example “throw-overs 1.2”.");
    expect(w.conduit.calls.some((c) => c.path.endsWith("/release"))).toBe(false);
  });

  it("PE6: the old pair of fields is gone", async () => {
    const w = await make();
    const html = (await w.get(PAGE)).text;
    expect(html).not.toContain('id="release-name"');
    expect(html).not.toContain('id="release-version"');
    expect(html).not.toContain("Name and version of the release");
  });
});
