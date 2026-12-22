/**
 * Adviser hand-off 060: four offers decided by right and level, never by role (the owner's D-225 and D-228: hidden, not disabled).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - Rules and alerts' "One kind of item" drawn to a Viewer, or to anyone without author_rules       -> F060-1 (here and in rules.test.ts)
 *  - Admin › Cases' Author candidates chosen by a role id, not by the right that makes an Author       -> F060-2
 *  - dataset access naming roles from a table of its own, not the shared role table                   -> F060-3
 *  - "Add items from a list" in the case menu drawn to a Viewer, or to anyone without investigate     -> F060-4 (here and in batch2/f060-graph-add.test.ts)
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { rightsOf } from "@ospreyflow/glass-shared";

import { caseTabsFor, caseTabsForRights } from "../../server/caseTabs.js";
import { treeFor } from "../../server/navSections.js";
import { candidatesOf } from "../../server/views/adminCasesWords.js";
import { DATASET_ACCESS_WORDS, readAccess, whoDoes } from "../../server/views/datasetAccessWords.js";
import { placeTree } from "../../server/views/rulesAndAlertsNav.js";
import { roleIdsIn } from "../kit/no-role-ids.test.js";

const SERVER = join(import.meta.dirname, "../../server");
const TABLE_FILE = join(import.meta.dirname, "../../../../packages/glass-shared/src/admin/roleTable.json");
const TABLE = JSON.parse(readFileSync(TABLE_FILE, "utf8")) as { roles: { id: string; label: string; rights: Record<string, unknown> }[] };

const SERVED = new Set(["/rules", "/watches", "/alert-queue", "/reports", "/reports/trends", "/reports/published", "/reports/data-feeds"]);
const leavesOf = (tree: ReturnType<typeof placeTree>): string[] => tree.groups.flatMap((g) => g.items.map((i) => i.text));

describe("F060-1: Rules and alerts' One kind of item follows the right and the level, as the page's own button does", () => {
  const tree = placeTree(SERVED, "c1", "rules-all");
  const rights = new Set(["read_alert_queue", "author_rules"]);
  it("drawn for the case's Author holding author_rules", () => {
    expect(leavesOf(treeFor(tree, rights, "author"))).toContain("One kind of item");
  });
  it("absent (not disabled) for a Viewer or Editor, a person without the right, or a level unread", () => {
    for (const [held, level] of [
      [rights, "viewer"],
      [rights, "editor"],
      [rights, undefined],
      [new Set(["read_alert_queue"]), "author"],
    ] as const) {
      const html = JSON.stringify(treeFor(tree, held, level));
      expect(html, [...held].join(",") + " " + String(level)).not.toContain("One kind of item");
      expect(html).not.toContain("new=1");
    }
  });
});

describe("F060-4: Add items from a list follows investigate and the Editor level, as the page itself does", () => {
  const SERVED_CASE = new Set(["/cases/graph", "/cases/graph/add", "/cases/explore", "/cases/history"]);
  const tabs = caseTabsFor("/cases/graph", "c1", SERVED_CASE);
  const listed = (t: ReturnType<typeof caseTabsFor>): string[] => t.more.map((l) => l.text);
  it("drawn for an Editor or Author holding investigate", () => {
    for (const level of ["editor", "author"] as const) expect(listed(caseTabsForRights(tabs, new Set(["investigate"]), level))).toContain("Add items from a list");
  });
  it("absent for a Viewer, a person without investigate, or a level unread", () => {
    expect(listed(caseTabsForRights(tabs, new Set(["investigate"]), "viewer"))).not.toContain("Add items from a list");
    expect(listed(caseTabsForRights(tabs, new Set(["investigate"]), undefined))).not.toContain("Add items from a list");
    expect(listed(caseTabsForRights(tabs, new Set(["read_reports"]), "author"))).not.toContain("Add items from a list");
    expect(listed(caseTabsForRights(tabs, null, "author"))).not.toContain("Add items from a list");
    // The rest of the menu is the rights' alone: a Viewer holding investigate still has Where to start.
    expect(listed(caseTabsForRights(tabs, new Set(["investigate"]), "viewer"))).toContain("Where to start");
  });
});

describe("F060-2: Admin › Cases offers an Author by the right that makes one (work_cases: the route's `_author_candidates`), never by a role", () => {
  const builtIn = Object.fromEntries(TABLE.roles.map((r) => [r.id, Object.keys(r.rights)]));
  const custom = [
    { id: "casework", rights: ["work_cases"] },
    { id: "reading", rights: ["read_reports"] },
  ];
  const rightsOfRoles = (roles: readonly string[]): ReadonlySet<string> => rightsOf(roles, { builtIn, custom });
  const person = (id: string, roles: string[], extra: object = {}) => ({ id, name: "Person " + id, enabled: true, org_unit: "unit-1", roles, ...extra });
  it("offers each enabled person of the unit whose roles give work_cases, whatever the role is called", () => {
    const body = [
      person("a", [TABLE.roles.find((r) => "work_cases" in r.rights)?.id as string]),
      person("b", ["role:casework"]),
      person("c", ["right:work_cases"]),
      person("d", ["role:reading"]),
      person("e", []),
      person("f", ["role:casework"], { enabled: false }),
      person("g", ["role:casework"], { org_unit: "unit-2" }),
    ];
    expect(candidatesOf(body, "unit-1", rightsOfRoles)?.map((c) => c.value)).toEqual(["a", "b", "c"]);
  });
  it("a built-in role without work_cases is not offered", () => {
    const without = TABLE.roles.filter((r) => !("work_cases" in r.rights));
    expect(without.length).toBeGreaterThan(0);
    for (const r of without) expect(candidatesOf([person("x", [r.id])], "unit-1", rightsOfRoles), r.id).toEqual([]);
  });
  it("the module names no role id", () => {
    expect(roleIdsIn(readFileSync(join(SERVER, "views/adminCasesWords.ts"), "utf8"), "adminCasesWords.ts")).toEqual([]);
  });
});

describe("F060-3: dataset access names the roles from the shared role table, with none of its own", () => {
  const access = readAccess({ unit: "u", roles: TABLE.roles.map((r) => ({ role: r.id, works: ["load", "cases", "reports"] })) });
  it("says each role by the table's label", () => {
    const said = whoDoes(access as NonNullable<typeof access>, "load");
    for (const r of TABLE.roles) expect(said).toContain(r.label);
  });
  it("a role the table does not know is said as the Conduit names it", () => {
    const one = readAccess({ unit: "u", roles: [{ role: "role:custom-x", works: ["load"] }] }) as NonNullable<ReturnType<typeof readAccess>>;
    expect(whoDoes(one, "load")).toBe("Every role:custom-x in the unit");
    expect(DATASET_ACCESS_WORDS.noRole).toBe("No built-in role");
  });
  it("the module holds no role-label table", () => {
    const source = readFileSync(join(SERVER, "views/datasetAccessWords.ts"), "utf8");
    expect(roleIdsIn(source, "datasetAccessWords.ts")).toEqual([]);
    for (const r of TABLE.roles) expect(source, r.label).not.toContain('"' + r.label + '"');
  });
});
