/**
 * Probable-match rules (0.7.6 item P.B p; ADR-021 Amendment 1; D-194: built to the drawn Load data pages' pattern, using only what
 * the merged back end offers). Under Load data's Domain model: each type's rules as a table (its blocking and its comparisons, said
 * in words, never as calls), its version, and the matching library named with its version (the owner, 18 December 2026); a holder of
 * Edit matching rules changes a type's rules by form, each rule a registered function chosen and one of the type's own properties
 * chosen, never typed (rule 8). A save is a new version, and probable matches are scored again in the background, links inferred,
 * never merged (rules 5 and 6).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a call drawn as code, the library unnamed, or the version not said                                     -> PM1
 *  - the page drawn for someone the read refused, or anything of the rules said to them                     -> PM2
 *  - Change offered without Edit matching rules, or a rule typed rather than chosen                          -> PM3
 *  - anything but the chosen calls sent, or the Conduit's words not said once                               -> PM4
 *  - a half-chosen rule sent, or the page's own check passed by                                              -> PM5
 *  - the store's refusal not said in its words, or what was chosen lost                                      -> PM6
 *  - another rule's row needing a script                                                                     -> PM7
 *  - a save posted without the anti-forgery token carried out                                                -> PM8
 *  - the pages breaking the every-page rules, or the leaf missing from Domain model                          -> PM9
 */
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";
import type { FakeTypeRules } from "../support/probableMatchConduit.js";
import { checkPage } from "../kit/pageRules.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PAGE = `/studio/model/probable-matches?dataset=${DATASET}`;
/** The Studio's rights and Edit matching rules, which a save asks (granted singly: no built-in role holds it). */
const RIGHTS = [...ALL_RIGHTS, "edit_matching_rules"];
const PROPERTIES = ["family_name", "given_names", "date_of_birth", "prison_number"];
const PRISONER: FakeTypeRules = { entity_type: "Prisoner", blocking: ["soundex(family_name)", "year(date_of_birth)"], comparisons: ["jaro_winkler(family_name)", "levenshtein(given_names)", "exact(date_of_birth)"], properties: PROPERTIES };
const OWN_TYPES = { [DATASET]: { entity_types: [{ name: "Prisoner", pole_class: "person", channel: "indigo", shape: "circle", identifiers: [], properties: PROPERTIES.map((name) => ({ name, type: "string" })) }], edge_types: [] } };

async function make(over: Partial<Person> = {}, rules: FakeTypeRules[] = [{ ...PRISONER }]): Promise<World> {
  const w = await world(person({ id: "alice-1", rights: RIGHTS, ownTypes: OWN_TYPES, ...over } as Partial<Person>), [], { tree: "govuk" });
  w.conduit.matchRules.set(DATASET, rules.map((r) => ({ ...r })));
  open.push(w);
  return w;
}
const main = (html: string): string => /<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? html;
const rowsOf = (html: string): string[][] =>
  [...(/<table[^>]*>[\s\S]*?<\/table>/.exec(main(html))?.[0] ?? "").matchAll(/<tr class="govuk-table__row"[^>]*>([\s\S]*?)<\/tr>/g)]
    .map((m) => [...(m[1] as string).matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => textOf(c[1] as string).replace(/\s+/g, " ").trim()))
    .filter((r) => r.length > 0);
const formOf = (html: string): string => /<form method="post" action="\/studio\/model\/probable-matches"[\s\S]*?<\/form>/.exec(main(html))?.[0] ?? "";
const selected = (form: string, name: string): string[] =>
  [...form.matchAll(new RegExp(`<select[^>]*name="${name}"[^>]*>([\\s\\S]*?)</select>`, "g"))].map((m) => /<option value="([^"]*)" selected/.exec(m[1] as string)?.[1] ?? "");
const puts = (w: World) => w.conduit.calls.filter((c) => c.method === "PUT" && c.path.includes("/probable-match-rules/"));
const CHANGE = `${PAGE}&type=Prisoner&change=1`;
const FIELDS = {
  dataset: DATASET, type: "Prisoner",
  blocking_fn: ["soundex", "exact", ""], blocking_property: ["family_name", "prison_number", ""],
  comparison_fn: ["jaro_winkler", "exact", ""], comparison_property: ["family_name", "date_of_birth", ""],
  reason: "Prison numbers are reliable here",
};
/** The form's fields as a browser sends them: one pair per value, a repeated name once per row. */
const pairsOf = (fields: Record<string, string | string[]>): [string, string][] =>
  Object.entries(fields).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x): [string, string] => [k, x]) : [[k, v] as [string, string]]));
const send = (w: World, fields: Record<string, string | string[]>, csrf?: false) => w.postPairs("/studio/model/probable-matches", pairsOf(fields), csrf);

describe("Probable-match rules (0.7.6 item P.B p; D-194)", () => {
  it("PM1: each type's rules in words, its version, and the library named with its version", async () => {
    const w = await make({}, [{ ...PRISONER }, { entity_type: "Vehicle", blocking: ["exact(registration)"], comparisons: ["exact(registration)"], version: 2, set_by: "bob-2", set_at: "2026-12-18T10:00:00Z", reason: "Plates only", properties: ["registration"] }]);
    const html = (await w.get(PAGE)).text;
    expect(textOf(main(html))).toContain("Probable matches are scored with Splink 5.0.0.");
    expect(rowsOf(html)).toEqual([
      ["Type", "Records are compared when", "They are scored on", "Version", "Actions"],
      ["Prisoner", "family_name sounds alike; date_of_birth has the same year", "family_name is similar (Jaro-Winkler); given_names is a few edits apart (Levenshtein); date_of_birth is the same", "The deployment's own", "Change the rules for Prisoner…"],
      ["Vehicle", "registration is the same", "registration is the same", "Version 2, by bob-2 on 2026-12-18: “Plates only”", "Change the rules for Vehicle…"],
    ]);
    expect(main(html)).not.toContain("soundex(");
  });

  it("PM2: a person without Edit domain model is told so in words, and nothing of the rules", async () => {
    const w = await make({ rights: RIGHTS.filter((r) => r !== "edit_target_model") });
    const html = (await w.get(PAGE)).text;
    expect(textOf(main(html))).toContain("Reading the probable-match rules needs Edit domain model.");
    expect(main(html)).not.toContain("family_name");
    expect(main(html)).not.toContain("Splink");
  });

  it("PM3: Change is offered with Edit matching rules alone; its form chooses each rule's function and property, the current ones chosen, with one more row each", async () => {
    const noEdit = await make({ rights: ALL_RIGHTS });
    expect(main((await noEdit.get(PAGE)).text)).not.toContain("Change the rules");
    const w = await make();
    const form = formOf((await w.get(CHANGE)).text);
    expect(selected(form, "blocking_fn")).toEqual(["soundex", "year", ""]);
    expect(selected(form, "blocking_property")).toEqual(["family_name", "date_of_birth", ""]);
    expect(selected(form, "comparison_fn")).toEqual(["jaro_winkler", "levenshtein", "exact", ""]);
    expect(selected(form, "comparison_property")).toEqual(["family_name", "given_names", "date_of_birth", ""]);
    // Chosen, never typed: no text box but the reason.
    expect(form).not.toMatch(/<input[^>]*type="text"/);
    expect(form).toContain("prison_number");
    expect(textOf(form)).toContain("Save as version 1");
  });

  it("PM4: saved, the Conduit is told the chosen calls and the reason alone, and the list says its words once", async () => {
    const w = await make();
    const res = await send(w, FIELDS);
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(PAGE);
    expect(puts(w).map((c) => [c.path, JSON.parse(c.body as string)])).toEqual([[
      `/v1/datasets/${DATASET}/probable-match-rules/Prisoner`,
      { blocking: ["soundex(family_name)", "exact(prison_number)"], comparisons: ["jaro_winkler(family_name)", "exact(date_of_birth)"], reason: "Prison numbers are reliable here" },
    ]]);
    const html = (await w.get(PAGE)).text;
    expect(textOf(main(html))).toContain("Version 1 of the probable-match rules for Prisoner is saved. Probable matches are being scored again with Splink 5.0.0, in the background.");
    expect(textOf(main((await w.get(PAGE)).text))).not.toContain("is saved");
  });

  it("PM5: a rule with a function and no property, or no rule at all, is the page's own problem; nothing is sent", async () => {
    const w = await make();
    const half = await send(w, { ...FIELDS, blocking_property: ["family_name", "", ""] });
    expect(half.status).toBe(422);
    expect(textOf(main(half.text))).toContain("Choose a property for each rule, or leave its function blank.");
    const none = await send(w, { ...FIELDS, comparison_fn: ["", "", ""], comparison_property: ["", "", ""] });
    expect(none.status).toBe(422);
    expect(textOf(main(none.text))).toContain("Choose at least one comparison.");
    expect(puts(w)).toEqual([]);
  });

  it("PM6: the store's refusal is said in its words, and what was chosen is kept", async () => {
    const w = await make({}, [{ ...PRISONER, properties: ["family_name", "given_names", "date_of_birth"] }]);
    const res = await send(w, FIELDS);
    expect(res.status).toBe(422);
    expect(textOf(main(res.text))).toContain("exact(prison_number) names prison_number, which is not a property of Prisoner.");
    expect(selected(formOf(res.text), "blocking_fn")).toEqual(["soundex", "exact", ""]);
  });

  it("PM7: Add another rule is a button of the form: the form comes back with one more row, and nothing is sent", async () => {
    const w = await make();
    const res = await send(w, { ...FIELDS, action: "more-blocking" });
    expect(res.status).toBe(200);
    expect(selected(formOf(res.text), "blocking_fn")).toEqual(["soundex", "exact", "", ""]);
    expect(puts(w)).toEqual([]);
  });

  it("PM8: a save posted without the anti-forgery token is refused, and nothing is sent", async () => {
    const w = await make();
    const res = await send(w, FIELDS, false);
    expect(res.status).toBe(403);
    expect(puts(w)).toEqual([]);
  });

  it("PM9: the list and the form keep the every-page rules; Domain model's menu has the page", async () => {
    const w = await make();
    for (const url of [PAGE, CHANGE]) {
      const html = (await w.get(url)).text;
      await checkPage({ html, url });
    }
    expect((await w.get(PAGE)).text).toMatch(/<a[^>]*href="\/studio\/model\/probable-matches\?dataset=[^"]+"[^>]*>Probable-match rules<\/a>|aria-current="page"[^>]*>Probable-match rules/);
  }, 30_000);
});
