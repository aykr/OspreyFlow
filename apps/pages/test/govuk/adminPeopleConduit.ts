/**
 * A fixture Conduit for the Admin People page (slice AD3a): a real HTTP server on a free port that RECORDS every call and REFUSES what the
 * real routes refuse (rule 15: a fixture that only grants proves the page agrees with our hopes). Synthetic throughout (rule 9).
 *
 * What it refuses, as `services/api/app.py` does:
 *  - every `/v1` route: no `Authorization: Bearer`, or a bearer it does not know, is 401 `{"detail": "Not authenticated"}`; a token in the
 *    query is ignored, so refused as missing;
 *  - `GET /v1/admin/people`, `GET /v1/admin/people/rows` and `GET /v1/admin/roles` are behind `require_right(Right.MANAGE_PEOPLE)`, checked
 *    before anything else the route does: a person without it is 403 `{"detail": {"error": "right_required", "right": "manage_people"}}`
 *    (the Conduit's words name the right, so the page must never show them);
 *  - a method a route does not serve is 405 `{"detail": "Method Not Allowed"}`, and a route it has not is 404 `{"detail": "Not Found"}`, both
 *    before the bearer is looked at (the router answers first). The methods are the real routes': `/v1/admin/people` and `/v1/admin/roles`
 *    serve GET and POST (the invite, `InviteInput`, which also requires `clearance` and `org_unit` from `AccessInput`; a custom role, `CustomRoleInput`), and `/v1/admin/people/rows` serves GET
 *    (`services/api/app.py`'s `@app.get("/v1/admin/people/rows")`); a person's own address `/v1/admin/people/{user_id}` serves DELETE
 *    alone (`remove_person_route`). Starlette prefers a later full match to an earlier method-only one, so a DELETE on the rows path
 *    reaches the removal as a person called "rows", never 405 (probed against the real router, 29 November 2026). The removal asks for the
 *    right first; a person it cannot find is 502 `identity_provider_refused`, "no such person", as Keycloak's store refuses (the
 *    removal of a person who exists is a write, not modelled: see below); nothing else is served;
 *  - `GET /v1/me/rights` (slice AD3c, the Admin side navigation's read) takes the principal alone and no right (`my_rights_route`): any
 *    signed-in person gets `RightsResponse` (`rights`, sorted), and no bearer or an unknown one is 401 as everywhere;
 *  - a POST the route serves is checked for who the reader is and the right first, as a GET is, and then for its body, as FastAPI does: a
 *    body missing a required field is 422 `{"detail": [{"type": "missing", "loc": ["body", <field>], "msg": "Field required", ...}]}`.
 *    A write that would succeed is NOT modelled (the page of this slice never writes): the fixture says so with a 500 and the call is
 *    recorded, so that a later write slice has to teach it the real 201 and its refusals, and cannot lean on a made-up answer.
 * What it sends, as the route's models do: `PersonAccount` for each person, and `RolesCatalogue` (`built_in`, `custom`) for the roles,
 * each built-in role with its rights (`list_roles_route` always sends them: the invite form's offer reads them).
 *
 * Slice AD3d taught it the invite and the reads its form is drawn from:
 *  - `GET /v1/me` (`MeResponse`: the reader's own clearance, unit, roles and codes), `GET /v1/handling-scheme` and `GET /v1/markings`
 *    (UX19 M6, `markings_route`: the markings list's codes and labels not retired, at or below the reader's own by the list's order;
 *    none for a clearance on no list) take the principal alone; `GET /v1/admin/sign-in` (`SignInKind`) is behind `manage_people`;
 *  - `POST /v1/admin/people` (`InviteInput`, which does NOT forbid an unknown field: pydantic's default ignores it, so a test that a form
 *    field is not passed on reads the call's body, not a refusal), checked in the route's order: the right; the body (`clearance`,
 *    `org_unit`, `username` required, the sign-in name's and the email's patterns, at most 16 codes and 64 roles), 422 in FastAPI's
 *    words; `_within_your_reach` (a clearance or code this scheme has not is 422 `not_allowed`; a clearance above the reader's own 403
 *    `above_your_clearance`; a code the reader does not hold 403 `handling_code_you_do_not_hold`); `_may_give` (a role name not granted
 *    422 `not_allowed`; an administration right the reader does not hold 409 `beyond_your_rights`); a sign-in name or email already held
 *    409 `person_exists`; then 201 `SignInDelivery`: `email` when an address was given and the deployment has a mail server, else
 *    `one_time_code` with a synthetic code, shown once. The person made joins the world, so a second invite of the same name is refused.
 *
 * Slice AD3e1 taught it a person's roles and access set (`PUT /v1/admin/people/{id}/roles` and `…/access`, both behind `manage_people`):
 *  - roles, in `set_person_roles_route`'s order: the body (`RolesInput`, at most 64); a name not granted 422 `not_allowed`; the person
 *    404 `no_such_person`; `_may_give` over what they hold now (409 `beyond_your_rights`, its `message` and `rights`); a team's role to
 *    a service account 409 `service_account`; a team lead's team taken away 409 `lead_leaves_team`; a change leaving no enabled,
 *    signed-in, non-service person holding `manage_people` 409 `locks_out_administrators`; then the person, roles set;
 *  - access: on Keycloak a clearance and a unit together (else 422 `not_allowed`), on Entra ID at least one value; then
 *    `_within_your_reach` as the invite's; then the person, access set.
 *
 * Slice AD3e2 taught it disable, enable, remove and naming an Author, each behind `manage_people`, in the routes' order:
 *  - `GET …/{id}/disable-plan` (`DisablePlan`, the world's plan for that person, empty when none);
 *  - `POST …/{id}/disable` (`DisableInput`): one's own account 409 `cannot_disable_yourself`; nobody left to manage people 409
 *    `locks_out_administrators`; an item of the plan with no recipient 409 `untransferred`; a recipient the world refuses 409
 *    `recipient_refused`; the world's `disable_incomplete` 502; else the person, disabled;
 *  - `POST …/{id}/enable` (no body); `DELETE …/{id}`: one's own 409 `cannot_remove_yourself`, the lock-out, a team's lead 409
 *    `lead_leaves_team`, else the person, removed from the world;
 *  - `GET /v1/admin/people/rows` sends the world's cases with no Author; `PUT /v1/investigations/{case}/author/{account}?as=administrator` is Admin ›
 *    Cases' Change Author since R90, behind `administer_system` (modelled below with the units);
 *    `case_not_found` for a case the world does not hold, 409 `has_an_author` for one with an Author, else 204.
 * A test can make it fail (`people`, `roles`) to show what the page does with a Conduit that does.
 *
 * **Slice AD3b:** the People list's own cases (`admin-people.test.ts`) are served the list's three reads (`GET /v1/admin/people`, `/roles`,
 * `/sign-in`) by the routes' goldens (`../support/goldenConduit.ts`) whenever their world is the goldens'; this fixture still answers
 * their other reads, the worlds no golden holds, and every other Admin test. What it answers that no golden is yet, each a later part's:
 * the writes (the invite, roles, access, disable, enable, remove, naming an Author: a write's golden needs its own synthetic one-time
 * code), `GET /v1/admin/people/rows`, `GET /v1/admin/organisation-arrivals`, `GET /v1/me/rights`, `GET /v1/me`, `GET /v1/handling-scheme`,
 * a person's disable plan, and the guests' setting. Its `BUILT_IN` labels are held to the roles route's own golden by AP2.
 */
import { createServer } from "node:http";
import { withParts } from "@ospreyflow/glass-shared";
import type { IncomingHttpHeaders, IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export interface Reader {
  /** The bearer this person's sessions carry. */
  token: string;
  rights: string[];
  /** Their own clearance and handling codes (`GET /v1/me`); OFFICIAL-SENSITIVE and OPEN when not given. */
  clearance?: string;
  codes?: string[];
  /** Their roles, as `GET /v1/me` names them. */
  roles?: string[];
  /** Their unit (`GET /v1/me`'s `org_unit`); "unit-north" when not given. Admin's case, unit and reach reads are held to it, as the
   *  real routes are (the access pages review M3). */
  unit?: string;
}

/** The reader's unit, as the real principal carries it. */
const unitOfReader = (reader: Reader): string => reader.unit ?? "unit-north";

export interface Account {
  id: string;
  username: string;
  name: string;
  enabled: boolean;
  roles: string[];
  clearance?: string | null;
  org_unit?: string | null;
  /** R92 (0.7.6 item 5.1): every unit, `org_unit` first (`PersonAccount.org_units`). */
  org_units?: string[];
  must_set_password?: boolean;
  system_account?: boolean;
  organisation_linked?: boolean;
  email?: string | null;
  receivable_handling_codes?: string[];
  /** Has signed in at least once; false for an Entra ID person added by object id (`PersonAccount.signed_in`). */
  signed_in?: boolean;
  /** On Entra ID, a guest (B2B) account (`PersonAccount.guest`). */
  guest?: boolean;
  access_read_at?: string | null;
  /** 8.17 (D-165): when they last signed in, by the product's record; null with none (`PersonAccount.last_signed_in`). */
  last_signed_in?: string | null;
  /** Where each value came from, on Entra ID (dfl 025): `entra`, `administrator`, `default` or `none`. */
  clearance_source?: string;
  org_unit_source?: string;
  handling_codes_source?: string;
}

/** What a call to the fixture saw: the headers a browser's request would add are in `headers`, so that a test can show none came. */
export interface Call {
  method: string;
  /** The path and the query, as received. */
  url: string;
  headers: IncomingHttpHeaders;
  /** The body as received (slice AD3d: a test reads what a write sent). */
  body?: string;
}

/** A canned answer in place of the route's own: `status` and `body` (JSON, or text when it is a string). */
export interface Canned {
  status: number;
  body: unknown;
}

export interface AdminConduitOptions {
  readers: Reader[];
  people: Account[];
  /** The organisation's units (R89); left out, every unit the world's people hold. Changed by an add or a removal. */
  units?: string[];
  /** D-191: each unit's display name, by key; a unit not named here shows its key. Changed by `PUT …/display-name`. */
  unit_names?: Record<string, string>;
  /** 0.7.6 item 5.2: an access save not sent with `move_confirmed` is answered 409 `move_needs_confirming` with this preview. */
  move_preview?: Record<string, unknown>;
  /** Admin › Cases' cases (R90), as `GET /v1/admin/cases` sends them; `home` marks a dataset's home case. Changed by Change Author. */
  cases?: { id: string; name: string; unit: string; dataset: { id: string; name: string } | null; authors: { id: string; name: string | null }[]; no_author: boolean; home?: boolean }[];
  /** W11 (0.7.7): the private rules of the world, as `GET /v1/admin/private-rules` sends them, with the unit of each one's case. The
   *  fixture holds each rule's secret `name` and `sentence` as the store does, and never sends them: a page that showed them would be wrong. */
  private_rules?: { rule_id: string; investigation_id: string; case_name: string; owner_id: string; status: "active" | "paused"; paused_at: string | null; unit: string; name: string; sentence: string; owner_name?: string | null; paused_by_name?: string | null }[];
  /** W11: the answer is made to carry each rule's name and sentence too (the real route never does), to prove no page draws them. */
  private_rules_leak?: boolean;
  /** W11: a pause or resume answered as if another administrator got there first ("409") or the rule were gone ("404"), the error's own
   *  message carrying the rule's name, to prove an error body is never drawn. The list the page read first still shows the rule. */
  private_rules_race?: "409" | "404";
  units_answer?: Canned;
  /** W12 (0.7.7): what each person owns, as `GET /v1/admin/people/{id}/ownership` sends it (`PersonOwnership`, with the new counts), by person
   *  id; a person not named here owns nothing (the route answers zeros, never 404). `ownership_answer` is a failing or odd answer instead. */
  ownership?: Record<string, Record<string, unknown>>;
  ownership_answer?: Canned;
  /** W12: what a move touches, as `GET /v1/admin/people/{id}/move?to=` works it out: the units from the person's own and `to`; the cases of the
   *  units joined from `cases` and the datasets from `unit_datasets`; `move_numbers` is the route's `grants_ending` and
   *  `cases_needing_new_author` by person id (the store's own counts, not worked out here). `move_answer` is a failing or odd answer instead. */
  unit_datasets?: Record<string, number>;
  move_numbers?: Record<string, { grants_ending: number; cases_needing_new_author: number }>;
  move_answer?: Canned;
  /** The roles catalogue's custom roles; the built-in roles are the real ones' ids and labels. */
  custom?: { id: string; name: string; rights?: string[] }[];
  /** A failing or odd answer for the people route, given to a reader who holds the right. */
  people_answer?: Canned;
  /** The same for the roles route. */
  roles_answer?: Canned;
  /** The roles route gives no answer: the connection is cut after the person is known and the right is held (the people route answers). */
  roles_no_answer?: boolean;
  /** How people sign in here (`GET /v1/admin/sign-in`): Keycloak by default. */
  sign_in_kind?: "keycloak" | "entra";
  /** The deployment has a mail server: an invite with an email address is delivered by email. */
  mail?: boolean;
  /** A failing or odd answer for `GET /v1/me`, `GET /v1/handling-scheme` or `GET /v1/admin/sign-in`. */
  me_answer?: Canned;
  scheme_answer?: Canned;
  sign_in_answer?: Canned;
  /** The deployment's markings list (ADR-157), in order, retired ones too: the scheme's classifications, each its own label, by
   * default. A clearance given is refused, as `MarkingsView.given_refusal`, when on no list (422) or retired (422). */
  markings?: { code: string; label: string; retired?: boolean }[];
  /** A failing or odd answer for `GET /v1/markings`. */
  markings_answer?: Canned;
  /**
   * The reader's right is withdrawn between the page's reads and its write (the security batch's S8, AD3d): every read is answered,
   * and `PUT …/roles` and `…/access` are refused by the right, as the real route checks it first on each request. The one way a test
   * reaches the write's own 403, which a reader without the right never does (the list read refuses first).
   */
  rights_withdrawn_before_write?: boolean;
  /** On Entra ID, the values Admin › People sets itself (`administrator_sets`). */
  administrator_sets?: string[];
  /** Custom roles that are teams, and who leads or covers each (`role:<id>` → person ids). */
  team_leads?: Record<string, string[]>;
  /** What each person answers for (`DisablePlan`'s items and `not_yet_listed`), by person id. */
  plans?: Record<string, { items: Record<string, unknown>[]; not_yet_listed?: string[] }>;
  /** Recipients the transfer refuses (409 `recipient_refused`). */
  refused_recipients?: string[];
  /** The disable answers 409 `not_in_plan`, as the real check does when a transfer names something the person does not own. */
  not_in_plan?: boolean;
  /** The identity provider does not disable the account after the transfers (502 `disable_incomplete`). */
  disable_incomplete?: boolean;
  /** The cases of the reader's unit with no Author, and the cases that have one (`has_an_author`). */
  without_author?: { investigation_id: string; name: string }[];
  with_author?: string[];
  /** A failing or odd answer for `GET /v1/me/rights`, given to a known reader (slice AD3c). */
  rights_answer?: Canned;
  /** `GET /v1/me/rights` gives no answer: the connection is cut after the person is known. */
  rights_no_answer?: boolean;
  /** The refused organisation arrivals (`GET /v1/admin/organisation-arrivals`, slice AD3e3); none by default. */
  arrivals?: { subject: string; provider_username: string; last_refused: string; attempts: number }[];
  /** People already joined to an organisation account (the link's 409 `already_linked`). */
  linked?: string[];
  /** Whether guest accounts are admitted (Entra ID), and whether turning them off would leave no people manager (409). */
  guests_admitted?: boolean;
  guests_lock_out?: boolean;
  /** The arrivals' and the guests' reads answer 500 (a failed read, said and not left out). */
  sign_in_reads_fail?: boolean;
  /** The reset's delivery on Keycloak: by email when the person has an address and there is a mail server, else a code. */
  /** ADR-052 Amendment 15: the cases removed, each with its unit and when (`GET /v1/admin/cases/removed`). Changed by a removal
   *  (`DELETE /v1/investigations/{id}`) and a restore (`POST /v1/admin/cases/{id}/restore`). */
  removed?: (NonNullable<AdminConduitOptions["cases"]>[number] & { removed_at: string })[];
}

export interface AdminConduit {
  url: string;
  calls: Call[];
  /** W11: each answer sent for the private rules, as text, so a test can prove a planted secret really was sent. */
  privateSent: string[];
  stop(): Promise<void>;
}

/** The labels the real catalogue gives the built-in roles (`BUILT_IN_ROLE_LABELS` in `services/api/app.py`). */
export const BUILT_IN = [
  { id: "analyst", label: "Analyst" },
  { id: "data_engineer", label: "Data Engineer" },
  { id: "osprey-admin", label: "Admin" },
  { id: "reports_viewer", label: "Reports Viewer" },
  { id: "rule_author", label: "Rule author" },
  { id: "super_user", label: "Super user" },
] as const;

/** Each built-in role's rights, as the catalogue sends them (synthetic, in the real rights' names). */
export const BUILT_IN_RIGHTS: Record<string, string[]> = {
  analyst: ["create_case", "read_reports", "record_assessment"],
  data_engineer: ["add_ingest_files", "edit_pipelines", "run_pipelines"],
  "osprey-admin": ["administer_system", "manage_people", "read_audit"],
  reports_viewer: ["read_reports"],
  rule_author: ["author_rules"],
  super_user: ["create_case", "add_ingest_files", "author_rules"],
};
/** The older role names a person may still hold (`schemas.rights.LEGACY_ROLE_RIGHTS`), each with its rights: granted, never offered. */
export const LEGACY_RIGHTS: Record<string, string[]> = {
  source_author: ["edit_pipelines", "verify_pipelines", "add_ingest_files"],
  source_approver: ["publish_pipelines", "schedule_pipelines"],
  loader: ["run_pipelines"],
  compliance: ["read_export_ledger"],
};
/** The rights only their holder may give (`schemas.rights.ADMINISTRATION_RIGHTS`). */
export const ADMINISTRATION = ["administer_system", "manage_people", "operate_schedules", "manage_geospatial", "read_audit", "read_export_ledger", "manage_models"];
/** The synthetic scheme: its classifications, lowest first, and its handling codes. */
export const SCHEME = { classification: ["OFFICIAL", "OFFICIAL-SENSITIVE", "SECRET"], handling_codes: ["OPEN", "RESTRICTED", "PARTNER"] };
/** The one-time code the fixture's identity provider makes: synthetic, and shown once by the page. */
export const ONE_TIME_CODE = "otc-0000-synthetic";

/** The right the three routes ask for, and the refusal's body, as `require_right` words it. */
export const MANAGE_PEOPLE = "manage_people";
/** C3 (the owner's ruling R101): unit removal and every unit's counts. */
export const MANAGE_ORGANISATION = "manage_organisation";
export const REFUSAL = { detail: { error: "right_required", right: MANAGE_PEOPLE } };

/** A person, as `PersonAccount` has them (every field of the model, `packages/schemas/admin.py`): the fields not named take the model's defaults. */
export function account(over: Partial<Account> & Pick<Account, "id" | "username" | "name">): Account {
  return {
    enabled: true,
    roles: [],
    clearance: null,
    org_unit: null,
    email: null,
    receivable_handling_codes: [],
    must_set_password: false,
    system_account: false,
    organisation_linked: false,
    signed_in: true,
    guest: false,
    access_read_at: null,
    last_signed_in: null,
    ...over,
  };
}

export async function adminConduit(options: AdminConduitOptions): Promise<AdminConduit> {
  const calls: Call[] = [];
  const privateSent: string[] = [];
  const server: Server = createServer((req, res) => {
    const url = req.url ?? "/";
    const call: Call = { method: req.method ?? "", url, headers: req.headers };
    calls.push(call);
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      call.body = Buffer.concat(chunks).toString("utf8");
      answer(req, res, url, call.body);
    });
  });
  const answer = (req: IncomingMessage, res: ServerResponse, url: string, text: string): void => {
    const send = (status: number, body: unknown): void => {
      res.statusCode = status;
      if (typeof body === "string") {
        res.setHeader("Content-Type", "text/plain");
        res.end(body);
        return;
      }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(body));
    };
    const path = url.split("?")[0] ?? "";
    // Disable, enable, remove and naming an Author (slice AD3e2): each behind the right, before the routes below.
    const lifecycle = /^\/v1\/admin\/people\/([^/]+?)(?:\/(disable-plan|disable|enable))?$/.exec(path);
    // R90: naming an Author is Admin › Cases' Change Author now, behind `administer_system` (below), no longer People's.
    const author = null as RegExpExecArray | null;
    // The rows path is a person's address too for every method but GET: the real router sends a DELETE there to the removal (catch-up of
    // 29 November 2026; AD3c's AX15).
    if ((lifecycle && (lifecycle[2] !== undefined || req.method === "DELETE")) || author) {
      const allowed = author ? "PUT" : lifecycle?.[2] === "disable-plan" ? "GET" : lifecycle?.[2] === undefined ? "DELETE" : "POST";
      if (req.method !== allowed) return send(405, { detail: "Method Not Allowed" });
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
      const reader = options.readers.find((r) => r.token === token);
      if (!reader) return send(401, { detail: "Not authenticated" });
      if (!reader.rights.includes(MANAGE_PEOPLE)) return send(403, REFUSAL);
      if (author) return nameAuthor(decodeURIComponent(author[1] as string), decodeURIComponent(author[2] as string), send);
      return lifecycleAnswer(decodeURIComponent((lifecycle as RegExpExecArray)[1] as string), (lifecycle as RegExpExecArray)[2], text, reader, send);
    }
    // Who can sign in (slice AD3e3): the reset, the arrivals and their join, the guests' setting and the add by object id.
    const reset = /^\/v1\/admin\/people\/([^/]+)\/reset-sign-in$/.exec(path);
    const link = /^\/v1\/admin\/people\/([^/]+)\/organisation-link$/.exec(path);
    const signInRoutes: Record<string, string[]> = { "/v1/admin/organisation-arrivals": ["GET"], "/v1/admin/sign-in/guests": ["GET", "PUT"], "/v1/admin/people/by-object-id": ["POST"] };
    if (reset || link || signInRoutes[path]) {
      const allowed = reset || link ? ["POST"] : (signInRoutes[path] as string[]);
      if (!allowed.includes(req.method ?? "")) return send(405, { detail: "Method Not Allowed" });
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
      const reader = options.readers.find((r) => r.token === token);
      if (!reader) return send(401, { detail: "Not authenticated" });
      if (!reader.rights.includes(MANAGE_PEOPLE)) return send(403, REFUSAL);
      const entra = (options.sign_in_kind ?? "keycloak") === "entra";
      let sent: Record<string, unknown> = {};
      if (req.method !== "GET" && text !== "") {
        try {
          const parsed: unknown = JSON.parse(text);
          if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return send(422, { detail: [{ type: "model_attributes_type", loc: ["body"] }] });
          sent = parsed as Record<string, unknown>;
        } catch {
          return send(422, { detail: [{ type: "json_invalid", loc: ["body", 0] }] });
        }
      }
      if (req.method === "GET" && options.sign_in_reads_fail === true) return send(500, { detail: "Internal Server Error" });
      if (path === "/v1/admin/organisation-arrivals") return send(200, entra ? [] : (options.arrivals ?? []));
      if (path === "/v1/admin/sign-in/guests") {
        if (!entra) return send(409, { detail: { error: "not_entra", detail: "guests are admitted only where people sign in with Entra ID; this deployment signs in with Keycloak" } });
        if (req.method === "GET") return send(200, { admitted: options.guests_admitted ?? false, changed_by: "someone-synthetic", changed_at: "2026-11-01T09:00:00Z" });
        // `GuestSignInInput`, `extra="forbid"`: exactly `admitted`, a boolean.
        if (Object.keys(sent).some((k) => k !== "admitted")) return send(422, { detail: [{ type: "extra_forbidden", loc: ["body", Object.keys(sent).find((k) => k !== "admitted")] }] });
        if (typeof sent["admitted"] !== "boolean") return send(422, { detail: [{ type: "bool_type", loc: ["body", "admitted"] }] });
        if (sent["admitted"] === false && options.guests_lock_out === true) return send(409, { error: "locks_out_administrators", detail: "No guest may be the last who can manage people: that would leave nobody who can sign in and manage people." });
        options.guests_admitted = sent["admitted"];
        return send(200, { admitted: sent["admitted"], changed_by: "someone-synthetic", changed_at: "2026-11-29T09:00:00Z" });
      }
      if (path === "/v1/admin/people/by-object-id") {
        if (!entra) return send(409, { error: "not_entra", detail: "People are invited on this deployment; adding by Entra object id is for Entra ID sign-in only." });
        const objectId = sent["object_id"];
        if (typeof objectId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(objectId)) return send(422, { detail: [{ type: "string_pattern_mismatch", loc: ["body", "object_id"] }] });
        if (options.people.some((p) => p.id === objectId)) return send(409, { error: "person_exists", detail: "That person is already in People." });
        const person = account({ id: objectId, username: `${objectId.slice(0, 8)}@example.test`, name: "", roles: [], signed_in: false });
        options.people.push(person);
        return send(201, person);
      }
      const id = decodeURIComponent(((reset ?? link) as RegExpExecArray)[1] as string);
      const person = options.people.find((p) => p.id === id);
      if (reset) {
        if (entra) return send(409, { error: "entra_holds_accounts", detail: "A sign-in is reset in Entra ID. Entra ID holds the accounts." });
        if (!person) return send(502, { error: "identity_provider_refused", detail: "no such person" });
        // The route takes no body.
        if (person.email && options.mail === true) return send(200, { person, delivery: "email", one_time_code: null });
        return send(200, { person, delivery: "one_time_code", one_time_code: ONE_TIME_CODE });
      }
      // The link: `OrganisationLinkInput` (subject, 1 to 255 characters), then the identity provider's refusals in words.
      const subject = sent["subject"];
      if (typeof subject !== "string" || subject.length < 1 || subject.length > 255) return send(422, { detail: [{ type: "missing", loc: ["body", "subject"] }] });
      if (Object.keys(sent).some((k) => k !== "subject")) return send(500, { detail: "the fixture saw a field the model does not hold" });
      if (entra) return send(409, { error: "entra_holds_accounts", detail: "There is no organisation account to join. Entra ID holds the accounts." });
      if (!person) return send(502, { error: "identity_provider_refused", detail: "no such person" });
      if (person.system_account === true) return send(409, { error: "not_a_person", detail: `${person.username} is an account the service itself uses, not a person's; it cannot be joined to an organisation account.` });
      if ((options.linked ?? []).includes(id)) return send(409, { error: "already_linked", detail: `${person.username} is already joined to an organisation account. One account on this service is joined to one organisation account.` });
      if (!(options.arrivals ?? []).some((a) => a.subject === subject)) return send(409, { error: "no_such_arrival", detail: "No refused organisation sign-in holds that id." });
      options.arrivals = (options.arrivals ?? []).filter((a) => a.subject !== subject);
      return send(200, person);
    }
    // A person's roles or access (slice AD3e1): served by PUT alone, behind the right, before the routes below.
    const personWrite = /^\/v1\/admin\/people\/([^/]+)\/(roles|access)$/.exec(path);
    if (personWrite && personWrite[1] !== "rows") {
      if (req.method !== "PUT") return send(405, { detail: "Method Not Allowed" });
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
      const reader = options.readers.find((r) => r.token === token);
      if (!reader) return send(401, { detail: "Not authenticated" });
      if (!reader.rights.includes(MANAGE_PEOPLE) || options.rights_withdrawn_before_write === true) return send(403, REFUSAL);
      let sent: Record<string, unknown>;
      try {
        const parsed: unknown = JSON.parse(text);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return send(422, { detail: [{ type: "model_attributes_type", loc: ["body"] }] });
        sent = parsed as Record<string, unknown>;
      } catch {
        return send(422, { detail: [{ type: "json_invalid", loc: ["body", 0] }] });
      }
      if (personWrite[2] === "access" && options.move_preview !== undefined && sent["move_confirmed"] !== true) {
        return send(409, { detail: { error: "move_needs_confirming", message: "Check what it touches, then confirm.", preview: options.move_preview } });
      }
      return personWrite[2] === "roles" ? setRoles(decodeURIComponent(personWrite[1] as string), sent, reader, send) : setAccess(decodeURIComponent(personWrite[1] as string), sent, reader, send);
    }
    const get: Record<string, (reader: Reader) => void> = {
      "/v1/me": (reader) =>
        options.me_answer
          ? send(options.me_answer.status, options.me_answer.body)
          : send(200, { id: `id-${reader.token.slice(0, 6)}`, clearance: reader.clearance ?? "OFFICIAL-SENSITIVE", org_unit: unitOfReader(reader), roles: reader.roles ?? [], receivable_handling_codes: reader.codes ?? ["OPEN"] }),
      "/v1/handling-scheme": () =>
        options.scheme_answer
          ? send(options.scheme_answer.status, options.scheme_answer.body)
          : send(200, { name: "synthetic-scheme", classification: SCHEME.classification, handling_codes: Object.fromEntries(SCHEME.handling_codes.map((c) => [c, {}])), action_codes: {}, sanitisation_codes: {} }),
      "/v1/markings": (reader) => {
        if (options.markings_answer) return send(options.markings_answer.status, options.markings_answer.body);
        const own = reader.clearance ?? "OFFICIAL-SENSITIVE";
        const top = markingOrder().indexOf(own);
        const offered = top < 0 ? [] : markingList().slice(0, top + 1).filter((m) => m.retired !== true);
        return send(200, { markings: offered.map((m) => ({ code: m.code, label: m.label })) });
      },
      "/v1/admin/sign-in": () =>
        options.sign_in_answer ? send(options.sign_in_answer.status, options.sign_in_answer.body) : send(200, { kind: options.sign_in_kind ?? "keycloak", administrator_sets: options.administrator_sets ?? [] }),
      "/v1/me/rights": (reader) =>
        options.rights_no_answer === true ? req.socket.destroy() : send(options.rights_answer?.status ?? 200, options.rights_answer?.body ?? { rights: withParts(reader.rights).sort() }),
      // Admin › People's Filter and order (`list_people_route`): a status or an order the route does not take, or a value over 200
      // characters, is its 422, as FastAPI's validation answers; the answer is the world's people as given (the test sets what comes back).
      "/v1/admin/people": () => {
        const query = new URLSearchParams(url.split("?")[1] ?? "");
        const status = query.get("status");
        const order = query.get("order");
        const tooLong = [...query.values()].some((v) => v.length > 200);
        if ((status !== null && !["active", "invited", "disabled"].includes(status)) || (order !== null && !["username", "name"].includes(order)) || tooLong)
          return send(422, { detail: [{ type: "literal_error", loc: ["query", status !== null ? "status" : "order"], msg: "Input should be valid" }] });
        // D-192: each person's clearance said retired, with its label, where the markings list has retired it (the route fills it).
        const withRetired = options.people.map((person) => {
          const marking = markingList().find((m) => m.code === person.clearance);
          return marking?.retired === true ? { ...person, clearance_retired: true, clearance_label: marking.label } : person;
        });
        return send(options.people_answer?.status ?? 200, options.people_answer?.body ?? withRetired);
      },
      "/v1/admin/people/rows": () => send(200, { rows: [], without_author: options.without_author ?? [] }),
      "/v1/admin/roles": () =>
        options.roles_no_answer === true
          ? req.socket.destroy()
          : send(options.roles_answer?.status ?? 200, options.roles_answer?.body ?? {
          built_in: BUILT_IN.map((role) => ({ ...role, rights: BUILT_IN_RIGHTS[role.id] ?? [], gives: [] })),
          custom: (options.custom ?? []).map((role) => ({ ...role, version: 1, rights: role.rights ?? [], changed_by: "someone", changed_at: "2026-11-01T09:00:00Z", holders: 0, team: null })),
        }),
    };
    // The methods each path serves, and for a POST the fields its body model requires (`InviteInput`, `CustomRoleInput`).
    const methods: Record<string, string[]> = {
      "/v1/admin/people": ["GET", "POST"],
      "/v1/admin/people/rows": ["GET"],
      "/v1/admin/roles": ["GET", "POST"],
      "/v1/me/rights": ["GET"],
      "/v1/me": ["GET"],
      "/v1/handling-scheme": ["GET"],
      "/v1/markings": ["GET"],
      "/v1/admin/sign-in": ["GET"],
    };
    // In pydantic's order: the parent model's fields first (`AccessInput`: clearance, org_unit), then `InviteInput`'s own (username).
    const required: Record<string, string[]> = { "/v1/admin/people": ["clearance", "org_unit", "username"], "/v1/admin/roles": ["name", "rights"] };
    // The router answers first, as FastAPI's does: a route it has not is 404 and a method the route does not serve is 405, for anyone.
    // R89 and R90 (ADR-145 Amendment 21, ADR-052 Amendment 13): the organisation's units and a person's reach, each a GET behind
    // `manage_people` after the bearer, as the routes are (`list_units_route`, `person_reach_route`). The units are the world's
    // `units`, else every unit its people hold; a person's reach is their unit, whether it is listed, no dataset, what their roles do
    // with cases, their clearance and codes. A person the world does not hold is the route's 404.
    const reachOf = /^\/v1\/admin\/people\/([^/]+)\/reach$/.exec(path);
    const oneUnit = /^\/v1\/admin\/units\/([^/]+)$/.exec(path);
    // D-191: `name_unit_route`, behind Manage the organisation then Manage people; 404 a unit not listed; 422 too long; 409 another unit's
    // key or display name (ignoring case and spacing); blank clears it.
    const unitName = /^\/v1\/admin\/units\/([^/]+)\/display-name$/.exec(path);
    if (unitName) {
      if (req.method !== "PUT") return send(405, { detail: "Method Not Allowed" });
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
      const reader = options.readers.find((r) => r.token === token);
      if (!reader) return send(401, { detail: "Not authenticated" });
      if (!reader.rights.includes(MANAGE_ORGANISATION)) return send(403, { detail: { error: "right_required", right: MANAGE_ORGANISATION } });
      if (!reader.rights.includes(MANAGE_PEOPLE)) return send(403, REFUSAL);
      const listed = options.units ?? [...new Set(options.people.map((p) => p.org_unit).filter((u): u is string => typeof u === "string" && u !== ""))].sort();
      const name = decodeURIComponent(unitName[1] as string);
      let given: unknown;
      try {
        given = JSON.parse(text);
      } catch {
        return send(422, { detail: [{ type: "json_invalid", loc: ["body", 0] }] });
      }
      const typed = typeof given === "object" && given !== null ? (given as Record<string, unknown>)["display_name"] : undefined;
      if (typeof typed !== "string") return send(422, { detail: [{ type: "missing", loc: ["body", "display_name"] }] });
      if (!listed.includes(name)) return send(404, { detail: { error: "unit_not_found", message: `${name} is not on the list` } });
      const clean = typed.split(/\s+/).filter(Boolean).join(" ");
      if (clean.length > 80) return send(422, { detail: { error: "unit_name", message: "A unit's display name must be 80 characters or fewer" } });
      const key = (n: string): string => n.split(/\s+/).filter(Boolean).join(" ").toLowerCase();
      const names = options.unit_names ?? {};
      const taken = clean === "" ? undefined : listed.find((u) => u !== name && (key(u) === key(clean) || key(names[u] ?? "") === key(clean)));
      if (taken !== undefined) return send(409, { detail: { error: "unit_taken", message: `${taken} is already called ${clean}` } });
      const next = { ...names };
      if (clean === "") delete next[name];
      else next[name] = clean;
      options.unit_names = next;
      return send(200, { name, display_name: clean === "" ? null : clean, added_at: "2026-12-05T12:00:00Z", added_by: "admin" });
    }
    // P1 (0.7.7; ADR-145 Amendment 30): Admin › Cases reaches the case's own routes, saying `as=administrator`
    // (`_author_or_unit_administrator`: `administer_system`, then the case by its unit alone, else 404 `case_not_found`).
    const actingAs = new URL(url, "http://fake").searchParams.get("as");
    const changeAuthor = actingAs === "administrator" ? /^\/v1\/investigations\/([^/]+)\/author\/([^/]+)$/.exec(path) : null;
    const candidatesOf = actingAs === "administrator" ? /^\/v1\/investigations\/([^/]+)\/author-candidates$/.exec(path) : null;
    // R90: Admin › Cases (`administer_system`): every case of the administrator's unit, its Change Author choice (the people of the
    // case's unit who may be its Author, by id and name, besides its Author) and Change Author, with the routes' refusals in their order;
    // another unit's case is the missing case's 404 (the access pages review M1 and M3).
    // ADR-052 Amendment 15 (D-151): a case removed (`admin_remove_case_route`: the bearer, `remove_case`, then the store's own who, an
    // Author or the unit's administrator, else the missing case's 404; a home case 409), the unit's removed cases (`administer_system`,
    // then none to anyone but the unit's administrator) and a restore (`administer_system`, then the store's one 404 for anything but a
    // case of the administrator's unit removed in the last 30 days).
    // P1: *Remove the case* is the case's own `DELETE /v1/investigations/{id}` (`remove_case`, then its Author or the
    // administrator of its unit through the safety net, else the missing case's 404; a home case 409).
    const removeCase = req.method === "DELETE" ? /^\/v1\/investigations\/([^/]+)$/.exec(path) : null;
    const restoreCase = /^\/v1\/admin\/cases\/([^/]+)\/restore$/.exec(path);
    if (path === "/v1/admin/cases/removed" || removeCase || restoreCase) {
      const wanted = removeCase ? "DELETE" : restoreCase ? "POST" : "GET";
      if (req.method !== wanted) return send(405, { detail: "Method Not Allowed" });
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
      const reader = options.readers.find((r) => r.token === token);
      if (!reader) return send(401, { detail: "Not authenticated" });
      // S1 (0.7.7): the removed cases and a restore ask administer_system's part for Cases, manage_cases, the reader's rights
      // read as the Conduit reads them.
      const right = removeCase ? "remove_case" : "manage_cases";
      if (!withParts(reader.rights).includes(right)) return send(403, { detail: { error: "right_required", right } });
      const unitAdmin = (reader.roles ?? []).includes("osprey-admin");
      const unit = unitOfReader(reader);
      options.removed = options.removed ?? [];
      const restorable = options.removed.filter((c) => unitAdmin && c.unit === unit && Date.now() - Date.parse(c.removed_at) <= 30 * 86400000);
      if (path === "/v1/admin/cases/removed")
        return send(200, restorable.map((c) => ({ id: c.id, name: c.name, removed_at: c.removed_at, restorable_until: new Date(Date.parse(c.removed_at) + 30 * 86400000).toISOString() })));
      const id = decodeURIComponent(((removeCase ?? restoreCase) as RegExpExecArray)[1] as string);
      if (restoreCase) {
        const back = restorable.find((c) => c.id === id);
        if (back === undefined) return send(404, { detail: { error: "case_not_found" } });
        options.removed = options.removed.filter((c) => c.id !== id);
        const { removed_at: _gone, ...row } = back;
        (options.cases = options.cases ?? []).push(row);
        return send(204, "");
      }
      const found = (options.cases ?? []).find((c) => c.id === id && c.unit === unit && (unitAdmin || c.authors.some((a) => a.id === `id-${reader.token.slice(0, 6)}`)));
      if (found === undefined) return send(404, { detail: { error: "investigation_not_found" } });
      if (found.home) return send(409, { detail: { error: "home_case_kept", message: "this is its dataset's home case" } });
      options.cases = (options.cases ?? []).filter((c) => c.id !== id);
      options.removed.push({ ...found, removed_at: new Date().toISOString() });
      return send(204, "");
    }
    // W11 (0.7.7; ADR-146 Amendment 10): the private rules of the administrator's unit (S1: `manage_private_rules`, administer_system's
    // part, the reader's rights read as the Conduit reads them); a rule of another unit, or one
    // already as asked, is the store's own answer (404 `rule_not_found`; 409 for one already in the state asked). Never a rule's name or sentence.
    // W12 (0.7.7): the two answers that grew, as `person_ownership_route` (`manage_people`) and `person_move_preview_route`
    // (`manage_organisation`, before the query is read: `to` is required, 422; each unit must be on the list, 422 `unit_not_on_the_list`;
    // then the person, 404 `person_not_found`). Both GET alone, and neither writes.
    const ownsOf = /^\/v1\/admin\/people\/([^/]+)\/ownership$/.exec(path);
    const moveOf = /^\/v1\/admin\/people\/([^/]+)\/move$/.exec(path);
    if (ownsOf || moveOf) {
      if (req.method !== "GET") return send(405, { detail: "Method Not Allowed" });
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
      const reader = options.readers.find((r) => r.token === token);
      if (!reader) return send(401, { detail: "Not authenticated" });
      const needed = moveOf ? MANAGE_ORGANISATION : MANAGE_PEOPLE;
      if (!reader.rights.includes(needed)) return send(403, { detail: { error: "right_required", right: needed } });
      const id = decodeURIComponent(((ownsOf ?? moveOf) as RegExpExecArray)[1] as string);
      if (ownsOf) {
        if (options.ownership_answer) return send(options.ownership_answer.status, options.ownership_answer.body);
        return send(200, options.ownership?.[id] ?? { person: id, items: [], counts: {}, withheld: false, not_yet_listed: ["promotions waiting for review"], only_author_cases: 0, only_author_home_cases: 0, pipeline_schedules: 0, list_schedules: 0, other_unit: false });
      }
      const to = new URL(url, "http://fixture").searchParams.getAll("to");
      if (to.length === 0 || to.length > 20 || to.some((u) => u === "")) return send(422, { detail: [{ type: "missing", loc: ["query", "to"] }] });
      const listed = options.units ?? [...new Set(options.people.map((p) => p.org_unit).filter((u): u is string => typeof u === "string" && u !== ""))].sort();
      const off = to.find((u) => !listed.includes(u));
      if (off !== undefined) return send(422, { detail: { error: "unit_not_on_the_list", message: `${off} is not one of the organisation's units` } });
      const who = options.people.find((p) => p.id === id);
      if (who === undefined) return send(404, { detail: { error: "person_not_found" } });
      if (options.move_answer) return send(options.move_answer.status, options.move_answer.body);
      const before = who.org_units ?? (who.org_unit ? [who.org_unit] : []);
      const after = [...new Set(to)];
      const joined = after.filter((u) => !before.includes(u));
      const numbers = options.move_numbers?.[id] ?? { grants_ending: 0, cases_needing_new_author: 0 };
      return send(200, {
        units_before: before,
        units_after: after,
        units_left: before.filter((u) => !after.includes(u)),
        units_joined: joined,
        grants_ending: numbers.grants_ending,
        joined_cases: joined.reduce((n, u) => n + (options.cases ?? []).filter((c) => c.unit === u).length, 0),
        joined_datasets: joined.reduce((n, u) => n + (options.unit_datasets?.[u] ?? 0), 0),
        cases_needing_new_author: numbers.cases_needing_new_author,
      });
    }
    const ruleStep = /^\/v1\/admin\/private-rules\/([^/]+)\/(pause|resume)$/.exec(path);
    if (path === "/v1/admin/private-rules" || ruleStep) {
      if (req.method !== (ruleStep ? "POST" : "GET")) return send(405, { detail: "Method Not Allowed" });
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
      const reader = options.readers.find((r) => r.token === token);
      if (!reader) return send(401, { detail: "Not authenticated" });
      if (!withParts(reader.rights).includes("manage_private_rules")) return send(403, { detail: { error: "right_required", right: "manage_private_rules" } });
      const shown = (r: NonNullable<AdminConduitOptions["private_rules"]>[number]): Record<string, unknown> => ({ rule_id: r.rule_id, investigation_id: r.investigation_id, case_name: r.case_name, owner_id: r.owner_id, status: r.status, paused_at: r.paused_at, ...(r.owner_name !== undefined ? { owner_name: r.owner_name } : {}), paused_by_name: r.status === "paused" ? (r.paused_by_name ?? null) : null, ...(options.private_rules_leak ? { name: r.name, sentence: r.sentence } : {}) });
      const mine = (options.private_rules ?? []).filter((r) => r.unit === unitOfReader(reader));
      const say = (status: number, body: unknown): void => {
        privateSent.push(JSON.stringify(body));
        send(status, body);
      };
      if (!ruleStep) return say(200, { rules: mine.map(shown) });
      if (options.private_rules_race) {
        const secret = (mine[0] as { name: string }).name;
        return say(Number(options.private_rules_race), { detail: { error: options.private_rules_race === "409" ? "rule_already" : "rule_not_found", message: secret } });
      }
      const found = mine.find((r) => r.rule_id === decodeURIComponent(ruleStep[1] as string));
      if (found === undefined) return send(404, { detail: { error: "rule_not_found" } });
      const to = ruleStep[2] === "pause" ? "paused" : "active";
      if (found.status === to) return send(409, { detail: { error: "rule_already", message: "already" } });
      found.status = to;
      found.paused_at = to === "paused" ? "2026-12-22T10:00:00Z" : null;
      return send(200, shown(found));
    }
    if (path === "/v1/admin/cases" || changeAuthor || candidatesOf) {
      if (req.method !== (changeAuthor ? "PUT" : "GET")) return send(405, { detail: "Method Not Allowed" });
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
      const reader = options.readers.find((r) => r.token === token);
      if (!reader) return send(401, { detail: "Not authenticated" });
      // S1 (0.7.7): Admin › Cases' routes ask administer_system's part for them, manage_cases (`_as_part`).
      if (!withParts(reader.rights).includes("manage_cases")) return send(403, { detail: { error: "right_required", right: "manage_cases" } });
      const cases = (options.cases ?? []).filter((c) => c.unit === unitOfReader(reader));
      const mayBeAuthor = (p: Account, unit: string): boolean =>
        p.enabled && p.org_unit === unit && (p.roles.includes("analyst") || p.roles.includes("data_engineer"));
      if (path === "/v1/admin/cases") return send(200, cases.map((c) => ({ ...c, authors: c.authors.map((a) => ({ ...a })) })));
      const found = cases.find((c) => c.id === decodeURIComponent(((changeAuthor ?? candidatesOf) as RegExpExecArray)[1] as string));
      if (found === undefined) return send(404, { detail: { error: "case_not_found" } });
      if (candidatesOf) {
        const authors = new Set(found.authors.map((a) => a.id));
        return send(200, options.people
          .filter((p) => mayBeAuthor(p, found.unit) && !authors.has(p.id))
          .map((p) => ({ id: p.id, name: p.name }))
          .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)));
      }
      if (!changeAuthor) return send(405, { detail: "Method Not Allowed" });
      if (found.home) return send(409, { detail: { error: "home_case_kept", message: "this is the case for its dataset" } });
      const account = decodeURIComponent(changeAuthor[2] as string);
      const who = options.people.find((p) => p.id === account);
      const works = who !== undefined && mayBeAuthor(who, found.unit);
      if (!works || who === undefined) return send(409, { detail: { error: "cannot_be_the_author", message: `${account} can't be this case's Author: its Author is an Analyst in ${found.unit} who can sign in` } });
      found.authors = [{ id: account, name: who.name }];
      found.no_author = false;
      return send(204, "");
    }
    // R89: a unit added (POST, 201; 409 `unit_taken` ignoring case and spacing; 422 a blank name) or removed (DELETE, 204; 409
    // `unit_not_empty` while a person belongs to it; 404 one not listed), each behind `manage_people`.
    if ((path === "/v1/admin/units" && req.method === "POST") || oneUnit) {
      if (oneUnit && req.method !== "DELETE") return send(405, { detail: "Method Not Allowed" });
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
      const reader = options.readers.find((r) => r.token === token);
      if (!reader) return send(401, { detail: "Not authenticated" });
      // C3 (R101): a removal is judged by Manage the organisation first, then Manage people, as `remove_unit_route` declares them.
      // ADR-145 Amendment 25 (R126): and an add too, as `add_unit_route` declares it.
      if (!reader.rights.includes(MANAGE_ORGANISATION)) return send(403, { detail: { error: "right_required", right: MANAGE_ORGANISATION } });
      if (!reader.rights.includes(MANAGE_PEOPLE)) return send(403, REFUSAL);
      options.units = options.units ?? [...new Set(options.people.map((p) => p.org_unit).filter((u): u is string => typeof u === "string" && u !== ""))].sort();
      const key = (n: string): string => n.split(/\s+/).filter(Boolean).join(" ").toLowerCase();
      if (oneUnit) {
        const name = decodeURIComponent(oneUnit[1] as string);
        if (!options.units.includes(name)) return send(404, { detail: { error: "unit_not_found", message: `${name} is not on the list` } });
        if (options.people.some((p) => p.org_unit === name) || (options.cases ?? []).some((c) => c.unit === name)) return send(409, { detail: { error: "unit_not_empty", message: `${name} can be removed only when no person, dataset or case belongs to it` } });
        options.units = options.units.filter((u) => u !== name);
        return send(204, "");
      }
      let given: unknown;
      try {
        given = JSON.parse(text);
      } catch {
        return send(422, { detail: [{ type: "json_invalid", loc: ["body", 0] }] });
      }
      const name = typeof given === "object" && given !== null ? (given as Record<string, unknown>)["name"] : undefined;
      if (typeof name !== "string") return send(422, { detail: [{ type: "missing", loc: ["body", "name"] }] });
      const clean = name.split(/\s+/).filter(Boolean).join(" ");
      if (clean === "") return send(422, { detail: { error: "unit_name", message: "Enter the unit's name" } });
      const held = options.units.find((u) => key(u) === key(clean));
      if (held !== undefined) return send(409, { detail: { error: "unit_taken", message: `${held} is already on the list` } });
      options.units = [...options.units, clean].sort();
      return send(201, { name: clean, added_at: "2026-12-05T12:00:00Z", added_by: "admin" });
    }
    if (path === "/v1/admin/units" || reachOf) {
      if (req.method !== "GET") return send(405, { detail: "Method Not Allowed" });
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
      const reader = options.readers.find((r) => r.token === token);
      if (!reader) return send(401, { detail: "Not authenticated" });
      if (!reader.rights.includes(MANAGE_PEOPLE)) return send(403, REFUSAL);
      const listed = options.units ?? [...new Set(options.people.map((p) => p.org_unit).filter((u): u is string => typeof u === "string" && u !== ""))].sort();
      if (path === "/v1/admin/units") {
        if (options.units_answer) return send(options.units_answer.status, options.units_answer.body);
        return send(200, {
          // Review S1: only the administrator's own unit is counted; another unit is named, its counts null. A holder of Manage the
          // organisation sees every unit counted (C3, R101).
          units: listed.map((name) => name === unitOfReader(reader) || reader.rights.includes(MANAGE_ORGANISATION)
            ? { name, display_name: options.unit_names?.[name] ?? name, people: options.people.filter((p) => p.org_unit === name).length, datasets: 0, cases: (options.cases ?? []).filter((c) => c.unit === name).length }
            : { name, display_name: options.unit_names?.[name] ?? name, people: null, datasets: null, cases: null }),
          not_on_the_list: options.people.filter((p) => !listed.includes(p.org_unit ?? "")).map((p) => ({ id: p.id, name: p.name, unit: p.org_unit ?? null })),
        });
      }
      const who = options.people.find((p) => p.id === decodeURIComponent((reachOf as RegExpExecArray)[1] as string));
      // Another unit's person is the missing person's 404 (`person_reach_route`).
      if (who === undefined || who.org_unit !== unitOfReader(reader)) return send(404, { detail: { error: "person_not_found" } });
      const works = who.roles.includes("analyst") || who.roles.includes("data_engineer");
      return send(200, {
        unit: who.org_unit ?? null,
        unit_on_the_list: listed.includes(who.org_unit ?? ""),
        datasets: [],
        cases: works ? "works" : who.roles.includes("reports_viewer") ? "reads" : "none",
        clearance: who.clearance ?? null,
        handling_codes: [...(who.receivable_handling_codes ?? [])],
      });
    }
    // A person's own address (one path segment after `/v1/admin/people/`) serves DELETE, and a DELETE on the rows path is that route too.
    const person = /^\/v1\/admin\/people\/([^/]+)$/.exec(path);
    const removal = person !== null && (path !== "/v1/admin/people/rows" || req.method === "DELETE");
    const served = removal ? ["DELETE"] : methods[path];
    if (!served) return send(404, { detail: "Not Found" });
    if (!served.includes(req.method ?? "")) return send(405, { detail: "Method Not Allowed" });
    // Then the route's dependencies, in order: who the bearer is, and the right, before the route does anything else.
    const header = req.headers["authorization"];
    const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
    const reader = options.readers.find((r) => r.token === token);
    if (!reader) return send(401, { detail: "Not authenticated" });
    // The rights, the person and the scheme take the principal alone; every admin route asks for the right to manage people first.
    if (!["/v1/me/rights", "/v1/me", "/v1/handling-scheme", "/v1/markings"].includes(path) && !reader.rights.includes(MANAGE_PEOPLE)) return send(403, REFUSAL);
    if (removal) {
      const id = decodeURIComponent((person as RegExpExecArray)[1] as string);
      if (!options.people.some((p) => p.id === id)) return send(502, { error: "identity_provider_refused", detail: "no such person" });
      return send(500, { detail: "the fixture Conduit does not model a successful write" });
    }
    if (req.method === "GET") return (get[path] as (reader: Reader) => void)(reader);
    if (req.method === "POST") {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        return send(422, { detail: [{ type: "json_invalid", loc: ["body", 0], msg: "JSON decode error", input: {} }] });
      }
      const sent = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
      const missing = (required[path] ?? []).filter((field) => !(field in sent));
      if (missing.length > 0) return send(422, { detail: missing.map((field) => ({ type: "missing", loc: ["body", field], msg: "Field required", input: sent })) });
      if (path === "/v1/admin/people") return invite(sent, reader, send);
    }
    // A write that would succeed: not modelled (see the head of this file).
    return send(500, { detail: "the fixture Conduit does not model a successful write" });
  };
  const rightsFor = (roles: readonly string[]): Set<string> =>
    new Set(roles.flatMap((r) => BUILT_IN_RIGHTS[r] ?? LEGACY_RIGHTS[r] ?? (r.startsWith("right:") ? [r.slice(6)] : r.startsWith("role:") ? (options.custom ?? []).find((c) => `role:${c.id}` === r)?.rights ?? [] : [])));
  const setRoles = (id: string, sent: Record<string, unknown>, reader: Reader, send: (status: number, body: unknown) => void): void => {
    const roles = sent["roles"];
    if (!Array.isArray(roles) || !roles.every((r) => typeof r === "string") || roles.length > 64) return send(422, { detail: [{ type: "list_type", loc: ["body", "roles"] }] });
    const notRoles = (roles as string[]).filter((r) => !(r in BUILT_IN_RIGHTS) && !(r in LEGACY_RIGHTS) && !r.startsWith("right:") && !r.startsWith("role:"));
    if (notRoles.length > 0) return send(422, { error: "not_allowed", detail: `not a role or right this deployment grants: ${notRoles.join(", ")}` });
    const missing = (roles as string[]).filter((r) => r.startsWith("role:") && !(options.custom ?? []).some((c) => `role:${c.id}` === r));
    if (missing.length > 0) return send(422, { detail: `no such custom role: ${missing.join(", ")}` });
    const before = options.people.find((p) => p.id === id);
    if (!before) return send(404, { detail: { error: "no_such_person" } });
    const had = rightsFor(before.roles);
    const given = [...rightsFor(roles as string[])].filter((r) => !had.has(r));
    const beyond = given.filter((r) => ADMINISTRATION.includes(r) && !reader.rights.includes(r)).sort();
    // 066: `watch_ask` is never given to oneself, by any role or single grant (`custom_roles.refuse_watch_ask_to_yourself`).
    // Per road, not the net set: a role or single grant that confers it, added to one's own roles, whether or not it is held another way.
    const roads = (rs: string[]): Set<string> => new Set(rs.filter((r) => r === "right:watch_ask" || (r.startsWith("role:") && ((options.custom ?? []).find((c) => `role:${c.id}` === r)?.rights ?? []).includes("watch_ask"))));
    const addedRoad = [...roads(roles as string[])].some((r) => !roads(before.roles).has(r));
    if (addedRoad && id === `id-${reader.token.slice(0, 6)}`) return send(409, { detail: { error: "not_to_yourself", message: "You may give See and manage Ask AI's safeguards to others, not to yourself." } });
    if (beyond.length > 0) return send(409, { detail: { error: "beyond_your_rights", message: `you cannot give a right you do not hold: ${beyond.join(", ")}`, rights: beyond } });
    const teams = Object.keys(options.team_leads ?? {});
    if (before.system_account === true && (roles as string[]).some((r) => teams.includes(r))) return send(409, { detail: { error: "service_account", message: "a service account is never a team member" } });
    const leaving = before.roles.filter((r) => r.startsWith("role:") && !(roles as string[]).includes(r));
    const led = leaving.find((r) => (options.team_leads?.[r] ?? []).includes(id));
    if (led) return send(409, { detail: { error: "lead_leaves_team", message: `${before.name} is the lead or cover of ${led}: hand the lead over, or end the cover, before taking the team's role away` } });
    const after = options.people.map((p) => (p.id === id ? { ...p, roles: roles as string[] } : p));
    if (!after.some((p) => p.enabled && p.signed_in !== false && p.system_account !== true && rightsFor(p.roles).has(MANAGE_PEOPLE))) {
      return send(409, { detail: { error: "locks_out_administrators", message: "this would leave nobody able to manage people: keep manage_people with at least one enabled person who has signed in" } });
    }
    before.roles = roles as string[];
    return send(200, before);
  };
  const managersLeft = (people: Account[]): boolean =>
    people.some((p) => p.enabled && p.signed_in !== false && p.system_account !== true && rightsFor(p.roles).has(MANAGE_PEOPLE));
  const lifecycleAnswer = (id: string, verb: string | undefined, text: string, reader: Reader, send: (status: number, body: unknown) => void): void => {
    const self = `id-${reader.token.slice(0, 6)}`;
    const person = options.people.find((p) => p.id === id);
    const plan = options.plans?.[id] ?? { items: [], not_yet_listed: [] };
    if (verb === "disable-plan") {
      if (!person) return send(404, { error: "no_such_person", detail: "no such person" });
      return send(200, { person: id, items: plan.items, not_yet_listed: plan.not_yet_listed ?? [] });
    }
    if (verb === "enable") {
      if (!person) return send(404, { error: "no_such_person", detail: "no such person" });
      person.enabled = true;
      return send(200, person);
    }
    if (verb === "disable") {
      if (id === self) return send(409, { detail: { error: "cannot_disable_yourself" } });
      if (!person) return send(404, { error: "no_such_person", detail: "no such person" });
      if (!managersLeft(options.people.map((p) => (p.id === id ? { ...p, enabled: false } : p)))) {
        return send(409, { detail: { error: "locks_out_administrators", message: "this would leave nobody able to manage people: keep manage_people with at least one enabled person who has signed in" } });
      }
      let body: Record<string, unknown> = {};
      try {
        body = text === "" ? {} : (JSON.parse(text) as Record<string, unknown>);
      } catch {
        return send(422, { detail: [{ type: "json_invalid", loc: ["body", 0] }] });
      }
      const transfers = Array.isArray(body["transfers"]) ? (body["transfers"] as Record<string, unknown>[]) : [];
      const given = new Map(transfers.map((t) => [`${String(t["kind"])}:${String(t["id"])}`, String(t["to"] ?? "")]));
      const missing = plan.items.filter((i) => !given.get(`${String(i["kind"])}:${String(i["id"])}`));
      if (missing.length > 0) return send(409, { detail: { error: "untransferred", message: "every item needs someone to take it before the account is disabled", items: missing } });
      // The real sentences (`services/api/admin_people.py`): `not_in_plan` names the items by kind and id, and `recipient_refused` begins
      // with the item's label and the recipient's account id (catch-up, 29 November 2026: the fixture's own words named no id).
      if (options.not_in_plan === true) {
        const named = transfers.map((t) => `${String(t["kind"])} ${String(t["id"])}`).join(", ");
        return send(409, { detail: { error: "not_in_plan", message: `a transfer names something this person does not own: ${named}`, items: [] } });
      }
      const refusedTo = transfers.find((t) => (options.refused_recipients ?? []).includes(String(t["to"])));
      if (refusedTo) {
        const item = plan.items.find((i) => i["kind"] === refusedTo["kind"] && i["id"] === refusedTo["id"]);
        const message = `${String(item?.["label"] ?? "")}: ${String(refusedTo["to"])} is not cleared to the marking it needs; choose someone who is`;
        return send(409, { detail: { error: "recipient_refused", message, items: item ? [item] : [] } });
      }
      if (options.disable_incomplete === true) {
        // The transfers made stand (`app.py`, "The transfers just made stand"): the person's plan holds nothing left to transfer. A new
        // object, so a plan shared between tests is never changed (catch-up, 29 November 2026).
        options.plans = { ...options.plans, [id]: { items: [], not_yet_listed: plan.not_yet_listed ?? [] } };
        return send(502, { detail: { error: "disable_incomplete", message: `every item was transferred (${transfers.length}), and those stand, but the identity provider did not disable the account: provider at idp.internal:8443 refused. Disable them again; there is nothing left to transfer.` } });
      }
      person.enabled = false;
      return send(200, person);
    }
    // DELETE: the person removed.
    if (id === self) return send(409, { detail: { error: "cannot_remove_yourself" } });
    if (!managersLeft(options.people.filter((p) => p.id !== id))) {
      return send(409, { detail: { error: "locks_out_administrators", message: "this would leave nobody able to manage people: keep manage_people with at least one enabled person who has signed in" } });
    }
    if (Object.values(options.team_leads ?? {}).some((leads) => leads.includes(id))) {
      return send(409, { detail: { error: "lead_leaves_team", message: "they are the lead or cover of a team: hand the lead over, or end the cover, before removing them" } });
    }
    // Keycloak's store answers a person it cannot find with `IdentityAdminRefused` ("no such person"), which the Conduit sends as 502.
    if (!person) return send(502, { error: "identity_provider_refused", detail: "no such person" });
    options.people.splice(options.people.indexOf(person), 1);
    return send(200, person);
  };
  const nameAuthor = (caseId: string, account: string, send: (status: number, body: unknown) => void): void => {
    const held = (options.without_author ?? []).find((c) => c.investigation_id === caseId);
    if ((options.with_author ?? []).includes(caseId)) return send(409, { detail: { error: "has_an_author", message: `${caseId} has an Author already: its Authors name another` } });
    if (!held) return send(404, { detail: { error: "case_not_found" } });
    if (!options.people.some((p) => p.id === account)) return send(404, { detail: { error: "case_not_found" } });
    return send(204, "");
  };
  const setAccess = (id: string, sent: Record<string, unknown>, reader: Reader, send: (status: number, body: unknown) => void): void => {
    const clearance = sent["clearance"] ?? null;
    const unit = sent["org_unit"] ?? null;
    const codes = sent["receivable_handling_codes"] ?? null;
    if (clearance !== null && (typeof clearance !== "string" || clearance.length < 1 || clearance.length > 40)) return send(422, { detail: [{ type: "string_type", loc: ["body", "clearance"] }] });
    if (unit !== null && (typeof unit !== "string" || unit.length < 1 || unit.length > 60)) return send(422, { detail: [{ type: "string_type", loc: ["body", "org_unit"] }] });
    if (codes !== null && (!Array.isArray(codes) || !codes.every((c) => typeof c === "string") || codes.length > 16)) return send(422, { detail: [{ type: "list_type", loc: ["body", "receivable_handling_codes"] }] });
    if ((options.sign_in_kind ?? "keycloak") === "entra") {
      if (clearance === null && unit === null && codes === null) return send(422, { error: "not_allowed", detail: "Access sets at least one of clearance, unit and handling codes" });
    } else if (clearance === null || unit === null) {
      return send(422, { error: "not_allowed", detail: "Access sets a clearance and a unit together here" });
    }
    const order = markingOrder();
    // D-192 (`_kept_retired`): the choice to keep is the person's own clearance, retired, unchanged; anything else is refused in words.
    const keep = sent["keep_retired_clearance"] === true;
    const whose = options.people.find((person) => person.id === id);
    const heldRetired = markingList().find((m) => m.code === whose?.clearance)?.retired === true;
    if (keep && (clearance === null || clearance !== whose?.clearance || !heldRetired))
      return send(422, { error: "not_allowed", detail: "Keep as it is applies only to the person's own clearance when it is a retired marking" });
    const refusedClearance = clearance === null || keep ? undefined : givenRefusal(clearance as string);
    if (refusedClearance !== undefined) return send(422, { error: "not_allowed", detail: refusedClearance });
    const given = (codes ?? []) as string[];
    const unknown = given.filter((c) => !SCHEME.handling_codes.includes(c));
    if (unknown.length > 0) return send(422, { error: "not_allowed", detail: `not a handling code of this deployment: ${unknown.join(", ")}` });
    const own = reader.clearance ?? "OFFICIAL-SENSITIVE";
    if (clearance !== null && order.indexOf(clearance as string) > order.indexOf(own)) return send(403, { detail: { error: "above_your_clearance", clearance } });
    const beyond = given.filter((c) => !(reader.codes ?? ["OPEN"]).includes(c)).sort();
    if (beyond.length > 0) return send(403, { detail: { error: "handling_code_you_do_not_hold", codes: beyond } });
    const person = options.people.find((p) => p.id === id);
    if (!person) return send(404, { error: "no_such_person", detail: "no such person" });
    if (clearance !== null) person.clearance = clearance as string;
    if (unit !== null) person.org_unit = unit as string;
    if (codes !== null) person.receivable_handling_codes = given;
    return send(200, person);
  };
  /** The markings list (UX19 M6): the option's, else the scheme's classifications as they were seeded (each its own label). */
  const markingList = (): { code: string; label: string; retired?: boolean }[] => options.markings ?? SCHEME.classification.map((c) => ({ code: c, label: c }));
  const markingOrder = (): string[] => markingList().map((m) => m.code);
  /** `MarkingsView.given_refusal`'s words: a clearance on no list, or a retired one, is not newly given. */
  const givenRefusal = (clearance: string): string | undefined => {
    const marking = markingList().find((m) => m.code === clearance);
    if (marking === undefined) return `${clearance} is not a classification of this deployment`;
    return marking.retired === true ? `${clearance} is retired: it is no longer given to anyone` : undefined;
  };
  /** `invite_person_route`, after the right and the required fields: the rest of the body, the reach, the giver rule, the provider. */
  const invite = (sent: Record<string, unknown>, reader: Reader, send: (status: number, body: unknown) => void): void => {
    const bad = (field: string, type: string, msg: string): void => send(422, { detail: [{ type, loc: ["body", field], msg, input: sent[field] }] });
    const str = (v: unknown): v is string => typeof v === "string";
    if (!str(sent["clearance"]) || sent["clearance"].length < 1 || sent["clearance"].length > 40) return bad("clearance", "string_too_short", "String should have at least 1 character");
    if (!str(sent["org_unit"]) || sent["org_unit"].length < 1 || sent["org_unit"].length > 60) return bad("org_unit", "string_too_short", "String should have at least 1 character");
    if (!str(sent["username"]) || !/^[a-z0-9][a-z0-9._-]{1,62}$/.test(sent["username"])) return bad("username", "string_pattern_mismatch", "String should match pattern '^[a-z0-9][a-z0-9._-]{1,62}$'");
    const email = sent["email"] ?? null;
    if (email !== null && (!str(email) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254)) return bad("email", "string_pattern_mismatch", "String should match pattern");
    const codes = (sent["receivable_handling_codes"] ?? []) as unknown;
    const roles = (sent["roles"] ?? []) as unknown;
    if (!Array.isArray(codes) || !codes.every(str) || codes.length > 16) return bad("receivable_handling_codes", "list_type", "Input should be a valid list");
    if (!Array.isArray(roles) || !roles.every(str) || roles.length > 64) return bad("roles", "list_type", "Input should be a valid list");
    const order = markingOrder();
    const refusedClearance = givenRefusal(sent["clearance"]);
    if (refusedClearance !== undefined) return send(422, { error: "not_allowed", detail: refusedClearance });
    const unknown = codes.filter((c) => !SCHEME.handling_codes.includes(c));
    if (unknown.length > 0) return send(422, { error: "not_allowed", detail: `not a handling code of this deployment: ${unknown.join(", ")}` });
    const own = reader.clearance ?? "OFFICIAL-SENSITIVE";
    if (order.indexOf(sent["clearance"]) > order.indexOf(own)) return send(403, { detail: { error: "above_your_clearance", clearance: sent["clearance"] } });
    const beyond = codes.filter((c) => !(reader.codes ?? ["OPEN"]).includes(c)).sort();
    if (beyond.length > 0) return send(403, { detail: { error: "handling_code_you_do_not_hold", codes: beyond } });
    const notRoles = roles.filter((r) => !(r in BUILT_IN_RIGHTS) && !(r in LEGACY_RIGHTS) && !r.startsWith("right:") && !r.startsWith("role:"));
    if (notRoles.length > 0) return send(422, { error: "not_allowed", detail: `not a role or right this deployment grants: ${notRoles.join(", ")}` });
    const given = new Set(roles.flatMap((r) => BUILT_IN_RIGHTS[r] ?? (r.startsWith("right:") ? [r.slice(6)] : [])));
    const refusedRights = [...given].filter((r) => ADMINISTRATION.includes(r) && !reader.rights.includes(r)).sort();
    if (refusedRights.length > 0) {
      return send(409, { detail: { error: "beyond_your_rights", message: `you cannot give a right you do not hold: ${refusedRights.join(", ")}`, rights: refusedRights } });
    }
    if (options.people.some((p) => p.username === sent["username"] || (email !== null && p.email === email))) {
      return send(409, { error: "person_exists", detail: "that sign-in name or email address is already held" });
    }
    const first = str(sent["first_name"]) ? sent["first_name"] : "";
    const last = str(sent["last_name"]) ? sent["last_name"] : "";
    const person = account({ id: `p-new-${sent["username"]}`, username: sent["username"], name: `${first} ${last}`.trim(), roles: roles as string[], clearance: sent["clearance"], org_unit: sent["org_unit"], email: email as string | null, receivable_handling_codes: codes as string[], must_set_password: true, signed_in: false });
    options.people.push(person);
    if (email !== null && options.mail === true) return send(201, { person, delivery: "email", one_time_code: null });
    return send(201, { person, delivery: "one_time_code", one_time_code: ONE_TIME_CODE });
  };
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`,
    calls,
    privateSent,
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
