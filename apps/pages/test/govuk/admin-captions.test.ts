/**
 * uxf 013 (batch 1; the runner's page observations on p71, p74, p75 and p72): an Admin page said a heading twice in a row, because the table under
 * an `<h2>` carried the same words as its visible caption ("Base maps", "On this service", "Datasets"). Where a heading over the table already says
 * it, the caption is said to a screen reader alone (`captionHidden`, the pack's table, cowork 019 p24).
 *
 *   an `<h2>` with the words X, then a table whose caption is X and is drawn          -> AC1 (red on a planted template; red on today's Admin pages)
 *   the page's own heading (the frame's `<h1>`) said again by the table's caption       -> AC2 (Datasets)
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const ADMIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "views", "admin");

/** The tables of a template whose drawn caption repeats the `<h2>` just above them: [the words, the line]. */
export function repeatedCaptions(source: string): string[] {
  const found: string[] = [];
  const text = source.split("\n");
  for (let i = 0; i < text.length; i++) {
    const heading = /<h2>\{\{\s*([\w.]+)\s*\}\}<\/h2>/.exec(text[i] ?? "");
    if (heading === null) continue;
    // The table is on this line or within the next four (the pages put a table under its heading, sometimes through a call block).
    for (let j = i; j <= Math.min(i + 4, text.length - 1); j++) {
      const line = text[j] ?? "";
      const table = new RegExp(`table\\(\\{\\s*caption:\\s*${heading[1]!.replace(/\./g, "\\.")}\\s*[,}]([^)]*)`).exec(line);
      if (table !== null && !/captionHidden:\s*true/.test(line)) found.push(`${heading[1]!} (line ${j + 1})`);
    }
  }
  return found;
}

describe("an Admin table under a heading of the same words says its caption to a screen reader alone (uxf 013)", () => {
  it("AC1: no Admin template draws a caption that repeats the heading above its table", () => {
    const offenders: Record<string, string[]> = {};
    for (const name of readdirSync(ADMIN).filter((n) => n.endsWith(".njk"))) {
      const found = repeatedCaptions(readFileSync(join(ADMIN, name), "utf8"));
      if (found.length > 0) offenders[name] = found;
    }
    expect(offenders).toEqual({});
  });

  it("AC1: the scan is red on a planted template, and quiet on one that hides the caption or says something else", () => {
    const planted = '<h2>{{ words.baseMaps }}</h2>\n{% call(head) heads(words.c) %}{{ table({ caption: words.baseMaps, head: head, rows: rows }) }}{% endcall %}';
    expect(repeatedCaptions(planted)).toEqual(["words.baseMaps (line 2)"]);
    expect(repeatedCaptions(planted.replace("caption: words.baseMaps,", "caption: words.baseMaps, captionHidden: true,"))).toEqual([]);
    expect(repeatedCaptions(planted.replace("caption: words.baseMaps", "caption: words.other"))).toEqual([]);
  });

  it("AC2: Admin > Datasets's table does not say 'Datasets' again under the frame's heading", () => {
    const source = readFileSync(join(ADMIN, "datasets.njk"), "utf8");
    // 071: the table's keys in any order (it is `framed: true` first, inside listTableFrame: D-239).
    expect(/table\(\{[^)]*\bcaption:\s*words\.caption,[^)]*captionHidden:\s*true/.test(source)).toBe(true);
  });
});
