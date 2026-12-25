/**
 * Item 0.28 on the dossier page (adviser 036 points 2 and 3; ADR-046 Amendment 1).
 *
 * - An entry the route marks `withdrawn` (an item an undone load took back, for a reader who could have read it) is read
 *   with its words alone: no `ref`, no type, no marking. The page draws it as words, never as a link to the item.
 * - A restore whose answer carries `notice` is said with the page's own sentence, which keeps the route's words.
 *
 * Which test fails if it is broken (rule 12): "a withdrawn entry is read, with its words and no link target" (the parser
 * refusing the whole dossier, or dropping the mark); "a restore that left entries out says so" (the banner's words).
 * The template's branch (`views/dossiers.njk`) is not drawn here: the dossier pages' fake Conduit builds each view from
 * its own items and would need to learn withdrawn items first.
 */
import { describe, expect, it } from "vitest";

import { DOSSIERS_WORDS, dossierOf } from "../../server/views/dossiersWords.js";

const MARK = "An item that was here has been withdrawn.";

function body(entries: unknown[]): unknown {
  return { id: "d-1", version: 2, latest_version: 2, hypothesis: "He runs the supply", status: "working", marking: "OFFICIAL", entries, gaps: [] };
}

describe("0.28: an entry whose item has been withdrawn", () => {
  it("a withdrawn entry is read, with its words and no link target", () => {
    const dossier = dossierOf(body([
      { id: "e-1", kind: "item", side: "for", ref: "", comment: "", title: MARK, detail: "", marking: "", withdrawn: true },
      { id: "e-2", kind: "item", side: "for", ref: "n-short", comment: "", title: "Short", detail: "Person", marking: "OFFICIAL" },
    ]));
    expect(dossier).toBeDefined();
    const [marked, kept] = dossier!.entries;
    expect(marked).toMatchObject({ withdrawn: true, title: MARK, ref: "", detail: "", marking: "" });
    expect(kept).toMatchObject({ withdrawn: false, ref: "n-short" });
  });

  it("a restore that left entries out says so", () => {
    expect(DOSSIERS_WORDS.done.restoredLeftOut).toBe(
      "The earlier version is restored as a new version. One or more entries were left out. Their items have been withdrawn.",
    );
  });
});
