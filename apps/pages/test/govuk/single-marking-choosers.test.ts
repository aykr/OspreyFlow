/**
 * A single-marking deployment draws no marking or clearance chooser (D-219 question 3 (b), hand-off 062; D-217). The page service reads
 * the mode from its own settings (`OSPREY_PAGES_MARKINGS_MODE=off`, `frame.singleMarking`); then every form that sets a marking or a
 * clearance draws no choice and sends the single marking in its place, the one `GET /v1/markings` offers. `GET /v1/markings` is not
 * changed. With the mode not set, every chooser is drawn as before. Synthetic (rule 9).
 *
 * Which test fails if the rule is broken (rule 12):
 *  - a template drawing a marking select or the clearance radios by hand, around the two shared macros              -> MC1
 *  - the marking drop-down drawn in a single-marking deployment, or not sending the single marking                 -> MC2, MC4
 *  - the clearance radios drawn in a single-marking deployment, or not sending the single marking                  -> MC3
 *  - a clearance held from the directory sent by the page (it is the directory's, never the form's)                -> MC3
 *  - the app's setting not reaching the templates or the page's scripts (`data-single-marking`)                     -> MC4
 *  - Admin › People's invite or a person's access drawing the clearance radios, or a Change offered for the clearance -> MC4b
 *  - the live graph's picture or link-change form drawing its marking choice: `live-single-marking.test.ts`, MC5 and MC6
 *  - any chooser hidden when the mode is not set                                                                     -> MC2 to MC4
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import nunjucks from "nunjucks";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import type { AppDeps } from "../../server/app.js";
import { DEFAULT_PACK, packTemplateFolders } from "../../server/pack.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { boardsConduit } from "./boardsConduit.js";
import type { Board, BoardsConduit, Item } from "./boardsConduit.js";
import { MANAGE_PEOPLE, account, adminConduit } from "./adminPeopleConduit.js";

const PAGES_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const VIEWS = join(PAGES_DIR, "views");
const TEMPLATE_FOLDERS = [VIEWS, join(PAGES_DIR, "tree-govuk"), ...packTemplateFolders(DEFAULT_PACK)];

/** Every template the GOV.UK tree can draw, bar the two shared macros themselves. */
function templates(): { path: string; text: string }[] {
  const found: { path: string; text: string }[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith(".njk")) found.push({ path: relative(PAGES_DIR, path), text: readFileSync(path, "utf8") });
    }
  };
  walk(VIEWS);
  walk(join(PAGES_DIR, "tree-govuk"));
  return found.filter((t) => !t.path.endsWith("markingSelect.njk") && !t.path.endsWith("clearanceChoice.njk"));
}

/** The templates that draw a marking or clearance choice by hand: a select named for a marking, or the clearance radios called directly. */
export function choosersByHand(files: { path: string; text: string }[]): string[] {
  const select = /<select\b[^>]*\bname="(?:marking|classification|default_marking)[^"]*"/;
  const select2 = /\bselect\(\{[^}]*\bname: "(?:marking|classification|default_marking)/;
  const clearance = /\bradios\(\{\s*name: "clearance"/;
  return files.filter((f) => select.test(f.text) || select2.test(f.text) || clearance.test(f.text)).map((f) => f.path);
}

function render(source: string, context: Record<string, unknown>, single: boolean): string {
  const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(TEMPLATE_FOLDERS), { autoescape: true });
  env.addGlobal("singleMarking", single);
  return env.renderString(source, context);
}

const MARKING = `{% from "markingSelect.njk" import markingSelect %}{{ markingSelect({ choices: choices, name: "classification", id: "m" }) }}`;
const CLEARANCE = `{% from "clearanceChoice.njk" import clearanceChoice %}{{ clearanceChoice({ legend: "Clearance", levels: levels, held: held }) }}`;
const hidden = (html: string, name: string): string[] =>
  [...html.matchAll(new RegExp(`<input type="hidden" name="${name}" value="([^"]*)">`, "g"))].map((m) => m[1] as string);

describe("a single-marking deployment draws no marking or clearance chooser (D-219 Q3 b)", () => {
  it("MC1: no template draws a marking select or the clearance radios by hand; each goes through the shared macro", () => {
    expect(choosersByHand(templates())).toEqual([]);
    // The check's own plants, in the shapes a template writes them (rule 15).
    const planted = [
      { path: "a.njk", text: `<select class="govuk-select" id="x" name="classification">` },
      { path: "b.njk", text: `{{ select({ id: "x", name: "default_marking", items: items }) }}` },
      { path: "c.njk", text: `{{ radios({ name: "clearance", legend: words.clearance, items: items }) }}` },
      { path: "d.njk", text: `{{ radios({ name: "org_unit", legend: words.unit, items: items }) }}` },
    ];
    expect(choosersByHand(planted)).toEqual(["a.njk", "b.njk", "c.njk"]);
  });

  it("MC2: the marking drop-down: none in a single-marking deployment, the single marking sent; drawn as before otherwise", () => {
    const choices = [{ code: "OFFICIAL", label: "OFFICIAL" }];
    const single = render(MARKING, { choices }, true);
    expect(single).not.toMatch(/<select\b/);
    expect(single).not.toContain("data-marking-choice");
    expect(hidden(single, "classification")).toEqual(["OFFICIAL"]);
    const several = render(MARKING, { choices: [...choices, { code: "SECRET", label: "SECRET" }] }, false);
    expect(several).toMatch(/<select\b[^>]*name="classification"/);
    expect(hidden(several, "classification")).toEqual([]);
  });

  it("MC3: the clearance radios: none in a single-marking deployment, the single marking sent unless the directory holds it", () => {
    const levels = [{ value: "OFFICIAL", label: "OFFICIAL", checked: false }];
    const single = render(CLEARANCE, { levels, held: false }, true);
    expect(single).not.toMatch(/type="radio"/);
    expect(hidden(single, "clearance")).toEqual(["OFFICIAL"]);
    // Held from the directory (D-192 and section 5a.5): the form sends none, single or not.
    expect(hidden(render(CLEARANCE, { levels, held: true }, true), "clearance")).toEqual([]);
    const several = render(CLEARANCE, { levels: [...levels, { value: "SECRET", label: "SECRET", checked: true }], held: false }, false);
    expect(several.match(/type="radio"/g)?.length).toBe(2);
    expect(hidden(several, "clearance")).toEqual([]);
  });
});

describe("a real page in a single-marking deployment", () => {
  const UNIT = "mc-unit";
  const ME = "acct-mc";
  const CASE = "c-mc";
  const conduits: BoardsConduit[] = [];
  afterEach(async () => {
    while (conduits.length > 0) await conduits.pop()?.stop();
  });
  const drawn = (id: string): Item => ({
    id,
    type: "Person",
    properties: { name: id },
    marking: "OFFICIAL",
    drawn: { label: `Drawn ${id}`, grading: { scheme: "5x5x5", source: "B", intelligence: "2", handling: "1" }, source_note: null, source_document: null, asserted_by: ME, item_id: `i-${id}`, board_id: "b-mc" },
  });
  const board: Board = { id: "b-mc", case_id: CASE, name: "Board b-mc", created_by: ME, created_at: "2026-11-10T09:30:00Z", shared: true, references: [], drawn: ["n-drawn"] };

  async function boardPage(frame: AppDeps["frame"], markings: { code: string; label: string }[]): Promise<string> {
    const token = bearer();
    const conduit = await boardsConduit({
      readers: [{ token, id: ME, unit: UNIT, rights: ["investigate", "submit_data"], cases: [CASE], clearance: "OFFICIAL" }],
      cases: [{ id: CASE, owning_unit: UNIT }],
      boards: [board],
      items: [drawn("n-drawn")],
      links: [],
      markings_answer: { status: 200, body: { markings } },
    });
    conduits.push(conduit);
    const app = createApp({
      store: new MemorySessionStore({ clock: testClock() }),
      identityProvider: providerFor(token),
      sessionSecret: generateSecret(48),
      pages: PAGES,
      tree: "govuk",
      forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
      frame,
    });
    const cookie = cookieFrom(await request(app).get("/session/sign-in"));
    const res = await request(app).get(`/cases/boards?case=${CASE}&board=b-mc`).set("Cookie", cookie);
    expect(res.status).toBe(200);
    return res.text;
  }

  it("MC4: the board's picture form sends the single marking with no drop-down, and the page tells its scripts; drawn as before otherwise", async () => {
    const one = [{ code: "OFFICIAL", label: "OFFICIAL" }];
    const single = await boardPage({ phase: "none", marking: "OFFICIAL", singleMarking: true }, one);
    expect(single).toMatch(/<html\b[^>]*\bdata-single-marking\b/);
    expect(single).not.toMatch(/<select\b[^>]*id="drop-marking"/);
    expect(hidden(single, "marking")).toEqual(["OFFICIAL"]);
    const several = await boardPage({ phase: "none", marking: "OFFICIAL" }, one);
    expect(several).not.toMatch(/<html\b[^>]*\bdata-single-marking\b/);
    expect(several).toMatch(/<select\b[^>]*id="drop-marking"/);
  });
});

describe("Admin › People in a single-marking deployment", () => {
  const stops: (() => Promise<void>)[] = [];
  afterEach(async () => {
    while (stops.length > 0) await stops.pop()?.();
  });

  async function people(frame: AppDeps["frame"]) {
    const token = bearer();
    const conduit = await adminConduit({
      readers: [{ token, rights: [MANAGE_PEOPLE], clearance: "OFFICIAL", codes: ["OPEN"] }],
      people: [account({ id: "p-blake", username: "blake.sample", name: "Blake Sample", roles: ["analyst"], clearance: "OFFICIAL", org_unit: "unit-north" })],
      units: ["unit-north"],
    });
    stops.push(() => conduit.stop());
    const app = createApp({
      store: new MemorySessionStore({ clock: testClock() }),
      identityProvider: providerFor(token),
      sessionSecret: generateSecret(48),
      pages: PAGES,
      tree: "govuk",
      forward: { conduitUrl: conduit.url, bodyMaxBytes: 4096, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
      frame,
    });
    const cookie = cookieFrom(await request(app).get("/session/sign-in"));
    const page = async (path: string): Promise<string> => {
      const res = await request(app).get(path).set("Cookie", cookie);
      expect(res.status, path).toBe(200);
      return res.text;
    };
    return { invite: await page("/admin?section=people&invite=1"), person: await page("/admin?section=people&person=p-blake") };
  }
  const clearanceRadios = (html: string): number => (html.match(/<input[^>]*type="radio"[^>]*name="clearance"|<input[^>]*name="clearance"[^>]*type="radio"/g) ?? []).length;
  const clearanceChange = (html: string): boolean => /Change<span class="govuk-visually-hidden"> Clearance<\/span>/.test(html);

  it("MC4b: the invite and a person's access draw no clearance radios and send the single marking; no Change for the clearance", async () => {
    const single = await people({ phase: "none", marking: "OFFICIAL", singleMarking: true });
    expect(clearanceRadios(single.invite)).toBe(0);
    expect(hidden(single.invite, "clearance")).toEqual(["OFFICIAL"]);
    expect(clearanceRadios(single.person)).toBe(0);
    expect(hidden(single.person, "clearance")).toEqual(["OFFICIAL"]);
    expect(clearanceChange(single.person)).toBe(false);
    const several = await people({ phase: "none", marking: "OFFICIAL" });
    expect(clearanceRadios(several.invite)).toBeGreaterThan(0);
    expect(clearanceRadios(several.person)).toBeGreaterThan(0);
    expect(clearanceChange(several.person)).toBe(true);
  });
});
