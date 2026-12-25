/**
 * Admin › Markings and grading, a section of the Admin page (ADR-157; 0.7.6 items UX16, UX23, UX24; hand-off 039):
 *
 *   GET   /admin?section=markings                  GET /v1/admin/markings and GET /v1/admin/grading-scheme: the list lowest first, each
 *                                                  marking's actions as the routes take them, Add a marking, the starting profiles, and
 *                                                  the grading scheme's radios
 *   GET   /admin?section=markings&rename=<code>    the rename form; a marking not on the list is the page of a path nothing serves
 *   GET   /admin?section=markings&delete=<code>    the confirmation of a deletion, for a marking never used and not the lowest; sends nothing
 *   POST  /admin?section=markings  action=add|rename|retire|restore|delete|move|profile|grading
 *                                                  one call each to its route, then a 303 and a banner said once
 *
 * Every route is behind `administer_system` (`test_markings_routes.py`): a refusal for want of it is the page of a path nothing serves.
 * The store decides (rule 3): this section offers only what a route would take, and says a refusal in the route's own sentence.
 */
import type { Request } from "express";

import { ConduitUnreachable, v1 } from "../conduit.js";
import type { Call, Conduit, Reply } from "../conduit.js";
import { ADMIN_MARKINGS_WORDS as W, MARKINGS_SECTION_HREF } from "../views/adminMarkingsWords.js";
import { refusalWords } from "../views/studioWords.js";
import { ask, refused } from "./section.js";
import type { Access, AdminSection, SectionOutcome } from "./section.js";

declare module "express-session" {
  interface SessionData {
    /** What a change did: said once, by the section's next view. Words only. */
    markingsSaid?: string;
  }
}

interface Row {
  code: string;
  label: string;
  retired: boolean;
  used: boolean;
  lowest: boolean;
  /** Moving it up the table (towards the lowest) or down, as the order route takes it: it and its neighbour never used, and the
   * lowest staying lowest. */
  mayUp: boolean;
  mayDown: boolean;
}

interface Read {
  rows: Row[];
  profiles: string[];
  grading: { chosen: string; installed: string; choices: string[] } | null;
}

function page(status: number, view: Record<string, unknown>, frame: boolean, extra: Record<string, unknown> = {}): SectionOutcome {
  return { kind: "page", status, template: "admin/markings", context: { title: W.title, page: "admin-markings", words: W, view, sectionHref: MARKINGS_SECTION_HREF, ...extra }, frame };
}
const message = (status: number, words: string): SectionOutcome => page(status, { kind: "message", words }, false);
const ended = (): SectionOutcome => page(401, { kind: "ended" }, false, { ended: refusalWords(401, undefined, "") });

async function write(conduit: Conduit, call: Call): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

/** `GET /v1/admin/markings`, read strictly. */
function rowsOf(body: unknown): { rows: Row[]; profiles: string[] } | undefined {
  const b = body as { markings?: unknown; profiles?: unknown } | null;
  if (!Array.isArray(b?.markings)) return undefined;
  const list: Omit<Row, "lowest" | "mayUp" | "mayDown">[] = [];
  for (const m of b.markings as unknown[]) {
    const r = (m ?? {}) as Record<string, unknown>;
    if (typeof r["code"] !== "string" || typeof r["label"] !== "string" || typeof r["retired"] !== "boolean" || typeof r["used"] !== "boolean") return undefined;
    list.push({ code: r["code"], label: r["label"], retired: r["retired"], used: r["used"] });
  }
  const profiles = Array.isArray(b?.profiles) ? (b.profiles as unknown[]).filter((p): p is string => typeof p === "string") : [];
  const free = (i: number): boolean => i > 0 && i < list.length && list[i]?.used === false;
  return { rows: list.map((r, i) => ({ ...r, lowest: i === 0, mayUp: free(i) && free(i - 1), mayDown: free(i) && free(i + 1) })), profiles };
}

function gradingOf(body: unknown): Read["grading"] {
  const g = body as { chosen?: unknown; installed?: unknown; choices?: unknown } | null;
  if (typeof g?.chosen !== "string" || typeof g.installed !== "string" || !Array.isArray(g.choices)) return null;
  return { chosen: g.chosen, installed: g.installed, choices: (g.choices as unknown[]).filter((c): c is string => typeof c === "string") };
}

async function read(conduit: Conduit): Promise<SectionOutcome | Read> {
  const reply = await ask(conduit, v1("admin", "markings"));
  if (reply === undefined) return message(502, W.unreadable);
  if (reply.status === 401) return ended();
  if (refused(reply)) return { kind: "not-found" };
  const listed = reply.status === 200 ? rowsOf(reply.json) : undefined;
  if (listed === undefined) return message(502, W.unreadable);
  const scheme = await ask(conduit, v1("admin", "grading-scheme"));
  if (scheme?.status === 401) return ended();
  return { ...listed, grading: scheme?.status === 200 ? gradingOf(scheme.json) : null };
}
const stops = (r: SectionOutcome | Read): r is SectionOutcome => "kind" in r;

/** Whether a 403 is the Conduit's `right_required`. */
function rightRequired(reply: Reply): boolean {
  return (reply.json as { detail?: { error?: unknown } } | null | undefined)?.detail?.error === "right_required";
}

/** The route's own sentence for a refusal, where it sends one. */
function sentenceOf(reply: Reply): string | undefined {
  const detail = (reply.json as { detail?: { message?: unknown } } | null | undefined)?.detail;
  return typeof detail?.message === "string" && detail.message.trim() !== "" ? detail.message.trim() : undefined;
}

interface Over {
  status: number;
  problem: string;
  typed?: { label?: string; above?: string };
}

async function list(req: Request, conduit: Conduit, over?: Over): Promise<SectionOutcome> {
  const got = await read(conduit);
  if (stops(got)) return got;
  const said = over === undefined ? req.session.markingsSaid : undefined;
  if (said !== undefined) delete req.session.markingsSaid;
  const above = over?.typed?.above ?? got.rows[got.rows.length - 1]?.code ?? "";
  return page(over?.status ?? 200, {
    kind: "list", ...got, said, problem: over?.problem, typed: { label: over?.typed?.label ?? "", above },
  }, true, over ? { title: `${W.errorPrefix} ${W.title}` } : {});
}

async function one(conduit: Conduit, code: string): Promise<SectionOutcome | { row: Row; all: Row[] }> {
  const got = await read(conduit);
  if (stops(got)) return got;
  const row = got.rows.find((r) => r.code === code);
  return row === undefined ? { kind: "not-found" } : { row, all: got.rows };
}

async function renamePage(conduit: Conduit, code: string, over?: Over): Promise<SectionOutcome> {
  const found = await one(conduit, code);
  if ("kind" in found) return found;
  return page(over?.status ?? 200, { kind: "rename", row: found.row, problem: over?.problem, typed: over?.typed?.label ?? found.row.label }, true, {
    title: over ? `${W.errorPrefix} ${W.renameTitle(found.row.label)}` : W.renameTitle(found.row.label),
    parent: { label: W.title, href: MARKINGS_SECTION_HREF, caption: W.title },
  });
}

async function deletePage(conduit: Conduit, code: string, over?: Over): Promise<SectionOutcome> {
  const found = await one(conduit, code);
  if ("kind" in found) return found;
  // Only what the route would take: a marking never used, and never the lowest.
  if (found.row.used || found.row.lowest) return { kind: "not-found" };
  return page(over?.status ?? 200, { kind: "delete", row: found.row, problem: over?.problem }, true, {
    title: W.deleteTitle(found.row.label),
    parent: { label: W.title, href: MARKINGS_SECTION_HREF, caption: W.title },
  });
}

async function markingsGet(req: Request, access: Access): Promise<SectionOutcome> {
  const keys = Object.keys(req.query).filter((k) => k !== "section");
  if (keys.length > 1 || keys.some((k) => k !== "rename" && k !== "delete")) return { kind: "not-found" };
  if ("failed" in access) return message(access.failed, W.unreadable);
  const rename = req.query["rename"];
  const del = req.query["delete"];
  if (rename !== undefined) return typeof rename === "string" && rename !== "" ? renamePage(access.conduit, rename) : { kind: "not-found" };
  if (del !== undefined) return typeof del === "string" && del !== "" ? deletePage(access.conduit, del) : { kind: "not-found" };
  return list(req, access.conduit);
}

const field = (body: Record<string, unknown> | undefined, name: string): string | undefined => (typeof body?.[name] === "string" ? (body[name] as string) : undefined);

async function markingsPost(req: Request, access: Access): Promise<SectionOutcome> {
  if (Object.keys(req.query).some((k) => k !== "section")) return { kind: "not-found" };
  const body = req.body as Record<string, unknown> | undefined;
  const action = field(body, "action");
  if ("failed" in access) return message(access.failed, W.notDone);
  const conduit = access.conduit;
  const done = (said: string): SectionOutcome => {
    req.session.markingsSaid = said;
    return { kind: "see-other", location: MARKINGS_SECTION_HREF };
  };
  // The Conduit's answer to a write: 401 ended, a refusal for want of the right the page of a path nothing serves, a 5xx not done.
  const outcome = async (reply: Reply | undefined, ok: number[], said: () => string, again: (r: Reply) => Promise<SectionOutcome>): Promise<SectionOutcome> => {
    if (reply === undefined || reply.status >= 500) return message(502, W.notDone);
    if (reply.status === 401) return ended();
    if (ok.includes(reply.status)) return done(said());
    // The right refused: the Admin page names it (slice A11). The store's own refusals are said here, in the route's sentence.
    if (reply.status === 403 && rightRequired(reply)) return { kind: "not-found" };
    if (reply.status === 404 && sentenceOf(reply) === undefined) return { kind: "not-found" };
    return again(reply);
  };
  const code = field(body, "marking");
  // The list first, as the person, as every Admin section's write: a refusal (the right) stops here, and nothing is written.
  const got = await read(conduit);
  if (stops(got)) return got;
  const labelOf = (c: string): string => got.rows.find((r) => r.code === c)?.label ?? c;
  switch (action) {
    case "add": {
      const label = field(body, "label");
      const above = field(body, "above");
      if (label === undefined || above === undefined || above === "") return { kind: "not-found" };
      if (label.trim() === "") return list(req, conduit, { status: 422, problem: W.labelMissing, typed: { label, above } });
      const reply = await write(conduit, { method: "POST", path: v1("admin", "markings"), json: { label, above } });
      return outcome(reply, [201], () => W.added(label.trim()), async (r) => list(req, conduit, { status: r.status, problem: sentenceOf(r) ?? W.notDone, typed: { label, above } }));
    }
    case "rename": {
      const label = field(body, "label");
      if (code === undefined || code === "" || label === undefined) return { kind: "not-found" };
      if (label.trim() === "") return renamePage(conduit, code, { status: 422, problem: W.labelMissing, typed: { label } });
      const reply = await write(conduit, { method: "PUT", path: v1("admin", "markings", code), json: { label } });
      return outcome(reply, [200], () => W.renamed(label.trim()), async (r) => renamePage(conduit, code, { status: r.status, problem: sentenceOf(r) ?? W.notDone, typed: { label } }));
    }
    case "retire":
    case "restore": {
      if (code === undefined || code === "") return { kind: "not-found" };
      const label = labelOf(code);
      const reply = await write(conduit, { method: "POST", path: v1("admin", "markings", code, action) });
      return outcome(reply, [200], () => (action === "retire" ? W.retired(label) : W.restored(label)), async (r) => list(req, conduit, { status: r.status, problem: sentenceOf(r) ?? W.notDone }));
    }
    case "delete": {
      if (code === undefined || code === "") return { kind: "not-found" };
      const label = labelOf(code);
      const reply = await write(conduit, { method: "DELETE", path: v1("admin", "markings", code) });
      return outcome(reply, [204], () => W.deleted(label), async (r) => list(req, conduit, { status: r.status, problem: sentenceOf(r) ?? W.notDone }));
    }
    case "move": {
      const direction = field(body, "direction");
      if (code === undefined || code === "" || (direction !== "up" && direction !== "down")) return { kind: "not-found" };
      const codes = got.rows.map((r) => r.code);
      const at = codes.indexOf(code);
      // Up the table is towards the lowest, which stays lowest: the route refuses a move into its place, or of a used marking.
      const to = direction === "up" ? at - 1 : at + 1;
      if (at < 0 || to < 0 || to >= codes.length) return { kind: "not-found" };
      [codes[at], codes[to]] = [codes[to] as string, codes[at] as string];
      const label = got.rows[at]?.label ?? code;
      const reply = await write(conduit, { method: "PUT", path: v1("admin", "markings", "order"), json: { codes } });
      return outcome(reply, [200], () => W.moved(label), async (r) => list(req, conduit, { status: r.status, problem: sentenceOf(r) ?? W.notDone }));
    }
    case "profile": {
      const profile = field(body, "profile");
      if (profile === undefined || profile === "") return { kind: "not-found" };
      const reply = await write(conduit, { method: "POST", path: v1("admin", "markings", "profile"), json: { profile } });
      return outcome(reply, [200], () => W.applied(profile), async (r) => list(req, conduit, { status: r.status, problem: sentenceOf(r) ?? W.notDone }));
    }
    case "grading": {
      const scheme = field(body, "scheme");
      if (scheme === undefined || scheme === "") return { kind: "not-found" };
      const reply = await write(conduit, { method: "PUT", path: v1("admin", "grading-scheme"), json: { scheme } });
      return outcome(reply, [200], () => W.gradingSaved(scheme), async (r) => list(req, conduit, { status: r.status, problem: sentenceOf(r) ?? W.notDone }));
    }
    default:
      return { kind: "not-found" };
  }
}

export const markings: AdminSection = {
  id: "markings",
  label: W.title,
  group: "People and access",
  order: 4,
  right: "manage_markings",  // S1 (0.7.7): administer_system's part for this section
  // D-219 question 1 (b), hand-off 062 (D-214): one marking in this release and grading set at install, so the section is served at
  // its address, its routes behind their rights, but offered nowhere: no line in the side navigation, no card on the index.
  offered: false,
  get: markingsGet,
  post: markingsPost,
};
