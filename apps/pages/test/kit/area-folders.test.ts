/**
 * The area folders (ADR-160 decisions 4 and 5; 0.7.6 item 9.5): new code goes in `apps/pages/areas/<id>/`, each area supplies its help
 * topics as data, and the GOV.UK tree finds an area's templates right after `views/`. Which test fails if that is broken:
 *  - a folder in `areas/` that is not an area of the list, or the list and `server/areaFolders.ts` naming different areas      -> AF1
 *  - an area with no help topics, or topics of the wrong shape (the rule shown on planted files)                               -> AF2
 *  - the template search missing an area's views, or searching a folder that is not an area's                                  -> AF3
 *  - the GOV.UK app not finding a template that only an area folder holds                                                     -> AF4
 * The build's copy of each area's help topics and views is `test/server/buildLayout.test.ts`'s (BL-areas).
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { AREAS_FOLDER, AREA_IDS, areaViewFolders } from "../../server/areaFolders.js";

const AREA_LIST = join(import.meta.dirname, "..", "..", "areas.json");
const made: string[] = [];
afterEach(() => {
  while (made.length > 0) rmSync(made.pop() as string, { recursive: true, force: true });
});

/** The problems with an area's help topics file, in words. */
export function topicProblems(area: string, body: unknown): string[] {
  const problems: string[] = [];
  const b = body as { area?: unknown; topics?: unknown };
  if (typeof body !== "object" || body === null) return [`${area}: not a JSON object`];
  if (b.area !== area) problems.push(`${area}: names the area ${JSON.stringify(b.area)}`);
  if (!Array.isArray(b.topics)) return [...problems, `${area}: has no topics list`];
  b.topics.forEach((t: unknown, i: number) => {
    const topic = t as Record<string, unknown>;
    for (const key of ["title", "summary", "link"]) {
      if (typeof topic?.[key] !== "string" || (topic[key] as string).trim() === "") problems.push(`${area}: topic ${i + 1} has no ${key}`);
    }
    if (typeof topic?.["link"] === "string" && !(topic["link"] as string).startsWith("/")) problems.push(`${area}: topic ${i + 1}'s link is not a path`);
  });
  return problems;
}

describe("the area folders (9.5)", () => {
  it("AF1: every folder in areas/ is an area of the list, and the list and the server name the same areas", () => {
    const listed = (JSON.parse(readFileSync(AREA_LIST, "utf8")) as { areas: { id: string; folder: string }[] }).areas;
    expect(listed.map((a) => a.id)).toEqual([...AREA_IDS]);
    expect(listed.map((a) => a.folder)).toEqual(AREA_IDS.map((id) => `areas/${id}`));
    const folders = readdirSync(AREAS_FOLDER).filter((name) => statSync(join(AREAS_FOLDER, name)).isDirectory());
    expect(folders.filter((name) => !(AREA_IDS as readonly string[]).includes(name))).toEqual([]);
  });

  it("AF2: every area supplies its help topics as data, each with a title, a summary and a link", () => {
    for (const area of AREA_IDS) {
      const body = JSON.parse(readFileSync(join(AREAS_FOLDER, area, "help-topics.json"), "utf8")) as unknown;
      expect(topicProblems(area, body)).toEqual([]);
    }
    expect(topicProblems("reports", { area: "admin", topics: [] })).toEqual(['reports: names the area "admin"']);
    expect(topicProblems("reports", { area: "reports" })).toEqual(["reports: has no topics list"]);
    expect(topicProblems("reports", { area: "reports", topics: [{ title: "Trends", summary: " ", link: "trends" }] })).toEqual([
      "reports: topic 1 has no summary",
      "reports: topic 1's link is not a path",
    ]);
  });

  it("AF3: the template search takes each area's views folder, in the list's order, and no folder that is not an area's", () => {
    const root = mkdtempSync(join(tmpdir(), "area-folders-"));
    made.push(root);
    for (const dir of ["reports/views", "case-workspace/views", "admin", "not-an-area/views"]) mkdirSync(join(root, dir), { recursive: true });
    expect(areaViewFolders(root)).toEqual([join(root, "case-workspace", "views"), join(root, "reports", "views")]);
    expect(areaViewFolders(join(root, "none"))).toEqual([]);
  });

  it("AF4: the GOV.UK app's template search holds every area views folder right after views/", () => {
    // The real app's search (server/app.ts): views/, then the area folders' views/, then the pack. Read from the call site itself.
    const source = readFileSync(join(import.meta.dirname, "..", "..", "server", "app.ts"), "utf8");
    expect(source).toMatch(/const packed = tree === "govuk" \? \[VIEWS_FOLDER, \.\.\.areaViewFolders\(\), \.\.\.packTemplateFolders\(DEFAULT_PACK\)\]/);
    const scratch = mkdtempSync(join(tmpdir(), "area-views-"));
    made.push(scratch);
    mkdirSync(join(scratch, "shell", "views"), { recursive: true });
    writeFileSync(join(scratch, "shell", "views", "only-here.njk"), "only here");
    expect(areaViewFolders(scratch).map((dir) => readdirSync(dir))).toEqual([["only-here.njk"]]);
  });
});
