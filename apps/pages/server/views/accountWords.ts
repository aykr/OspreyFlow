/**
 * The account page's words and its strict reader of `GET /v1/me` (slice SI1; scenario SG). The page's own words are here; a built-in
 * role is said by the Help page's label (`ROLE_WORDS`, `packages/glass-shared/src/help/roles.ts`), never by its id, and a custom role
 * (`role:<id>`) as "A custom role" (question 2 (a): its name is behind `manage_people`, and no read is widened for it). The person's
 * id, their identity provider's subject, is read and never drawn (question 1 (a)).
 *
 * Since 0.7.6 the page is the frozen v9 prototype's (adviser hand-off 045 item 3; D-151), drawing only what the Conduit gives: the rows
 * in v9's order and words; v9's one sentence on asking an administrator; Signing in as v9 says it for an organisation's sign-in (a link to
 * the sign-in service's own account page, where one is set); Your work as v9's list. Not drawn, with no Conduit route behind them (a new
 * route or write needs the owner's word): v9's Sign-in name (`MeResponse` has none; the subject is never drawn), Password, Authenticator
 * app, Signed in on, Sign out everywhere else (a security action: never faked), the saved views (R146), the claimed alerts' count, and
 * Settings (alert email, Start page).
 */
import { ROLE_WORDS } from "@ospreyflow/glass-shared";

export const ACCOUNT_PATH = "/account";

export const ACCOUNT_WORDS = {
  title: "Your account",
  link: "Your account",
  name: "Name",
  clearance: "Clearance",
  unit: "Unit",
  codes: "Handling codes",
  noCodes: "None",
  roles: "Roles",
  noRoles: "None",
  customRole: "A custom role",
  otherRole: "A role this page does not name",
  unreadable: { title: "Your account's details could not be read", message: "Your account's details could not be read. Try again in a few minutes." },
  ended: { title: "Your session has ended", message: "Your session has ended, or your access could not be checked. Sign in again." },
  // REQ-043 (0.7.5 batch 5, slice B2), in v9's one sentence under the list: what an administrator changes, and how to ask, with the
  // deployment's own help with accounts (`welcome.account_help`) as its link when it names one (v9's "Who are the administrators?" needs a
  // read of who they are that a person may not make).
  askAdministrator: "To change your unit, clearance, codes or roles, ask an administrator.",
  /** v9's words for the link (065 item 1, p07); it leads to the deployment's own help with accounts (`welcome.account_help`). */
  helpLink: "Who are the administrators?",
  // v9's Signing in, as its note says it for an organisation's sign-in: "Signed in with your organisation's account", linked there.
  signingIn: "Signing in",
  signingInKey: "How you sign in",
  signingInValue: "With your organisation's account",
  signingInOpen: "Manage",
  signingInHidden: "how you sign in",
  // v9's Your work: the cases open to the person, from the list the cases page reads, and the alerts they have claimed (the queue filtered
  // to them, with no count: no read of their own claimed alerts that the page may ask for). The prototype's saved views went with R146.
  workHeading: "Your work",
  yourCases: "Your cases",
  yourCasesCount: (n: number): string => `(${n})`,
  yourCasesUnread: "(could not be counted just now)",
  claimedAlerts: "Alerts you have claimed",
  claimedHref: "/alert-queue?show=mine",
} as const;

/** `MeResponse` (`packages/schemas/rights.py`): every field of the model, each of its type, or `undefined`. */
export interface Me {
  id: string;
  clearance: string;
  org_unit: string;
  roles: string[];
  receivable_handling_codes: string[];
}

const isText = (value: unknown): value is string => typeof value === "string";
const isTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);

export function readMe(body: unknown): Me | undefined {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return undefined;
  const { id, clearance, org_unit, roles, receivable_handling_codes } = body as Record<string, unknown>;
  if (!isText(id) || !isText(clearance) || clearance === "" || !isText(org_unit) || !isTexts(roles) || !isTexts(receivable_handling_codes)) return undefined;
  return { id, clearance, org_unit, roles, receivable_handling_codes };
}

/** A role as the page says it: the Help page's label for a built-in role, "A custom role" for `role:<id>`, never an id. */
export function roleSaid(role: string): string {
  if (role.startsWith("role:")) return ACCOUNT_WORDS.customRole;
  return ROLE_WORDS[role]?.name ?? ACCOUNT_WORDS.otherRole;
}

export interface AccountView {
  rows: { key: string; value: string }[];
}

/** `unitShown`: what the page shows for a unit key (D-208, `unitNames.ts`); the key itself unless given. */
export function accountView(displayName: string, me: Me, unitShown: (key: string) => string = (key) => key, codeShown: (code: string) => string = (code) => code): AccountView {
  const roles = me.roles.map(roleSaid);
  return {
    rows: [
      // v9's order: Name, (Sign-in name: not sent by the Conduit, not drawn), Unit, Clearance, Handling codes, Roles.
      { key: ACCOUNT_WORDS.name, value: displayName },
      ...(me.org_unit === "" ? [] : [{ key: ACCOUNT_WORDS.unit, value: unitShown(me.org_unit) }]),
      { key: ACCOUNT_WORDS.clearance, value: me.clearance },
      { key: ACCOUNT_WORDS.codes, value: me.receivable_handling_codes.length === 0 ? ACCOUNT_WORDS.noCodes : me.receivable_handling_codes.map(codeShown).join(", ") },
      { key: ACCOUNT_WORDS.roles, value: roles.length === 0 ? ACCOUNT_WORDS.noRoles : roles.join(", ") },
    ],
  };
}

/** 082: each handling code's name in the deployment's scheme (`HandlingScheme.handling_codes`: code -> {label}); anything else, none. */
export function codeNamesOf(json: unknown): Map<string, string> {
  const codes = typeof json === "object" && json !== null ? (json as Record<string, unknown>)["handling_codes"] : undefined;
  if (typeof codes !== "object" || codes === null || Array.isArray(codes)) return new Map();
  const named: [string, string][] = [];
  for (const [code, value] of Object.entries(codes as Record<string, unknown>)) {
    const label = typeof value === "object" && value !== null ? (value as Record<string, unknown>)["label"] : undefined;
    if (typeof label === "string" && label.trim() !== "") named.push([code, label.trim()]);
  }
  return new Map(named);
}
