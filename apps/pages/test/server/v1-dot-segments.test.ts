/**
 * Pen-test finding S-05 (informational; 0.7.6, hand-off 025): `v1()` left a `.` or `..` segment as it was, because
 * `encodeURIComponent` does not encode a dot. The page's Conduit client resolves the path with `new URL(path, base)`, which drops a
 * `..` segment and the one before it, and reads `%2E` as a dot too (the URL standard's "double-dot path segment"), so an id of `..`
 * taken from an address could send the person's call to another route. `v1()` now writes a dot-only segment so that no URL parser
 * reads it as one: each dot as `%252E`, which the Conduit decodes once to the literal text `%2E`, an id nothing has.
 *
 * Which test fails if it is broken: a `..` or `.` segment, whatever its case or encoding, leaving the route it was built for -> VS1;
 * an ordinary segment encoded any differently from before -> VS2.
 */
import { describe, expect, it } from "vitest";

import { v1 } from "../../server/conduit.js";

/** The path as the Conduit client sends it (`conduit.ts`: `new URL(call.path, base)`). */
const sent = (path: string): string => new URL(path, "http://conduit.internal:8000/").pathname;

describe("v1() and dot segments (S-05)", () => {
  it("VS1: a segment of dots stays one segment of the route it was built for", () => {
    for (const dots of ["..", ".", "...", "%2E%2E", "%2e."]) {
      const path = v1("investigations", dots, "graph");
      const segments = sent(path).split("/");
      expect(segments.slice(0, 3), dots).toEqual(["", "v1", "investigations"]);
      expect(segments.at(-1), dots).toBe("graph");
      expect(segments, dots).toHaveLength(5);
    }
    expect(sent(v1("investigations", "..", "..", "admin", "people"))).toMatch(/^\/v1\/investigations\/[^/]+\/[^/]+\/admin\/people$/);
  });

  it("VS2: any other segment is encoded exactly as before", () => {
    expect(v1("investigations", "case 1/2", "a.b", "x..y")).toBe("/v1/investigations/case%201%2F2/a.b/x..y");
    expect(v1("me", "rights")).toBe("/v1/me/rights");
  });
});
