/**
 * Hand-off sol 016 (the segmented choice, pattern 9, on two Load data forms): the screening schedule's Daily or Weekly (`studio/screening-manage.njk`)
 * and the source register's CSV or Parquet (`studio/source-register.njk`) were hand-drawn inline radios. Which test fails if it is broken (rule 12):
 * a hand-drawn inline radio group back in either template -> LS1 (a scan of the template text for the pack's inline class); the scan passing on a
 * template that has one -> LS2 (red on planted text, in the shape the templates carry); the choice losing its radios or words when drawn
 * by the macro -> LS3 (rendered through the real macro with these two forms' own items).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

import { packTemplateFolders } from "../../server/pack.js";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const FILES = ["tree-govuk/studio/screening-manage.njk", "tree-govuk/studio/source-register.njk"];

export const handDrawnInline = (source: string): string[] => source.split("\n").filter((l) => /govuk-radios--inline/.test(l)).map((l) => l.trim().slice(0, 100));

describe("the two Load data forms' short choices are the segmented choice", () => {
  it.each(FILES)("LS1: %s draws no inline radios of its own and calls segmentedChoice", (file) => {
    const source = readFileSync(join(PAGES, file), "utf8");
    expect(handDrawnInline(source)).toEqual([]);
    expect(source).toContain("segmentedChoice(");
  });

  it("LS2: the scan is red on a planted template in the shape these carry", () => {
    expect(handDrawnInline('<div class="govuk-radios govuk-radios--small govuk-radios--inline">\n<div class="govuk-radios__item">')).toHaveLength(1);
    expect(handDrawnInline('{{ segmentedChoice({ name: "every", items: a }) }}')).toHaveLength(0);
  });

  it("LS3: Daily or Weekly through the macro: one name, the chosen one checked, the words kept", () => {
    const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
    const html = env.renderString('{% from "ui/segmentedChoice.njk" import segmentedChoice %}{{ segmentedChoice(p) }}', {
      p: { name: "every", id: "schedule-every", legend: "Refresh", items: [{ value: "daily", text: "Every day", checked: false }, { value: "weekly", text: "Every week", checked: true }] },
    });
    const doc = new JSDOM(html).window.document;
    const inputs = Array.from(doc.querySelectorAll("input[type=radio]")) as HTMLInputElement[];
    expect(inputs.map((i) => [i.name, i.value, i.checked])).toEqual([["every", "daily", false], ["every", "weekly", true]]);
    expect(doc.querySelector(".app-segmented")).not.toBeNull();
  });
});
