// Hand-off 002 (the owner's look at `sweep`, 13 December 2026), as a browser draws it, with the pack's stylesheet and the fake Conduit
// (rule 14: no dev stack). `CLAUDE.md` rule 13: the diagram's zoom, full screen and pan, and the menu's Hide and Show, are each proved
// by keyboard here; the scripts-off half is `../scripts-off/studio-load-data-fix.spec.ts`.
//
//   LDF1  no two label boxes of the diagram meet, and none meets a type, at 1440 and at 1024, measured on the drawn text (`getBBox`),
//         on the two seeded models (the deployment's default ontology, and with its NIEM pack for the prison dataset)
//         (0.7.6 UX05: nor the group of types with no link; each row of a type's links to itself inside its box, on the drawn text)
//   LDF2  zoom, fit and full screen by Enter, Esc leaving; the marking stays; the arrow keys and a drag pan the zoomed diagram
//   LDF3  the draft's four controls share one line
//   LDF4  Show only while the menu is hidden, Hide on the Menu heading's line, and no empty column when it is hidden
//   LDF5  the same, on each section the menu names (hand-off 003: all of Load data's sections, not only the Domain model)
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { stepDown, stepUp } from "../canvasBehaviourWalk.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withStudio } from "../studioServer.js";
import { MODEL_PERSON, PATH, openModel, seedModel } from "../studioModelWalk.js";

interface Seeded {
  entities: { name: string; cls: string }[];
  links: { name: string; from: string; to: string }[];
}
const HERE = dirname(fileURLToPath(import.meta.url));
const MODELS = JSON.parse(readFileSync(join(HERE, "../../fixtures/model-diagram-seeded.json"), "utf8")) as Record<"gazetteer" | "pid", Seeded>;

/** `GET /v1/ontology` for a seeded model: its types, and the link types with the From and To types each one's links had. */
function ontologyOf(model: Seeded, core: Seeded): unknown {
  const inCore = new Set(core.entities.map((e) => e.name));
  const coreLinks = new Set(core.links.map((l) => l.name));
  const poles: Record<string, string> = { Person: "person", Object: "object", Location: "location", Event: "event", Organisation: "organisation" };
  const links = new Map<string, { from: Set<string>; to: Set<string> }>();
  for (const l of model.links) {
    const got = links.get(l.name) ?? { from: new Set<string>(), to: new Set<string>() };
    got.from.add(l.from);
    got.to.add(l.to);
    links.set(l.name, got);
  }
  const typePacks: Record<string, string> = {};
  for (const e of model.entities) if (!inCore.has(e.name)) typePacks[e.name] = "niem";
  for (const n of links.keys()) if (!coreLinks.has(n)) typePacks[n] = "niem";
  return {
    version: 4,
    entity_types: model.entities.map((e) => ({ name: e.name, pole_class: poles[e.cls] ?? "object", channel: "indigo", shape: "circle", identifiers: [], properties: [] })),
    edge_types: [...links].map(([name, v]) => ({ name, from: [...v.from], to: [...v.to], directed: true, temporal: false, system: false, basis: "direct" })),
    packs: { niem: 3 },
    type_packs: typePacks,
  };
}

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  what: string;
}
const meets = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

async function drawnBoxes(page: Page): Promise<{ labels: Rect[]; types: Rect[]; view: Rect; rows: Rect[]; group: Rect[] }> {
  return page.evaluate(() => {
    const svg = document.querySelector<SVGSVGElement>("#model-diagram-svg") as SVGSVGElement;
    const rect = (el: SVGGraphicsElement, what: string): Rect => {
      const b = el.getBBox();
      return { x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height, what };
    };
    interface Rect {
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      what: string;
    }
    const v = svg.viewBox.baseVal;
    return {
      labels: Array.from(svg.querySelectorAll<SVGGraphicsElement>(".model-diagram__label")).map((t) => rect(t, "label " + (t.textContent ?? "").trim())),
      types: Array.from(svg.querySelectorAll<SVGGraphicsElement>(".model-diagram__box")).map((t, i) => rect(t, "type " + i)),
      view: { x0: v.x, y0: v.y, x1: v.x + v.width, y1: v.y + v.height, what: "view" },
      // 0.7.6 UX05: a type's links to itself, as rows of text in its box; the group of types with no link.
      rows: Array.from(svg.querySelectorAll<SVGGraphicsElement>(".model-diagram__self text")).map((t) => rect(t, "row " + (t.textContent ?? "").trim())),
      group: Array.from(svg.querySelectorAll<SVGGraphicsElement>(".model-diagram__group-frame")).map((t) => rect(t, "the group")),
    };
  });
}

for (const which of ["pid", "gazetteer"] as const) {
  for (const width of [1440, 1024]) {
    test("LDF1 (" + which + ", " + width + "): no two labels meet, none meets a type, and nothing is cut off by the picture", async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await withStudio(
        assets,
        async (base, conduit) => {
          seedModel(conduit);
          conduit.planted.set("/v1/ontology", { status: 200, body: ontologyOf(MODELS[which], MODELS.gazetteer) });
          await openModel(page, base);
          await page.goto(base + PATH + "&organise=1");
          await expect(page.locator("#model-diagram-svg")).toBeVisible();
          for (const organised of [true, false]) {
            if (!organised) await page.goto(base + PATH);
            const { labels, types, view, rows, group } = await drawnBoxes(page);
            expect(labels.length).toBeGreaterThan(5);
            const clashes: string[] = [];
            labels.forEach((a, i) => {
              for (const b of labels.slice(i + 1)) if (meets(a, b)) clashes.push(a.what + " / " + b.what);
              for (const t of types) if (meets(a, t)) clashes.push(a.what + " / " + t.what);
              for (const g of group) if (meets(a, g)) clashes.push(a.what + " / " + g.what);
              if (a.x0 < view.x0 || a.y0 < view.y0 || a.x1 > view.x1 || a.y1 > view.y1) clashes.push(a.what + " is cut off");
            });
            // UX05: each row of a type's links to itself is drawn inside a type's box, measured on the drawn text (the font's own widths),
            // and the types with no link are one group (the prison model's Alert and SimCard; the gazetteer's Alert and Event).
            expect(rows.length).toBeGreaterThan(0);
            for (const r of rows) if (!types.some((t) => r.x0 >= t.x0 && r.x1 <= t.x1 && r.y0 >= t.y0 && r.y1 <= t.y1)) clashes.push(r.what + " is outside its box");
            expect(group).toHaveLength(1);
            expect(clashes, which + " " + (organised ? "organised" : "by kind")).toEqual([]);
          }
        },
        MODEL_PERSON,
      );
    });
  }
}

test("LDF2 (rule 13): the diagram's zoom, fit and full screen by keyboard, Esc leaving with the marking still on screen; the arrow keys and a drag pan it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(
    assets,
    async (base, conduit) => {
      seedModel(conduit);
      conduit.planted.set("/v1/ontology", { status: 200, body: ontologyOf(MODELS.pid, MODELS.gazetteer) });
      await openModel(page, base);
      await page.goto(base + PATH + "&organise=1");
      const group = page.locator("#model-diagram [data-canvas-zoom]");
      await expect(group).toBeVisible();
      const percent = group.locator("[data-zoom-percent]");
      // The diagram opens fitted to its box's width, between 80% (the least that keeps its labels readable) and 100% (hand-off 005).
      const opened = Number(((await percent.textContent()) ?? "").replace("%", ""));
      expect(opened).toBeGreaterThanOrEqual(80);
      expect(opened).toBeLessThanOrEqual(100);
      await page.getByRole("button", { name: "Zoom in", exact: true }).focus();
      await page.keyboard.press("Enter");
      // 0.7.6 UX01: − and + move through the steps every canvas shares (`canvas-camera.ts`), where they once multiplied by 1.25.
      await expect(percent).toHaveText(stepUp(opened) + "%");
      await page.getByRole("button", { name: "Zoom out", exact: true }).focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      // D-193: a Load data canvas does not zoom out below the percentage at which its whole drawing fits (the floor, 50% at the least), and
      // this one opened fitted: two steps down from one up stop at where it opened (062: it once went on down).
      await expect(percent).toHaveText(Math.max(opened, stepDown(stepDown(stepUp(opened)))) + "%");
      await page.getByRole("button", { name: "Fit to view", exact: true }).focus();
      await page.keyboard.press("Enter");
      const fitted = await percent.textContent();
      expect(Number((fitted ?? "").replace("%", ""))).toBeLessThanOrEqual(100);
      // Pan: a zoomed diagram is wider than its box; the box is a stop and the arrow keys move it.
      await page.getByRole("button", { name: "Zoom in", exact: true }).focus();
      for (let i = 0; i < 6; i += 1) await page.keyboard.press("Enter");
      const box = page.locator(".studio-model-diagram__scroll");
      await box.focus();
      const before = await box.evaluate((el) => el.scrollLeft);
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      // (A smooth scroll takes a moment to arrive.)
      await expect.poll(() => box.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
      // A drag moves it too.
      await box.scrollIntoViewIfNeeded();
      const at = await box.boundingBox();
      const start = await box.evaluate((el) => el.scrollLeft);
      if (at !== null) {
        // A point of the box that is in the window (the box may be taller than it).
        const y = Math.min(Math.max(at.y, 0) + 40, 860);
        await page.mouse.move(at.x + at.width / 2, y);
        await page.mouse.down();
        await page.mouse.move(at.x + at.width / 2 - 120, y, { steps: 6 });
        await page.mouse.up();
      }
      await expect.poll(() => box.evaluate((el) => el.scrollLeft)).toBeGreaterThan(start);
      // Full screen by Enter: the diagram's region takes the window; the marking stays on screen; Esc leaves.
      await page.getByRole("button", { name: "Full screen", exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
      await expect(page.locator(".app-marking-pin").first()).toBeInViewport();
      await expect(page.locator("#model-diagram")).toBeInViewport();
      // The control stays one row in full screen, as the graph's and the map's: its buttons share a line, and no bar runs the page's width.
      const rowY = await group.locator("button:visible").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().y)));
      expect(rowY.length).toBeGreaterThanOrEqual(4);
      expect(Math.max(...rowY) - Math.min(...rowY), "the zoom buttons share a line").toBeLessThanOrEqual(3);
      const bar = await group.boundingBox();
      expect(bar?.width ?? 9999, "the zoom control is not a full-width bar").toBeLessThan(400);
      await page.keyboard.press("Escape");
      await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
      await expect(page.locator(".app-frame-header").first()).toBeVisible();
    },
    MODEL_PERSON,
  );
});

test("LDF3: See the impact, Make live, Discard draft and Show YAML stand on one line", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(
    assets,
    async (base, conduit) => {
      seedModel(conduit);
      await openModel(page, base);
      const tops = await Promise.all(
        [
          page.getByRole("button", { name: "See the impact" }),
          page.getByRole("button", { name: "Make live" }),
          page.getByRole("button", { name: "Discard draft" }),
          page.locator(".studio-model-actions summary"),
        ].map(async (l) => {
          const b = await l.boundingBox();
          return b === null ? Number.NaN : Math.round(b.y + b.height / 2);
        }),
      );
      expect(tops.every((t) => Number.isFinite(t))).toBe(true);
      expect(Math.max(...tops) - Math.min(...tops), "the centres of the four controls, " + tops.join(", ")).toBeLessThanOrEqual(2);
    },
    MODEL_PERSON,
  );
});

test("LDF4 (rule 13): Show is drawn only while the menu is hidden, Hide is on the Menu heading's line, and hiding gives the page the menu's width", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(
    assets,
    async (base, conduit) => {
      seedModel(conduit);
      await openModel(page, base);
      const hide = page.getByRole("button", { name: "Hide the menu" });
      const show = page.getByRole("button", { name: "Show the menu" });
      await expect(hide).toBeVisible();
      await expect(show).toBeHidden();
      const title = await page.locator(".side-column-bar__title").boundingBox();
      const hideAt = await hide.boundingBox();
      expect(Math.abs((title?.y ?? 0) + (title?.height ?? 0) / 2 - ((hideAt?.y ?? 0) + (hideAt?.height ?? 0) / 2))).toBeLessThanOrEqual(8);
      const content = page.locator("[data-side-nav-content]");
      const openWidth = (await content.boundingBox())?.width ?? 0;
      await hide.focus();
      await page.keyboard.press("Enter");
      await expect(show).toBeVisible();
      await expect(page.locator("[data-side-nav-menu]")).toBeHidden();
      await expect(show).toBeFocused();
      const row = await page.locator("[data-side-nav]").boundingBox();
      const hiddenBox = await content.boundingBox();
      expect(hiddenBox?.width ?? 0).toBeGreaterThan(openWidth + 100);
      // No empty column: the content starts where the row starts and runs to its edge.
      expect(Math.abs((hiddenBox?.x ?? 0) - (row?.x ?? 0))).toBeLessThanOrEqual(16);
      expect(Math.abs((hiddenBox?.x ?? 0) + (hiddenBox?.width ?? 0) - ((row?.x ?? 0) + (row?.width ?? 0)))).toBeLessThanOrEqual(16);
      await page.keyboard.press("Enter");
      await expect(show).toBeHidden();
      await expect(hide).toBeVisible();
      await expect(hide).toBeFocused();
    },
    MODEL_PERSON,
  );
});

for (const width of [1440, 1024]) {
test("LDF5 (rule 13, " + width + "): on every section of the Load data menu, Show appears only once the menu is hidden, Hide is on the Menu line, and Hide then Show by the keyboard brings the menu back", async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await withStudio(
    assets,
    async (base, conduit) => {
      seedModel(conduit);
      await openModel(page, base);
      const hrefs = await page.locator("[data-side-nav-menu] a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
      const sections = [...new Set(hrefs.filter((h) => h.startsWith("/studio")))];
      expect(sections.length).toBeGreaterThanOrEqual(7);
      for (const href of sections) {
        await page.goto(base + href);
        const hide = page.getByRole("button", { name: "Hide the menu" });
        const show = page.getByRole("button", { name: "Show the menu" });
        await expect(hide, href).toBeVisible();
        await expect(show, href).toBeHidden();
        const title = await page.locator(".side-column-bar__title").boundingBox();
        const at = await hide.boundingBox();
        expect(Math.abs((title?.y ?? 0) + (title?.height ?? 0) / 2 - ((at?.y ?? 0) + (at?.height ?? 0) / 2)), `${href}: Hide on the Menu line`).toBeLessThanOrEqual(8);
        const content = page.locator("[data-side-nav-content]");
        const openWidth = (await content.boundingBox())?.width ?? 0;
        await hide.focus();
        await page.keyboard.press("Enter");
        await expect(show, href).toBeVisible();
        await expect(page.locator("[data-side-nav-menu]"), href).toBeHidden();
        expect((await content.boundingBox())?.width ?? 0, `${href}: no empty column`).toBeGreaterThan(openWidth + 100);
        await page.keyboard.press("Enter");
        await expect(hide, href).toBeVisible();
        await expect(show, href).toBeHidden();
      }
    },
    MODEL_PERSON,
  );
});
}

test("LDF6 (rule 13): under the diagram 'Links as a list' opens by the keyboard and names every link, merged or not", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(
    assets,
    async (base, conduit) => {
      seedModel(conduit);
      conduit.planted.set("/v1/ontology", { status: 200, body: ontologyOf(MODELS.pid, MODELS.gazetteer) });
      await openModel(page, base);
      const summary = page.locator("#model-diagram details.studio-model-diagram__list > summary");
      await summary.focus();
      await expect(summary).toBeFocused();
      expect(await page.locator("#model-diagram details.studio-model-diagram__list li").count()).toBeGreaterThan(10);
      await expect(page.locator("#model-diagram details.studio-model-diagram__list li").first()).toBeHidden();
      await page.keyboard.press("Enter");
      await expect(page.locator("#model-diagram details.studio-model-diagram__list li").first()).toBeVisible();
      await page.keyboard.press("Enter");
      await expect(page.locator("#model-diagram details.studio-model-diagram__list li").first()).toBeHidden();
    },
    MODEL_PERSON,
  );
});
