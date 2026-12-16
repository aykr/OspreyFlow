/**
 * The design-system packs against the patterns' contract (UX foundations, stage 1). The contract is
 * `packages/ux_foundations/patterns/<name>.json`, one file per named pattern, the same shape as a component's: the parameters of a
 * sample call (`params`) and the words the pattern must show (`shows`). A pattern is built from components and used on several pages.
 * Every pack supplies `ui/<name>.njk` for every pattern, with a macro of the same name, the way it does for a component.
 *
 * Stage 1 has no patterns: the adviser sends the list and specs as uxf 002. The folder being empty is allowed; the checks below
 * are what make the first pattern added a live test, and P1e shows them red on planted violations (rule 15), in the shape the
 * real folders produce.
 *
 * Which test fails if the seam is broken (rule 12):
 *  - a pattern file that is not a valid contract (no params, no words)                                                -> P1a
 *  - a pack without a pattern the contract names, a pattern with no sample, or a name both component and pattern       -> P1b
 *  - a pattern that drops a parameter's words, or renders nothing                                                     -> P1c
 *  - a pattern whose markup is not accessible                                                                         -> P1d
 *  - the checks themselves passing on a planted violation                                                             -> P1e
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

import { PACKS, contractFolder, packFolder, packTemplateFolders, patternContractFolder } from "../../server/pack.js";
import { textOf } from "../support/studioWorld.js";
import { accessibilityProblems } from "./accessible.js";

interface Sample {
  params: Record<string, unknown>;
  shows: string[];
}

const jsonNames = (folder: string): string[] =>
  readdirSync(folder)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -".json".length))
    .sort();

/** Problems with one contract file's text: not JSON, no `params` object, or no words in `shows`. */
export function contractProblems(name: string, text: string): string[] {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return [`${name}: not valid JSON`];
  }
  const v = value as Partial<Sample> | null;
  const problems: string[] = [];
  if (v === null || typeof v !== "object" || v.params === null || typeof v.params !== "object" || Array.isArray(v.params)) {
    problems.push(`${name}: "params" is not an object`);
  }
  if (!Array.isArray(v?.shows) || v.shows.length === 0 || v.shows.some((w) => typeof w !== "string" || w.trim() === "")) {
    problems.push(`${name}: "shows" is not a non-empty list of words`);
  }
  return problems;
}

/** Problems between a pack's supplied files and the contract: a missing pattern, an uncovered one, a name that is also a component. */
export function seamProblems(patterns: string[], components: string[], supplied: string[]): string[] {
  const problems: string[] = [];
  for (const n of patterns) if (components.includes(n)) problems.push(`${n}: is a component already`);
  for (const n of patterns) if (!components.includes(n) && !supplied.includes(n)) problems.push(`${n}: the pack does not supply it`);
  for (const n of supplied) if (!components.includes(n) && !patterns.includes(n)) problems.push(`${n}: supplied with no sample`);
  return problems;
}

const PATTERNS = patternContractFolder();
const COMPONENTS = jsonNames(contractFolder());
const names = jsonNames(PATTERNS);
const sample = (name: string): Sample => JSON.parse(readFileSync(join(PATTERNS, `${name}.json`), "utf8")) as Sample;

/** Renders one pattern of a pack with its sample's parameters. */
export function renderPattern(pack: (typeof PACKS)[number], name: string, params: unknown): string {
  const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders(pack)), { autoescape: true });
  return env.renderString(`{% from "ui/${name}.njk" import ${name} %}{{ ${name}(p) }}`, { p: params });
}

const page = (body: string): string =>
  `<!DOCTYPE html><html lang="en"><head><title>Pattern</title></head><body><main><h1>Pattern</h1><form method="post" action="/x">${body}</form></main></body></html>`;

describe("the patterns' contract", () => {
  it("P1a: every pattern file is a valid contract", () => {
    const problems = names.flatMap((n) => contractProblems(n, readFileSync(join(PATTERNS, `${n}.json`), "utf8")));
    expect(problems).toEqual([]);
  });

  it("P1e: the checks are red on planted violations", () => {
    expect(contractProblems("x", "{")).toEqual(["x: not valid JSON"]);
    expect(contractProblems("x", JSON.stringify({ shows: ["a"] }))).toEqual(['x: "params" is not an object']);
    expect(contractProblems("x", JSON.stringify({ params: {}, shows: [] }))).toEqual(['x: "shows" is not a non-empty list of words']);
    expect(contractProblems("x", JSON.stringify({ params: {}, shows: ["a"] }))).toEqual([]);
    expect(seamProblems(["card"], ["button"], ["button"])).toEqual(["card: the pack does not supply it"]);
    expect(seamProblems([], ["button"], ["button", "card"])).toEqual(["card: supplied with no sample"]);
    expect(seamProblems(["button"], ["button"], ["button"])).toEqual(["button: is a component already"]);
    expect(seamProblems(["card"], ["button"], ["button", "card"])).toEqual([]);
  });
});

describe.each(PACKS)("the %s pack, patterns", (pack) => {
  it("P1b: supplies every pattern the contract names, and nothing without a sample", () => {
    const supplied = readdirSync(join(packFolder(pack), "ui"))
      .filter((f) => f.endsWith(".njk"))
      .map((f) => f.slice(0, -".njk".length))
      .sort();
    expect(existsSync(patternContractFolder())).toBe(true);
    expect(seamProblems(names, COMPONENTS, supplied)).toEqual([]);
  });

  it.each(names)("P1c: %s renders the sample's words", (name) => {
    const { params, shows } = sample(name);
    const text = textOf(renderPattern(pack, name, params));
    for (const words of shows) expect(text, `${name} drops "${words}"`).toContain(words);
  });

  it.each(names)("P1d: %s is accessible", async (name) => {
    const problems = await accessibilityProblems(page(renderPattern(pack, name, sample(name).params)));
    expect(problems.map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});
