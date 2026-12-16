/**
 * Hand-off 027 (p55 Promotions at 320): a revert command in a Studio page is the command part (`ui/command.njk`), never a bare `<pre class="studio-command">`,
 * which does not wrap and widened the page. Which test fails if violated: SC1 (red on a planted template of the shape the pages had).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export function bareCommands(source: string): number {
  return (source.match(/<pre class="studio-command"/g) ?? []).length;
}

function njk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? njk(p) : p.endsWith(".njk") ? [p] : [];
  });
}

describe("a command in a Studio page is the command part", () => {
  it("SC1: no template draws a bare studio-command box; the check is red on a planted one", () => {
    expect(bareCommands('<pre class="studio-command"><code>{{ r.revert }}</code></pre>')).toBe(1);
    const files = [...njk(join(PAGES, "tree-govuk")), ...njk(join(PAGES, "views"))];
    expect(files.filter((f) => bareCommands(readFileSync(f, "utf8")) > 0).map((f) => f.replace(PAGES, ""))).toEqual([]);
  });
});
