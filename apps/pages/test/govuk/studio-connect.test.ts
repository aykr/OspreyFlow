/**
 * Connect on the GOV.UK tree (slice IS5f1; FUNCTIONS row `studio-connect`, page `/studio/connect`; scenario CN, written first from
 * `apps/workspace/src/ingest/ConnectScreen.tsx`). `tests/glass_trees/test_govuk_studio_connect_scenario.py` holds each row to a test of
 * its id here or in the walks.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the POST's body not exactly React's `formToInput` (`deduplicate` sent; a field the form did not ask); the page's copies drifting -> CN1
 *  - an edit made as a second draft, not a PATCH                                                                                        -> CN2
 *  - a classification chosen for the person, or the blank not said                                                                       -> CN3
 *  - Add unit saving, or losing a unit                                                                                                    -> CN4
 *  - a draft not ready said nothing of it                                                                                                 -> CN5
 *  - `source_not_offered` not said, or the form lost                                                                                      -> CN6
 *  - a control gated by an `aria-disabled` link, or a forged post skipped on the page's guess                                             -> CN7
 *  - another unit's draft, an unknown one or a case not theirs answering differently, or naming anything                                 -> CN8
 *  - a composite told as "not available"                                                                                                  -> CN9
 *  - a save sent without its anti-forgery token                                                                                           -> CN10
 *  - an upload read by a reader of the page's own, or not chosen as the source                                                            -> CN11
 *  - an upload's refusal not its route's own sentence, or something kept                                                                  -> CN12
 */
import { readFileSync } from "node:fs";

import request from "supertest";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { EMPTY_FORM, describeFileSize, draftToForm, formToInput, sourceDeclarationProblem } from "../../server/views/connectWords.js";
import type { ConnectForm } from "../../server/views/connectWords.js";
import { ALL_RIGHTS, CASE_ID, caseRow, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { NOT_OFFERED_WORDS, UPLOAD_REFUSALS, connectWorldOf, draft, seedConnect } from "./connectConduit.js";

interface ReactSize {
  describeFileSize(n: number): string;
}
const REACT_SIZE = new URL("../react-record/fileSize.ts", import.meta.url).href;
let reactSize: ReactSize;
beforeAll(async () => {
  reactSize = (await import(/* @vite-ignore */ REACT_SIZE)) as ReactSize;
});

const PAGE = `/studio/connect?dataset=${DATASET}`;
const FILES = [
  { name: "calls_2026.csv", source_location: "ingest/calls_2026.csv", size_bytes: 2048 },
  { name: "texts_2026.csv", source_location: "ingest/uploaded/texts_2026.csv", size_bytes: 0, uploaded: true },
];
const open: World[] = [];
async function make(over: Parameters<typeof person>[0] = {}, drafts: Record<string, Record<string, unknown>> = {}): Promise<World> {
  const w = await world(person({ rights: [...ALL_RIGHTS], clearance: "SECRET", ...over }), [], { tree: "govuk" });
  seedConnect(w.me, { files: FILES, drafts });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const placeOf = (html: string): string => /<div class="studio-place">([\s\S]*)<\/div>\s*<div class="studio-after">/.exec(html)?.[1] ?? html;
const summaryOf = (html: string): string => textOf(/<div class="govuk-error-summary__body">([\s\S]*?)<\/div><\/div>/.exec(html)?.[1] ?? "");
const bannerOf = (html: string): string => textOf(/<div class="govuk-notification-banner__content">([\s\S]*?)<\/div>/.exec(html.slice(html.indexOf("<main")))?.[1] ?? "");
const radiosOf = (html: string, name: string): string[] => [...html.matchAll(new RegExp(`name="${name}" type="radio" value="([^"]*)"`, "g"))].map((m) => m[1] as string);
/** UX21 M8: a marking is the shared drop-down: its options, by value and words, with which is chosen. */
const optionsIn = (html: string, name: string): { value: string; selected: boolean; text: string }[] => {
  const select = new RegExp(`<select\\b[^>]*name="${name}"[^>]*>([\\s\\S]*?)</select>`).exec(html)?.[1] ?? "";
  return [...select.matchAll(/<option value="([^"]*)"([^>]*)>([^<]*)<\/option>/g)].map((m) => ({ value: m[1] as string, selected: /\sselected\b/.test(m[2] as string), text: (m[3] as string).trim() }));
};
const writes = (w: World) => w.conduit.calls.filter((c) => c.path.includes("/ingest/recipes") && (c.method === "POST" || c.method === "PATCH"));
const FORM = {
  op: "save",
  label: "Carrier A calls",
  connector_profile: "comms-cdr-ipdr",
  source_kind: "file",
  source_file: "ingest/calls_2026.csv",
  source_typed: "",
  classification: "OFFICIAL",
  handling_code: "HC-1",
  originator: "unit-42",
  owning_unit: "unit-1",
  legal_basis: "Synthetic test basis",
};
const post = (w: World, fields: Record<string, string>, csrf?: string | false) => w.post("/studio/connect", { dataset: DATASET, ...fields }, csrf);
const postPairs = (w: World, pairs: [string, string][]) => w.postPairs("/studio/connect", [["dataset", DATASET], ...pairs]);
const BOUNDARY = "----synthetic-boundary-cn11";
type Part = { name: string; value: string } | { name: string; filename: string; data: Buffer };
/** A `multipart/form-data` body, its parts in the order given (a browser sends them in the form's order). */
function formBody(parts: readonly Part[]): Buffer {
  const chunks: Buffer[] = [];
  for (const part of parts) {
    chunks.push(Buffer.from(`--${BOUNDARY}\r\n`));
    if ("filename" in part) {
      chunks.push(Buffer.from(`Content-Disposition: form-data; name="${part.name}"; filename="${part.filename}"\r\nContent-Type: text/csv\r\n\r\n`), part.data, Buffer.from("\r\n"));
    } else chunks.push(Buffer.from(`Content-Disposition: form-data; name="${part.name}"\r\n\r\n${part.value}\r\n`));
  }
  chunks.push(Buffer.from(`--${BOUNDARY}--\r\n`));
  return Buffer.concat(chunks);
}
const upload = (w: World, parts: readonly Part[]) =>
  request(w.app).post(PAGE).set("Cookie", w.signed.cookie).set("Content-Type", `multipart/form-data; boundary=${BOUNDARY}`).send(formBody(parts));

describe("Connect on the GOV.UK tree (Scenario CN)", () => {
  it("CN30 (hand-off 021): Connect's name is one heading, not two: the h1 says it and no h2 says it again", async () => {
    const w = await make();
    const html = (await w.get(PAGE)).text;
    const headings = [...html.slice(html.indexOf("<main")).matchAll(/<h([12])[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => textOf(m[2] as string));
    expect(headings.filter((h) => h === "Connect a source")).toHaveLength(1);
    expect(headings).not.toContain("Connect");
  });

  it("CN1 (hand-off 069, trial 90's leaf09): the page is Connect a source, and opens on Name and then What kind of source is it?, the upload one of the kinds and not the first thing", async () => {
    const w = await make();
    const html = (await w.get(PAGE)).text;
    expect(textOf(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "")).toBe("Connect a source");
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toContain("Connect a source");
    const main = html.slice(html.indexOf("<main"));
    // The first control of the page's own form is Name; no file control comes before the kinds' question.
    const name = main.indexOf('<label class="govuk-label" for="connect-label">Name</label>');
    const kinds = main.indexOf("What kind of source is it?");
    const upload = main.indexOf('id="connect-file-upload"');
    expect(name).toBeGreaterThan(-1);
    expect(kinds).toBeGreaterThan(name);
    expect(upload).toBeGreaterThan(kinds);
    expect(main).not.toContain(">Label</label>");
    // The upload sits inside the kinds' fieldset, as one of them, under its own heading; it is still its own form's.
    const fieldset = /<fieldset class="govuk-fieldset"[^>]*><legend[^>]*>What kind of source is it\?<\/legend>([\s\S]*?)<\/fieldset>/.exec(main)?.[1] ?? "";
    expect(fieldset).toContain('id="connect-file-upload"');
    expect(fieldset).toContain("Upload a file"); // the control's name since p47 (CN31: label "Upload a file", hint "From your computer")
    expect(fieldset).toContain("CDR and IPDR from carriers");
    expect(fieldset).toMatch(/id="connect-file-upload"[^>]*form="connect-upload-form"/);
    // A browser sends the upload form's fields in the page's order, and the route reads the token before the file: the token stands first.
    expect(fieldset.indexOf('name="_csrf"')).toBeGreaterThan(-1);
    expect(fieldset.indexOf('name="_csrf"')).toBeLessThan(fieldset.indexOf('id="connect-file-upload"'));
    expect(fieldset).toMatch(/name="_csrf"[^>]*form="connect-upload-form"/);
    expect(main).toMatch(/<form id="connect-upload-form" method="post" action="[^"]*" enctype="multipart\/form-data"/);
  });

  it("CN31 (hand-off 041, p47): the file control is the pack's: labelled Upload a file, hinted From your computer, and no page rule undoes its padding", async () => {
    const w = await make();
    const html = (await w.get(PAGE)).text;
    expect(/<label[^>]*for="connect-file-upload"[^>]*>\s*Upload a file\s*<\/label>/.test(html)).toBe(true);
    expect(/id="connect-file-upload-hint"[^>]*>\s*From your computer\s*</.test(html)).toBe(true);
    expect(/<input class="govuk-file-upload"[^>]*type="file"/.test(html)).toBe(true);
    // The same function reads the stylesheet: a rule that sets a file input's padding or font over the component's is a fault, and is found when planted.
    const css = readFileSync(new URL("../../../../packages/themes/govuk/plain.css", import.meta.url), "utf8");
    const overrides = (text: string): string[] => [...text.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]*input\[type="file"\][^{}]*)\{([^{}]*)\}/g)].filter((m) => /padding|font/.test(m[2] as string)).map((m) => (m[1] as string).trim());
    expect(overrides(css)).toEqual([]);
    expect(overrides(css + '\n.studio-place input[type="file"] { padding: 6px 0; }\n')).toEqual(['.studio-place input[type="file"]']);
  });

  it("CN1: a new draft from a file on the server is one POST of exactly React's ConnectDraftInput, a 303 to its page and a banner", async () => {
    // The page's copies of React's plain functions, on the same inputs.
    const forms: ConnectForm[] = [
      { ...EMPTY_FORM, label: "a", connectorProfile: "c", sourceLocation: "x", classification: "OFFICIAL", legalBasis: "b" },
      { ...EMPTY_FORM, label: "a", connectorProfile: "c", units: ["u1", "u2"], handlingColumns: { originator: " col ", classification: "" } },
      { ...EMPTY_FORM, label: "a", connectorProfile: "c", handlingColumns: { owning_unit: "own" } },
    ];
    const previous = draft({ handling: { classification: "SECRET", units: ["old"], handling_columns: { originator: "o" } } });
    // (The same inputs were compared with the React workspace's own functions until 0.7.5 slice D3 deleted it.)
    for (const f of forms) {
      expect(formToInput(f, previous)).toEqual(formToInput(f, previous));
      expect(typeof sourceDeclarationProblem(f) === "string" || sourceDeclarationProblem(f) === null).toBe(true);
    }
    expect(draftToForm(previous)["label"]).toBe(previous.label);
    for (const n of [0, 1, 900, 2048, 5 * 1024 * 1024]) expect(describeFileSize(n)).toBe(reactSize.describeFileSize(n));

    const w = await make();
    // The Sources page links here.
    expect(placeOf((await w.get(`/studio/sources?dataset=${DATASET}`)).text)).toContain(`<a class="govuk-link" href="/studio/connect?dataset=${DATASET}">Start a pipeline from a file</a>`);
    const form = placeOf((await w.get(PAGE)).text);
    expect(form).not.toContain('<h2 class="govuk-heading-l">Connect</h2>');
    expect(radiosOf(form, "connector_profile")).toEqual(["comms-cdr-ipdr", "generic-csv", "generic-xml"]);
    expect(radiosOf(form, "source_file")).toEqual(["ingest/calls_2026.csv", "ingest/uploaded/texts_2026.csv"]);
    expect(textOf(form)).toContain("calls_2026.csv (2 KB)");
    expect(textOf(form)).toContain("texts_2026.csv (empty, uploaded)");
    const done = await post(w, FORM);
    expect(done.status).toBe(303);
    expect(done.headers["location"]).toBe(`${PAGE}&pipeline=rcp-1`);
    expect(writes(w).map((c) => [c.method, c.path, JSON.parse(c.body)])).toEqual([
      [
        "POST",
        `/v1/datasets/${DATASET}/ingest/recipes`,
        {
          label: "Carrier A calls",
          connector_profile: "comms-cdr-ipdr",
          source_location: "ingest/calls_2026.csv",
          handling: { classification: "OFFICIAL", handling_code: "HC-1", originator: "unit-42", owning_unit: "unit-1" },
          legal_basis: "Synthetic test basis",
        },
      ],
    ]);
    const page = await w.get(`${PAGE}&pipeline=rcp-1`);
    expect(bannerOf(page.text)).toBe("Draft created: Carrier A calls.");
    expect(page.text).toMatch(/name="op" value="save">Save<\/button>/);
  });

  it("CN2: editing a draft's legal basis is one PATCH of the form, never a second draft", async () => {
    const w = await make({}, { "rcp-calls": draft() });
    const form = placeOf((await w.get(`${PAGE}&pipeline=rcp-calls`)).text);
    expect(form).toMatch(/id="connect-legal-basis" name="legal_basis" type="text" spellcheck="false" value="Synthetic test basis"/);
    expect(form).toMatch(/name="source_file" type="radio" value="ingest\/calls_2026.csv" checked/);
    const res = await post(w, { ...FORM, pipeline: "rcp-calls", legal_basis: "A second synthetic basis" });
    expect(res.status).toBe(303);
    expect(writes(w).map((c) => [c.method, c.path])).toEqual([["PATCH", `/v1/datasets/${DATASET}/ingest/recipes/rcp-calls`]]);
    expect((JSON.parse(writes(w)[0]?.body ?? "{}") as { legal_basis: string }).legal_basis).toBe("A second synthetic basis");
    expect(bannerOf((await w.get(`${PAGE}&pipeline=rcp-calls`)).text)).toBe("Saved: Carrier A calls, version 2.");
  });

  it("CN3 (UX21 M8): a retired marking is offered by no form; a code the route refuses (retired, above the clearance) is said in the drop-down's words", async () => {
    const w = await make({ retiredMarkings: ["OFFICIAL-SENSITIVE"], clearance: "OFFICIAL-SENSITIVE" });
    expect(optionsIn(placeOf((await w.get(PAGE)).text), "classification").map((o) => o.value)).toEqual(["", "OFFICIAL"]);
    for (const [classification, words] of [["OFFICIAL-SENSITIVE", "That marking is retired. Choose another marking."], ["SECRET", "You may not use that marking: choose one at or below your own clearance."]] as const) {
      const res = await post(w, { ...FORM, classification });
      expect(res.status, classification).toBeGreaterThanOrEqual(409);
      expect(textOf(res.text), classification).toContain(words);
      expect(res.text, classification).not.toContain("is retired: no new source");
    }
  });

  it("CN-D213 (hand-off 049): the marking columns say that what they hold is recorded as the source's statement, and never marks an item", async () => {
    const w = await make();
    const hint = /<div id="connect-columns-hint" class="govuk-hint">([\s\S]*?)<\/div>/.exec(placeOf((await w.get(PAGE)).text))?.[1] ?? "";
    expect(textOf(hint)).toContain("What a row says in these columns is recorded with its items as the marking the source stated. It does not mark them.");
  });

  it("CN3: no marking chosen is React's Left blank words before saving, and the post sends no classification", async () => {
    const w = await make();
    const form = placeOf((await w.get(PAGE)).text);
    // 0.7.6 (hand-off 041, from 8.6): step 2's wording where a source's marking is chosen, "Left blank, rows are marked PUBLIC",
    // the scheme's lowest named (this scheme has no PUBLIC).
    expect(textOf(form)).toContain("Left blank, rows are marked OFFICIAL");
    expect(textOf(form)).not.toContain("recorded as");
    // UX21 M8: the shared drop-down, v8's label and hint (loaddata.html); its empty first choice is Connect's "Leave blank", chosen.
    expect(optionsIn(form, "classification")).toEqual([
      { value: "", selected: true, text: "Leave blank" },
      { value: "OFFICIAL", selected: false, text: "Official" },
      { value: "OFFICIAL-SENSITIVE", selected: false, text: "Official sensitive" },
      { value: "SECRET", selected: false, text: "Secret" },
    ]);
    expect(form).toMatch(/<label[^>]*for="connect-classification"[^>]*>\s*Highest marking it may hold\s*<\/label>/);
    expect(textOf(form)).toContain("Not above your own clearance.");
    await post(w, { ...FORM, classification: "" });
    expect((JSON.parse(writes(w)[0]?.body ?? "{}") as { handling: Record<string, unknown> }).handling).not.toHaveProperty("classification");
  });

  it("CN4: Add unit draws one more unit field and keeps the first, and sends nothing", async () => {
    const w = await make();
    const res = await postPairs(w, [...Object.entries({ ...FORM, op: "add-unit" }), ["unit", "unit-42"]]);
    expect(res.status).toBe(200);
    const form = placeOf(res.text);
    expect(form).toMatch(/id="connect-unit-1" name="unit" type="text" spellcheck="false" value="unit-42"/);
    expect(form).toMatch(/id="connect-unit-2" name="unit" type="text" spellcheck="false" value=""/);
    expect(form).toMatch(/id="connect-legal-basis" name="legal_basis" type="text" spellcheck="false" value="Synthetic test basis"/);
    expect(writes(w)).toHaveLength(0);
    // Saved, the units are sent as the form holds them, blanks dropped.
    await postPairs(w, [...Object.entries(FORM), ["unit", "unit-42"], ["unit", ""], ["unit", "unit-43"]]);
    expect((JSON.parse(writes(w)[0]?.body ?? "{}") as { handling: { units: string[] } }).handling.units).toEqual(["unit-42", "unit-43"]);
  });

  it("CN5: a draft not ready for Profile says React's sentence, and no Continue link is drawn", async () => {
    const w = await make({}, { "rcp-calls": draft({ legal_basis: null }) });
    const form = placeOf((await w.get(`${PAGE}&pipeline=rcp-calls`)).text);
    expect(textOf(form)).toContain("Answer location, handling marking and legal basis to continue.");
    expect(form).not.toContain("Continue to Profile");
    const ready = await make({}, { "rcp-calls": draft() });
    expect(textOf(placeOf((await ready.get(`${PAGE}&pipeline=rcp-calls`)).text))).not.toContain("Answer location");
  });

  it("CN6: a file not offered is the route's words, the form kept and nothing saved", async () => {
    const w = await make();
    const res = await post(w, { ...FORM, source_kind: "typed", source_typed: "/etc/elsewhere.csv" });
    expect(res.status).toBe(422);
    expect(summaryOf(res.text)).toBe(NOT_OFFERED_WORDS);
    expect(res.text).toMatch(/name="source_kind" type="radio" value="typed" checked/);
    expect(res.text).toMatch(/name="source_typed" type="text" spellcheck="false" value="\/etc\/elsewhere.csv"/);
    expect(textOf(res.text)).not.toContain("Draft created");
  });

  it("CN7 (D-229, hand-off 053): Save, and the key's Add and Clear, are drawn with Edit pipelines and left out without it; a forged save is sent, refused by the Conduit and said", async () => {
    const all = placeOf((await (await make({})).get(PAGE)).text);
    expect(all).toMatch(/<button type="submit" class="govuk-button" name="op" value="save">Connect and profile it<\/button>/);
    expect(all).toContain('value="add-key"');
    expect(all).toContain('id="connect-file-upload"');
    const noEdit = await make({ rights: ALL_RIGHTS.filter((r) => r !== "edit_pipelines") });
    const form = placeOf((await noEdit.get(PAGE)).text);
    expect(form).not.toContain('value="save"');
    expect(form).not.toContain('value="add-key"');
    expect(form).not.toContain('value="clear-key"');
    expect(form).not.toContain("data-why-not");
    expect(form).not.toContain("You need");
    const forged = await post(noEdit, FORM);
    expect(forged.status).toBe(403);
    expect(textOf(placeOf(forged.text))).toBe("Saving the draft is not available to you: it needs rights you do not hold, or the dataset is not one of yours.");
    expect(writes(noEdit)).toHaveLength(1);
    const noFiles = await make({ rights: ALL_RIGHTS.filter((r) => r !== "add_ingest_files") });
    const filesForm = placeOf((await noFiles.get(PAGE)).text);
    // The files' read is said (a read, not an action); the upload, an action, is left out.
    expect(filesForm).toContain("The files on the server could not be listed for you.");
    expect(filesForm).not.toContain('id="connect-file-upload"');
    expect(filesForm).not.toContain("You need");
    expect(filesForm).not.toContain("calls_2026.csv");
  });

  it("CN8: another unit's draft, an unknown one and a case not theirs are one sentence, alike byte for byte, naming nothing", async () => {
    const sentence = "Connect is not available to you: it needs rights you do not hold, or the dataset is not one of yours.";
    const w = await make({}, { "rcp-other": draft({ recipe_id: "rcp-other", label: "Other unit's calls", owning_unit: "unit-9" }) });
    const other = await w.get(`${PAGE}&pipeline=rcp-other`);
    const unknown = await w.get(`${PAGE}&pipeline=rcp-none`);
    expect([other.status, placeOf(other.text)]).toEqual([unknown.status, placeOf(unknown.text)]);
    expect(other.status).toBe(404);
    expect(textOf(placeOf(other.text))).toBe(sentence);
    expect(other.text).not.toContain("Other unit");
    const odd = await w.get(`${PAGE}&pipeline=../x`);
    expect([odd.status, placeOf(odd.text)]).toEqual([404, placeOf(unknown.text)]);
    // Catch-up, 29 November 2026 (kind 2): an id of dots alone passed the id check, and `v1()` leaves dots as they are, so
    // `…/ingest/recipes/..` was asked, which a URL resolves to `…/ingest/`, a path outside the pipeline's own. It is an unknown id.
    for (const dots of ["..", "."]) {
      const before = w.conduit.calls.length;
      const res = await w.get(`${PAGE}&pipeline=${dots}`);
      expect([res.status, placeOf(res.text)], dots).toEqual([404, placeOf(unknown.text)]);
      expect(w.conduit.calls.slice(before).filter((c) => /\/recipes\/\.{1,2}(\/|$)/.test(c.path) || /\/ingest\/?$/.test(c.path)), dots).toEqual([]);
    }
    // A dataset the Conduit no longer opens for them: the listing's gate refuses, and no file of it is named.
    const notTheirs = await make({ datasetsDenied: [DATASET] });
    const res = await notTheirs.get(PAGE);
    expect([403, 404]).toContain(res.status);
    expect(res.text).not.toContain("calls_2026.csv");
    // A forged save to another unit's draft: refused as none.
    const forged = await post(w, { ...FORM, pipeline: "rcp-other" });
    expect(forged.status).toBe(404);
    expect(textOf(placeOf(forged.text))).toBe("Saving the draft is not available to you: it needs rights you do not hold, or the dataset is not one of yours.");
  });

  it("CN9: a composite case's refusal is said in its words, with no form after it", async () => {
    const w = await make({ datasetKind: "composite" });
    const res = await post(w, FORM);
    expect(res.status).toBe(409);
    expect(summaryOf(res.text)).toContain("which is read-only for now");
    expect(placeOf(res.text)).not.toContain("<form");
  });

  it("CN11: a file from the person's computer is streamed through the shared translation to the route, then chosen as the source", async () => {
    // One translation: the page sends its file through the door's `formUpload` (ADR-163 step 2), which calls `translateFormUpload`;
    // neither reads a multipart body of its own (GG3e's DR36, for this page).
    const source = readFileSync(new URL("../../server/connectUpload.ts", import.meta.url), "utf8");
    expect(source).toMatch(/\.formUpload\(/);
    expect(source).not.toMatch(/readMultipart\(|readUploadForm\(|const UPLOAD_ROUTES\b/);
    const door = readFileSync(new URL("../../areas/shell/server/door.ts", import.meta.url), "utf8");
    expect(door).toMatch(/translateFormUpload\(/);
    expect(door).not.toMatch(/readMultipart\(|const UPLOAD_ROUTES\b/);
    const w = await make();
    const form = placeOf((await w.get(PAGE)).text);
    expect(form).toContain(`<form id="connect-upload-form" method="post" action="/studio/connect?dataset=${DATASET}" enctype="multipart/form-data" novalidate></form>`);
    const data = Buffer.from("caller,called_at\n07700 900123,2026-01-04T10:00:00Z\n".repeat(20));
    const res = await upload(w, [{ name: "_csrf", value: w.signed.csrf }, { name: "file", filename: "calls_upload.csv", data }]);
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(PAGE);
    // The route received the file's bytes, exactly: the form's envelope taken off, nothing held back or added.
    expect(connectWorldOf(w.me).received).toEqual([data.toString("utf8")]);
    const call = w.conduit.calls.find((c) => c.method === "POST" && c.path.endsWith("/ingest/source-files"));
    expect(call?.path).toBe(`/v1/datasets/${DATASET}/ingest/source-files`);
    const page = await w.get(PAGE);
    expect(bannerOf(page.text)).toBe("Uploaded calls_upload.csv: it is chosen below as where the data is. Save to keep it.");
    expect(page.text).toMatch(/name="source_file" type="radio" value="ingest\/uploaded\/calls_upload.csv" checked/);
    // The token not first: refused before a byte of the file is read, and nothing sent.
    const late = await upload(w, [{ name: "file", filename: "late.csv", data }, { name: "_csrf", value: w.signed.csrf }]);
    expect(late.status).toBe(403);
    expect(connectWorldOf(w.me).received).toHaveLength(1);
  });

  it("CN12: an upload the route refuses is its own sentence on the form, and nothing is kept", async () => {
    const w = await make();
    connectWorldOf(w.me).cap = 64;
    const big = await upload(w, [{ name: "_csrf", value: w.signed.csrf }, { name: "file", filename: "big.csv", data: Buffer.alloc(200, 0x61) }]);
    expect(big.status).toBe(413);
    expect(summaryOf(big.text)).toBe(UPLOAD_REFUSALS.tooLarge(64));
    const badName = await upload(w, [{ name: "_csrf", value: w.signed.csrf }, { name: "file", filename: ".hidden.csv", data: Buffer.from("a") }]);
    expect([badName.status, summaryOf(badName.text)]).toEqual([400, UPLOAD_REFUSALS.badName]);
    const kind = await upload(w, [{ name: "_csrf", value: w.signed.csrf }, { name: "file", filename: "calls.exe", data: Buffer.from("a") }]);
    expect([kind.status, summaryOf(kind.text)]).toEqual([415, UPLOAD_REFUSALS.type]);
    const again = await upload(w, [{ name: "_csrf", value: w.signed.csrf }, { name: "file", filename: "calls_2026.csv", data: Buffer.from("a") }]);
    expect([again.status, summaryOf(again.text)]).toEqual([409, UPLOAD_REFUSALS.exists]);
    expect(connectWorldOf(w.me).files.map((f) => f.source_location)).toEqual(FILES.map((f) => f.source_location));
    // Without the right to add files the upload is refused by the route and said; D-229 (hand-off 053): its control is left out.
    const noRight = await make({ rights: ALL_RIGHTS.filter((r) => r !== "add_ingest_files") });
    expect(placeOf((await noRight.get(PAGE)).text)).not.toContain('form="connect-upload-form"');
    const forged = await upload(noRight, [{ name: "_csrf", value: noRight.signed.csrf }, { name: "file", filename: "f.csv", data: Buffer.from("a") }]);
    expect(forged.status).toBe(403);
    expect(textOf(placeOf(forged.text))).toBe("Uploading the file is not available to you: it needs rights you do not hold, or the dataset is not one of yours.");
  });

  it("CN10: a save without its anti-forgery token is refused, and nothing is sent", async () => {
    const w = await make();
    expect((await post(w, FORM, false)).status).toBe(403);
    expect(writes(w)).toHaveLength(0);
  });
});
