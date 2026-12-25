// RR-1 F5 (hand-off 024; D-227): the administration guide's "Roles and rights" section is generated from the built-in roles table,
// never written by hand. It names each right (as Admin › Roles does), what it lets a person do, the capabilities a role holds it
// with, and the built-in roles that hold it.
//
// What a mistake would do, and the test that catches it (rule 12):
//  - the guide's section drifting from the table (a right moved to another role, a capability changed) -> "the guide holds the section the table makes";
//  - a right left out, or drawn twice, or under no group                                              -> "every right is drawn once, under its group, with its holders";
//  - a right no built-in role holds drawn as if one did                                               -> "a right no built-in role holds says so";
//  - a capability drawn in a word the screens do not use                                              -> "capabilities are said in plain words";
//  - the drift check unable to see a changed table                                                    -> "the check sees a holder removed from the table" (rule 15).
import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { groupsFor } from "./roleGroups";
import { BEGIN, BUILT_IN_TABLE, END, rolesRightsSection, sectionOf } from "./rolesRightsPage";
import type { RolesRightsTable } from "./rolesRightsPage";
import TABLE from "./roleTable.json" with { type: "json" };
import SPLIT from "./splitRights.json" with { type: "json" };
import { rightName, rightSays } from "../help/roles";

const GUIDE = new URL("../../../../docs/administration-guide.md", import.meta.url);

/** S1: a split whole the table no longer keeps (`investigate`), and how the guide says who holds it. */
const RETIRED = Object.keys(SPLIT.parts).filter((w) => !SPLIT.kept.includes(w));
const RETIRED_HELD = "nobody since 0.7.7: a person or custom role given it before holds its parts, listed above";

describe("the administration guide's Roles and rights section", () => {
  it("the guide holds the section the table makes", () => {
    // Rewrite the section with OSPREY_WRITE_ROLES_RIGHTS_PAGE=1 after the owner's change to the table.
    const guide = readFileSync(GUIDE, "utf8");
    if (process.env["OSPREY_WRITE_ROLES_RIGHTS_PAGE"]) {
      const from = guide.indexOf(BEGIN);
      const to = guide.indexOf(END);
      expect(from).toBeGreaterThan(-1);
      expect(to).toBeGreaterThan(from);
      writeFileSync(GUIDE, guide.slice(0, from) + rolesRightsSection() + guide.slice(to + END.length));
    }
    expect(sectionOf(readFileSync(GUIDE, "utf8"))).toBe(rolesRightsSection());
  });

  it("the section names the one exception, the super user's role (D-232)", () => {
    const section = rolesRightsSection();
    expect(section).toContain("#### One exception");
    expect(section).toContain("D-232");
    expect(section).toContain("osprey-admin");
    expect(section.match(/One exception/g)?.length).toBe(1);
  });

  it("every right is drawn once, under its group, with its holders", () => {
    const section = rolesRightsSection();
    const all = Object.keys(TABLE.rights);
    expect(all.length).toBeGreaterThan(50);
    for (const group of groupsFor(all)) expect(section).toContain(`#### ${group.label}\n`);
    for (const right of all) {
      const rows = section.split("\n").filter((line) => line.startsWith(`| ${rightName(right)} |`));
      expect(rows, right).toHaveLength(1);
      const cells = (rows[0] ?? "").split(" | ").map((c) => c.replace(/^\| /, "").replace(/ \|$/, ""));
      expect(cells[1]).toBe(rightSays(right));
      const holders = TABLE.roles.filter((r) => right in r.rights).map((r) => r.label);
      expect(cells[3], right).toBe(holders.length ? holders.join(", ") : RETIRED.includes(right) ? RETIRED_HELD : "no built-in role: give it singly or in a custom role");
    }
  });

  it("a right no built-in role holds says so", () => {
    const section = rolesRightsSection();
    const unheld = Object.keys(TABLE.rights).filter((r) => !TABLE.roles.some((role) => r in role.rights) && !RETIRED.includes(r));
    expect(unheld).toContain("watch_ask"); // held by no built-in role (ADR-112 Amendment 17)
    for (const right of unheld) {
      const row = section.split("\n").find((line) => line.startsWith(`| ${rightName(right)} |`)) ?? "";
      expect(row, right).toContain("no built-in role");
    }
  });

  it("S1 (0.7.7): investigate, retired, is said to be given to no one, its holders holding its parts", () => {
    expect(RETIRED).toEqual(["investigate"]);
    const row = rolesRightsSection().split("\n").find((line) => line.startsWith(`| ${rightName("investigate")} |`)) ?? "";
    expect(row).toContain(RETIRED_HELD);
    expect(row).not.toContain("give it singly");
  });

  it("capabilities are said in plain words", () => {
    const section = rolesRightsSection();
    const words = new Set(["read", "create", "change", "remove"]);
    for (const right of Object.keys(TABLE.rights)) {
      const row = section.split("\n").find((line) => line.startsWith(`| ${rightName(right)} |`)) ?? "";
      const caps = (row.split(" | ")[2] ?? "").split(", ").filter(Boolean);
      expect(caps.length, right).toBeGreaterThan(0);
      for (const cap of caps) expect(words.has(cap), `${right}: ${cap}`).toBe(true);
    }
    expect(section).not.toMatch(/\bupdate\b|\bdelete\b/);
  });

  it("the check sees a holder removed from the table", () => {
    const planted: RolesRightsTable = JSON.parse(JSON.stringify(BUILT_IN_TABLE));
    const analyst = planted.roles.find((r) => r.id === "analyst");
    delete analyst?.rights["work_graph"]; // S1: the analyst holds investigate's parts, not the whole
    expect(rolesRightsSection(planted)).not.toBe(rolesRightsSection());
    expect(sectionOf(`${BEGIN}\n${rolesRightsSection(planted)}\n${END}`)).not.toBe(rolesRightsSection());
  });
});
