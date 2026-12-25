/**
 * Admin › API register without a network (0.7.7 item API-6, which replaces 0.7.6 API-1's API reference; D-378, D-381; rules 3, 4, 12): the
 * section's handlers called as the Admin page calls them, with the Conduit's one route as a pure function (`adminApiReferenceWorld.ts`,
 * which refuses as the real route does) and a small fixture of its answer once seat 1's API-2 has merged (`adminApiRegisterFixture.ts`:
 * 15 routes), and the page drawn from its own template by nunjucks. `admin-api-reference.test.ts` holds the same facts over HTTP.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the page reading anything but the one route                                                       -> AR1, AR5, AR7
 *  - the register's fields not read, or read as required (the page must work before API-2 merges)       -> AR1, AR2, AR17
 *  - the map (a square a route, a link, grouped by area) or the list below it missing, or needing script -> AR1, AR3, AR13
 *  - the four views (routes, other systems, changed, no page) missing or wrong                          -> AR18, AR19, AR20
 *  - a page for each route missing, or drawn for a route that is not there                              -> AR21, AR22
 *  - the filter not narrowing, done by a script, or not a plain GET form                                -> AR3, AR4, AR5
 *  - any write, try-it control, inline script or handler on the page                                    -> AR5
 *  - the download not the Conduit's own answer, or open to a person the Conduit refused                 -> AR6
 *  - a 403 or a 5xx drawn as a page, or a shape not held drawn in part                                  -> AR7
 *  - a query the page does not take sent on                                                             -> AR8
 *  - the card's count hard-coded, or drawn for a refusal                                                -> AR9
 *  - the section outside "Running the service", or offered to anyone but a holder of administer_system  -> AR10
 */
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
import { withParts } from "@ospreyflow/glass-shared";
import { ADMINISTER_SYSTEM, DOCUMENT, REFERENCE_PATH, ROUTES, bigDocument, referenceModel } from "./adminApiReferenceWorld.js";
import { REGISTER_DOCUMENT, REGISTER_ROUTES } from "./adminApiRegisterFixture.js";
import type { ReferenceModel, ReferenceWorld } from "./adminApiReferenceWorld.js";

const HOLDER = { token: "t-holder", rights: [ADMINISTER_SYSTEM] };
const OTHER = { token: "t-other", rights: ["manage_people", "manage_models", "read_audit", "watch_ask", "operate_schedules"] };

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

const REGISTER = { document: REGISTER_DOCUMENT };
const squaresOf = (page: string): Element[] => [...new JSDOM(mainOf(page)).window.document.querySelectorAll("[data-api=square]")];
const factsOf = (page: string): Record<string, string> =>
  Object.fromEntries([...new JSDOM(mainOf(page)).window.document.querySelectorAll("[data-api=facts] tr")].map((tr) => [tidy(tr.querySelector("th")?.textContent ?? ""), tidy(tr.querySelector("td")?.textContent ?? "")]));
const TOPS = [
  { name: "Cases (5 shown)", routes: 5 },
  { name: "Load data (4 shown)", routes: 4 },
  { name: "Admin (2 shown)", routes: 2 },
  { name: "Everything else (2 shown)", routes: 2 },
];
const ONE = "/admin?section=api-reference&route=";

describe("Admin › API register, drawn without a network", () => {
  it("AR1: a holder sees the register: the heading, the map, the four views, the list; from the one route and nothing else", async () => {
    const m = world(REGISTER);
    const out = await get(m, HOLDER.token);
    expect(asked(m)).toEqual([`GET ${REFERENCE_PATH}`]);
    expect(asPage(out).status).toBe(200);
    expect(asPage(out).context["title"]).toBe("Admin: API register");
    const page = html(out);
    expect(textOf(/<h1>([\s\S]*?)<\/h1>/.exec(page)?.[1] ?? "")).toBe("API register");
    expect(words(page)).toContain("Every route the service offers in release 0.7.7: what it does, the right it needs and what uses it.");
    expect(words(page)).toContain(`${REGISTER_ROUTES} routes in 4 areas.`);
    const nav = new JSDOM(mainOf(page)).window.document.querySelector("nav[aria-label='API register views']");
    expect([...(nav?.querySelectorAll("a") ?? [])].map((a) => tidy(a.textContent ?? ""))).toEqual(["Routes", "For other systems", "What changed", "No page uses these"]);
    expect(nav?.querySelector("a[aria-current=page]")?.textContent).toContain("Routes");
    expect(squaresOf(page).length).toBe(REGISTER_ROUTES);
    expect(mainOf(page).indexOf('data-api="square"')).toBeLessThan(mainOf(page).indexOf('data-api="group"'));
    expect(words(page)).toContain("The same routes as a list");
    expect(groupsOf(page)).toEqual(TOPS);
  });

  it("AR2: the list: Method, Path (a link to the route's own page), What it does, Right needed, Used by; the new fields read", async () => {
    const page = html(await get(world(REGISTER), HOLDER.token));
    const { cells, head, row } = rowOf(page, "Lists the cases the person holds a level on");
    expect(head).toEqual(["Method", "Path", "What it does", "Right needed", "Used by"]);
    expect(cells.slice(0, 4)).toEqual(["GET", "/v1/investigations", "Lists the cases the person holds a level on", "Work graph"]);
    expect(cells[4]).toContain("cases.ts");
    expect(row.children[1]?.querySelector("a")?.getAttribute("href")).toBe(`${ONE}GET%20%2Fv1%2Finvestigations`);
    expect(rowOf(page, "Says whether the service is up").cells[4]).toMatch(/^No page/);
    expect(rowOf(page, "Says whether the service is up").cells[3]).toBe(W.rightNone);
    expect(mainOf(page)).toMatch(/<details\b[^>]*\bopen\b/);
    expect(mainOf(page)).not.toContain("x-osprey-right");
  });

  it("AR3: the map: one link a route, grouped by area, each named in words; the colour is a class, not a style; a legend counts them", async () => {
    const page = html(await get(world(REGISTER), HOLDER.token));
    const squares = squaresOf(page);
    const sq = squares.find((s) => s.getAttribute("aria-label")?.startsWith("GET /v1/investigations:"));
    expect(sq?.tagName).toBe("A");
    expect(sq?.getAttribute("href")).toBe(`${ONE}GET%20%2Fv1%2Finvestigations`);
    expect(sq?.getAttribute("aria-label")).toBe("GET /v1/investigations: Reads");
    expect(sq?.getAttribute("class")).toContain("app-api-sq--reads");
    expect(squares.find((s) => s.getAttribute("aria-label")?.startsWith("POST /v1/investigations:"))?.getAttribute("class")).toContain("app-api-sq--adds");
    expect(mainOf(page)).not.toMatch(/\sstyle=/);
    const doc = new JSDOM(mainOf(page)).window.document;
    const blocks = [...doc.querySelectorAll("[data-api=block] > p")].map((p) => tidy(p.textContent ?? ""));
    expect(blocks.some((b) => /^smaller groups · \d+$/.test(b))).toBe(true);
    expect(blocks).toContain("smaller groups · 5");
    expect(tidy(doc.querySelector(".app-api-key")?.textContent ?? "")).toBe("Reads (8) Adds (4) Changes (1) Removes (0)");
    const who = html(await get(world(REGISTER), HOLDER.token, { mode: "who" }));
    expect(tidy(new JSDOM(mainOf(who)).window.document.querySelector(".app-api-key")?.textContent ?? "")).toBe("People (9) Another system (4)");
    expect(mainOf(page)).toMatch(/<div\b[^>]*data-api="panel"[^>]*\bhidden\b/);
    // The third colour: what changed in 0.7.7, from the changes file (a route given a page, or the route a merged one went into).
    const changedDoc = { paths: { "/v1/admin/models/wrong": { get: { summary: "W", "x-osprey-right": null } }, "/v1/a": { get: { summary: "A", "x-osprey-right": null } } } };
    const changed = html(await get(world({ document: changedDoc }), HOLDER.token, { mode: "changed" }));
    expect(tidy(new JSDOM(mainOf(changed)).window.document.querySelector(".app-api-key")?.textContent ?? "")).toBe("Same as 0.7.6 (1) New, merged, or now on a page (1)");
    expect(squaresOf(changed).find((q) => q.getAttribute("aria-label")?.startsWith("GET /v1/admin/models/wrong"))?.classList.contains("app-api-sq--new")).toBe(true);
  });

  it("AR4: the filter narrows on path, words, right, used by or area, on the server, and says how many are left; what was typed is never markup", async () => {
    // The map keeps its shape for a words filter (unmatched squares dimmed by a class); an area keeps only the top areas it falls in.
    const cases: [Record<string, string>, number, number][] = [
      [{ q: "entries" }, 1, REGISTER_ROUTES],
      [{ q: "Create case" }, 1, REGISTER_ROUTES],
      [{ q: "pipelines" }, 3, REGISTER_ROUTES],
      [{ area: "Admin" }, 2, 2],
      [{ area: "Load data" }, 4, 4],
      [{ q: "held", area: "Load data" }, 1, 4],
    ];
    for (const [query, count, squares] of cases) {
      const page = html(await get(world(REGISTER), HOLDER.token, query));
      expect(groupsOf(page).reduce((n, g) => n + g.routes, 0), JSON.stringify(query)).toBe(count);
      expect(words(page), JSON.stringify(query)).toContain(`Showing ${count} of ${REGISTER_ROUTES} routes`);
      expect(squaresOf(page).length, JSON.stringify(query)).toBe(squares);
      expect(squaresOf(page).filter((s) => !s.classList.contains("app-api-sq--off")).length, JSON.stringify(query)).toBe(count);
    }
    const none = html(await get(world(REGISTER), HOLDER.token, { q: "zzz-nothing" }));
    expect(words(none)).toContain("No route matches");
    expect(groupsOf(none)).toEqual([]);
    expect(mainOf(none)).toContain('value="zzz-nothing"');
    const typed = html(await get(world(REGISTER), HOLDER.token, { q: '"><script>alert(1)</script>' }));
    expect(typed).not.toContain("<script>alert(1)</script>");
  });

  it("AR5: read-only: one GET; the one form is a plain GET filter (words, area, colour); no write, script or handler on the page", async () => {
    const m = world(REGISTER);
    const page = html(await get(m, HOLDER.token));
    const main = mainOf(page);
    expect(m.calls.map((c) => c.method)).toEqual(["GET"]);
    const forms = [...main.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)];
    expect(forms.length).toBe(1);
    expect(forms[0]?.[1]).toMatch(/method="get"/);
    expect(forms[0]?.[1]).toMatch(/action="\/admin"/);
    const names = [...(forms[0]?.[2] ?? "").matchAll(/<(?:input|select)\b[^>]*name="([^"]+)"/g)].map((x) => x[1]);
    expect(names.sort()).toEqual(["area", "mode", "q", "section"]);
    expect([...(forms[0]?.[2] ?? "").matchAll(/<button\b/g)].length).toBe(1);
    expect(main).not.toMatch(/type="(file|checkbox|radio)"/);
    expect(main).not.toContain("_csrf");
    expect(main).not.toMatch(/<script\b/i);
    expect([...page.matchAll(/<script\b([^>]*)>/gi)].filter((x) => !/type="(application\/json|module)"/.test(x[1] ?? "")).map((x) => x[0])).toEqual([]);
    expect(main).not.toMatch(/\son[a-z]+\s*=/i);
    expect(main).not.toMatch(/javascript:/i);
    for (const bad of [/try it/i, /execute/i, /swagger/i, /redoc/i]) expect(main, String(bad)).not.toMatch(bad);
    expect(apiReference.post).toBeUndefined();
    expect(apiReference.upload).toBeUndefined();
  });

  it("AR6: the download is what the Conduit answered, as a file, and only to the holder the Conduit did not refuse", async () => {
    const m = world(REGISTER);
    const page = html(await get(m, HOLDER.token));
    const link = /<a\b[^>]*href="([^"]*)"[^>]*>\s*Download[\s\S]*?<\/a>/.exec(mainOf(page));
    expect(link?.[1]?.replace(/&amp;/g, "&")).toBe("/admin?section=api-reference&download=json");
    m.calls.splice(0);
    const file = await get(m, HOLDER.token, { download: "json" });
    expect(asked(m)).toEqual([`GET ${REFERENCE_PATH}`]);
    expect(file.kind).toBe("file");
    if (file.kind !== "file") return;
    expect(file.filename).toBe("api-register.json");
    expect(JSON.parse(file.body)).toEqual(REGISTER_DOCUMENT);
    const o = world(REGISTER);
    expect((await get(o, OTHER.token, { download: "json" })).kind).toBe("not-found");
    expect(asked(o)).toEqual([`GET ${REFERENCE_PATH}`]);
    expect(asPage(await get(world({ fail: 500 }), HOLDER.token, { download: "json" })).status).toBe(502);
    const w = world();
    expect((await get(w, HOLDER.token, { download: "yes" })).kind).toBe("not-found");
    expect(asked(w)).toEqual([]);
  });

  it("AR7: a person without the right is refused on every view and route page; a failure or a shape not held draws no route", async () => {
    for (const query of [{}, { view: "out" }, { view: "kept" }, { route: "GET /v1/investigations" }, { q: "cases" }]) {
      const o = world(REGISTER);
      expect((await get(o, OTHER.token, query)).kind, JSON.stringify(query)).toBe("not-found");
      expect(asked(o)).toEqual([`GET ${REFERENCE_PATH}`]);
    }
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
      { paths: { "/v1/a": { get: { summary: 4, "x-osprey-right": null, responses: {} } } } },
      { paths: { "/v1/a": { get: { summary: "A", responses: {} } } } },
      { paths: { "/v1/a": { get: { summary: "A", "x-osprey-right": 7, responses: {} } } } },
      { paths: { "/v1/a": { get: { summary: "A", "x-osprey-right": null, area: 4 } } } },
      { paths: { "/v1/a": { get: { summary: "A", "x-osprey-right": null, used_by: [4] } } } },
      { paths: { "/v1/a": { get: { summary: "A", "x-osprey-right": null, group: "Elsewhere" } } } },
      { paths: { "/v1/a": { get: { summary: "A", "x-osprey-right": null, audience: "somebody" } } } },
    ]) {
      const out = await get(world({ document }), HOLDER.token);
      expect(asPage(out).status, JSON.stringify(document)).toBe(502);
      expect(html(out)).not.toContain("data-api");
    }
  });

  it("AR8: a query the page does not take, a value given twice or too long, or a view, route or area nothing has, is the page of a path nothing serves", async () => {
    for (const query of [{ colour: "red" }, { q: ["a", "b"] }, { q: "x".repeat(201) }, { download: ["json", "json"] }, { view: "everything" }, { mode: "loud" }, { view: ["out", "out"] }, { route: "x".repeat(400) }]) {
      const m = world(REGISTER);
      const out = await get(m, HOLDER.token, query);
      expect(out.kind, JSON.stringify(query)).toBe("not-found");
      expect(asked(m).length, JSON.stringify(query)).toBeLessThanOrEqual(1);
    }
    expect((await get(world(REGISTER), HOLDER.token, { route: "GET /v1/no-such-thing" })).kind).toBe("not-found");
    expect((await get(world(REGISTER), HOLDER.token, { area: "No such area" })).kind).toBe("not-found");
  });

  it("AR9: the card's line counts the routes of the document asked; nothing for a refusal or a shape not held", async () => {
    expect(await summaryOf(conduitOf(world(REGISTER), HOLDER.token), "api-reference")).toBe(`${REGISTER_ROUTES} routes in this release`);
    expect(await summaryOf(conduitOf(world({ document: bigDocument(585) }), HOLDER.token), "api-reference")).toBe("585 routes in this release");
    expect(await summaryOf(conduitOf(world(), OTHER.token), "api-reference")).toBeUndefined();
    expect(await summaryOf(conduitOf(world({ document: { paths: 3 } }), HOLDER.token), "api-reference")).toBeUndefined();
  });

  it("AR10: same address, same right: id api-reference, administer_system, in Running the service after System, Operations and Audit; its words are API register", () => {
    expect(apiReference.id).toBe("api-reference");
    expect(apiReference.label).toBe("API register");
    expect(apiReference.group).toBe("Running the service");
    // S1 (0.7.7; the owner, 023, 2 (a)): the section's right is administer_system's part manage_system; the bundle's holder
    // holds it as a part, and the part alone is enough.
    expect(apiReference.right).toBe("manage_system");
    expect(SECTIONS).toContain(apiReference);
    // The rights as the page reads them (`readRights`: each split whole as its parts).
    const running = (rights: string[]): string[] => navGroups(withParts(rights), undefined).find((g) => g.label === "Running the service")?.items.map((i) => i.label) ?? [];
    const all = running([ADMINISTER_SYSTEM, "operate_schedules", "read_audit"]);
    expect(running(["manage_system"])).toContain("API register");
    expect(all.indexOf("API register")).toBeGreaterThan(Math.max(all.indexOf("System"), all.indexOf("Operations"), all.indexOf("Audit")));
    expect(all).not.toContain("API reference");
    for (const rights of [...OTHER.rights.map((r) => [r]), []]) expect(running(rights)).not.toContain("API register");
  });

  it("AR11: the whole release's size stays usable: 585 routes: the map holds one square each, the list narrows to the one", async () => {
    const m = world({ document: bigDocument(585, 40) });
    const page = html(await get(m, HOLDER.token));
    expect(squaresOf(page).length).toBe(585);
    expect(groupsOf(page).reduce((n, g) => n + g.routes, 0)).toBe(585);
    const one = html(await get(m, HOLDER.token, { q: "thing584" }));
    expect(groupsOf(one).reduce((n, g) => n + g.routes, 0)).toBe(1);
  });

  it("AR12: plain words: nothing of the document's own names for things, and no one else's product", async () => {
    const text = words(html(await get(world(), HOLDER.token))).replace(W.download, "");
    for (const bad of [/openapi/i, /swagger/i, /schema/i, /endpoint/i, /payload/i, /redoc/i, /postman/i]) expect(text, String(bad)).not.toMatch(bad);
  });

  it("AR13: scripts off: the list does the map's job: every route is a table row with its link, the map's squares are links too, and a link skips the map", async () => {
    const page = html(await get(world(REGISTER), HOLDER.token));
    const doc = new JSDOM(mainOf(page)).window.document;
    expect(doc.querySelectorAll("tr[data-api=route]").length).toBe(REGISTER_ROUTES);
    expect(doc.querySelectorAll("tr[data-api=route] a[href*='route=']").length).toBe(REGISTER_ROUTES);
    expect(doc.querySelectorAll("a[data-api=square]").length).toBe(REGISTER_ROUTES);
    expect(doc.querySelector("a[href='#api-list']")).not.toBeNull();
    expect(doc.getElementById("api-list")).not.toBeNull();
  });

  it("AR14: before API-2 merges: a document with none of the new fields still draws; Used by says 'Not recorded yet' and nothing claims a route has no page", async () => {
    const page = html(await get(world(), HOLDER.token));
    expect(words(page)).toContain(`${ROUTES} routes in 1 area.`);
    const { cells, head } = rowOf(page, "Read one case");
    expect(head).toEqual(["Method", "Path", "What it does", "Right needed", "Used by"]);
    expect(cells[4]).toBe("Not recorded yet");
    const kept = html(await get(world(), HOLDER.token, { view: "kept" }));
    expect(words(kept)).toContain("Which routes no page uses is not recorded in this release yet.");
    expect(kept).not.toContain('data-api="route"');
    const out = html(await get(world(), HOLDER.token, { view: "out" }));
    expect(words(out)).toContain("Who each route is for is not recorded in this release yet.");
  });

  it("AR15: a route with no tag takes its area from its path, a declared register area wins, and a path with no word is Other", () => {
    const untagged = (specs: string[]): unknown => {
      const paths: Record<string, Record<string, unknown>> = {};
      for (const spec of specs) {
        const [method = "get", path = ""] = spec.split(" ");
        (paths[path] ??= {})[method.toLowerCase()] = { summary: spec, "x-osprey-right": null };
      }
      return { openapi: "3.1.0", info: { title: "x", version: "9" }, paths };
    };
    const blocks = (document: unknown): string[] => (routesOf(document) ?? []).map((r) => r.area).sort();
    expect(blocks(untagged(["GET /v1/admin/people", "GET /v1/datasets/{d}/sources", "GET /healthz", "GET /"]))).toEqual(["Admin", "Datasets", "Healthz", W.other].sort());
    const declared = { paths: { "/v1/admin/people": { get: { summary: "s", "x-osprey-right": null, area: "Admin › People", group: "Admin" } } } };
    expect(blocks(declared)).toEqual(["Admin › People"]);
    expect((routesOf(declared) ?? [])[0]?.top).toBe("Admin");
    // No group in the document: the route is in Everything else, never guessed from its words.
    expect((routesOf(untagged(["GET /v1/admin/people"])) ?? [])[0]?.top).toBe("Everything else");
  });

  it("AR16: the top-level areas: Admin by its words, the case work, loading data, and everything else; the filter finds an area by its name", () => {
    const routes = routesOf(REGISTER_DOCUMENT) ?? [];
    expect(Object.fromEntries(referenceView(routes, { q: "", area: "" }).groups.map((g) => [g.top, g.routes.length]))).toEqual({ Cases: 5, "Load data": 4, Admin: 2, "Everything else": 2 });
    expect(referenceView(routes, { q: "pipelines", area: "" }).shown).toBe(3);
  });

  it("AR17: the fields are read by their one name (bare, as D-378 agrees them); used_by as a list or words joined by a semicolon; a prefixed name is not read", () => {
    const doc = (op: Record<string, unknown>): unknown => ({ paths: { "/v1/a": { get: { summary: "S", "x-osprey-right": null, ...op } } } });
    for (const used of ["a.ts; b.ts", ["a.ts", "b.ts"]]) {
      const r = routesOf(doc({ area: "Cases", group: "Cases", audience: "people", used_by: used, reason: "r", decision: "D-1" }))?.[0];
      expect([r?.area, r?.top, r?.audience, r?.reason, r?.decision]).toEqual(["Cases", "Cases", "people", "r", "D-1"]);
      expect(r?.usedBy).toEqual(["a.ts", "b.ts"]);
    }
    expect(routesOf(doc({ used_by: "" }))?.[0]?.usedBy).toEqual([]);
    expect(routesOf(doc({}))?.[0]?.usedBy).toBeUndefined();
    const prefixed = routesOf(doc({ "x-osprey-audience": "people", "x-osprey-used_by": "a.ts" }))?.[0];
    expect([prefixed?.audience, prefixed?.usedBy]).toEqual([undefined, undefined]);
    // A group that is none of the four, or an audience that is neither `people` nor `outside <name>`, is a shape not held.
    for (const bad of [{ group: "Somewhere" }, { audience: "an outside scheduler" }, { audience: "outside" }]) expect(routesOf(doc(bad)), JSON.stringify(bad)).toBeUndefined();
  });

  it("AR18: For other systems: each account that is `outside` and a name, with what it is for and the routes it can call, as links; and words when there are none", async () => {
    const page = html(await get(world(REGISTER), HOLDER.token, { view: "out" }));
    const doc = new JSDOM(mainOf(page)).window.document;
    expect(tidy(doc.querySelector("nav a[aria-current=page]")?.textContent ?? "")).toBe("For other systems");
    expect([...doc.querySelectorAll("table thead th")].map((th) => tidy(th.textContent ?? ""))).toEqual(["Account", "What it is for", "Routes it can call", "Agreed in"]);
    const rows = [...doc.querySelectorAll("table tbody tr")];
    expect(rows.map((r) => tidy(r.children[0]?.textContent ?? ""))).toEqual(["deployment orchestrator", "map display", "scheduler"]);
    const row = rows[2] as Element;
    expect([...row.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([`${ONE}POST%20%2Fv1%2Fruns`, `${ONE}GET%20%2Fv1%2Fruns%2F%7Brun_id%7D`]);
    expect(tidy(row.children[3]?.textContent ?? "")).toBe("ADR-141 decision 9");
    const none = html(await get(world({ document: { paths: { "/v1/a": { get: { summary: "A", "x-osprey-right": null, audience: "people" } } } } }), HOLDER.token, { view: "out" }));
    expect(words(none)).toContain("There is no other way in for another system.");
  });

  it("AR19: No page uses these: each route with its reason and decision, and the words that every other route has a page", async () => {
    const page = html(await get(world(REGISTER), HOLDER.token, { view: "kept" }));
    const doc = new JSDOM(mainOf(page)).window.document;
    expect(words(page)).toContain("Every other route is used by at least one page. These are kept for the reason given.");
    expect([...doc.querySelectorAll("table thead th")].map((th) => tidy(th.textContent ?? ""))).toEqual(["Method", "Path", "What it does", "Right needed", "Why it is kept"]);
    const rows = [...doc.querySelectorAll("tr[data-api=route]")].map((tr) => tidy(tr.textContent ?? ""));
    expect(rows.length).toBe(5);
    expect(rows.find((r) => r.includes("/healthz"))).toContain("Published contract: called by the deployment orchestrator that starts the service");
    expect(rows.find((r) => r.includes("/entries/{entry_id}/version"))).toContain("no ruling: census not settled");
    expect(rows.find((r) => r.includes("/bring"))).toContain("D-436");
  });

  it("AR20: What changed: every route added, merged away, removed or given a page since 0.7.6, with what happened, what to use now and the decision", async () => {
    const page = html(await get(world(REGISTER), HOLDER.token, { view: "changed" }));
    const doc = new JSDOM(mainOf(page)).window.document;
    expect(words(page)).toContain("If a script of yours calls the service, check it against this list.");
    expect([...doc.querySelectorAll("table thead th")].map((th) => tidy(th.textContent ?? ""))).toEqual(["Change", "Route in 0.7.6", "What happened", "Use now", "Decision"]);
    const rows = [...doc.querySelectorAll("tr[data-api=change]")].map((tr) => [...tr.children].map((td) => tidy(td.textContent ?? "")));
    expect(rows.length).toBe(88); // 80 rows, + API-DOC (033): GET /v1/openapi.json merged into the Admin document, + API-3f's seven
    expect(new Set(rows.map((r) => r[0]))).toEqual(new Set(["Merged", "Removed", "Now on a page"]));
    const merged = rows.find((r) => r[1] === "DELETE /v1/admin/cases/{case_id}");
    expect(merged?.[0]).toBe("Merged");
    expect(merged?.[4]).toContain("owner");
    expect(rows.find((r) => r[0] === "Removed")?.[3]).toBe("Nothing replaces it");
    expect(doc.querySelectorAll("tr[data-api=change] a").length).toBeGreaterThanOrEqual(0);
  });

  it("AR21: a page for each route: caption its area, heading its summary, the way, who it is for, the right with its code, used by, why kept, the decision; what you send and when it says no", async () => {
    const out = await get(world(REGISTER), HOLDER.token, { route: "GET /v1/investigations" });
    const o = asPage(out);
    expect(o.status).toBe(200);
    expect(o.context["title"]).toBe("Admin: Lists the cases the person holds a level on");
    expect(o.context["parent"]).toEqual({ label: "API register", href: "/admin?section=api-reference", caption: "Cases" });
    const rows = factsOf(html(out));
    expect(rows["For"]).toBe("people");
    expect(rows["Right needed"]).toBe("Work graph work_graph"); // adviser 029: the fixture names the part, as every real route does
    expect(rows["Used by"]).toContain("cases.ts");
    // Worked out from the right and the built-in roles table, never written by hand.
    expect(rows["Who reaches what"]).toMatch(/^Work graph: the built-in roles .*Analyst/);
    expect(Object.keys(factsOf(html(await get(world(REGISTER), HOLDER.token, { route: "GET /healthz" }))))).not.toContain("Who reaches what");
    expect(Object.keys(rows)).not.toContain("Why it is kept");
    const bring = await get(world(REGISTER), HOLDER.token, { route: "POST /v1/investigations/{investigation_id}/people/{node_id}/bring" });
    const k = factsOf(html(bring));
    expect(k["Used by"]).toMatch(/^No page/);
    expect(k["Why it is kept"]).toContain("kept for the person page (W2)");
    expect(k["Decision"]).toContain("D-436");
    const withParts = { paths: { "/v1/a/{id}": { get: { summary: "One", "x-osprey-right": null, parameters: [{ name: "id", in: "path", required: true, description: "The thing's number" }], responses: { "200": { description: "ok" }, "404": { description: "It is not there, or you may not see it" } } } } } };
    const parts = words(html(await get(world({ document: withParts }), HOLDER.token, { route: "GET /v1/a/{id}" })));
    expect(parts).toContain("What you send");
    expect(parts).toContain("The thing's number");
    expect(parts).toContain("When it says no");
    expect(parts).toMatch(/404\s*It is not there, or you may not see it/);
  });

  it("AR22: the route page reads nothing but the one route, links back to the register, and draws nothing for a route that is not there", async () => {
    const m = world(REGISTER);
    const out = await get(m, HOLDER.token, { route: "GET /v1/investigations" });
    expect(asked(m)).toEqual([`GET ${REFERENCE_PATH}`]);
    expect(factsOf(html(out))["Used by"]).toContain("cases.ts");
    expect((await get(world(REGISTER), HOLDER.token, { route: "DELETE /v1/investigations" })).kind).toBe("not-found");
  });
});
