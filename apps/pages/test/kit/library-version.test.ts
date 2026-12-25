/**
 * The shared library at version 1.0 (ADR-160 decision 8; 0.7.6 item 9.4): `packages/ux_foundations/CHANGELOG.md` carries the version,
 * names every part, and its versions only rise. Which test fails if the rule is broken:
 *  - a contract file added with no line in the log                    -> LV1
 *  - a version heading that is not major.minor.patch, or none         -> LV2
 *  - a version below the one under it                                  -> LV2
 *  - an "Unreleased" heading anywhere but first (D-215: a seat logs its change there; INT numbers it at merge) -> LV2, LV3
 *  - the rules themselves, on planted logs                            -> LV3
 * Released per area (ADR-160 decision 8, amended in 0.7.7; `parts.json`, `CHANGELOG.<area>.md`):
 *  - a contract file in no area, in two, or under an area that is not one; an entry with no contract file (stale) -> LV4
 *  - a part with no entry led by it in its area's log, or led in another area's log; an area log's versions that
 *    fall or do not start at 1.0.0; the README's table of areas not saying what the logs say                     -> LV5
 *  - the rules themselves, on planted manifests and logs                                                        -> LV6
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

export interface PartEntry {
  name: string;
  kind: string;
  area: string;
}
export interface PartsManifest {
  areas: string[];
  parts: PartEntry[];
}

/** The problems with the manifest against the contract files: a part twice, in no valid area, under the wrong kind, stale or missing. */
export function manifestProblems(m: PartsManifest, files: { component: readonly string[]; pattern: readonly string[] }): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const p of m.parts) {
    if (seen.has(p.name)) problems.push(`${p.name} is in parts.json twice`);
    seen.add(p.name);
    if (!m.areas.includes(p.area)) problems.push(`${p.name} has no valid area (${JSON.stringify(p.area)})`);
    if (p.kind !== "component" && p.kind !== "pattern") problems.push(`${p.name} has kind ${JSON.stringify(p.kind)}`);
    else if (!files[p.kind].includes(p.name)) {
      const other = p.kind === "component" ? "pattern" : "component";
      problems.push(files[other].includes(p.name) ? `${p.name} is a ${other}, not a ${p.kind}` : `${p.name} is in parts.json with no contract file (stale)`);
    }
  }
  for (const kind of ["component", "pattern"] as const)
    for (const name of files[kind]) if (!seen.has(name)) problems.push(`${name} has a contract file and is in no area in parts.json`);
  return problems;
}

/** The parts an area log leads an entry with: a bullet (top level or nested) that begins with the name in bold backticks. */
export function ledBy(log: string): string[] {
  const names: string[] = [];
  for (const m of log.matchAll(/^\s*- \*\*([^*\n]+)\*\*/gm)) for (const n of (m[1] as string).matchAll(/`([^`]+)`/g)) names.push(n[1] as string);
  return names;
}

/** The problems with the area logs: each part led in its own area's log and in no other, each log's versions rising from 1.0.0. */
export function areaLogProblems(m: PartsManifest, logs: Readonly<Record<string, string>>): string[] {
  const problems: string[] = [];
  for (const area of m.areas) {
    const log = logs[area];
    if (log === undefined) {
      problems.push(`${area} has no CHANGELOG.${area}.md`);
      continue;
    }
    const versions = versionsOf(log);
    problems.push(...versionProblems(versions).map((p) => `${area}: ${p}`));
    if (versions.at(-1) !== "1.0.0") problems.push(`${area}: the log does not start at 1.0.0`);
    const led = new Set(ledBy(log));
    const own = m.parts.filter((p) => p.area === area).map((p) => p.name);
    for (const n of own) if (!led.has(n)) problems.push(`${n} is in ${area} and its log never leads an entry with it`);
    for (const n of led) {
      const part = m.parts.find((p) => p.name === n);
      if (part && part.area !== area) problems.push(`${n} is led in the ${area} log but belongs to ${part.area}`);
    }
  }
  return problems;
}

/** The README's table of areas: a row `| `area` | `CHANGELOG.<area>.md` | count | version |`, as `area -> [count, version]`. */
export function readmeAreas(readme: string): Record<string, [number, string]> {
  const out: Record<string, [number, string]> = {};
  for (const m of readme.matchAll(/^\| `([\w-]+)` \| `CHANGELOG\.[\w-]+\.md` \| (\d+) \| (\S+) \|$/gm)) out[m[1] as string] = [Number(m[2]), m[3] as string];
  return out;
}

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

  const manifest = JSON.parse(readFileSync(join(LIBRARY, "parts.json"), "utf8")) as PartsManifest;
  const files = { component: partsOf("components"), pattern: partsOf("patterns") };
  const logs = Object.fromEntries(manifest.areas.map((a) => [a, readFileSync(join(LIBRARY, `CHANGELOG.${a}.md`), "utf8")]));

  it("LV4: every contract file is in parts.json exactly once, under a valid area, and parts.json names no part without one", () => {
    expect(manifestProblems(manifest, files)).toEqual([]);
  });

  it("LV5: each part is led in its own area's log and no other; each area's versions only rise from 1.0.0; the README's table says the same", () => {
    expect(areaLogProblems(manifest, logs)).toEqual([]);
    const table = readmeAreas(readFileSync(join(LIBRARY, "README.md"), "utf8"));
    const said = Object.fromEntries(
      manifest.areas.map((a) => [a, [manifest.parts.filter((p) => p.area === a).length, versionsOf(logs[a] as string)[0]]]),
    );
    expect(table).toEqual(said);
  });

  it("LV6: the rules find a part in no area, a part led in the wrong area's log, a stale entry and a log that falls", () => {
    const f = { component: ["button", "tag"], pattern: ["listTable"] };
    const m: PartsManifest = {
      areas: ["admin", "shared"],
      parts: [
        { name: "button", kind: "component", area: "shared" },
        { name: "tag", kind: "component", area: "admin" },
        { name: "listTable", kind: "pattern", area: "shared" },
      ],
    };
    expect(manifestProblems(m, f)).toEqual([]);
    expect(manifestProblems({ ...m, parts: m.parts.slice(0, 2) }, f)).toEqual(["listTable has a contract file and is in no area in parts.json"]);
    expect(manifestProblems({ ...m, parts: [...m.parts, { name: "gone", kind: "component", area: "shared" }] }, f)).toEqual([
      "gone is in parts.json with no contract file (stale)",
    ]);
    expect(manifestProblems({ ...m, parts: [...m.parts, { name: "tag", kind: "component", area: "admin" }] }, f)).toEqual(["tag is in parts.json twice"]);
    expect(manifestProblems({ ...m, parts: [{ name: "button", kind: "component", area: "reports" }, ...m.parts.slice(1)] }, f)).toEqual([
      'button has no valid area ("reports")',
    ]);
    expect(manifestProblems({ ...m, parts: [{ name: "button", kind: "pattern", area: "shared" }, ...m.parts.slice(1)] }, f)).toEqual([
      "button is a component, not a pattern",
    ]);
    const ok = { admin: "## 1.0.0\n\n- **`tag`** held.\n", shared: "## 1.1.0\n\n## 1.0.0\n\n  - **`button` and `listTable`**\n" };
    expect(areaLogProblems(m, ok)).toEqual([]);
    expect(areaLogProblems(m, { ...ok, admin: "## 1.0.0\n\n- **`tag` and `button`**\n" })).toEqual(["button is led in the admin log but belongs to shared"]);
    expect(areaLogProblems(m, { ...ok, admin: "## 1.0.0\n\n- the tag\n" })).toEqual(["tag is in admin and its log never leads an entry with it"]);
    expect(areaLogProblems(m, { ...ok, shared: "## 1.0.0\n\n## 1.1.0\n\n- **`button` and `listTable`**\n" })).toEqual([
      "shared: 1.0.0 is not above 1.1.0",
      "shared: the log does not start at 1.0.0",
    ]);
    expect(areaLogProblems(m, { admin: ok.admin })).toEqual(["shared has no CHANGELOG.shared.md"]);
    expect(ledBy("- **`a` and `b`** x `c`\n  - **`d`**\n- plain `e`\n")).toEqual(["a", "b", "d"]);
    expect(readmeAreas("| `admin` | `CHANGELOG.admin.md` | 1 | 1.0.0 |\n")).toEqual({ admin: [1, "1.0.0"] });
  });
});
