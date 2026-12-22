/**
 * 0.7.6 item 3b.1, Ask beside the graph (CANDIDATES_0.7.6 row 3b.1; the release brief's group 3b; the frozen v9 prototype's `graph.html`
 * `showAsk()` box): one Ask component in two places. The graph's side panel is drawn from the same `askPanel` parts as the Ask page, built
 * by the same builder (`server/views/askPanel.ts`, `turnOf`, through `besideOf`), over the read the graph's Ask already made. A source
 * number lights its items on the graph (scripts on: the page's data names, per source number, only the items on the reader's graph); with
 * scripts off it leads to its row in Sources and the marker's page, as the Ask page's. A cited item not on the graph is offered to be
 * brought in by the Ask page's own marker post (`POST .../working-set/add-by-ids`, as the person). The panel gives way to the full Ask page
 * at a narrow width or a high zoom (a media query in the pack's CSS; the link to the full page is always drawn).
 *
 * Opened with the kit against `test/recorded/batch8-graph-ask.json` (an Editor holding ask_model and investigate; the latest answer cites
 * `[S-1]`, VANCE, Callum, `n-vance`).
 *
 * Which test fails if it is broken (rule 12):
 *  - the panel not drawn from the askPanel parts, or its answer not the Ask page's own turn                          -> GB1
 *  - the graph's Ask drawn from a copy of the builder, not the shared one                                             -> GB2
 *  - a source number lighting nothing, or an item not on the reader's graph named for lighting                        -> GB3
 *  - a cited item not on the graph not offered to be brought in, or the offer carrying an item's id                   -> GB4
 *  - bringing in not the Ask page's marker post, not as the person, or not back to the graph with Ask open            -> GB5
 *  - an item the reader cannot see named, counted or offered (rule 7)                                                 -> GB6
 *  - the panel not giving way to the full page at a narrow width, or no link to the full page                         -> GB7
 *  - with scripts off a source number leading nowhere, or the bring-in not a plain form                              -> GB8
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { closeAll, openPage, recording } from "../kit/page.js";
import type { Recording } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { submit } from "../kit/scriptsOff.js";
import { traceOf } from "./askTrace.js";

afterEach(closeAll);

const GRAPH = "/cases/graph?case=c-harbour";
const OPEN = `${GRAPH}&ask=open`;
const QUESTIONS = "GET /v1/investigations/c-harbour/questions";
const MEMBERS = "GET /v1/investigations/c-harbour/working-set/members";
const ADD = "POST /v1/investigations/c-harbour/working-set/add-by-ids";
const docOf = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const node = (id: string, name: string) => ({ id, type: "Person", properties: { name }, handling: { classification: "OFFICIAL", handling_code: null, caveats: [] }, datasets: [] });

/** The recording with the reader's graph holding `members`, the conversation as the route sends it changed by `conversation`, and any
 * other answer replaced. */
function world(members: string[], conversation: (list: Record<string, unknown>[]) => Record<string, unknown>[] = (l) => l, over: Record<string, { status: number; body: unknown }> = {}): Recording {
  const base = recording("batch8-graph-ask");
  return {
    ...base,
    answers: base.answers.map((a) => {
      if (a.request in over) return { ...a, ...over[a.request] };
      if (a.request === QUESTIONS) return { ...a, body: conversation(a.body as Record<string, unknown>[]) };
      if (a.request === MEMBERS) return { ...a, body: { nodes: members.map((id) => node(id, id)), edges: [] } };
      return a;
    }),
  };
}
const pageDataOf = (doc: Document): Record<string, unknown> => JSON.parse(doc.getElementById("page-data")?.textContent ?? "{}") as Record<string, unknown>;

describe("Ask beside the graph (0.7.6 item 3b.1)", () => {
  it("GB1: the side panel is the askPanel component: the latest answer as the Ask page draws it, its quiet line and Sources, the composer; no trace", { timeout: 30_000 }, async () => {
    const traced = world([], (list) => list.map((a, i) => (i === list.length - 1 ? { ...a, trace: traceOf() } : a)));
    const page = await openPage(OPEN, { recording: traced });
    expect(page.status).toBe(200);
    const doc = docOf(page.html);
    const panel = doc.querySelector('[data-panel-frame="side"] #graph-ask [data-ask-panel]');
    expect(panel, "the askPanel part, in the side column").not.toBeNull();
    const answer = panel?.querySelector("[data-ask-answer]");
    expect(words(answer?.querySelector(".app-ask-answer__heading"))).toBe("Where is the Kestrel mentioned?");
    expect(words(answer?.querySelector("[data-ask-text]"))).toBe("The Kestrel is in the ledger. [S-1]");
    expect(words(answer?.querySelector("[data-ask-quiet]"))).toContain("Suggested by AI");
    expect(words(answer?.querySelector("[data-ask-quiet]"))).toContain("granite4-case-test");
    expect(answer?.querySelector("[data-ask-sources]")?.hasAttribute("open")).toBe(false);
    // The brief's panel: the safeguards' count is drawn; "How this was answered" stays on the full page.
    expect(answer?.querySelector(".app-ask-checklist__counts")).not.toBeNull();
    expect(answer?.querySelector("[data-ask-marks]")).toBeNull();
    // The composer: one form with the two chips, reading what the graph holds unless chosen otherwise.
    const composer = doc.querySelector("#graph-ask form.app-ask-composer");
    expect(composer?.querySelector('select[name="engine"]')).not.toBeNull();
    expect((composer?.querySelector('select[name="read_from"]') as HTMLSelectElement | null)?.value).toBe("graph");
    expect(composer?.querySelector('input[name="back"]')?.getAttribute("value")).toBe("graph");
    // The same turn as the Ask page's own, word for word.
    const own = docOf((await openPage("/cases/ask?case=c-harbour&conversation=q-case", { recording: traced })).html);
    expect(words(own.querySelector("#answer-5 [data-ask-text]"))).toBe(words(answer?.querySelector("[data-ask-text]")));
    expect(words(own.querySelector("#answer-5 [data-ask-quiet]"))).toBe(words(answer?.querySelector("[data-ask-quiet]")));
    await checkPage(page);
  });

  it("GB2: the graph's Ask is built by the shared builder and drawn by the shared parts, with no copy of either", () => {
    const root = join(import.meta.dirname, "..", "..");
    const server = readFileSync(join(root, "server", "liveGraph.ts"), "utf8");
    expect(server).toMatch(/import \{[^}]*\bbesideOf\b[^}]*\} from "\.\/views\/askPanel\.js"/);
    for (const copied of ["function turnOf", "function sourcesOf", "function sentencesOf", "function safeguardsOf", "SOURCE = /"]) expect(server.includes(copied), copied).toBe(false);
    const template = readFileSync(join(root, "tree-govuk", "graph-ask.njk"), "utf8");
    expect(template).toContain('{% from "ui/askPanel.njk" import askPanel %}');
    expect(template).toContain('{% from "ui/askComposer.njk" import askComposer %}');
    expect(template).not.toMatch(/data-ask-text|app-ask-answer__/);
  });

  it("GB3: each source number names, for lighting, only its items on the reader's graph; an item off the graph is named for nothing", { timeout: 30_000 }, async () => {
    const on = docOf((await openPage(OPEN, { recording: world(["n-vance", "n-other"]) })).html);
    expect(pageDataOf(on)["askLight"]).toEqual({ "[S-1]": ["n-vance"] });
    expect(on.querySelector('#graph-ask a[data-ask-source]')?.textContent).toBe("[S-1]");
    expect(on.getElementById("graph-ask-lit")?.getAttribute("role")).toBe("status");
    const off = docOf((await openPage(OPEN, { recording: world(["n-other"]) })).html);
    expect(pageDataOf(off)["askLight"]).toEqual({ "[S-1]": [] });
    // Closed, nothing is named for lighting.
    const closed = docOf((await openPage(GRAPH, { recording: world(["n-vance"]) })).html);
    expect(pageDataOf(closed)["askLight"]).toBeUndefined();
  });

  it("GB4: a cited item not on the graph is offered to be brought in, by its source number and name, never by an item's id", { timeout: 30_000 }, async () => {
    const page = await openPage(OPEN, { recording: world(["n-other"]) });
    const doc = docOf(page.html);
    const bring = doc.querySelector("#graph-ask [data-ask-bring]");
    expect(bring).not.toBeNull();
    const form = bring?.querySelector("form");
    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.getAttribute("action")).toBe("/cases/ask?case=c-harbour");
    const fields = Object.fromEntries(Array.from(form?.querySelectorAll("input") ?? []).filter((i) => i.name !== "_csrf").map((i) => [i.name, i.value]));
    expect(fields).toEqual({ answer_id: "q-case", marker: "s1", back: "graph" });
    expect(words(bring)).toContain("[S-1] VANCE, Callum");
    expect(form?.querySelector("button")?.getAttribute("aria-label")).toBe("Bring onto the graph: [S-1] VANCE, Callum");
    expect(bring?.innerHTML).not.toContain("n-vance");
    // On the graph already: nothing to bring in.
    const there = docOf((await openPage(OPEN, { recording: world(["n-vance"]) })).html);
    expect(there.querySelector("#graph-ask [data-ask-bring]")).toBeNull();
    // A reader not offered to put items on the graph (no investigate) is offered no bring-in.
    const viewer = world(["n-other"], (l) => l, { "GET /v1/me/rights": { status: 200, body: { rights: ["ask_model"] } } });
    expect(docOf((await openPage(OPEN, { recording: viewer })).html).querySelector("#graph-ask [data-ask-bring]")).toBeNull();
    // The graph's items unread: nothing is offered (it cannot be told what is on the graph).
    const unread = world([], (l) => l, { [MEMBERS]: { status: 500, body: { detail: "down" } } });
    const withMe = { ...unread, answers: [...unread.answers, { request: "GET /v1/me", status: 200, body: { id: "kc-analyst-0001", clearance: "OFFICIAL-SENSITIVE", org_unit: "North unit", roles: ["analyst"], receivable_handling_codes: ["OPEN"] } }] };
    expect(docOf((await openPage(OPEN, { recording: withMe })).html).querySelector("#graph-ask [data-ask-bring]")).toBeNull();
    await checkPage(page);
  });

  it("GB5: bringing in is the Ask page's marker post, as the person: that marker's items alone, then the graph with Ask open and what was put said", { timeout: 30_000 }, async () => {
    const page = await openPage(OPEN, { recording: world(["n-other"]) });
    const after = await submit(page, { button: "Bring onto the graph" }, {});
    const sent = page.conduit.sent.filter((s) => s.request === ADD);
    expect(sent.map((s) => JSON.parse(s.body))).toEqual([{ node_ids: ["n-vance"], link_ids: [] }]);
    expect(after.url).toBe("/cases/graph?case=c-harbour&ask=open");
    expect(after.status).toBe(200);
    expect(words(docOf(after.html).querySelector(".govuk-notification-banner"))).toBe("[S-1] VANCE, Callum: 1 item put on the case's graph.");
  });

  it("GB6: an item the reader cannot see is neither named, counted nor offered: an answer citing it is left out by the route, and an add that could not show an item says nothing of it", { timeout: 30_000 }, async () => {
    // The answer citing QUILL, Ada (`n-offview`, outside this reader's view) is the senior's; the route leaves it out of this reader's
    // conversation with no gap and no count (`QuestionsService._shown`), so the panel is drawn from the answers sent alone.
    const hidden = { id: "q-offview", question: "Who is Quill?", answer: "Quill is in the log [S-1].", search_citations: [{ number: 1, label: "[S-1]", name: "QUILL, Ada", type: "Person", why: "named", node_ids: ["n-offview"], classification: "OFFICIAL" }] };
    const seniorSees = world(["n-other"], (l) => [...l, { ...(l[l.length - 1] as Record<string, unknown>), ...hidden, conversation_id: "q-offview" }]);
    const senior = docOf((await openPage(OPEN, { recording: seniorSees })).html);
    expect(words(senior.querySelector("#graph-ask [data-ask-bring]"))).toContain("QUILL, Ada");
    const page = await openPage(OPEN, { recording: world(["n-other"]) });
    for (const said of ["n-offview", "QUILL", "Quill", "could not be shown", "not shown", "withheld"]) expect(page.html.includes(said), said).toBe(false);
    const doc = docOf(page.html);
    expect(Array.from(doc.querySelectorAll("#graph-ask [data-ask-bring] form")).map((f) => f.querySelector('input[name="marker"]')?.getAttribute("value"))).toEqual(["s1"]);
    // An item that became hidden between the read and the add: the add's not_shown is not said, nor counted, on the graph.
    const base = recording("batch8-graph-ask");
    const added = base.answers.find((a) => a.request === ADD)?.body as Record<string, unknown>;
    const page2 = await openPage(OPEN, { recording: world(["n-other"], (l) => l, { [ADD]: { status: 200, body: { ...added, not_shown: 1 } } }) });
    const after = await submit(page2, { button: "Bring onto the graph" }, {});
    expect(after.url).toBe("/cases/graph?case=c-harbour&ask=open");
    const banner = words(docOf(after.html).querySelector(".govuk-notification-banner"));
    expect(banner).toBe("[S-1] VANCE, Callum: 0 items put on the case's graph.");
    expect(after.html).not.toContain("could not be shown");
  });

  it("GB7: the panel gives way to the full Ask page at a narrow width or high zoom; the link to the full page is always drawn, to the answer's conversation", { timeout: 30_000 }, async () => {
    const page = await openPage(OPEN, { recording: world([]) });
    const doc = docOf(page.html);
    const full = doc.querySelector("#graph-ask [data-ask-full] a");
    expect(full?.getAttribute("href")).toBe("/cases/ask?case=c-harbour&conversation=q-case");
    expect(full?.closest("[data-ask-beside-body]"), "the link stays when the panel gives way").toBeNull();
    expect(doc.querySelector("#graph-ask [data-ask-beside-body] [data-ask-panel]")).not.toBeNull();
    const css = readFileSync(join(import.meta.dirname, "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");
    expect(css).toMatch(/@media \(max-width: 40\.0525em\) \{ \.govuk-template \.app-ask-beside__body \{ display: none; \} \}/);
    // Nobody has asked yet: the full page is the Ask page's start.
    const none = world([], () => []);
    const empty = docOf((await openPage(OPEN, { recording: none })).html);
    expect(empty.querySelector("#graph-ask [data-ask-full] a")?.getAttribute("href")).toBe("/cases/ask?case=c-harbour");
  });

  it("GB8: with scripts off a source number leads to its row in Sources, which leads to the marker's page; the bring-in is a plain form", { timeout: 30_000 }, async () => {
    const page = await openPage(OPEN, { recording: world(["n-other"]) });
    const doc = docOf(page.html);
    const number = doc.querySelector("#graph-ask a[data-ask-source]");
    const target = (number?.getAttribute("href") ?? "").slice(1);
    const row = doc.getElementById(target);
    expect(row, "the source number's row").not.toBeNull();
    expect(row?.closest("[data-ask-sources]")).not.toBeNull();
    const marker = row?.closest("tr")?.querySelector("a");
    expect(marker?.getAttribute("href")).toBe("/cases/ask?case=c-harbour&answer=q-case&marker=s1#marker");
    const opened = await openPage(marker?.getAttribute("href") ?? "", { recording: world(["n-other"]) });
    expect(opened.status).toBe(200);
    expect(docOf(page.html).querySelector("#graph-ask [data-ask-bring] form button")?.getAttribute("type") ?? "submit").toBe("submit");
  });
});
