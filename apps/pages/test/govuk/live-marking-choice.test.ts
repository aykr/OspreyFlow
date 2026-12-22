// @vitest-environment jsdom
/**
 * The live graph's two forms that set a marking use the marking drop-down (0.7.6 item UX21, M8; `06_DECISIONS.md` ADR-157 decision 7):
 * a link's change (`modules/graph/liveLinkChange.ts`) and an item's picture (`modules/graph/livePictures.ts`, drawn by
 * `choice.ts`'s `markingControl`). Each reads `GET /v1/markings` (the list's markings not retired, at or below the reader's clearance),
 * shows each by label and sends its code, keeps its own narrowing on top (a link's marking only upward unless the reader is an Author),
 * and fails closed: an answer that cannot be read draws no choice and says so, never the handling scheme's list or a guessed
 * `["OFFICIAL"]`. Synthetic (rule 9).
 *
 * Which test fails if the rule is broken (rule 12):
 *  - a module reading the scheme (or falling back to `["OFFICIAL"]`) in place of `/v1/markings`                 -> LM8-1, LM8-3, LM8-4
 *  - the link's own narrowing dropped (a lower marking offered to an Editor)                                      -> LM8-2
 *  - a marking chosen for the person, or a code shown in place of a label                                         -> LM8-3
 *  - the route's refusal of the code (off the list, retired, above the clearance) not said in words              -> LM8-5
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { markingControl } from "../../modules/graph/choice.js";
import { openChange } from "../../modules/graph/liveLinkChange.js";
import { pictureCalls, refusalSaid } from "../../modules/graph/livePictures.js";
import { MARKING_CHOICE_WORDS } from "../../server/views/markingChoiceWords.js";
import { picturesFixture } from "./picturesConduit.js";
import type { PictureReader, PictureWorld } from "./picturesConduit.js";

const SCHEME = { name: "synthetic", classification: ["OFFICIAL", "OFFICIAL-SENSITIVE", "SECRET"], handling_codes: { P: { label: "Open", dissemination: "permitted" } }, action_codes: {}, sanitisation_codes: {} };
/** OFFICIAL-SENSITIVE retired: the reader, cleared for SECRET, is offered OFFICIAL and SECRET. */
const MARKINGS = { markings: [{ code: "OFFICIAL", label: "Official" }, { code: "SECRET", label: "Secret" }] };

type Answer = { status: number; body: unknown };
/** A fetcher that answers each path the change form reads, and records them. */
function fetcherOf(markings: Answer | "throws"): { fetcher: (url: string) => Promise<Response>; asked: string[] } {
  const asked: string[] = [];
  const fetcher = async (url: string): Promise<Response> => {
    asked.push(url);
    if (url === "/v1/markings" && markings === "throws") throw new Error("unreachable");
    const answer: Answer = url.endsWith("/link-types") ? { status: 200, body: { types: [] } } : url === "/v1/handling-scheme" ? { status: 200, body: SCHEME } : url === "/v1/markings" ? (markings as Answer) : { status: 404, body: {} };
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "Content-Type": "application/json" } });
  };
  return { fetcher, asked };
}

const edge = (classification: string) => ({ id: "e-1", type: "KNOWS", source: "a", target: "b", properties: {}, handling: { classification, handling_code: "P", originator: "u", owning_unit: "u" }, provenance: { state: "asserted" } });

async function changeForm(classification: string, author: boolean, markings: Answer | "throws"): Promise<{ slot: HTMLElement; asked: string[] }> {
  const slot = document.createElement("div");
  document.body.replaceChildren(slot);
  const { fetcher, asked } = fetcherOf(markings);
  await openChange({ caseId: "c-1", csrf: "x", slot, edge: edge(classification) as never, sourceType: "Person", targetType: "Person", author, opener: () => null, done: () => undefined, fetcher: fetcher as never });
  return { slot, asked };
}

const optionsOf = (root: ParentNode, selector: string): [string, string][] => Array.from(root.querySelectorAll<HTMLOptionElement>(`${selector} option`)).map((o) => [o.value, (o.textContent ?? "").trim()]);

afterEach(() => document.body.replaceChildren());

describe("the live graph's marking drop-downs (UX21 M8)", () => {
  it("LM8-1: a link's change reads GET /v1/markings and offers its choices by label, the link's own kept chosen", async () => {
    const { slot, asked } = await changeForm("OFFICIAL", false, { status: 200, body: MARKINGS });
    expect(asked).toContain("/v1/markings");
    const select = slot.querySelector<HTMLSelectElement>("[data-marking-choice] select");
    expect(select).not.toBeNull();
    expect(optionsOf(slot, "[data-marking-choice] select")).toEqual([["", "Choose a marking"], ["OFFICIAL", "Official"], ["SECRET", "Secret"]]);
    expect(select?.value).toBe("OFFICIAL");
  });

  it("LM8-2: the link's own narrowing stays on top: an Editor is offered only its marking and above; an Author may lower; a retired one kept by code", async () => {
    expect(optionsOf((await changeForm("SECRET", false, { status: 200, body: MARKINGS })).slot, "[data-marking-choice] select").map((o) => o[0])).toEqual(["", "SECRET"]);
    expect(optionsOf((await changeForm("SECRET", true, { status: 200, body: MARKINGS })).slot, "[data-marking-choice] select").map((o) => o[0])).toEqual(["", "OFFICIAL", "SECRET"]);
    // The link holds OFFICIAL-SENSITIVE, now retired: kept as its own choice, by code; nothing lower offered to an Editor.
    expect(optionsOf((await changeForm("OFFICIAL-SENSITIVE", false, { status: 200, body: MARKINGS })).slot, "[data-marking-choice] select")).toEqual([["", "Choose a marking"], ["OFFICIAL-SENSITIVE", "OFFICIAL-SENSITIVE"], ["SECRET", "Secret"]]);
  });

  it("LM8-3: unread or not the route's shape, the link's change draws no marking choice and says so", async () => {
    for (const markings of [{ status: 503, body: {} }, { status: 200, body: { markings: ["OFFICIAL"] } }, "throws"] as const) {
      const { slot } = await changeForm("OFFICIAL", true, markings);
      expect(slot.querySelector("#inspector-change-marking"), JSON.stringify(markings)).toBeNull();
      expect(slot.textContent, JSON.stringify(markings)).toContain(MARKING_CHOICE_WORDS.unreadable);
    }
  });

  it("LM8-4: an item's picture reads GET /v1/markings' choices for the reader, never the scheme and never a guessed list", async () => {
    const reader: PictureReader = { token: "t-editor", level: "editor", rights: ["investigate", "edit_graph"], clearance: 2 };
    for (const [world, want] of [
      [{ pictures: {}, nodes: ["pier"], retired: ["OFFICIAL-SENSITIVE"] }, [{ code: "OFFICIAL", label: "Official" }, { code: "SECRET", label: "Secret" }]],
      [{ pictures: {}, nodes: ["pier"], markingsAnswer: { status: 503, body: {} } }, undefined],
      [{ pictures: {}, nodes: ["pier"], markingsAnswer: { status: 200, body: { classification: ["OFFICIAL"] } } }, undefined],
    ] as [PictureWorld, unknown][]) {
      const fixture = picturesFixture({ caseId: "c-depots", readers: [reader], world, push: () => undefined });
      const server = createServer((req, res) => fixture.handle(req, res));
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      try {
        const calls = pictureCalls("c-depots", "x", (u, i) => fetch(`${base}${u}`, { ...i, headers: { ...(i?.headers ?? {}), Authorization: `Bearer ${reader.token}` } }));
        expect(await calls.markings(), JSON.stringify(world)).toEqual(want);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
    // The drop-down a module draws: an empty first choice chosen, each by label sending its code; unread, the words and no select.
    const box = document.createElement("div");
    box.id = "live-graph-picture-marking";
    const control = markingControl(box, "picture-marking", "Marking");
    control.set([{ code: "OFFICIAL", label: "Official" }]);
    expect(optionsOf(box, "[data-marking-choice] select")).toEqual([["", "Choose a marking"], ["OFFICIAL", "Official"]]);
    expect(control.value).toBe("");
    control.set(undefined);
    expect(box.querySelector("select")).toBeNull();
    expect(box.textContent).toContain(MARKING_CHOICE_WORDS.unreadable);
  });

  it("LM8-5: the picture route's refusals of the code are said in the drop-down's words", () => {
    expect(refusalSaid(422, { error: "not_a_marking", detail: "x" })).toBe(MARKING_CHOICE_WORDS.notAMarking);
    expect(refusalSaid(422, { error: "marking_retired", detail: "x" })).toBe(MARKING_CHOICE_WORDS.retired);
    expect(refusalSaid(409, { error: "above_your_clearance", detail: "x" })).toBe(MARKING_CHOICE_WORDS.aboveClearance);
  });
});
