/**
 * W14 (ADR-146 Amendment 14): a stopped rule's page does not lead to its draft. The draft stays a draft and never goes live (Make live
 * answers 409 "a retired rule cannot be made live"), so the way to it led nowhere. Red before: `hasDraft` ignored the rule's status.
 */
import { describe, expect, it } from "vitest";

import { hasDraft } from "../../server/rule.js";

const versions = [{ version: 2, status: "draft" }, { version: 1, status: "applied" }];

describe("a rule's way to its draft", () => {
  it("DL1: a running rule with a draft waiting leads to it", () => {
    expect(hasDraft(versions, "active")).toBe(true);
    expect(hasDraft(versions, "paused")).toBe(true);
  });
  it("DL2: a stopped rule with a draft leads nowhere", () => {
    expect(hasDraft(versions, "retired")).toBe(false);
  });
  it("DL3: no draft, no way to one", () => {
    expect(hasDraft([{ version: 1, status: "applied" }], "active")).toBe(false);
    expect(hasDraft("not a list", "active")).toBe(false);
  });
});
