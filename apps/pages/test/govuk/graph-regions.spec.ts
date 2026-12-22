// The live graph's regions and legend, as ADR-155 and the frozen prototype's Live graph screen have them, on the built pages: a circle round each
// clustered bubble with its name and count; a dashed boundary round each community, with a chip that folds it (by pointer and by keyboard); the
// legend's tick boxes on link types, group colours and "N groups, M folded"; Collapse all and Expand all; Connection strength folded; Layout's
// "Bubbles by type" and "Bubbles by community" and the toolbar's Strictness. Synthetic items (rule 9).
//
// Which test fails if it is broken (rule 12):
//  - a bubble drawn with no circle, or the circle without its name and count                              -> RN1
//  - Communities drawing no boundary, or a boundary with no fold chip                                     -> RN2
//  - the chip not folding by keyboard, the legend's line not saying "2 groups, 1 folded", the chip's name
//    not following its state                                                                              -> RN3
//  - Collapse all / Expand all (in the legend) not folding every group, or not unfolding them             -> RN4
//  - a link type in the legend without a tick box named "Show <type> links", or the tick not leaving
//    the links out of the drawing                                                                         -> RN5
//  - the toolbar not one row at 1280, or lacking Layout, Strictness, Communities, Ranking, Grid, Labels,
//    Icons and Tools by their names, or Layout lacking the two bubbles choices                           -> RN6
//  - Connection strength not folded in the legend                                                         -> RN7
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, edgeOf, nodeOf, openKey, openLive, withLive, openMore, moreTool } from "./liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** Two tight triangles joined by one link: two groups of three. */
const TWO = {
  seq: 1,
  op: "snapshot",
  withheld: false,
  nodes: [
    nodeOf("a", "Person", { family_name: "Hale", given_names: "Rowan" }),
    nodeOf("b", "Person", { name: "Morning Star" }),
    nodeOf("c", "Person", { name: "North quay" }),
    nodeOf("d", "Vehicle", { name: "White van" }),
    nodeOf("e", "Vehicle", { name: "Night crew" }),
    nodeOf("f", "Vehicle", { name: "Lone caller" }),
  ],
  edges: [edgeOf("ab", "a", "b"), edgeOf("bc", "b", "c"), edgeOf("ca", "c", "a"), edgeOf("de", "d", "e"), edgeOf("ef", "e", "f"), edgeOf("fd", "f", "d"), edgeOf("cd", "c", "d")],
};

const canvasOf = (page: Page): Locator => page.getByRole("application", { name: "The case's live graph" });

function run(body: (page: Page) => Promise<void>, width = 1440) {
  return async ({ page }: { page: Page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base);
        await expect(page.locator(READY)).toHaveCount(1);
        await body(page);
      },
      { snapshots: [TWO], level: "editor", world: { around: {} } },
    );
  };
}

async function communitiesOn(page: Page): Promise<void> {
  // 083 step 5 (v9's toolbar): the display group is in Tools.
  await openMore(page);
  const button = moreTool(page, "communities");
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(canvasOf(page)).toHaveAttribute("data-groups", "2");
}

test(
  "RN1: Layout › Bubbles by type draws a circle round each bubble, with its name and count",
  run(async (page) => {
    await page.getByRole("combobox", { name: "Layout" }).selectOption("bubbles:type");
    await expect(canvasOf(page)).toHaveAttribute("data-layout-mode", "bubbles");
    await expect(page.locator(".live-graph__regions circle.live-graph__bubble")).toHaveCount(2);
    await expect(page.locator(".live-graph__regions text.live-graph__bubble-label")).toHaveText(["Person (3)", "Vehicle (3)"]);
  }),
);

test(
  "RN2: Communities draws a dashed boundary round each group, each with a chip that folds it",
  run(async (page) => {
    await communitiesOn(page);
    await expect(page.locator(".live-graph__regions rect.live-graph__boundary")).toHaveCount(2);
    await expect(page.locator(".live-graph__region-chip")).toHaveCount(2);
    const dash = await page.locator(".live-graph__boundary").first().evaluate((el) => getComputedStyle(el).strokeDasharray);
    expect(dash, "the boundary is dashed, so colour is not the only cue").not.toBe("none");
  }),
);

test(
  "RN3: a chip folds its group by keyboard; its name follows its state and the legend says how many are folded",
  run(async (page) => {
    await communitiesOn(page);
    const status = page.locator("#live-graph-groups-status");
    await expect(status).toHaveText("2 groups, 0 folded");
    const chip = page.locator(".live-graph__region-chip").first();
    await chip.focus();
    await expect(chip).toHaveAttribute("aria-label", /^Fold /);
    await page.keyboard.press("Enter");
    await expect(status).toHaveText("2 groups, 1 folded");
    const again = page.locator(".live-graph__region-chip").first();
    await expect(again).toHaveAttribute("aria-label", /^Open /);
    await expect(again).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(status).toHaveText("2 groups, 0 folded");
  }),
);

test(
  "RN4: Collapse all and Expand all, in the legend, fold and open every group",
  run(async (page) => {
    await communitiesOn(page);
    await openKey(page); // UX09b (v9): the legend opens folded, a Key button; opened first, by keyboard.
    const legend = page.locator("#live-graph-legend");
    await legend.getByRole("button", { name: "Collapse all" }).click();
    await expect(page.locator("#live-graph-groups-status")).toHaveText("2 groups, 2 folded");
    await legend.getByRole("button", { name: "Expand all" }).click();
    await expect(page.locator("#live-graph-groups-status")).toHaveText("2 groups, 0 folded");
  }),
);

test(
  "RN5: each link type in the legend has a tick box named for it, and unticking leaves its links out of the drawing",
  run(async (page) => {
    await openKey(page); // UX09b (v9): the legend opens folded, a Key button; opened first, by keyboard.
    const tick = page.getByRole("checkbox", { name: /^Show .* links$/ }).first();
    await expect(tick).toBeChecked();
    await tick.focus();
    await page.keyboard.press("Space");
    await expect(tick).not.toBeChecked();
    await expect(canvasOf(page)).toHaveAttribute("data-hidden-links", /^[1-9]/);
    await page.keyboard.press("Space");
    await expect(canvasOf(page)).toHaveAttribute("data-hidden-links", "0");
  }),
);

test(
  "RN6: the toolbar is one row at 1280, each control by its name; Layout offers Bubbles by type and Bubbles by community",
  run(async (page) => {
    const toolbar = page.locator(".live-graph__toolbar");
    await expect(page.getByRole("button", { name: "Draw your graph" })).toBeVisible();
    // 083 step 5 (v9's toolbar): Tools and Analyse on the row; Communities, Ranking, Grid, Labels and Icons are in Tools.
    await expect(toolbar.locator("summary", { hasText: "Tools" })).toBeVisible();
    await expect(toolbar.getByRole("button", { name: "Analyse", exact: true })).toBeVisible();
    for (const action of ["communities", "ranking-fold", "grid", "labels", "icons"]) await expect(toolbar.locator(`details.live-graph__more button[data-action="${action}"]`)).toHaveCount(1);
    await expect(page.getByRole("combobox", { name: "Layout" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: /strictness/i })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Layout" }).locator("option")).toContainText(["Bubbles by type", "Bubbles by community"]);
    // One row: every visible control of the bar has the same vertical centre, give or take a few pixels.
    const tops = await toolbar.locator("a.govuk-button, button:visible, select:visible, summary:visible").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(Math.max(...tops) - Math.min(...tops), "the toolbar's controls start within one row").toBeLessThan(14);
  }, 1280),
);

test(
  "RN7: Connection strength is folded in the legend and opens to its words",
  run(async (page) => {
    await openKey(page); // UX09b (v9): the legend opens folded, a Key button; opened first, by keyboard.
    const strength = page.locator("#live-graph-legend details.live-graph__legend-strength");
    await expect(strength).toBeVisible();
    await expect(strength).not.toHaveAttribute("open", "");
    await strength.locator("summary").click();
    await expect(strength.locator("p")).toContainText("Strength is the stored weight of a link");
  }),
);
