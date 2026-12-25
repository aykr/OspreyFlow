/**
 * Reports › Reports built in this case: a report's design out as a file, and a file brought in (0.7.7 item W5; the drawing's control 3),
 * a page of the GOV.UK tree, whole with scripts off. No route is added: the page asks the three the Conduit has
 * (`GET …/canvas-reports/{id}/definition`, `POST …/canvas-reports/import/preview`, `POST …/canvas-reports/import`), each at `investigate`
 * and `record_assessment`, an Editor's.
 *
 *   GET  /reports/canvas?case=…&import=1                  the file field, "See what it would make"
 *   POST /reports/canvas?case=…&import=1  (multipart)     the file read by `readUploadForm` (the token its first part), then the preview
 *   POST /reports/canvas?case=…&import=1  (url-encoded)   "Make this report": one call to the import, then a 303 to the new draft
 *   GET  /reports/canvas?case=…&report=…&download=1       the design as a file, the route's own Content-Disposition
 *
 * The Conduit is `reportCanvasConduit.ts`, which refuses what the real routes refuse (rule 15: the definition's refusals in the route's
 * own sentences, a 403 for a right or for a level, a 404 for a case or a report not there, a body that is not the route's FastAPI's 422).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the list not offering the import and each row's download to an Editor, or offering them to a Viewer                      -> WD1
 *  - the import page missing its words, its file field or its multipart form, or drawn to a Viewer                           -> WD2
 *  - the preview not saying the draft, the blocks in order and the note; or writing anything                                -> WD3
 *  - the import not one POST, the file in a redirect or an address, or the report published, or not said once                -> WD4
 *  - a refusal of the route (a file it will not read) not said in the route's own words, or the import still called         -> WD5
 *  - a person the route refuses (level, right) shown the form's answer, or their file read before the right is known          -> WD6
 *  - a file taken with a wrong token, an over-large file, or no file at all                                                  -> WD7
 *  - the download not the route's file with the route's own Content-Disposition, or given to a Viewer, or an unknown report  -> WD8
 *  - a report made by an import not marked on the list, or one not made by an import marked, or a missing field read as true  -> WD10
 *  - an address nothing serves (import with a report, a download with none, other values) answering anything but not found     -> WD9
 */
import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { ALL_PAGES } from "../../server/allPages.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { submit } from "../kit/scriptsOff.js";
import type { OpenedPage, RecordedConduit } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { withoutCaseBar } from "../support/caseBar.js";
import { CASE } from "./dossiersConduit.js";
import { reportsOf } from "../../server/views/reportCanvasWords.js";
import { reportCanvasConduit } from "./reportCanvasConduit.js";
import type { CanvasConduit } from "./reportCanvasConduit.js";

const LIST = `/reports/canvas?case=${CASE}`;
const IMPORT = `${LIST}&import=1`;
const ONE = `${LIST}&report=r-calls`;
const BASE = `/v1/investigations/${CASE}/canvas-reports`;
const conduits: CanvasConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

/** A design a case could have given: a title and four blocks (synthetic). */
const DESIGN = [
  "apiVersion: ospreyflow.io/v1", "kind: ReportDefinition", "metadata:", "  title: Calls to Wing F, by week", "spec:", "  blocks:",
  "  - source: event", "    kind: CALLED", "    view: over_time",
  "  - source: event", "    kind: CALLED", "    view: table",
  "  - source: item", "    kind: Person", "    view: breakdown", "    property: Wing",
  "  - source: event", "    kind: VISITED", "    view: count", "    date_from: '2026-03-01'",
].join("\n") + "\n";
const SECRETWORD = "Calls to Wing F, by week";

interface Signed {
  app: Express;
  cookie: string;
  conduit: CanvasConduit;
}

async function signedIn(as: string, uploadMaxBytes: number = 1024 * 64): Promise<Signed> {
  const token = bearer();
  const conduit = await reportCanvasConduit([{ token, key: as }]);
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }), identityProvider: providerFor(token), sessionSecret: generateSecret(48),
    pages: ALL_PAGES, tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024 * 64, uploadMaxBytes, upstreamTimeoutSeconds: 2 },
  });  // fmt: skip
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  return { app, cookie, conduit };
}

async function open(w: Signed, path: string): Promise<OpenedPage> {
  const res = await request(w.app).get(path).set("Cookie", w.cookie);
  const stub = { url: "", calls: [], unrecorded: [], sent: [], close: async () => undefined } as unknown as RecordedConduit;
  return { url: path, status: res.status, html: res.text, text: textOf(res.text), res, app: w.app, cookie: w.cookie, calls: [], unrecorded: [], conduit: stub };
}

const mainOf = (html: string): Element => new JSDOM(withoutCaseBar(html)).window.document.querySelector("main") as Element;
const textIn = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const csrfOf = (html: string): string => (/name="_csrf" value="([^"]+)"/.exec(html) ?? [])[1] ?? "";
const writes = (w: Signed): string[] => w.conduit.calls.filter((c) => c.method !== "GET" && c.url.startsWith("/v1/investigations")).map((c) => `${c.method} ${c.url}`);

/** The browser's upload: the token and the action first, then the file. */
async function upload(w: Signed, file: string | Buffer | undefined, token?: string, path: string = IMPORT): Promise<ReturnType<ReturnType<typeof request>["post"]>> {
  const page = await open(w, IMPORT);
  const sent = request(w.app).post(path).set("Cookie", w.cookie).field("_csrf", token ?? csrfOf(page.html)).field("action", "preview");
  return file === undefined ? sent : sent.attach("file", Buffer.from(file), { filename: "design.report.yaml", contentType: "application/octet-stream" });
}

/** A preview opened as the page draws it. */
async function previewOf(w: Signed, file: string): Promise<OpenedPage> {
  const res = await upload(w, file);
  const stub = { url: "", calls: [], unrecorded: [], sent: [], close: async () => undefined } as unknown as RecordedConduit;
  return { url: IMPORT, status: res.status, html: res.text, text: textOf(res.text), res, app: w.app, cookie: w.cookie, calls: [], unrecorded: [], conduit: stub };
}

describe("a report's design out as a file, and in (0.7.7 W5)", () => {
  it("WD1: the list offers an Editor the import and each row's download; a Viewer is offered neither", async () => {
    const editor = await open(await signedIn("alex"), LIST);
    expect(editor.status).toBe(200);
    const main = mainOf(editor.html);
    const bring = Array.from(main.querySelectorAll("a, button")).find((a) => textIn(a) === "Bring in a report from a file");
    expect(bring?.getAttribute("href")).toBe(IMPORT);
    expect(bring?.className).toContain("govuk-button--secondary");
    const down = Array.from(main.querySelectorAll("#reports-table a")).find((a) => textIn(a).startsWith("Download its design"));
    expect(textIn(down)).toBe("Download its design of Calls around the throw-overs");
    expect(down?.querySelector(".visually-hidden")?.textContent).toBe(" of Calls around the throw-overs");
    expect(down?.getAttribute("href")).toBe(`${ONE}&download=1`);
    expect(editor.text).toContain("A design is the title and the blocks. It holds no data, no figures and no names. Each download is recorded.");
    await checkPage(editor);
    const viewer = await open(await signedIn("olu"), LIST);
    expect(viewer.status).toBe(200);
    expect(viewer.text).not.toContain("Bring in a report from a file");
    expect(viewer.text).not.toContain("Download its design");
    expect(viewer.text).not.toContain("A design is the title");
  });

  it("WD2: the import page is the file field and its button, in a multipart form with the token first; a Viewer is shown no form", async () => {
    const page = await open(await signedIn("alex"), IMPORT);
    expect(page.status).toBe(200);
    const main = mainOf(page.html);
    expect(textIn(main.querySelector(".govuk-back-link"))).toBe("Reports");
    expect(main.querySelector(".govuk-back-link")?.getAttribute("href")).toBe(LIST);
    // C.1 (058): the drawing keeps the Reports frame round it: the h1 Reports, Create a new report, the tab row; the page's own heading is its h2.
    expect(textIn(main.querySelector("h1"))).toBe("Reports");
    expect(textIn(main.querySelector("h2"))).toBe("Bring in a report from a file");
    expect(main.querySelector("nav[aria-label], .app-case-tabs, [role=tablist], .app-reports-tabs"), "the tab row").not.toBeNull();
    expect(textIn(main.querySelector("label"))).toBe("Choose the file");
    expect(page.text).toContain("A report's design, downloaded from a case here or on another install.");
    const form = main.querySelector("form[enctype='multipart/form-data']");
    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.querySelector("input[type=file]")?.getAttribute("name")).toBe("file");
    expect(form?.querySelector("input")?.getAttribute("name")).toBe("_csrf");
    expect(textIn(form?.querySelector("button"))).toBe("See what it would make");
    await checkPage(page);
    const viewer = await open(await signedIn("olu"), IMPORT);
    expect(viewer.status).toBe(403);
    expect(mainOf(viewer.html).querySelector("form")).toBeNull();
    const reports = await open(await signedIn("reports"), IMPORT);
    expect(reports.status).toBe(403);
    expect(reports.text).toContain("You need the right “Write case reports”");
  });

  it("WD3: the preview says what it would make, the blocks in order, and writes nothing", async () => {
    const w = await signedIn("alex");
    const page = await previewOf(w, DESIGN);
    expect(page.status).toBe(200);
    const main = mainOf(page.html);
    expect(textIn(main.querySelector("h1"))).toBe("What it would make");
    expect(textIn(main.querySelector("main p, p"))).toContain("A new report in this case, Calls to Wing F, by week. It starts as a draft, and is not published.");
    const rows = Array.from(main.querySelectorAll("table tbody tr")).map((tr) => Array.from(tr.querySelectorAll("th, td")).map((c) => textIn(c)));
    expect(rows).toEqual([
      ["1", "A kind of event, CALLED, over time"],
      ["2", "A kind of event, CALLED, a table"],
      ["3", "A kind of item, Person, a breakdown by a property (Wing)"],
      ["4", "A kind of event, VISITED, a count"],
    ]);
    expect(page.text).toContain("Its figures are drawn from this case, as you may see it. Nothing has been saved yet.");
    expect(textIn(main.querySelector("form button"))).toBe("Make this report");
    expect(Array.from(main.querySelectorAll("a")).map((a) => textIn(a))).toContain("Cancel");
    await checkPage(page);
    // The one call: the preview, the file's text as the route's body; nothing written, nothing in an address.
    expect(writes(w)).toEqual([`POST ${BASE}/import/preview`]);
    const sent = w.conduit.calls.find((c) => c.url.endsWith("/import/preview"));
    expect(sent?.body).toEqual({ file: DESIGN });
    expect(w.conduit.world.reports.map((r) => r.id)).toEqual(["r-calls"]);
    expect(page.res.headers["location"]).toBeUndefined();
  });

  it("WD4: Make this report is one POST, never publishes, lands on the new draft saying so once; the file is in no redirect or address", async () => {
    const w = await signedIn("alex");
    const preview = await previewOf(w, DESIGN);
    const made = await submit(preview, { button: "Make this report" }, {});
    expect(made.status).toBe(200);
    expect(writes(w)).toEqual([`POST ${BASE}/import/preview`, `POST ${BASE}/import`]);
    expect(w.conduit.calls.filter((c) => c.url.includes("dry_run"))).toEqual([]);
    const report = w.conduit.world.reports[1]!;
    expect(report.published).toEqual([]);
    expect(report.versions).toHaveLength(1);
    expect(report.versions[0]!.blocks).toHaveLength(4);
    expect(textIn(mainOf(made.html).querySelector("h1"))).toBe(SECRETWORD);
    expect(made.text).toContain("The report is made from the file. It is a draft, and is not published.");
    expect(made.url).toContain(`report=${report.id}`);
    expect(made.url).not.toContain("apiVersion");
    // Said once.
    const again = await open(w, made.url);
    expect(again.text).not.toContain("The report is made from the file.");
    // The confirmation's own answer, by hand: a 303 whose address holds no part of the file.
    const hand = await request(w.app).post(IMPORT).set("Cookie", w.cookie).type("form").send({ _csrf: csrfOf(preview.html), action: "import", file: DESIGN });
    expect(hand.status).toBe(303);
    const to = String(hand.headers["location"]);
    expect(to).toMatch(/^\/reports\/canvas\?case=/);
    expect(decodeURIComponent(to)).not.toContain("ReportDefinition");
    expect(decodeURIComponent(to)).not.toContain("Wing F");
  });

  it("WD5: a file the route will not read is refused in the route's own words, at the file field, and nothing is made", async () => {
    const files: [string, string][] = [
      ["no kind", "title: nothing\n"],
      ["another kind", DESIGN.replace("ReportDefinition", "Pipeline")],
      ["another version", DESIGN.replace("ospreyflow.io/v1", "ospreyflow.io/v9")],
      ["a dossier block", DESIGN.replace("source: item", "source: dossier")],
      ["a view the source cannot show", DESIGN.replace("view: breakdown", "view: map")],
      ["an empty title", DESIGN.replace("title: Calls to Wing F, by week", "title: ")],
    ];
    for (const [name, text] of files) {
      const w = await signedIn("alex");
      const page = await previewOf(w, text);
      expect(page.status, name).toBe(422);
      const asked = w.conduit.calls.find((c) => c.url.endsWith("/import/preview"));
      expect(asked, name).toBeDefined();
      // The route's `detail`, whole, said in the summary and at the field.
      expect(page.text, name).toContain("The file cannot be imported: ");
      const main = mainOf(page.html);
      expect(main.querySelector(".govuk-error-summary a")?.getAttribute("href"), name).toBe("#design-file");
      expect(main.querySelector("#design-file-error"), name).not.toBeNull();
      expect(main.querySelector("input[type=file]"), name).not.toBeNull();
      expect(writes(w), name).toEqual([`POST ${BASE}/import/preview`]);
      expect(w.conduit.world.reports, name).toHaveLength(1);
      if (name === "no kind") await checkPage(page);
    }
    // Word for word: the route's sentence for a file of another kind, and for a dossier block, and the confirmation's own refusal.
    const w = await signedIn("alex");
    expect((await previewOf(w, DESIGN.replace("ReportDefinition", "Pipeline"))).text)
      .toContain("The file is not a report definition: its kind is 'Pipeline', and a report definition's is 'ReportDefinition'.");
    expect((await previewOf(w, DESIGN.replace("source: item", "source: dossier"))).text)
      .toContain("Block 3: a dossier block cannot be imported, since a dossier belongs to its case.");
    const page = await open(w, IMPORT);
    const hand = await request(w.app).post(IMPORT).set("Cookie", w.cookie).type("form").send({ _csrf: csrfOf(page.html), action: "import", file: "kind: Other\n" });
    expect(hand.status).toBe(422);
    expect(textOf(hand.text)).toContain("The file is not a report definition: its kind is 'Other', and a report definition's is 'ReportDefinition'.");
    expect(writes(w).filter((x) => x.endsWith("/import"))).toEqual([`POST ${BASE}/import`]);
    expect(w.conduit.world.reports).toHaveLength(1);
  });

  it("WD6: a person the route refuses is told as the page tells every refusal: by level, by right; the file is not read for a Viewer", async () => {
    // Vic holds the rights but is a Viewer of the case: the page offers nothing, and a hand-posted file is not taken in or sent.
    const vic = await signedIn("vic");
    const refused = await upload(vic, DESIGN);
    expect(refused.status).toBe(403);
    expect(textOf(refused.text)).toContain("Only an editor of this case can change its reports.");
    expect(vic.conduit.calls.filter((c) => c.url.includes("import"))).toEqual([]);
    // Edna is an Editor without `investigate`: the route's own refusal names the right.
    const edna = await signedIn("edna");
    const noRight = await upload(edna, DESIGN);
    expect(noRight.status).toBe(403);
    expect(textOf(noRight.text)).toContain("You need the right “Write case reports” to change this case's reports.");
    // The confirmation by hand, the same.
    const page = await open(vic, LIST);
    const hand = await request(vic.app).post(IMPORT).set("Cookie", vic.cookie).type("form").send({ _csrf: csrfOf(page.html), action: "import", file: DESIGN });
    expect(hand.status).toBe(403);
    expect(textOf(hand.text)).toContain("Only an editor of this case can change its reports.");
    expect(vic.conduit.world.reports).toHaveLength(1);
  });

  it("WD7: a wrong token takes no file; a file past the limit, and no file, are said at the field, with nothing sent", async () => {
    const w = await signedIn("alex");
    const wrong = await upload(w, DESIGN, "not-the-token");
    expect(wrong.status).toBe(403);
    expect(w.conduit.calls.filter((c) => c.url.includes("import"))).toEqual([]);
    const big = await upload(w, Buffer.alloc(300 * 1024, "a"));
    expect(big.status).toBe(413);
    expect(textOf(big.text)).toContain("The file is larger than 256 KB.");
    const none = await upload(w, undefined);
    expect(none.status).toBe(422);
    expect(textOf(none.text)).toContain("Choose a file to bring in.");
    expect(mainOf(none.text).querySelector(".govuk-error-summary a")?.getAttribute("href")).toBe("#design-file");
    const empty = await upload(w, "");
    expect(empty.status).toBe(422);
    expect(w.conduit.calls.filter((c) => c.url.includes("import"))).toEqual([]);
  });

  it("WD8: the download is the route's file with the route's own Content-Disposition; a Viewer, a person without the right and an unknown report are refused", async () => {
    const w = await signedIn("alex");
    const got = await request(w.app).get(`${ONE}&download=1`).set("Cookie", w.cookie);
    expect(got.status).toBe(200);
    expect(got.headers["content-disposition"]).toBe('attachment; filename="report-r-calls-v2.report.yaml"');
    expect(got.headers["content-type"]).toContain("application/yaml");
    expect(got.headers["cache-control"]).toContain("no-store");
    expect(got.text.startsWith("apiVersion: ospreyflow.io/v1\nkind: ReportDefinition\n")).toBe(true);
    expect(w.conduit.calls.filter((c) => c.url.includes("definition")).map((c) => `${c.method} ${c.url}`)).toEqual([`GET ${BASE}/r-calls/definition`]);
    const viewer = await signedIn("vic");
    const refused = await request(viewer.app).get(`${ONE}&download=1`).set("Cookie", viewer.cookie);
    expect(refused.status).toBe(403);
    expect(refused.headers["content-disposition"]).toBeUndefined();
    expect(textOf(refused.text)).toContain("Only an editor of this case can change its reports.");
    const edna = await signedIn("edna");
    const noRight = await request(edna.app).get(`${ONE}&download=1`).set("Cookie", edna.cookie);
    expect(noRight.status).toBe(403);
    expect(textOf(noRight.text)).toContain("You need the right “Write case reports”");
    const unknown = await request(w.app).get(`${LIST}&report=r-none&download=1`).set("Cookie", w.cookie);
    expect(unknown.status).toBe(404);
  });

  it("WD10: the list marks a report brought in from a file by the Conduit's `brought_in`, and no other; a missing field is false", async () => {
    const w = await signedIn("alex");
    const made = await submit(await previewOf(w, DESIGN), { button: "Make this report" }, {});
    expect(made.status).toBe(200);
    const list = await open(w, LIST);
    const rows = Array.from(mainOf(list.html).querySelectorAll("#reports-table tbody tr")).map((tr) => textIn(tr.querySelector("th, td")));
    expect(rows).toEqual(["Calls around the throw-overs Published", "Calls to Wing F, by week Not published Brought in from a file"]);
    expect(list.text.match(/Brought in from a file/g)).toHaveLength(1);
    // The strict reader: true marks, false and a missing field do not, a field that is not a yes or no is not the route's answer.
    const row = { id: "r", title: "T", blocks: 1, version: 1, published: false, last_at: "2026-12-05T10:00:00Z" };
    expect(reportsOf({ reports: [{ ...row, brought_in: true }] })?.[0]?.broughtIn).toBe(true);
    expect(reportsOf({ reports: [{ ...row, brought_in: false }] })?.[0]?.broughtIn).toBe(false);
    expect(reportsOf({ reports: [row] })?.[0]?.broughtIn).toBe(false);
    expect(reportsOf({ reports: [{ ...row, brought_in: "yes" }] })).toBeUndefined();
  });

  it("WD11: a file holding a quote, a script tag and an ampersand is shown, held and sent back exactly, and never as markup", async () => {
    const nasty = 'A "quoted" <script>alert(1)</script> & more';
    const title = 'T "q" <b>bold</b> & co';
    const design = DESIGN.replace("property: Wing", "property: " + nasty).replace("title: Calls to Wing F, by week", "title: " + title);
    const w = await signedIn("alex");
    const page = await previewOf(w, design);
    expect(page.status).toBe(200);
    // Never raw: the markup the file holds is text on the page, in the table and the hidden field both.
    expect(page.html).not.toContain("<script>alert(1)</script>");
    expect(page.html).not.toContain("<b>bold</b>");
    const doc = new JSDOM(withoutCaseBar(page.html)).window.document;
    expect(Array.from(doc.querySelectorAll("main script")).map((x) => x.outerHTML)).toEqual([]);
    // The page's own one bold, around the title, holds the title as text and no element of the file's.
    expect(Array.from(doc.querySelectorAll("main b")).map((x) => [x.textContent, x.children.length])).toEqual([[title, 0]]);
    const held = doc.querySelector("input[type=hidden][name=file]") as HTMLInputElement | null;
    expect(held?.value).toBe(design);
    expect(textIn(doc.querySelector("main"))).toContain(nasty);
    expect(textIn(doc.querySelector("main"))).toContain(title);
    // And back: the confirmation sends the very text.
    const made = await submit(page, { button: "Make this report" }, {});
    expect(made.status).toBe(200);
    expect(w.conduit.calls.filter((c) => c.url.endsWith("/canvas-reports/import")).map((c) => c.body)).toEqual([{ file: design }]);
    expect(textIn(mainOf(made.html).querySelector("h1"))).toBe(title);
  });

  it("WD12: a multipart post to the canvas that is not the import is refused whole: nothing sent, no change made", async () => {
    const w = await signedIn("alex");
    const page = await open(w, LIST);
    for (const path of [LIST, ONE]) {
      const res = await request(w.app).post(path).set("Cookie", w.cookie).field("_csrf", csrfOf(page.html)).field("action", "create");
      expect(res.status, path).toBe(404);
    }
    expect(writes(w)).toEqual([]);
    expect(w.conduit.world.reports).toHaveLength(1);
  });

  it("WD13: a file just under 256 KB that a browser's CRLF takes past it passes the preview and is refused by the import in words, writing nothing", async () => {
    const w = await signedIn("alex", 300 * 1024);
    // About 250,000 bytes of lines of "a" and a line break. A browser sends each line break as CRLF: about 375,000 bytes.
    const lines = DESIGN + "# " + "a\n".repeat(124_000);
    expect(Buffer.byteLength(lines)).toBeLessThan(256 * 1024);
    const preview = await previewOf(w, lines);
    expect(preview.status).toBe(200);
    const back = lines.replace(/\n/g, "\r\n");
    expect(Buffer.byteLength(back)).toBeGreaterThan(256 * 1024);
    const hand = await request(w.app).post(IMPORT).set("Cookie", w.cookie).type("form").send({ _csrf: csrfOf(preview.html), action: "import", file: back });
    expect(hand.status).toBe(422);
    expect(textOf(hand.text)).toContain("The file is larger than 256 KB.");
    expect(mainOf(hand.text).querySelector(".govuk-error-summary a")?.getAttribute("href")).toBe("#design-file");
    expect(w.conduit.calls.filter((c) => c.url.endsWith("/canvas-reports/import"))).toEqual([]);
    expect(w.conduit.world.reports).toHaveLength(1);
  });

  it("WD9: an address nothing serves is the not-found page", async () => {
    const w = await signedIn("alex");
    for (const path of [`${ONE}&import=1`, `${LIST}&download=1`, `${LIST}&import=2`, `${ONE}&download=yes`, `${LIST}&import=1&download=1`]) {
      const res = await request(w.app).get(path).set("Cookie", w.cookie);
      expect(res.status, path).toBe(404);
    }
  });
});
