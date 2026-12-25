/**
 * Admin › Cases › Private rules: the words and the strict read of `GET /v1/admin/private-rules` (0.7.7 W11; ADR-146 Amendment 10; the owner's
 * D-176; prototype_admin_077, `R.privrules` and `R.privask`). Nothing here is a call or a right. An administrator sees whose a private rule is
 * and the case it runs in, never its name or what it looks for (rule 7): the answer carries neither, and only seven fields are ever read:
 * the rule's id, its case's name, its owner's id and (where the route sends it) `owner_name`, its state, when it was paused and
 * (where sent) `paused_by_name`.
 */
import { CASES_SECTION_HREF } from "./adminCasesWords.js";
import { onDate } from "./onDate.js";

export const PRIVATE_RULES_HREF = `${CASES_SECTION_HREF}&private-rules=1`;
export const pausePrivateRuleHref = (id: string): string => `${PRIVATE_RULES_HREF}&rule=${encodeURIComponent(id)}&action=pause`;

export const firstName = (name: string): string => name.split(" ")[0] ?? name;

export const PRIVATE_RULES_WORDS = {
  title: "Private rules",
  link: "Private rules: see or pause",
  lede: "A private rule alerts only the person who made it. Pause one if it is causing a problem, such as slowing the service. You see whose it is and the case it runs in, never its name or what it looks for.",
  caption: "The private rules in the cases of your unit",
  columns: ["Rule's owner", "Case", "State", "Action"],
  noRules: "No private rules in the cases of your unit.",
  running: "Running",
  paused: "Paused",
  pausedOn: (date: string): string => `Paused on ${date}`,
  pausedBy: (name: string): string => `by ${name}`,
  pause: "Pause",
  resume: "Resume",
  of: (owner: string, caseName: string): string => `${owner}'s rule in ${caseName}`,
  askTitle: (owner: string, caseName: string): string => `Pause ${owner}'s private rule in ${caseName}?`,
  askSaid: (owner: string): string => `It stops raising alerts now. ${firstName(owner)} is told in Needs you, and can resume it. So can you. The audit log records it.`,
  askButton: "Pause the rule",
  cancel: "Cancel",
  didPause: (owner: string, caseName: string): string => `${owner}'s rule in ${caseName} is paused. ${firstName(owner)} is told in Needs you.`,
  didResume: (owner: string, caseName: string): string => `${owner}'s rule in ${caseName} is running again. ${firstName(owner)} is told in Needs you.`,
  already: "That rule is already as you asked. Nothing has changed.",
  unreadable: "The private rules could not be read just now. Nothing is shown, and nothing has changed. Try again in a few minutes.",
  notDone: "The rule could not be paused or resumed just now. Nothing has changed. Try again in a few minutes.",
  toCases: "Back to Cases",
  problem: "There is a problem",
  errorPrefix: "Error:",
} as const;

export interface PrivateRuleRow {
  id: string;
  caseName: string;
  ownerId: string;
  ownerName: string | null;
  paused: boolean;
  pausedOn: string | null;
  /** 0.7.7 (seat 5 004): who paused it, by name, as the route says it; null when it does not. */
  pausedByName: string | null;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";

/** One rule, strictly (`PrivateRuleToPause`): nothing but these fields is read, so nothing else the answer carried can reach a page. */
export function privateRuleOf(row: unknown): PrivateRuleRow | undefined {
  if (!isObject(row) || !isText(row["rule_id"]) || !isText(row["case_name"]) || !isText(row["owner_id"])) return undefined;
  const status = row["status"];
  if (status !== "active" && status !== "paused") return undefined;
  const at = row["paused_at"];
  const date = isText(at) ? onDate(at) : null;
  // A paused rule whose pause time the route does not give (the schema allows none) is still Paused, drawn without a date.
  return { id: row["rule_id"], caseName: row["case_name"], ownerId: row["owner_id"], ownerName: isText(row["owner_name"]) && row["owner_name"] !== "" ? row["owner_name"] : null, paused: status === "paused", pausedOn: status === "paused" ? date : null, pausedByName: status === "paused" && isText(row["paused_by_name"]) && row["paused_by_name"] !== "" ? row["paused_by_name"] : null };
}

/** `GET /v1/admin/private-rules`, in the order sent; `undefined` when it is not the route's answer. */
export function privateRulesOf(body: unknown): PrivateRuleRow[] | undefined {
  const rules = isObject(body) ? body["rules"] : undefined;
  if (!Array.isArray(rules)) return undefined;
  const out: PrivateRuleRow[] = [];
  for (const r of rules as unknown[]) {
    const one = privateRuleOf(r);
    if (one === undefined) return undefined;
    out.push(one);
  }
  return out;
}
