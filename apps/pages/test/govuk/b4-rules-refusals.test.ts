/**
 * Batch 4 (0.7.5), REQ-044 on Rules and alerts' pages (the F1 look of 2 December 2026, findings 3 and 5): a refusal that is about
 * the person, not the case, says which right is missing and what to do, never "Page not found". The Conduit's three such refusals
 * are each checked before the case (`services/api/app.py`: `require_right`, then `require_rules_place` or `require_queue_rows`, in
 * the route's own `dependencies`), so naming them says nothing about whether the case exists (rule 3):
 *  - `right_required` with the right;
 *  - `place_required`, the rights any one of which opens Rules and alerts;
 *  - `queue_rows_not_offered`, a role that reads the alerts' counts and not the alerts.
 * A refusal for the case's level, on a case the person can open, names the level needed (0.7.6 item 8.27: B4R2, B4R2b); a case not
 * there, or one the person holds no level on, stays the page of a path nothing serves (B4R2c, rule 3).
 */
import { afterEach, describe, expect, it } from "vitest";

import { closeAll, openPage } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { rightName } from "../../server/views/helpWords.js";

afterEach(closeAll);

/** The page's main content, comments left out. */
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html.replace(/<!--[\s\S]*?-->/g, ""))?.[1] ?? "";

describe("batch 4: Rules and alerts names a missing right (REQ-044)", () => {
  it("B4R1: the new-rule page, refused for author_rules, names the right and what to do, and is no 'Page not found'", async () => {
    const page = await openPage("/rules?case=case-b4&new=1", { recording: "b4-new-rule-no-right" });
    expect(page.status).toBe(403);
    expect(page.text).toContain("You need the right “Author rules” to write a rule.");
    // The final prototype's words for a missing right (Rules and alerts, step 12), and its link to what each right lets you do.
    expect(page.text).toContain("Ask an administrator to give you this right.");
    expect(page.html).toMatch(/<a [^>]*href="\/help\/roles#help-rights"[^>]*>What each right lets you do<\/a>/);
    expect(page.text).not.toContain("Page not found");
    expect(page.text).not.toMatch(/right_required|author_rules/);
    expect(page.html).toMatch(/<a [^>]*href="\/rules\?case=case-b4"/);
    await checkPage(page);
  });

  const PLACE = "Rules and alerts is open to people with the right “Author rules” or “Triage alerts”.";
  const NAMED: [string, string, string, string][] = [
    ["B4R3: the alert queue, for a role that reads counts only", "/alert-queue?case=case-b4", "b4-refused-queue-rows", "Your role shows how many alerts a case has, not the alerts themselves."],
    ["B4R4: what raises alerts, for the place", "/rules?case=case-b4", "b4-refused-rules-place", PLACE],
    ["B4R5: one rule, for the place", "/rules?case=case-b4&rule=rule-1", "b4-refused-rule-place", PLACE],
    ["B4R6: the changes to rules, for read_rule_audit", "/rules?case=case-b4&changes=1", "b4-refused-changes-right", `You need the right “${rightName("read_rule_audit")}” to read the changes to rules.`],
    // B4R7 (the held rows, for read_held_rows) left with held rows for Load data > the dataset > Runs (WP-DS item 3, Q1): its refusal
    // is `held-rows.test.ts`'s RU34, on the dataset's route.
    ["B4R8: watches and hotlists, for keep_watches", "/watches?case=case-b4", "b4-refused-watches-right", `You need the right “${rightName("keep_watches")}” to keep watches and hotlists.`],
    ["B4R9: an alert's own page, for the place", "/alerts?alert=al-b4", "b4-refused-alert-place", PLACE],
  ];
  for (const [name, path, rec, says] of NAMED) {
    it(`${name}: says what is missing and what to do, never 'Page not found'`, async () => {
      const page = await openPage(path, { recording: rec });
      expect(page.status).toBe(403);
      expect(page.text).toContain(says);
      expect(page.text).toMatch(/Ask an administrator/);
      expect(page.text).not.toContain("Page not found");
      expect(page.text).not.toMatch(/right_required|place_required|queue_rows_not_offered|read_|keep_watches|triage_alerts/);
      await checkPage(page);
    });
  }

  it("B4R10: an alert the Conduit says is not there stays the not-found page (rule 3)", async () => {
    const page = await openPage("/alerts?alert=al-b4", { recording: "b4-refused-alert-missing" });
    expect(page.status).toBe(404);
    expect(page.text).not.toMatch(/Rules and alerts is open|Ask an administrator/);
  });

  // 0.7.6 item 8.27 (sol 096, walkthrough step 8.2): a refusal for the case's level, on a case the person can open (the Conduit answers
  // it so only to a person holding some level on the case), names the level a rule needs and a way back; it was "Page not found".
  const LEVELS: [string, string][] = [["B4R2: an Editor of the case", "b4-new-rule-case-level"], ["B4R2b: a Viewer of the case", "b4-new-rule-case-level-viewer"]];
  for (const [who, rec] of LEVELS) {
    it(`${who}, writing a rule, is told the case's level a rule needs, with a way back, and no 'Page not found'`, async () => {
      const page = await openPage("/rules?case=case-b4&new=1", { recording: rec });
      expect(page.status).toBe(403);
      expect(page.text).toContain("You cannot do this");
      expect(page.text).toContain("You need to be this case's Author to write a rule.");
      expect(page.text).toContain("Ask the case's Author to give you the Author level, then try again.");
      expect(page.html).toMatch(/<a [^>]*href="\/rules\?case=case-b4"/);
      expect(page.text).not.toContain("Page not found");
      expect(page.text).not.toMatch(/author access|this account has|Author rules|administrator/);
      await checkPage(page);
    });
  }

  it("B4R2c: a case the person holds no level on, or one not there (the Conduit's 404), stays the unknown path's page (rule 3)", async () => {
    const page = await openPage("/rules?case=case-b4&new=1", { recording: "b4-new-rule-case-unseen" });
    const unknown = await openPage("/nothing-is-served-here", { recording: "b4-new-rule-case-unseen" });
    expect(page.status).toBe(404);
    expect(page.text).toContain("Page not found");
    expect(mainOf(page.html)).toBe(mainOf(unknown.html));
    expect(page.text).not.toMatch(/You need to be|Author level|Author rules|investigation_not_found/);
  });
});
