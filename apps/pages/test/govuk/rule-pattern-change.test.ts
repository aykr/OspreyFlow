/**
 * W6, "Change a draft rule over several items" (0.7.7 control 4; the owner's 016 and 017): a pattern draft's Pattern row says the version it
 * uses, "Change the pattern" leads to a page that asks (`&pattern=1`, no script), each saved pattern is listed once at its latest version,
 * and "Save the draft" sends `PUT …/rules/{id}/draft/pattern` with the draft's own max_matches and severity. A draft already on the
 * pattern's latest version sends nothing (the route clears a draft's test on any save). Through the kit: the real app, scripts off.
 *
 *  - Change the pattern offered only to who holds Watch in case (the list's part, read level) and Author alert rules (the PUT's) -> PC1
 *  - the list: each pattern once, at its latest version, in the words the owner approved                                         -> PC2
 *  - a newer version: the PUT goes with the draft's max_matches and severity; the page says the draft is saved and untested       -> PC3
 *  - the draft already at the latest version: no PUT, "Nothing has changed", Last test as it was                                  -> PC4
 *  - no pattern chosen, or one not listed                                                                                         -> PC5
 *  - every refusal the route gives is said                                                                                        -> PC6
 *  - a person who may not is told, and nothing is read or sent                                                                    -> PC7
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { closeAll, openPage, recording } from "../kit/page.js";
import type { OpenedPage, Recording } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { submit } from "../kit/scriptsOff.js";

afterEach(closeAll);

const REC = "rule-editor";
const CASE = "case-b4";
const R = `/v1/investigations/${CASE}/rules`;
const PAGE = `/rules?case=${CASE}&draft=rule-ed-2`;
const CHANGE = `${PAGE}&pattern=1`;
const PUT = `PUT ${R}/rule-ed-2/draft/pattern`;
const PATTERNS = `GET /v1/investigations/${CASE}/patterns`;

const doc = (html: string): Document => new JSDOM(html).window.document;
const sent = (page: OpenedPage, request: string): unknown[] => page.conduit.sent.filter((s) => s.request === request).map((s) => JSON.parse(s.body) as unknown);
const base = recording(REC);
const DRAFT_BODY = base.answers.find((a) => a.request === `GET ${R}/rule-ed-1/draft`)?.body as Record<string, unknown>;
const RIGHTS = (base.answers.find((a) => a.request === "GET /v1/me/rights")?.body as { rights: string[] }).rights;
const pattern = (id: string, name: string, version: number) => ({ id: `sp-${id}-${version}`, pattern_id: id, version, name, owner_id: "sub-writer", created_at: "2026-12-01T09:00:00Z", definition: { nodes: [], edges: [] } });
const ring = (version: number, extra: Record<string, unknown> = {}) => ({
  ...DRAFT_BODY, rule_id: "rule-ed-2", name: "The ring", ...extra,
  params: { typology: "pattern", pattern_id: "pat-ring", pattern_version: version, max_matches: 150, severity: "high" },
});

/** The recording with these requests answered (200), the rest as the rule editor's. */
function world(changes: Record<string, unknown>): Recording {
  return { answers: [...Object.entries(changes).map(([request, body]) => ({ request, status: 200, body })), ...base.answers.filter((a) => !(a.request in changes))] };
}
const ONE_DRAFT = [{ ...(base.answers.find((a) => a.request === `GET ${R}`)?.body as Record<string, unknown>[])[0], id: "rule-ed-2", name: "The ring" }];
/** A draft pinned at version `version`, its pattern saved up to version 2 and another once. */
const at = (version: number, extra: Record<string, unknown> = {}, more: Record<string, unknown> = {}): Recording =>
  world({
    [`GET ${R}`]: ONE_DRAFT,
    [`GET ${R}/rule-ed-2/draft`]: ring(version, extra),
    [PATTERNS]: { patterns: [pattern("pat-ring", "Phone ring round Wing F", 2), pattern("pat-keeper", "Keeper at the wall", 1)] },
    [`GET /v1/investigations/${CASE}/patterns/pat-ring?version=${version}`]: pattern("pat-ring", "Phone ring round Wing F", version),
    [PUT]: { id: "rule-ed-2" },
    ...more,
  });
/** The same world with the route refusing the PUT. */
const refusing = (status: number, body: unknown): Recording => {
  const open = at(1);
  return { answers: [{ request: PUT, status, body }, ...open.answers.filter((a) => a.request !== PUT)] };
};
const links = (page: OpenedPage): string[] => Array.from(doc(page.html).querySelectorAll("main a")).map((a) => (a.textContent ?? "").trim());
const rowOf = (page: OpenedPage, key: string): string | undefined =>
  Array.from(doc(page.html).querySelectorAll("main .govuk-summary-list__row")).find((r) => (r.querySelector("dt")?.textContent ?? "").trim() === key)?.querySelector("dd")?.textContent?.replace(/\s+/g, " ").trim();
// S1 (0.7.7): the rights answer lists the parts and never the retired whole (`rights_for`, since adviser 029); a part is taken away alone.
const without = (right: string): Record<string, unknown> => ({ "GET /v1/me/rights": { rights: RIGHTS.filter((r) => r !== right) } });
const save = async (recorded: Recording, fields: Record<string, string>): Promise<OpenedPage> => submit(await openPage(CHANGE, { recording: recorded }), { button: "Save the draft" }, fields);

describe("W6: change a draft's pattern", () => {
  it("PC1: the draft says its pattern's version; Change the pattern is offered only to who holds Watch in case and Author alert rules", async () => {
    const may = await openPage(PAGE, { recording: at(1) });
    expect(may.status).toBe(200);
    expect(rowOf(may, "Pattern")).toContain("Phone ring round Wing F, version 1");
    const link = Array.from(doc(may.html).querySelectorAll("main a")).find((a) => (a.textContent ?? "").trim() === "Change the pattern");
    expect(link?.getAttribute("href")).toBe(CHANGE);
    await checkPage(may);
    for (const right of ["watch_in_case", "author_rules"]) {
      const not = await openPage(PAGE, { recording: at(1, {}, without(right)) });
      expect(not.status, right).toBe(200);
      expect(links(not), right).not.toContain("Change the pattern");
    }
  });

  it("PC2: the choice lists each saved pattern once, at its latest version, and says it uses that version when saved", async () => {
    const page = await openPage(CHANGE, { recording: at(1) });
    expect(page.status).toBe(200);
    const d = doc(page.html);
    expect(Array.from(d.querySelectorAll("input[name=pattern_id]")).map((i) => i.getAttribute("value"))).toEqual(["pat-ring", "pat-keeper"]);
    expect(page.text).toContain("It uses the pattern's latest version when you save");
    expect(page.text).toContain("Phone ring round Wing F, version 2");
    expect(Array.from(d.querySelectorAll("button")).map((b) => (b.textContent ?? "").trim())).toContain("Save the draft");
    expect(Array.from(d.querySelectorAll("main a")).map((a) => a.getAttribute("href"))).toContain(PAGE);
    expect(d.querySelector("input[name=pattern_id][value=pat-ring]")?.hasAttribute("checked")).toBe(true);
    await checkPage(page);
  });

  it("PC3: a newer version sends the PUT with the draft's own max_matches and severity; the draft is saved and untested", async () => {
    const saved = await save(at(1, { tested_at: "2026-12-06T10:00:00Z" }), { pattern_id: "pat-ring" });
    expect(sent(saved, PUT)).toEqual([{ name: "The ring", dataset_id: "ds-b4", pattern_id: "pat-ring", max_matches: 150, severity: "high" }]);
    expect(saved.url).toBe(`${PAGE}&done=pattern`);
    expect(saved.text).toContain("Draft saved. Test it again before it can be deployed.");
    expect(rowOf(saved, "Last test")).toBe("Not tested since the pattern changed");
    // Another pattern: the same two values, whatever the pattern.
    const other = await save(at(1), { pattern_id: "pat-keeper" });
    expect(sent(other, PUT)).toEqual([{ name: "The ring", dataset_id: "ds-b4", pattern_id: "pat-keeper", max_matches: 150, severity: "high" }]);
  });

  it("PC4: a draft already on the pattern's latest version sends nothing, says so, and keeps its test", async () => {
    const same = await save(at(2, { tested_at: "2026-12-06T10:00:00Z" }), { pattern_id: "pat-ring" });
    expect(sent(same, PUT)).toEqual([]);
    expect(same.calls.filter((c) => c.startsWith("PUT"))).toEqual([]);
    expect(same.text).toContain("Nothing has changed. The draft already uses the latest version of this pattern");
    expect(same.text).not.toContain("Draft saved.");
    expect(rowOf(same, "Last test")).toBe("Tested");
  });

  it("PC5: no pattern chosen, or one that is not listed, is said at the field and nothing is sent", async () => {
    for (const fields of [{ pattern_id: "" }, { pattern_id: "pat-not-mine" }]) {
      const wrong = await save(at(1), fields);
      expect(wrong.status).toBe(400);
      expect(doc(wrong.html).getElementById("pattern_id-error")).not.toBeNull();
      expect(sent(wrong, PUT)).toEqual([]);
    }
  });

  it("PC6: every refusal the route gives is said on the page, in its own words", async () => {
    const cases: [number, unknown, number, string][] = [
      [404, { error: "pattern_not_found" }, 400, "That pattern is not one of your saved patterns now. Choose another."],
      [409, { error: "rule_dataset_fixed" }, 409, "A rule's dataset is chosen first and never changed."],
      [409, { error: "private_rule_cannot_be_shared" }, 409, "A private rule can't be shared. Make a new rule for the case."],
      [409, { error: "rule_change_refused" }, 409, "This rule cannot be changed now: it is retired, or waiting for a second person's approval."],
      // 0.7.7 item 0.19: a co-Author's own pattern, which the rule's owner (who it runs as) cannot read.
      [409, { error: "rule_owner_cannot_read_pattern", reason: "pattern", owner_name: "Ada Okafor" }, 409, "The rule runs as its owner, Ada Okafor, who can't read this pattern. Choose a pattern they can read, or ask them to save it."],
      [409, { error: "rule_owner_cannot_read_pattern", reason: "unresolved", owner_name: "Ada Okafor" }, 409, "The rule runs as its owner, who can't be acted as just now"],
      [422, { detail: [{ loc: ["body", "max_matches"], msg: "too large", type: "less_than_equal" }] }, 422, "The draft could not be saved as written. Nothing has changed."],
      [403, { detail: { error: "right_required", right: "author_rules" } }, 403, "Author rules"],
    ];
    for (const [status, body, shown, words] of cases) {
      const page = await save(refusing(status, body), { pattern_id: "pat-ring" });
      expect([status, page.status, page.text.includes(words), page.text.includes("Draft saved.")]).toEqual([status, shown, true, false]);
    }
  });

  it("PC7: a person without Watch in case or Author alert rules is told so on the page; nothing is listed or sent", async () => {
    for (const right of ["watch_in_case", "author_rules"]) {
      const page = await openPage(CHANGE, { recording: at(1, {}, without(right)) });
      expect(page.status, right).toBe(403);
      expect(page.text, right).toContain("Changing a draft's pattern needs the rights “Watch in case” and “Author rules”.");
      expect(page.calls.filter((c) => c === PATTERNS || c.startsWith("PUT")), right).toEqual([]);
    }
  });
});
