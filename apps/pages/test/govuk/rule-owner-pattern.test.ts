/**
 * 0.7.7 item 0.19 (seat 3's 020, (a) and (b)): a rule runs as its owner, so a draft naming a pattern its owner cannot read is refused at
 * its save and at Deploy (409 `rule_owner_cannot_read_pattern`, with a `reason` and the owner's name); and a live rule whose last run
 * failed for that reason says so on its own page. Through the kit: the real app, the recorded Conduit (`test/recorded/rule-editor.json`,
 * synthetic), scripts off; the rule page's reader directly, as its route's body.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - Deploy's refusal said as "it changed", or without the owner's name                                            -> RO1
 *  - a co-Author's sentence save refused and said as "cannot be changed now", from the frame or the editor's own saves -> RO2
 *  - an owner who cannot be acted as said as anything but that                                                       -> RO3
 *  - a live rule whose last run failed for want of its pattern not said to be unable to run, or one that ran since said
 *    to be                                                                                                              -> RO4
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

import { readSchedule } from "../../server/views/ruleWords.js";

import { closeAll, openPage, recording } from "../kit/page.js";
import type { Recording } from "../kit/page.js";
import { submit } from "../kit/scriptsOff.js";
import { swapped } from "./rulePrivateWorlds.js";

afterEach(closeAll);

const REC = "rule-editor";
const CASE = "case-b4";
const DRAFT = `/rules?case=${CASE}&draft=rule-ed-1`;
const R = `/v1/investigations/${CASE}/rules`;
const BASE = recording(REC);
const DRAFT_BODY = BASE.answers.find((a) => a.request === `GET ${R}/rule-ed-1/draft`)?.body as Record<string, unknown>;
const ok = (request: string, body: unknown): { request: string; status: number; body: unknown } => ({ request, status: 200, body });
/** Another holder of Deploy alert rules, who did not write the draft, and the draft tested; its read said yes before the Deploy was refused. */
const DEPLOYER_TESTED: Recording = swapped([
  ok("GET /v1/me", { id: "sub-deployer", clearance: "OFFICIAL", org_unit: "unit-1", roles: ["rule_author"], receivable_handling_codes: [] }),
  ok(`GET ${R}/rule-ed-1/draft`, { ...DRAFT_BODY, tested_at: "2026-12-06T10:00:00Z", tested_by: "sub-writer", tested_days: 30, may_deploy: true, deploy_refusal: null }),
]);

/** The route's 409, as its handler answers it. */
const ownerRefusal = (reason: string, name = "Ada Okafor"): Record<string, string> => ({
  error: "rule_owner_cannot_read_pattern",
  reason,
  owner_name: name,
  message: `The rule runs as its owner, ${name}, who cannot read this pattern.`,
});

describe("0.7.7 item 0.19: a rule's owner must read the pattern it names", () => {
  it("RO1: Deploy refused because the owner cannot read the draft's pattern says so, naming the owner, never that the rule changed", async () => {
    const world = swapped([{ request: `POST ${R}/rule-ed-1/make-live`, status: 409, body: ownerRefusal("pattern") }], DEPLOYER_TESTED);
    const page = await openPage(DRAFT, { recording: world });
    const refused = await submit(page, { button: "Deploy the rule" }, {});
    expect(refused.status).toBe(409);
    expect(refused.text).toContain("The rule runs as its owner, Ada Okafor, who can't read this pattern. Choose a pattern they can read, or ask them to save it.");
    expect(refused.text).not.toContain("it changed, or is no longer a tested draft");
    // Without a name from the route, the owner is said without one.
    const nameless = swapped([{ request: `POST ${R}/rule-ed-1/make-live`, status: 409, body: { ...ownerRefusal("pattern"), owner_name: "" } }], DEPLOYER_TESTED);
    const again = await submit(await openPage(DRAFT, { recording: nameless }), { button: "Deploy the rule" }, {});
    expect(again.text).toContain("The rule runs as its owner, who can't read this pattern.");
  });

  it("RO2: a co-Author's sentence save, refused because its drawn pattern would be theirs, says so from the frame and from the editor", async () => {
    const world = swapped([{ request: `PUT ${R}/rule-ed-1/draft`, status: 409, body: ownerRefusal("sentence") }]);
    const words = "The rule runs as its owner, who can't read the pattern drawn from your sentence: it would be saved as yours. Ask the rule's owner to save the draft.";
    const page = await openPage(DRAFT, { recording: world });
    const framed = await submit(page, { button: "Save as a draft" }, {});
    expect(framed.text).toContain(words);
    expect(framed.text).not.toContain("This rule cannot be changed now");
    const uncounted = await submit(page, { button: "Remove the count" }, {});
    expect(uncounted.text).toContain(words);
    expect(uncounted.text).not.toContain("This rule cannot be changed now");
  });

  it("RO3: an owner who cannot be acted as is said as that, at a save and at Deploy", async () => {
    const words = "The rule runs as its owner, who can't be acted as just now, so the pattern can't be checked as theirs. Ask an administrator about the rule's owner.";
    const saving = swapped([{ request: `PUT ${R}/rule-ed-1/draft`, status: 409, body: ownerRefusal("unresolved") }]);
    const saved = await submit(await openPage(DRAFT, { recording: saving }), { button: "Save as a draft" }, {});
    expect(saved.text).toContain(words);
    const deploying = swapped([{ request: `POST ${R}/rule-ed-1/make-live`, status: 409, body: ownerRefusal("unresolved") }], DEPLOYER_TESTED);
    const deployed = await submit(await openPage(DRAFT, { recording: deploying }), { button: "Deploy the rule" }, {});
    expect(deployed.status).toBe(409);
    expect(deployed.text).toContain(words);
  });

  it("RO4: a live rule whose last run failed for want of its pattern says it can't run; one that ran since does not", () => {
    const run = (slot: string, outcome: string, words: string) => ({ id: `run-${slot}`, rule_id: "r1", rule_version: 2, slot, ran_at: slot, run_as: "sub-owner", outcome, alerts: 0, words });
    const view = (runs: unknown[]) => readSchedule({ rule_id: "r1", schedule: "Every day at 06:00 (Europe/London)", state: "scheduled", next_run: "2026-12-24T06:00:00Z", words: null, runs });
    const SAID = "This rule can't run: its owner can't read the pattern it uses";
    // `rule_schedule._record`'s words for the pattern rule's and the sentence's own failure, newest first, as the route sends them.
    const pattern = run("2026-12-23T06:00:00Z", "failed", "Failed: the drawn pattern is no longer its deployer's to read; the rule cannot run.");
    const sentence = run("2026-12-23T06:00:00Z", "failed", "Failed: the rule's drawn pattern is no longer its author's to read; the rule cannot run.");
    const ran = run("2026-12-24T06:00:00Z", "ran", "Ran as sub-owner over the last day: 0 alert(s) raised.");
    const other = run("2026-12-23T06:00:00Z", "failed", "Failed: the graph store did not answer in time.");
    expect(view([pattern])?.cannotRun).toBe(SAID);
    expect(view([sentence, ran])?.cannotRun).toBe(SAID);
    expect(view([ran, pattern])?.cannotRun).toBeUndefined();
    expect(view([other])?.cannotRun).toBeUndefined();
    expect(view([])?.cannotRun).toBeUndefined();
    // Drawn on the rule's page with its schedule.
    const template = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "tree-govuk", "rule.njk"), "utf8");
    expect(template).toContain("{% if view.schedule.cannotRun %}<div class=\"govuk-inset-text\">{{ view.schedule.cannotRun }}</div>{% endif %}");
  });
});
