/**
 * Admin › Audit, read-only, a section of the Admin page (slice AD3v; ADR-145 decision 10; ADR-152 decisions 5 and 12; FUNCTIONS row
 * `admin`; scenario AU):
 *
 *   GET  /admin?section=audit[&record=…&kind=…&person=…&case=…&dataset=…&from=…&to=…&offset=…]
 *
 * One of three records, read under the person's own principal (rule 3): `GET /v1/admin/audit` (the stream, `read_audit`),
 * `GET /v1/admin/audit/rules` (a case's rule audit, `read_rule_audit` and an administrator's role, a case required) or
 * `GET /v1/admin/audit/models` (the engines' history, `manage_models`). The filters are a plain `GET` form, and its query is the one
 * React's section builds (`auditQueryOf`, the shared package's: a day from midnight UTC, "To" the whole day, a record's own filters
 * only), fifty at a time. Every read is audited by the Conduit. Every refusal is the page of a path nothing serves, never the Conduit's
 * words; an unknown kind (422 `audit_filters`) is said on the kind field. The page counts, cuts and filters nothing: the total is the
 * Conduit's, and Newer and Older are links that carry the filters. A query the page does not take, a value given twice, or an offset
 * that is no whole number is the page of a path nothing serves, with nothing asked.
 */
import type { Request } from "express";

import { AUDIT_KINDS, AUDIT_PAGE, AUDIT_RECORDS, auditQueryOf } from "@ospreyflow/glass-shared";
import type { AuditForm } from "@ospreyflow/glass-shared";
import { v1 } from "../conduit.js";
import type { Conduit } from "../conduit.js";
import { ADMIN_AUDIT_WORDS, MODELS_HREF, PEOPLE_HREF, WATCH_RIGHT, WRONG_RIGHT, auditView, watchHeldOf, wrongRowsOf } from "../views/adminAuditWords.js";
import { mayDo } from "./mayDo.js";
import { refusalWords } from "../views/studioWords.js";
import { ask, refused } from "./section.js";
import type { Access, AdminSection, SectionOutcome } from "./section.js";

const SECTION_HREF = "/admin?section=audit";
/** The page's own query names, each the form's field: what React's form holds, by the words a person reads in the address. */
const FIELDS = { record: "held_in", kind: "kind", person: "who", case: "case", dataset: "dataset", from: "since", to: "until" } as const;
const KEYS = new Set(["section", "offset", ...Object.keys(FIELDS)]);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const RECORDS = new Set(AUDIT_RECORDS.map((r) => r.value as string));

/**
 * The rights each record's route declares (RR-1 F4; D-225, D-228): a record is offered only to a person whose rights open its route
 * (`page.ts`'s `mayDo`). The rules record's route also asks an administrator's role by name (`require_admin_role`), which no right
 * says: seat 3's rights map, finding 5b, for the owner; the page offers by rights alone.
 */
const RECORD_RIGHTS: Record<string, readonly string[]> = {
  case_and_admin: ["read_audit"],
  rules: ["read_audit", "read_rule_audit"],
  models: ["read_audit", "manage_models"],
};
const RECORDS_OFFERED = AUDIT_RECORDS.map((r) => ({ ...r, needs: RECORD_RIGHTS[r.value as string] ?? [] }));

function page(status: number, view: Record<string, unknown>, frame: boolean, extra: Record<string, unknown> = {}): SectionOutcome {
  const context = { title: ADMIN_AUDIT_WORDS.title, page: "admin-audit", words: ADMIN_AUDIT_WORDS, records: RECORDS_OFFERED, kinds: AUDIT_KINDS, view, ...extra };
  return { kind: "page", status, template: "admin/audit", context, frame };
}

/** A real day: the page's own check that a date the form sent is one, before anything is asked. */
const isDay = (d: string): boolean => d === "" || (DAY.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d));

/** The form and the offset the query names, or `undefined` for a query that is no page of this section. */
function formOf(req: Request): { form: AuditForm; offset: number } | undefined {
  const keys = Object.keys(req.query);
  if (keys.some((k) => !KEYS.has(k))) return undefined;
  const one = (name: string): string | undefined => {
    const v = req.query[name];
    return v === undefined ? "" : typeof v === "string" && v.length <= 200 ? v : undefined;
  };
  const values: Record<string, string> = {};
  for (const name of [...Object.keys(FIELDS), "offset"]) {
    const v = one(name);
    if (v === undefined) return undefined;
    values[name] = v;
  }
  // Destructured, not read as `values["…"]`: the build's own check reads a quoted word after `from` as an import (`buildLayout.test.ts`).
  const { record: recordGiven = "", kind = "", person = "", case: caseGiven = "", dataset = "", from: fromGiven = "", to: toGiven = "", offset = "" } = values;
  const record = recordGiven || "case_and_admin";
  if (!RECORDS.has(record) || !/^\d{0,7}$/.test(offset)) return undefined;
  const form: AuditForm = { held_in: record as AuditForm["held_in"], kind, who: person, case: caseGiven, dataset, since: fromGiven, until: toGiven };
  return { form, offset: offset === "" ? 0 : Number(offset) };
}

/** The address of a page of the same filters at `offset`: the form's own fields, non-empty, and the offset. */
function hrefOf(form: AuditForm, offset: number): string {
  const params = new URLSearchParams({ section: "audit", record: form.held_in });
  for (const [name, field] of Object.entries(FIELDS)) {
    if (name === "record") continue;
    const value = form[field as keyof AuditForm];
    if (value !== "") params.set(name, value);
  }
  params.set("offset", String(offset));
  return `/admin?${params.toString()}`;
}

function formPage(status: number, form: AuditForm, extra: Record<string, unknown>): SectionOutcome {
  return page(status, { kind: "audit", form, people: [], ...extra }, true, "error" in extra || "kindError" in extra ? { errorTitle: true } : {});
}

/** Admin › Ask safeguards' address, written here and not imported: the section scan follows an import, and would count that section's routes as Audit's. */
const ASK_SAFEGUARDS_HREF = "/admin?section=ask-safeguards";

/**
 * W13 and W10 (0.7.7; prototype_admin_077): the two Ask AI parts below the log, each offered only to a holder of its own right (read from
 * `GET /v1/me/rights`; an offer, the route decides) and left out, with its link, when the route refuses. They are other sections' routes
 * (`GET /v1/admin/models/wrong`, Manage models; `GET /v1/admin/system/ask-watch`, Administer the system), called from here under their own
 * rights (`test_admin_sections.py`'s NARROWER). The page counts nothing: the Conduit's counts by model are drawn, and the watch is a yes or no.
 */
async function askParts(conduit: Conduit): Promise<{ parts: Record<string, unknown>; rights: readonly string[] | undefined }> {
  const mine = await ask(conduit, v1("me", "rights"));
  const given = (mine?.status === 200 ? (mine.json as { rights?: unknown } | null | undefined)?.rights : undefined) as unknown;
  const rights = Array.isArray(given) && given.every((r): r is string => typeof r === "string") ? given : undefined;
  const parts: Record<string, unknown> = {};
  if (mayDo(rights, WRONG_RIGHT)) {
    const reply = await ask(conduit, v1("admin", "models", "wrong"));
    if (reply !== undefined && !refused(reply)) {
      const rows = reply.status === 200 ? wrongRowsOf(reply.json) : undefined;
      parts["wrong"] = { rows: rows ?? null };
    }
  }
  if (mayDo(rights, WATCH_RIGHT)) {
    const reply = await ask(conduit, v1("admin", "system", "ask-watch"));
    if (reply !== undefined && !refused(reply)) {
      const held = reply.status === 200 ? watchHeldOf(reply.json) : undefined;
      parts["watch"] = { held: held === undefined ? null : held.held, holders: held?.holders ?? null, peopleHref: mayDo(rights, "manage_people") ? PEOPLE_HREF : null };
    }
  }
  return { parts: { ...parts, modelsHref: MODELS_HREF }, rights };
}

async function auditGet(req: Request, access: Access): Promise<SectionOutcome> {
  const asked = formOf(req);
  if (asked === undefined) return { kind: "not-found" };
  const { form, offset } = asked;
  if (!isDay(form.since) || !isDay(form.until)) return formPage(422, form, { error: ADMIN_AUDIT_WORDS.dateWrong });
  if (form.held_in === "rules" && form.case.trim() === "") return formPage(422, form, { error: ADMIN_AUDIT_WORDS.caseRequired });
  if ("failed" in access) return page(access.failed, { kind: "unreadable" }, false);
  // The query React's section sends, as `readAudit` sends it: each set value but the record, in the builder's own order.
  const query = auditQueryOf(form, offset);
  const params: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(query)) if (key !== "held_in" && value !== undefined && value !== "") params[key] = value as string | number;
  const path = form.held_in === "rules" ? v1("admin", "audit", "rules") : form.held_in === "models" ? v1("admin", "audit", "models") : v1("admin", "audit");
  const reply = await ask(access.conduit, path, params);
  if (reply === undefined) return page(502, { kind: "unreadable" }, false);
  if (reply.status === 401) return page(401, { kind: "ended" }, false, { ended: refusalWords(401, undefined, "") });
  // An unknown kind: the Conduit's own words, said on the kind field.
  const body = reply.json as { error?: unknown; detail?: unknown } | null | undefined;
  if (reply.status === 422 && body?.error === "audit_filters" && typeof body.detail === "string") return formPage(422, form, { kindError: body.detail });
  if (refused(reply)) return { kind: "not-found" };
  if (reply.status !== 200) return page(502, { kind: "unreadable" }, false);
  const view = auditView(reply.json);
  if (view === undefined) return page(502, { kind: "unreadable" }, false);
  const shownTo = view.offset + view.rows.length;
  const withParts = await askParts(access.conduit);
  const outcome = page(200, {
    kind: "audit",
    form,
    ...view,
    shown: view.total === 0 ? null : ADMIN_AUDIT_WORDS.shown(view.offset + 1, shownTo, view.total),
    newer: view.offset > 0 ? hrefOf(form, Math.max(0, view.offset - AUDIT_PAGE)) : null,
    older: shownTo < view.total ? hrefOf(form, view.offset + AUDIT_PAGE) : null,
    sectionHref: SECTION_HREF,
    askHref: form.kind === "ask_safeguards" ? ASK_SAFEGUARDS_HREF : null,
    parts: withParts.parts,
  }, true);
  // The rights read for the parts are the frame's too: read once, not twice.
  return withParts.rights === undefined || outcome.kind !== "page" ? outcome : { ...outcome, rights: withParts.rights };
}

export const audit: AdminSection = {
  id: "audit",
  label: "Audit",
  group: "Running the service",
  order: 2,
  right: "read_audit",
  get: auditGet,
};
