/**
 * The shared library at version 1.0 (ADR-160 decision 8; 0.7.6 item 9.4): `packages/ux_foundations/CHANGELOG.md` carries the version,
 * names every part, and its versions only rise. Which test fails if the rule is broken:
 *  - a contract file added with no line in the log                    -> LV1
 *  - a version heading that is not major.minor.patch, or none         -> LV2
 *  - a version below the one under it                                  -> LV2
 *  - an "Unreleased" heading anywhere but first (D-215: a seat logs its change there; INT numbers it at merge) -> LV2, LV3
 *  - the rules themselves, on planted logs                            -> LV3
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const LIBRARY = join(import.meta.dirname, "..", "..", "..", "..", "packages", "ux_foundations");

/** The versions of a log's headings, newest first. D-215 (the merge-speed rule): a branch writes its entry under `## Unreleased` and INT
 * gives it the next number at merge, so one `Unreleased` heading may stand first and is not a version; anywhere else it is one, and fails. */
export function versionsOf(log: string): string[] {
  const headings = [...log.matchAll(/^## (\S+)/gm)].map((m) => m[1] as string);
  return headings[0] === "Unreleased" ? headings.slice(1) : headings;
}

/** The problems with a log's versions: each not major.minor.patch, or not above the one under it. */
export function versionProblems(versions: readonly string[]): string[] {
  const problems: string[] = [];
  if (versions.length === 0) problems.push("the log has no version");
  const parsed = versions.map((v) => (/^(\d+)\.(\d+)\.(\d+)$/.exec(v) ?? []).slice(1).map(Number));
  versions.forEach((v, i) => {
    if (parsed[i]?.length !== 3) problems.push(`${v} is not major.minor.patch`);
  });
  for (let i = 0; i + 1 < parsed.length; i += 1) {
    const [a, b] = [parsed[i] ?? [], parsed[i + 1] ?? []];
    if (a.length !== 3 || b.length !== 3) continue;
    const cmp = (a[0]! - b[0]!) || (a[1]! - b[1]!) || (a[2]! - b[2]!);
    if (cmp <= 0) problems.push(`${versions[i]} is not above ${versions[i + 1]}`);
  }
  return problems;
}

/** The parts with a contract file that the log never names in backticks. */
export function unlogged(parts: readonly string[], log: string): string[] {
  return parts.filter((p) => !log.includes("`" + p + "`"));
}

const partsOf = (dir: string) =>
  readdirSync(join(LIBRARY, dir))
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -".json".length));

describe("the library's version and change log (9.4)", () => {
  const log = readFileSync(join(LIBRARY, "CHANGELOG.md"), "utf8");

  it("LV1: every component and pattern with a contract file is named in the change log", () => {
    expect(unlogged([...partsOf("components"), ...partsOf("patterns")], log)).toEqual([]);
  });

  it("LV2b (D-215): an Unreleased heading may stand first, and nowhere else", () => {
    expect(versionProblems(versionsOf("## Unreleased\n\n## 1.1.0\n\n## 1.0.0\n"))).toEqual([]);
    expect(versionProblems(versionsOf("## 1.1.0\n\n## Unreleased\n\n## 1.0.0\n"))).not.toEqual([]);
    expect(versionProblems(versionsOf("## Unreleased\n\n## Unreleased\n\n## 1.0.0\n"))).not.toEqual([]);
  });

  it("LV2: the versions are major.minor.patch, newest first, each above the one under it, from 1.0.0", () => {
    const versions = versionsOf(log);
    expect(versionProblems(versions)).toEqual([]);
    expect(versions.at(-1)).toBe("1.0.0");
  });

  it("LV3: the rules find a part never logged, a bad version and a version that falls", () => {
    expect(unlogged(["button", "toolsPanel"], "- `button`")).toEqual(["toolsPanel"]);
    expect(versionProblems(["1.1"])).toEqual(["1.1 is not major.minor.patch"]);
    expect(versionProblems(["1.0.0", "1.1.0"])).toEqual(["1.0.0 is not above 1.1.0"]);
    expect(versionProblems(["1.1.0", "1.1.0"])).toEqual(["1.1.0 is not above 1.1.0"]);
    expect(versionProblems([])).toEqual(["the log has no version"]);
    expect(versionProblems(["2.0.0", "1.9.3", "1.0.0"])).toEqual([]);
    expect(versionsOf("## Unreleased\n\n## 1.1.0\n\n## 1.0.0\n")).toEqual(["1.1.0", "1.0.0"]);
    expect(versionProblems(versionsOf("## 1.1.0\n\n## Unreleased\n\n## 1.0.0\n"))).toEqual(["Unreleased is not major.minor.patch"]);
  });
});
