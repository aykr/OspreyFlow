/**
 * Home's cards (0.7.5, ruling R18 of 2 December 2026; the owner's sketch `HOME_CARDS_SKETCH_2026-12-02.html`, whose figures are
 * invented). Each card: the task name, who it is for, one sentence, a live summary in place of a picture, and a guide link. No drawn
 * thumbnail and no one-letter shortcut.
 *
 *   Analyse networks  the cases open to you, and "Continue:" linking the person's last case (the last case page drawn for them in
 *                     this session, named only while it is still in their own case list: rule 3, the Conduit's list decides);
 *   Load data         the rows held for review (the domain model's "n of m types mapped" waits for batch 1's dataset map);
 *   Rules and alerts  the alerts waiting for you, large (open in your team's queue, or claimed by you), and the team-queue line;
 *   Admin             for administrators only: the services' health in one line.
 *
 * Which test fails if it is broken (rule 12):
 *  - a card missing its who, sentence or guide link, or in the wrong order              -> HC1
 *  - Rules and alerts' guide offered where the Conduit would refuse it                  -> HC1b (access control)
 *  - no "Continue:" after a case is opened, or one naming a case the list no longer has -> HC2, HC2b (access control)
 *  - Load data summarised by anything but its held rows                                 -> HC3
 *  - the alerts waiting counted wrongly, or not drawn large                             -> HC4
 *  - Admin's health more than one line, or not said as healthy when all are             -> HC5
 *  - a picture or a shortcut key on a card                                              -> HC6
 */
import { readFileSync } from "node:fs";

import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { KEYBOARD_CASES } from "./casesServer.js";
import { byRole, casesConduit } from "./casesConduit.js";

import { ME, homeConduit } from "./homeConduit.js";
import type { Figures, Stoppable } from "./homeConduit.js";
import { withParts } from "@ospreyflow/glass-shared";

const alert = (id: string, status: string, assignee: string | null) => ({
  alert: { id, status, assignee, typology: "structuring", created_at: "2026-11-30T09:00:00Z" },
  summary: `Alert ${id}`,
});

const fixtures: Stoppable[] = [];
afterEach(async () => {
  while (fixtures.length > 0) await fixtures.pop()?.stop();
});

async function appOn(conduitUrl: string, token: string): Promise<{ app: Express; cookie: string }> {
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  return { app, cookie: cookieFrom(await request(app).get("/session/sign-in")) };
}

async function homeFor(rights: string[], figures: Figures = {}): Promise<Document> {
  const token = bearer();
  const conduit = await homeConduit(token, rights, figures);
  fixtures.push(conduit);
  const { app, cookie } = await appOn(conduit.url, token);
  const res = await request(app).get("/").set("Cookie", cookie);
  expect(res.status).toBe(200);
  return new JSDOM(res.text).window.document;
}

interface Card {
  name: string;
  label: string;
  who: string;
  what: string;
  figure: string;
  lines: string[];
  links: [string, string][];
  guide: [string, string] | null;
  html: string;
}

const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

/** Each card of Home's `<main>`, read by its parts as a person sees them: the heading's link (without its label), the lead, the
 * sentence, the summary's large figure and its lines, and the guide's link. */
function cardsOf(doc: Document): Card[] {
  return Array.from(doc.querySelectorAll("main section[aria-labelledby^='tile-']")).map((section) => {
    const heading = section.querySelector("h2");
    const summary = section.querySelector("[data-part='summary']");
    const guide = section.querySelector("[data-part='guide'] a");
    return {
      name: words(heading?.querySelector("a") ?? heading),
      label: words(heading?.querySelector("[data-part='label']")),
      who: words(section.querySelector("[data-part='lead']")),
      what: words(section.querySelector("[data-part='text']")),
      figure: words(summary?.querySelector("[data-part='figure']")),
      lines: Array.from(summary?.querySelectorAll("[data-part='line']") ?? []).map((p) => words(p)),
      links: Array.from(summary?.querySelectorAll("a") ?? []).map((a) => [words(a), a.getAttribute("href") ?? ""] as [string, string]),
      guide: guide ? [words(guide), guide.getAttribute("href") ?? ""] : null,
      html: section.outerHTML,
    };
  });
}

const ALL = ["investigate", "edit_pipelines", "read_held_rows", "read_alert_queue", "triage_alerts", "administer_system"];

describe("Home's lead (v9, adviser 045 item 3; FE6's purpose paragraph went with it)", () => {
  it("HC0: under the heading, one paragraph says what the search finds (anything in your cases for a holder of search_records, else your cases by name; and the help guides), its Search in bold; no identity line follows", async () => {
    for (const rights of [ALL, ["read_alert_queue", "author_rules"], []]) {
      const doc = await homeFor(rights);
      const lead = doc.querySelector("main h1 + p");
      // W15 (hand-off 024): for a holder of search_records (ALL holds the whole investigate, its parts with it) Home's search is the
      // everything search (`POST /v1/search`), and v9's own lead and placeholder say what it finds. Hand-off 032 (answer 1): anyone else
      // keeps the case list's search of names and the words that say so, as before.
      // INT's read of W15 (low 1): the oracle is Home's own, `search_records` among the rights read as their parts, never the retired whole.
      const everything = withParts(rights).includes("search_records");
      expect(words(lead), rights.join()).toBe(everything ? "Search finds things by their words: a name, a number, a place or a help topic." : "Search finds your cases by their names, and the help guides by their words.");
      const box = doc.querySelector("main [role=search] input[name=q]:not([type=hidden])");
      expect(box?.getAttribute("placeholder"), rights.join()).toBe(everything ? "A name, number, registration, place, case or help topic" : "A case's name or a help topic");
      expect(words(doc.getElementById(box?.getAttribute("aria-describedby") ?? "")), rights.join()).toBe(
        "Across every case you can open, and the help guides. Only what you may open is ever found.",
      );
      expect(words(lead?.querySelector("b, strong"))).toBe("Search");
      expect(words(doc.querySelector("main")), rights.join()).not.toMatch(/Signed in as|stitch intelligence/);
    }
  });
});

describe("Home's cards (ruling R18)", () => {
  it("HC8 (v9, adviser 045 item 3; cowork 019's never stretched kept): the cards are v9's four to a row, left-aligned; two places are two quarters, never stretched", async () => {
    for (const rights of [ALL, ["investigate", "read_alert_queue"]]) {
      const doc = await homeFor(rights);
      // Adviser hand-off 054 (D-215) changed this: Home stands in the frame's standard column (v9's 1040px, centred), its type's.
      expect(doc.querySelector(".app-col--standard"), rights.join()).not.toBeNull();
      const grid = doc.querySelector("main .app-tiles");
      expect(grid?.classList.contains("app-tiles--quarters"), rights.join()).toBe(true);
    }
    const css = readFileSync(new URL("../../../../packages/themes/govuk/plain.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.app-tiles--quarters\s*\{[^}]*grid-template-columns:\s*repeat\(4, minmax\(0, 1fr\)\)/);
  });

  it("HC1: the four cards in v9's order (Rules and alerts second), each with who it is for and v9's sentence; a guide only where the card has no \"How ...\" link (v9: one way on)", async () => {
    const cards = cardsOf(await homeFor(ALL));
    expect(cards.map((c) => [c.name, c.who, c.what])).toEqual([
      ["Analyse networks", "For analysts", "Work a case on the graph, map and timeline."],
      ["Rules and alerts", "For analysts and rule authors", "Work the alerts that rules and watches raise, in one queue."],
      ["Load data", "For data engineers", "Declare the domain model and sources, and build pipelines."],
      ["Admin", "For administrators", "People, roles, units and datasets."],
    ]);
    expect(cards.map((c) => c.guide)).toEqual([null, ["Read the user guide's chapter on alerts (PDF)", "/v1/guides/user"], null, null]);
    expect(cards.map((c) => c.label)).toEqual(["", "", "", "administrators only"]);
  });

  it("HC1c: each card says where \"How this works\" tells what its place is for, before its guide: Analyse networks and Load data the places, Admin the roles; Rules and alerts has none", async () => {
    const doc = await homeFor(ALL);
    const hows = Array.from(doc.querySelectorAll("main section[aria-labelledby^='tile-']")).map((section) => {
      const how = section.querySelector("[data-part='how'] a");
      const guide = section.querySelector("[data-part='guide']");
      // The link comes before the guide's line (the prototype: the "How ..." link, then "Read the ... guide").
      if (how !== null && guide !== null) expect(how.compareDocumentPosition(guide) & 4, "the how link comes before the guide").toBeTruthy();
      return how ? [words(how), how.getAttribute("href") ?? ""] : null;
    });
    expect(hows).toEqual([
      ["How cases and data work", "/help/roles#help-places"],
      null,
      ["How data reaches a dataset", "/help/roles#help-places"],
      ["How access works", "/help/roles#help-roles"],
    ]);
    // Each of them is a part of the Help page that is there.
    for (const row of hows) if (row) expect(["/help/roles#help-places", "/help/roles#help-roles"]).toContain(row[1]);
    // A person whose rights open one place sees that place's link alone (nothing is offered for a card that is not drawn).
    const only = cardsOf(await homeFor(["administer_system"]));
    expect(only.map((c) => c.name)).toEqual(["Admin"]);
    expect(Array.from((await homeFor(["administer_system"])).querySelectorAll("[data-part='how'] a")).map((a) => words(a))).toEqual(["How access works"]);
  });

  it("HC0b: v9 draws no Welcome line on Home: the Welcome page is still where a first visit is sent (FC16), and Help's", async () => {
    for (const rights of [ALL, []]) {
      const doc = await homeFor(rights);
      expect(words(doc.querySelector("main")), rights.join()).not.toMatch(/New here\?/);
    }
  });

  it("HC1b: access control: Rules and alerts links the user guide, which the Conduit opens to whoever holds Analyse networks; every holder of Rules and alerts does, since its needed right is one of Analyse networks' (`guides.py`'s PLACE_RIGHTS)", async () => {
    const cards = cardsOf(await homeFor(["read_alert_queue", "author_rules"]));
    expect(cards.map((c) => c.name)).toEqual(["Analyse networks", "Rules and alerts"]);
    expect(cards[1]?.guide).toEqual(["Read the user guide's chapter on alerts (PDF)", "/v1/guides/user"]);
  });

  it("HC3: Load data says its held rows alone: a tick and none held, or how many; no pipeline line", async () => {
    // Beside its held rows, Load data draws its own count of the dataset's types mapped (R18), a case naming its dataset here.
    const heldLines = (lines: string[] | undefined): string[] => (lines ?? []).filter((l) => !/types in the domain model/.test(l));
    const none = cardsOf(await homeFor(["edit_pipelines", "read_held_rows"]))[0];
    expect(heldLines(none?.lines)).toEqual(["✓ No rows held for review"]);
    const held = { id: "h", status: "held", reason: "No match", held_at: "2026-11-30T09:00:00Z" };
    const some = cardsOf(await homeFor(["edit_pipelines", "read_held_rows"], { held: [held, { ...held, id: "h2" }, { ...held, id: "h3", status: "released" }] }))[0];
    expect(heldLines(some?.lines)).toEqual(["2 rows held for review"]);
    expect(some?.lines.join(" ")).not.toMatch(/pipeline/);
  });

  it("HC4: Rules and alerts says only what is the person's (063): with none claimed the alerts open in their cases' queues, with some what they hold and what waits in the team's queue", async () => {
    const queue = [alert("a1", "open", null), alert("a2", "claimed", ME), alert("a3", "claimed", "someone-else"), alert("a4", "closing", "someone-else"), alert("a5", "closed", ME)];
    const card = cardsOf(await homeFor(["read_alert_queue", "triage_alerts"], { queue })).find((c) => c.name === "Rules and alerts");
    expect(card?.figure).toBe("1");
    expect(card?.lines).toEqual(["1 claimed by you", "1 open in your team's queue"]);
    const unclaimed = [alert("b1", "open", null), alert("b2", "open", null), alert("b3", "claimed", "someone-else")];
    const open = cardsOf(await homeFor(["read_alert_queue", "triage_alerts"], { queue: unclaimed })).find((c) => c.name === "Rules and alerts");
    expect(open?.figure).toBe("2");
    expect(open?.lines).toEqual(["2 alerts open in your cases' queues"]);
    const quiet = cardsOf(await homeFor(["read_alert_queue", "triage_alerts"])).find((c) => c.name === "Rules and alerts");
    expect([quiet?.figure, ...(quiet?.lines ?? [])]).toEqual(["0", "0 alerts open in your cases' queues"]);
    // "Waiting for you" is said of nothing here: no alert is the person's until they claim it.
    expect(JSON.stringify([card, open, quiet])).not.toContain("waiting for you");
  });

  it("HC7: one figure style: every card with a number draws it as the figure, in the one figure class, and nothing else on a card is drawn large", async () => {
    const cards = cardsOf(await homeFor(ALL));
    const withFigure = cards.filter((c) => c.figure !== "").map((c) => c.name);
    // Load data's figure is its dataset's types mapped (R18), drawn since each case here names its dataset (held rows are read through it).
    expect(withFigure).toEqual(["Analyse networks", "Rules and alerts", "Load data"]);
    for (const c of cards) {
      // The figure is the pack's one figure span; no card draws a number in a heading class, a bold line or a size of its own.
      expect(c.html.match(/class="[^"]*app-tile__figure(?![-\w])[^"]*"/g)?.length ?? 0, c.name).toBe(c.figure === "" ? 0 : 1);
      expect(c.html, c.name).not.toMatch(/govuk-heading-xl|govuk-!-font-size-(48|80)|style="/);
    }
  });

  it("HC5: Admin says the services' health in one line", async () => {
    const all = cardsOf(await homeFor(["administer_system"], { system: [{ name: "Graph store", ok: true }, { name: "Search", ok: true }] }))[0];
    expect(all?.lines).toEqual(["✓ All 2 services healthy"]);
    const one = cardsOf(await homeFor(["administer_system"], { system: [{ name: "Graph store", ok: true }, { name: "Search", ok: false, notice: "Search refused the credential." }] }))[0];
    expect(one?.lines).toEqual(["1 of 2 services healthy"]);
  });

  it("HC6: no card draws a picture, and nothing on Home has a shortcut key", async () => {
    const doc = await homeFor(ALL);
    for (const card of cardsOf(doc)) expect(card.html).not.toMatch(/<(svg|img|canvas|picture)\b/i);
    expect(doc.querySelector("main [accesskey]")).toBeNull();
    expect(doc.querySelector("[accesskey]")).toBeNull();
  });
});

describe("Analyse networks' Continue (ruling R18)", () => {
  async function casesWorld() {
    const token = bearer();
    const conduit = await casesConduit(byRole({
      readers: [{ token, unit: "keyboard-unit", rights: ["investigate"], levels: { "k-harbour": "author", "k-ferry": "viewer" }, account: "acct-reader" }],
      cases: KEYBOARD_CASES,
    }));
    fixtures.push(conduit);
    const { app, cookie } = await appOn(conduit.url, token);
    const glass = async (): Promise<Card | undefined> =>
      cardsOf(new JSDOM((await request(app).get("/").set("Cookie", cookie)).text).window.document).find((c) => c.name === "Analyse networks");
    return { app, cookie, conduit, glass };
  }

  it("HC2: the cases open to you, and once a case's page is drawn, Continue: links it", async () => {
    const w = await casesWorld();
    const before = await w.glass();
    // One figure style on every card (R79 ruling 3; gap row 5): the count is drawn as the figure, its words the figure's line.
    expect(before?.figure).toBe("2");
    expect(before?.lines).toEqual(["2 cases open to you"]);
    const opened = await request(w.app).get("/cases?case=k-harbour").set("Cookie", w.cookie);
    expect(opened.status).toBe(200);
    const after = await w.glass();
    expect(after?.lines).toEqual(["2 cases open to you", "Continue: Harbour watch"]);
    // Continue opens the case, so its graph (R54).
    expect(after?.links).toEqual([["Harbour watch", "/cases/graph?case=k-harbour"]]);
  });

  it("HC2b: access control: a last case no longer in the person's own list is not named", async () => {
    const w = await casesWorld();
    expect((await request(w.app).get("/cases?case=k-harbour").set("Cookie", w.cookie)).status).toBe(200);
    w.conduit.cases.splice(w.conduit.cases.findIndex((c) => c.id === "k-harbour"), 1);
    const after = await w.glass();
    expect(after?.lines).toEqual(["1 case open to you"]);
    expect(after?.html).not.toContain("Harbour watch");
  });

  it("HC2c: a case page that is refused records nothing", async () => {
    const w = await casesWorld();
    const refused = await request(w.app).get("/cases?case=k-nowhere").set("Cookie", w.cookie);
    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect((await w.glass())?.lines).toEqual(["2 cases open to you"]);
  });
});
