/**
 * uxf 013, batch 3 (the runner's page observations on the start and account pages): template checks.
 *   p04  the empty "Nothing needs you just now." offered no way on to where work is (REQ-040)          -> SA1 (a `next` link on to Home)
 *   p07  the "set by an administrator" note was plain text, not the prototype's grey-barred callout     -> SA2 (an inset holds it and the ask line;
 *        since 0.7.6 v9's one sentence, adviser 045 item 3)
 * Red first: both fail on the views as they stood.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...parts: string[]): string => readFileSync(join(PAGES, ...parts), "utf8");

describe("Start and account pages, batch 3 (uxf 013)", () => {
  it("SA1: Needs you, when empty, leads on to Home through the empty-state part's next link", () => {
    const source = read("views", "needs-you.njk");
    expect(source).toMatch(/emptyState\(\{\s*text:\s*words\.nothing,\s*next:\s*\{\s*text:\s*words\.goHome,\s*href:\s*"\/"\s*\}\s*\}\)/);
  });

  it("SA2: Your account says who changes the details in an inset, the note and the ask line together (v9's one sentence and its link)", () => {
    const source = read("views", "account.njk");
    expect(source).toMatch(/\{% from "ui\/inset\.njk" import inset %\}/);
    expect(source).toMatch(/set askHtml %\}[\s\S]*words\.askAdministrator[\s\S]*words\.helpLink[\s\S]*\{% endset %\}\s*\{\{ inset\(\{ html: askHtml \}\) \}\}/);
    expect(source).not.toMatch(/^<p>\{\{ words\.askAdministrator \}\}<\/p>/m);
  });
});
