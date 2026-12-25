// The role-offer rule of Admin › People, kept once for both front ends (ADR-152 decision 6; ADR-145 Amendment 5; slice AD3d moved it,
// byte for byte but for the context's name (and, slice AD3e1, the Super user preset), out of the React `admin/sections/People.tsx`, which imports it back): the built-in roles a
// form offers, the administration rights only their holder may give, the rights a set of roles confers, the rights a change would newly
// give that the giver does not hold, and the words that say so. An offer only: the Conduit's `_may_give` refuses all the same (rule 3).
import { rightName } from "../help/roles";
// The built-in roles table (RR-1 F2; D-227): written from `schemas.rights.ROLE_TABLE` by `test_role_table.py`, never by hand.
import TABLE from "./roleTable.json" with { type: "json" };

/** The built-in roles, by the name the identity provider gives them: ADR-112's four and Amendment 5's
 * Rule author. Read from the table, never kept here. */
export const ROLES: { id: string; label: string }[] = TABLE.roles.map((r) => ({ id: r.id, label: r.label }));

/** The Super user preset (ADR-145 Amendment 5 point 2): three roles given together, never one. */
export const SUPER_USER: string[] = [...TABLE.super_user];

/** The rights only their holder may give (`schemas.rights.ADMINISTRATION_RIGHTS`, ADR-145 Amendment 5), from the
 * table (`test_role_table.py` holds it to the Conduit's list). Every other right is given freely. */
export const ADMINISTRATION_RIGHTS: readonly string[] = TABLE.administration_rights;
const ADMINISTRATION = new Set<string>(ADMINISTRATION_RIGHTS);

/** The pairs no role may hold both of (`schemas.rights.FORBIDDEN_PAIRS`, ADR-145 decision 7), from the table: the first proposes, the
 * second approves. Only the Super user preset, three roles given together, holds both halves of one. */
export const FORBIDDEN_PAIRS: readonly (readonly [string, string])[] = TABLE.forbidden_pairs.map(([a, b]) => [a as string, b as string] as const);

/** What the rule reads: the built-in roles' rights and the custom roles' (`GET /v1/admin/roles`), and the giver's own rights
 * (`GET /v1/me/rights`), `null` or absent while unknown. The React screen's context carries more, and is this shape too. */
export interface RoleOfferContext {
  custom: readonly { id: string; rights: readonly string[] }[];
  builtIn: Record<string, readonly string[]>;
  giver?: ReadonlySet<string> | null;
}

/** The rights a set of roles confers, as the Conduit reads them (`rights_for`): a built-in role's, a single grant's
 * (`right:<name>`), and a custom role's current ones. */
export function rightsOf(roles: Iterable<string>, ctx: RoleOfferContext): Set<string> {
  const rights = new Set<string>();
  for (const role of roles) {
    for (const r of ctx.builtIn[role] ?? []) rights.add(r);
    if (role.startsWith("right:")) rights.add(role.slice("right:".length));
    const custom = ctx.custom.find((c) => `role:${c.id}` === role);
    for (const r of custom?.rights ?? []) rights.add(r);
  }
  return rights;
}

/** Route A2, the Conduit's own giver rule (`_may_give`, ADR-145 Amendment 5): the administration rights that
 * setting a person's roles to `roles` would newly give, over what their roles `held` give now, which the giver does
 * not hold. The Conduit refuses such a change, so the Glass does not offer it. Nothing is withheld while the giver's
 * rights or the roles' catalogue are not yet read: the Conduit refuses what it must. */
export function withheldRights(roles: Iterable<string>, held: Iterable<string>, ctx: RoleOfferContext): string[] {
  const giver = ctx.giver;
  if (!giver) return [];
  const before = rightsOf(held, ctx);
  return [...rightsOf(roles, ctx)].filter((r) => ADMINISTRATION.has(r) && !before.has(r) && !giver.has(r)).sort();
}

const listed = (words: string[]) =>
  words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

/** Why a role is not offered, said on its own box, naming roles and rights, never people (Admin's words, ADR-145
 * Amendment 4 decision 12): "You cannot give Admin here: it would give Administer system and Read audit, which you
 * do not hold." */
export function withheldWords(label: string, rights: string[]): string {
  return `You cannot give ${label} here: it would give ${listed(rights.map(rightName))}, which you do not hold.`;
}

/** The one visible line saying the rule, when any role is not offered; each box not offered also says its own why. */
export const WITHHELD_ID = "people-withheld-roles";
export const WITHHELD_RULE =
  "A role that would give an administration right you do not hold is not offered: only someone who holds the right " +
  "can give it. Each such box says which.";
