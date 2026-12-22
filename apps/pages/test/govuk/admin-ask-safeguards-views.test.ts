/**
 * Admin › Ask safeguards without a network (0.7.6 items 4.1 and 4.3): the section's handlers called as the Admin page calls them, with the
 * Conduit's watch routes as a pure function (`adminAskSafeguardsWorld.ts`, which refuses as the real routes do), and each page drawn from
 * its own template by nunjucks, as the service draws it. It needs no port, so it runs where supertest cannot; `admin-ask-safeguards.test.ts`
 * holds the same facts over HTTP through the whole app.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a tab drawn from anything but its own route, or a safeguard's state dropped                                 -> AK1, AK2, AK3, AK5, AK7
 *  - names in the report when they were not asked, or a person's account id where the directory names them      -> AK2
 *  - an alert closed without a reason, or one about the closer closed; a write sent before the page's own checks -> AK4
 *  - a watch's threshold sent unchecked                                                                         -> AK5
 *  - a listed word put in an address or a banner, or a word removed on the first press                          -> AK6
 *  - any tab, form or write drawn or sent for a person without watch_ask (Admin's own right included): more than
 *    the one refused read asked, the right not named, or an answer that differs with what the watch holds       -> AK8 (access control)
 *  - Ask safeguards offered in the index to anyone but a holder of watch_ask; its card's line from an audited read -> AK9, AK10
 *  - a control needing a script, or a form outside the anti-forgery token                                       -> AK11
 *  - the refusal check itself unable to see a section that draws before it asks (planted)                       -> AK12
 */
import { fileURLToPath } from "node:url";

import type { Request } from "express";
import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

import { askSafeguards } from "../../server/admin/askSafeguards.js";
import { navGroups, watched } from "../../server/admin/page.js";
import type { AdminSection, SectionOutcome } from "../../server/admin/section.js";
import { SECTIONS } from "../../server/admin/sections.js";
import { summaryOf } from "../../server/admin/summaries.js";
import { areaViewFolders } from "../../server/areaFolders.js";
import type { Conduit } from "../../server/conduit.js";
import { packTemplateFolders } from "../../server/pack.js";
import { ADMIN_ASK_SAFEGUARDS_WORDS as W } from "../../server/views/adminAskSafeguardsWords.js";
import { ADMIN_WORDS } from "../../server/views/adminWords.js";
import { bannerWords, buttonsIn, choicesOf, errorSummaryOf, fieldOf, rowsIn, tablesIn } from "../batch5/support/read.js";
import { textOf } from "../support/studioWorld.js";
import { rightsForTemplate } from "../../server/admin/page.js";
import { ALERTS, NAMES, WATCH_ASK, watchModel } from "./adminAskSafeguardsWorld.js";
import type { WatchModel, WatchWorld } from "./adminAskSafeguardsWorld.js";

const ADMINISTRATION = ["administer_system", "manage_people", "manage_models", "manage_dashboards", "read_audit", "manage_organisation", "manage_geospatial", "read_rule_audit"];
const HOLDER = { token: "t-holder", id: "holder-1", rights: [WATCH_ASK] };
const MARSH = { token: "t-marsh", id: "acct-marsh", rights: [WATCH_ASK] };
const ADMIN = { token: "t-admin", id: "admin-1", rights: ADMINISTRATION };

function world(over: Partial<WatchWorld> = {}): WatchModel {
  return watchModel({ readers: [HOLDER, MARSH, ADMIN], alerts: ALERTS, names: NAMES, words: ["kestrel run"], ...over });
}

/** The section's Conduit, as the person: the model answers what the Conduit would, and records the call. */
function conduitOf(model: WatchModel, token: string): Conduit {
  return async (call) => {
    const qs = call.query && Object.keys(call.query).length > 0 ? `?${new URLSearchParams(Object.entries(call.query).map(([k, v]) => [k, String(v)])).toString()}` : "";
    const a = model.answer(call.method ?? "GET", call.path + qs, token, call.json === undefined ? "" : JSON.stringify(call.json));
    return { status: a.status, json: a.json, text: JSON.stringify(a.json) };
  };
}

type Session = Record<string, unknown>;
const reqOf = (query: Record<string, string>, body?: Record<string, string>, session: Session = {}): Request => ({ query: { section: "ask-safeguards", ...query }, body, session }) as unknown as Request;
const get = (model: WatchModel, token: string, query: Record<string, string> = {}, session: Session = {}): Promise<SectionOutcome> => askSafeguards.get(reqOf(query, undefined, session), { conduit: conduitOf(model, token) });
const post = (model: WatchModel, token: string, body: Record<string, string>, session: Session = {}): Promise<SectionOutcome> => askSafeguards.post!(reqOf({}, body, session), { conduit: conduitOf(model, token) });
const asked = (m: WatchModel): string[] => m.calls.map((c) => `${c.method} ${c.url}`);
const writes = (m: WatchModel): string[] => m.calls.filter((c) => c.method !== "GET").map((c) => `${c.method} ${c.url} ${c.body ?? ""}`.trim());

const VIEWS = fileURLToPath(new URL("../../views", import.meta.url));
const TREE = fileURLToPath(new URL("../../tree-govuk", import.meta.url));
const env = new nunjucks.Environment(new nunjucks.FileSystemLoader([VIEWS, ...areaViewFolders(), ...packTemplateFolders("govuk"), TREE]), { autoescape: true });

/** The page as `page.ts`'s `draw` renders it, with the frame `frameOf` gives (the way back, the caption, the one heading). */
function html(outcome: SectionOutcome): string {
  if (outcome.kind !== "page") throw new Error(`not a page: ${outcome.kind}`);
  const c = outcome.context as { title: string; parent?: { label: string; href: string; caption: string } };
  const heading = c.title.replace(/^Admin: /, "");
  const adminFrame = c.parent ? { back: { href: c.parent.href, text: c.parent.label }, caption: c.parent.caption, heading } : { back: { href: "/admin", text: ADMIN_WORDS.backToIndex }, caption: "Running the service", heading };
  return env.render(`${outcome.template}.njk`, { ...outcome.context, adminWords: ADMIN_WORDS, ...rightsForTemplate([WATCH_ASK]), adminFrame, csrfToken: "csrf-T" });
}
const mainOf = (page: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(page.replace(/<!--[\s\S]*?-->/g, ""))?.[1] ?? page;
const tabsOf = (page: string): { text: string; current: boolean }[] =>
  [...(/data-ask-safeguards-tabs>([\s\S]*?)<\/nav>/.exec(page)?.[1] ?? "").matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => ({ text: textOf(m[1] as string), current: /aria-current="page"/.test(m[1] as string) }));

describe("Admin › Ask safeguards, drawn without a network", () => {
  it("AK1: Overview is the report's register, each safeguard's state here, the personal limits said in words with no value read, and the six tabs", async () => {
    const m = world();
    const out = await get(m, HOLDER.token);
    expect(asked(m)).toEqual(["GET /v1/admin/ask-watch/assurance-report"]);
    expect(out.kind === "page" && out.status).toBe(200);
    const page = html(out);
    expect(textOf(/<h1>([\s\S]*?)<\/h1>/.exec(page)?.[1] ?? "")).toBe("Ask safeguards");
    expect(tabsOf(page)).toEqual([
      { text: "Overview", current: true }, { text: "Report", current: false }, { text: "Alerts", current: false },
      { text: "Watches", current: false }, { text: "Words", current: false }, { text: "Changes", current: false },
    ]);
    const rows = rowsIn(page);
    expect(rows.map((r) => r[0])).toEqual(["AS-01 Reader's eyes only", "AS-12 Material is data", "AS-15 Ask watch", "AS-16 The watch is itself controlled"]);
    expect(rows[0]?.[2]).toBe(`${W.fixed} Always on.`);
    expect(rows[2]?.[2]).toBe(`${W.setHere} No watch is on (0 of 6).`);
    expect(textOf(mainOf(page))).toContain(W.limitsSet);
    // No figure of the limits is drawn: the back end cannot say them.
    expect(textOf(mainOf(page))).not.toMatch(/limit[^.]*: \d/);
  });

  it("AK2: Report: the period's counts, the models and the alerts by watch; no person anywhere unless names are asked, then by name or account id; a day that is no day, or a period backwards, in words", async () => {
    const m = world();
    const page = html(await get(m, HOLDER.token, { tab: "report" }));
    expect(asked(m)).toEqual(["GET /v1/admin/ask-watch/assurance-report"]);
    const main = mainOf(page);
    expect(textOf(main)).toContain(W.reportHeading("2026-11-20", "2026-12-19"));
    expect(textOf(main)).toContain(W.printHint);
    expect(tablesIn(page).map((t) => t.caption)).toEqual([W.modelsHeading, W.alertsByWatchHeading]);
    expect(rowsIn(page, W.alertsByWatchHeading).find((r) => r[0] === "Volume")).toEqual(["Volume", "1", "1", "0"]);
    for (const who of ["R. Hollis", "acct-hollis", "acct-marsh", W.peopleHeading]) expect(main, who).not.toContain(who);
    m.calls.splice(0);
    const named = html(await get(m, HOLDER.token, { tab: "report", start: "2026-12-01", end: "2026-12-19", names: "yes" }));
    expect(asked(m)).toEqual(["GET /v1/admin/ask-watch/assurance-report?start=2026-12-01&end=2026-12-19&names=true"]);
    expect(rowsIn(named, W.peopleHeading)).toEqual([["R. Hollis", "Volume: 1"], ["acct-marsh", "Listed word: 1"]]);
    expect(choicesOf(named, "names").map((c) => c.checked)).toEqual([true]);
    // A day the page can tell is no day: its words on the field; the report is not asked (the right is, first).
    m.calls.splice(0);
    const wrong = await get(m, HOLDER.token, { tab: "report", start: "2026-13-01" });
    expect(wrong.kind === "page" && wrong.status).toBe(422);
    expect(asked(m)).toEqual(["GET /v1/admin/ask-watch/watches"]);
    expect(errorSummaryOf(html(wrong))?.items.map((i) => i.words)).toEqual([W.dateWrong]);
    // Backwards: the Conduit's own words.
    const back = await get(m, HOLDER.token, { tab: "report", start: "2026-12-19", end: "2026-12-01" });
    expect(back.kind === "page" && back.status).toBe(422);
    expect(errorSummaryOf(html(back))?.items.map((i) => i.words)).toEqual(["The period's first day must be on or before its last day."]);
    expect(await get(m, HOLDER.token, { tab: "report", names: "true" })).toEqual({ kind: "not-found" });
    expect(await get(m, HOLDER.token, { tab: "alerts", start: "2026-12-01" })).toEqual({ kind: "not-found" });
  });

  it("AK3: Alerts: every alert newest first, the person by name or account id, what passed, the cases by id, the word and where, its state; Close only on an open one", async () => {
    const m = world();
    const page = html(await get(m, HOLDER.token, { tab: "alerts" }));
    expect(asked(m)).toEqual(["GET /v1/admin/ask-watch/alerts"]);
    expect(rowsIn(page)).toEqual([
      ["2026-12-19 08:30 UTC", "Listed word", "acct-marsh", "1 in a day, threshold 0 “kestrel run” in the answer", "case-birch case-cedar", "Open", W.closeLink("2026-12-19 08:30 UTC", "acct-marsh")],
      ["2026-12-18 09:00 UTC", "Volume", "R. Hollis", "34 in an hour, threshold 30", "case-alder", "Closed by B. Second, 2026-12-18 11:00 UTC: A training day.", ""],
    ]);
    expect(mainOf(page)).toContain('href="/admin?section=ask-safeguards&amp;close=al-2"');
  });

  it("AK4: Close an alert: its page first; no reason is the page's words and nothing is sent; one about yourself is the Conduit's words and nothing changes; then one POST and a banner once", async () => {
    const m = world();
    const form = await get(m, HOLDER.token, { close: "al-2" });
    expect(form.kind === "page" && form.status).toBe(200);
    expect(fieldOf(html(form), "reason")?.label).toBe(W.reasonLabel);
    expect(await get(m, HOLDER.token, { close: "al-1" })).toEqual({ kind: "not-found" }); // closed already
    expect(await get(m, HOLDER.token, { close: "al-nowhere" })).toEqual({ kind: "not-found" });
    const empty = await post(m, HOLDER.token, { action: "close", alert: "al-2", reason: "  " });
    expect(empty.kind === "page" && empty.status).toBe(422);
    expect(errorSummaryOf(html(empty))?.items.map((i) => i.words)).toEqual([W.reasonMissing]);
    const mine = await post(m, MARSH.token, { action: "close", alert: "al-2", reason: "Mine, fine." });
    expect(mine.kind === "page" && mine.status).toBe(403);
    expect(textOf(mainOf(html(mine)))).toContain("You cannot close an alert about yourself: another holder of the Ask watch must close it.");
    expect(writes(m)).toEqual([`POST /v1/admin/ask-watch/alerts/al-2/close {"reason":"Mine, fine."}`]);
    const session: Session = {};
    const done = await post(m, HOLDER.token, { action: "close", alert: "al-2", reason: "Seen: a test word in a briefing." }, session);
    expect(done).toEqual({ kind: "see-other", location: "/admin?section=ask-safeguards&tab=alerts" });
    expect(session["askSafeguardsSaid"]).toBe(W.closed);
    const after = html(await get(m, HOLDER.token, { tab: "alerts" }, session));
    expect(bannerWords(after)).toEqual([W.closed]);
    expect(session["askSafeguardsSaid"]).toBeUndefined();
    expect(rowsIn(after)[0]?.[5]).toBe("Closed by A. Holder, 2026-12-19 10:00 UTC: Seen: a test word in a briefing.");
  });

  it("AK5: Watches: the six, each off until turned on, with what raises it; a watch's page; a threshold that is no whole number in range is the page's words and nothing is sent; then one PUT", async () => {
    const m = world();
    const page = html(await get(m, HOLDER.token, { tab: "watches" }));
    expect(asked(m)).toEqual(["GET /v1/admin/ask-watch/watches"]);
    expect(rowsIn(page).map((r) => [r[0], r[2], r[3], r[4], r[5]])).toEqual([
      ["Volume", "Off", "30", "an hour", "Never"], ["Breadth", "Off", "5", "a day", "Never"], ["Refusals", "Off", "5", "an hour", "Never"],
      ["Flagged material", "Off", "0", "a day", "Never"], ["Listed word", "Off", "0", "a day", "Never"], ["Hosted use", "Off", "0", "a day", "Never"],
    ]);
    const form = html(await get(m, HOLDER.token, { watch: "volume" }));
    expect(choicesOf(form, "active").map((c) => [c.value, c.checked])).toEqual([["on", false], ["off", true]]);
    expect(fieldOf(form, "threshold")?.value).toBe("30");
    for (const threshold of ["abc", "-1", "100001", "4.5", ""]) {
      const bad = await post(m, HOLDER.token, { action: "watch", watch: "volume", active: "on", threshold });
      expect(bad.kind === "page" && bad.status, threshold).toBe(422);
    }
    expect(await post(m, HOLDER.token, { action: "watch", watch: "sideways", active: "on", threshold: "4" })).toEqual({ kind: "not-found" });
    expect(writes(m)).toEqual([]);
    const done = await post(m, HOLDER.token, { action: "watch", watch: "volume", active: "on", threshold: "40" });
    expect(done).toEqual({ kind: "see-other", location: "/admin?section=ask-safeguards&tab=watches" });
    expect(writes(m)).toEqual([`PUT /v1/admin/ask-watch/watches/volume {"active":true,"threshold":40}`]);
  });

  it("AK6: Words: added by a form; refused in the Conduit's words; a removal asked on its own page first, sending nothing; no listed word in any address or banner", async () => {
    const m = world();
    const page = html(await get(m, HOLDER.token, { tab: "words" }));
    expect(rowsIn(page).map((r) => r.slice(0, 2))).toEqual([["kestrel run", "2026-12-19 10:00 UTC"]]);
    expect(page).not.toMatch(/href="[^"]*kestrel/);
    expect(writes(m)).toEqual([]);
    const empty = await post(m, HOLDER.token, { action: "add-word", word: " " });
    expect(empty.kind === "page" && empty.status).toBe(422);
    const held = await post(m, HOLDER.token, { action: "add-word", word: "Kestrel   RUN" });
    expect(held.kind === "page" && held.status).toBe(409);
    expect(errorSummaryOf(html(held))?.items.map((i) => i.words)).toEqual(["kestrel run is already on the list."]);
    const session: Session = {};
    expect(await post(m, HOLDER.token, { action: "add-word", word: "Grey Heron" }, session)).toEqual({ kind: "see-other", location: "/admin?section=ask-safeguards&tab=words" });
    expect(session["askSafeguardsSaid"]).toBe(W.wordAdded);
    m.calls.splice(0);
    const question = await post(m, HOLDER.token, { action: "remove-word-ask", word: "grey heron" });
    expect(question.kind === "page" && question.status).toBe(200);
    expect(writes(m)).toEqual([]);
    expect(buttonsIn(html(question))).toEqual([{ words: W.removeWordButton("grey heron"), kind: "warning" }]);
    expect(await post(m, HOLDER.token, { action: "remove-word-ask", word: "not listed" })).toEqual({ kind: "not-found" });
    const gone = await post(m, HOLDER.token, { action: "remove-word", word: "grey heron" }, session);
    expect(gone.kind).toBe("see-other");
    expect(writes(m)).toEqual([`POST /v1/admin/ask-watch/words/remove {"word":"grey heron"}`]);
    expect(String(session["askSafeguardsSaid"])).not.toContain("heron");
  });

  it("AK7: Changes: each change in words, who by name, newest first", async () => {
    const m = world();
    await post(m, HOLDER.token, { action: "watch", watch: "volume", active: "on", threshold: "40" });
    await post(m, HOLDER.token, { action: "add-word", word: "grey heron" });
    const page = html(await get(m, HOLDER.token, { tab: "changes" }));
    expect(rowsIn(page)).toEqual([
      ["2026-12-19 10:00 UTC", "A. Holder", "Word added: “grey heron”"],
      ["2026-12-19 10:00 UTC", "A. Holder", "Volume: threshold from 30 to 40"],
      ["2026-12-19 10:00 UTC", "A. Holder", "Volume: turned on"],
    ]);
  });

  /** Every problem with a section as a refusal to `token`: each address and each write must stop at its first Conduit call, refused
   * for want of watch_ask (the call `page.ts` names the right from), write nothing, and answer the same whatever the watch holds. */
  async function refusalProblems(section: AdminSection, token: string): Promise<string[]> {
    const problems: string[] = [];
    const gets: Record<string, string>[] = [{}, { tab: "report" }, { tab: "report", names: "yes" }, { tab: "alerts" }, { tab: "watches" }, { tab: "words" }, { tab: "changes" }, { close: "al-2" }, { close: "al-nowhere" }, { watch: "volume" }, { tab: "report", start: "2026-13-01" }];
    const posts: Record<string, string>[] = [
      { action: "close", alert: "al-2", reason: "Seen." }, { action: "close", alert: "al-nowhere", reason: "" }, { action: "watch", watch: "volume", active: "on", threshold: "1" },
      { action: "watch", watch: "volume", active: "on", threshold: "x" }, { action: "add-word", word: "grey heron" }, { action: "add-word", word: "" },
      { action: "remove-word-ask", word: "kestrel run" }, { action: "remove-word-ask", word: "not listed" }, { action: "remove-word", word: "kestrel run" },
    ];
    const tries: [string, (s: AdminSection, r: Request, c: Conduit) => Promise<SectionOutcome>, Record<string, string>][] = [
      ...gets.map((q) => [`GET ${JSON.stringify(q)}`, (s: AdminSection, r: Request, c: Conduit) => s.get(r, { conduit: c }), q] as [string, (s: AdminSection, r: Request, c: Conduit) => Promise<SectionOutcome>, Record<string, string>]),
      ...posts.map((b) => [`POST ${JSON.stringify(b)}`, (s: AdminSection, r: Request, c: Conduit) => s.post!(r, { conduit: c }), b] as [string, (s: AdminSection, r: Request, c: Conduit) => Promise<SectionOutcome>, Record<string, string>]),
    ];
    for (const [label, call, args] of tries) {
      const answers: string[] = [];
      for (const full of [true, false]) {
        const m = full ? world() : world({ alerts: [], words: [] });
        const door = watched({ conduit: conduitOf(m, token) });
        const req = label.startsWith("GET") ? reqOf(args) : reqOf({}, args);
        const out = await call(section, req, (door.access as { conduit: Conduit }).conduit);
        if (out.kind !== "not-found") problems.push(`${label}: answered ${out.kind}${out.kind === "page" ? ` ${out.status}` : ""}`);
        if (door.refusedRight() !== WATCH_ASK) problems.push(`${label}: the right is not the one refused`);
        if (m.calls.length !== 1) problems.push(`${label}: asked ${m.calls.length} times`);
        if (writes(m).length > 0 && m.calls[0]?.method === "GET") problems.push(`${label}: wrote after a refusal`);
        answers.push(JSON.stringify([out, asked(m)]));
      }
      if (answers[0] !== answers[1]) problems.push(`${label}: answers differ with what the watch holds`);
    }
    return problems;
  }

  it("AK8: access control: to a person holding every administration right but watch_ask (administer_system among them), every tab, page and write stops at its one refused read, names watch_ask, sends nothing more and answers the same whether or not the watch holds anything", async () => {
    expect(await refusalProblems(askSafeguards, ADMIN.token)).toEqual([]);
  });

  it("AK9: offered only to a holder of watch_ask, in Running the service, never by Admin's own rights", () => {
    const declared = SECTIONS.find((s) => s.id === "ask-safeguards");
    expect(declared && { right: declared.right, group: declared.group, label: declared.label }).toEqual({ right: WATCH_ASK, group: "Running the service", label: "Ask safeguards" });
    const offered = (rights: string[]): string[] => navGroups(rights, undefined).flatMap((g) => g.items.map((i) => `${g.label} › ${i.label}`));
    expect(offered(ADMINISTRATION)).not.toContain("Running the service › Ask safeguards");
    expect(offered([WATCH_ASK])).toEqual(["Running the service › Ask safeguards"]);
    const running = offered([...ADMINISTRATION, WATCH_ASK]).filter((l) => l.startsWith("Running the service"));
    expect(running.indexOf("Running the service › Ask safeguards")).toBeGreaterThan(running.indexOf("Running the service › Audit"));
  });

  it("AK10: its card's line is read from the watches, which write no audit row: none to a non-holder", async () => {
    const m = world();
    expect(await summaryOf(conduitOf(m, HOLDER.token), "ask-safeguards")).toBe("No watch on");
    expect(asked(m)).toEqual(["GET /v1/admin/ask-watch/watches"]);
    expect(await summaryOf(conduitOf(world({ on: { volume: 30 } }), HOLDER.token), "ask-safeguards")).toBe("1 of 6 watches on");
    expect(await summaryOf(conduitOf(world(), ADMIN.token), "ask-safeguards")).toBeUndefined();
  });

  it("AK11: no script, no inline style or handler on any page; every form that writes carries the anti-forgery token; each form's action is its green button, a removal red", async () => {
    const m = world();
    const pages = [
      await get(m, HOLDER.token), await get(m, HOLDER.token, { tab: "report", names: "yes" }), await get(m, HOLDER.token, { tab: "alerts" }),
      await get(m, HOLDER.token, { close: "al-2" }), await get(m, HOLDER.token, { tab: "watches" }), await get(m, HOLDER.token, { watch: "volume" }),
      await get(m, HOLDER.token, { tab: "words" }), await get(m, HOLDER.token, { tab: "changes" }), await post(m, HOLDER.token, { action: "remove-word-ask", word: "kestrel run" }),
    ];
    for (const out of pages) {
      const main = mainOf(html(out));
      expect(main).not.toMatch(/<script|\son[a-z]+=|\sstyle=/i);
      for (const form of main.match(/<form method="post"[\s\S]*?<\/form>/g) ?? []) expect(form).toContain('name="_csrf" value="csrf-T"');
      expect(main).not.toMatch(/type="password"/);
    }
    expect(buttonsIn(html(pages[3] as SectionOutcome))).toEqual([{ words: W.closeButton, kind: "main" }]);
    expect(buttonsIn(html(pages[5] as SectionOutcome))).toEqual([{ words: W.save, kind: "main" }]);
  });

  it("AK12: the refusal check sees a section that draws before it asks (planted): it is not ask safeguards' own luck", async () => {
    const planted: AdminSection = { ...askSafeguards, get: async () => ({ kind: "page", status: 200, template: "admin/ask-safeguards", context: {}, frame: true }) };
    expect((await refusalProblems(planted, ADMIN.token)).filter((p) => p.startsWith("GET")).length).toBeGreaterThan(0);
  });
});
