// The administration guide's "Roles and rights" section (RR-1 F5; D-227), made from the built-in roles table and the words Admin › Roles and
// rights draws: each right, what it lets a person do, the capabilities a role holds it with, and the built-in roles that hold it. The guide
// (`docs/administration-guide.md`) holds the section between the two markers below; `rolesRightsPage.test.ts` holds it to this function,
// and rewrites it when run with OSPREY_WRITE_ROLES_RIGHTS_PAGE=1 after the owner's change to the table. It is never edited by hand.
import { rightName, rightSays } from "../help/roles";
import { groupsFor } from "./roleGroups";
import TABLE from "./roleTable.json" with { type: "json" };
import SPLIT from "./splitRights.json" with { type: "json" };

export const BEGIN = "<!-- roles-and-rights:begin (made from the built-in roles table by packages/glass-shared/src/admin/rolesRightsPage.ts; do not edit by hand) -->";
export const END = "<!-- roles-and-rights:end -->";

/** What `roleTable.json` holds: the roles, each with the rights it holds and the capabilities, and every right with its capabilities. */
export interface RolesRightsTable {
  roles: { id: string; label: string; rights: Record<string, string[]> }[];
  rights: Record<string, string[]>;
}

/** The capabilities in the words the screens use: the code's `update` is *change* and its `delete` is *remove*. */
const WORD: Record<string, string> = { read: "read", create: "create", update: "change", delete: "remove" };
const ORDER = ["read", "create", "update", "delete"];

/** The table as this page reads it: `roleTable.json`'s own shape (each role holds the rights it holds), said once. */
export const BUILT_IN_TABLE: RolesRightsTable = TABLE as unknown as RolesRightsTable;

const cell = (text: string): string => text.replace(/\|/g, "\\|");

const INTRO = [
  "### Roles and rights",
  "",
  "A role is only a bundle of rights. A right lets a person do one kind of thing, and a role holds each of its rights with the capabilities",
  "shown: **read** (look at it), **create** (add something new), **change** (alter what is there) and **remove** (take it away). Today each",
  "built-in role holds each of its rights with every capability that right has. The built-in roles cannot be edited: copy one in",
  "Admin › Roles and rights to make a custom role, and give the copy the rights it needs. A person can also be given one right on its own.",
  "",
  "A right is an action, never a licence to see: what a person then sees still comes from their units, their clearance and their handling",
  "codes (*How access works*, above).",
  "",
  "#### One exception",
  "",
  "One action still asks a role's name and not a right: **only someone who holds the `osprey-admin` role can give that role** (to a person or",
  "to a custom role), however many rights they hold one by one. The owner decided it for 0.7.6 (D-232) as the one documented exception to",
  "*guard actions by right, never by role name* (D-225), and 0.7.7 keeps it: the split of the broad rights did not make it a right of its own.",
];

/** The section, markers included, for `table` (the built-in roles table by default). */
export function rolesRightsSection(table: RolesRightsTable = BUILT_IN_TABLE): string {
  const lines: string[] = [BEGIN, "", ...INTRO, ""];
  for (const group of groupsFor(Object.keys(table.rights))) {
    lines.push(`#### ${group.label}`, "", "| Right | What it lets a person do | What they can do with it | Held by |", "| --- | --- | --- | --- |");
    for (const right of group.rights) {
      const caps = [...(table.rights[right] ?? [])].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map((c) => WORD[c] ?? c);
      const holders = table.roles.filter((role) => right in role.rights).map((role) => role.label);
      // S1 (0.7.7): a split whole no longer kept (`investigate`) is given to no one; whoever was given it holds its parts.
      const retired = right in SPLIT.parts && !SPLIT.kept.includes(right);
      const heldBy = holders.length > 0 ? holders.join(", ")
        : retired ? "nobody since 0.7.7: a person or custom role given it before holds its parts, listed above"
        : "no built-in role: give it singly or in a custom role";
      lines.push(`| ${cell(rightName(right))} | ${cell(rightSays(right))} | ${caps.join(", ")} | ${heldBy} |`);
    }
    lines.push("");
  }
  lines.push(END);
  return lines.join("\n");
}

/** The section as a guide holds it, markers included, or an empty string when the guide has no markers. */
export function sectionOf(guide: string): string {
  const from = guide.indexOf(BEGIN);
  const to = guide.indexOf(END);
  return from === -1 || to === -1 || to < from ? "" : guide.slice(from, to + END.length);
}
