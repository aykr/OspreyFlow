/**
 * The report canvas with no blocks (hand-off 071 item 3, the owner's review: "This report has no blocks yet" under the zoom controls, with
 * no canvas). v9's `reportcanvas.html` draws the empty canvas itself, bordered and gridded, and beside it, to one who edits, the palette
 * that is its way to add a block: "Drag onto the canvas, or press Add. Only this case's data.", "Kinds of item", "Kinds of event" and
 * "Dossiers", each entry with an Add; on the empty canvas, "Drag a kind of item or event here to start." Here each Add is a link that
 * opens the page's own Add a block (or Add a dossier) form with that kind already chosen, so it works with no script.
 *
 * Who is offered the palette is the page's existing offer (`dossiers.ts`'s `offers()`: an Editor's level and `record_assessment`); one
 * without it is drawn the empty canvas with no palette and no Add at all (RR-1 F4: hidden, not disabled).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the empty report drawn with no canvas, or the editor's empty canvas without v9's words                               -> RE1
 *  - the palette missing v9's words or headings, or an Add that does not reach v9's question for its kind (090)              -> RE1, RE2
 *  - a reader without the right shown the palette or an Add (even with `&edit=1`), or not drawn the canvas                  -> RE3
 *  - a chosen kind or source the page does not take read as anything but the not-found page                                 -> RE4
 */
import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { ALL_PAGES } from "../../server/allPages.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import type { OpenedPage, RecordedConduit } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { follow, submit } from "../kit/scriptsOff.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { withoutCaseBar } from "../support/caseBar.js";
import { CASE, PEOPLE } from "./dossiersConduit.js";
import { canvasWorld, reportCanvasConduit } from "./reportCanvasConduit.js";
import type { CanvasConduit, CanvasWorld } from "./reportCanvasConduit.js";

const LIST = `/reports/canvas?case=${CASE}`;
const EMPTY = `${LIST}&report=r-empty`;
const conduits: CanvasConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

/** The fixture's world with one more report, started and never given a block. */
function withEmpty(): CanvasWorld {
  const world = canvasWorld();
  world.reports.push({ id: "r-empty", started_by: PEOPLE.alex!.id, published: [], versions: [
    { version: 1, made_by: PEOPLE.alex!.id, made_at: "2026-12-06T10:00:00Z", title: "Untitled report", blocks: [] },
  ] });  // fmt: skip
  return world;
}

interface Signed {
  app: Express;
  cookie: string;
  conduit: CanvasConduit;
}

async function signedIn(as: string): Promise<Signed> {
  const token = bearer();
  const conduit = await reportCanvasConduit([{ token, key: as }], withEmpty());
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }), identityProvider: providerFor(token), sessionSecret: generateSecret(48),
    pages: ALL_PAGES, tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024 * 64, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });  // fmt: skip
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  return { app, cookie, conduit };
}

async function open(w: Signed, path: string): Promise<OpenedPage> {
  const res = await request(w.app).get(path).set("Cookie", w.cookie);
  const stub = { url: "", calls: [], unrecorded: [], sent: [], close: async () => undefined } as unknown as RecordedConduit;
  return { url: path, status: res.status, html: res.text, text: textOf(res.text), res, app: w.app, cookie: w.cookie, calls: [], unrecorded: [], conduit: stub };
}

const mainOf = (html: string): Element => new JSDOM(withoutCaseBar(html)).window.document.querySelector("main") as Element;
const textIn = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const PALETTE = "[aria-label='What you can put on the canvas']";

describe("the report canvas with no blocks (hand-off 071 item 3)", () => {
  it("RE1: an editor's empty report is v9's empty canvas, with the palette beside it", async () => {
    const page = await open(await signedIn("alex"), `${EMPTY}&edit=1`);
    expect(page.status).toBe(200);
    const main = mainOf(page.html);
    const canvas = main.querySelector("#report-canvas");
    expect(canvas?.getAttribute("data-empty")).toBe("yes");
    expect(canvas?.getAttribute("aria-label")).toBe("Report canvas");
    expect(textIn(canvas)).toBe("Drag a kind of item or event here to start.");
    expect(page.text).not.toContain("This report has no blocks yet.");
    // v9's `.cvw`: the palette and the canvas side by side, the palette first.
    const palette = main.querySelector(PALETTE);
    expect(palette).not.toBeNull();
    const workspace = palette?.parentElement;
    expect(workspace?.classList.contains("report-workspace")).toBe(true);
    expect(workspace?.querySelector("#report-canvas")).not.toBeNull();
    expect(textIn(palette?.querySelector("p"))).toBe("Drag onto the canvas, or press Add. Only this case's data.");
    expect(Array.from(palette?.querySelectorAll(":scope > h2") ?? []).map((h) => textIn(h))).toEqual(["Kinds of item", "Kinds of event", "Dossiers"]);
    // Hand-off 090: a kind's Add opens v9's question (a link with scripts off); a dossier's Add is a button that puts it on the canvas.
    const adds = Array.from(palette?.querySelectorAll(".report-palette__add") ?? []);
    expect(adds.map((a) => textIn(a))).toContain("Add Person");
    expect(adds.map((a) => textIn(a))).toContain("Add CALLED");
    // Only the dossiers this reader may read (Alex is cleared to OFFICIAL: `d-source` is SECRET).
    expect(adds.map((a) => textIn(a))).toContain("Add Dossier d-open");
    expect(adds.map((a) => textIn(a))).not.toContain("Add Dossier d-source");
    for (const a of adds) expect(a.textContent?.trim().startsWith("Add")).toBe(true);
    await checkPage(page);
  });

  it("RE2: a palette Add opens the Add a block form with its kind chosen, and the block goes on the canvas", async () => {
    const w = await signedIn("alex");
    const edit = await open(w, `${EMPTY}&edit=1`);
    const chosen = await follow(edit, "Add Person");
    expect(chosen.status).toBe(200);
    expect(chosen.url).toContain("source=item");
    // Hand-off 090: v9's question for the kind chosen (`report-canvas-picker.test.ts` has the rest).
    const main = mainOf(chosen.html);
    expect(textIn(main.querySelector("#add-a-block"))).toBe("How should Person show?");
    const added = await submit(chosen, { button: "Put it on the canvas" }, { view: "count" });
    expect(added.text).toContain("The block is on the report.");
    expect(Array.from(mainOf(added.html).querySelectorAll("section.report-block h2")).map((h) => textIn(h))).toEqual(["Person: a count"]);

    const dossier = await submit(await open(w, `${EMPTY}&edit=1`), { button: "Add Dossier d-open" }, {});
    expect(dossier.text).toContain("The block is on the report.");
  });

  it("RE3: a reader without the right is drawn the empty canvas, with no palette and no Add, even asked for the edit view", async () => {
    for (const path of [EMPTY, `${EMPTY}&edit=1`, `${EMPTY}&edit=1&source=item&kind=Person`]) {
      const page = await open(await signedIn("olu"), path);
      expect(page.status).toBe(200);
      const main = mainOf(page.html);
      const canvas = main.querySelector("#report-canvas");
      expect(canvas?.getAttribute("data-empty")).toBe("yes");
      expect(textIn(canvas)).toBe("This report has no blocks yet.");
      expect(main.querySelector(PALETTE)).toBeNull();
      expect(main.querySelector("form")).toBeNull();
      expect(Array.from(main.querySelectorAll("a")).map((a) => textIn(a)).filter((t) => /^Add\b/.test(t))).toEqual([]);
      expect(page.text).not.toContain("Drag a kind of item or event here to start.");
    }
    // The editor's own read view: the canvas drawn, its Edit offered, the palette only once editing.
    const read = await open(await signedIn("alex"), EMPTY);
    const main = mainOf(read.html);
    expect(textIn(main.querySelector("#report-canvas"))).toBe("This report has no blocks yet.");
    expect(main.querySelector(PALETTE)).toBeNull();
    expect(textIn(main.querySelector(".app-report-head__edit"))).toBe("Edit Untitled report");
  });

  it("RE4: a source or kind the page does not take is the one not-found page", async () => {
    const w = await signedIn("alex");
    const nothing = await open(w, "/nothing-is-here");
    for (const extra of ["&source=dossier&kind=x", "&source=item&kind=" + "x".repeat(101), "&dossier=no%20such"]) {
      const page = await open(w, `${EMPTY}&edit=1${extra}`);
      expect(page.status).toBe(404);
      expect(textIn(mainOf(page.html))).toBe(textIn(mainOf(nothing.html)));
    }
    expect(textOf((await open(w, `${EMPTY}&edit=1&source=event&kind=CALLED`)).html)).toContain("Drag a kind of item or event here to start.");
  });
});
