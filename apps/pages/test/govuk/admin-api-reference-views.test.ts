/**
 * Admin › API reference without a network (0.7.6 item API-1; D-184, D-186; rules 3, 4, 12): the section's handlers called as the Admin page
 * calls them, with the Conduit's one route as a pure function (`adminApiReferenceWorld.ts`, which refuses as the real route does), and the
 * page drawn from its own template by nunjucks, as the service draws it. It needs no port, so it runs where supertest cannot;
 * `admin-api-reference.test.ts` holds the same facts over HTTP through the whole app.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the page reading anything but the one route, or asking before the Conduit's refusal is answered    -> AR1, AR5, AR7
 *  - a group drawn open, or not grouped by its tag, or its right dropped, or a fold under a route    -> AR1, AR2, AR11, AR13
 *  - the group summary not bold and plain-coloured as the prototype  -> AR1b
 *  - the filter not narrowing, done by a script, or not a plain GET form                                -> AR3, AR4, AR5
 *  - any write, try-it control, inline script or handler on the page                                    -> AR5
 *  - the download not the Conduit's own answer, or open to a person the Conduit refused                 -> AR6
 *  - a 403 or a 5xx drawn as a page, or a shape not held drawn in part                                  -> AR7
 *  - a query the page does not take sent on                                                             -> AR8
 *  - the card's count hard-coded, or drawn for a refusal                                                -> AR9
 *  - the section outside "Running the service", or offered to anyone but a holder of administer_system  -> AR10
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type { Request } from "express";
import { JSDOM } from "jsdom";
import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

import { apiReference } from "../../server/admin/apiReference.js";
import { navGroups } from "../../server/admin/page.js";
import type { SectionOutcome } from "../../server/admin/section.js";
import { SECTIONS } from "../../server/admin/sections.js";
import { summaryOf } from "../../server/admin/summaries.js";
import { areaViewFolders } from "../../server/areaFolders.js";
import type { Conduit } from "../../server/conduit.js";
import { packTemplateFolders } from "../../server/pack.js";
import { ADMIN_API_REFERENCE_WORDS as W, referenceView, routesOf } from "../../server/views/adminApiReferenceWords.js";
import { ADMIN_WORDS } from "../../server/views/adminWords.js";
import { textOf } from "../support/studioWorld.js";
import { ADMINISTER_SYSTEM, DOCUMENT, REFERENCE_PATH, ROUTES, bigDocument, referenceModel } from "./adminApiReferenceWorld.js";
import type { ReferenceModel, ReferenceWorld } from "./adminApiReferenceWorld.js";

const HOLDER = { token: "t-holder", rights: [ADMINISTER_SYSTEM] };
const OTHER = { token: "t-other", rights: ["manage_people", "manage_models", "read_audit", "watch_ask", "manage_dashboards", "operate_schedules"] };

const world = (over: Partial<ReferenceWorld> = {}): ReferenceModel => referenceModel({ readers: [HOLDER, OTHER], ...over });

function conduitOf(model: ReferenceModel, token: string): Conduit {
  return async (call) => {
    const qs = call.query && Object.keys(call.query).length > 0 ? `?${new URLSearchParams(Object.entries(call.query).map(([k, v]) => [k, String(v)])).toString()}` : "";
    const a = model.answer(call.method ?? "GET", call.path + qs, token);
    return { status: a.status, json: a.json, text: JSON.stringify(a.json) };
  };
}

const reqOf = (query: Record<string, unknown>): Request => ({ query: { section: "api-reference", ...query }, session: {} }) as unknown as Request;
const get = (model: ReferenceModel, token: string, query: Record<string, unknown> = {}): Promise<SectionOutcome> => apiReference.get(reqOf(query), { conduit: conduitOf(model, token) });
const asked = (m: ReferenceModel): string[] => m.calls.map((c) => `${c.method} ${c.url}`);

const VIEWS = fileURLToPath(new URL("../../views", import.meta.url));
const TREE = fileURLToPath(new URL("../../tree-govuk", import.meta.url));
const env = new nunjucks.Environment(new nunjucks.FileSystemLoader([VIEWS, ...areaViewFolders(), ...packTemplateFolders("govuk"), TREE]), { autoescape: true });

/** The page as `page.ts`'s `draw` renders it, with the frame `frameOf` gives. */
function html(outcome: SectionOutcome): string {
  if (outcome.kind !== "page") throw new Error(`not a page: ${outcome.kind}`);
  const heading = (outcome.context["title"] as string).replace(/^Admin: /, "");
  const adminFrame = { back: { href: "/admin", text: ADMIN_WORDS.backToIndex }, caption: "Running the service", heading };
  return env.render(`${outcome.template}.njk`, { ...outcome.context, adminWords: ADMIN_WORDS, rights: [ADMINISTER_SYSTEM], adminFrame, csrfToken: "csrf-T" });
}
const mainOf = (page: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(page.replace(/<!--[\s\S]*?-->/g, ""))?.[1] ?? page;
const words = (page: string): string => textOf(mainOf(page)).replace(/\s+/g, " ");
const tidy = (s: string): string => textOf(s).replace(/\s+/g, " ").trim();
/** Each group's `<details>`: its summary text and the number of routes inside (a group ends where the next begins). */
function groupsOf(page: string): { name: string; routes: number }[] {
  const parts = mainOf(page).split('data-api="group"').slice(1);
  return parts.map((part) => ({
    name: tidy(/<summary[^>]*>([\s\S]*?)<\/summary>/.exec(part)?.[1] ?? ""),
    routes: [...part.matchAll(/data-api="route"/g)].length,
  }));
}
const AREAS = 4;
/** The route's own row of the page (the row carries `data-api="route"`): the text of its four cells, in the order they stand. */
function rowOf(page: string, summary: string): { cells: string[]; row: Element; head: string[] } {
  const doc = new JSDOM(mainOf(page)).window.document;
  const row = [...doc.querySelectorAll("tr[data-api=route]")].find((tr) => tr.textContent?.includes(summary));
  if (row === undefined) throw new Error(`no row for ${summary}`);
  const head = [...(row.closest("table")?.querySelectorAll(":scope > thead th") ?? [])].map((th) => tidy(th.textContent ?? ""));
  return { cells: [...row.children].map((td) => tidy(td.textContent ?? "")), row, head };
}
const asPage = (o: SectionOutcome): Extract<SectionOutcome, { kind: "page" }> => {
  if (o.kind !== "page") throw new Error(`not a page: ${o.kind}`);
  return o;
};

describe("Admin › API reference, drawn without a network", () => {
  it("AR1: every route grouped by its tag, each group collapsed, each route one row, from the one route and nothing else", async () => {
    const m = world();
    const out = await get(m, HOLDER.token);
    expect(asked(m)).toEqual([`GET ${REFERENCE_PATH}`]);
    expect(asPage(out).status).toBe(200);
    const page = html(out);
    expect(textOf(/<h1>([\s\S]*?)<\/h1>/.exec(page)?.[1] ?? "")).toBe("API reference");
    expect(groupsOf(page)).toEqual([
      { name: "Cases (4 shown)", routes: 4 },
      { name: "Graph (1 shown)", routes: 1 },
      { name: "Health (1 shown)", routes: 1 },
      { name: "Models (2 shown)", routes: 2 },
    ]);
    // Collapsed by default: no <details> carries `open`.
    expect(mainOf(page)).not.toMatch(/<details\b[^>]*\bopen\b/);
    expect(words(page)).toContain(W.shown(ROUTES, ROUTES, AREAS));
    // One route, whole: a row of method, path, what it does and the right needed, in that order.
    const { cells, row, head } = rowOf(page, "Read one case");
    expect(head).toEqual(["Method", "Path", "What it does", "Right needed"]);
    expect(cells.length).toBe(4);
    expect(cells[0]).toBe("GET");
    expect(cells[1]).toBe("/v1/cases/{case_id}");
    expect(row.children[1]?.querySelector("code")?.textContent).toBe("/v1/cases/{case_id}");
    expect(cells[2]).toMatch(/^Read one case/);
    expect(cells[3]).toBe(W.rightNone);
    // Nothing beyond the prototype: no fold, no parameters, no answers under a route.
    expect(row.querySelector("details")).toBeNull();
    expect(row.querySelector("table")).toBeNull();
    const text = tidy(row.textContent ?? "");
    for (const gone of ["The case's number", "No such case", "case_id", "What it takes", "What it can answer"]) expect(text.replace("/v1/cases/{case_id}", ""), gone).not.toContain(gone);
    expect(mainOf(page).match(/<details\b/g)?.length).toBe(AREAS);
  });

  it("AR1b: each group's summary is drawn as the prototype draws it: bold, in the body text colour, no underline, from a class the theme styles", async () => {
    const page = html(await get(world(), HOLDER.token));
    const doc = new JSDOM(mainOf(page)).window.document;
    for (const d of doc.querySelectorAll("details")) {
      expect(d.classList.contains("app-api-group")).toBe(true);
      expect(d.querySelector(":scope > summary strong")?.textContent).toMatch(/^(Cases|Graph|Health|Models)$/);
      expect(d.querySelector(":scope > summary")?.innerHTML).toMatch(/<\/strong>\s*\(\d+ shown\)/);
    }
    expect(mainOf(page)).not.toMatch(/\sstyle=/);
    const css = readFileSync(fileURLToPath(new URL("../../../../packages/themes/govuk/pages.css", import.meta.url)), "utf8");
    const rule = /\.app-api-group\s*>\s*summary\s+\.govuk-details__summary-text\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/color:\s*var\(--text-primary\)/);
    expect(rule).toMatch(/text-decoration:\s*none/);
    expect(rule).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });

  it("AR2: the right each route needs, in plain words: its name, or that it has none of its own", async () => {
    const page = html(await get(world(), HOLDER.token));
    const text = words(page);
    expect(rowOf(page, "Open a case").cells[3]).toBe("Create case");
    expect(rowOf(page, "Remove a case").cells[3]).toBe("Administer system");
    expect(rowOf(page, "Set an engine's key").cells[3]).toBe("Manage models");
    expect(rowOf(page, "Say whether the service is up").cells[3]).toBe(W.rightNone);
    expect(text).toContain(W.rightNone);
    // Parameters, bodies and answers are not drawn: the JSON download carries them.
    expect(text).not.toContain("sent with the request");
    // The document's own field name is never drawn.
    expect(mainOf(page)).not.toContain("x-osprey-right");
  });

  it("AR3: the filter narrows on a path, a summary, a method, a group or a right's name, on the server, and says how many are left", async () => {
    const cases: [string, number, string[]][] = [
      ["neighbours", 1, ["Graph"]],
      ["REMOVE a case", 1, ["Cases"]],
      ["delete", 1, ["Cases"]],
      ["Manage models", 2, ["Models"]],
      ["/v1/cases", 4, ["Cases"]],
      ["health", 1, ["Health"]],
    ];
    for (const [q, count, groups] of cases) {
      const m = world();
      const page = html(await get(m, HOLDER.token, { q }));
      expect(asked(m), q).toEqual([`GET ${REFERENCE_PATH}`]);
      expect(groupsOf(page).map((g) => g.name.replace(/ \(.*/, "")), q).toEqual(groups);
      expect(groupsOf(page).reduce((n, g) => n + g.routes, 0), q).toBe(count);
      expect(words(page), q).toContain(W.shown(count, ROUTES, groups.length));
      expect(mainOf(page), q).not.toMatch(/<details\b[^>]*\bopen\b/);
    }
  });

  it("AR4: a filter nothing matches says so in words and draws no route; what was typed is kept and never drawn as markup", async () => {
    const m = world();
    const none = html(await get(m, HOLDER.token, { q: "zzz-nothing" }));
    expect(words(none)).toContain(W.noMatch);
    expect(groupsOf(none)).toEqual([]);
    expect(words(none)).toContain(W.shown(0, ROUTES, 0));
    expect(mainOf(none)).toContain('value="zzz-nothing"');
    const typed = html(await get(m, HOLDER.token, { q: '"><script>alert(1)</script>' }));
    expect(typed).not.toContain("<script>alert(1)</script>");
    expect(mainOf(typed)).toContain("&lt;script&gt;");
  });

  it("AR5: read-only: one GET, and no write, no try-it control, no script, no handler on the page", async () => {
    const m = world();
    const out = await get(m, HOLDER.token);
    const page = html(out);
    const main = mainOf(page);
    expect(m.calls.map((c) => c.method)).toEqual(["GET"]);
    // The one form is the filter: a GET to /admin, with the section and one text field and one button.
    const forms = [...main.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)];
    expect(forms.length).toBe(1);
    expect(forms[0]?.[1]).toMatch(/method="get"/);
    expect(forms[0]?.[1]).toMatch(/action="\/admin"/);
    const names = [...(forms[0]?.[2] ?? "").matchAll(/<input\b[^>]*name="([^"]+)"/g)].map((x) => x[1]);
    expect(names.sort()).toEqual(["q", "section"]);
    expect([...main.matchAll(/<button\b/g)].length).toBe(1);
    expect(main).not.toMatch(/<(textarea|select)\b/);
    expect(main).not.toMatch(/type="(file|checkbox|radio)"/);
    expect(main).not.toContain("_csrf");
    expect(main).not.toMatch(/<script\b/i);
    // The layout's own data block is not code: no script of the page carries anything but JSON data.
    expect([...page.matchAll(/<script\b([^>]*)>/gi)].filter((x) => !/type="application\/json"/.test(x[1] ?? "")).map((x) => x[0])).toEqual([]);
    expect(main).not.toMatch(/\son[a-z]+\s*=/i);
    expect(main).not.toMatch(/javascript:/i);
    for (const bad of [/try it/i, /execute/i, /swagger/i, /redoc/i, /openapi/i]) expect(main, String(bad)).not.toMatch(bad);
    // No write offered by the section: it has no `post`, and takes no upload.
    expect(apiReference.post).toBeUndefined();
    expect(apiReference.upload).toBeUndefined();
  });

  it("AR6: the download is what the Conduit answered, as a file, and only to the holder the Conduit did not refuse", async () => {
    const m = world();
    const page = html(await get(m, HOLDER.token));
    const link = /<a\b[^>]*href="([^"]*)"[^>]*>\s*Download[\s\S]*?<\/a>/.exec(mainOf(page));
    expect(link?.[1]?.replace(/&amp;/g, "&")).toBe("/admin?section=api-reference&download=json");
    expect(words(page)).toContain(W.download);
    m.calls.splice(0);
    const file = await get(m, HOLDER.token, { download: "json" });
    expect(asked(m)).toEqual([`GET ${REFERENCE_PATH}`]);
    expect(file.kind).toBe("file");
    if (file.kind !== "file") return;
    expect(file.status).toBe(200);
    expect(file.type).toMatch(/^application\/json/);
    expect(file.filename).toMatch(/^[a-z0-9-]+\.json$/);
    expect(JSON.parse(file.body)).toEqual(DOCUMENT);
    // The same right: a person without administer_system gets the refused read and no file.
    const o = world();
    const refused = await get(o, OTHER.token, { download: "json" });
    expect(refused.kind).toBe("not-found");
    expect(asked(o)).toEqual([`GET ${REFERENCE_PATH}`]);
    // A failure is no file.
    const failed = await get(world({ fail: 500 }), HOLDER.token, { download: "json" });
    expect(failed.kind).toBe("page");
    expect(asPage(failed).status).toBe(502);
    // A download value the page does not take is a path nothing serves, and nothing is asked.
    const w = world();
    expect((await get(w, HOLDER.token, { download: "yes" })).kind).toBe("not-found");
    expect(asked(w)).toEqual([]);
  });

  it("AR7: a refusal is no page content; a failure or a shape not held is said and draws no route", async () => {
    const o = world();
    expect((await get(o, OTHER.token)).kind).toBe("not-found");
    expect(asked(o)).toEqual([`GET ${REFERENCE_PATH}`]);
    for (const status of [500, 502, 503]) {
      const out = await get(world({ fail: status }), HOLDER.token);
      expect(asPage(out).status, String(status)).toBe(502);
      const page = html(out);
      expect(words(page)).toContain(W.unreadable);
      expect(page).not.toContain("data-api");
      expect(page).not.toContain("/v1/");
    }
    for (const document of [
      [],
      { paths: [] },
      { paths: { "/v1/a": { get: { summary: 4, tags: ["A"], "x-osprey-right": null, responses: {} } } } },
      { paths: { "/v1/a": { get: { summary: "A", tags: ["A"], responses: {} } } } },
      { paths: { "/v1/a": { get: { summary: "A", tags: ["A"], "x-osprey-right": 7, responses: {} } } } },
    ]) {
      const out = await get(world({ document }), HOLDER.token);
      expect(asPage(out).status, JSON.stringify(document)).toBe(502);
      expect(html(out)).not.toContain("data-api");
    }
  });

  it("AR8: a query the page does not take, a value given twice or too long is the page of a path nothing serves, with nothing asked", async () => {
    for (const query of [{ colour: "red" }, { q: ["a", "b"] }, { q: "x".repeat(201) }, { download: ["json", "json"] }, { "q[a]": "b" }, { section: ["a", "b"] }]) {
      const m = world();
      const out = await apiReference.get({ query: { section: "api-reference", ...query }, session: {} } as unknown as Request, { conduit: conduitOf(m, HOLDER.token) });
      expect(out.kind, JSON.stringify(query)).toBe("not-found");
      expect(asked(m), JSON.stringify(query)).toEqual([]);
    }
  });

  it("AR9: the card's line counts the routes of the document asked, not a number written in; nothing for a refusal or a shape not held", async () => {
    expect(await summaryOf(conduitOf(world(), HOLDER.token), "api-reference")).toBe(`${ROUTES} routes in this release`);
    expect(await summaryOf(conduitOf(world({ document: bigDocument(585) }), HOLDER.token), "api-reference")).toBe("585 routes in this release");
    expect(await summaryOf(conduitOf(world({ document: bigDocument(1) }), HOLDER.token), "api-reference")).toBe("1 route in this release");
    expect(await summaryOf(conduitOf(world(), OTHER.token), "api-reference")).toBeUndefined();
    expect(await summaryOf(conduitOf(world({ fail: 500 }), HOLDER.token), "api-reference")).toBeUndefined();
    expect(await summaryOf(conduitOf(world({ document: { paths: 3 } }), HOLDER.token), "api-reference")).toBeUndefined();
  });

  it("AR10: in Running the service after System, Operations and Audit, offered to a holder of administer_system alone", () => {
    expect(apiReference.id).toBe("api-reference");
    expect(apiReference.label).toBe("API reference");
    expect(apiReference.group).toBe("Running the service");
    expect(apiReference.right).toBe(ADMINISTER_SYSTEM);
    expect(SECTIONS).toContain(apiReference);
    const running = (rights: string[]): string[] => navGroups(rights, undefined).find((g) => g.label === "Running the service")?.items.map((i) => i.label) ?? [];
    const all = running([ADMINISTER_SYSTEM, "operate_schedules", "read_audit"]);
    expect(all.indexOf("API reference")).toBeGreaterThan(Math.max(all.indexOf("System"), all.indexOf("Operations"), all.indexOf("Audit")));
    for (const rights of [...OTHER.rights.map((r) => [r]), []]) expect(running(rights)).not.toContain("API reference");
  });

  it("AR11: the whole release's size stays usable: 585 routes in 40 groups, all collapsed, the filter narrows to the one", async () => {
    const m = world({ document: bigDocument(585, 40) });
    const page = html(await get(m, HOLDER.token));
    expect(groupsOf(page).length).toBe(40);
    expect(groupsOf(page).reduce((n, g) => n + g.routes, 0)).toBe(585);
    expect(mainOf(page)).not.toMatch(/<details\b[^>]*\bopen\b/);
    expect(words(page)).toContain(W.shown(585, 585, 40));
    const one = html(await get(m, HOLDER.token, { q: "thing584" }));
    expect(groupsOf(one).reduce((n, g) => n + g.routes, 0)).toBe(1);
  });

  it("AR12: plain words: nothing of the document's own names for things, and no one else's product", async () => {
    const text = words(html(await get(world(), HOLDER.token))).replace(W.download, "");
    for (const bad of [/openapi/i, /swagger/i, /schema/i, /endpoint/i, /payload/i, /redoc/i, /postman/i]) expect(text, String(bad)).not.toMatch(bad);
  });

  it("AR13: the page reads as the prototype: lede with the release, a bold filter label, then one count line with the download, then the groups", async () => {
    const page = html(await get(world(), HOLDER.token));
    const main = mainOf(page);
    const text = words(page);
    expect(text).toContain(W.lede("9.9.1"));
    expect(W.lede("9.9.1")).toBe("Every route the service offers in release 9.9.1: what it does and the right it needs. Read only: nothing is sent from this page.");
    expect(W.lede(undefined)).toContain("offers in this release:");
    expect(main).toMatch(/<label\b[^>]*class="[^"]*govuk-label--s[^"]*"[^>]*>\s*Filter routes\s*<\/label>/);
    expect(main).toContain('placeholder="Path, words or right"');
    // The order: filter, then the one count line holding the download, then the groups.
    const count = /<p\b[^>]*role="status"[^>]*>([\s\S]*?)<\/p>/.exec(main);
    expect(tidy(count?.[1] ?? "")).toBe("8 routes in 4 areas. Download the list (JSON)");
    expect(count?.[1]).toContain("api-reference&amp;download=json");
    expect(main.indexOf("Filter routes")).toBeLessThan(main.indexOf("8 routes in"));
    expect(main.indexOf("8 routes in")).toBeLessThan(main.indexOf('data-api="group"'));
    expect(main.indexOf("</form>")).toBeLessThan(main.indexOf("Download the list"));
    // No version in the document: "this release".
    const bare = { ...DOCUMENT, info: { title: "x" } };
    expect(words(html(await get(world({ document: bare }), HOLDER.token)))).toContain(W.lede(undefined));
    // Filtered: the count says so, with the areas left and the download kept on the line.
    const some = html(await get(world(), HOLDER.token, { q: "/v1/cases" }));
    const line = /<p\b[^>]*role="status"[^>]*>([\s\S]*?)<\/p>/.exec(mainOf(some));
    expect(tidy(line?.[1] ?? "")).toBe("Showing 4 of 8 routes in 1 area. Download the list (JSON)");
    expect(groupsOf(some)).toEqual([{ name: "Cases (4 shown)", routes: 4 }]);
    // Singular forms.
    const one = html(await get(world({ document: bigDocument(1) }), HOLDER.token));
    expect(words(one)).toContain("1 route in 1 area.");
    expect(groupsOf(one)[0]?.name).toMatch(/\(1 shown\)$/);
  });

  /** A document of routes with no tags (the live Conduit declares none): each "METHOD /path" one operation. */
  const untagged = (specs: string[]): unknown => {
    const paths: Record<string, Record<string, unknown>> = {};
    for (const spec of specs) {
      const [method = "get", path = ""] = spec.split(" ");
      (paths[path] ??= {})[method.toLowerCase()] = { summary: spec, "x-osprey-right": null };
    }
    return { openapi: "3.1.0", info: { title: "x", version: "9" }, paths };
  };
  const areasOf = (document: unknown): Map<string, number> => {
    const routes = routesOf(document);
    expect(routes).toBeDefined();
    return new Map(referenceView(routes ?? [], "").groups.map((g) => [g.tag, g.routes.length]));
  };

  it("AR14: a route with no tag takes its area from its path, a declared tag wins, and nothing is 'Other' but a path with no word in it", () => {
    // The live document has 598 routes and no tag on any: all were one area, "Other", a 598-row table.
    const small = areasOf(untagged(["GET /v1/admin/people", "POST /v1/admin/people", "GET /v1/investigations/{id}/rules", "GET /v1/datasets/{dataset_id}/sources", "GET /v1/strength-influencers", "GET /healthz"]));
    expect([...small.keys()].sort()).toEqual(["Admin", "Datasets", "Healthz", "Investigations", "Strength influencers"]);
    expect(small.get("Admin")).toBe(2);
    expect(small.has(W.other)).toBe(false);
    // Only a path with no word in it is "Other".
    expect(areasOf(untagged(["GET /", "GET /v1"])).get(W.other)).toBe(2);
    // A declared tag wins over the path.
    const tagged = { openapi: "3.1.0", info: { title: "x", version: "9" }, paths: { "/v1/admin/people": { get: { summary: "s", tags: ["Ask"], "x-osprey-right": null } } } };
    expect([...areasOf(tagged).keys()]).toEqual(["Ask"]);
  });

  it("AR15: an area of more than 60 routes is split by the next word of the path, where that word has at least 5 routes; the rest stay in the area; a small area is never split", () => {
    const many = (word: string, n: number): string[] => Array.from({ length: n }, (_, i) => "GET /v1/investigations/{id}/" + word + "/r" + i);
    const doc = untagged([...many("rules", 24), ...many("dossiers", 21), ...many("views", 3), ...many("brief", 2), ...Array.from({ length: 15 }, (_, i) => "GET /v1/investigations/x" + i)]);
    const areas = areasOf(doc);
    expect(areas.get("Investigations: Rules")).toBe(24);
    expect(areas.get("Investigations: Dossiers")).toBe(21);
    // views (3) and brief (2) are under 5, and the 15 bare routes have no next word: all stay in the parent.
    expect(areas.get("Investigations")).toBe(3 + 2 + 15);
    expect([...areas.values()].reduce((a, b) => a + b, 0)).toBe(65);
    // At 60 or fewer routes nothing is split, however the words fall.
    expect([...areasOf(untagged([...many("rules", 30), ...many("dossiers", 30)])).keys()]).toEqual(["Investigations"]);
    // Path parameters are not words: /v1/datasets/{dataset_id}/ingest/x splits on "ingest".
    const ds = areasOf(untagged(Array.from({ length: 70 }, (_, i) => "GET /v1/datasets/{dataset_id}/" + (i < 40 ? "ingest" : "sources") + "/r" + i)));
    expect([...ds.keys()].sort()).toEqual(["Datasets: Ingest", "Datasets: Sources"]);
  });

  it("AR16: the filter finds an area by its name, and the count line counts the areas drawn", () => {
    const routes = routesOf(untagged(["GET /v1/admin/people", "GET /v1/datasets/{id}/sources", "GET /v1/map/x"])) ?? [];
    expect(referenceView(routes, "datasets").groups.map((g) => g.tag)).toEqual(["Datasets"]);
    expect(W.shown(3, 3, referenceView(routes, "").groups.length)).toBe("3 routes in 3 areas.");
  });
});
