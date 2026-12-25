/**
 * The import check (ADR-160 decision 7; 0.7.6 item 9.3 reported it, 0.7.7 step 1b makes it fail): every import from one area of the pages
 * service into another must be on `reachAcrossAllowed.json`, every entry there must still be one, and every file must be placed by the
 * area list. RA0 holds the real app to that; the cases before it are the check's own, and they fail when the check is broken (`CLAUDE.md` rule 15: each plants a reach-across of a shape the app really writes).
 *
 * Which test fails if the check is broken:
 *  - a relative TypeScript import, a type import, an `export … from`, a bare import and a dynamic `import()`   -> RA1
 *  - a Nunjucks include, import, from and extends, looked up in the app's template folders                    -> RA2
 *  - a file in an area folder (`areas/<id>/`) placed by its folder                                             -> RA3
 *  - the longest listed path deciding                                                                          -> RA4
 *  - the same area, the common layer, a package, a pack template and an import in a comment not reported       -> RA5
 *  - a file the list does not place reported on its own                                                       -> RA6
 *  - a reach-across or a stale entry against the allow-list (RA7, RA8, RA9)
 *  - the command exiting 1 on an unlisted reach-across, a stale entry and an unplaced file, 0 on none          -> RA10
 *  - an area's import of a frame internal let through by an allow-list entry (ADR-163 step 3, the frame's wall) -> RA11
 *  - the door's entry (`server/door.ts`, in the common layer) refused as if it were an internal                 -> RA12
 *  - an import shape the patterns miss (no space, a template string, new URL, require, createRequire)     -> RA13
 *  - a common file re-exporting a frame internal, so any area reaches it with no reach-across            -> RA14
 *  - the real app holding the walls (allow-list, stale, unplaced), the report printed                           -> RA0
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { ALLOWED_FILE, APP_DIR, AREAS_FILE, failures, groupOf, reachAcross, readAllowed, readAreas, reportText, wallCheck } from "../../scripts/reachAcross.mjs";

const SCRIPT = join(APP_DIR, "scripts", "reachAcross.mjs");
const made: string[] = [];
afterEach(() => {
  while (made.length > 0) rmSync(made.pop() as string, { recursive: true, force: true });
});

const LIST = {
  areas: [
    { id: "case-workspace", paths: ["server/caseMap.ts", "views/case-map.njk", "modules/map/"] },
    { id: "reports", paths: ["server/reportCanvas.ts", "views/report-canvas.njk", "tree-govuk/reports-frame.njk"] },
    { id: "admin", paths: ["server/admin/"] },
    { id: "shell", paths: ["server/home.ts"] },
  ],
  common: { paths: ["server/app.ts", "server/conduit.ts", "views/layout.njk", "server/admin/shared.ts"] },
};

function app(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "reach-across-"));
  made.push(root);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), text);
  }
  return root;
}

const pairs = (root: string, list = LIST) =>
  reachAcross(root, list).across.map((a: { from: string; to: string; kind: string }) => `${a.from} ${a.kind} ${a.to}`).sort();

describe("the import check finds every kind of import it reads (RA1 to RA4)", () => {
  it("RA1: each shape of TypeScript import from one area into another is reported", () => {
    const root = app({
      "server/reportCanvas.ts": [
        'import { caseMapRoutes } from "./caseMap.js";',
        'import type { MapView } from "./caseMap.js";',
        'export { homeWords } from "./home.js";',
        'import "./admin/people.js";',
        'const later = await import("../modules/map/index.js");',
      ].join("\n"),
      "server/caseMap.ts": "export const caseMapRoutes = 1; export type MapView = number;\n",
      "server/home.ts": "export const homeWords = 1;\n",
      "server/admin/people.ts": "export {};\n",
      "modules/map/index.ts": "export {};\n",
    });
    expect(pairs(root)).toEqual([
      "server/reportCanvas.ts import modules/map/index.ts",
      "server/reportCanvas.ts import server/admin/people.ts",
      "server/reportCanvas.ts import server/caseMap.ts",
      "server/reportCanvas.ts import server/caseMap.ts",
      "server/reportCanvas.ts import server/home.ts",
    ]);
  });

  it("RA2: a Nunjucks include, import, from and extends naming another area's template are reported, found where the server looks", () => {
    const root = app({
      "views/case-map.njk": [
        '{% extends "reports-frame.njk" %}',
        '{% include "report-canvas.njk" %}',
        '{% import "report-canvas.njk" as canvas %}',
        '{%- from "report-canvas.njk" import part %}',
      ].join("\n"),
      "views/report-canvas.njk": "<p>canvas</p>\n",
      "tree-govuk/reports-frame.njk": "<p>frame</p>\n",
    });
    expect(pairs(root)).toEqual([
      "views/case-map.njk extends tree-govuk/reports-frame.njk",
      "views/case-map.njk from views/report-canvas.njk",
      "views/case-map.njk import views/report-canvas.njk",
      "views/case-map.njk include views/report-canvas.njk",
    ]);
  });

  it("RA3: a file in an area's folder is in that area with no entry in the list, and its imports of another area are reported", () => {
    const root = app({
      "areas/case-workspace/server/askPage.ts": 'import { x } from "../../../server/reportCanvas.js";\n',
      "areas/case-workspace/views/ask-page.njk": '{% include "report-canvas.njk" %}\n',
      "server/reportCanvas.ts": "export const x = 1;\n",
      "views/report-canvas.njk": "<p>canvas</p>\n",
    });
    expect(groupOf("areas/case-workspace/server/askPage.ts", LIST)).toBe("case-workspace");
    expect(pairs(root)).toEqual([
      "areas/case-workspace/server/askPage.ts import server/reportCanvas.ts",
      "areas/case-workspace/views/ask-page.njk include views/report-canvas.njk",
    ]);
  });

  it("RA4: the longest listed path that holds a file decides its group", () => {
    expect(groupOf("server/admin/people.ts", LIST)).toBe("admin");
    expect(groupOf("server/admin/shared.ts", LIST)).toBe("common");
    expect(groupOf("server/nowhere.ts", LIST)).toBeNull();
    expect(groupOf("areas/no-such-area/x.ts", LIST)).toBeNull();
  });
});

describe("what is not reach-across (RA5, RA6)", () => {
  it("RA5: the same area, the common layer both ways, a package, a pack's template and an import in a comment are not reported", () => {
    const root = app({
      "server/caseMap.ts": [
        'import { get } from "./conduit.js";',
        'import { words } from "@ospreyflow/glass-shared";',
        'import { draw } from "../modules/map/index.js";',
        '// import { x } from "./reportCanvas.js";',
        '/* import { y } from "./home.js"; */',
      ].join("\n"),
      "server/conduit.ts": "export const get = 1;\n",
      "server/app.ts": 'import "./caseMap.js";\nimport "./reportCanvas.js";\nimport "./admin/people.js";\n',
      "server/reportCanvas.ts": "export const x = 1;\n",
      "server/home.ts": "export const y = 1;\n",
      "server/admin/people.ts": "export {};\n",
      "modules/map/index.ts": "export const draw = 1;\n",
      "views/case-map.njk": '{% extends "layout.njk" %}\n{% from "ui/button.njk" import button %}\n{# {% include "report-canvas.njk" %} #}\n',
      "views/layout.njk": "<main></main>\n",
      "views/report-canvas.njk": "<p>canvas</p>\n",
    });
    expect(pairs(root)).toEqual([]);
  });

  it("RA6: a file the list does not place is reported on its own, and none of its imports is reach-across", () => {
    const root = app({
      "server/newPage.ts": 'import { x } from "./reportCanvas.js";\n',
      "server/reportCanvas.ts": "export const x = 1;\n",
    });
    const report = reachAcross(root, LIST);
    expect(report.unplaced).toEqual(["server/newPage.ts"]);
    expect(report.across).toEqual([]);
    expect(reportText(report)).toContain("Not placed by the area list: 1 files.\n  server/newPage.ts");
  });
});

describe("the walls: a reach-across not on the allow-list fails (RA7, RA8; step 1b)", () => {
  const allowedFor = (...pairs: [string, string][]) => ({
    allowed: pairs.map(([importer, imported]) => ({ importer, imported, reason: "test" })),
  });

  it("RA7: a new TypeScript import and a new Nunjucks include from one area into another are unlisted; listed ones and stale entries are told apart", () => {
    const root = app({
      "server/reportCanvas.ts": 'import { x } from "./caseMap.js";\nimport { y } from "./home.js";\n',
      "server/caseMap.ts": "export const x = 1;\n",
      "server/home.ts": "export const y = 1;\n",
      "views/case-map.njk": '{% include "report-canvas.njk" %}\n',
      "views/report-canvas.njk": "<p>canvas</p>\n",
    });
    const report = reachAcross(root, LIST);
    const allowed = allowedFor(["server/reportCanvas.ts", "server/home.ts"], ["server/gone.ts", "server/caseMap.ts"]);
    const { unlisted, stale } = wallCheck(report, allowed);
    expect(unlisted.map((a: { from: string; to: string }) => `${a.from} ${a.to}`).sort()).toEqual([
      "server/reportCanvas.ts server/caseMap.ts",
      "views/case-map.njk views/report-canvas.njk",
    ]);
    expect(stale.map((e: { importer: string }) => e.importer)).toEqual(["server/gone.ts"]);
    expect(wallCheck(report, allowedFor(["server/reportCanvas.ts", "server/caseMap.ts"], ["server/reportCanvas.ts", "server/home.ts"], ["views/case-map.njk", "views/report-canvas.njk"]))).toEqual({ unlisted: [], stale: [] });
  });

  it("RA7b: an allow-list entry with no reason is refused", () => {
    const root = app({ "reachAcrossAllowed.json": JSON.stringify({ allowed: [{ importer: "a", imported: "b", reason: " " }] }) });
    expect(() => readAllowed(join(root, "reachAcrossAllowed.json"))).toThrow(/no "reason"/);
  });

  it("RA8: the real app has no reach-across that is not on reachAcrossAllowed.json", () => {
    const { unlisted } = wallCheck(reachAcross(APP_DIR, readAreas(AREAS_FILE)), readAllowed(ALLOWED_FILE));
    expect(unlisted.map((a: { from: string; kind: string; to: string }) => `${a.from} ${a.kind} ${a.to}`)).toEqual([]);
  });

  it("RA9: the real allow-list names no import that is gone or no longer reaches across (stale)", () => {
    const { stale } = wallCheck(reachAcross(APP_DIR, readAreas(AREAS_FILE)), readAllowed(ALLOWED_FILE));
    expect(stale.map((e: { importer: string; imported: string }) => `${e.importer} ${e.imported}`)).toEqual([]);
  });
});

describe("the command exits non-zero on a failure and prints the report all the same (RA10)", () => {
  const run = (files: Record<string, string>, allowed: unknown[]) => {
    const root = app({ ...files, "areas.json": JSON.stringify(LIST), "allowed.json": JSON.stringify({ allowed }) });
    const done = spawnSync(
      process.execPath,
      [SCRIPT, "--root", root, "--areas", join(root, "areas.json"), "--allowed", join(root, "allowed.json")],
      { encoding: "utf8" },
    );
    return { status: done.status, out: done.stdout, err: done.stderr };
  };
  const files = {
    "server/reportCanvas.ts": 'import { x } from "./caseMap.js";\n',
    "server/caseMap.ts": "export const x = 1;\n",
  };
  const entry = { importer: "server/reportCanvas.ts", imported: "server/caseMap.ts", reason: "test" };

  it("RA10a: a reach-across on the allow-list passes (exit 0)", () => {
    const done = run(files, [entry]);
    expect([done.status, done.err]).toEqual([0, ""]);
    expect(done.out).toContain("Walls: pass.");
  });

  it("RA10b: a reach-across not on the allow-list exits 1, and the report is still printed", () => {
    const done = run(files, []);
    expect(done.status).toBe(1);
    expect(done.err).toContain("not on the allow-list: server/reportCanvas.ts import server/caseMap.ts (reports -> case-workspace)");
    expect(done.out).toContain("1 imports from one area into another");
  });

  it("RA10c: an allow-list entry that no longer matches a reach-across (stale) exits 1", () => {
    const done = run({ ...files, "server/reportCanvas.ts": "export {};\n" }, [entry]);
    expect(done.status).toBe(1);
    expect(done.err).toContain("stale allow-list entry (no such reach-across now): server/reportCanvas.ts -> server/caseMap.ts");
  });

  it("RA10d: a file the area list does not place exits 1", () => {
    const done = run({ ...files, "server/newPage.ts": "export {};\n" }, [entry]);
    expect(done.status).toBe(1);
    expect(done.err).toContain("not placed by the area list: server/newPage.ts");
  });
});

describe("the frame's wall (RA11, RA12; ADR-163 step 3)", () => {
  /** Every file under the shell's `server/` folder, read from the folder so that a new one is covered: the frame's internals. */
  const inFolder = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? inFolder(join(dir, name)) : [join(dir, name)]));
  const FOLDER_INTERNALS = inFolder(join(APP_DIR, "areas", "shell", "server"))
    .map((path) => relative(APP_DIR, path).split("\\").join("/"))
    .filter((file) => /\.(?:ts|mts|mjs|js)$/.test(file) && file !== "areas/shell/server/door.ts")
    .sort();
  /** The six frame files step 2 moved last (the adviser's 045): in the folder now, so read with the rest. */
  const MOVED_IN_STEP_2 = ["accessToken.ts", "csrf.ts", "sessionStore.ts", "sessionPolicy.ts", "staging.ts", "providerSessions.ts"];
  const REFUSED = "the frame's internals cannot be allowed (ADR-163 step 3)";

  /** A throwaway app under the real area list: a Case workspace page (`server/cases.ts`) importing `target`, which exists. */
  const importing = (target: string): string => {
    const spec = relative("server", target.replace(/\.ts$/, ".js")).split("\\").join("/");
    return app({
      "server/cases.ts": `import { x } from "${spec.startsWith(".") ? spec : `./${spec}`}";\nexport const y = x;\n`,
      [target]: "export const x = 1;\n",
    });
  };
  const entry = (imported: string) => ({
    allowed: [{ importer: "server/cases.ts", imported, reason: "planted: an allow-list entry naming a frame internal" }],
  });

  it("RA11: an area importing each frame internal is reported, and refused even when an allow-list entry names it", () => {
    const list = readAreas(AREAS_FILE);
    expect(FOLDER_INTERNALS.length).toBeGreaterThanOrEqual(16);
    expect(FOLDER_INTERNALS).toContain("areas/shell/server/oidc.ts");
    for (const name of MOVED_IN_STEP_2) expect(FOLDER_INTERNALS, name).toContain(`areas/shell/server/${name}`);
    for (const target of FOLDER_INTERNALS) {
      const report = reachAcross(importing(target), list);
      expect(report.across.map((a: { from: string; to: string }) => `${a.from} ${a.to}`), target).toEqual([`server/cases.ts ${target}`]);
      expect(failures(report, { allowed: [] }), target).toEqual([`not on the allow-list: server/cases.ts import ${target} (case-workspace -> shell)`]);
      expect(failures(report, entry(target)), target).toContain(`${REFUSED}: server/cases.ts -> ${target}`);
    }
  });

  it("RA12: the door's entry, server/door.ts, is not refused: an area taking the door is no reach-across, and an entry naming it is only stale", () => {
    const root = app({
      "server/cases.ts": 'import { requestContext } from "./door.js";\nexport const y = requestContext;\n',
      "server/door.ts": 'export * from "../areas/shell/server/door.js";\n',
      "areas/shell/server/door.ts": "export function requestContext(): void {}\n",
    });
    const report = reachAcross(root, readAreas(AREAS_FILE));
    expect(report.across).toEqual([]);
    expect(failures(report, { allowed: [] })).toEqual([]);
    expect(failures(report, entry("server/door.ts"))).toEqual(["stale allow-list entry (no such reach-across now): server/cases.ts -> server/door.ts"]);
  });
});

describe("the wall's gaps INT's read of step 3 found (RA13, RA14)", () => {
  it("RA13: the import shapes written with no space, a template string, import(new URL(…)), require and createRequire are read", () => {
    const root = app({
      "server/reportCanvas.ts": [
        'import{caseMapRoutes}from"./caseMap.js";',
        'export*from"./home.js";',
        "const t = await import(`../modules/map/index.js`);",
        'const u = await import(new URL("./admin/people.js", import.meta.url).href);',
        'import s = require("./caseMap.js");',
        'const r = createRequire(import.meta.url)("./admin/people.js");',
        // Not imports: a template with an expression in it, and a word that merely ends in "require".
        "const v = await import(`./${name}.js`);",
        'const w = preRequire("./home.js");',
      ].join("\n"),
      "server/caseMap.ts": "export const caseMapRoutes = 1;\n",
      "server/home.ts": "export const homeWords = 1;\n",
      "server/admin/people.ts": "export {};\n",
      "modules/map/index.ts": "export {};\n",
    });
    expect(pairs(root)).toEqual([
      "server/reportCanvas.ts import modules/map/index.ts",
      "server/reportCanvas.ts import server/admin/people.ts",
      "server/reportCanvas.ts import server/admin/people.ts",
      "server/reportCanvas.ts import server/caseMap.ts",
      "server/reportCanvas.ts import server/caseMap.ts",
      "server/reportCanvas.ts import server/home.ts",
    ]);
  });

  it("RA14: a common file re-exporting a frame internal fails, in each re-export shape; the door's entry and a common file's own import do not", () => {
    const real = readAreas(AREAS_FILE);
    const list = { ...real, common: { ...real.common, paths: [...(real.common?.paths ?? []), "server/frameBits.ts", "server/frameMore.ts"] } };
    const root = app({
      "areas/shell/server/sessionStore.ts": "export const store = 1;\n",
      "areas/shell/server/csrf.ts": "export const csrf = 1;\n",
      "areas/shell/server/door.ts": "export function requestContext(): void {}\n",
      "server/door.ts": 'export * from "../areas/shell/server/door.js";\n',
      "server/frameBits.ts": 'export * from "../areas/shell/server/sessionStore.js";\n',
      "server/frameMore.ts": 'export{csrf as c}from"../areas/shell/server/csrf.js";\n',
      "server/app.ts": 'import { store } from "../areas/shell/server/sessionStore.js";\nexport const used = store;\n',
    });
    const report = reachAcross(root, list);
    expect(report.across).toEqual([]);
    expect(failures(report, { allowed: [] })).toEqual([
      "a common file re-exports the frame's internals (ADR-163 step 3): server/frameBits.ts -> areas/shell/server/sessionStore.ts",
      "a common file re-exports the frame's internals (ADR-163 step 3): server/frameMore.ts -> areas/shell/server/csrf.ts",
    ]);
  });
});

describe("the wall's gaps INT 106 found (RA15, RA16)", () => {
  it("RA15: a bound createRequire called with a path, and import() with options, are read", () => {
    const root = app({
      "server/reportCanvas.ts": [
        "const req = createRequire(import.meta.url);",
        'const people = req("./admin/people.js");',
        'const map = await import("./caseMap.js", { with: { type: "json" } });',
      ].join("\n"),
      "server/caseMap.ts": "export const caseMapRoutes = 1;\n",
      "server/admin/people.ts": "export {};\n",
    });
    expect(pairs(root)).toEqual([
      "server/reportCanvas.ts import server/admin/people.ts",
      "server/reportCanvas.ts import server/caseMap.ts",
    ]);
  });

  it("RA16: a common file re-exporting an internal by value fails, as by name; the door's entry is held as any common file", () => {
    const real = readAreas(AREAS_FILE);
    const list = { ...real, common: { ...real.common, paths: [...(real.common?.paths ?? []), "server/byValue.ts", "server/byDefault.ts"] } };
    const root = app({
      "areas/shell/server/sessionStore.ts": "export const store = 1; export default store;\n",
      "areas/shell/server/csrf.ts": "export const csrf = 1;\n",
      "areas/shell/server/door.ts": "export function requestContext(): void {}\n",
      // The door's entry re-exporting its door (allowed) and, planted, an internal (refused: the entry has no exclusion of its own).
      "server/door.ts": 'export * from "../areas/shell/server/door.js";\nexport { csrf } from "../areas/shell/server/csrf.js";\n',
      "server/byValue.ts": 'import { store as kept } from "../areas/shell/server/sessionStore.js";\nexport { kept };\n',
      "server/byDefault.ts": 'import store from "../areas/shell/server/sessionStore.js";\nexport default store;\n',
      // A common file's own import, used and not exported: allowed (app.ts's way).
      "server/app.ts": 'import { store } from "../areas/shell/server/sessionStore.js";\nconst used = store;\nexport { used };\n',
    });
    expect(failures(reachAcross(root, list), { allowed: [] }).sort()).toEqual([
      "a common file re-exports the frame's internals (ADR-163 step 3): server/byDefault.ts -> areas/shell/server/sessionStore.ts",
      "a common file re-exports the frame's internals (ADR-163 step 3): server/byValue.ts -> areas/shell/server/sessionStore.ts",
      "a common file re-exports the frame's internals (ADR-163 step 3): server/door.ts -> areas/shell/server/csrf.ts",
    ]);
  });
});

describe("the real app (RA0): the walls hold", () => {
  it("RA0: no reach-across off the allow-list, no stale entry, no file the area list leaves out; the report is printed for CI's log", () => {
    const report = reachAcross(APP_DIR, readAreas(AREAS_FILE));
    console.log(reportText(report));
    expect(failures(report, readAllowed(ALLOWED_FILE))).toEqual([]);
  });
});
