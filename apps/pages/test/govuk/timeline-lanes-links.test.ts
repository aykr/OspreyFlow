/**
 * izi 016: every mark on the Swimlanes is a link, and a link needs a name (axe "link-name"): the mark's SVG title is not read as the link's
 * text, so the link carries the event's title as its own label.
 *
 * Which test fails if it is broken (rule 12): a swimlane mark whose link has no label of its own -> TLK1.
 */
import { afterEach, describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";

import { closeAll, openPage } from "../kit/page.js";

afterEach(closeAll);

describe("the swimlanes' links (izi 016)", () => {
  it("TLK1: each mark's link has a name of its own, the title of the event it opens", async () => {
    const page = await openPage("/cases/timeline?case=c-quay", { recording: "timeline-days" });
    const doc = new JSDOM(page.html).window.document;
    const marks = Array.from(doc.querySelectorAll("a.timeline-lanes__link"));
    expect(marks.length, "the page draws swimlane marks").toBeGreaterThan(0);
    for (const a of marks) {
      expect((a.getAttribute("aria-label") ?? "").trim(), a.getAttribute("href") ?? "").not.toBe("");
      expect(a.getAttribute("aria-label")).toBe(a.querySelector("title")?.textContent);
    }
  });
});
