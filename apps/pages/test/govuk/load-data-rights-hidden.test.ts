/**
 * Hand-off 053 (D-229; RR-1 question 3, the owner's (a); D-225's "hidden, not disabled"): in Load data an action the person's rights do
 * not allow is left out, not drawn; an action stopped by the data's state stays drawn, disabled, with its reason. The rule is in one
 * place: `whyNot` answers a missing right with a `NoRight`, and the `gated` macro (`tree-govuk/studio/rights.njk`) draws nothing for it,
 * where a reason in words (the data's state) keeps the button, disabled and described by its reason. Each Load data page's own test
 * holds the page (CN7, CN12, SN18, SN27, SR4, SR11, SF7, PB8, PB19, VF7, TB6, RL4, RN13, XO5, XO8).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a missing right drawn as a disabled button, or its reason drawn           -> D229-1
 *  - a state's reason hidden, or its button left enabled                        -> D229-2
 *  - rights unknown taken as a missing right (the action is then offered)       -> D229-3
 *  - the reason's words lost where a page still says them (a read's sentence)   -> D229-4
 */
import { fileURLToPath } from "node:url";

import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

import { areaViewFolders } from "../../server/areaFolders.js";
import { packTemplateFolders } from "../../server/pack.js";
import { NoRight, whyNot } from "../../server/views/studioWords.js";

const VIEWS = fileURLToPath(new URL("../../views", import.meta.url));
const TREE = fileURLToPath(new URL("../../tree-govuk", import.meta.url));
const env = new nunjucks.Environment(new nunjucks.FileSystemLoader([VIEWS, ...areaViewFolders(), ...packTemplateFolders("govuk"), TREE]), { autoescape: true });
const gated = (why: unknown): string =>
  env.renderString('{% from "studio/rights.njk" import gated %}{{ gated("Deploy", why, "deploy", "action", "deploy") }}', { why }).trim();

describe("Load data hides what rights do not allow (D-229, hand-off 053)", () => {
  it("D229-1: a missing right draws nothing: no button, no disabled control, no reason", () => {
    const why = whyNot(new Set(["edit_pipelines"]), ["publish_pipelines"]);
    expect(why).toBeInstanceOf(NoRight);
    expect(gated(why)).toBe("");
  });

  it("D229-2: a reason from the data's state keeps the button drawn, disabled, described by its reason", () => {
    const html = gated("Nothing to deploy: the pipeline has no changes since its last version.");
    expect(html).toContain('<button type="submit" class="govuk-button" name="action" value="deploy" disabled aria-describedby="why-deploy">Deploy</button>');
    expect(html).toContain('<p id="why-deploy" class="govuk-hint" data-why-not>Nothing to deploy: the pipeline has no changes since its last version.</p>');
  });

  it("D229-3: with the right, or with rights unknown, the action is drawn and enabled", () => {
    for (const held of [new Set(["publish_pipelines"]), null]) {
      const why = whyNot(held, ["publish_pipelines"]);
      expect(why).toBeNull();
      expect(gated(why)).toBe('<button type="submit" class="govuk-button" name="action" value="deploy">Deploy</button>');
    }
  });

  it("D229-4: a missing right still says its sentence where a page prints it (a read's refusal), and names the right by its screen name", () => {
    const why = whyNot(new Set<string>(), ["schedule_pipelines", "publish_pipelines"]);
    expect(String(why)).toBe("You need Schedule pipelines. Ask an administrator to give it to you.");
    expect(why?.text).toBe(String(why));
    expect(env.renderString("{{ why }}", { why })).toBe("You need Schedule pipelines. Ask an administrator to give it to you.");
  });
});
