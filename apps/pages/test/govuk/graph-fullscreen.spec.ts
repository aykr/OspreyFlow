// The shared zoom and full-screen control on the live graph (ADR-155 decision 6; the 13 December 2026 brief), on the built pages: −, the
// percentage, +, fit and full screen, each with its spoken name; in full screen the marking stays visible, the side column is hidden and
// brought back by "Show side column", "Exit full screen (Esc)" leaves, and Esc first clears a selection and then leaves.
//
// Which test fails if it is broken (rule 12):
//  - a button of the control without its spoken name, or the percentage not moving with the zoom       -> FS1
//  - full screen hiding the protective marking, or leaving the service header, case tabs or footer      -> FS2
//  - the side column not hidden in full screen, or "Show side column" not bringing it over the canvas    -> FS3
//  - Esc leaving full screen with a selection still held (it must clear the selection first), or the
//    second Esc not leaving, or the focus leaving the canvas                                             -> FS4
//  - Esc with the focus off the canvas leaving full screen with the selection still held                  -> FS4b
//  - the control's name not following its state ("Full screen", "Exit full screen")                      -> FS5
//  - full screen offered without scripts (the button must not be there)                                  -> FS6
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, edgeOf, nodeOf, openLive, withLive } from "./liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const NAMES = ["Hale, Rowan", "Morning Star", "North quay", "White van", "Night crew", "Lone caller"];
const WORLD = {
  seq: 1,
  op: "snapshot",
  withheld: false,
  nodes: NAMES.map((_, i) => (i === 0 ? nodeOf("fs-0", "Person", { family_name: "Hale", given_names: "Rowan" }) : nodeOf(`fs-${i}`, i % 2 ? "Vessel" : "Location", { name: NAMES[i] as string }))),
  edges: NAMES.slice(1).map((_, i) => ({ ...edgeOf(`fs-e${i}`, `fs-${i}`, `fs-${i + 1}`), type: "SEEN_AT" })),
};

const canvasOf = (page: Page): Locator => page.getByRole("application", { name: "The case's live graph" });
const zoomGroup = (page: Page): Locator => page.getByRole("group", { name: "Zoom", exact: true });

function run(body: (page: Page) => Promise<void>) {
  return async ({ page }: { page: Page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base);
        await expect(page.locator(READY)).toHaveCount(1);
        await body(page);
      },
      { snapshots: [WORLD], level: "editor", world: { around: {} } },
    );
  };
}

test(
  "FS1: the zoom control is −, the percentage, +, fit and full screen, each button with its spoken name, and the percentage follows the zoom",
  run(async (page) => {
    const group = zoomGroup(page);
    for (const name of ["Zoom out", "Zoom in", "Fit to view", "Full screen"]) await expect(group.getByRole("button", { name, exact: true })).toBeVisible();
    const percent = group.locator("[data-zoom-percent]");
    await expect(percent).toHaveText(/^\d+%$/);
    const before = Number((await percent.textContent())!.replace("%", ""));
    await group.getByRole("button", { name: "Zoom in", exact: true }).click();
    await expect.poll(async () => Number((await percent.textContent())!.replace("%", ""))).toBeGreaterThan(before);
  }),
);

test(
  "FS2: in full screen the marking stays visible and the service header, case tabs, breadcrumb and footer go",
  run(async (page) => {
    await expect(page.locator(".app-marking-pin")).toBeVisible();
    await zoomGroup(page).getByRole("button", { name: "Full screen", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await expect(page.locator(".app-marking-pin")).toBeVisible();
    const pin = (await page.locator(".app-marking-pin").boundingBox())!;
    expect(pin.y).toBeLessThanOrEqual(1);
    for (const hidden of [".app-frame-header", ".app-context-bar", ".app-case-band", ".govuk-footer"]) await expect(page.locator(hidden)).toBeHidden();
    // The canvas has the window under the marking: it starts at or below the marking's foot and reaches the window's foot.
    const frame = (await page.locator("[data-canvas-region-full]").boundingBox())!;
    expect(frame.y).toBeGreaterThanOrEqual(pin.y + pin.height - 1);
    expect(frame.y + frame.height).toBeGreaterThanOrEqual(899);
    await expect(page.getByRole("button", { name: "Exit full screen (Esc)", exact: true })).toBeVisible();
  }),
);

test(
  "FS3: in full screen the side column is hidden, and Show side column brings it over the canvas's right edge",
  run(async (page) => {
    const side = page.locator(".panel-frames__side");
    await expect(side).toBeVisible();
    await zoomGroup(page).getByRole("button", { name: "Full screen", exact: true }).click();
    await expect(side).toBeHidden();
    await page.getByRole("button", { name: "Show side column", exact: true }).click();
    await expect(side).toBeVisible();
    const box = (await side.boundingBox())!;
    expect(box.x + box.width).toBeGreaterThanOrEqual(1439);
    await page.getByRole("button", { name: "Hide side column", exact: true }).click();
    await expect(side).toBeHidden();
  }),
);

test(
  "FS4: Esc clears a selection first and stays in full screen; the second Esc leaves it; the focus stays on the canvas",
  run(async (page) => {
    const canvas = canvasOf(page);
    await canvas.focus();
    await expect(page.locator("#graph")).toHaveAttribute("data-selected-name", "Hale, Rowan");
    // Focusing the canvas selects its first item (so the bar shows); Space takes it out and again in.
    await page.keyboard.press("Space");
    await page.keyboard.press("Space");
    await expect(page.locator("#live-graph-selection-count")).toHaveText("1 selected");
    await zoomGroup(page).getByRole("button", { name: "Full screen", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await canvas.focus();
    await page.keyboard.press("Escape");
    await expect(page.locator("#live-graph-selection")).toBeHidden();
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
    await expect(canvas).toBeFocused();
    await expect(page.locator(".app-frame-header")).toBeVisible();
  }),
);

test(
  "FS4b: Esc with the focus off the canvas (on the Exit button) still clears the selection before it leaves",
  run(async (page) => {
    const canvas = canvasOf(page);
    await canvas.focus();
    await expect(page.locator("#graph")).toHaveAttribute("data-selected-name", "Hale, Rowan");
    await expect(page.locator("#live-graph-selection-count")).toHaveText("1 selected");
    await zoomGroup(page).getByRole("button", { name: "Full screen", exact: true }).click();
    await page.getByRole("button", { name: "Exit full screen (Esc)", exact: true }).focus();
    await page.keyboard.press("Escape");
    await expect(page.locator("#live-graph-selection")).toBeHidden();
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
  }),
);

test(
  "FS5: the full screen control is named for its state, and the Exit button leaves",
  run(async (page) => {
    const group = zoomGroup(page);
    const full = group.getByRole("button", { name: "Full screen", exact: true });
    await expect(full).toHaveAttribute("aria-pressed", "false");
    await full.click();
    const exit = group.getByRole("button", { name: "Exit full screen", exact: true });
    await expect(exit).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Exit full screen (Esc)", exact: true }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
    await expect(group.getByRole("button", { name: "Full screen", exact: true })).toBeVisible();
  }),
);

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("FS6: full screen is not offered", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base);
        await expect(page.locator('[data-action="full-screen"]')).toBeHidden();
      },
      { snapshots: [WORLD], level: "editor", world: { around: {} } },
    );
  });
});
