/**
 * The marking drop-down (0.7.6 item UX18, M5; `06_DECISIONS.md` ADR-157 decision 7): the one shared reader of `GET /v1/markings`
 * (`server/views/markingChoiceWords.ts`) and the one macro (`views/markingSelect.njk`), and the first form drawn with them, adding a file
 * to a case (`server/document.ts`). M8 puts every other form that sets a marking on the same two.
 *
 * The proof is the real service started for the GOV.UK tree and a fixture Conduit (`documentConduit.ts`) that answers `GET /v1/markings`
 * as `markings_route` does (the managed list's markings not retired, at or below the reader's clearance, lowest first, none for a
 * clearance on no list) and refuses an upload's code as `upload_document_route` does (off the list, retired, above the clearance), before
 * the body. Every marking's label differs from its code, so a page that shows a code or sends a label is seen. Synthetic (rule 9).
 *
 * Which test fails if the invariant is broken (rule 12), each shown red with the fault planted at its real call site (rule 15):
 *  - the form works out its own choices (the handling scheme's list cut at `GET /v1/me`'s clearance) in place of the route's    -> MC1, MC2
 *  - a label sent in place of a code, or a code shown in place of a label                                                        -> MC1, MC6
 *  - a retired marking, or one above the clearance, offered                                                                      -> MC2
 *  - a clearance offered nothing drawn as an empty select                                                                        -> MC3
 *  - a body not of the route's shape read as a list, or a guessed one drawn                                                      -> MC4, MC7
 *  - the choice lost when the form is drawn again                                                                                -> MC5
 *  - the Conduit's refusal of a code off the list, retired or above the clearance not modelled, or said raw                      -> MC6
 *  - the macro not reusable as it is: another field's name, id, hint or kept code                                                -> MC8
 */
import { JSDOM } from "jsdom";
import nunjucks from "nunjucks";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { DEFAULT_PACK, packTemplateFolders } from "../../server/pack.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { ADD_WORDS } from "../../server/views/documentWords.js";
import { MARKING_CHOICE_WORDS, MARKINGS_PATH, markingChoicesOf } from "../../server/views/markingChoiceWords.js";
import { FRAME_READS } from "../support/frameRead.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { MARKINGS, documentConduit } from "./documentConduit.js";
import type { DocumentConduit, DocumentConduitOptions, FxMarking, Reader } from "./documentConduit.js";
import { INVESTIGATE_PARTS } from "../support/rights.js";

const VIEWS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "views");
const UNIT = "harbour-unit";
const CASE = "c-harbour";
const FORM = `/cases/document?case=${CASE}&add=1`;
const POST = `/cases/document?case=${CASE}`;
const LEGAL = "Synthetic: section 99 of a made-up Act, for this test alone";

/** The list: OFFICIAL-SENSITIVE retired. The reader is cleared for SECRET; the deployment holds up to TOP SECRET. */
const LIST: FxMarking[] = MARKINGS.map((m) => (m.code === "OFFICIAL-SENSITIVE" ? { ...m, retired: true } : { ...m }));

const stops: (() => Promise<void>)[] = [];
afterEach(async () => {
  while (stops.length > 0) await stops.pop()?.();
});

interface World {
  app: Express;
  conduit: DocumentConduit;
  fixture: DocumentConduitOptions;
  reader: Reader;
  cookie: string;
  csrf: string;
}

async function world(options: { clearance?: string; markings?: FxMarking[]; reads_answer?: DocumentConduitOptions["reads_answer"] } = {}): Promise<World> {
  const token = bearer();
  const reader: Reader = { token, unit: UNIT, rights: [...INVESTIGATE_PARTS, "extract_files"], levels: { [CASE]: "editor" }, clearance: 2, clearance_name: options.clearance ?? "SECRET" };
  const fixture: DocumentConduitOptions = { readers: [reader], cases: [{ id: CASE, owning_unit: UNIT }], documents: [], markings: options.markings ?? LIST, ceiling: "TOP SECRET", reads_answer: options.reads_answer };
  const conduit = await documentConduit(fixture);
  stops.push(() => conduit.stop());
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 8 * 1024 * 1024, upstreamTimeoutSeconds: 2 },
  });
  const res = await request(app).get("/session/sign-in");
  const cookie = cookieFrom(res);
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, fixture, reader, cookie, csrf: csrfFromPage(home.text) };
}

/** The fixture's own answer to `GET /v1/markings` for the world's reader: what the drop-down must offer, no more and no less. */
async function routeAnswer(w: World): Promise<unknown> {
  const res = await fetch(`${w.conduit.url}${MARKINGS_PATH}`, { headers: { Authorization: `Bearer ${w.reader.token}` } });
  return res.json();
}

// ------------------------------------------------------------------------------------------------ a form, as a browser sends one

const BOUNDARY = "----synthetic-boundary-m5";
function formBody(parts: readonly ({ name: string; value: string } | { name: string; filename: string; data: Buffer })[]): Buffer {
  const chunks: Buffer[] = [];
  for (const part of parts) {
    chunks.push(Buffer.from(`--${BOUNDARY}\r\n`));
    if ("filename" in part) {
      chunks.push(Buffer.from(`Content-Disposition: form-data; name="${part.name}"; filename="${part.filename}"\r\nContent-Type: image/png\r\n\r\n`), part.data, Buffer.from("\r\n"));
    } else {
      chunks.push(Buffer.from(`Content-Disposition: form-data; name="${part.name}"\r\n\r\n${part.value}\r\n`));
    }
  }
  chunks.push(Buffer.from(`--${BOUNDARY}--\r\n`));
  return Buffer.concat(chunks);
}
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(512, 0x5a)]);
const post = (w: World, classification: string, legal = LEGAL) =>
  request(w.app)
    .post(POST)
    .set("Cookie", w.cookie)
    .set("Content-Type", `multipart/form-data; boundary=${BOUNDARY}`)
    .send(formBody([{ name: "_csrf", value: w.csrf }, { name: "classification", value: classification }, { name: "legal_basis", value: legal }, { name: "file", filename: "gate.png", data: PNG }]));

// ------------------------------------------------------------------------------------------------ reading a page

interface Drawn {
  id: string;
  name: string;
  label: string | undefined;
  labelFor: string | undefined;
  hint: string | undefined;
  describedBy: string[];
  error: string | undefined;
  /** The offered markings, without the empty first choice. */
  options: { value: string; text: string; selected: boolean }[];
  /** The empty first choice ("Choose a marking"), read apart: `undefined` when the select has none. */
  prompt: { text: string; selected: boolean } | undefined;
}

/** The marking drop-down in `html`'s main, as a browser reads it; `undefined` when there is none. */
function drawnIn(html: string, id = "marking"): Drawn | undefined {
  const doc = new JSDOM(html).window.document;
  const main = doc.querySelector("main") ?? doc.body;
  const select = main.querySelector(`select#${id}`);
  if (!select) return undefined;
  const label = main.querySelector(`label[for="${id}"]`);
  const describedBy = (select.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
  const said = (suffix: string): string | undefined => describedBy.map((d) => doc.getElementById(d)).find((el) => el?.id.endsWith(suffix))?.textContent?.replace(/\s+/g, " ").trim();
  return {
    id: select.id,
    name: select.getAttribute("name") ?? "",
    label: label?.textContent?.replace(/\s+/g, " ").trim(),
    labelFor: label?.getAttribute("for") ?? undefined,
    hint: said("-hint"),
    describedBy,
    error: said("-error"),
    options: Array.from(select.querySelectorAll("option")).filter((o) => (o.getAttribute("value") ?? "") !== "").map((o) => ({ value: o.getAttribute("value") ?? "", text: (o.textContent ?? "").trim(), selected: o.hasAttribute("selected") })),
    prompt: (() => {
      const first = select.querySelector("option");
      return first && (first.getAttribute("value") ?? "") === "" ? { text: (first.textContent ?? "").trim(), selected: first.hasAttribute("selected") } : undefined;
    })(),
  };
}
const mainText = (html: string): string => (new JSDOM(html).window.document.querySelector("main")?.textContent ?? "").replace(/\s+/g, " ").trim();
const hasForm = (html: string): boolean => new JSDOM(html).window.document.querySelector('main form[enctype="multipart/form-data"]') !== null;
const anySelect = (html: string): boolean => new JSDOM(html).window.document.querySelector("main select") !== null;
const summaryOf = (html: string): { text: string; href: string | undefined }[] =>
  Array.from(new JSDOM(html).window.document.querySelectorAll(".govuk-error-summary li a")).map((a) => ({ text: (a.textContent ?? "").trim(), href: a.getAttribute("href") ?? undefined }));

// ------------------------------------------------------------------------------------------------ the cases

describe("the marking drop-down (UX18 M5, ADR-157 decision 7)", () => {
  it("MC1: offers exactly the route's choices, by label, sending codes, lowest first; reads GET /v1/markings and not the scheme", async () => {
    const w = await world();
    const answer = (await routeAnswer(w)) as { markings: { code: string; label: string }[] };
    w.conduit.calls.splice(0);
    const res = await request(w.app).get(FORM).set("Cookie", w.cookie);
    expect(res.status).toBe(200);
    const drawn = drawnIn(res.text);
    expect(drawn?.options.map((o) => ({ value: o.value, text: o.text }))).toEqual(answer.markings.map((m) => ({ value: m.code, text: m.label })));
    expect(drawn?.options.map((o) => o.value)).toEqual(["OFFICIAL", "SECRET"]);
    expect(drawn?.options.map((o) => o.text)).toEqual(["Official", "Secret"]);
    // No marking is chosen for the person: the first choice is the empty "Choose a marking", chosen (proposed, seat 5; v8 draws no
    // empty choice, so the lowest would show chosen, which waits for the owner's word as it eases under-marking).
    expect(drawn?.prompt).toEqual({ text: "Choose a marking", selected: true });
    expect(drawn?.options.some((o) => o.selected)).toBe(false);
    expect(drawn?.name).toBe("classification");
    // The page's own reads are the rights, the cases and the markings, each once; the scheme is the frame's alone, read once.
    expect(w.conduit.calls.map((c) => `${c.method} ${c.url}`).sort()).toEqual(["GET /v1/investigations", `GET ${MARKINGS_PATH}`, "GET /v1/me/rights", ...FRAME_READS].sort());
    // What the drop-down sends is what the route keeps: the code, end to end.
    const sent = await post(w, drawn?.options[1]?.value ?? "");
    expect(sent.status).toBe(303);
    expect(w.conduit.uploads.at(-1)?.query.get("classification")).toBe("SECRET");
  });

  it("MC2: a retired marking, and one above the clearance, are not offered, as the route leaves them out", async () => {
    const w = await world();
    const drawn = drawnIn((await request(w.app).get(FORM).set("Cookie", w.cookie)).text);
    const offered = drawn?.options.map((o) => o.value) ?? [];
    expect(offered).not.toContain("OFFICIAL-SENSITIVE");
    expect(offered).not.toContain("TOP SECRET");
    // Restored, the retired one is offered again in its place; a lower clearance is offered less.
    const restored = await world({ markings: MARKINGS.map((m) => ({ ...m })) });
    expect(drawnIn((await request(restored.app).get(FORM).set("Cookie", restored.cookie)).text)?.options.map((o) => o.value)).toEqual(["OFFICIAL", "OFFICIAL-SENSITIVE", "SECRET"]);
    const lower = await world({ clearance: "OFFICIAL" });
    expect(drawnIn((await request(lower.app).get(FORM).set("Cookie", lower.cookie)).text)?.options.map((o) => o.value)).toEqual(["OFFICIAL"]);
  });

  it("MC3: a clearance offered nothing draws the form's own words and no form, never an empty select", async () => {
    for (const w of [await world({ clearance: "UNLISTED" }), await world({ clearance: "OFFICIAL", markings: [{ code: "OFFICIAL", label: "Official", retired: true }, { code: "SECRET", label: "Secret" }] })]) {
      expect(await routeAnswer(w)).toEqual({ markings: [] });
      const res = await request(w.app).get(FORM).set("Cookie", w.cookie);
      expect(res.status).toBe(200);
      expect(mainText(res.text)).toContain(ADD_WORDS.noMarkings);
      expect(hasForm(res.text)).toBe(false);
      expect(anySelect(res.text)).toBe(false);
    }
  });

  it("MC4: an answer not of the route's shape draws no form and says the markings could not be read", async () => {
    const bodies: unknown[] = [
      { markings: [{ code: "OFFICIAL" }] },
      { markings: [{ code: "OFFICIAL", label: "" }] },
      { markings: [{ code: 1, label: "Official" }] },
      { markings: [{ code: "OFFICIAL", label: "Official" }, { code: "OFFICIAL", label: "Official again" }] },
      { markings: [{ code: "OFFICIAL", label: "Official" }, { code: "SECRET", label: " official " }] },
      { markings: "OFFICIAL" },
      [{ code: "OFFICIAL", label: "Official" }],
      // The handling scheme's shape: never read as the list.
      { name: "synthetic", classification: ["OFFICIAL", "SECRET"] },
      null,
    ];
    for (const body of bodies) {
      const w = await world({ reads_answer: { markings: { status: 200, body } } });
      const res = await request(w.app).get(FORM).set("Cookie", w.cookie);
      expect(res.status, JSON.stringify(body)).toBe(502);
      expect(hasForm(res.text), JSON.stringify(body)).toBe(false);
      expect(anySelect(res.text), JSON.stringify(body)).toBe(false);
      expect(mainText(res.text), JSON.stringify(body)).toContain(MARKING_CHOICE_WORDS.unreadable);
    }
    const failed = await world({ reads_answer: { markings: { status: 500, body: { detail: "Internal Server Error" } } } });
    const res = await request(failed.app).get(FORM).set("Cookie", failed.cookie);
    expect(res.status).toBe(502);
    expect(hasForm(res.text)).toBe(false);
    expect(mainText(res.text)).toContain(MARKING_CHOICE_WORDS.unreadable);
  });

  it("MC5: drawn again after a problem, the form keeps the marking chosen, by its code", async () => {
    const w = await world();
    const res = await post(w, "SECRET", "   ");
    expect(res.status).toBe(422);
    expect(summaryOf(res.text)).toEqual([{ text: ADD_WORDS.needLegal, href: "#legal-basis" }]);
    expect(drawnIn(res.text)?.options).toEqual([
      { value: "OFFICIAL", text: "Official", selected: false },
      { value: "SECRET", text: "Secret", selected: true },
    ]);
    expect(w.conduit.uploads).toEqual([]);
  });

  it("MC6: the Conduit refuses a code off the list, a label, a retired code and one above the clearance, before the body; said at the field", async () => {
    const w = await world();
    const cases: [string, number, string][] = [
      ["CONFIDENTIAL", 422, MARKING_CHOICE_WORDS.notAMarking],
      ["Secret", 422, MARKING_CHOICE_WORDS.notAMarking],
      ["OFFICIAL-SENSITIVE", 422, MARKING_CHOICE_WORDS.retired],
      ["TOP SECRET", 409, MARKING_CHOICE_WORDS.aboveClearance],
    ];
    for (const [code, status, words] of cases) {
      const res = await post(w, code);
      expect(res.status, code).toBe(status);
      expect(summaryOf(res.text), code).toEqual([{ text: words, href: "#marking" }]);
      const drawn = drawnIn(res.text);
      expect(drawn?.error, code).toContain(words);
      expect(mainText(res.text), code).not.toContain("is not one of this deployment's markings");
      expect(mainText(res.text), code).not.toContain(`${code} is`);
    }
    // Nothing kept, and the Conduit's answer came before it took the body (`refuse`'s early answer).
    expect(w.fixture.documents).toEqual([]);
    expect(w.conduit.uploads.map((u) => u.query.get("classification"))).toEqual(cases.map((c) => c[0]));
  });

  it("MC7: the reader takes the route's shape and nothing else", () => {
    expect(markingChoicesOf({ markings: [] })).toEqual([]);
    expect(markingChoicesOf({ markings: [{ code: "OFFICIAL", label: "Official" }, { code: "SECRET", label: "Secret" }] })).toEqual([
      { code: "OFFICIAL", label: "Official" },
      { code: "SECRET", label: "Secret" },
    ]);
    for (const body of [undefined, null, "OFFICIAL", [], {}, { markings: {} }, { markings: [null] }, { markings: [{ code: "", label: "x" }] }, { markings: [{ code: "x", label: "   " }] }]) {
      expect(markingChoicesOf(body), JSON.stringify(body)).toBeUndefined();
    }
  });

  it("MC8: the macro is the same for any form: another field's name and id, its hint, the code kept chosen, its error", () => {
    const env = new nunjucks.Environment(new nunjucks.FileSystemLoader([VIEWS, ...packTemplateFolders(DEFAULT_PACK)]), { autoescape: true });
    const html = env.renderString(
      `{% from "markingSelect.njk" import markingSelect %}<main>{{ markingSelect({ choices: choices, name: "highest_marking", id: "highest-marking", value: "SECRET", hint: "Not above your own clearance.", error: "Choose a marking" }) }}</main>`,
      { choices: [{ code: "OFFICIAL", label: "Official" }, { code: "SECRET", label: "Secret <b>" }] },
    );
    const drawn = drawnIn(`<html><body>${html}</body></html>`, "highest-marking");
    expect(drawn).toMatchObject({ id: "highest-marking", name: "highest_marking", label: "Marking", labelFor: "highest-marking", hint: "Not above your own clearance." });
    expect(drawn?.error).toContain("Choose a marking");
    expect(drawn?.options).toEqual([
      { value: "OFFICIAL", text: "Official", selected: false },
      { value: "SECRET", text: "Secret <b>", selected: true },
    ]);
    expect(html).toContain("data-marking-choice");
  });

  it("MC9: accessible as the tree's other fields: labelled by its label, its hint read with it, an error linked from the summary", async () => {
    const w = await world();
    const form = drawnIn((await request(w.app).get(FORM).set("Cookie", w.cookie)).text);
    expect(form).toMatchObject({ label: MARKING_CHOICE_WORDS.label, labelFor: "marking", hint: ADD_WORDS.markingHint });
    expect(form?.describedBy.some((d) => d.endsWith("-hint"))).toBe(true);
    const refused = await post(w, "OFFICIAL-SENSITIVE");
    const drawn = drawnIn(refused.text);
    expect(drawn?.describedBy.some((d) => d.endsWith("-error"))).toBe(true);
    expect(summaryOf(refused.text)[0]?.href).toBe(`#${drawn?.id}`);
  });
});
