/**
 * Step 1a's import check (ADR-160 decision 7; 0.7.6 item 9.3): every import from one area of the pages service into another, reported
 * and never refused in 0.7.6. RA0 prints the report for the real app and passes whatever it finds; the cases before it are the check's
 * own, and they fail when the check is broken (`CLAUDE.md` rule 15: each plants a reach-across of a shape the app really writes).
 *
 * Which test fails if the check is broken:
 *  - a relative TypeScript import, a type import, an `export … from`, a bare import and a dynamic `import()`   -> RA1
 *  - a Nunjucks include, import, from and extends, looked up in the app's template folders                    -> RA2
 *  - a file in an area folder (`areas/<id>/`) placed by its folder                                             -> RA3
 *  - the longest listed path deciding                                                                          -> RA4
 *  - the same area, the common layer, a package, a pack template and an import in a comment not reported       -> RA5
 *  - a file the list does not place reported on its own                                                       -> RA6
 *  - the real area list placing every file, and the report printed                                             -> RA0
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { APP_DIR, AREAS_FILE, groupOf, reachAcross, readAreas, reportText } from "../../scripts/reachAcross.mjs";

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

describe("the real app (RA0, a report: it never fails on what it finds)", () => {
  it("RA0: the report for apps/pages is printed; reach-across is recorded, not refused, in 0.7.6", () => {
    const list = readAreas(AREAS_FILE);
    const report = reachAcross(APP_DIR, list);
    // A report, never a gate (ADR-160 decision 7): what it finds is printed for CI's log, and nothing here asserts it is empty.
    console.log(reportText(report));
    expect(Array.isArray(report.across)).toBe(true);
    expect(Array.isArray(report.unplaced)).toBe(true);
  });
});
