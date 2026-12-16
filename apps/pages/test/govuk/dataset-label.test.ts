/**
 * uxf 012 (the owner's word of 14 December 2026; ADR-099 Amendment 18, which replaces decision 4 of Amendment 6): a dataset's id is shown
 * beside its name only when two of the reader's datasets share a name, so "Prison Intelligence Dataset (synthetic demo)" reads alone.
 *
 * The list the label is told about is the one the page already holds (`GET /v1/datasets`, as the change form reads it): no new read.
 */
import { describe, expect, it } from "vitest";
import { datasetLabel } from "@ospreyflow/glass-shared";

const ULID_A = "01M9QY5K3W8R2T6N4B7C0V9WBA";
const ULID_B = "01M9QY5K3W8R2T6N4B7C0V9WEF";
const LONG = "Prison Intelligence Dataset (synthetic demo)";

describe("a dataset's label tells the id only when two names clash (uxf 012)", () => {
  it("DL1: a lone name has no suffix, however long the name or the id", () => {
    const all = [{ id: ULID_A, name: LONG }, { id: "enron", name: "Enron" }];
    expect(datasetLabel(ULID_A, LONG, all)).toBe(LONG);
    expect(datasetLabel("enron", "Enron", all)).toBe("Enron");
  });

  it("DL2: two datasets with one name both get theirs: a short id whole, a long one by its last five", () => {
    const all = [{ id: ULID_A, name: "Quay ledger" }, { id: ULID_B, name: "Quay ledger" }, { id: "ds-quay", name: "Quay ledger" }];
    expect(datasetLabel(ULID_A, "Quay ledger", all)).toBe("Quay ledger · …0V9WBA".replace("0V9WBA", ULID_A.slice(-5)));
    expect(datasetLabel(ULID_B, "Quay ledger", all)).toBe(`Quay ledger · …${ULID_B.slice(-5)}`);
    expect(datasetLabel("ds-quay", "Quay ledger", all)).toBe("Quay ledger · ds-quay");
  });

  it("DL3: a clash ignores case and spacing, as the unit's unique-name rule does (ADR-099 Amendment 6, decision 3)", () => {
    const all = [{ id: ULID_A, name: "Quay ledger" }, { id: ULID_B, name: "  quay   LEDGER " }];
    expect(datasetLabel(ULID_A, "Quay ledger", all)).toContain("…");
    expect(datasetLabel(ULID_B, "  quay   LEDGER ", all)).toContain("…");
  });

  it("DL4: a dataset is not a clash with itself, and the same one listed twice is still alone", () => {
    const all = [{ id: ULID_A, name: "Quay ledger" }, { id: ULID_A, name: "Quay ledger" }];
    expect(datasetLabel(ULID_A, "Quay ledger", all)).toBe("Quay ledger");
  });

  it("DL5: told of no list, a label has no suffix; a name clashing only with a different name's neighbour has none", () => {
    expect(datasetLabel(ULID_A, "Quay ledger")).toBe("Quay ledger");
    expect(datasetLabel(ULID_A, "Quay ledger", [{ id: ULID_A, name: "Quay ledger" }, { id: ULID_B, name: "Quay ledger 2" }])).toBe("Quay ledger");
  });
});
