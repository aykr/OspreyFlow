/**
 * What a person in several units can reach (0.7.6 item 5.1; R92 as D-130 settled it): Admin › a person's reach names every
 * unit the route gives, the first first, each not on the organisation's list said so; with one unit, as before.
 */
import { describe, expect, it } from "vitest";

import { ADMIN_PERSON_WORDS, reachRowsOf } from "../../server/views/adminPersonWords.js";

const BASE = { unit: "North", unit_on_the_list: true, datasets: [], cases: "works", clearance: "OFFICIAL", handling_codes: [] };

describe("a person's reach names every unit (R92)", () => {
  it("several units, the one off the list said so", () => {
    const rows = reachRowsOf({ ...BASE, units: ["North", "South", "East"], units_off_the_list: ["East"] }) ?? [];
    expect(rows[0]).toEqual({ key: ADMIN_PERSON_WORDS.reachUnit, value: `North, South, ${ADMIN_PERSON_WORDS.reachNotOnList("East")}` });
  });

  it("one unit, as before", () => {
    expect(reachRowsOf({ ...BASE, units: ["North"], units_off_the_list: [] })?.[0]?.value).toBe("North");
    expect(reachRowsOf(BASE)?.[0]?.value).toBe("North");
  });
});
