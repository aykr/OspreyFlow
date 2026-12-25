/**
 * A person's page on Admin › People: its words and the views it is drawn from (slice AD3e1; ADR-145 Amendment 5; ADR-114 Amendment 5;
 * ADR-148 Amendment 15; scenario AP, rows AP25 to AP37). Nothing here is a call or a right. The page is drawn from the list's own row
 * for the person (`GET /v1/admin/people`): choosing one row of a list the reader may wholly read is not a filter on access (decision
 * 5). What the forms offer is the shared rule's (`packages/glass-shared/src/admin/roleOffer.ts` and `inviter.ts`), the React screen's,
 * decided over what the person holds now; a box already ticked is always offered, since unticking gives nothing. The other grants (single
 * rights, older roles) are kept as they are by every save. A refusal is said in the page's own words, never the Conduit's code or a
 * right's identifier. Plain words, British English.
 */
import { ROLES, SUPER_USER, givableCodes, givableLevels, withheldRights, withheldWords } from "@ospreyflow/glass-shared";

import { ADMIN_INVITE_WORDS, codeName } from "./adminInviteWords.js";
import type { Answers, FieldError } from "./adminInviteWords.js";
import { catalogueOf, lastSignedInWords, roleWords, stateWords } from "./adminPeopleWords.js";

export const ADMIN_PERSON_WORDS = {
  // R92 (0.7.6 item 5.1): a person may be in more than one unit; the unit above is their first.
  alsoUnits: "Also in these units",
  alsoUnitsHint: "A person in more than one unit sees the datasets and cases of each. The unit above is their first; tick any others.",
  title: (name: string): string => `Admin: ${name}`,
  signInName: (username: string): string => `Sign-in name: ${username}`,
  clearanceNow: (clearance: string | null): string => `Clearance: ${clearance ?? "none"}`,
  unitNow: (unit: string | null): string => `Unit: ${unit ?? "none"}`,
  /** The person's facts, one summary list (izi 049 B, p83): the keys, then the values the page already has. */
  factSignInName: "Sign-in name",
  factClearance: "Clearance",
  factUnit: "Unit",
  factStatus: "Status",
  /** 8.17 (D-165): as the frozen v8 draws them, Email after the sign-in name and Last signed in last. */
  factEmail: "Email",
  factLastSignedIn: "Last signed in",
  change: "Change",
  /** sol2 022: a value from the directory is changed there, so its link says where it comes from and the field is drawn disabled. */
  whereFrom: "Where it comes from",
  tagDirectory: "Directory",
  tagSetHere: "Set here",
  tagDefault: "Default",
  tagNotSet: "Not set",
  signInAccessHref: "/admin?section=sign-in-access",
  factCodes: "Handling codes",
  fromDirectory: "Comes from Microsoft Entra ID, so it can't be changed here.",
  fromDirectoryLink: "Sign-in and access",
  fromDirectoryTail: "says where each value comes from.",
  entraSignIn: (first: string): string => `${first} signs in with Microsoft Entra ID. Their password and second step are managed there, not here.`,
  signInHeading: "Sign-in",
  accountHeading: "Account",
  /** AD3e1 point 1: a code the person holds (or not) that the giver does not hold is shown, greyed, and said to be kept as it is. */
  /** D-192: a held retired clearance, offered as the administrator's explicit choice to keep it unchanged (proposed words, the ruling's). */
  keepRetired: (label: string): string => `${label} (retired): keep as it is`,
  keptCode: (code: string): string => `Kept. You can't give or take away ${code}, because you don't hold it.`,
  noValue: "none",
  roles: "Roles",
  /** The boxes' own question under the Roles heading (cowork 019, p83): "Roles" is said once. */
  rolesLegend: "Which roles they hold",
  roleFor: (label: string, name: string): string => `${label} for ${name}`,
  otherGrants: "Other grants (single rights, older roles) are kept as they are.",
  // 0.7.5 batch 5 (slice A7): the preset is a GOV.UK checkbox group of its own.
  presetLegend: "A preset",
  // 0.7.5 batch 5 (slice A12; AD3e1 point 3): the identity store's refusals of a save, in words.
  storeSetsThese: "This deployment's sign-in does not let these be set here: the organisation's identity service holds them.",
  storeHoldsAccount: "The organisation's identity service holds this account: change it there.",
  presetFor: (name: string): string => `Super user for ${name} (Analyst, Data Engineer and Rule author together)`,
  presetLabel: "the Super user preset",
  saveRoles: "Save roles",
  access: "Access",
  clearance: "Clearance",
  unit: "Unit",
  unitHint: "A person sees the datasets and cases of the unit they're in. Units are the list in Admin › Organisation and units.",
  // 0.7.6 item 5.2 (D-130 answers 6, 7, 9): a change of an existing person's units is a move, said, then confirmed.
  moveTitle: "Check the move",
  moveSummary: (p: MovePreview): string =>
    `Moving them from ${p.units_before.join(", ")} to ${p.units_after.join(", ")}` +
    (p.units_left.length > 0
      ? ` takes them out of ${p.units_left.join(", ")}: their own access to ${p.grants_ending === 1 ? "1 case" : `${p.grants_ending} cases`} of ${p.units_left.length === 1 ? "that unit" : "those units"} ends.`
      : `: no access they hold ends.`),
  moveConfirm: "Move them",
  moveCancel: "Cancel",
  moveNeedsRight: "Moving a person between units needs Manage the organisation.",
  unitOffList: (unit: string): string => `Their unit, "${unit}", is not on the organisation's list, so they can open nothing: choose one.`,
  // R90's "What <name> can reach", in place of any list of cases (the prototype's words).
  reachHeading: (name: string): string => `What ${name} can reach`,
  reachUnit: "Unit",
  reachNotOnList: (unit: string): string => `${unit} (not on the organisation's list: they open nothing)`,
  reachNoUnit: "None",
  reachDatasets: "The unit's datasets",
  reachNoDatasets: "None",
  reachCases: "Cases on them",
  reachWorks: "Works every case of the unit, as their role allows",
  reachReads: "Reads every case of the unit: its views and reports, changing nothing",
  reachNone: "None: their roles open no case",
  reachClearance: "Clearance",
  reachCodes: "Handling codes",
  reachNoCodes: "None",
  howItWorks: "How this works",
  reachSays: "Within these, their clearance and handling codes decide, item by item, what they see.",
  reachUnread: "What this person can reach could not be read just now.",
  // The access pages review S2: the route's 404 is a person of another unit (or of none on the list) to this administrator.
  reachNotYours: (name: string): string => `${name} is not of your unit, so what they can reach is not shown here.`,
  codes: "Handling codes they may receive",
  /** v8's hint under the handling codes (0.7.6 item 8.6). */
  codesHint: "Items with a handling code are shown only to people who hold it.",
  noCodes: "You hold no handling code to give.",
  saveAccess: "Save access",
  saved: "Saved.",
  errorTitle: "There is a problem",
  presetShort: "The Super user preset gives Analyst, Data Engineer and Rule author together: tick all three, or untick the preset.",
  // 066 (the owner, 24 December): the Conduit's one sentence, whoever tries it on whatever road.
  askWatchNotToYourself: "You may give See and manage Ask AI's safeguards to others, not to yourself.",
  locksOut: "This would leave nobody able to manage people: keep Manage people with at least one enabled person who has signed in.",
  leadLeavesTeam: "They lead or cover a team whose role this would take away: hand the lead over, or end the cover, first.",
  serviceAccount: "A service account is never a team member.",
  clearanceMissing: ADMIN_INVITE_WORDS.clearanceMissing,
  unitMissing: ADMIN_INVITE_WORDS.unitMissing,
  backToPeople: "Back to People",
  notDone: ADMIN_INVITE_WORDS.notDone,
  unreadable: "This person's page could not be read just now. Nothing is shown, and nothing has changed. Try again in a few minutes.",
} as const;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string";
const texts = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText);
const ID = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,254}$/;

/** A person's id as the query or the form gives it: one plain value, or `undefined`. */
export function personIdOf(value: unknown): string | undefined {
  return typeof value === "string" && ID.test(value) ? value : undefined;
}

export interface Person {
  id: string;
  name: string;
  username: string;
  enabled: boolean;
  roles: string[];
  clearance: string | null;
  /** D-192: the clearance is a retired marking of the list (the people read says so), and its label there. */
  clearanceRetired?: { label: string };
  org_unit: string | null;
  /** R92: every unit, `org_unit` first; `[org_unit]` when the read gives one alone, `[]` with none. */
  units: string[];
  codes: string[];
  state: string[];
  /** 8.17: their email address, `null` when the directory holds none; absent when the read does not carry it (izi 051: no field
   * the read does not carry is invented, so its row is not drawn). */
  email?: string | null;
  /** 8.17: when they last signed in, in words (`lastSignedInWords`); absent when the read does not carry it, as `email`. */
  lastSignedIn?: string;
  /** An account OspreyFlow itself uses (slice AD3e2: never removed here). */
  system_account: boolean;
  /** Where each value came from (dfl 025); `null` when the read does not say, and the page is then drawn as it was. */
  sources: Record<AccessField, string | null>;
}

const SOURCE_TAGS: Record<string, string> = { entra: "Directory", administrator: "Set here", default: "Default", none: "Not set" };
const sourceOf = (v: unknown): string | null => (isText(v) && Object.hasOwn(SOURCE_TAGS, v) ? v : null);
/** The tag for a source (Directory, Set here, Default or Not set), or `null` when the read did not say. */
export const sourceTag = (source: string | null): string | null => (source === null ? null : (SOURCE_TAGS[source] ?? null));
/** The fields whose value the directory holds: not drawn editable, and never sent by a save. */
export const directoryHeld = (person: Person): AccessField[] => (["clearance", "org_unit", "handling_codes"] as const).filter((f) => person.sources[f] === "entra");

/** The person with the sources only Entra ID can mean (Directory, Set here) set aside where the provider is not Entra ID: there every value is set in the service. */
export function withKindSources(person: Person, entra: boolean): Person {
  if (entra) return person;
  const keep = (s: string | null): string | null => (s === "entra" || s === "administrator" ? null : s);
  return { ...person, sources: { clearance: keep(person.sources.clearance), org_unit: keep(person.sources.org_unit), handling_codes: keep(person.sources.handling_codes) } };
}

/** The list's row for `id`, read strictly: `null` when the list holds no such person, `undefined` when the list is not a list. */
export function personOf(list: unknown, id: string, now: Date = new Date()): Person | null | undefined {
  if (!Array.isArray(list)) return undefined;
  for (const p of list as unknown[]) {
    if (!isObject(p) || !isText(p["id"]) || !isText(p["username"]) || !isText(p["name"]) || typeof p["enabled"] !== "boolean" || !texts(p["roles"])) return undefined;
    if (p["id"] !== id) continue;
    const carriesLast = Object.hasOwn(p, "last_signed_in");
    const lastSignedIn = carriesLast ? lastSignedInWords(p["last_signed_in"], now) : undefined;
    if (carriesLast && lastSignedIn === undefined) return undefined;
    return {
      id,
      name: p["name"].trim() === "" ? p["username"] : p["name"],
      username: p["username"],
      enabled: p["enabled"],
      roles: p["roles"],
      clearance: isText(p["clearance"]) ? p["clearance"] : null,
      ...(p["clearance_retired"] === true && isText(p["clearance"]) ? { clearanceRetired: { label: isText(p["clearance_label"]) ? p["clearance_label"] : p["clearance"] } } : {}),
      org_unit: isText(p["org_unit"]) ? p["org_unit"] : null,
      units: unitsOf(p["org_units"], isText(p["org_unit"]) ? p["org_unit"] : null),
      codes: texts(p["receivable_handling_codes"]) ? p["receivable_handling_codes"] : [],
      state: stateWords(p["enabled"], p["must_set_password"] === true, p["organisation_linked"] === true, p["guest"] === true),
      ...(Object.hasOwn(p, "email") ? { email: isText(p["email"]) && p["email"] !== "" ? p["email"] : null } : {}),
      ...(lastSignedIn === undefined ? {} : { lastSignedIn }),
      system_account: p["system_account"] === true,
      sources: { clearance: sourceOf(p["clearance_source"]), org_unit: sourceOf(p["org_unit_source"]), handling_codes: sourceOf(p["handling_codes_source"]) },
    };
  }
  return null;
}

type Offer = {
  inviter: { clearance: string; codes: string[] };
  /** With `labels`, `levels` is `GET /v1/markings`'s (UX19 M6), already the giver's to give. */
  scheme: { levels: string[]; labels?: Record<string, string>; codes: string[]; codeNames?: Record<string, string> };
  catalogue: { builtIn: Record<string, string[]>; custom: { id: string; rights: string[] }[] };
  giver: string[];
};

/** The roles the form offers, by id, in its order: the built-in roles, then each custom role. */
export function offeredRoles(rolesBody: unknown): { id: string; label: string }[] | undefined {
  const names = catalogueOf(rolesBody);
  if (names === undefined) return undefined;
  return [...ROLES, ...[...names.custom].map(([id, name]) => ({ id: `role:${id}`, label: name }))];
}

export interface RolesView {
  boxes: { value: string; label: string; checked: boolean; withheld: string | null }[];
  others: string[];
  preset: { label: string; checked: boolean; withheld: string | null };
}

/** The roles form for `person`, over what they hold now; `ticked` keeps a refused post's answers. */
export function rolesView(person: Person, rolesBody: unknown, offer: Offer, ticked: string[] | undefined, presetKept = false): RolesView | undefined {
  const offered = offeredRoles(rolesBody);
  const names = catalogueOf(rolesBody);
  if (offered === undefined || names === undefined) return undefined;
  const ids = new Set(offered.map((r) => r.id));
  const held = person.roles;
  const others = held.filter((r) => !ids.has(r));
  const ctx = { builtIn: offer.catalogue.builtIn, custom: offer.catalogue.custom, giver: new Set(offer.giver) };
  const chosen = ticked ?? held.filter((r) => ids.has(r));
  const boxes = offered.map((role) => {
    const withheld = held.includes(role.id) ? [] : withheldRights([...held, role.id], held, ctx);
    return { value: role.id, label: ADMIN_PERSON_WORDS.roleFor(role.label, person.name), checked: chosen.includes(role.id), withheld: withheld.length ? withheldWords(role.label, withheld) : null };
  });
  const presetWithheld = withheldRights([...chosen.filter((r) => !ROLES.some((b) => b.id === r)), ...SUPER_USER, ...others], held, ctx);
  return {
    boxes,
    others: others.map((r) => roleWords(r, names)),
    preset: {
      label: ADMIN_PERSON_WORDS.presetFor(person.name),
      checked: presetKept,
      withheld: presetWithheld.length ? withheldWords(ADMIN_PERSON_WORDS.presetLabel, presetWithheld) : null,
    },
  };
}

/** The roles a save sends: the boxes ticked, in the form's order, then the other grants kept as they are; `undefined` for a role the
 * form does not offer (a post the page did not draw). */
export function rolesToSend(person: Person, rolesBody: unknown, ticked: string[]): string[] | undefined {
  const offered = offeredRoles(rolesBody);
  if (offered === undefined) return undefined;
  const ids = new Set(offered.map((r) => r.id));
  if (!ticked.every((r) => ids.has(r))) return undefined;
  return [...offered.filter((r) => ticked.includes(r.id)).map((r) => r.id), ...person.roles.filter((r) => !ids.has(r))];
}

/** The preset ticked with one of its three roles left out: refused on the page. */
export function presetShort(preset: boolean, ticked: string[]): boolean {
  return preset && !SUPER_USER.every((r) => ticked.includes(r));
}

export type AccessField = "clearance" | "org_unit" | "handling_codes";

export interface AccessView {
  fields: AccessField[];
  /** The fields the directory holds, drawn disabled. */
  held: AccessField[];
  levels: { value: string; label: string; checked: boolean; disabled: boolean }[];
  unit: string;
  /** R92: the person's other units, ticked under "Also in these units". */
  also: string[];
  codes: { value: string; label: string; checked: boolean; withheld: boolean; held: boolean }[];
}

/** The fields the access form draws: all three on Keycloak; on Entra ID only those the deployment sets (none: no form). */
export function accessFieldsOf(signIn: unknown): AccessField[] | undefined {
  if (!isObject(signIn) || (signIn["kind"] !== "keycloak" && signIn["kind"] !== "entra")) return undefined;
  if (signIn["kind"] === "keycloak") return ["clearance", "org_unit", "handling_codes"];
  const sets = texts(signIn["administrator_sets"]) ? signIn["administrator_sets"] : [];
  return (["clearance", "org_unit", "handling_codes"] as const).filter((f) => sets.includes(f));
}

export function accessView(person: Person, offer: Offer, fields: AccessField[], kept: Partial<Answers> | undefined): AccessView | undefined {
  if (fields.length === 0) return undefined;
  // UX19 M6: the markings list's clearances, as `GET /v1/markings` offers them to the giver (see `inviteFormView`).
  const levels = offer.scheme.labels === undefined ? givableLevels(offer.scheme.levels, offer.inviter) : offer.scheme.levels;
  const codes = givableCodes(offer.scheme.codes, offer.inviter);
  const clearance = kept?.clearance ?? person.clearance ?? "";
  const chosenCodes = kept?.codes ?? person.codes;
  return {
    fields,
    held: fields.filter((f) => person.sources[f] === "entra"),
    levels: [
      // D-192: the person's own retired clearance, first, as an explicit choice to keep it as it is; never offered to anyone else.
      ...(person.clearanceRetired !== undefined && person.clearance !== null && !levels.includes(person.clearance)
        ? [{ value: person.clearance, label: ADMIN_PERSON_WORDS.keepRetired(person.clearanceRetired.label), checked: person.clearance === clearance, disabled: person.sources.clearance === "entra" }]
        : []),
      ...levels.map((value) => ({ value, label: offer.scheme.labels?.[value] ?? value, checked: value === clearance, disabled: person.sources.clearance === "entra" })),
    ],
    unit: kept?.org_unit ?? person.org_unit ?? "",
    // R92: the person's other units, ticked under "Also in these units".
    also: kept?.also_units ?? person.units.slice(1),
    // Every code of the scheme, in its order: those the giver holds are theirs to give; the rest are drawn greyed, as they stand, so none is hidden.
    codes: offer.scheme.codes.map((value) => ({ value, label: codeName(offer.scheme.codeNames, value), checked: chosenCodes.includes(value), withheld: !codes.includes(value), held: person.sources.handling_codes === "entra" })),
  };
}

/** The unit's radios (R89: a unit is chosen from the organisation's list, never typed): one for each unit `GET /v1/admin/units` lists,
 * in its order, the one held (or chosen again) checked; `undefined` when the answer is not the route's. */
export function unitChoicesOf(body: unknown, held: string): { value: string; text: string; checked: boolean }[] | undefined {
  if (typeof body !== "object" || body === null || !Array.isArray((body as Record<string, unknown>)["units"])) return undefined;
  const out: { value: string; text: string; checked: boolean }[] = [];
  for (const row of (body as { units: unknown[] }).units) {
    const name = typeof row === "object" && row !== null ? (row as Record<string, unknown>)["name"] : undefined;
    if (typeof name !== "string") return undefined;
    // D-191: what people read for the unit; the key is what the form sends.
    const shown = (row as Record<string, unknown>)["display_name"];
    out.push({ value: name, text: typeof shown === "string" && shown.trim() !== "" ? shown : name, checked: name === held });
  }
  return out;
}

/** R92: the units ticked under "Also in these units" besides the first, in the order ticked, none twice. */
export function otherUnits(first: string, ticked: string[] | undefined): string[] {
  return (ticked ?? []).filter((u, i, all) => u !== first && all.indexOf(u) === i);
}

/** R92: a person's units as the read gives them, `org_unit` first; a list that does not start with it is not trusted. */
function unitsOf(list: unknown, first: string | null): string[] {
  if (first === null) return [];
  const all = Array.isArray(list) && list.every((u) => typeof u === "string") ? (list as string[]) : [];
  return all.length > 0 && all[0] === first ? all : [first];
}

/** R92: "Also in these units": every unit of the list, those already held (or ticked again) ticked. */
export function alsoUnitChoicesOf(choices: { value: string; text: string }[] | undefined, also: string[]): { value: string; text: string; checked: boolean }[] {
  return (choices ?? []).map((c) => ({ value: c.value, text: c.text, checked: also.includes(c.value) }));
}

/** `GET /v1/admin/people/{id}/reach`, read strictly, as the summary's rows; `undefined` when it is not the route's answer. */
/** `shown`: what the page shows for a unit key (D-208); the key itself unless given. */
export function reachRowsOf(body: unknown, shown: (unit: string) => string = (unit) => unit): { key: string; value: string }[] | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const r = body as Record<string, unknown>;
  const datasets = r["datasets"];
  const codes = r["handling_codes"];
  if (!(r["unit"] === null || isText(r["unit"])) || typeof r["unit_on_the_list"] !== "boolean" || !Array.isArray(datasets) || !Array.isArray(codes)) return undefined;
  if (!(datasets as unknown[]).every((d) => typeof d === "object" && d !== null && isText((d as Record<string, unknown>)["name"]))) return undefined;
  if (!(codes as unknown[]).every(isText) || !(r["clearance"] === null || isText(r["clearance"]))) return undefined;
  const cases = r["cases"] === "works" ? W.reachWorks : r["cases"] === "reads" ? W.reachReads : r["cases"] === "none" ? W.reachNone : undefined;
  if (cases === undefined) return undefined;
  const unit = r["unit"] as string | null;
  const names = (datasets as { name: string }[]).map((d) => d.name);
  // R92: every unit of theirs when the route names several, each not on the list said so.
  const every = Array.isArray(r["units"]) && (r["units"] as unknown[]).every(isText) ? (r["units"] as string[]) : [];
  const off = Array.isArray(r["units_off_the_list"]) && (r["units_off_the_list"] as unknown[]).every(isText) ? (r["units_off_the_list"] as string[]) : [];
  const several = every.length > 1 ? every.map((u) => (off.includes(u) ? W.reachNotOnList(u) : shown(u))).join(", ") : null;
  return [
    { key: W.reachUnit, value: several ?? (unit === null ? W.reachNoUnit : r["unit_on_the_list"] ? shown(unit) : W.reachNotOnList(unit)) },
    { key: W.reachDatasets, value: names.length > 0 ? names.join(", ") : W.reachNoDatasets },
    { key: W.reachCases, value: cases },
    { key: W.reachClearance, value: (r["clearance"] as string | null) ?? W.reachNoCodes },
    { key: W.reachCodes, value: (codes as string[]).length > 0 ? (codes as string[]).join(", ") : W.reachNoCodes },
  ];
}

/** The access a save sends: on Keycloak all three; on Entra ID only the fields the deployment sets. */
export function accessToSend(fields: AccessField[], answers: { clearance: string; org_unit: string; codes: string[]; also_units?: string[] }, person?: Person): Record<string, unknown> {
  const others = otherUnits(answers.org_unit, answers.also_units);
  // D-192: the person's own retired clearance chosen again is the choice to keep it as it is, said to the Conduit, which accepts it alone.
  const keeping = fields.includes("clearance") && person?.clearanceRetired !== undefined && answers.clearance === person.clearance;
  return {
    ...(fields.includes("clearance") ? { clearance: answers.clearance } : {}),
    ...(keeping ? { keep_retired_clearance: true } : {}),
    ...(fields.includes("org_unit") ? { org_unit: answers.org_unit, ...(others.length > 0 ? { org_units: [answers.org_unit, ...others] } : {}) } : {}),
    ...(fields.includes("handling_codes") ? { receivable_handling_codes: answers.codes } : {}),
  };
}

/** What Keycloak requires together, and the person left empty: refused on the page, and nothing is sent. */
export function accessMissing(fields: AccessField[], answers: { clearance: string; org_unit: string }): FieldError[] {
  const found: (FieldError | null)[] = [
    fields.includes("clearance") && answers.clearance === "" ? { field: "clearance", words: ADMIN_PERSON_WORDS.clearanceMissing } : null,
    fields.includes("org_unit") && answers.org_unit === "" ? { field: "org_unit", words: ADMIN_PERSON_WORDS.unitMissing } : null,
  ];
  return found.filter((e): e is FieldError => e !== null);
}

/** A refusal of a roles or access save, in the page's words, on its field; `undefined` when it is not one the form says. */
/** 5.2: the move's preview (`PersonMovePreview`), as a 409 `move_needs_confirming` carries it; `undefined` for anything else. */
export interface MovePreview {
  units_before: string[];
  units_after: string[];
  units_left: string[];
  units_joined: string[];
  grants_ending: number;
}

export function movePreviewOf(status: number, body: unknown): MovePreview | undefined {
  const detail = isObject(body) ? body["detail"] : undefined;
  if (status !== 409 || !isObject(detail) || detail["error"] !== "move_needs_confirming") return undefined;
  const p = detail["preview"];
  if (!isObject(p) || !texts(p["units_before"]) || !texts(p["units_after"]) || !texts(p["units_left"]) || !texts(p["units_joined"])) return undefined;
  if (typeof p["grants_ending"] !== "number") return undefined;
  return { units_before: p["units_before"], units_after: p["units_after"], units_left: p["units_left"], units_joined: p["units_joined"], grants_ending: p["grants_ending"] };
}

export function personRefusalOf(status: number, body: unknown): FieldError[] | undefined {
  const top = isObject(body) ? body : {};
  const detail = top["detail"];
  // 5.2: a move without Manage the organisation, said at the unit.
  if (status === 403 && isObject(detail) && detail["error"] === "right_required" && detail["right"] === "manage_organisation") return [{ field: "org_unit", words: ADMIN_PERSON_WORDS.moveNeedsRight }];
  // R89: a unit not on the organisation's list, said at the unit.
  if (status === 422 && isObject(detail) && detail["error"] === "unit_not_on_the_list") return [{ field: "org_unit", words: ADMIN_INVITE_WORDS.unitNotOnTheList }];
  if (status === 409 && isObject(detail)) {
    if (detail["error"] === "beyond_your_rights" && texts(detail["rights"])) return [{ field: "roles", words: ADMIN_INVITE_WORDS.beyondRights(detail["rights"]) }];
    if (detail["error"] === "not_to_yourself") return [{ field: "roles", words: ADMIN_PERSON_WORDS.askWatchNotToYourself }];
    if (detail["error"] === "locks_out_administrators") return [{ field: "roles", words: ADMIN_PERSON_WORDS.locksOut }];
    if (detail["error"] === "lead_leaves_team") return [{ field: "roles", words: ADMIN_PERSON_WORDS.leadLeavesTeam }];
    if (detail["error"] === "service_account") return [{ field: "roles", words: ADMIN_PERSON_WORDS.serviceAccount }];
    // 0.7.5 batch 5 (slice A12; AD3e1 point 3): the identity store's own refusals (`entra_people.py`), said, never the 404 page.
    if (detail["error"] === "entra_holds_accounts") return [{ field: "form", words: ADMIN_PERSON_WORDS.storeHoldsAccount }];
    return undefined;
  }
  if (status === 403 && isObject(detail) && detail["error"] === "setter_cannot_set") return [{ field: "form", words: ADMIN_PERSON_WORDS.storeSetsThese }];
  if (status === 403 && isObject(detail)) {
    if (detail["error"] === "above_your_clearance" && isText(detail["clearance"])) return [{ field: "clearance", words: ADMIN_INVITE_WORDS.aboveClearance(detail["clearance"]) }];
    if (detail["error"] === "handling_code_you_do_not_hold" && texts(detail["codes"])) return [{ field: "codes", words: ADMIN_INVITE_WORDS.codesNotHeld(detail["codes"]) }];
    return undefined;
  }
  if (status === 422) return [{ field: "form", words: ADMIN_INVITE_WORDS.notOffered }];
  return undefined;
}

const W = ADMIN_PERSON_WORDS;
