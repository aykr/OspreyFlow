// sol2 017 (the owner's usability round on trial 97's editor: font sizes, text spilling over, diagrams cropped, boxes overlapping).
// Packed assets, the editor's own service, at 1440 and 1024. Which test fails if it is broken (rule 12):
//   no two boxes overlap, a gap of 24 between columns and 8 between rows (v9.2's, hand-off 097; 12 before) CU1
//   no box outside the drawing; the drawing's right edge not cut on open ........... CU2
//   no text runs past its box (title, note, column rows) ............................ CU3
//   the font sizes: title 14 bold, notes and columns 12, nothing under 12, no underline CU4
//   the palette: names wrap and are never cut (owner: wrap, never cut), 200 px wide,
//   five items then "Show all n" ..................................................... CU5
//   the canvas no taller than its boxes need beyond one empty row .................... CU6
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { DATASET, PIPELINE_ID, editor, node, seedPreview, startEditorService, supplierOrders, ORDERS_GRAPH } from "../../support/pipelineEditorConduit.js";

const EDIT = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;
const PROFILE = {
  rows_sampled: 40,
  sample_is_whole_source: true,
  values_masked: false,
  columns: ["order_id", "a_rather_long_column_name_for_a_visit_reference", "quantity"].map((name) => ({ name, inferred_type: "text", null_count: 0, distinct_count: 40, recognised_patterns: [] })),
};
/** The big fixture with a source whose name is long, as trial 97's ("examples_wing_visits_log.csv"; "endpoint: Endpoint…"). */
const LONG = {
  ...ORDERS_GRAPH,
  nodes: ORDERS_GRAPH.nodes.map((n) => (n.id === "suppliers" ? node("suppliers", "source", "examples_wing_visits_log_with_a_very_long_name.csv", n.config) : n)),
};

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

async function open(page: Page, base: string, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${EDIT}`);
  await page.locator("figure.pipeline-canvas svg").waitFor();
}

const people = () => seedPreview(editor({ pipelines: [supplierOrders({ pipeline: LONG })] }), { profile: PROFILE });

for (const width of [1440, 1024]) {
  test.describe(`at ${width}`, () => {
    test(`CU1 (sol2 017; v9.2, hand-off 097): no two boxes overlap; 24 px between columns, 8 between rows`, async ({ page }) => {
      const s = await startEditorService(assets, people());
      try {
        await open(page, s.base, width);
        const rects = await page.evaluate(() =>
          [...document.querySelectorAll("figure.pipeline-canvas a[data-key] rect")].map((r) => ({
            key: (r.parentElement as Element).getAttribute("data-key") as string,
            x: Number(r.getAttribute("x")),
            y: Number(r.getAttribute("y")),
            w: Number(r.getAttribute("width")),
            h: Number(r.getAttribute("height")),
          })),
        );
        expect(rects.length).toBeGreaterThan(5);
        for (const [i, a] of rects.entries()) {
          for (const b of rects.slice(i + 1)) {
            const gapX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
            const gapY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
            expect(gapX >= 24 || gapY >= 8, `${a.key} and ${b.key}: gap ${gapX} across, ${gapY} down`).toBe(true);
          }
        }
      } finally {
        await s.stop();
      }
    });

    test(`CU2 (sol2 017): every box is inside the drawing with room to spare, and the drawing's right edge is not cut on open`, async ({ page }) => {
      const s = await startEditorService(assets, people());
      try {
        await open(page, s.base, width);
        const m = await page.evaluate(() => {
          const svg = document.querySelector("figure.pipeline-canvas svg") as SVGSVGElement;
          const box = svg.viewBox.baseVal;
          const out = [...svg.querySelectorAll("a[data-key] rect")]
            .map((r) => ({ key: (r.parentElement as Element).getAttribute("data-key") as string, l: Number(r.getAttribute("x")), t: Number(r.getAttribute("y")), r: Number(r.getAttribute("x")) + Number(r.getAttribute("width")), b: Number(r.getAttribute("y")) + Number(r.getAttribute("height")) }))
            .filter((r) => r.l < 4 || r.t < 4 || r.r > box.width - 4 || r.b > box.height - 4)
            .map((r) => r.key);
          return { out };
        });
        expect(m.out, "boxes touching or past the drawing's edge").toEqual([]);
      } finally {
        await s.stop();
      }
    });

    test(`CU3 (sol2 017): no text runs past its box: titles wrap to two lines then end in an ellipsis, columns stop short of the dot; the full name is in the box's accessible name`, async ({ page }) => {
      const s = await startEditorService(assets, people());
      try {
        await open(page, s.base, width);
        const over = await page.evaluate(() => {
          const bad: string[] = [];
          for (const box of document.querySelectorAll("figure.pipeline-canvas a[data-key]")) {
            const r = box.querySelector("rect") as SVGRectElement;
            const left = Number(r.getAttribute("x"));
            const right = left + Number(r.getAttribute("width"));
            const top = Number(r.getAttribute("y"));
            const bottom = top + Number(r.getAttribute("height"));
            for (const t of box.querySelectorAll("text")) {
              const b = (t as SVGTextElement).getBBox();
              const column = t.classList.contains("pipeline-canvas__column");
              const room = column ? 18 : 10;
              if (b.x + b.width > right - room + 0.5 || b.x < left || b.y < top || b.y + b.height > bottom + 0.5) bad.push(`${box.getAttribute("data-key")}: "${t.textContent}" ${Math.round(b.x + b.width - right)} past`);
            }
          }
          const titles = [...document.querySelectorAll("figure.pipeline-canvas a[data-key] > title")].map((t) => t.textContent ?? "");
          return { bad, longName: titles.some((t) => t.includes("examples_wing_visits_log_with_a_very_long_name.csv")) };
        });
        expect(over.bad, "text past its box").toEqual([]);
        expect(over.longName, "the whole name is in the box's accessible name").toBe(true);
        const lines = await page.locator("figure.pipeline-canvas a[data-key='step:suppliers'] text.pipeline-canvas__title tspan").evaluateAll((els) => els.map((e) => e.textContent ?? ""));
        expect(lines.length, `a long title wraps to two lines: ${lines.join(" / ")}`).toBe(2);
        expect(lines[1], "and ends in an ellipsis when more is left").toMatch(/…$/);
      } finally {
        await s.stop();
      }
    });

    test(`CU4 (sol2 017): box titles 14 px bold; notes and columns 12 px; no canvas text under 12; no underline`, async ({ page }) => {
      const s = await startEditorService(assets, people());
      try {
        await open(page, s.base, width);
        const sizes = await page.evaluate(() => {
          const one = (sel: string): { size: number[]; weight: string[]; deco: string[] } => {
            const all = [...document.querySelectorAll(sel)].map((e) => getComputedStyle(e));
            return { size: [...new Set(all.map((c) => parseFloat(c.fontSize)))], weight: [...new Set(all.map((c) => c.fontWeight))], deco: [...new Set(all.map((c) => c.textDecorationLine))] };
          };
          const every = [...document.querySelectorAll("figure.pipeline-canvas svg text")].map((e) => parseFloat(getComputedStyle(e).fontSize));
          return { title: one(".pipeline-canvas__title"), note: one(".pipeline-canvas__note"), column: one(".pipeline-canvas__column"), least: Math.min(...every) };
        });
        expect(sizes.title.size).toEqual([14]);
        expect(sizes.title.weight).toEqual(["700"]);
        expect(sizes.note.size).toEqual([12]);
        expect(sizes.column.size).toEqual([12]);
        expect(sizes.least).toBeGreaterThanOrEqual(12);
        for (const kind of [sizes.title, sizes.note, sizes.column]) expect(kind.deco).toEqual(["none"]);
      } finally {
        await s.stop();
      }
    });

    test(`CU5 (sol2 017): the palette: at least 200 px wide, names wrap and are never cut, 13 px items, five items a section then "Show all n"`, async ({ page }) => {
      const s = await startEditorService(assets, people());
      try {
        await open(page, s.base, width);
        const p = await page.evaluate(() => {
          const palette = document.querySelector(".pipeline-palette") as HTMLElement;
          const items = [...palette.querySelectorAll<HTMLElement>(".pipeline-palette__item")].filter((e) => e.offsetParent !== null);
          return {
            width: palette.getBoundingClientRect().width,
            sizes: [...new Set(items.map((e) => parseFloat(getComputedStyle(e).fontSize)))],
            // The owner's rule: wrap, never cut. A name may run to several lines, but its whole text is inside its box (nothing wider than the box
            // after wrapping) and it is not held on one line (`white-space: nowrap`), so a long name can never be cut.
            cut: items.filter((e) => e.scrollWidth > e.clientWidth + 2 || getComputedStyle(e).whiteSpace === "nowrap").map((e) => e.textContent),
            groups: [...palette.querySelectorAll<HTMLElement>(".pipeline-palette__group")].map((g) => ({
              visible: [...g.querySelectorAll<HTMLElement>(".pipeline-palette__item")].filter((e) => e.offsetParent !== null).length,
              all: g.querySelectorAll(".pipeline-palette__item").length,
              more: [...g.querySelectorAll<HTMLElement>("button")].some((b) => /^Show all \d+$/.test(b.textContent?.trim() ?? "")),
            })),
          };
        });
        expect(p.width).toBeGreaterThanOrEqual(200);
        expect(p.sizes).toEqual([13]);
        expect(p.cut, "names cut, or held on one line").toEqual([]);
        for (const g of p.groups) {
          expect(g.visible, "at most five items shown").toBeLessThanOrEqual(5);
          if (g.all > 5) expect(g.more, `"Show all ${g.all}" offered`).toBe(true);
        }
      } finally {
        await s.stop();
      }
    });

    test(`CU6 (sol2 017): the canvas is no taller than its boxes need beyond one empty row`, async ({ page }) => {
      const s = await startEditorService(assets, people());
      try {
        await open(page, s.base, width);
        const h = await page.evaluate(() => {
          const scroll = document.querySelector("figure.pipeline-canvas .pipeline-canvas__scroll") as HTMLElement;
          const svg = scroll.querySelector("svg") as SVGSVGElement;
          const scale = svg.getBoundingClientRect().height / svg.viewBox.baseVal.height;
          const bottom = Math.max(...[...svg.querySelectorAll("a[data-key] rect")].map((r) => Number(r.getAttribute("y")) + Number(r.getAttribute("height"))));
          const side = document.querySelector(".pipeline-workspace__side")?.getBoundingClientRect().height ?? 0;
          return { box: scroll.getBoundingClientRect().height, needs: Math.max(bottom * scale, side) };
        });
        expect(h.box, `the canvas (${h.box}px) for boxes that end at ${Math.round(h.needs)}px`).toBeLessThanOrEqual(h.needs + 24 + 60);
      } finally {
        await s.stop();
      }
    });
  });
}
