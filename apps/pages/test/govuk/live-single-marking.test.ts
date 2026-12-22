// @vitest-environment jsdom
/**
 * The live graph's two forms that set a marking draw no choice in a single-marking deployment (D-219 question 3 (b), hand-off 062):
 * the page says so on `<html data-single-marking>` (`single-marking-choosers.test.ts` MC4), and an item's picture
 * (`choice.ts`'s `markingControl`) and a link's change (`liveLinkChange.ts`) then send the single marking with no drop-down. Synthetic.
 *
 * Which test fails if the rule is broken (rule 12):
 *  - an item's picture drawing its marking choice in a single-marking deployment, or a marking guessed when the list is unread -> MC5
 *  - a link's change drawing its marking choice in a single-marking deployment                                                 -> MC6
 */
import { afterEach, describe, expect, it } from "vitest";

import { markingControl, singleMarkingPage } from "../../modules/graph/choice.js";
import { openChange } from "../../modules/graph/liveLinkChange.js";

describe("the live graph's forms in a single-marking deployment", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("data-single-marking");
    document.body.replaceChildren();
  });

  it("MC5: an item's picture marking: no drop-down, the single marking its value; drawn as before otherwise", () => {
    const choices = [{ code: "OFFICIAL", label: "OFFICIAL" }];
    document.documentElement.setAttribute("data-single-marking", "");
    expect(singleMarkingPage()).toBe(true);
    const box = document.createElement("div");
    box.id = "pic";
    document.body.append(box);
    const control = markingControl(box, "marking", "Marking");
    control.set(choices, undefined);
    expect(box.querySelector("select")).toBeNull();
    expect(control.value).toBe("OFFICIAL");
    // The list unread: said in words, single or not (fail closed: no marking is guessed).
    control.set(undefined, undefined);
    expect(box.textContent).not.toBe("");
    expect(control.value).toBe("");
    document.documentElement.removeAttribute("data-single-marking");
    expect(singleMarkingPage()).toBe(false);
    control.set(choices, undefined);
    expect(box.querySelector("select")).not.toBeNull();
    expect(control.value).toBe("");
  });

  it("MC6: a link's change: no marking drop-down in a single-marking deployment, the link's marking kept; drawn as before otherwise", async () => {
    const scheme = { name: "synthetic", classification: ["OFFICIAL"], handling_codes: { P: { label: "Open", dissemination: "permitted" } }, action_codes: {}, sanitisation_codes: {} };
    const fetcher = async (url: string): Promise<Response> => {
      const body = url.endsWith("/link-types") ? { types: [] } : url === "/v1/handling-scheme" ? scheme : url === "/v1/markings" ? { markings: [{ code: "OFFICIAL", label: "OFFICIAL" }] } : {};
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    const edge = { id: "e-1", type: "KNOWS", source: "a", target: "b", properties: {}, handling: { classification: "OFFICIAL", handling_code: "P", originator: "u", owning_unit: "u" }, provenance: { state: "asserted" } };
    const open = async (): Promise<HTMLElement> => {
      const slot = document.createElement("div");
      document.body.replaceChildren(slot);
      await openChange({ caseId: "c-1", csrf: "x", slot, edge: edge as never, sourceType: "Person", targetType: "Person", author: true, opener: () => null, done: () => undefined, fetcher: fetcher as never });
      return slot;
    };
    document.documentElement.setAttribute("data-single-marking", "");
    const single = await open();
    expect(single.querySelector("[data-marking-choice]")).toBeNull();
    expect(single.querySelector("textarea")).not.toBeNull();
    document.documentElement.removeAttribute("data-single-marking");
    expect((await open()).querySelector("[data-marking-choice] select")).not.toBeNull();
  });
});
