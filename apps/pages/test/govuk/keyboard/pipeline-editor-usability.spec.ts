// The Pipeline editor page below and around the canvas, measured in the theme's own stylesheet (dfl 021; trial 97, the owner's "font
// sizes, text spilling over, diagrams cropped, boxes overlapping"). The canvas itself is sol2's (017) and izi's, and is left out of
// every measure here: its figure and the palette.
//  - EU5: the type scale outside the canvas: headings 19 or 24 px, body 16 px, hints 16 px and muted, nothing below 14 px; the name's
//    bar nothing below 16 px.
//  - EU7: with a box open, the panel is at least 300 px wide at 1440 and 260 px at 1024, never taller than the window (it scrolls
//    inside itself past it), and Apply, Map its fields and Remove sit on one row.
//  - EU9: at 1440 and at 1024, with a box open and with none, nothing in the editor block, the strip under it or the forms spills past
//    its own box or the block's edge; the strip is not cut, and its boxes in a row are one height.
//  - EU11 (dfl 028; trial 99, sol2 017's CU5): at 1440 and 1024 the palette is at least 200 px wide and a source named as trial 97's
//    ("examples_wing_visits_log.csv") is not cut; the canvas gives way.
//  - EU10 (`CLAUDE.md` rule 15): each measure above is red against the real page with one thing changed, in the stylesheet a reader
//    would get it from: a heading shrunk, words cut by their box, a button pushed off the block, the panel let grow past the window.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { DATASET, ORDERS_GRAPH, PIPELINE_ID, SOURCES, editor, node, startEditorService, supplierOrders } from "../../support/pipelineEditorConduit.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { openForms } from "../pipelineCanvasWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
  await context.addInitScript(() => window.sessionStorage.clear());
});

const EDITOR = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert&from=menu`;
const CANVAS = "figure.pipeline-canvas, .pipeline-palette";

async function open(page: Page, width: number): Promise<{ stop: () => Promise<void> }> {
  const s = await startEditorService(assets, editor());
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${s.base}/session/sign-in`);
  await page.goto(`${s.base}${EDITOR}`);
  await expect(page.locator("section.pipeline-editor-block")).toBeVisible();
  return s;
}

/** The Organisation item's panel, opened by keyboard from the list of what the pipeline makes (in the folded forms). */
async function openItem(page: Page): Promise<void> {
  await openForms(page);
  await page.locator("ol.pipeline-editor__targets button[value='open:item:org']").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".pipeline-workspace__side aside.pipeline-drawer#drawer")).toBeVisible();
}

/** Every element outside the canvas with words of its own: its tag, classes, words, size in px, and whether its colour is the muted one. */
async function textSizes(page: Page): Promise<{ tag: string; cls: string; words: string; px: number; muted: boolean }[]> {
  return page.evaluate((canvas) => {
    const scopes = Array.from(document.querySelectorAll("section.pipeline-editor-block, .pipeline-flow, section.pipeline-editor, .pipeline-page__state, .pipeline-page__explain"));
    // Muted is any colour but the body's own text colour (GOV.UK's hint grey, the kind's grey).
    const ink = getComputedStyle(document.body).color;
    const found: { tag: string; cls: string; words: string; px: number; muted: boolean }[] = [];
    for (const scope of scopes)
      for (const el of [scope, ...Array.from(scope.querySelectorAll("*"))]) {
        if (el.closest(canvas) !== null) continue;
        const own = Array.from(el.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim() !== "").map((n) => (n.textContent ?? "").trim()).join(" ");
        if (own === "") continue;
        const box = (el as HTMLElement).getBoundingClientRect();
        if (box.width === 0 || box.height === 0 || el.closest("details:not([open]) > :not(summary)") !== null || el.closest(".govuk-visually-hidden") !== null) continue;
        const style = getComputedStyle(el);
        found.push({ tag: el.tagName.toLowerCase(), cls: (el as HTMLElement).className.toString(), words: own.slice(0, 40), px: parseFloat(style.fontSize), muted: style.color !== ink });
      }
    return found;
  }, CANVAS);
}

for (const width of [1440, 1024]) {
  test(`EU5 (${width}): outside the canvas, headings 19 or 24 px, body and hints 16 px, hints muted, nothing below 14 px; the bar 16 px or more`, async ({ page }) => {
    const s = await open(page, width);
    try {
      await openForms(page);
      const sizes = await textSizes(page);
      expect(sizes.length).toBeGreaterThan(20);
      expect(sizes.filter((t) => t.px < 14), "nothing below 14 px").toEqual([]);
      const headings = sizes.filter((t) => /^h[2-4]$/.test(t.tag) || /fieldset__legend--s|fieldset__legend--m/.test(t.cls));
      expect(headings.length).toBeGreaterThan(2);
      expect(headings.filter((t) => t.px !== 19 && t.px !== 24), "headings 19 or 24 px").toEqual([]);
      const body = sizes.filter((t) => (t.tag === "p" || t.tag === "li" || t.tag === "label") && !/hint|caption|govuk-error-summary|pipeline-step__/.test(t.cls));
      expect(body.length).toBeGreaterThan(4);
      expect(body.filter((t) => t.px !== 16), "body 16 px").toEqual([]);
      const hints = sizes.filter((t) => /\bgovuk-hint\b/.test(t.cls));
      expect(hints.length).toBeGreaterThan(1);
      expect(hints.filter((t) => t.px !== 16 || !t.muted), "hints 16 px and muted").toEqual([]);
      const bar = await page.locator(".pipeline-editor-block__bar").evaluate((b) =>
        Array.from(b.querySelectorAll("*")).filter((e) => Array.from(e.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim() !== "")).map((e) => parseFloat(getComputedStyle(e).fontSize)),
      );
      expect(bar.filter((px) => px < 16), "the name's bar 16 px or more").toEqual([]);
    } finally {
      await s.stop();
    }
  });
}

test("EU7 (1440 and 1024): with a box open the panel is wide enough, never taller than the window, and its buttons one row", async ({ page }) => {
  const s = await open(page, 1440);
  try {
    await openItem(page);
    const side = page.locator(".pipeline-editor-block .pipeline-workspace__side");
    const wide = await side.boundingBox();
    if (wide === null) throw new Error("the panel is not drawn");
    expect(wide.width, "at least 300 px at 1440").toBeGreaterThanOrEqual(300);
    expect(wide.height, "never taller than the window").toBeLessThanOrEqual(900);
    expect(await side.evaluate((e) => getComputedStyle(e).overflowY)).toBe("auto");
    const buttons = await page.locator("aside.pipeline-drawer .pipeline-drawer__buttons > button").evaluateAll((bs) => bs.map((b) => ({ words: (b.textContent ?? "").trim(), top: b.getBoundingClientRect().top, bottom: b.getBoundingClientRect().bottom })));
    expect(buttons.map((b) => b.words)).toEqual(["Apply step settings", "Map its fields", "Remove from the canvas"]);
    const lines = new Set(buttons.map((b) => Math.round((b.top + b.bottom) / 2 / 8)));
    expect(lines.size, "one row").toBe(1);
    // Remove is a red link-button, last.
    const remove = page.locator("aside.pipeline-drawer .pipeline-drawer__remove");
    expect(await remove.evaluate((b) => getComputedStyle(b).textDecorationLine)).toContain("underline");
    await page.setViewportSize({ width: 1024, height: 900 });
    const narrow = await side.boundingBox();
    if (narrow === null) throw new Error("the panel is not drawn at 1024");
    expect(narrow.width, "at least 260 px at 1024").toBeGreaterThanOrEqual(260);
    expect(narrow.height).toBeLessThanOrEqual(900);
  } finally {
    await s.stop();
  }
});

/**
 * Each thing outside the canvas a reader sees spilling, named: a control (button, field, select) whose box runs past the block's edge,
 * or words that run past their own element or the block's edge. Measured on what is drawn: a control's own box, and the words' own
 * extent (a range over the element's text), so a GOV.UK button's shadow outside its border, or a button group's negative margin, is
 * not counted as a spill, and words cut by their box are. Inside the panel, which scrolls on purpose, the panel's edge is the limit.
 */
async function spills(page: Page): Promise<string[]> {
  return page.evaluate((canvas) => {
    const out: string[] = [];
    const name = (el: Element): string => `${el.tagName.toLowerCase()}.${(el as HTMLElement).className.toString().split(" ").join(".")} "${(el.textContent ?? "").trim().slice(0, 30)}"`;
    for (const scope of Array.from(document.querySelectorAll("section.pipeline-editor-block, .pipeline-flow, section.pipeline-editor"))) {
      const edge = scope.getBoundingClientRect();
      for (const el of Array.from(scope.querySelectorAll("*"))) {
        if (el.closest(canvas) !== null || el.closest("svg") !== null) continue;
        const box = (el as HTMLElement).getBoundingClientRect();
        if (box.width === 0 || box.height === 0) continue;
        if (el.closest("details:not([open]) > :not(summary)") !== null || el.closest(".govuk-visually-hidden") !== null) continue;
        const scroller = el.closest(".pipeline-workspace__side");
        const limit = scroller !== null && scroller !== el ? scroller.getBoundingClientRect() : edge;
        if (["BUTTON", "INPUT", "SELECT", "TEXTAREA"].includes(el.tagName) && (box.right > limit.right + 1 || box.left < limit.left - 1)) out.push(`${name(el)} runs past the edge`);
        const words = Array.from(el.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim() !== "");
        if (words.length === 0) continue;
        const range = document.createRange();
        range.setStartBefore(words[0] as Node);
        range.setEndAfter(words[words.length - 1] as Node);
        const drawn = range.getBoundingClientRect();
        if (drawn.right > limit.right + 1 || drawn.left < limit.left - 1) out.push(`${name(el)}: its words run past the edge`);
        else if (getComputedStyle(el).display !== "inline" && (drawn.right > box.right + 1 || drawn.left < box.left - 1)) out.push(`${name(el)}: its words spill out of it`);
      }
    }
    return out;
  }, CANVAS);
}

for (const width of [1440, 1024]) {
  test(`EU9 (${width}): nothing outside the canvas spills or is cut, with a box open and with none; the strip's boxes in a row are one height`, async ({ page }) => {
    const s = await open(page, width);
    try {
      await openForms(page);
      expect(await spills(page), "with no box open").toEqual([]);
      // The strip under the editor wraps: not wider than its place, and the boxes of each row one height.
      const strip = await page.locator(".pipeline-flow--wraps").evaluate((f) => ({ scroll: f.scrollWidth, client: f.clientWidth }));
      expect(strip.scroll, "the strip is not cut").toBeLessThanOrEqual(strip.client + 1);
      const rows = await page.locator(".pipeline-flow--wraps a.pipeline-step").evaluateAll((as) => {
        const byTop = new Map<number, number[]>();
        for (const a of as) {
          const r = a.getBoundingClientRect();
          byTop.set(Math.round(r.top), [...(byTop.get(Math.round(r.top)) ?? []), Math.round(r.height)]);
        }
        return Array.from(byTop.values());
      });
      expect(rows.length).toBeGreaterThan(0);
      for (const heights of rows) expect(new Set(heights).size, "the boxes of a row are one height").toBe(1);
      await openItem(page);
      expect(await spills(page), "with a box open").toEqual([]);
    } finally {
      await s.stop();
    }
  });
}

/** The orders pipeline with its supplier source named as trial 97's. */
const TRIAL_NAME = "examples_wing_visits_log.csv";
const NAMED = {
  ...ORDERS_GRAPH,
  nodes: ORDERS_GRAPH.nodes.map((n) => (n.id === "suppliers" ? node("suppliers", "source", TRIAL_NAME, n.config) : n)),
};

for (const width of [1440, 1024]) {
  test(`EU11 (${width}): the palette is at least 200 px wide and a source's name is not cut`, async ({ page }) => {
    // dfl 028: the dataset's own source named as trial 97's, as the palette lists it.
    const sources = SOURCES.map((x) => (x.id === "src-suppliers" ? { ...x, name: TRIAL_NAME, location: TRIAL_NAME } : x));
    const s = await startEditorService(assets, editor({ pipelines: [supplierOrders({ pipeline: NAMED })], sources }));
    try {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${s.base}/session/sign-in`);
      await page.goto(`${s.base}${EDITOR}`);
      await page.locator("figure.pipeline-canvas svg").waitFor();
      const p = await page.evaluate((name) => {
        const palette = document.querySelector(".pipeline-palette") as HTMLElement;
        const items = Array.from(palette.querySelectorAll<HTMLElement>(".pipeline-palette__item")).filter((e) => e.offsetParent !== null);
        return {
          width: palette.getBoundingClientRect().width,
          named: items.filter((e) => (e.textContent ?? "").includes(name)).length,
          // Against the border box: a button's own 1 px border is in its scroll width but not its client width.
          cut: items.filter((e) => e.scrollWidth > e.offsetWidth).map((e) => e.textContent?.trim()),
        };
      }, TRIAL_NAME);
      expect(p.width).toBeGreaterThanOrEqual(200);
      expect(p.named).toBeGreaterThan(0);
      expect(p.cut).toEqual([]);
    } finally {
      await s.stop();
    }
  });
}

test("EU10: each measure is red against the real page with one thing changed", async ({ page }) => {
  // The page's own policy allows no injected stylesheet (style-src 'self' with a nonce), so each change is made through the CSSOM on
  // the element itself, as a stylesheet rule would set it, and undone after.
  const set = (selector: string, styles: Record<string, string>): Promise<void> =>
    page.locator(selector).first().evaluate((el, st) => {
      for (const [k, v] of Object.entries(st)) (el as HTMLElement).style.setProperty(k, v, "important");
    }, styles);
  const unset = (selector: string): Promise<void> => page.locator(selector).first().evaluate((el) => (el as HTMLElement).removeAttribute("style"));
  const s = await open(page, 1440);
  try {
    await openForms(page);
    expect(await spills(page)).toEqual([]);
    // A heading shrunk below 14 px is seen by the type scale.
    await set("#editor h3", { "font-size": "13px" });
    const sizes = await textSizes(page);
    expect(sizes.filter((t) => t.px < 14).map((t) => t.words)).toContain("Test and deploy");
    await unset("#editor h3");
    // Words cut by their own box are seen, and so is a button pushed past the block's edge.
    await set(".pipeline-editor-block__unsaved", { display: "block", width: "2rem" });
    expect((await spills(page)).join("\n")).toMatch(/p\.pipeline-editor-block__unsaved "No changes yet\.": its words (spill out of it|run past the edge)/);
    await unset(".pipeline-editor-block__unsaved");
    await set(".pipeline-editor-block__finish .govuk-button", { position: "relative", left: "2000px" });
    expect((await spills(page)).join("\n")).toContain('button.govuk-button "Finish and return to the datas" runs past the edge');
    await unset(".pipeline-editor-block__finish .govuk-button");
    expect(await spills(page)).toEqual([]);
    // The panel let grow past the window is seen by EU7's measure.
    await openItem(page);
    const side = ".pipeline-editor-block .pipeline-workspace__side";
    await set(side, { "max-height": "none" });
    await page.locator(side).evaluate((el) => {
      const filler = document.createElement("div");
      filler.style.setProperty("height", "1200px");
      el.appendChild(filler);
    });
    const grown = await page.locator(side).boundingBox();
    expect(grown?.height ?? 0, "the panel grown past the window").toBeGreaterThan(900);
  } finally {
    await s.stop();
  }
});
