/**
 * 067 (the page faults of the picture run, words only): what Admin › System says of dataset owners is what the code does, and what Run now
 * and schedules says of where a schedule is set is true of that page.                                                           -> W67a, W67b
 */
import { describe, expect, it } from "vitest";

import { ADMIN_SYSTEM_WORDS } from "../../server/views/adminSystemWords.js";
import { DEPLOY_WORDS } from "../../server/views/publishWords.js";

describe("067: two sentences put right", () => {
  it("W67a: Dataset owners does not say teams do not exist; it says what each choice does", () => {
    const lede = ADMIN_SYSTEM_WORDS.ownersLede;
    expect(lede).not.toMatch(/Teams arrive|until then/);
    expect(lede).toContain("A team is a role made a team in Admin › Roles");
    expect(lede).toMatch(/people only to allow no team/);
    expect(lede).toMatch(/teams only .* one team and no people/);
  });
  it("W67b: a deployed pipeline's schedule is said to be set on this page, not in Runs; a folder watch on its source", () => {
    const said = DEPLOY_WORDS.committed;
    expect(said).not.toMatch(/in Runs/);
    expect(said).toContain("set its schedule, on this page");
    expect(said).toContain("a folder watch is set on its source");
  });
});
