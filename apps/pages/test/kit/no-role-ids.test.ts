/**
 * No page chooses by a role's name (adviser hand-off 057, RR-1 F4; the owner's D-228: "Guard each action with a right, never with a role
 * name"; "no role name in page code"). A page module that names a built-in role's id, as a string or as a key, is choosing by the role,
 * and a custom role holding the same rights would be offered something else (the Welcome page did, choosing its steps by role id). What a
 * page offers is the rights' (`server/mayDo.ts`).
 *
 * What is read: every `.ts` file under `server/`, by TypeScript's own parser (comments and words inside sentences are not names): each
 * string literal and each property name that is exactly a built-in role's id (`packages/schemas/rights.py`'s `ROLE_RIGHTS`).
 *
 * Left out, with its reason:
 *  - The few files below whose "analyst" is not the role: an alert's kind (`analyst`, raised by an analyst), and the explainer page's id.
 *    Each is held at its count, so a role id added to one of them fails all the same.
 *
 * Admin's modules are read too since hand-off 060: Admin › Cases offers an Author by the right that makes one (`work_cases`), and the dataset
 * access page takes its role names from the shared role table, so no Admin module names a role id either.
 *
 * Which test fails if it is broken (rule 12): a page module choosing by a role id (a list of role ids, `roles.includes("analyst")`, a
 * table keyed by role) -> NR1; the scan itself finding nothing it should -> NR2 (the planted shapes, each as page code writes it).
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";
import { describe, expect, it } from "vitest";

const PAGES_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SERVER = join(PAGES_DIR, "server");

/** The built-in roles' ids, as the identity provider names them (`ROLE_RIGHTS`). */
export const ROLE_IDS: ReadonlySet<string> = new Set(["analyst", "data_engineer", "osprey-admin", "reports_viewer", "rule_author"]);

/** Files whose role-id-shaped names are not a role, each at its count. */
const NOT_A_ROLE: Readonly<Record<string, number>> = {
  // The alert kind `analyst` (raised by an analyst), its filter and its rule prefix.
  "server/views/alertQueueWords.ts": 5,
  "server/views/alertWords.ts": 1,
  "server/views/alertMonitoringWords.ts": 1,
  // The explainer page for analysts (`/how-this-works#analyst`).
  "server/views/explainerWords.ts": 2,
};

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(path));
    else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) out.push(path);
  }
  return out.sort();
}

/** Each role id a source names, as a string literal or a property's name, with its line. */
export function roleIdsIn(text: string, name = "page.ts"): { id: string; line: number }[] {
  const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
  const found: { id: string; line: number }[] = [];
  const note = (node: ts.Node, id: string): void => void found.push({ id, line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1 });
  const visit = (node: ts.Node): void => {
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && ROLE_IDS.has(node.text)) note(node, node.text);
    else if ((ts.isPropertyAssignment(node) || ts.isPropertySignature(node) || ts.isShorthandPropertyAssignment(node)) && ts.isIdentifier(node.name) && ROLE_IDS.has(node.name.text)) note(node, node.name.text);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

describe("no page module chooses by a role's name (RR1-F4, D-228)", () => {
  it("NR1: no page module outside Admin names a built-in role's id, but where the name is not the role, at its count", () => {
    const problems: string[] = [];
    for (const path of sourceFiles(SERVER)) {
      const rel = relative(PAGES_DIR, path).split("\\").join("/");
      const hits = roleIdsIn(readFileSync(path, "utf8"), rel);
      const allowed = NOT_A_ROLE[rel] ?? 0;
      if (hits.length !== allowed) problems.push(`${rel}: ${hits.length} role id(s) named (allowed ${allowed}): ${hits.map((h) => `${h.id} at line ${h.line}`).join(", ")}`);
    }
    expect(problems).toEqual([]);
  });

  it("NR2: the scan finds each shape a page would choose by a role in, and nothing in a comment or a sentence", () => {
    expect(roleIdsIn('const known = START_STEPS.find((s) => roles.includes(s.role)); const START_STEPS = [{ role: "analyst" }];').map((h) => h.id)).toEqual(["analyst"]);
    expect(roleIdsIn('export const ORDER = ["analyst", "data_engineer", "reports_viewer", "osprey-admin"] as const;')).toHaveLength(4);
    expect(roleIdsIn('if (me.roles.includes("rule_author")) offer();').map((h) => h.id)).toEqual(["rule_author"]);
    expect(roleIdsIn("const BY_ROLE = { analyst: 1, \"osprey-admin\": 2 };").map((h) => h.id)).toEqual(["analyst", "osprey-admin"]);
    expect(roleIdsIn("// an analyst's own\nconst words = \"Every analyst in the unit\"; /* analyst: */")).toEqual([]);
  });
});
