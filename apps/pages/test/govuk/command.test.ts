/**
 * uxf 013 (batch 1; the runner's observations on p72 Demo packs and p73 Grading scheme): a command shown to be copied ran into the text around it
 * as a line of monospace with no box. It is one pack part now, `ui/command.njk`: the label, the command in a box that can be selected (and reached by
 * the keyboard), and a note under it.
 *
 *   an Admin page that draws its own command line (`<p data-raw><code>`) instead of the part   -> CM1 (red on a planted template; red on today's pages)
 *   the part without its box, label or note                                                       -> CM2 (rendered)
 *   the box missing from the stylesheet                                                           -> CM3 (red on planted CSS)
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

import { packTemplateFolders } from "../../server/pack.js";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ADMIN = join(PAGES, "views", "admin");
const PLAIN_CSS = readFileSync(join(PAGES, "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");
const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });

/** Lines of a template that draw a command by hand: a paragraph that is only a `code` element. (A secret or a code said inside a notification's own
 * html, `{% set ... %}`, on p70 and p82, is the notification's, not a command line.) */
export function handMadeCommands(source: string): string[] {
  return source.split("\n").filter((line) => /<p[^>]*>\s*<code>/.test(line) && !line.includes("{% set")).map((line) => line.trim().slice(0, 80));
}

export function commandRulesMissing(css: string): string[] {
  const need: [string, RegExp][] = [
    ["a boxed command", /\.app-command__text\s*\{[^}]*background:\s*#f3f2f1/],
    ["a command that wraps its own long line, never clipped", /\.app-command__text\s*\{[^}]*(white-space:\s*pre-wrap|overflow-wrap:\s*anywhere)/],
    ["a visible focus on the box", /\.app-command__text:focus[^{]*\{[^}]*outline/],
  ];
  return need.filter(([, pattern]) => !pattern.test(css)).map(([what]) => what);
}

describe("a command to copy is one pack part (uxf 013)", () => {
  it("CM1: no Admin page draws its own command line", () => {
    const offenders: Record<string, string[]> = {};
    for (const name of readdirSync(ADMIN).filter((n) => n.endsWith(".njk"))) {
      const found = handMadeCommands(readFileSync(join(ADMIN, name), "utf8"));
      if (found.length > 0) offenders[name] = found;
    }
    expect(offenders).toEqual({});
    expect(handMadeCommands("<p data-raw><code>{{ words.command }}</code></p>")).toHaveLength(1);
    expect(handMadeCommands('{% from "ui/command.njk" import command %}{{ command({ text: words.command }) }}')).toEqual([]);
  });

  it("CM2: the part draws the label, the command in a box a keyboard can reach, and the note", () => {
    const html = env.renderString('{% from "ui/command.njk" import command %}{{ command(p) }}', {
      p: { label: "Run this on the server", text: "ospreyflow grading change --to 5x5x5", note: "Select the command and copy it." },
    });
    const doc = new JSDOM(html).window.document;
    const box = doc.querySelector("pre.app-command__text");
    expect(box?.textContent?.trim()).toBe("ospreyflow grading change --to 5x5x5");
    expect(box?.querySelector("code")).not.toBeNull();
    expect(box?.getAttribute("tabindex")).toBe("0");
    expect(box?.hasAttribute("data-raw")).toBe(true);
    expect(doc.querySelector(".app-command__label")?.textContent).toBe("Run this on the server");
    expect(doc.querySelector(".app-command__note")?.textContent).toBe("Select the command and copy it.");
    // The box is named for a keyboard reader by the label.
    expect(box?.getAttribute("aria-labelledby")).toBe(doc.querySelector(".app-command__label")?.id);
    // No label, no note: the box alone.
    const bare = new JSDOM(env.renderString('{% from "ui/command.njk" import command %}{{ command({ text: "x" }) }}', {})).window.document;
    expect(bare.querySelector(".app-command__label")).toBeNull();
    expect(bare.querySelector(".app-command__note")).toBeNull();
    expect(bare.querySelector("pre")?.getAttribute("aria-labelledby")).toBeNull();
  });

  it("CM3: the stylesheet draws the box, and the check is red without it", () => {
    expect(commandRulesMissing(PLAIN_CSS)).toEqual([]);
    expect(commandRulesMissing(".app-command__text { margin: 0; }")).toHaveLength(3);
  });
});
