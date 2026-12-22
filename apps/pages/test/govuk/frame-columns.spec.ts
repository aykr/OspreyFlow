// Adviser hand-off 054 (D-215): one consistency pass over the shared frame, measured as the browser draws it at 1024 and 1440, one page of
// each type in GR1a's keyboard world (`casesServer.ts`), against the frozen v9 prototype measured at the same widths:
//   - the column (`server/frameColumn.ts`): narrow 840, standard 1040, wide 1260, centred, the frame's 30px gutters below that; the
//     canvases and the menu pages the window less the gutters. The h1 starts at the column's left and, as v9, runs its width, and so does
//     an intro under it (no two-thirds hold);
//   - the context row: one height, inside a case and outside; the Search box at one y on every page, on the row's first line with the
//     right group (Search, and Ask AI where the row draws it); the box's placeholder whole, not clipped;
//   - the heading block: from the context row (or, inside a case, the case's tab band) to the first of back link, caption and h1, v9's one
//     24px on every page of these types;
//   - the caption over the h1 inside a case: v9's set (Case settings, Case history, Dossiers: the case's name), none on the others.
//
// Which test fails if it is broken (rule 12):
//  - a page drawn in another type's column, off centre, or wider than the window less its gutters at 1024        -> FCP1
//  - an h1 or an intro held narrower than the column (the two-thirds measure back)                                -> FCP1, FCP1b
//  - the row taller inside a case than outside, the Search at another y, or the right group off line one         -> FCP2
//  - the Search box's placeholder clipped                                                                         -> FCP2
//  - the heading block's top not 24px under the row or the tab band, on any page of these types                  -> FCP3
//  - a caption missing from v9's set, of another look, or drawn on a case page outside it                         -> FCP4
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { openCases, withCases } from "./casesServer.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

type Column = "narrow" | "standard" | "wide" | "full";
const WIDTH: Record<Exclude<Column, "full">, number> = { narrow: 840, standard: 1040, wide: 1260 };
const GUTTER = 30;

/** One page of each type the keyboard world serves, and two more where the hand-off names them (Admin, Help, Needs you, Account). */
const PAGES: readonly [string, Column, { inCase: boolean; h1?: boolean }][] = [
  ["/cases", "standard", { inCase: false }],
  ["/account", "standard", { inCase: false }],
  ["/help", "standard", { inCase: false }],
  ["/needs-you", "standard", { inCase: false }],
  ["/admin", "standard", { inCase: false }],
  ["/cases?case=k-harbour", "standard", { inCase: true }],
  ["/cases/history?case=k-harbour", "standard", { inCase: true }],
  ["/cases/search?case=k-harbour&q=harbour", "wide", { inCase: false }],
  ["/cases/dossiers?case=k-harbour", "wide", { inCase: true }],
  ["/cases/paths?case=k-harbour", "wide", { inCase: true }],
  ["/cases/graph?case=k-harbour", "full", { inCase: true, h1: false }],
  ["/rules?case=k-harbour", "full", { inCase: false, h1: false }],
];

/** Where the page's column, its h1, the intro under it, the row and its parts stand, as drawn. */
const measure = (page: Page) =>
  page.evaluate(() => {
    const r = (el: Element | null | undefined) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { left: Math.round(b.left), right: Math.round(b.right), width: Math.round(b.width), top: Math.round(b.top + scrollY), bottom: Math.round(b.bottom + scrollY), middle: Math.round((b.top + b.bottom) / 2 + scrollY) };
    };
    const main = document.querySelector("main");
    const column = main?.querySelector(":scope > .app-case-body") ?? main?.parentElement ?? null;
    const h1 = main?.querySelector(".app-case-body h1, :scope > h1, :scope h1:not(.app-case-header__name)") ?? null;
    const intro = h1?.nextElementSibling?.tagName === "P" ? h1.nextElementSibling : null;
    // The heading block's first item: the back link, the caption or the h1, whichever the page draws first.
    const block = main?.querySelector(":scope > .govuk-back-link, :scope > .app-case-body > .govuk-back-link, .app-case-caption, h1:not(.app-case-header__name)") ?? null;
    const input = document.querySelector(".app-context-bar input[name=q]") as HTMLInputElement | null;
    let clipped: boolean | null = null;
    if (input) {
      const before = input.value;
      input.value = input.placeholder;
      clipped = input.scrollWidth > input.clientWidth;
      input.value = before;
    }
    // Ask AI, a link or the button a script makes of it, wherever the row draws it (inside a case today; hand-off 053 adds it elsewhere).
    const ask = Array.from(document.querySelectorAll(".app-context-bar__end a, .app-context-bar__end button")).find((el) => /Ask AI/.test(el.textContent ?? ""));
    return {
      window: document.documentElement.clientWidth,
      column: r(column),
      columnClass: column?.className ?? "",
      h1: r(h1),
      h1Text: h1?.textContent?.trim() ?? null,
      intro: r(intro),
      block: r(block),
      above: r(document.querySelector(".app-case-band") ?? document.querySelector(".app-context-bar")),
      row: r(document.querySelector(".app-context-bar")),
      start: r(document.querySelector(".app-context-bar__start")),
      end: r(document.querySelector(".app-context-bar__end")),
      input: r(input),
      ask: r(ask),
      clipped,
      caption: (() => {
        const prev = h1?.previousElementSibling;
        return prev && prev.matches(".app-case-caption") ? { text: (prev.textContent ?? "").trim(), size: getComputedStyle(prev).fontSize } : null;
      })(),
      captions: document.querySelectorAll("main .app-case-caption").length,
    };
  });

test("FCP1: at 1024 and 1440, one page of each type stands in its column (narrow 840, standard 1040, wide 1260, centred; full the window less the gutters), its h1 and intro the column's width", async ({ page }) => {
  await withCases(assets, async (base) => {
    for (const width of [1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [path, type, { h1 = true }] of PAGES) {
        await openCases(page, base, path);
        const m = await measure(page);
        const at = `${width} ${path}`;
        expect(m.columnClass, `${at}: the column's class`).toContain(`app-col--${type}`);
        const want = type === "full" ? m.window - 2 * GUTTER : Math.min(WIDTH[type], m.window - 2 * GUTTER);
        const left = type === "full" ? GUTTER : Math.round((m.window - want) / 2);
        expect(m.column?.width, `${at}: the column's width`).toBe(want);
        expect(Math.abs((m.column?.left ?? -1) - left), `${at}: the column's left ${m.column?.left}, not ${left}`).toBeLessThanOrEqual(1);
        if (!h1) continue;
        expect(m.h1, `${at}: an h1`).not.toBeNull();
        expect(Math.abs((m.h1?.left ?? -1) - left), `${at}: the h1's left ${m.h1?.left}, not ${left}`).toBeLessThanOrEqual(1);
        expect(m.h1?.width, `${at}: the h1 held narrower than the column`).toBe(want);
        if (m.intro) expect(m.intro.width, `${at}: the intro held narrower than the column`).toBe(want);
      }
    }
  }, "everywhere");
});

// New case for a reader who may make cases (the creator): for one who may not, the page is a refusal (403), drawn in the 404 page's own
// standard column so it stays the same page for every reader (`frameColumn.ts`).
test("FCP1b: at 1024 and 1440, New case stands in the narrow 840px column, centred, its h1 at the column's left and the column's width", async ({ page }) => {
  await withCases(assets, async (base) => {
    for (const width of [1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await openCases(page, base, "/cases?new=1");
      const m = await measure(page);
      const left = Math.round((width - WIDTH.narrow) / 2);
      expect(m.columnClass, `${width}: the column's class`).toContain("app-col--narrow");
      expect([m.column?.left, m.column?.width], `${width}: the column`).toEqual([left, WIDTH.narrow]);
      expect([m.h1?.left, m.h1?.width], `${width}: the h1`).toEqual([left, WIDTH.narrow]);
      // v9's New case starts with its "New case · Start a sketch" line over the h1: the page's first item, 24px under the row.
      const first = await page.evaluate(() => Math.round((Array.from(document.querySelectorAll("main > *")).find((el) => (el as HTMLElement).offsetHeight > 0) as HTMLElement).getBoundingClientRect().top + scrollY));
      expect(first - (m.above?.bottom ?? 0), `${width}: the page's first item's top`).toBe(24);
    }
  }, "creator");
});

test("FCP2: at 1024 and 1440, the row is one height inside a case and out, its Search at one y and on line one with the right group, the placeholder whole", async ({ page }) => {
  await withCases(assets, async (base) => {
    for (const width of [1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const heights = new Set<number>();
      const ys = new Set<number>();
      for (const [path] of PAGES) {
        await openCases(page, base, path);
        const m = await measure(page);
        const at = `${width} ${path}`;
        expect(m.row && m.input, `${at}: the row and its Search`).toBeTruthy();
        heights.add((m.row?.bottom ?? 0) - (m.row?.top ?? 0));
        ys.add(m.input?.top ?? -1);
        expect(m.clipped, `${at}: the Search box's placeholder is clipped`).toBe(false);
        expect(Math.abs((m.end?.middle ?? 0) - (m.start?.middle ?? 99)), `${at}: the right group off the row's first line`).toBeLessThanOrEqual(2);
        if (m.ask) expect(Math.abs(m.ask.middle - (m.input?.middle ?? 0)), `${at}: Ask AI and the Search on different lines`).toBeLessThanOrEqual(2);
      }
      expect([...heights].filter((h) => h > 0), `${width}: the row's heights`).toHaveLength(1);
      expect([...ys], `${width}: the Search box's tops`).toHaveLength(1);
    }
  }, "everywhere");
});

test("FCP3: at 1024 and 1440, the heading block (back link, caption, h1) starts v9's 24px under the row, or inside a case under the tab band", async ({ page }) => {
  await withCases(assets, async (base) => {
    for (const width of [1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [path, , { h1 = true }] of PAGES) {
        if (!h1) continue;
        await openCases(page, base, path);
        const m = await measure(page);
        expect((m.block?.top ?? 0) - (m.above?.bottom ?? 0), `${width} ${path}: from the ${m.above ? "row or band" : "?"} to the heading block (${m.h1Text})`).toBe(24);
      }
    }
  }, "everywhere");
});

test("FCP4: inside a case, v9's caption set: the case's name over the h1 on Case settings, Case history and Dossiers, the same caption; none on Find paths or Find connections", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCases(assets, async (base) => {
    const sizes = new Set<string>();
    for (const path of ["/cases?case=k-harbour", "/cases/history?case=k-harbour", "/cases/dossiers?case=k-harbour"]) {
      await openCases(page, base, path);
      const m = await measure(page);
      expect(m.caption?.text, `${path}: the caption over the h1`).toMatch(/^Harbour watch\b/);
      sizes.add(m.caption?.size ?? "");
    }
    expect([...sizes], "one caption look").toHaveLength(1);
    for (const path of ["/cases/paths?case=k-harbour", "/cases/connections?case=k-harbour"]) {
      await openCases(page, base, path);
      expect((await measure(page)).captions, `${path}: a caption v9 does not draw`).toBe(0);
    }
  }, "everywhere");
});
