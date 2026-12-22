// Seat 2's 065 item 1 (p09; ADR-161): How this works (`/how-this-works`) drawn with v9's numbers, measured from the frozen prototype's
// `howitworks.html` ("How access, cases and data work", the three explainers) at 1440 and 1024 with the GOV.UK pack's stylesheet:
//   * the page's heading in v9's words, 20px over v9's lede, at GOV.UK's lead size (v9's 22px is off the frame's C4 scale); the contents a
//     numbered list indented 40px;
//   * each chapter under a 6px black rule, 48px under what is above it and 8px over its caption, the caption ("Administration guide ·
//     its opening") in GOV.UK's secondary text colour, then the chapter's title at 36px;
//   * "Three things decide what a person sees" as three joined boxes on one row, each with a 2px black edge and its number in a black disc;
//   * each section heading at 27px, 32px over it and 14px under it; a table's caption kept for a screen reader, not drawn (v9 draws none).
// The words stay the build's (they mirror the shipped guides' first chapters: FE13); where they differ from v9's is listed in the report.
//
// Which test fails if it is broken (rule 12): the heading's words, the lede's size or the contents' kind -> HW1; a chapter without its rule,
// gaps, caption or title size -> HW2; the three things as a bullet list, or the boxes on more than one row or without their edge or
// number -> HW3; a section heading at another size or gap, or a table's caption drawn -> HW4.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { openCases, withCases } from "./casesServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

async function withPage(page: Page, width: number, run: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await withCases(assets, async (base) => {
    await openCases(page, base, "/how-this-works");
    await run();
  });
}

for (const width of [1440, 1024]) {
  test(`HW1: v9's heading, 20px over the lede at the lead size, and a numbered contents indented 40px, at ${width}`, async ({ page }) => {
    await withPage(page, width, async () => {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("How access, cases and data work");
      const m = await page.evaluate(() => {
        const h1 = document.querySelector("main h1")!;
        const lede = document.querySelector("main h1 + p")!;
        const contents = document.querySelector("main .hiw-contents")!;
        return { foot: getComputedStyle(h1).marginBottom, lede: getComputedStyle(lede).fontSize, kind: contents.tagName, indent: getComputedStyle(contents).paddingLeft };
      });
      expect(m).toEqual({ foot: "20px", lede: "24px", kind: "OL", indent: "40px" });
    });
  });

  test(`HW2: each chapter sits under a 6px black rule with v9's gaps, its caption grey and its title 36px, at ${width}`, async ({ page }) => {
    await withPage(page, width, async () => {
      const chapters = await page.evaluate(() =>
        Array.from(document.querySelectorAll("main section[id]")).map((s) => {
          const st = getComputedStyle(s);
          const cap = s.querySelector(":scope > .hiw-caption");
          const h2 = s.querySelector(":scope > h2")!;
          return {
            rule: st.borderTop,
            above: st.marginTop,
            pad: st.paddingTop,
            caption: cap === null ? null : { colour: getComputedStyle(cap).color, size: getComputedStyle(cap).fontSize, first: s.firstElementChild === cap },
            title: getComputedStyle(h2).fontSize,
          };
        }),
      );
      expect(chapters).toHaveLength(3);
      for (const c of chapters) expect(c).toEqual({ rule: "6px solid rgb(11, 12, 12)", above: "48px", pad: "8px", caption: { colour: "rgb(80, 90, 95)", size: "19px", first: true }, title: "36px" });
      await expect(page.locator("#access > .hiw-caption")).toHaveText("Administration guide · its opening");
      await expect(page.locator("#data > .hiw-caption")).toHaveText("Data engineer guide · section 1");
      await expect(page.locator("#analyst > .hiw-caption")).toHaveText("Analyst guide · section 1");
    });
  });

  test(`HW3: the three things are three joined, numbered boxes on one row, at ${width}`, async ({ page }) => {
    await withPage(page, width, async () => {
      const boxes = await page.evaluate(() =>
        Array.from(document.querySelectorAll("#access .hiw-gates > li")).map((li) => {
          const s = getComputedStyle(li);
          const r = li.getBoundingClientRect();
          const n = li.querySelector(".hiw-gates__number")!;
          return { top: Math.round(r.top), edge: s.borderTop, left: s.borderLeft, number: (n.textContent ?? "").trim(), disc: getComputedStyle(n).backgroundColor, title: (li.querySelector("h4")?.textContent ?? "").replace(/\s+/g, " ").trim() };
        }),
      );
      expect(boxes.map((b) => b.title)).toEqual(["1 Your units", "2 Your role", "3 Your clearance and codes"]);
      expect(new Set(boxes.map((b) => b.top)).size).toBe(1);
      for (const [i, b] of boxes.entries()) expect({ edge: b.edge, left: b.left, number: b.number, disc: b.disc }).toEqual({ edge: "2px solid rgb(11, 12, 12)", left: "2px solid rgb(11, 12, 12)", number: String(i + 1), disc: "rgb(11, 12, 12)" });
    });
  });

  test(`HW4: section headings are 27px with v9's gaps, and no table's caption is drawn, at ${width}`, async ({ page }) => {
    await withPage(page, width, async () => {
      const m = await page.evaluate(() => ({
        heads: Array.from(document.querySelectorAll("main section[id] h3")).map((h) => {
          const s = getComputedStyle(h);
          return `${s.fontSize} ${s.marginTop} ${s.marginBottom}`;
        }),
        captions: Array.from(document.querySelectorAll("main section[id] caption")).map((c) => Math.round(c.getBoundingClientRect().height)),
      }));
      expect(m.heads.length).toBeGreaterThan(6);
      expect(new Set(m.heads)).toEqual(new Set(["27px 32px 14px"]));
      expect(m.captions.length).toBeGreaterThan(0);
      for (const h of m.captions) expect(h).toBeLessThanOrEqual(1);
    });
  });
}
