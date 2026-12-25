/**
 * The library's `matchExplain` pattern (UX foundations 1.7.0; 0.7.6 item S.8, owner decision D-112: "matchExplain (probable-match "why" view,
 * read from P.B provenance)"; seat 1: "P.B provenance only, with no record values"). It draws P.B's `MatchProvenance`
 * (`packages/schemas/matching_rules.py`, generated as `packages/schemas/generated/MatchProvenance.ts`; ADR-021 Amendment 1, point 5): where the
 * link was made, how (the score, each compared field: agreed exactly, partly, not, or with no value, and its weight) and with what (the library,
 * the weights, the rules), with the case's strictness beside the score. After the frozen v8 prototype's "Why we think so" (`graph.html` ~630),
 * less its two columns of the records' values, which this part never draws.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the contract's `match` not P.B's shape (a key P.B does not have, a field key `MatchedField` does not have)                 -> ME1
 *  - the drawing reading anything of the call but P.B's named keys, the strictness and its own words (a value field, a loop
 *    over a field's or the link's own keys)                                                                                   -> ME2
 *  - a record's value drawn: names, dates of birth, numbers or addresses, given in the shapes a caller could pass them (beside
 *    a field, on the link, at the top of the call)                                                                            -> ME3
 *  - the words not said: how sure and the strictness, each comparison and its weight, where, with what                         -> ME4
 *  - a link an analyst made, or one made before fields were recorded, drawn as if scored, or silently                          -> ME5
 *  - the view not accessible; a weight said by colour alone                                                                   -> ME6
 *  - any movement                                                                                                              -> ME7
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { textOf } from "../support/studioWorld.js";
import { accessibilityProblems } from "./accessible.js";
import { drawn } from "./atomDom.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const CORE = join(HERE, "..", "..", "..", "..");
const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "matchExplain.json"), "utf8")) as { params: Record<string, unknown> }).params;
const DRAWING = join(CORE, "packages", "themes", "govuk", "ui", "matchExplain.njk");
const CSS = readFileSync(join(CORE, "packages", "themes", "govuk", "plain.css"), "utf8");

/** The property names of one interface of P.B's generated TypeScript (`packages/schemas/generated/MatchProvenance.ts`). */
function keysOf(name: string): string[] {
  const text = readFileSync(join(CORE, "packages", "schemas", "generated", "MatchProvenance.ts"), "utf8");
  const body = new RegExp(`export interface ${name} \\{([\\s\\S]*?)\\n\\}`).exec(text)?.[1] ?? "";
  return [...body.matchAll(/^\s+(\w+)\??:/gm)].map((m) => m[1] as string);
}
const PROVENANCE = keysOf("MatchProvenance");
const FIELD = keysOf("MatchedField");
const TOP = ["id", "headingLevel", "strictness", "match"];

/** What the drawing reads of the call: `p.<key>`, `m.<key>` (the link's provenance) and `f.<key>` (a compared field), and any loop over keys. */
export function readsOf(drawing: string): { p: string[]; m: string[]; f: string[]; loops: string[] } {
  const code = drawing.replace(/\{#[\s\S]*?#\}/g, "");
  const names = (v: string): string[] => [...new Set([...code.matchAll(new RegExp(`\\b${v}(?:\\.(\\w+)|\\[["'](\\w+)["']\\])`, "g"))].map((x) => (x[1] ?? x[2]) as string))].sort();
  return { p: names("p"), m: names("m"), f: names("f"), loops: [...code.matchAll(/\{%-?\s*for\s+\w+\s*,\s*\w+\s+in[^%]*%\}/g)].map((x) => x[0]) };
}

/** The problems with a drawing's reads: a key outside P.B's shape, its strictness and its words, or a loop over an object's keys. */
export function readProblems(r: ReturnType<typeof readsOf>): string[] {
  return [
    ...r.p.filter((k) => !TOP.includes(k)).map((k) => `p.${k} is not the contract's`),
    ...r.m.filter((k) => !PROVENANCE.includes(k)).map((k) => `m.${k} is not P.B's MatchProvenance`),
    ...r.f.filter((k) => !FIELD.includes(k)).map((k) => `f.${k} is not P.B's MatchedField`),
    ...r.loops.map((l) => `a loop over keys: ${l}`),
  ];
}

/** Record values, in the shapes a caller could pass them beside P.B's provenance (P.B's models allow other keys: `[k: string]: unknown`). */
const VALUES = ["Vance, Ryan", "R Vance", "14/03/1991", "1991-03-14", "07700 900418", "HMP Fenwick Moor", "14 Byker Street, NE6 1AA", "A1234BC"];
function withValues(params: Record<string, unknown>): Record<string, unknown> {
  const match = params["match"] as Record<string, unknown>;
  const fields = (match["fields"] as Record<string, unknown>[]).map((f, i) => ({
    ...f,
    left: VALUES[i % 4],
    right: VALUES[(i + 1) % 4],
    value: VALUES[4],
    values: [VALUES[5], VALUES[6]],
  }));
  return {
    ...params,
    records: [{ name: VALUES[0], date_of_birth: VALUES[2] }, { name: VALUES[1], phone: VALUES[4] }],
    left: { name: VALUES[0] },
    match: { ...match, fields, left: { name: VALUES[0], date_of_birth: VALUES[2], prison_number: VALUES[7] }, right: { name: VALUES[1], address: VALUES[6] }, names: [VALUES[0], VALUES[1]] },
  };
}

const draw = (params: Record<string, unknown> = SAMPLE): string => drawn("matchExplain", params);
const docOf = (html: string): Document => new JSDOM(`<!DOCTYPE html><html lang="en"><head><title>Sample</title></head><body><main><h1>Sample</h1>${html}</main></body></html>`).window.document;

describe("matchExplain draws P.B's provenance, and only it", () => {
  it("ME1: the contract's `match` is P.B's MatchProvenance: no key P.B lacks, no field key MatchedField lacks", () => {
    expect(PROVENANCE).toEqual(["link_id", "where", "where_words", "score", "fields", "library", "weights", "trained_version", "rules", "words"]);
    expect(FIELD).toEqual(["name", "agreed", "weight"]);
    expect(Object.keys(SAMPLE).filter((k) => !TOP.includes(k))).toEqual([]);
    const match = SAMPLE["match"] as Record<string, unknown>;
    expect(Object.keys(match).filter((k) => !PROVENANCE.includes(k))).toEqual([]);
    for (const f of match["fields"] as Record<string, unknown>[]) expect(Object.keys(f).filter((k) => !FIELD.includes(k))).toEqual([]);
    expect((match["fields"] as { agreed: string }[]).map((f) => f.agreed).sort()).toEqual(["exactly", "exactly", "no value", "not", "partly"]);
  });

  it("ME2: the drawing reads nothing of the call but P.B's named keys, the strictness and its own words, and loops over no object's keys", () => {
    const r = readsOf(readFileSync(DRAWING, "utf8"));
    expect(readProblems(r)).toEqual([]);
    expect(r.m.length).toBeGreaterThan(4);
    expect(r.f).toEqual(["agreed", "name", "weight"]);
  });

  it("ME2b: the check finds a value read and a loop over keys (planted drawings)", () => {
    expect(readProblems(readsOf("{{ f.left }} {{ m.right.name }} {{ p.records }}"))).toEqual(["p.records is not the contract's", "m.right is not P.B's MatchProvenance", "f.left is not P.B's MatchedField"]);
    expect(readProblems(readsOf("{% for k, v in f %}{{ v }}{% endfor %}"))).toHaveLength(1);
    expect(readProblems(readsOf('{{ f["value"] }}'))).toEqual(["f.value is not P.B's MatchedField"]);
  });

  it("ME3: given record values beside the provenance (on each field, on the link, at the top), it draws none of them", () => {
    const html = draw(withValues(SAMPLE));
    const text = textOf(html);
    for (const v of VALUES) {
      expect(text, `a record value is drawn: ${v}`).not.toContain(v);
      expect(html, `a record value is in the markup: ${v}`).not.toContain(v.replace(/,/g, ""));
    }
    expect(html).toBe(draw(SAMPLE));
  });
});

describe("matchExplain's words", () => {
  it("ME4: how sure with the case's strictness, each comparison in words with its signed weight, where, and with what", () => {
    const doc = docOf(draw());
    const text = textOf(draw());
    expect(doc.querySelector("h2")?.textContent?.trim()).toBe("Why these records are probably the same person");
    expect(text).toContain("97% likely to be the same person. This case shows matches from 95% (Balanced).");
    expect(text).toContain("Below 80% nothing is shown. 80% to 95%: possible, found by search only. 95% and over: probable, drawn as a dashed link.");
    const rows = Array.from(doc.querySelectorAll("tbody tr")).map((tr) => Array.from(tr.querySelectorAll("th, td")).map((c) => c.textContent?.replace(/\s+/g, " ").trim()));
    expect(rows).toEqual([
      ["Address", "Different", "-1.2 down"],
      ["Date of birth", "Exactly the same", "+6.8 up"],
      ["Family name", "Exactly the same", "+4.1 up"],
      ["Given names", "Partly the same", "+1.5 up"],
      ["Phone", "Not in both records, so not compared", "Not recorded"],
    ]);
    expect(Array.from(doc.querySelectorAll("thead th")).map((c) => c.textContent?.trim())).toEqual(["Field", "What the comparison found", "Match weight"]);
    const dl = Array.from(doc.querySelectorAll(".govuk-summary-list__row")).map((r) => [r.querySelector("dt")?.textContent?.trim(), r.querySelector("dd")?.textContent?.trim()]);
    expect(dl).toEqual([
      ["Matched by", "Splink 3.9.9, the probable-match engine"],
      ["Weights", "Trained on this dataset, version 2"],
      ["Rules", "dataset sample-dataset's rules, version 4"],
    ]);
    const strict = textOf(draw({ ...SAMPLE, strictness: "strict", match: { ...(SAMPLE["match"] as object), score: 0.9997, weights: "default", trained_version: null } }));
    expect(strict).toContain("99% likely to be the same person. This case shows matches from 99% (Strict).");
    expect(strict).toContain("Default weights");
    const none = textOf(draw({ ...SAMPLE, strictness: undefined }));
    expect(none).not.toContain("This case shows matches from");
    expect(docOf(draw({ ...SAMPLE, headingLevel: 3 })).querySelector("h3")?.textContent?.trim()).toBe("Why these records are probably the same person");
  });

  it("ME5: an analyst's link says so, with no score; a link made before fields were recorded says it, never silently", () => {
    const analyst = textOf(draw({ ...SAMPLE, match: { link_id: "l-2", where: "analyst", where_words: "Linked by an analyst, with Resolve", score: null, fields: [], library: null, weights: null, trained_version: null, rules: null, words: "" } }));
    expect(analyst).toContain("Linked by an analyst, with Resolve");
    expect(analyst).toContain("No score: a person linked them.");
    expect(analyst).not.toContain("likely to be the same person");
    expect(analyst).not.toContain("With what");
    const old = textOf(draw({ ...SAMPLE, match: { ...(SAMPLE["match"] as object), fields: [] } }));
    expect(old).toContain("The fields it compared were not recorded when it was made.");
    expect(old).toContain("97% likely to be the same person.");
    // 019 (a′): a link made before its provenance was kept names the fields its vector holds; how each compared is said where its level
    // says it, "not recorded" otherwise, and no weight.
    const vector = { ...(SAMPLE["match"] as object), fields: [{ name: "family_name", agreed: "not recorded", weight: null }, { name: "date_of_birth", agreed: "not", weight: null }] };
    const fromVector = docOf(draw({ ...SAMPLE, match: vector }));
    const rows = Array.from(fromVector.querySelectorAll("tbody tr")).map((tr) => Array.from(tr.querySelectorAll("th, td")).map((c) => c.textContent?.replace(/\s+/g, " ").trim()));
    expect(rows).toEqual([["Family name", "Not recorded when it was made", "Not recorded"], ["Date of birth", "Different", "Not recorded"]]);
  });

  it("ME6: the view is accessible; each weight is said in words and sign, its bar hidden from a screen reader", async () => {
    const html = draw();
    const page = `<!DOCTYPE html><html lang="en"><head><title>Sample</title></head><body><main><h1>Sample</h1>${html}</main></body></html>`;
    expect((await accessibilityProblems(page)).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
    const doc = docOf(html);
    for (const bar of Array.from(doc.querySelectorAll(".app-match-explain__bar"))) expect(bar.getAttribute("aria-hidden")).toBe("true");
    expect(doc.querySelector("[style]")).toBeNull();
  });

  it("ME7: nothing of it moves", () => {
    const rules = [...CSS.matchAll(/([^{}]*app-match-explain[^{}]*)\{([^{}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(/\b(transition|animation)[a-z-]*\s*:/.test(r[2] ?? ""), r[0]).toBe(false);
  });
});
