/**
 * Seat 5, tracker run 8 (UX10d on the review copy): "Communicated with" ran past the label column into the plot at 1440. A kind's name that
 * is wider than the column is drawn fitted to it (SVG `textLength`, glyphs and spacing), never over the bars; a short name is drawn as it is.
 * Which test fails (rule 12): no fit for a long name -> TLN1; a fit wider than the column, or one on a short name -> TLN1, TLN2; the template
 * not drawing the fit -> TLN3.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { LABEL_ROOM, laneNameFit } from "../../server/views/timelineWords.js";

const TEMPLATE = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "views", "timeline.njk"), "utf8");

describe("a kind's name stays inside the label column", () => {
  it("TLN1: a long name is fitted to the column's room", () => {
    for (const name of ["Communicated with", "Shared a cell with during the window", "Read by an automatic number plate camera"]) {
      expect(laneNameFit(name), name).toBe(LABEL_ROOM);
    }
  });
  it("TLN2: a short name is drawn as it is, and the room is inside the column", () => {
    for (const name of ["Met", "Held at", "Transacted", "Present at"]) expect(laneNameFit(name), name).toBeUndefined();
    expect(LABEL_ROOM).toBeGreaterThan(100);
    expect(LABEL_ROOM).toBeLessThan(150);
  });
  it("TLN3: the lanes' template draws the fit on the kind's name", () => {
    const at = TEMPLATE.indexOf('class="timeline-lanes__kind"');
    const tag = TEMPLATE.slice(at, TEMPLATE.indexOf(">", at));
    expect(tag).toMatch(/textLength="\{\{ lane\.fit \}\}"/);
    expect(tag).toMatch(/lengthAdjust="spacingAndGlyphs"/);
  });
});
