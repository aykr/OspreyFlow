/**
 * The board on the GOV.UK pages with no script (the owner's p32, 20 December: "Draw on this sketch" a heading with nothing under it, "Your
 * sketch" and "Added on this sketch" empty boxes, the item list apart from them; adviser 041; items 7.8, 8.26 and 8.35). The scripts-off board
 * follows v9: the tool row (Add an item, with Draw a link and Same as beside it for a reader who may draw), the picture, and the items in a
 * table in plain view, each of the reader's own with its actions in its row; nothing is left as a heading or a box with nothing in it.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a heading with nothing under it, or a box with only a heading                                              -> BS1, BS3
 *  - the items listed apart from the board, in a fold, or the reader's own actions apart from their items       -> BS2
 *  - Draw a link and Same as drawn apart from the tool row, or to a reader who may not draw                     -> BS2, BS4
 *  - a new sketch showing boxes for what it does not yet hold                                                   -> BS3
 *  - a sketch a reader may only read showing the actions of one who may draw                                    -> BS4
 */
import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { FOOTER_TAB_STOPS } from "../support/footerStops.js";
import { CASE_FRAME_READS, CASE_LIST_READ, FRAME_READS } from "../support/frameRead.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { boardView } from "../../server/views/boardsWords.js";
import { LEVEL_REFUSAL, NOT_CREATOR, NOT_FOUND_BOARD, NOT_FOUND_CASE, boardsConduit, openedOf, rightRefusal } from "./boardsConduit.js";
import type { Assertion, Board, BoardsConduit, BoardsConduitOptions, Call, Item, Link, Reader } from "./boardsConduit.js";
import { withoutCaseBar } from "../support/caseBar.js";

// ------------------------------------------------------------------------------------------------ the world

const PATH = "/cases/boards";
const NOWHERE = "/nothing-is-served-here";
const CASE = "c-harbour";
const UNIT = "harbour-unit";
const ALEX = "acct-alex";
const BLAKE = "acct-blake";
const listOf = (): string => `${PATH}?case=${CASE}`;
const boardOf = (boardId = "b-quay"): string => `${listOf()}&board=${encodeURIComponent(boardId)}`;
const addOf = (boardId = "b-quay"): string => `${boardOf(boardId)}&add=item`;
const addTypeOf = (type: string, boardId = "b-quay"): string => `${addOf(boardId)}&type=${encodeURIComponent(type)}`;
const linkOf = (boardId = "b-quay"): string => `${boardOf(boardId)}&add=link`;
const changeOf = (item: string, boardId = "b-quay"): string => `${boardOf(boardId)}&change=${encodeURIComponent(item)}`;
const withdrawOf = (item: string, boardId = "b-quay"): string => `${boardOf(boardId)}&withdraw=${encodeURIComponent(item)}`;

const GRADE = { scheme: "5x5x5", source: "B", intelligence: "2", handling: "1" };
const drawnBy = (author: string, item: string, board: string, label: string): Assertion => ({ label, grading: GRADE, source_note: "Seen from the wall", source_document: null, asserted_by: author, item_id: item, board_id: board });

const ITEMS: Item[] = [
  { id: "d-tall", type: "Person", properties: { family_name: "Unknown" }, marking: "OFFICIAL", drawn: drawnBy(ALEX, "i-tall", "b-quay", "Tall man") },
  { id: "n-vessel", type: "Vessel", properties: { name: "Morning Star" }, marking: "OFFICIAL" },
  { id: "d-crew", type: "Person", properties: { family_name: "Crew" }, marking: "OFFICIAL", drawn: drawnBy(BLAKE, "i-crew", "b-shift", "Night crew") },
  { id: "d-hidden", type: "Person", properties: { family_name: "Hidden" }, marking: "SECRET", drawn: drawnBy(ALEX, "i-hidden", "b-quay", "Hidden man") },
  { id: "d-other", type: "Person", properties: { family_name: "Other" }, marking: "OFFICIAL", drawn: drawnBy(ALEX, "i-other", "b-other", "Other man") },
  { id: "d-sensitive", type: "Person", properties: { family_name: "Lark" }, marking: "OFFICIAL-SENSITIVE", drawn: drawnBy(ALEX, "i-sensitive", "b-quay", "Lark") },
];
const LINKS: Link[] = [
  { id: "l-boards", type: "OWNS", source: "d-tall", target: "n-vessel", marking: "OFFICIAL", drawn: drawnBy(ALEX, "i-boards", "b-quay", "Boards at night") },
  { id: "l-hidden", type: "KNOWS", source: "d-tall", target: "d-hidden", marking: "SECRET", drawn: drawnBy(ALEX, "i-l-hidden", "b-quay", "Meets") },
  { id: "l-elsewhere", type: "KNOWS", source: "d-tall", target: "d-other", marking: "OFFICIAL", drawn: drawnBy(ALEX, "i-l-other", "b-other", "Knows") },
];
const BOARDS: Board[] = [
  { id: "b-quay", case_id: CASE, name: "Quay sketch", created_by: ALEX, created_at: "2026-11-10T09:30:00Z", shared: false, references: ["n-vessel", "d-crew", "d-hidden"], drawn: ["d-tall", "d-sensitive"] },
  { id: "b-other", case_id: CASE, name: "Other sketch", created_by: ALEX, created_at: "2026-11-11T09:30:00Z", shared: false, references: [], drawn: ["d-other"] },
  { id: "b-lone", case_id: CASE, name: "Lone sketch", created_by: ALEX, created_at: "2026-11-12T09:30:00Z", shared: false, references: [], drawn: [] },
  { id: "b-shift", case_id: CASE, name: "Night shift", created_by: BLAKE, created_at: "2026-10-21T22:15:00Z", shared: true, references: [], drawn: ["d-crew"] },
  { id: "b-blake", case_id: CASE, name: "Blake's private board", created_by: BLAKE, created_at: "2026-10-22T08:00:00Z", shared: false, references: [], drawn: [] },
];

const conduits: BoardsConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  conduit: BoardsConduit;
  options: BoardsConduitOptions;
  reader: Reader;
  cookie: string;
  csrf: string;
}

interface WorldOptions extends Partial<Omit<BoardsConduitOptions, "readers">> {
  rights?: string[];
  viewerCases?: string[];
  as?: string;
}

const BOTH = ["investigate", "submit_data"];

async function world(options: WorldOptions = {}): Promise<World> {
  const token = bearer();
  const { rights, viewerCases, as, ...rest } = options;
  const reader: Reader = { token, id: as ?? ALEX, unit: UNIT, rights: rights ?? BOTH, cases: [CASE], viewerCases: viewerCases ?? [], clearance: "OFFICIAL-SENSITIVE" };
  const conduitOptions: BoardsConduitOptions = { readers: [reader], cases: [{ id: CASE, owning_unit: UNIT }], boards: BOARDS, items: ITEMS, links: LINKS, ...rest };
  const conduit = await boardsConduit(conduitOptions);
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const res = await request(app).get("/session/sign-in");
  const cookie = cookieFrom(res);
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, options: conduitOptions, reader, cookie, csrf: csrfFromPage(home.text) };
}

const getAs = (w: World, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const postAs = (w: World, path: string, fields: Record<string, string>) =>
  request(w.app).post(path).set("Cookie", w.cookie).type("form").send(new URLSearchParams(fields).toString());

const lines = (calls: readonly Call[]): string[] => calls.map((c) => `${c.method} ${c.url}`);
const writes = (calls: readonly Call[]): Call[] => calls.filter((c) => c.method !== "GET");
const base = `/v1/investigations/${CASE}`;

// ------------------------------------------------------------------------------------------------ reading a page

// The case bar is the frame's, as the sign-out is (0.7.5 batch 8): this page's own checks are of its own content.
const strip = (html: string): string => withoutCaseBar(html).replace(/<!--[\s\S]*?-->/g, "");
const unescape = (s: string): string => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const attr = (tag: string, name: string): string | undefined => {
  const found = new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
  return found === undefined ? undefined : unescape(found);
};
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(strip(html))?.[1] ?? "";
const mainText = (html: string): string => unescape(textOf(mainOf(html)));
const h1Of = (html: string): string => unescape(textOf(/<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(mainOf(html))?.[1] ?? ""));
const withoutNonce = (html: string): string => html.replace(/nonce="[^"]*"/g, 'nonce="N"');
const linksOf = (html: string): { href: string; text: string }[] =>
  [...mainOf(html).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ href: attr(m[1] as string, "href") ?? "", text: unescape(textOf(m[2] as string)) }));
const hrefOf = (html: string, text: string): string | undefined => linksOf(html).find((l) => l.text === text)?.href;

interface Form {
  method: string;
  action: string;
  hidden: Record<string, string>;
  inner: string;
}
function formsOf(html: string): Form[] {
  return [...mainOf(html).matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)].map((found) => {
    const inner = found[2] as string;
    const hidden = Object.fromEntries(
      [...inner.matchAll(/<input\b([^>]*)>/g)].map((m) => m[1] as string).filter((a) => attr(a, "type") === "hidden").map((a) => [attr(a, "name") ?? "", attr(a, "value") ?? ""]),
    );
    return { method: attr(found[1] as string, "method") ?? "", action: attr(found[1] as string, "action") ?? "", hidden, inner };
  });
}
const formFor = (html: string, action: string): Form | undefined => formsOf(html).find((f) => f.hidden["action"] === action);

/** The radios of a name, by value, with which is chosen. */
const radios = (form: Form | undefined, name: string): { value: string; checked: boolean }[] =>
  [...(form?.inner ?? "").matchAll(/<input\b([^>]*)>/g)]
    .map((m) => m[1] as string)
    .filter((a) => attr(a, "type") === "radio" && attr(a, "name") === name)
    .map((a) => ({ value: attr(a, "value") ?? "", checked: /\schecked\b/.test(a) }));
/** The marking drop-down's choices (UX21 M8: the shared `markingSelect`), by code, with which is chosen; its empty first choice left
 * out. */
const marks = (form: Form | undefined): { value: string; checked: boolean }[] =>
  optionsOf(form, "marking").filter((o) => o.value !== "").map((o) => ({ value: o.value, checked: o.selected }));
/** A choice's options, by value and words, with which is chosen: a select's options, or, for a short choice drawn as radios (0.7.5,
 * REQ-006), its radios with their labels' words (no "Choose": a radio group has no placeholder). */
const optionsOf = (form: Form | undefined, name: string): { value: string; text: string; selected: boolean }[] => {
  const inner = form?.inner ?? "";
  const select = new RegExp(`<select\\b[^>]*\\sname="${name.replace(".", "\\.")}"[^>]*>([\\s\\S]*?)</select>`).exec(inner)?.[1];
  if (select !== undefined) return [...select.matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map((m) => ({ value: attr(m[1] as string, "value") ?? "", text: unescape(textOf(m[2] as string)), selected: /\sselected\b/.test(m[1] as string) }));
  return [...inner.matchAll(/<input\b([^>]*)>/g)]
    .map((m) => m[1] as string)
    .filter((a) => attr(a, "type") === "radio" && attr(a, "name") === name)
    .map((a) => {
      const label = new RegExp(`<label\\b[^>]*\\sfor="${attr(a, "id") ?? ""}"[^>]*>([\\s\\S]*?)</label>`).exec(inner)?.[1] ?? "";
      return { value: attr(a, "value") ?? "", text: unescape(textOf(label)).trim(), selected: /\schecked\b/.test(a) };
    });
};
/** Each choice drawn as radios: its legend's words, by the radios' name. */
function legends(form: Form | undefined): Record<string, string> {
  const dom = new JSDOM(`<form>${form?.inner ?? ""}</form>`);
  try {
    const out: Record<string, string> = {};
    for (const radio of Array.from(dom.window.document.querySelectorAll<HTMLInputElement>("input[type=radio]"))) {
      if (out[radio.name] !== undefined) continue;
      out[radio.name] = (radio.closest("fieldset")?.querySelector(":scope > legend")?.textContent ?? "").trim();
    }
    return out;
  } finally {
    dom.window.close();
  }
}
const valueOf = (form: Form | undefined, name: string): string | undefined => {
  const input = [...(form?.inner ?? "").matchAll(/<input\b([^>]*)>/g)].map((m) => m[1] as string).find((a) => attr(a, "name") === name && attr(a, "type") !== "radio");
  if (input !== undefined) return attr(input, "value") ?? "";
  const area = new RegExp(`<textarea\\b[^>]*\\sname="${name}"[^>]*>([\\s\\S]*?)</textarea>`).exec(form?.inner ?? "")?.[1];
  return area === undefined ? undefined : unescape(area);
};
/** Each labelled field of a form: its label's words, by the field's name. */
function labelled(form: Form | undefined): Record<string, string> {
  const inner = form?.inner ?? "";
  const out: Record<string, string> = {};
  for (const m of inner.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
    const attrs = m[2] as string;
    if (attr(attrs, "type") === "hidden" || attr(attrs, "type") === "radio") continue;
    const id = attr(attrs, "id");
    const label = id === undefined ? undefined : new RegExp(`<label\\b[^>]*\\sfor="${id}"[^>]*>([\\s\\S]*?)</label>`).exec(inner)?.[1];
    out[attr(attrs, "name") ?? ""] = label === undefined ? "" : unescape(textOf(label)).trim();
  }
  return out;
}

/** A part of the page with the `hidden` attribute (FE3's drop form, which only a script shows): never a stop, as in a browser. */
const HIDDEN_PART = /<(section|div|p)\b[^>]*\shidden\b[^>]*>[\s\S]*?<\/\1>/g;

/** Every stop of the page, in its order: a link, a button, a field that is not hidden. */
function stops(html: string): string[] {
  const found: string[] = [];
  for (const m of strip(html).replace(HIDDEN_PART, "").matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>|<(input|select|textarea)\b([^>]*)>/g)) {
    const tag = (m[1] ?? m[4]) as string;
    const attrs = (m[2] ?? m[5]) as string;
    if (tag === "input" && attr(attrs, "type") === "hidden") continue;
    if (tag === "a" && attr(attrs, "href") === undefined) continue;
    found.push(tag === "a" || tag === "button" ? `${tag}: ${unescape(textOf(m[3] ?? "")).trim()}` : `${tag}: ${attr(attrs, "name") ?? ""}${attr(attrs, "type") === "radio" ? `=${attr(attrs, "value") ?? ""}` : ""}`);
  }
  return found;
}

/** The banner the board's next view says, or `undefined`. */
const bannerOf = (html: string): string | undefined =>
  /<div class="govuk-notification-banner govuk-notification-banner--success" role="alert"[\s\S]*?<p class="govuk-notification-banner__heading">([\s\S]*?)<\/p>/.exec(mainOf(html))?.[1]?.trim().replace(/&#39;/g, "'");

/** The labels the reader's own items' summary list holds, in order. */
const ownListed = (html: string): string[] =>
  [...(/<dl class="board-mine">([\s\S]*?)<\/dl>/.exec(mainOf(html))?.[1] ?? "").matchAll(/<dt>([\s\S]*?)<\/dt>/g)].map((m) => unescape(textOf(m[1] as string)).trim());


// ------------------------------------------------------------------------------------------------ the cases (BS)

/** Every heading in the main landmark with nothing after it before the next heading of its level or higher, or the end: the page's own
 * words, not a table's. A heading is empty when no text, list, table, form or link follows it. */
function emptyHeadings(html: string): string[] {
  const doc = new JSDOM(`<main>${mainOf(html)}</main>`).window.document;
  const out: string[] = [];
  for (const h of Array.from(doc.querySelectorAll("main h2, main h3"))) {
    const level = Number(h.tagName.slice(1));
    let node: Element | null = h.nextElementSibling;
    let has = false;
    while (node !== null && !(/^H[1-6]$/.test(node.tagName) && Number(node.tagName.slice(1)) <= level)) {
      if (node.textContent?.trim() !== "" || node.querySelector("input, select, table, textarea, button, a") !== null) has = true;
      node = node.nextElementSibling;
    }
    // A heading that opens a landmark (an aside or section) holds its content as the landmark's other children.
    const holder = h.parentElement;
    if (!has && holder !== null && holder.tagName !== "MAIN" && holder.tagName !== "DIV") {
      has = Array.from(holder.children).some((c) => c !== h && !/^H[1-6]$/.test(c.tagName) && (c.textContent?.trim() !== "" || c.querySelector("input, a, table") !== null));
    }
    if (!has) out.push((h.textContent ?? "").trim());
  }
  return out;
}
/** A box (aside, section, details) whose only content is a heading. */
function emptyBoxes(html: string): string[] {
  const doc = new JSDOM(`<main>${mainOf(html)}</main>`).window.document;
  return Array.from(doc.querySelectorAll("main aside, main section"))
    .filter((b) => Array.from(b.children).every((c) => /^H[1-6]$/.test(c.tagName) || (c.textContent?.trim() === "" && c.querySelector("input, a, table, button") === null)))
    .map((b) => (b.querySelector("h2, h3")?.textContent ?? b.tagName).trim());
}
const tableOf = (html: string, caption: string): string => new RegExp(`<table[^>]*>\\s*<caption[^>]*>${caption}</caption>[\\s\\S]*?</table>`).exec(mainOf(html))?.[0] ?? "";

describe("the board with no script follows v9 (p32; 041; 7.8, 8.26, 8.35)", () => {
  it("BS1: no heading has nothing under it, and no box holds only a heading", async () => {
    const w = await world();
    for (const board of ["b-quay", "b-lone", "b-shift"]) {
      const html = (await getAs(w, boardOf(board))).text;
      expect(emptyHeadings(html), board).toEqual([]);
      expect(emptyBoxes(html), board).toEqual([]);
    }
  });

  it("BS2: the items are a table in plain view, not in a fold, each of the reader's own with its actions in its row; the tools sit in the tool row", async () => {
    const w = await world();
    const html = (await getAs(w, boardOf())).text;
    const drawn = tableOf(html, "Drawn items on this sketch");
    expect(drawn).not.toBe("");
    expect(new JSDOM(`<main>${mainOf(html)}</main>`).window.document.querySelector("details table")).not.toBeNull(); // the other tables stay folded
    expect(new JSDOM(`<main>${mainOf(html)}</main>`).window.document.querySelector("details")?.contains(new JSDOM(drawn).window.document.querySelector("table"))).toBe(false);
    const doc = new JSDOM(`<main>${mainOf(html)}</main>`).window.document;
    const rows = Array.from(doc.querySelectorAll("table")).find((t) => t.querySelector("caption")?.textContent === "Drawn items on this sketch")?.querySelectorAll("tbody tr") ?? [];
    const row = (name: string): string => Array.from(rows).find((r) => r.textContent?.includes(name))?.textContent?.replace(/\s+/g, " ") ?? "";
    expect(row("Tall man")).toContain("Change Tall man");
    expect(row("Tall man")).toContain("Picture Tall man");
    expect(row("Tall man")).toContain("Withdraw Tall man");
    expect(row("Night crew")).not.toContain("Change");
    // No stray section: the tools are in the tool row.
    expect(mainText(html)).not.toContain("Draw on this sketch");
    expect(mainText(html)).not.toContain("Your drawn items");
    const tools = /<div class="board-tools"[\s\S]*?<\/div>/.exec(mainOf(html))?.[0] ?? "";
    expect(textOf(tools)).toContain("Add an item");
    expect(textOf(tools)).toContain("Draw a link");
    expect(textOf(tools)).toContain("Same as…");
  });

  it("BS3: a sketch with nothing on it yet says so and offers Add an item; no counts box, no empty headings", async () => {
    const w = await world();
    const html = (await getAs(w, boardOf("b-lone"))).text;
    expect(mainText(html)).toContain("Add an item");
    expect(mainText(html)).not.toContain("Your sketch");
    expect(mainText(html)).not.toContain("Draw on this sketch");
    expect(emptyHeadings(html)).toEqual([]);
  });

  it("BS4: a reader who may only read has no tools and no actions column, and nothing empty", async () => {
    const w = await world({ rights: ["investigate"], as: BLAKE });
    const html = (await getAs(w, boardOf("b-shift"))).text;
    expect(mainText(html)).not.toContain("Add an item");
    expect(mainText(html)).not.toContain("Draw a link");
    expect(tableOf(html, "Drawn items on this sketch")).not.toContain("Actions");
    expect(emptyHeadings(html)).toEqual([]);
    expect(emptyBoxes(html)).toEqual([]);
  });
});
