/**
 * The register's changes file (`server/apiRegisterChanges.json`, 0.7.7 API-6) held true against the owner's final list of routes that leave
 * (`apiFinalLeaving.csv`, a copy of the adviser's `api_final_leaving.csv`). Which test fails if it drifts (rule 12):
 *  - a route marked Removed or Merged that the leaving list does not hold            -> AC1
 *  - a route the leaving list holds that the file does not mark                      -> AC2
 *  - a route marked "Now on a page" that the leaving list says is going              -> AC3
 *  - a Merged row's "use now" route that is itself going                             -> AC4
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { changeRows } from "../../server/views/adminApiReferenceWords.js";

const LEAVING = readFileSync(fileURLToPath(new URL("./apiFinalLeaving.csv", import.meta.url)), "utf8")
  .split("\n")
  .slice(1)
  .filter((l) => l.trim() !== "")
  .map((l) => {
    const [method = "", path = "", why = ""] = l.split(",");
    return { key: method + " " + path, why };
  })
  // One line of the list names two routes ("A or B") and is not a route of its own.
  .filter((r) => !r.key.includes(" or "));
const leaving = new Set(LEAVING.map((r) => r.key));
const keyOf = (c: { method: string; path: string }): string => c.method + " " + c.path;

describe("the register's changes file", () => {
  it("AC1: every Removed or Merged row is on the owner's leaving list, and says the same why", () => {
    for (const c of changeRows().filter((r) => r.change !== "Now on a page")) {
      expect(leaving.has(keyOf(c)), keyOf(c)).toBe(true);
      const why = LEAVING.find((r) => r.key === keyOf(c))?.why ?? "";
      expect(c.change === "Merged", keyOf(c)).toBe(why.startsWith("merged away"));
    }
  });
  it("AC2: every route on the leaving list is a row, none twice", () => {
    const rows = changeRows().filter((r) => r.change !== "Now on a page").map(keyOf);
    expect(new Set(rows).size).toBe(rows.length);
    expect(new Set(rows)).toEqual(leaving);
  });
  it("AC3: a route given a page is not one that is going", () => {
    for (const c of changeRows().filter((r) => r.change === "Now on a page")) expect(leaving.has(keyOf(c)), keyOf(c)).toBe(false);
  });
  it("AC4: where a merged route names the route that took its place, that route is not going", () => {
    for (const c of changeRows().filter((r) => r.use !== null)) expect(leaving.has(c.use ?? ""), c.use ?? "").toBe(false);
  });
  it("AC5: every row has a decision", () => {
    for (const c of changeRows()) expect(c.decision, keyOf(c)).not.toBe("");
  });
});
