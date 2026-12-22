/**
 * D-208 (the owner's ruling on D-191, option a): a page asks `GET /v1/units/display-names` once, for the unit keys it names alone, and
 * shows each by its display name, else by itself.
 *
 * Which test fails if the rule is broken (rule 12):
 *  - a key the page does not name asked for, a key asked twice, or more than one read for a page's keys        -> UN1
 *  - a name the answer gives for a key not asked shown, or a blank name shown in place of the key              -> UN2
 *  - a failed or refused read, or an unreachable Conduit, hiding the key or failing the page                  -> UN3
 *  - more keys than the Conduit's bound sent in one read                                                       -> UN4
 */
import { describe, expect, it } from "vitest";

import type { Call, Conduit, Reply } from "../../server/conduit.js";
import { ConduitUnreachable } from "../../server/conduit.js";
import { AS_KEYS, UNIT_NAMES_MOST, UNIT_NAMES_PATH, unitNamesFor } from "../../server/unitNames.js";

function conduitAnswering(answer: (call: Call) => Reply): { conduit: Conduit; calls: Call[] } {
  const calls: Call[] = [];
  const conduit: Conduit = async (call) => {
    calls.push(call);
    return answer(call);
  };
  return { conduit, calls };
}

const reply = (status: number, json: unknown): Reply => ({ status, json }) as unknown as Reply;

describe("a page's unit names (D-208)", () => {
  it("UN1: one read, for the keys the page names, each once, blank ones left out", async () => {
    const { conduit, calls } = conduitAnswering(() => reply(200, { names: { North: "North Moor Unit", South: "South" } }));
    const names = await unitNamesFor(conduit, ["North", "South", "North", "", "  ", null, undefined]);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual({ path: UNIT_NAMES_PATH, query: { unit: ["North", "South"] } });
    expect(names.shown("North")).toBe("North Moor Unit");
    expect(names.shown("South")).toBe("South");
    // No key named, no read at all.
    const none = conduitAnswering(() => reply(200, { names: {} }));
    expect(await unitNamesFor(none.conduit, [null, ""])).toBe(AS_KEYS);
    expect(none.calls).toHaveLength(0);
  });

  it("UN2: a name for a key not asked is never shown; a blank or non-string name leaves the key", async () => {
    const { conduit } = conduitAnswering(() => reply(200, { names: { North: "   ", South: 7, West: "West Moor Unit" } }));
    const names = await unitNamesFor(conduit, ["North", "South"]);
    expect(names.shown("North")).toBe("North");
    expect(names.shown("South")).toBe("South");
    // West was not asked: its name is not taken even though the answer held it.
    expect(names.shown("West")).toBe("West");
    expect(names.shown(null)).toBe("");
  });

  it("UN3: a refused or failed read, an answer of another shape, or no Conduit, shows each key as itself", async () => {
    for (const answer of [reply(403, { detail: "no" }), reply(502, null), reply(200, ["North Moor Unit"]), reply(200, { names: null })]) {
      const { conduit } = conduitAnswering(() => answer);
      expect((await unitNamesFor(conduit, ["North"])).shown("North")).toBe("North");
    }
    const unreachable: Conduit = async () => {
      throw new ConduitUnreachable("down");
    };
    expect((await unitNamesFor(unreachable, ["North"])).shown("North")).toBe("North");
    expect((await unitNamesFor(undefined, ["North"])).shown("North")).toBe("North");
    // Any other error is the page's to answer, not hidden here.
    const broken: Conduit = async () => {
      throw new TypeError("a bug");
    };
    await expect(unitNamesFor(broken, ["North"])).rejects.toThrow(TypeError);
  });

  it("UN4: a page naming more units than one read may ask for asks in turns, none over the bound", async () => {
    const keys = Array.from({ length: UNIT_NAMES_MOST * 2 + 5 }, (_, n) => `unit ${n}`);
    const { conduit, calls } = conduitAnswering((call) => {
      const asked = (call.query?.["unit"] ?? []) as readonly string[];
      return reply(200, { names: Object.fromEntries(asked.map((k) => [k, k.toUpperCase()])) });
    });
    const names = await unitNamesFor(conduit, keys);
    expect(calls.map((c) => ((c.query?.["unit"] ?? []) as readonly string[]).length)).toEqual([UNIT_NAMES_MOST, UNIT_NAMES_MOST, 5]);
    expect(names.shown("unit 404")).toBe("UNIT 404");
  });
});
