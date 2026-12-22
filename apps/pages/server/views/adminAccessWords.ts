/**
 * Admin › Sign-in and access: the words and the view (sol2 019 and 020; the owner's go of 15 December 2026, for 0.7.5; dfl 023 and 024 build
 * the routes; the words are the refrozen prototype's, `OspreyFlow_prototype_0.7.5_frozen_2026-12-15.html`, Admin › Sign-in and access: where this file and
 * the brief differ, the prototype wins). The answer is `GET /v1/admin/access-sources`, read strictly: anything else is a read that failed, never
 * a half-drawn page. Plain words, British English.
 */
import { SERVICE } from "../serviceName.js";

export const ACCESS_SECTION_HREF = "/admin?section=sign-in-access";
export const ACCESS_AUDIT_HREF = "/admin?section=audit&kind=access_sources";

export const FIELD_NAMES = ["clearance", "org_unit", "handling_codes"] as const;
export type FieldName = (typeof FIELD_NAMES)[number];
export type Source = "entra_claim" | "entra_group" | "administrator" | "keycloak_attribute";
const SOURCES: readonly Source[] = ["entra_claim", "entra_group", "administrator", "keycloak_attribute"];

const OWN_VALUE = ", but an administrator needs a value of their own.";
const LOWER: Record<FieldName, string> = { clearance: "clearance", org_unit: "unit", handling_codes: "handling codes" };

export const ADMIN_ACCESS_WORDS = {
  title: "Sign-in and access",
  caption: "People and access",
  lede: "Where each person's clearance, unit and handling codes come from, and what someone with none gets.",
  valuesHeading: "Where each value comes from",
  signInWith: "People sign in with",
  providerEntra: "Microsoft Entra ID, the organisation's directory",
  providerOwn: `${SERVICE}'s own sign-in: a password and a code from an authenticator app`,
  setAtInstall: "Set at install",
  field: { clearance: "Clearance", org_unit: "Unit", handling_codes: "Handling codes" } satisfies Record<FieldName, string>,
  fieldLower: LOWER,
  fromClaim: (claim: string | null): string => (claim ? `From Microsoft Entra ID (claim "${claim}")` : "From Microsoft Entra ID (a claim)"),
  fromGroups: "From Microsoft Entra ID (groups)",
  setHere: `Set in ${SERVICE}, on each person's page`,
  changeSource: (name: FieldName): string => `where ${LOWER[name]} comes from`,
  ownNoteBefore: `With ${SERVICE}'s own sign-in, every value is set on each person's page in `,
  ownNoteLink: "People",
  ownNoteHref: "/admin?section=people",
  ownNoteAfter: ".",
  entraNote: `A value comes from one place only. From Entra ID, it can't be changed in ${SERVICE}. Set in ${SERVICE}, Entra ID's value for it is never read.`,
  defaultsHeading: "If someone has no clearance or no unit",
  noClearance: "No clearance",
  noUnit: "No unit",
  refusedAtSignIn: "Refused at sign-in",
  changeNoClearance: "what someone with no clearance gets",
  changeNoUnit: "what someone with no unit gets",
  defaultsBoth: (clearance: string): string => `They sign in with these. A person's own value always wins, and nothing marked above ${clearance} is shown to them.`,
  defaultsNot: "Someone with no clearance or no unit can't sign in until one is set, or both are given here.",
  elsewhereHeading: "Set elsewhere",
  elsewhere: [
    { label: "Each person's own values: ", link: "People", href: "/admin?section=people" },
    { label: "The list of units: ", link: "Organisation and units", href: "/admin?section=units" },
    { label: "What each role can do: ", link: "Roles", href: "/admin?section=roles" },
    { label: "The markings held here: ", link: "Grading scheme", href: "/admin?section=grading-scheme" },
  ],
  // The field's page.
  changeHeading: (name: FieldName): string => `Where ${LOWER[name]} comes from`,
  chooseOne: "Choose one. A value comes from one place only.",
  sourceLegend: "Where it comes from",
  optEntra: "From Microsoft Entra ID",
  optEntraHint: (claim: string | null, groups: boolean): string =>
    groups ? "Read from the groups at each sign-in. It can't be changed here." : `Read from the claim ${claim ? `"${claim}" ` : ""}at each sign-in. It can't be changed in ${SERVICE}.`,
  optHere: `Set in ${SERVICE}`,
  optHereHint: `Set on each person's page in People. Entra ID's value is never read.`,
  copyLabel: "Copy each person's current value from Entra ID",
  copyHint: `Only when changing to Set in ${SERVICE}. Without it, each person needs a value set, or gets what someone with none gets.`,
  groupsNote: "Values from Entra ID groups stay as set at install in 0.7.5.",
  continue: "Continue",
  cancel: "Cancel",
  // The defaults' page.
  defaultsLede: "People with no clearance or no unit, from either place, get these when they sign in. Choose None to refuse them.",
  clearanceLegend: "Clearance",
  clearanceHint: (highest: string): string => `No higher than the highest marking held here, ${highest}. Nothing marked above it is shown to them.`,
  unitLegend: "Unit",
  unitHint: "A unit from Organisation and units. Everyone given it sees its datasets and cases.",
  noneRefuse: "None: refuse sign-in",
  // The check.
  checkHeading: "Check the change",
  checkCaption: "People and access",
  checkTail: "It applies at each person's next sign-in. The change is audited.",
  save: "Save the change",
  goBack: "Go back",
  willBe: (name: FieldName, entra: boolean): string => `${LOWER[name][0]?.toUpperCase()}${LOWER[name].slice(1)} will be ${entra ? "read from Microsoft Entra ID" : `set in ${SERVICE}`}.`,
  willNeed: (n: number, name: FieldName, dflt: string | null): string =>
    `${n} ${n === 1 ? "person" : "people"} will need ${LOWER[name]} set in People. ${dflt === null ? "Until then they can't sign in." : `Until then they get ${dflt}${OWN_VALUE}`}`,
  copied: (n: number, none: number, dflt: string | null): string =>
    `Each person's current value is copied from Entra ID${n > 0 ? ` (${n} ${n === 1 ? "person" : "people"})` : ""}. ${none} ${none === 1 ? "person has" : "people have"} none, and ${dflt === null ? "can't sign in until one is set" : `will get ${dflt}`}${dflt === null ? "." : OWN_VALUE}`,
  keptNotRead: `Values set in ${SERVICE} are kept but no longer read. Changing back restores them.`,
  defaultsLine: (clearance: string | null, unit: string | null): string => `Someone with no clearance: ${clearance ?? "refused at sign-in"}. With no unit: ${unit ?? "refused at sign-in"}.`,
  defaultsPeople: (n: number, both: boolean): string => `${n} ${n === 1 ? "person has" : "people have"} no clearance or unit, and ${both ? "will sign in with these." : "can't sign in until one is set."}`,
  admins: (n: number): string => (n === 0 ? "No administrator could still sign in." : `${n} ${n === 1 ? "administrator" : "administrators"} can still sign in.`),
  /** The lock-out, in the page's words whatever the Conduit says (dfl 026: a default never counts towards an administrator). */
  lockedOut: "No administrator could sign in. Tick Copy each person's current value from Microsoft Entra ID, or set your own value in People first",
  problemTitle: "There is a problem",
  // Said.
  doneTitle: "Done",
  saved: "Saved. Changes apply at each person's next sign-in.",
  auditLink: "See this in the audit",
  backToAdmin: "Back to Admin",
  unreadable: "Sign-in and access could not be read just now. Nothing is shown. Try again in a few minutes.",
  notDone: "Sign-in and access could not be saved just now. Nothing was changed. Try again in a few minutes.",
  stale: "Someone else changed this while you were looking. Nothing was saved: the page shows what it is now.",
  badChoice: "Choose one of the answers.",
  sourceTag: { entra: "Directory", administrator: "Set here", default: "Default", none: "Not set" },
} as const;

export interface AccessView {
  version: number;
  provider: string;
  editable: boolean;
  lockedReason: string | null;
  fields: Record<FieldName, { source: Source; claim: string | null }>;
  defaultClearance: string | null;
  defaultUnit: string | null;
  levels: string[];
  /** The declared units; the default unit is sent and stored as a unit's name (020). */
  units: { id: string; name: string }[];
  /** D-208: what the page shows for a unit's name, its display name (`unitNames.ts`); the name itself unless given. */
  unitShown?: (unit: string) => string;
}

/** D-208: a unit as the page shows it; the name, where the view was given no names. */
const shownOf = (view: AccessView, unit: string): string => (view.unitShown ? view.unitShown(unit) : unit);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const orNull = (v: unknown): string | null | undefined => (v === null ? null : typeof v === "string" ? v : undefined);

/** The route's answer, read strictly; undefined for anything else. */
export function accessOf(body: unknown): AccessView | undefined {
  if (!isObject(body) || typeof body["version"] !== "number" || typeof body["provider"] !== "string" || typeof body["editable"] !== "boolean") return undefined;
  const locked = orNull(body["locked_reason"]);
  const dc = orNull(body["default_clearance"]);
  const du = orNull(body["default_unit"]);
  if (locked === undefined || dc === undefined || du === undefined) return undefined;
  const raw = body["fields"];
  if (!isObject(raw)) return undefined;
  const fields = {} as AccessView["fields"];
  for (const name of FIELD_NAMES) {
    const f = raw[name];
    if (!isObject(f) || !(SOURCES as readonly unknown[]).includes(f["source"])) return undefined;
    const claim = orNull(f["claim"]);
    if (claim === undefined) return undefined;
    fields[name] = { source: f["source"] as Source, claim };
  }
  if (!Array.isArray(body["levels"]) || !body["levels"].every((l) => typeof l === "string") || !Array.isArray(body["units"])) return undefined;
  const units: AccessView["units"] = [];
  for (const u of body["units"] as unknown[]) {
    if (typeof u === "string") units.push({ id: u, name: u });
    else if (isObject(u) && typeof u["name"] === "string") units.push({ id: typeof u["id"] === "string" ? u["id"] : u["name"], name: u["name"] });
    else return undefined;
  }
  return { version: body["version"], provider: body["provider"], editable: body["editable"], lockedReason: locked, fields, defaultClearance: dc, defaultUnit: du, levels: body["levels"] as string[], units };
}

/** What a field's source reads as, in one phrase (a value that is set on each person's page, whatever the sign-in, reads the same). */
export function sourceWords(f: { source: Source; claim: string | null }): string {
  return f.source === "entra_claim" ? ADMIN_ACCESS_WORDS.fromClaim(f.claim) : f.source === "entra_group" ? ADMIN_ACCESS_WORDS.fromGroups : ADMIN_ACCESS_WORDS.setHere;
}

/** The summary's two tables, as the template draws them. */
export function summaryOf(view: AccessView) {
  const W = ADMIN_ACCESS_WORDS;
  const own = view.provider !== "entra";
  const change = (what: string, hidden: string) => ({ href: `${ACCESS_SECTION_HREF}&change=${what}`, text: "Change", hidden });
  const values = [
    { key: W.signInWith, value: own ? W.providerOwn : W.providerEntra, note: W.setAtInstall },
    ...FIELD_NAMES.map((name) => ({
      key: W.field[name],
      value: sourceWords(view.fields[name]),
      action: view.editable ? change(name, W.changeSource(name)) : null,
    })),
  ];
  const defaults = [
    { key: W.noClearance, value: view.defaultClearance ?? W.refusedAtSignIn, action: change("defaults", W.changeNoClearance) },
    { key: W.noUnit, value: view.defaultUnit === null ? W.refusedAtSignIn : shownOf(view, view.defaultUnit), action: change("defaults", W.changeNoUnit) },
  ];
  const both = view.defaultClearance !== null && view.defaultUnit !== null;
  return {
    own,
    values,
    defaults,
    valuesNote: own ? `${W.ownNoteBefore}${W.ownNoteLink}${W.ownNoteAfter}` : W.entraNote,
    defaultsNote: both ? W.defaultsBoth(view.defaultClearance as string) : W.defaultsNot,
  };
}

/** What a form posted: the one change the person is making. */
export interface Proposal {
  change: string;
  source: "entra" | "administrator" | null;
  copy: boolean;
  defaultClearance: string;
  defaultUnit: string;
}

const one = (v: unknown): string => (typeof v === "string" ? v : "");

export function proposalOf(body: Record<string, unknown>): Proposal | undefined {
  const change = one(body["change"]);
  if (change !== "defaults" && !(FIELD_NAMES as readonly string[]).includes(change)) return undefined;
  const source = one(body["source"]);
  if (source !== "" && source !== "entra" && source !== "administrator") return undefined;
  return { change, source: source === "" ? null : source, copy: one(body["copy"]) === "yes", defaultClearance: one(body["default_clearance"]).slice(0, 100), defaultUnit: one(body["default_unit"]).slice(0, 100) };
}

/** The body for the preview and the save: only the field changed (a field left out keeps its source), or the two defaults. */
export function bodyOf(view: AccessView, p: Proposal, expectedVersion: number): Record<string, unknown> {
  if (p.change === "defaults") {
    return { expected_version: expectedVersion, default_clearance: p.defaultClearance === "" ? null : p.defaultClearance, default_unit: p.defaultUnit === "" ? null : p.defaultUnit };
  }
  const now = view.fields[p.change as FieldName];
  const source = p.source === "administrator" ? "administrator" : now.source === "entra_group" ? "entra_group" : "entra_claim";
  return { expected_version: expectedVersion, fields: { [p.change]: { source } }, copy_current: p.copy && p.source === "administrator" };
}

export interface Preview {
  needing: { clearance: number; org_unit: number; handling_codes: number };
  covered: { clearance: number; org_unit: number; handling_codes: number };
  copied: { clearance: number; org_unit: number; handling_codes: number };
  admins: number;
  refused: string | null;
  refusedError: string | null;
}

/** The preview's answer, read strictly. */
export function previewOf(body: unknown): Preview | undefined {
  if (!isObject(body)) return undefined;
  const counts = (v: unknown): Preview["needing"] | undefined => {
    if (!isObject(v)) return undefined;
    const out = {} as Preview["needing"];
    for (const name of FIELD_NAMES) {
      const n = v[name];
      if (typeof n !== "number" || !Number.isInteger(n) || n < 0) return undefined;
      out[name] = n;
    }
    return out;
  };
  const needing = counts(body["people_needing"]);
  const covered = counts(body["covered_by_default"]);
  const copied = body["copied"] === undefined ? { clearance: 0, org_unit: 0, handling_codes: 0 } : counts(body["copied"]);
  const admins = body["administrators_who_could_still_sign_in"];
  const refused = body["refused"];
  const refusedError = body["refused_error"] ?? null;
  if (needing === undefined || covered === undefined || copied === undefined || typeof admins !== "number") return undefined;
  if ((refused !== null && typeof refused !== "string") || (refusedError !== null && typeof refusedError !== "string")) return undefined;
  return { needing, covered, copied, admins, refused, refusedError };
}

/** The check page's lines: what the change does, in the prototype's words, with the Conduit's counts. */
export function checkLines(preview: Preview, view: AccessView, p: Proposal): string[] {
  const W = ADMIN_ACCESS_WORDS;
  const out: string[] = [];
  if (p.change === "defaults") {
    const clearance = p.defaultClearance === "" ? null : p.defaultClearance;
    const unit = p.defaultUnit === "" ? null : p.defaultUnit;
    out.push(W.defaultsLine(clearance, unit === null ? null : shownOf(view, unit)));
    const people = Math.max(preview.needing.clearance, preview.needing.org_unit);
    out.push(W.defaultsPeople(people, clearance !== null && unit !== null));
  } else {
    const name = p.change as FieldName;
    const entra = p.source !== "administrator";
    out.push(W.willBe(name, entra));
    const dflt = name === "clearance" ? view.defaultClearance : name === "org_unit" && view.defaultUnit !== null ? shownOf(view, view.defaultUnit) : null;
    if (!entra && !p.copy) out.push(W.willNeed(preview.needing[name], name, dflt));
    else if (!entra) out.push(W.copied(preview.copied[name], preview.needing[name], dflt));
    else out.push(W.keptNotRead);
  }
  out.push(W.admins(preview.refused !== null ? 0 : preview.admins));
  return out;
}
