/**
 * uxf 022: a case page names itself in the frame's "Where you are" line: "Analyse networks › <case> › <page>", the leaf as plain text, as the prototype's
 * Search results shows (izi 025: p30 Sites stopped at the case's name).
 *
 * The frame already has that leaf: a page hands its own name over as `whereHere` in its render, `server/places.ts` puts it on the trail as `here`, and
 * `views/context-bar.njk` draws it last, after the case. Dossiers, Search, Document, New case and the case's settings do it (their own tests hold their
 * words). So no page builds its own crumb, and this change adds the sample and the guards that were missing:
 *   - the bar draws the case, then the leaf, the leaf not a link, one separator between each                                -> WL1
 *   - no leaf when the page names none, and no trailing separator                                                          -> WL2
 *   - a page that names no leaf is found: the guard lists the case pages that stop at the case's name, by owner, so a page wired later
 *     is removed from the list and a page that is never wired is not silently missing                                       -> WL3
 *   - the guards red on the markup that breaks them (a link for the leaf, a separator left hanging)                            -> WL4
 *
 * Still to name theirs (izi, once this merges; p30 Sites and any other case page that stops at the case's name): they add `whereHere` to their route and
 * add themselves to WL3's list. To name a page, in its route: `res.render("<view>", { ..., whereHere: WORDS.pageName })`: plain words, British English, the page's own heading. Nothing
 * else: the frame draws it, on a case's page, once the rights are read (`server/places.ts`).
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

interface Where { place: { name: string; href: string | null } | null; inCase: boolean; caseName: string | null; here?: string }

/** The context bar's own template, drawn alone with a trail (the sample: p30 Sites, as izi 025 found it). */
export function drawBar(where: Where, title = "Sites"): string {
  const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(join(PAGES, "views")), { autoescape: true });
  return env.render("context-bar.njk", { framePlaces: { where }, title });
}
const lineOf = (html: string): string => (new JSDOM(html).window.document.querySelector(".app-context-bar__where")?.textContent ?? "").replace(/\s+/g, " ").trim();
const SAMPLE: Where = { place: { name: "Analyse networks", href: "/cases" }, inCase: true, caseName: "Fenwick Moor throw-overs", here: "Sites" };

/** Problems with a drawn trail: the leaf a link, or a separator with nothing after it. */
export function leafProblems(html: string, leaf: string | undefined): string[] {
  const doc = new JSDOM(html).window.document;
  const problems: string[] = [];
  const where = doc.querySelector(".app-context-bar__where");
  if (leaf !== undefined && [...(where?.querySelectorAll("a") ?? [])].some((a) => (a.textContent ?? "").trim() === leaf)) problems.push("the leaf is a link: the page it names is the page you are on");
  if (/›\s*$/.test(lineOf(html))) problems.push("a separator with nothing after it");
  return problems;
}

describe("the case frame's breadcrumb leaf (uxf 022)", () => {
  it("WL1: on a case's page with a page name, the trail is place, case, then the page, the leaf plain text", () => {
    const html = drawBar(SAMPLE);
    expect(lineOf(html)).toBe("Where you are: Analyse networks › Fenwick Moor throw-overs › Sites");
    expect(leafProblems(html, "Sites")).toEqual([]);
    const seps = new JSDOM(html).window.document.querySelectorAll(".app-context-bar__sep");
    expect(seps).toHaveLength(2);
    expect([...seps].every((s) => s.getAttribute("aria-hidden") === "true")).toBe(true);
  });

  it("WL2: with no page name the trail stops at the case, with no separator hanging", () => {
    const html = drawBar({ ...SAMPLE, here: undefined });
    expect(lineOf(html)).toBe("Where you are: Analyse networks › Fenwick Moor throw-overs");
    expect(leafProblems(html, undefined)).toEqual([]);
  });

  it("WL3: the pages that hand their name over as `whereHere` are these, and no page draws a crumb of its own (a page wired later is added here, by its owner)", () => {
    const naming = readdirSync(join(PAGES, "server")).filter((f) => f.endsWith(".ts") && f !== "places.ts" && /\bwhereHere\s*:/.test(readFileSync(join(PAGES, "server", f), "utf8"))).sort();
    expect(naming).toEqual(["caseHistoryAll.ts", "cases.ts", "document.ts", "dossiers.ts", "mapsAndSites.ts", "model.ts", "search.ts", "sitePlans.ts", "timeline.ts"]);
    // No template writes a trail of its own: the bar is the frame's, and the only template that draws "Where you are" is `context-bar.njk`.
    const own = readdirSync(join(PAGES, "views")).filter((f) => f.endsWith(".njk") && f !== "context-bar.njk" && /Where you are:/.test(readFileSync(join(PAGES, "views", f), "utf8")));
    expect(own).toEqual([]);
  });

  it("WL4: red on a trail whose leaf is a link and on one that ends in a separator (planted)", () => {
    const withLink = drawBar(SAMPLE).replace("Sites</span>", "<a href=\"/x\">Sites</a></span>").replace(/(›\s*<\/span>\s*)Sites/, '$1<a href="/x">Sites</a>');
    expect(leafProblems(withLink, "Sites")).not.toEqual([]);
    expect(leafProblems('<p class="app-context-bar__where">Where you are: Analyse networks › Quay <span aria-hidden="true"> › </span></p>', undefined)).not.toEqual([]);
  });
});
