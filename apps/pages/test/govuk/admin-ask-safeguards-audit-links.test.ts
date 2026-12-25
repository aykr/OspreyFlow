/**
 * Admin › Audit's "Ask safeguards" kind and the two links between it and Admin › Ask safeguards, without a network (0.7.6 item 4.4; the
 * adviser's ruling: a filter in the existing Audit page, a link there and a link back, no new right, no change to who may open Audit).
 * Both sections' handlers are called as the Admin page calls them and each page is drawn from its own template, with the person's rights
 * as `page.ts`'s `draw` gives them. It needs no port. The over-HTTP cases sit beside their siblings (`admin-audit.test.ts`, the
 * keyboard and scripts-off specs) and are unrun where there is no loopback.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the filter without the kind, or the kind's entries not drawn like any other                                  -> AS1, AS2
 *  - the link to the audit offered to a person without read_audit, or drawn with no read_audit; a hint of it      -> AS3, AS4
 *  - the link back offered to a person without watch_ask, or on an Audit page not filtered to the kind           -> AS5, AS6
 *  - a script, or a link that is not a plain anchor, on either page                                               -> AS7
 */
import { fileURLToPath } from "node:url";

import type { Request } from "express";
import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

import { audit } from "../../server/admin/audit.js";
import { askSafeguards } from "../../server/admin/askSafeguards.js";
import { rightsForTemplate } from "../../server/admin/page.js";
import type { SectionOutcome } from "../../server/admin/section.js";
import { areaViewFolders } from "../../server/areaFolders.js";
import type { Conduit } from "../../server/conduit.js";
import { packTemplateFolders } from "../../server/pack.js";
import { ADMIN_ASK_SAFEGUARDS_WORDS as ASK_WORDS } from "../../server/views/adminAskSafeguardsWords.js";
import { ADMIN_AUDIT_WORDS } from "../../server/views/adminAuditWords.js";
import { ADMIN_WORDS } from "../../server/views/adminWords.js";
import { rowsIn } from "../batch5/support/read.js";
import { ALERTS, NAMES, WATCH_ASK, watchModel } from "./adminAskSafeguardsWorld.js";

const READ_AUDIT = "read_audit";
const ASK_TO_AUDIT = "/admin?section=audit&kind=ask_safeguards";
const AUDIT_TO_ASK = "/admin?section=ask-safeguards";

const VIEWS = fileURLToPath(new URL("../../views", import.meta.url));
const TREE = fileURLToPath(new URL("../../tree-govuk", import.meta.url));
const env = new nunjucks.Environment(new nunjucks.FileSystemLoader([VIEWS, ...areaViewFolders(), ...packTemplateFolders("govuk"), TREE]), { autoescape: true });

function html(outcome: SectionOutcome, rights: string[]): string {
  if (outcome.kind !== "page") throw new Error(`not a page: ${outcome.kind}`);
  const c = outcome.context as { title: string };
  const adminFrame = { back: { href: "/admin", text: ADMIN_WORDS.backToIndex }, caption: "Running the service", heading: c.title.replace(/^Admin: /, "") };
  return env.render(`${outcome.template}.njk`, { ...outcome.context, adminWords: ADMIN_WORDS, ...rightsForTemplate(rights), adminFrame, csrfToken: "csrf-T" });
}
const hrefs = (page: string): string[] => [...page.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) => (m[1] as string).replace(/&amp;/g, "&"));

// The Ask safeguards page, as a holder of watch_ask reads it; `rights` is what the frame read for the template.
const HOLDER = { token: "t-holder", id: "holder-1", rights: [WATCH_ASK] };
async function askPage(tab: string | undefined, rights: string[]): Promise<string> {
  const model = watchModel({ readers: [HOLDER], alerts: ALERTS, names: NAMES, words: [] });
  const conduit: Conduit = async (call) => {
    const a = model.answer(call.method ?? "GET", call.path, HOLDER.token, "");
    return { status: a.status, json: a.json, text: JSON.stringify(a.json) };
  };
  const query: Record<string, string> = { section: "ask-safeguards", ...(tab === undefined ? {} : { tab }) };
  return html(await askSafeguards.get({ query, session: {} } as unknown as Request, { conduit }), rights);
}

// The Audit page: the Conduit's canned page of entries, recording what it was asked.
// As the Conduit sends it to a reader without watch_ask (every reader of Audit reads the rows; the words are a holder's alone: ruling 020).
const ENTRY = { recorded_at: "2026-12-19T08:30:00Z", who: "B. Second", action: "ask_watch_changed", kind: "ask_safeguards", held_in: "case_and_admin", detail: null, words_withheld: true };
// As the Conduit sends it to a holder of watch_ask: the words the route writes (never the word, the person or the reason).
const HELD = { ...ENTRY, detail: { watch: "volume", active: true, threshold: 50 }, words_withheld: false };
const OTHER = { ...ENTRY, action: "set_person_roles", kind: "people_and_roles" };
async function auditPage(kind: string, rights: string[], entries: unknown[] = [ENTRY]): Promise<{ page: string; asked: Record<string, unknown>[] }> {
  const asked: Record<string, unknown>[] = [];
  const conduit: Conduit = async (call) => {
    // Only the log's own read: the rights read for the Ask AI parts is answered with an audit page and so reads no right (W10, W13).
    if (call.path === "/v1/admin/audit") asked.push({ ...(call.query ?? {}) });
    return { status: 200, json: { entries, total: entries.length, offset: 0, note: null, people: [] }, text: "" };
  };
  const query: Record<string, string> = { section: "audit", ...(kind === "" ? {} : { kind }) };
  const out = await audit.get({ query } as unknown as Request, { conduit });
  return { page: html(out, rights), asked };
}

describe("Admin › Audit, Ask safeguards: the kind, and the two links", () => {
  it("AS1: the kind filter offers Ask safeguards, selected when asked for, and sends the kind as given", async () => {
    const { page, asked } = await auditPage("ask_safeguards", [READ_AUDIT]);
    expect(page).toMatch(/<option value="ask_safeguards"[^>]*selected[^>]*>\s*Ask safeguards\s*<\/option>/);
    expect(asked).toEqual([expect.objectContaining({ kind: "ask_safeguards" })]);
    const every = await auditPage("", [READ_AUDIT]);
    expect(every.page).toMatch(/<option value="ask_safeguards"/);
  });

  it("AS2: an entry of the kind is drawn like any other: who, what, the kind's name; nothing the Conduit did not give", async () => {
    const { page } = await auditPage("ask_safeguards", [READ_AUDIT], [ENTRY, { ...ENTRY, action: "ask_watch_alert_closed", words_withheld: true, detail: { reason: "SECRET REASON" } }]);
    const rows = rowsIn(page);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.slice(1, 4)).toEqual(["B. Second", "ask watch changed", "Ask safeguards"]);
    expect(page).not.toContain("SECRET REASON");
    expect(page).not.toContain("threshold");
    expect(page).toContain(ADMIN_AUDIT_WORDS.shown(1, 2, 2));
    // A holder of watch_ask is drawn the words the Conduit gave, as any kind's.
    const held = await auditPage("ask_safeguards", [READ_AUDIT, WATCH_ASK], [HELD]);
    expect(held.page).toContain("watch: volume; active: true; threshold: 50");
    const other = await auditPage("", [READ_AUDIT], [OTHER]);
    expect(rowsIn(other.page)[0]?.[3]).toBe("People");
  });

  it("AS3: Ask safeguards links to the audit of its kind for a holder of read_audit, on Overview and on Changes", async () => {
    for (const tab of [undefined, "changes"]) {
      const page = await askPage(tab, [WATCH_ASK, READ_AUDIT]);
      expect(hrefs(page)).toContain(ASK_TO_AUDIT);
      expect(page).toContain(`>${ASK_WORDS.auditLink}</a>`);
    }
  });

  it("AS4: no link and no hint of it for a person without read_audit, or whose rights could not be read", async () => {
    for (const tab of [undefined, "changes"]) {
      for (const rights of [[WATCH_ASK], []]) {
        const page = await askPage(tab, rights);
        expect(hrefs(page).filter((h) => h.includes("section=audit"))).toEqual([]);
        expect(page).not.toContain(ASK_WORDS.auditLink);
        expect(page).not.toContain("kind=ask_safeguards");
      }
    }
  });

  it("AS5: the audit filtered to the kind links back to Ask safeguards for a holder of watch_ask alone", async () => {
    const yes = await auditPage("ask_safeguards", [READ_AUDIT, WATCH_ASK]);
    expect(hrefs(yes.page)).toContain(AUDIT_TO_ASK);
    expect(yes.page).toContain(`>${ADMIN_AUDIT_WORDS.askLink}</a>`);
    const no = await auditPage("ask_safeguards", [READ_AUDIT]);
    expect(hrefs(no.page)).not.toContain(AUDIT_TO_ASK);
    expect(no.page).not.toContain(ADMIN_AUDIT_WORDS.askLink);
    expect(no.page).not.toContain("section=ask-safeguards");
  });

  it("AS6: the link back is offered only when the audit is filtered to the kind", async () => {
    for (const kind of ["", "people_and_roles"]) {
      const { page } = await auditPage(kind, [READ_AUDIT, WATCH_ASK]);
      expect(hrefs(page)).not.toContain(AUDIT_TO_ASK);
    }
  });

  it("AS7: no script, inline handler or style on either page, and each link a plain anchor", async () => {
    const pages = [await askPage(undefined, [WATCH_ASK, READ_AUDIT]), await askPage("changes", [WATCH_ASK, READ_AUDIT]), (await auditPage("ask_safeguards", [READ_AUDIT, WATCH_ASK])).page];
    for (const page of pages) {
      const main = /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(page)?.[1] ?? page;
      expect(main).not.toMatch(/<script|\son[a-z]+=|\sstyle=/i);
    }
    expect(pages[0]).toMatch(/<a href="\/admin\?section=audit&amp;kind=ask_safeguards">/);
    expect(pages[2]).toMatch(/<a href="\/admin\?section=ask-safeguards">/);
  });
});
