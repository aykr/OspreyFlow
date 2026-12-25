/**
 * Admin › System map, read-only, a section of the Admin page on the GOV.UK tree (0.7.6 item WM-1; the owner's rulings D-185 and D-186;
 * ADR-152 decisions 5 and 12; rules 3, 4 and 7). The map of the code the release shipped, read as the person from the Conduit's two routes
 * behind `administer_system`; the links table is its keyboard and screen-reader route, whole with scripts off. Synthetic throughout (rule 9):
 * a map of made-up boxes.
 *
 * The fixture Conduit RECORDS every call and REFUSES what the real routes refuse (rule 15): a path it has not is 404, no bearer or an unknown
 * one 401, both routes behind `administer_system` (403 `right_required`), and the links' query out of range FastAPI's own 422.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - anything drawn, or the links asked, after the Conduit's refusal                                                  -> SM2
 *  - the map read other than through the Conduit's refusal                                                             -> SM2
 *  - a build with no map drawn as an empty map, or the links asked of it                                                 -> SM3
 *  - the links cut silently, or paged without their level and installation                                               -> SM1, SM4
 *  - a control needing a script                                                                                          -> SM4
 *  - a query out of range sent on                                                                                        -> SM5
 *  - a failure or a shape not held drawn as a map                                                                        -> SM6
 *  - the section outside "Running the service", or its frame not the Admin frame                                         -> SM7
 */
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { ADMIN_SYSTEM_MAP_WORDS } from "../../server/views/adminSystemMapWords.js";
import { testClock } from "../support/clock.js";
import { FRAME_READS } from "../support/frameRead.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { rightRefusalProblems } from "../batch5/support/refusal.js";

const ADMINISTER_SYSTEM = "administer_system";
const SECTION = "/admin?section=system-map";
const NOWHERE = "/nothing-is-served-here";

interface Canned {
  status: number;
  body: unknown;
}
interface MapConduit {
  url: string;
  calls: string[];
  stop(): Promise<void>;
}

const SUMMARY = {
  shipped: true,
  release: "v9.9.1",
  commit: "abc123def",
  generated: "2026-12-19T09:00:00Z",
  build_version: "v9.9.2",
  previous: "v9.9.0",
  routes: 2,
  pages: 1,
  links: 250,
  stories: [
    { id: "system", title: "The whole system in one picture", message: "Pages call the Conduit.", table: { columns: ["From", "To", "Calls"], rows: [["The pages", "Graph work", 3]] } },
    { id: "release", title: "This release: new and removed calls", message: "1 call added.", table: { columns: ["Where", "Calls added", "Calls removed"], rows: [["Conduit to stores", 1, 0]] } },
  ],
};

/** 250 links at every level: "Box n" to "Store n", n calls each, most first. */
function linksAnswer(level: number, profile: string, offset: number): Record<string, unknown> {
  const all = Array.from({ length: 250 }, (_, i) => ({ source: `Box ${level}-${i}`, source_kind: "page", target: `Store ${profile}-${i}`, target_kind: "store", kind: i % 2 ? "write" : "read", count: 250 - i }));
  return { shipped: true, level, profile, offset, total: all.length, links: all.slice(offset, offset + 100) };
}

async function mapConduit(options: { token: string; rights: string[]; summary?: Canned; links?: Canned }): Promise<MapConduit> {
  const calls: string[] = [];
  const server: Server = createServer((req, res) => {
    calls.push(`${req.method} ${req.url}`);
    const send = (status: number, json: unknown): void => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(json));
    };
    const url = new URL(req.url ?? "/", "http://fixture");
    const routes = ["/v1/admin/system-map", "/v1/admin/system-map/links", "/v1/me/rights"];
    if (!routes.includes(url.pathname)) return send(404, { detail: "Not Found" });
    if (req.method !== "GET") return send(405, { detail: "Method Not Allowed" });
    const header = req.headers["authorization"];
    if (header !== `Bearer ${options.token}`) return send(401, { detail: "Not authenticated" });
    if (url.pathname === "/v1/me/rights") return send(200, { rights: [...options.rights].sort() });
    if (!options.rights.includes(ADMINISTER_SYSTEM)) return send(403, { detail: { error: "right_required", right: ADMINISTER_SYSTEM } });
    if (url.pathname === "/v1/admin/system-map") return options.summary ? send(options.summary.status, options.summary.body) : send(200, SUMMARY);
    const q = url.searchParams;
    const level = Number(q.get("level") ?? "1");
    const profile = q.get("profile") ?? "lite";
    const offset = Number(q.get("offset") ?? "0");
    if (!Number.isInteger(level) || level < 0 || level > 4 || !["lite", "cluster"].includes(profile) || !Number.isInteger(offset) || offset < 0) {
      return send(422, { detail: [{ type: "value_error", loc: ["query", "level"], msg: "Input should be valid" }] });
    }
    return options.links ? send(options.links.status, options.links.body) : send(200, linksAnswer(level, profile, offset));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    calls,
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const conduits: MapConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  conduit: MapConduit;
  cookie: string;
}

async function world(options: { rights?: string[]; summary?: Canned; links?: Canned } = {}): Promise<World> {
  const token = bearer();
  const conduit = await mapConduit({ token, rights: options.rights ?? [ADMINISTER_SYSTEM], ...(options.summary ? { summary: options.summary } : {}), ...(options.links ? { links: options.links } : {}) });
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, cookie };
}

const getAs = (w: World, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const strip = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, "");
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(strip(html))?.[1] ?? "";
const steady = (html: string): string => html.replace(/nonce="[^"]*"/g, 'nonce="N"').replace(/(name="csrf-token" content=|name="_csrf" value=)"[^"]*"/g, '$1"T"');
const notFoundProblems = (a: { status: number; text: string }, b: { status: number; text: string }): string[] =>
  a.status === 404 && b.status === 404 && steady(a.text) === steady(b.text) ? [] : [`the answer (${a.status}) is not the page of a path nothing serves`];
/** Each table of the main part: its caption and its body's rows, each a list of cell texts. */
function tablesOf(html: string): { caption: string; rows: string[][] }[] {
  return [...mainOf(html).matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/g)].map((t) => {
    const inner = t[1] as string;
    const caption = textOf(/<caption\b[^>]*>([\s\S]*?)<\/caption>/.exec(inner)?.[1] ?? "").replace(/\s+/g, " ").trim();
    const body = /<tbody\b[^>]*>([\s\S]*?)<\/tbody>/.exec(inner)?.[1] ?? "";
    const rows = [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...(r[1] as string).matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => textOf(c[1] as string).trim()));
    return { caption, rows };
  });
}
const linksOf = (html: string): Record<string, string> =>
  Object.fromEntries([...mainOf(html).matchAll(/<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [textOf(m[2] as string).trim(), (m[1] as string).replace(/&amp;/g, "&")]));
const asked = (c: MapConduit): string[] => c.calls.filter((call) => call.startsWith("GET /v1/admin/system-map"));

describe("Admin › System map (the govuk tree)", () => {
  it("SM1: the map: its release beside the deployment's, the stories as tables, and the links a hundred at a time with the level's total", async () => {
    const w = await world();
    const res = await getAs(w, SECTION);
    expect(res.status).toBe(200);
    const text = textOf(mainOf(res.text)).replace(/\s+/g, " ");
    expect(text).toContain(ADMIN_SYSTEM_MAP_WORDS.release("v9.9.1", "abc123def", "2026-12-19"));
    // 100: the deployment's release, read from the build, is said by the lede (once).
    expect(text).toContain(ADMIN_SYSTEM_MAP_WORDS.ledeRunning("v9.9.2", "v9.9.1"));
    expect(text).toContain(ADMIN_SYSTEM_MAP_WORDS.previous("v9.9.0"));
    const tables = tablesOf(res.text);
    expect(tables[0]).toEqual({ caption: "The whole system in one picture", rows: [["The pages", "Graph work", "3"]] });
    expect(tables[1]).toEqual({ caption: "This release: new and removed calls", rows: [["Conduit to stores", "1", "0"]] });
    expect(tables[2]?.rows.length).toBe(100);
    expect(tables[2]?.rows[0]).toEqual(["Box 1-0", "Page", "Store lite-0", "Store", "Reads", "250"]);
    expect(text).toContain(ADMIN_SYSTEM_MAP_WORDS.shown(1, 100, 250));
    expect(linksOf(res.text)[ADMIN_SYSTEM_MAP_WORDS.earlier]).toBeUndefined();
    expect(linksOf(res.text)[ADMIN_SYSTEM_MAP_WORDS.later]).toBe("/admin?section=system-map&level=1&profile=lite&offset=100#links");
    expect(w.conduit.calls).toEqual(["GET /v1/admin/system-map", "GET /v1/admin/system-map/links?level=1&profile=lite&offset=0", "GET /v1/me/rights", ...FRAME_READS]);
    // The last page: 50 links, Earlier and no Later.
    const last = await getAs(w, "/admin?section=system-map&level=1&profile=lite&offset=200");
    expect(tablesOf(last.text)[2]?.rows.length).toBe(50);
    expect(textOf(mainOf(last.text))).toContain(ADMIN_SYSTEM_MAP_WORDS.shown(201, 250, 250));
    expect(linksOf(last.text)[ADMIN_SYSTEM_MAP_WORDS.later]).toBeUndefined();
    expect(linksOf(last.text)[ADMIN_SYSTEM_MAP_WORDS.earlier]).toBe("/admin?section=system-map&level=1&profile=lite&offset=100#links");
  });

  it("SM2: a person without the right to administer the system: refused, the right named, nothing drawn, the links never asked", async () => {
    const w = await world({ rights: ["read_audit", "manage_people"] });
    const res = await getAs(w, SECTION);
    expect(rightRefusalProblems(res, ADMINISTER_SYSTEM)).toEqual([]);
    expect(res.text).not.toContain("Graph work");
    expect(asked(w.conduit)).toEqual(["GET /v1/admin/system-map"]);
  });

  it("SM3: a build with no map says so in words, and asks for no links", async () => {
    const w = await world({ summary: { status: 200, body: { shipped: false, build_version: null, routes: 0, pages: 0, links: 0, stories: [] } } });
    const res = await getAs(w, SECTION);
    expect(res.status).toBe(200);
    expect(textOf(mainOf(res.text))).toContain(ADMIN_SYSTEM_MAP_WORDS.noMap);
    expect(tablesOf(res.text)).toEqual([]);
    expect(asked(w.conduit)).toEqual(["GET /v1/admin/system-map"]);
  });

  it("SM4: the links table needs no script: a plain GET form for the level and the installation, and the page it asks carries them", async () => {
    const w = await world();
    const res = await getAs(w, SECTION);
    const main = mainOf(res.text);
    const form = /<form method="get" action="\/admin">([\s\S]*?)<\/form>/.exec(main)?.[1] ?? "";
    expect(form).toContain('name="section" value="system-map"');
    expect(form).toMatch(/<select[^>]*name="level"/);
    expect([...form.matchAll(/<option value="(\d)"/g)].map((m) => m[1])).toEqual(["0", "1", "2", "3", "4"]);
    expect([...form.matchAll(/type="radio"[^>]*name="profile"[^>]*value="(\w+)"|name="profile"[^>]*type="radio"[^>]*value="(\w+)"/g)].length).toBe(2);
    expect(form).toMatch(/<button[^>]*>\s*Show links\s*<\/button>/);
    expect(main).not.toMatch(/\son(click|change|submit)=/);
    w.conduit.calls.splice(0);
    const chosen = await getAs(w, "/admin?section=system-map&level=4&profile=cluster&offset=100");
    expect(chosen.status).toBe(200);
    expect(asked(w.conduit)).toEqual(["GET /v1/admin/system-map", "GET /v1/admin/system-map/links?level=4&profile=cluster&offset=100"]);
    const caption = tablesOf(chosen.text)[2]?.caption;
    expect(caption).toBe(ADMIN_SYSTEM_MAP_WORDS.linksCaption("Level 4: every section, route and store method", "Cluster"));
    expect(mainOf(chosen.text)).toMatch(/<option value="4" selected/);
  });

  it("SM5: a query the page does not take, a value given twice or out of range is the page of a path nothing serves, with nothing asked", async () => {
    const w = await world();
    const nowhere = await getAs(w, NOWHERE);
    for (const query of ["level=5", "level=-1", "level=x", "profile=prod", "offset=-1", "offset=1.5", "level=1&level=2", "colour=red"]) {
      w.conduit.calls.splice(0);
      expect(notFoundProblems(await getAs(w, `${SECTION}&${query}`), nowhere), query).toEqual([]);
      expect(asked(w.conduit), query).toEqual([]);
    }
  });

  it("SM6: a failure, or an answer in a shape the page does not hold, is said, never drawn as a map", async () => {
    for (const options of [
      { summary: { status: 503, body: {} } },
      { summary: { status: 200, body: { shipped: true, release: 7 } } },
      { links: { status: 500, body: {} } },
      { links: { status: 200, body: { shipped: true, total: 3, offset: 0, links: [{ source: "a" }] } } },
    ]) {
      const w = await world(options);
      const res = await getAs(w, SECTION);
      expect(res.status, JSON.stringify(options)).toBe(502);
      expect(textOf(mainOf(res.text))).toContain(ADMIN_SYSTEM_MAP_WORDS.unreadable);
      expect(tablesOf(res.text)).toEqual([]);
    }
  });

  it("SM7: the Admin frame: ‹ Admin, \"Running the service\" as its caption, System map its heading, and Where you are: Admin › System map", async () => {
    const w = await world();
    const html = (await getAs(w, SECTION)).text;
    const main = mainOf(html);
    expect(/<span class="govuk-caption-m">([\s\S]*?)<\/span>/.exec(main)?.[1]?.trim()).toBe("Running the service");
    expect(/<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(main)?.[1]?.replace(/<[^>]+>/g, "").trim()).toBe("System map");
    const where = /<p class="app-context-bar__where">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "";
    expect(textOf(where).replace(/\s+/g, " ").trim()).toBe("Where you are: Admin › System map");
  });
});

/**
 * What is wrong with the top of the map page against v9's admin pattern (the owner's 13:04 review, item n04): v9's one-line lede, then the
 * map; the longer explanation (the release, the commit, the counts, the earlier release) behind a closed "About this map", made with the
 * library's details part. Each problem a string.
 */
export function topProblems(html: string, release: string, build?: string): string[] {
  const main = mainOf(html);
  const found: string[] = [];
  const afterH1 = main.split(/<\/h1>/)[1] ?? "";
  const lede = /^\s*<p>([\s\S]*?)<\/p>/.exec(afterH1);
  // 100: when the deployment runs another build than the map's release, the lede names the running build first, read from the build.
  const wanted = build !== undefined && build !== release ? ADMIN_SYSTEM_MAP_WORDS.ledeRunning(build, release) : ADMIN_SYSTEM_MAP_WORDS.lede(release);
  if (textOf(lede?.[1] ?? "").trim() !== wanted) found.push("the first thing under the heading is not v9's one-line lede");
  const rest = lede ? afterH1.slice(lede[0].length) : afterH1;
  const details = /^\s*(<details\b[^>]*>)([\s\S]*?)<\/details>/.exec(rest);
  if (details === undefined || details === null) {
    found.push("the lede is not followed by the About this map details");
    return found;
  }
  if (!/class="[^"]*govuk-details/.test(details[1] ?? "")) found.push("the details is not the library's details part");
  if (/\sopen\b/.test(details[1] ?? "")) found.push("About this map is open on arrival");
  const summary = textOf(/<summary\b[^>]*>([\s\S]*?)<\/summary>/.exec(details[2] ?? "")?.[1] ?? "").replace(/\s+/g, " ").trim();
  if (summary !== ADMIN_SYSTEM_MAP_WORDS.aboutSummary) found.push(`the details is called "${summary}", not "${ADMIN_SYSTEM_MAP_WORDS.aboutSummary}"`);
  const after = rest.slice(details[0].length);
  if (!/^\s*<section\b[^>]*data-system-map-explorer/.test(after)) found.push("the map does not follow About this map");
  const outside = textOf(main.replace(/<details\b[\s\S]*?<\/details>/, "")).replace(/\s+/g, " ");
  for (const [name, says] of [["the code note", ADMIN_SYSTEM_MAP_WORDS.aboutCode], ["the counts", "routes,"], ["the release line", "Map of release"]] as const) {
    if (outside.includes(says)) found.push(`${name} is outside About this map`);
  }
  return found;
}

describe("Admin › System map's top, to v9's admin pattern (086 n04)", () => {
  it("SM12: v9's one-line lede, then a closed About this map holding the longer words, then the map", async () => {
    const w = await world();
    const html = (await getAs(w, SECTION)).text;
    expect(ADMIN_SYSTEM_MAP_WORDS.lede("0.7.6")).toBe(
      "How the parts of release 0.7.6 call each other, as its code stood when that release was cut. Read only. Work since then is not in it: the next map is made when the next release is cut.",
    );
    expect(topProblems(html, "v9.9.1", "v9.9.2")).toEqual([]);
    const about = textOf(/<details\b[\s\S]*?<\/details>/.exec(mainOf(html))?.[0] ?? "").replace(/\s+/g, " ");
    for (const says of [
      ADMIN_SYSTEM_MAP_WORDS.aboutCode,
      ADMIN_SYSTEM_MAP_WORDS.release("v9.9.1", "abc123def", "2026-12-19"),
      ADMIN_SYSTEM_MAP_WORDS.counts(2, 1, 250),
      ADMIN_SYSTEM_MAP_WORDS.previous("v9.9.0"),
    ]) expect(about).toContain(says);
  });

  it("SM14 (089): the words under the heading are a short summary, never the links joined, and say the map is the cut release's", async () => {
    const w = await world();
    const html = (await getAs(w, SECTION)).text;
    const main = mainOf(html);
    // Between the heading and the drawing: what a reader sees (About this map closed) within the adviser's bound of about 400
    // characters, and with About this map's longer words still a short summary, not a table.
    const topHtml = (main.split(/<\/h1>/)[1] ?? "").split(/<section\b[^>]*data-system-map-explorer/)[0] ?? "";
    const flat = (h: string): string => textOf(h).replace(/\s+/g, " ").trim();
    const top = flat(topHtml);
    const seen = flat(topHtml.replace(/<details\b[\s\S]*?<\/details>/, ""));
    expect(seen.length, seen).toBeLessThan(400);
    expect(top.length, top).toBeLessThan(700);
    // The fault the review copy showed: the links' rows joined into one line ("Store,Writes,328,...").
    expect(top).not.toMatch(/(?:[^,\s]+,){6}/);
    // The map is the one cut with its release, and says so in the lede: work since is not in it until the next release's map.
    expect(ADMIN_SYSTEM_MAP_WORDS.lede("v0.7.5")).toBe(
      "How the parts of release v0.7.5 call each other, as its code stood when that release was cut. Read only. Work since then is not in it: the next map is made when the next release is cut.",
    );
  });

  it("SM15 (100): the lede names the release this deployment runs, read from the build, and that the map is of the release it was cut at", async () => {
    const w = await world();
    const html = (await getAs(w, SECTION)).text;
    // The fixture's build is v9.9.2 (the Conduit's build_version) and its map was cut at v9.9.1, as the review copy runs a later build over 0.7.5's map.
    const lede = textOf(/<\/h1>\s*<p>([\s\S]*?)<\/p>/.exec(mainOf(html))?.[1] ?? "").trim();
    expect(lede).toBe(ADMIN_SYSTEM_MAP_WORDS.ledeRunning("v9.9.2", "v9.9.1"));
    expect(lede.startsWith("Release v9.9.2 is running.")).toBe(true);
    // Said once: the build is no longer repeated inside About this map.
    expect(mainOf(html)).not.toContain("This deployment runs v9.9.2");
    // When the build is the map's own release (as at a release), the lede is the release's, and names no other.
    expect(ADMIN_SYSTEM_MAP_WORDS.lede("v0.7.6")).toContain("release v0.7.6");
  });

  it("SM13: the check fails for each planted fault at the page's real shape (rule 15)", async () => {
    const w = await world();
    const html = (await getAs(w, SECTION)).text;
    const opened = html.replace(/(<details\b[^>]*)>/, "$1 open>");
    expect(topProblems(opened, "v9.9.1")).toContain("About this map is open on arrival");
    const countsOut = html.replace(/(<\/details>)/, `$1<p>${ADMIN_SYSTEM_MAP_WORDS.counts(2, 1, 250)}</p>`);
    expect(topProblems(countsOut, "v9.9.1")).toContain("the map does not follow About this map");
    expect(topProblems(countsOut, "v9.9.1")).toContain("the counts is outside About this map");
    const noDetails = html.replace(/<details\b[\s\S]*?<\/details>/, "");
    expect(topProblems(noDetails, "v9.9.1")).toContain("the lede is not followed by the About this map details");
    const bare = html.replace(/(<details\b[^>]*?)\sclass="[^"]*"/, "$1");
    expect(topProblems(bare, "v9.9.1")).toContain("the details is not the library's details part");
  });
});

/** What is wrong with the page for a reader with scripts off: the table whole and outside the drawing, the drawing hidden, and a note. */
export function scriptsOffProblems(html: string): string[] {
  const main = mainOf(html);
  const found: string[] = [];
  const section = /<section\b[^>]*data-system-map-explorer[^>]*>[\s\S]*?<\/section>/.exec(main)?.[0] ?? "";
  if (!/<section\b[^>]*data-system-map-explorer[^>]*\shidden/.test(section)) found.push("the drawing is not hidden until its script runs");
  if (section.includes("<table")) found.push("the links table is inside the drawing");
  const links = tablesOf(html).find((t) => t.caption.startsWith("Links:"));
  if (links === undefined || links.rows.length === 0) found.push("the links table is missing");
  if (!main.includes(ADMIN_SYSTEM_MAP_WORDS.noDrawing)) found.push("no note that the drawing needs scripts");
  return found;
}

const DATA = /<script type="application\/json" id="page-data"[^>]*>([\s\S]*?)<\/script>/;

describe("Admin › System map's drawn explorer (WM-1b)", () => {
  it("SM8: a map carries the drawing in the shared frame, from the table's own links, and no longer says it is not in this build", async () => {
    const w = await world();
    const res = await getAs(w, SECTION);
    const main = mainOf(res.text);
    expect(main).toContain("data-system-map-explorer");
    expect(main).toContain("data-canvas-zoom");
    expect(textOf(main)).not.toContain("not in this build");
    expect(main).toContain('role="img"');
    expect(textOf(main)).toContain(ADMIN_SYSTEM_MAP_WORDS.drawingLede(100, 250));
    const data = JSON.parse(DATA.exec(res.text)?.[1] ?? "") as { release: string; level: number; profile: string; total: number; offset: number; edges: { s: string; sk: string; t: string; tk: string; k: string; n: number }[] };
    expect(data).toMatchObject({ release: "v9.9.1", level: 1, profile: "lite", total: 250, offset: 0 });
    // The same hundred links the table holds, in the same order, with their calls.
    const rows = tablesOf(res.text)[2]?.rows ?? [];
    expect(data.edges.map((e) => [e.s, e.sk, e.t, e.tk, String(e.n)])).toEqual(rows.map((r) => [r[0], r[1], r[2], r[3], r[5]]));
    expect(res.text).not.toMatch(/<script[^>]*src="https?:/);
  });

  it("SM9: the data is written so a name cannot close the script, and the page names no address outside the deployment", async () => {
    const link = { source: "</script><b>x</b>", source_kind: "page", target: "a & b ", target_kind: "store", kind: "read", count: 1 };
    const w = await world({ links: { status: 200, body: { shipped: true, level: 1, profile: "lite", offset: 0, total: 1, links: [link] } } });
    const res = await getAs(w, SECTION);
    const json = DATA.exec(res.text)?.[1] ?? "";
    expect(json).not.toContain("<");
    expect(json).not.toContain(" ");
    expect((JSON.parse(json) as { edges: { s: string }[] }).edges[0]?.s).toBe("</script><b>x</b>");
    expect(mainOf(res.text)).not.toContain("<b>x</b>");
    const outside = [...strip(res.text).matchAll(/(?:src|href|action)="(https?:\/\/[^"]*)"/g)].map((m) => m[1]);
    expect(outside).toEqual([]);
    expect(res.text).not.toMatch(/jsdelivr|unpkg|cdnjs/i);
  });

  it("SM10: a refusal, a build with no map, a failure and a level with no links draw no drawing and write no data", async () => {
    const refused = await getAs(await world({ rights: ["read_audit"] }), SECTION);
    const none = await getAs(await world({ summary: { status: 200, body: { shipped: false, build_version: null, routes: 0, pages: 0, links: 0, stories: [] } } }), SECTION);
    const broken = await getAs(await world({ links: { status: 500, body: {} } }), SECTION);
    const empty = await getAs(await world({ links: { status: 200, body: { shipped: true, level: 1, profile: "lite", offset: 0, total: 0, links: [] } } }), SECTION);
    for (const res of [refused, none, broken, empty]) {
      expect(res.text).not.toContain("data-system-map-explorer");
      expect(res.text).not.toContain("data-canvas-zoom");
      expect(res.text).not.toContain('"edges"');
    }
    expect(textOf(mainOf(broken.text))).toContain(ADMIN_SYSTEM_MAP_WORDS.unreadable);
    expect(textOf(mainOf(empty.text))).toContain(ADMIN_SYSTEM_MAP_WORDS.noLinks);
  });

  it("SM11: with scripts off the links table is whole and outside the drawing, and the drawing is hidden until its script runs", async () => {
    const w = await world();
    const html = (await getAs(w, SECTION)).text;
    expect(scriptsOffProblems(html)).toEqual([]);
    // Planted faults, at the shape the page really has (rule 15): the table dropped, the drawing shown to a reader with no script, the note gone.
    const noTable = html.replace(/<table\b[\s\S]*?<\/table>/g, (t) => (t.includes("Links:") ? "" : t));
    expect(scriptsOffProblems(noTable)).toContain("the links table is missing");
    const shown = html.replace(/(data-system-map-explorer[^>]*?) hidden>/, "$1>");
    expect(scriptsOffProblems(shown)).toContain("the drawing is not hidden until its script runs");
    const noNote = html.replace(ADMIN_SYSTEM_MAP_WORDS.noDrawing, "");
    expect(scriptsOffProblems(noNote)).toContain("no note that the drawing needs scripts");
  });
});
